import { hasAI, WRITER, writeSentences } from "./ai";
import { CARD_ITEMS } from "./card";
import { fetchUser, pickItems } from "./github";
import type { Env, Item, Lookup, Profile } from "./types";

const HOUR = 60 * 60 * 1000;
const FRESH_FOR = 4 * HOUR;
const MISSING_FOR = HOUR;
const LEASE = 30_000;
/** Longer than the AI can take. A card still waiting after this was cut off, so it starts again. */
const PENDING_FOR = 60_000;
const BATCH = 6;
/** GitHub allows 5,000 requests an hour. The rest is kept for refreshing cards already in use. */
const NEW_PEOPLE_PER_HOUR = 2000;

/** How many items are kept for the public page. The card shows the first few. */
export const HISTORY = 24;

interface Row {
	data: string | null;
	fetched_at: number;
}

type Background = (work: Promise<unknown>) => void;

/**
 * Finds what someone shipped. Answers from the database when it can, and
 * refreshes old answers in the background so nobody waits for them.
 */
export async function getProfile(env: Env, background: Background, name: string): Promise<Lookup> {
	const login = name.toLowerCase();
	const row = await readRow(env, login);
	const known = row !== null && row.fetched_at > 0;

	if (known) {
		const lookup = fromRow(row);
		const freshFor =
			lookup.status !== "ok"
				? MISSING_FOR
				: lookup.profile.writer !== WRITER
					? 0
					: lookup.profile.pending
						? PENDING_FOR
						: FRESH_FOR;
		if (Date.now() - row.fetched_at > freshFor && (await claim(env, login))) {
			background(refresh(env, background, login, false).catch(report));
		}
		return lookup;
	}

	if (await claim(env, login)) {
		try {
			const hour = new Date().toISOString().slice(0, 13);
			if ((await count(env, `people ${hour}`)) > NEW_PEOPLE_PER_HOUR) {
				throw new Error("Too many new people this hour");
			}
			return await refresh(env, background, login, true);
		} catch (error) {
			report(error);
			await env.DB.prepare("DELETE FROM profiles WHERE login = ? AND fetched_at = 0")
				.bind(login)
				.run();
			return { status: "unavailable" };
		}
	}

	// Another request is already looking this person up, so wait for its answer.
	for (let attempt = 0; attempt < 10; attempt++) {
		await new Promise((resolve) => setTimeout(resolve, 300));
		const ready = await readRow(env, login);
		if (ready && ready.fetched_at > 0) return fromRow(ready);
	}
	return { status: "unavailable" };
}

const report = (error: unknown): void =>
	console.error(error instanceof Error ? `${error.name}: ${error.message}` : error);

const readRow = (env: Env, login: string): Promise<Row | null> =>
	env.DB.prepare("SELECT data, fetched_at FROM profiles WHERE login = ?").bind(login).first<Row>();

const fromRow = (row: Row): Lookup =>
	row.data ? { status: "ok", profile: JSON.parse(row.data) as Profile } : { status: "missing" };

async function claim(env: Env, login: string): Promise<boolean> {
	const now = Date.now();
	const result = await env.DB.prepare(
		`INSERT INTO profiles (login, lease_until) VALUES (?1, ?2)
		 ON CONFLICT (login) DO UPDATE SET lease_until = ?2 WHERE lease_until < ?3`,
	)
		.bind(login, now + LEASE, now)
		.run();
	return result.meta.changes > 0;
}

async function save(env: Env, login: string, profile: Profile | null): Promise<void> {
	await env.DB.prepare("UPDATE profiles SET data = ?, fetched_at = ? WHERE login = ?")
		.bind(profile && JSON.stringify(profile), Date.now(), login)
		.run();
}

/**
 * The first visit writes only what the card shows, which saves the free AI
 * allowance for more people. Cards that are really used get the rest later.
 */
async function refresh(
	env: Env,
	background: Background,
	login: string,
	isNew: boolean,
): Promise<Lookup> {
	const user = await fetchUser(env, login);
	if (!user) {
		await save(env, login, null);
		return { status: "missing" };
	}

	const items = pickItems(user, HISTORY);
	await addSavedSentences(env, items);
	const unwritten = (isNew ? items.slice(0, CARD_ITEMS) : items).filter((item) => !item.ai);
	const profile: Profile = {
		login: user.login,
		name: user.name?.trim() || user.login,
		items,
		pending: hasAI(env) && unwritten.length > 0,
		writer: WRITER,
	};
	await save(env, login, profile);
	if (profile.pending) background(addNewSentences(env, login, profile, unwritten));
	return { status: "ok", profile };
}

// The title is part of the key, so renaming a pull request gets a new sentence.
const keyOf = (item: Item): string => `${WRITER} ${item.url} ${item.title}`;

async function addSavedSentences(env: Env, items: Item[]): Promise<void> {
	if (items.length === 0) return;
	const marks = items.map(() => "?").join(", ");
	const { results } = await env.DB.prepare(
		`SELECT key, sentence FROM sentences WHERE key IN (${marks})`,
	)
		.bind(...items.map(keyOf))
		.all<{ key: string; sentence: string }>();
	const saved = new Map(results.map((row) => [row.key, row.sentence]));
	for (const item of items) {
		const sentence = saved.get(keyOf(item));
		if (sentence) item.ai = sentence;
	}
}

/** Small batches run side by side, so the first sentences arrive within seconds. */
async function addNewSentences(
	env: Env,
	login: string,
	profile: Profile,
	unwritten: Item[],
): Promise<void> {
	const batches: Item[][] = [];
	for (let at = 0; at < unwritten.length; at += BATCH) {
		batches.push(unwritten.slice(at, at + BATCH));
	}
	let left = batches.length;
	await Promise.all(
		batches.map(async (batch) => {
			try {
				if (await underDailyLimit(env)) await writeBatch(env, batch);
			} catch (error) {
				// These keep their plain sentences, and the next refresh tries again.
				report(error);
			}
			left--;
			profile.pending = left > 0;
			await save(env, login, profile);
		}),
	);
}

async function writeBatch(env: Env, batch: Item[]): Promise<void> {
	const statements: D1PreparedStatement[] = [];
	for (const [index, sentence] of await writeSentences(env, batch)) {
		const item = batch[index];
		if (!item) continue;
		item.ai = sentence;
		statements.push(
			env.DB.prepare("INSERT OR REPLACE INTO sentences (key, sentence) VALUES (?, ?)").bind(
				keyOf(item),
				sentence,
			),
		);
	}
	if (statements.length > 0) await env.DB.batch(statements);
}

/** Limits AI calls, so a busy day can't run up a bill. */
async function underDailyLimit(env: Env): Promise<boolean> {
	const day = new Date().toISOString().slice(0, 10);
	return (await count(env, day)) <= Number(env.AI_DAILY_LIMIT || 200);
}

/** Adds one to a counter and returns the new number. */
async function count(env: Env, name: string): Promise<number> {
	const row = await env.DB.prepare(
		`INSERT INTO ai_usage (day, calls) VALUES (?, 1)
		 ON CONFLICT (day) DO UPDATE SET calls = calls + 1 RETURNING calls`,
	)
		.bind(name)
		.first<{ calls: number }>();
	return row?.calls ?? 0;
}
