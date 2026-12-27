import {
	applyD1Migrations,
	createExecutionContext,
	env as testEnv,
	waitOnExecutionContext,
} from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_TIMEOUT, writeSentences } from "../src/ai";
import { pickItems } from "../src/github";
import worker from "../src/index";
import type { Env } from "../src/types";
import { busyUser } from "./fixtures";

const base = testEnv as unknown as Env & { MIGRATIONS: Parameters<typeof applyD1Migrations>[1] };
const github = vi.fn<typeof fetch>();
const ai = vi.fn();
let env: Env;

const found = async () => Response.json({ data: { user: busyUser() } });
const notFound = async () =>
	Response.json({ data: { user: null }, errors: [{ type: "NOT_FOUND", message: "No user" }] });

/** Sends a request. `finish` waits for the work left running in the background. */
async function get(path: string, init?: RequestInit) {
	const ctx = createExecutionContext();
	const request = new Request(`https://shipped.test${path}`, init) as Parameters<
		typeof worker.fetch
	>[0];
	const response = await worker.fetch(request, env, ctx);
	return { response, finish: () => waitOnExecutionContext(ctx) };
}

async function text(path: string): Promise<string> {
	const { response, finish } = await get(path);
	const body = await response.text();
	await finish();
	return body;
}

const makeOld = (login: string) =>
	env.DB.prepare("UPDATE profiles SET fetched_at = 1, lease_until = 0 WHERE login = ?")
		.bind(login)
		.run();

beforeEach(async () => {
	await applyD1Migrations(base.DB, base.MIGRATIONS);
	await base.DB.exec("DELETE FROM profiles; DELETE FROM sentences; DELETE FROM ai_usage;");
	env = { DB: base.DB, GITHUB_TOKEN: "test", AI: { run: ai } };
	github.mockReset().mockImplementation(found);
	ai.mockReset().mockResolvedValue({ response: "1. Added a dark theme" });
	vi.stubGlobal("fetch", github);
	vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("the card", () => {
	it("shows plain sentences at once and AI sentences soon after", async () => {
		const { response, finish } = await get("/shipped/ada.svg");
		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toContain("image/svg+xml");
		expect(response.headers.get("cache-control")).toBe("public, max-age=30");
		expect(await response.text()).toContain("Added dark mode");
		await finish();

		const second = await get("/shipped/ada.svg");
		expect(second.response.headers.get("cache-control")).toContain("max-age=1800");
		const body = await second.response.text();
		expect(body).toContain("Added a dark theme");
		expect(body).toContain("Fixed crash when the config file is empty");
		expect(await text("/shipped/ada.svg?ai=off")).toContain("Added dark mode");
	});

	it("asks GitHub once, whatever the options and letter case", async () => {
		await text("/shipped/ada.svg");
		await text("/shipped/ADA.svg?theme=midnight");
		await text("/u/ada");
		expect(github).toHaveBeenCalledTimes(1);
	});

	it("asks GitHub once when many people arrive together", async () => {
		const bodies = await Promise.all(Array.from({ length: 5 }, () => text("/shipped/ada.svg")));
		expect(github).toHaveBeenCalledTimes(1);
		for (const body of bodies) expect(body).toContain("Ada &lt;Lovelace&gt;");
	});

	it("shows the old card while a new one is fetched, and pays for each sentence once", async () => {
		await text("/shipped/ada.svg");
		await makeOld("ada");
		expect(await text("/shipped/ada.svg")).toContain("Added a dark theme");
		expect(github).toHaveBeenCalledTimes(2);
		const prompt = JSON.stringify(ai.mock.calls[1]);
		expect(prompt).not.toContain("add dark mode");
		expect(await text("/shipped/ada.svg")).toContain("Added a dark theme");
	});

	it("keeps the old card when GitHub is down", async () => {
		await text("/shipped/ada.svg");
		await makeOld("ada");
		github.mockImplementation(async () => new Response("", { status: 502 }));
		expect(await text("/shipped/ada.svg")).toContain("Added a dark theme");
		expect(await text("/shipped/ada.svg")).toContain("Added a dark theme");
	});

	it("says so when GitHub is down on the first try, then recovers", async () => {
		github.mockImplementationOnce(async () => new Response("", { status: 502 }));
		const { response } = await get("/shipped/ada.svg");
		expect(response.status).toBe(200);
		expect(await response.text()).toMatch(/can&#39;t be reached/);
		expect(await text("/shipped/ada.svg")).toContain("Added dark mode");
	});

	it("limits new people per hour but keeps known cards working", async () => {
		await text("/shipped/ada.svg");
		await env.DB.exec("UPDATE ai_usage SET calls = 2000 WHERE day LIKE 'people %'");
		expect(await text("/shipped/bob.svg")).toMatch(/can&#39;t be reached/);
		expect(await text("/shipped/ada.svg")).toContain("Ada &lt;Lovelace&gt;");
		expect(github).toHaveBeenCalledTimes(1);
	});

	it("remembers names that don't exist", async () => {
		github.mockImplementation(notFound);
		expect(await text("/shipped/nobody.svg")).toContain("no GitHub user");
		expect(await text("/shipped/nobody.svg")).toContain("no GitHub user");
		expect(github).toHaveBeenCalledTimes(1);
	});
});

describe("AI", () => {
	it("keeps plain sentences when the AI fails", async () => {
		ai.mockRejectedValue(new Error("out of free use"));
		await text("/shipped/ada.svg");
		const { response } = await get("/shipped/ada.svg");
		expect(response.headers.get("cache-control")).toContain("max-age=1800");
		expect(await response.text()).toContain("Added dark mode");
	});

	it("starts again when writing was cut off", async () => {
		await text("/shipped/ada.svg");
		await env.DB.exec(
			"UPDATE profiles SET data = json_set(data, '$.pending', json('true')), fetched_at = fetched_at - 61000, lease_until = 0",
		);
		await text("/shipped/ada.svg");
		expect(github).toHaveBeenCalledTimes(2);
		const { response } = await get("/shipped/ada.svg");
		expect(response.headers.get("cache-control")).toContain("max-age=1800");
	});

	it("gives up on a slow AI before Cloudflare stops the work", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		ai.mockReturnValue(new Promise(() => {}));
		const written = writeSentences(env, pickItems(busyUser(), 6));
		const result = expect(written).rejects.toThrow("too long");
		await vi.advanceTimersByTimeAsync(AI_TIMEOUT);
		await result;
		vi.useRealTimers();
	});

	it("writes the card first and the rest at the next refresh", async () => {
		await text("/shipped/ada.svg");
		expect(ai).toHaveBeenCalledTimes(1);
		expect(JSON.stringify(ai.mock.calls[0])).not.toContain("Add search");
		await makeOld("ada");
		await text("/shipped/ada.svg");
		expect(JSON.stringify(ai.mock.calls.slice(1))).toContain("Add search");
	});

	it("rewrites cards made with older instructions", async () => {
		await text("/shipped/ada.svg");
		await env.DB.exec("UPDATE profiles SET data = json_remove(data, '$.writer'), lease_until = 0");
		await text("/shipped/ada.svg");
		expect(github).toHaveBeenCalledTimes(2);
	});

	it("stops at the daily limit", async () => {
		env.AI_DAILY_LIMIT = "1";
		await text("/shipped/ada.svg");
		await text("/shipped/bob.svg");
		expect(ai).toHaveBeenCalledTimes(1);
	});

	it("is optional", async () => {
		delete env.AI;
		const { response } = await get("/shipped/ada.svg");
		expect(response.headers.get("cache-control")).toContain("max-age=1800");
	});

	it("uses Claude when there is a key", async () => {
		env.ANTHROPIC_API_KEY = "test-key";
		github.mockImplementation(async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			if (!url.includes("anthropic.com")) return found();
			const body = JSON.parse(String(init?.body));
			expect(body.model).toBe("claude-opus-5-6");
			return Response.json({
				id: "msg_1",
				type: "message",
				role: "assistant",
				model: body.model,
				stop_reason: "end_turn",
				content: [{ type: "text", text: "1. Added a theme for night owls" }],
				usage: { input_tokens: 1, output_tokens: 1 },
			});
		});
		await text("/shipped/ada.svg");
		expect(await text("/shipped/ada.svg")).toContain("Added a theme for night owls");
		expect(ai).not.toHaveBeenCalled();
	});
});

describe("the other addresses", () => {
	it("lists everything on the public page, with links", async () => {
		const page = await text("/u/ada");
		expect(page).toContain("Ada &lt;Lovelace&gt;");
		expect(page).not.toContain("<Lovelace>");
		expect(page).toContain('href="https://github.com/ada/engine/releases/tag/v2.0.0"');
		expect(page).toContain("Added search");
	});

	it("answers with JSON", async () => {
		const { response, finish } = await get("/api/shipped/ada.json");
		await finish();
		expect(response.headers.get("access-control-allow-origin")).toBe("*");
		const data = (await response.json()) as { login: string; pending: boolean; items: unknown[] };
		expect(data).toMatchObject({ login: "Ada", pending: true, card_items: 6 });
		expect(data.items[0]).toMatchObject({ kind: "feature", repo: "ada/engine" });
	});

	it("uses real error statuses for the page and the JSON", async () => {
		github.mockImplementation(notFound);
		expect((await get("/u/nobody")).response.status).toBe(404);
		expect((await get("/api/shipped/nobody.json")).response.status).toBe(404);
	});

	it("draws the example without asking GitHub", async () => {
		expect(await text("/example.svg?theme=forest")).toContain("Robin Example");
		expect(github).not.toHaveBeenCalled();
	});

	it.each(["/shipped/-ada.svg", "/shipped/a--b.svg", `/shipped/${"a".repeat(40)}.svg`, "/nope"])(
		"refuses %s",
		async (path) => {
			expect((await get(path)).response.status).toBe(404);
			expect(github).not.toHaveBeenCalled();
		},
	);

	it("refuses other methods", async () => {
		expect((await get("/shipped/ada.svg", { method: "POST" })).response.status).toBe(405);
	});
});
