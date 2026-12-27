import { CARD_ITEMS, lookupCard, profileCard, readOptions, sentenceOf } from "./card";
import { EXAMPLE } from "./example";
import { byNewest } from "./github";
import { historyPage } from "./page";
import { getProfile } from "./profile";
import type { Env, Lookup } from "./types";

const LOGIN = "([A-Za-z\\d](?:[A-Za-z\\d]|-(?=[A-Za-z\\d])){0,38})";
const CARD = new RegExp(`^/shipped/${LOGIN}\\.svg$`);
const DATA = new RegExp(`^/api/shipped/${LOGIN}\\.json$`);
const PAGE = new RegExp(`^/u/${LOGIN}/?$`);

/** GitHub's image proxy follows these, so a card is at most about half an hour behind. */
function cacheFor(lookup: Lookup): string {
	if (lookup.status === "unavailable" || (lookup.status === "ok" && lookup.profile.pending)) {
		return "public, max-age=30";
	}
	return "public, max-age=1800, stale-while-revalidate=86400";
}

const svg = (body: string, cache: string): Response =>
	new Response(body, {
		headers: {
			"content-type": "image/svg+xml; charset=utf-8",
			"cache-control": cache,
			"content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; font-src data:",
			"access-control-allow-origin": "*",
			"x-content-type-options": "nosniff",
		},
	});

const STATUS = { ok: 200, missing: 404, unavailable: 503 } as const;

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	const url = new URL(request.url);
	const lookup = (login: string) => getProfile(env, (work) => ctx.waitUntil(work), login);

	if (url.pathname === "/example.svg") {
		return svg(profileCard(EXAMPLE, readOptions(url.searchParams)), "public, max-age=86400");
	}

	const card = CARD.exec(url.pathname)?.[1];
	if (card) {
		// Always 200: an image with an error status shows as a broken picture in a README.
		const result = await lookup(card);
		return svg(lookupCard(result, card, readOptions(url.searchParams)), cacheFor(result));
	}

	const data = DATA.exec(url.pathname)?.[1];
	if (data) {
		const result = await lookup(data);
		const body =
			result.status === "ok"
				? {
						login: result.profile.login,
						name: result.profile.name,
						pending: result.profile.pending,
						card_items: Math.min(CARD_ITEMS, result.profile.items.length),
						items: byNewest(result.profile.items).map((item) => ({
							sentence: sentenceOf(item, true),
							plain_sentence: item.plain,
							kind: item.kind,
							repo: item.repo,
							date: item.date,
							url: item.url,
						})),
					}
				: {
						error: result.status === "missing" ? "No such GitHub user" : "GitHub can't be reached",
					};
		return Response.json(body, {
			status: STATUS[result.status],
			headers: { "cache-control": cacheFor(result), "access-control-allow-origin": "*" },
		});
	}

	const page = PAGE.exec(url.pathname)?.[1];
	if (page) {
		const result = await lookup(page);
		return new Response(historyPage(result, page), {
			status: STATUS[result.status],
			headers: {
				"content-type": "text/html; charset=utf-8",
				"cache-control": cacheFor(result),
				"content-security-policy":
					"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'",
				"x-content-type-options": "nosniff",
			},
		});
	}

	return new Response("Not found", { status: 404 });
}

export default {
	async fetch(request, env, ctx) {
		if (request.method !== "GET" && request.method !== "HEAD") {
			return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
		}
		return route(request, env, ctx);
	},
} satisfies ExportedHandler<Env>;
