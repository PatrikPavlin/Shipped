import type { Profile } from "./types";

const day = (daysAgo: number): string =>
	new Date(Date.UTC(2026, 11, 20) - daysAgo * 86_400_000).toISOString();

/** Made-up work for the home page, so it needs no lookup. */
export const EXAMPLE: Profile = {
	login: "example",
	name: "Robin Example",
	pending: false,
	items: [
		{
			kind: "release",
			repo: "example/notes-app",
			plain: "Released notes-app 2.0.0: Offline mode",
			ai: "Released version 2.0.0 with offline mode",
			date: day(1),
		},
		{
			kind: "feature",
			repo: "example/shop-api",
			plain: "Added google oauth provider",
			ai: "Added sign-in with Google",
			date: day(4),
		},
		{
			kind: "fix",
			repo: "opentools/code-finder",
			plain: "Fixed O(n^2) scan in matcher",
			ai: "Fixed slow searches in very large files",
			date: day(9),
		},
		{
			kind: "speed",
			repo: "example/notes-app",
			plain: "Lazy load editor bundle",
			ai: "Made the editor open twice as fast on phones",
			date: day(15),
		},
		{
			kind: "docs",
			repo: "example/shop-api",
			plain: "Documented self-hosting w/ docker",
			ai: "Wrote a step-by-step guide to self-hosting",
			date: day(22),
		},
		{
			kind: "feature",
			repo: "example/tiny-charts",
			plain: "Added csv export",
			ai: "Added a button to export charts as CSV files",
			date: day(30),
		},
	].map(
		(item) =>
			({
				...item,
				title: item.plain,
				details: "",
				url: "https://github.com",
			}) as Profile["items"][number],
	),
};
