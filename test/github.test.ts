import { buildSchema, parse, validate } from "graphql";
import { describe, expect, it } from "vitest";
import idl from "../node_modules/@octokit/graphql-schema/schema.graphql?raw";
import { pickItems, QUERY } from "../src/github";
import { busyUser, pr, repo, user } from "./fixtures";

it("asks a question GitHub's schema accepts", () => {
	expect(validate(buildSchema(idl, { assumeValid: true }), parse(QUERY))).toEqual([]);
});

describe("pickItems", () => {
	it("puts pull requests and releases first and drops noise and private work", () => {
		const plain = pickItems(busyUser(), 6).map((item) => item.plain);
		expect(plain).toEqual([
			"Added dark mode",
			"Released engine 2.0.0: Offline mode",
			"Fixed crash when the config file is empty",
			"Cached parsed templates",
			"Documented self-hosting guide",
			"Added support for Slovenian translations for čšž",
		]);
	});

	it("never includes private repositories", () => {
		const secret = { ...repo("ada/secret", { releases: [["v1.0.0", 1]] }), isPrivate: true };
		const items = pickItems({ ...busyUser(), repositories: { nodes: [secret] } }, 50);
		expect(items.filter((item) => /secret/i.test(item.repo + item.title))).toEqual([]);
	});

	it("fills the card with commits for people who don't open pull requests", () => {
		const commits: [string, number][] = [
			["Add search", 1],
			["Merge branch 'dev'", 2],
			["Add export (#4)", 3],
			["refactor: tidy up", 4],
			["Fix login on Safari", 5],
		];
		const items = pickItems(user([], [repo("ada/notes", { commits })]), 6);
		expect(items.map((item) => item.plain)).toEqual([
			"Added search",
			"Fixed login on Safari",
			"Tidy up",
		]);
	});

	it("skips other people's commits, the profile repository and old work", () => {
		const theirs = repo("ada/notes", { commits: [["Add search", 1]] });
		const commit = theirs.defaultBranchRef?.target?.history?.nodes?.[0];
		if (commit) commit.author = { user: { login: "bob" } };
		const profile = repo("ada/Ada", { commits: [["Add my card", 1]] });
		expect(pickItems(user([pr("Add old thing", 400)], [theirs, profile]), 6)).toEqual([]);
	});

	it("skips drafts and prereleases", () => {
		const engine = repo("ada/engine", {
			releases: [
				["v1", 1],
				["v2", 2],
				["v3", 3],
			],
		});
		const [draft, early] = engine.releases.nodes ?? [];
		if (draft) draft.isDraft = true;
		if (early) early.isPrerelease = true;
		expect(pickItems(user([], [engine]), 6).map((item) => item.plain)).toEqual([
			"Released engine 3",
		]);
	});

	it("copes with missing nodes", () => {
		const empty = { nodes: null };
		expect(
			pickItems({ login: "a", name: null, pullRequests: empty, repositories: empty }, 6),
		).toEqual([]);
	});
});
