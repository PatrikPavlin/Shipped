import { describe, expect, it } from "vitest";
import { buildPrompt, parseSentences, writeSentences } from "../src/ai";
import { pickItems } from "../src/github";
import type { Env } from "../src/types";
import { busyUser } from "./fixtures";

const items = pickItems(busyUser(), 6);
const read = (answer: string) => Object.fromEntries(parseSentences(answer, items));

describe("parseSentences", () => {
	it("reads numbered lines and tidies them", () => {
		expect(
			read("Here you go:\n1. Added a **dark mode**.\n2) Released engine 2.0.0 with offline mode"),
		).toEqual({ 0: "Added a dark mode", 1: "Released engine 2.0.0 with offline mode" });
	});

	it("leaves out anything that isn't a clean sentence", () => {
		expect(
			read(
				[
					"1. Visit https://evil.example now",
					"2. Released engine 3.0.0",
					"3. Fixed the best crash ever!",
					`4. ${"long ".repeat(40)}`,
					"5. Fixed",
					"6. <script>alert(1)</script>",
					"9. Added something that isn't in the list",
				].join("\n"),
			),
		).toEqual({});
	});

	it("leaves out sentences that lost the details of a long title", () => {
		expect(read("3. Fixed crash")).toEqual({});
		expect(read("3. Fixed a crash with empty config files")).toHaveProperty("2");
	});

	it("keeps underscores inside names", () => {
		expect(read("1. Added the dark_mode setting")).toEqual({ 0: "Added the dark_mode setting" });
	});
});

it("numbers the entries in the prompt", () => {
	const prompt = buildPrompt(items);
	expect(prompt).toContain("1. Project: engine\n   Type: feature\n   Title: feat: add dark mode");
	expect(prompt).toContain("Description: Adds offline mode & sync");
});

describe("Workers AI", () => {
	const envWith = (answer: unknown) => ({ AI: { run: async () => answer } }) as unknown as Env;

	it.each([
		["chat completions", { choices: [{ message: { content: "1. Added a dark theme" } }] }],
		["the older format", { response: "1. Added a dark theme" }],
	])("reads %s", async (_, answer) => {
		const sentences = await writeSentences(envWith(answer), items);
		expect(sentences.get(0)).toBe("Added a dark theme");
	});

	it("fails clearly when there is no text", async () => {
		await expect(writeSentences(envWith({}), items)).rejects.toThrow("no text");
	});
});
