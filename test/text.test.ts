import { describe, expect, it } from "vitest";
import {
	classify,
	escapeXml,
	isNoise,
	MAX_SENTENCE,
	plainSentence,
	releaseSentence,
	stripHtml,
	truncate,
} from "../src/text";

describe("plainSentence", () => {
	it.each([
		["feat: dark mode", "Added dark mode"],
		["feat(ui): add dark mode (#12)", "Added dark mode"],
		["fix: crash on empty config", "Fixed crash on empty config"],
		["fix!: handle null users", "Handled null users"],
		["Fixes login on Safari.", "Fixed login on Safari"],
		["Support ESM", "Added support for ESM"],
		["✨ Add `useThing` hook", "Added useThing hook"],
		[":sparkles: Add themes", "Added themes"],
		["[web] Improve loading", "Improved loading"],
		["ABC-123: Remove old API", "Removed old API"],
		["fix: foo::bar lookup", "Fixed foo::bar lookup"],
		["`no-null`: Allow null at the end", "Allowed null at the end in no-null"],
		["fix(cli): preserve narrow types", "Preserved narrow types"],
		["Dark mode for the editor", "Dark mode for the editor"],
		["note: this is not a prefix", "Note: this is not a prefix"],
	])("%s", (title, expected) => {
		expect(plainSentence(title, classify(title))).toBe(expected);
	});

	it("keeps long titles within the limit", () => {
		const sentence = plainSentence(`Add ${"many words ".repeat(30)}`, "feature");
		expect([...sentence].length).toBeLessThanOrEqual(MAX_SENTENCE);
		expect(sentence.endsWith("…")).toBe(true);
	});

	it("never returns an empty sentence", () => {
		expect(plainSentence("✨", "feature")).toBe("Shipped an update");
	});
});

describe("releaseSentence", () => {
	it.each([
		["ada/engine", "v2.0.0", null, "Released engine 2.0.0"],
		["ada/engine", "v2.0.0", "v2.0.0", "Released engine 2.0.0"],
		["ada/engine", "v2.0.0", "Engine v2.0.0", "Released engine 2.0.0"],
		["ada/engine", "v2.0.0", "v2.0.0: Offline mode", "Released engine 2.0.0: Offline mode"],
		["ada/engine", "@ada/cli@1.2.0", "@ada/cli@1.2.0", "Released engine 1.2.0"],
		["ada/c++", "1.0", "c++ 1.0", "Released c++ 1.0"],
	])("%s %s %s", (repo, tag, name, expected) => {
		expect(releaseSentence(repo, tag, name)).toBe(expected);
	});
});

describe("classify", () => {
	it.each([
		["feat: x", [], "feature"],
		["perf: x", [], "speed"],
		["chore: x", [], "upkeep"],
		["Something", ["bug"], "fix"],
		["Something", ["documentation"], "docs"],
		["Fix a leak", [], "fix"],
		["[Fiber] Fix a stuck retry", [], "fix"],
		["Prefix all routes", [], "feature"],
		["Make search faster", [], "speed"],
		["Refactor parser", [], "upkeep"],
	])("%s %s", (title, labels, kind) => {
		expect(classify(title, labels)).toBe(kind);
	});
});

describe("isNoise", () => {
	it.each([
		"Merge branch 'main'",
		"wip",
		"Update README.md",
		"chore: bump eslint from 8.1.0 to 9.0.0",
		"v1.2.3",
		"release v1.2.3",
		"fix",
		"Initial commit",
	])("hides %s", (title) => expect(isNoise(title)).toBe(true));

	it.each(["Add search", "Fix login", "Update the parser to handle tabs"])("keeps %s", (title) =>
		expect(isNoise(title)).toBe(false),
	);
});

it("escapes text for SVG and HTML", () => {
	expect(escapeXml(`<a href="x">'&\u0000\u001b</a>`)).toBe(
		"&lt;a href=&quot;x&quot;&gt;&#39;&amp;&lt;/a&gt;",
	);
});

it("reads text out of HTML", () => {
	expect(stripHtml("<p>Adds <b>x</b> &amp; y &amp;lt;</p>")).toBe("Adds x & y &lt;");
});

it("does not cut an emoji in half", () => {
	expect(truncate("🚀🚀🚀🚀", 3)).toBe("🚀🚀…");
});
