import type { Kind } from "./types";

/** "[web] " or "`some-rule`: " in front of a title. The second is only a scope if a verb follows. */
const TAG = /^\s*(\[[^\]]*\]\s*)+/;
const SCOPE = /^`?([\w@/.-]+)`?:\s+(?=(\w+))/;
const PREFIX = /^(\w+)(?:\([^)]*\))?!?:\s+/;

const KIND_BY_PREFIX: Record<string, Kind> = {
	feat: "feature",
	feature: "feature",
	add: "feature",
	fix: "fix",
	bugfix: "fix",
	hotfix: "fix",
	security: "fix",
	revert: "fix",
	docs: "docs",
	doc: "docs",
	perf: "speed",
	chore: "upkeep",
	refactor: "upkeep",
	test: "upkeep",
	tests: "upkeep",
	ci: "upkeep",
	build: "upkeep",
	style: "upkeep",
	deps: "upkeep",
};

/** Works out the type of work from the title first, then from the labels. */
export function classify(title: string, labels: string[] = []): Kind {
	const prefix = PREFIX.exec(title)?.[1]?.toLowerCase();
	if (prefix && prefix in KIND_BY_PREFIX) return KIND_BY_PREFIX[prefix] as Kind;

	const label = labels.join(" ").toLowerCase();
	if (/\b(bug|bugfix|regression|security)\b/.test(label)) return "fix";
	if (/\bperf(ormance)?\b/.test(label)) return "speed";
	if (/\b(docs?|documentation)\b/.test(label)) return "docs";
	if (/\b(chore|dependencies|refactor|internal|ci)\b/.test(label)) return "upkeep";
	if (/\b(feature|enhancement)\b/.test(label)) return "feature";

	const text = title.replace(TAG, "").replace(SCOPE, "").toLowerCase();
	if (/^(fix|resolve|prevent|correct|repair|handle)(e[sd]|s|ed|d)?\b/.test(text)) return "fix";
	if (/\b(readme|docs|documentation|changelog|typos?)\b/.test(text)) return "docs";
	if (/^(speed|optimi[sz]e)|\b(faster|performance)\b/.test(text)) return "speed";
	if (/^(refactor|clean|bump|upgrade|rename|lint|format|tests?)\b/.test(text)) return "upkeep";
	return "feature";
}

/** Titles that say nothing to a reader. These never appear on a card. */
export function isNoise(title: string): boolean {
	const text = title.trim().replace(PREFIX, "").toLowerCase();
	return (
		text.length < 4 ||
		/^(merge (branch|pull|remote|tag)\b|wip\b|initial commit|first commit|fixup!|squash!)/.test(
			text,
		) ||
		/^(bump|update) \S+ (from \S+ )?to v?\d/.test(text) ||
		/^(release |version |bump version( to)? |prepare release )?v?\d+(\.\d+)+\S*$/.test(text) ||
		/^(update|updates|updated|fix|fixes|fixed|changes|typos?|lint|format|cleanup|test|minor|stuff|save)\.?$/.test(
			text,
		) ||
		/^(update|create|edit) \S+\.\w{1,5}$/.test(text)
	);
}

const PAST: Record<string, string> = {
	accept: "Accepted",
	add: "Added",
	adjust: "Adjusted",
	align: "Aligned",
	allow: "Allowed",
	apply: "Applied",
	avoid: "Avoided",
	bring: "Brought",
	bump: "Bumped",
	cache: "Cached",
	change: "Changed",
	check: "Checked",
	clarify: "Clarified",
	clean: "Cleaned",
	convert: "Converted",
	correct: "Corrected",
	create: "Created",
	deduplicate: "Deduplicated",
	detect: "Detected",
	disable: "Disabled",
	document: "Documented",
	drop: "Dropped",
	enable: "Enabled",
	ensure: "Ensured",
	escape: "Escaped",
	expand: "Expanded",
	expose: "Exposed",
	extend: "Extended",
	fix: "Fixed",
	handle: "Handled",
	hide: "Hid",
	ignore: "Ignored",
	implement: "Implemented",
	improve: "Improved",
	increase: "Increased",
	introduce: "Introduced",
	isolate: "Isolated",
	keep: "Kept",
	let: "Let",
	make: "Made",
	merge: "Merged",
	migrate: "Migrated",
	move: "Moved",
	normalise: "Normalised",
	normalize: "Normalized",
	optimise: "Optimised",
	optimize: "Optimized",
	parse: "Parsed",
	preserve: "Preserved",
	prevent: "Prevented",
	rebrand: "Rebranded",
	redesign: "Redesigned",
	reduce: "Reduced",
	refactor: "Refactored",
	refine: "Refined",
	remove: "Removed",
	rename: "Renamed",
	render: "Rendered",
	replace: "Replaced",
	resolve: "Resolved",
	respect: "Respected",
	restore: "Restored",
	reuse: "Reused",
	revert: "Reverted",
	rewrite: "Rewrote",
	show: "Showed",
	simplify: "Simplified",
	skip: "Skipped",
	speed: "Sped",
	split: "Split",
	stop: "Stopped",
	strip: "Stripped",
	suggest: "Suggested",
	support: "Added support for",
	switch: "Switched",
	throw: "Threw",
	treat: "Treated",
	trim: "Trimmed",
	unify: "Unified",
	update: "Updated",
	upgrade: "Upgraded",
	use: "Used",
	validate: "Validated",
	warn: "Warned",
	wrap: "Wrapped",
	write: "Wrote",
};

const LEAD_BY_KIND: Partial<Record<Kind, string>> = {
	feature: "Added",
	fix: "Fixed",
	docs: "Documented",
};

function verb(word: string): string | undefined {
	const lower = word.toLowerCase();
	const stems = [lower, lower.replace(/s$/, ""), lower.replace(/es$/, "")];
	for (const stem of stems) if (Object.hasOwn(PAST, stem)) return PAST[stem];
	return undefined;
}

export function truncate(text: string, max: number): string {
	const chars = [...text];
	if (chars.length <= max) return text;
	const cut = chars.slice(0, max - 1).join("");
	const space = cut.lastIndexOf(" ");
	return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "")}…`;
}

export const MAX_SENTENCE = 110;

/** Turns a pull request or commit title into a readable sentence, with no AI. */
export function plainSentence(title: string, kind: Kind): string {
	const prefix = PREFIX.exec(title)?.[1]?.toLowerCase();
	const conventional = prefix !== undefined && prefix in KIND_BY_PREFIX;
	let text = (conventional ? title.replace(PREFIX, "") : title)
		.replace(TAG, "")
		.replace(/^[A-Z]{2,}-\d+[:\s-]+/, "")
		.replace(/(?<=^|\s):[a-z0-9_+-]+:(?=\s|$)/g, "")
		.replace(/^(?:\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|\s)+/u, "")
		.replace(/\s*\((?:#|gh-)\d+\)/gi, "")
		.replace(/`/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/\.$/, "");
	if (!text) return "Shipped an update";

	const scope = SCOPE.exec(text);
	if (scope && verb(scope[2] ?? "")) text = `${text.slice(scope[0].length)} in ${scope[1]}`;

	const [first = "", ...rest] = text.split(" ");
	const past = verb(first);
	let sentence: string;
	if (past) {
		sentence = [past, ...rest].join(" ");
	} else if (conventional && LEAD_BY_KIND[kind] && !/^\w+ed$/i.test(first)) {
		sentence = `${LEAD_BY_KIND[kind]} ${text}`;
	} else {
		sentence = text.charAt(0).toUpperCase() + text.slice(1);
	}
	return truncate(sentence, MAX_SENTENCE);
}

export function releaseSentence(repo: string, tag: string, name: string | null): string {
	const project = repo.split("/")[1] ?? repo;
	// Monorepos tag releases like "package@1.2.0".
	const version = tag.replace(/^.*@(?=v?\d)/, "").replace(/^v(?=\d)/, "");
	const label = (name ?? "")
		.replace(/[`*]/g, "")
		.replace(tag, "")
		.replace(version, "")
		.replace(new RegExp(`^\\s*${project.replace(/[^\w]/g, "\\$&")}(?!\\w)`, "i"), "")
		.replace(/^(\s|v(?=\s|$)|release\b|version\b|[-–—:|()])+/i, "")
		.trim();
	const base = `Released ${project} ${version}`;
	return truncate(label.length > 2 ? `${base}: ${label}` : base, MAX_SENTENCE);
}

export function stripHtml(html: string): string {
	return html
		.replace(/<[^>]*>/g, " ")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, "&")
		.replace(/\s+/g, " ")
		.trim();
}

export function escapeXml(text: string): string {
	return (
		text
			// biome-ignore lint/suspicious/noControlCharactersInRegex: these make an SVG invalid
			.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;")
	);
}
