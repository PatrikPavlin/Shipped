import type { GitHubUser } from "../src/github";

const ago = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString();

type PullRequest = NonNullable<NonNullable<GitHubUser["pullRequests"]["nodes"]>[number]>;
type Repository = NonNullable<NonNullable<GitHubUser["repositories"]["nodes"]>[number]>;

export const pr = (title: string, days: number, more: Partial<PullRequest> = {}): PullRequest => ({
	url: `https://github.com/ada/engine/pull/${days}`,
	title,
	bodyText: "",
	mergedAt: ago(days),
	labels: { nodes: [] },
	repository: { nameWithOwner: "ada/engine", isPrivate: false },
	...more,
});

export const repo = (
	name: string,
	parts: { releases?: [tag: string, days: number, name?: string][]; commits?: [string, number][] },
): Repository => ({
	nameWithOwner: name,
	isPrivate: false,
	releases: {
		nodes: (parts.releases ?? []).map(([tagName, days, title]) => ({
			url: `https://github.com/${name}/releases/tag/${tagName}`,
			name: title ?? null,
			tagName,
			publishedAt: ago(days),
			isDraft: false,
			isPrerelease: false,
			shortDescriptionHTML: "<p>Adds <b>offline</b> mode &amp; sync</p>",
		})),
	},
	defaultBranchRef: {
		target: {
			history: {
				nodes: (parts.commits ?? []).map(([messageHeadline, days]) => ({
					url: `https://github.com/${name}/commit/${days}`,
					messageHeadline,
					committedDate: ago(days),
					author: { user: { login: "ada" } },
				})),
			},
		},
	},
});

export const user = (
	pullRequests: PullRequest[] = [],
	repositories: Repository[] = [],
): GitHubUser => ({
	login: "Ada",
	name: "Ada <Lovelace>",
	pullRequests: { nodes: pullRequests },
	repositories: { nodes: repositories },
});

export const busyUser = (): GitHubUser =>
	user(
		[
			pr("feat: add dark mode (#12)", 2),
			pr("Fix crash when the config file is empty", 5),
			pr("chore: bump eslint from 8.1.0 to 9.0.0", 6),
			pr("perf: cache parsed templates", 9),
			pr("Update README.md", 10),
			pr("docs: self-hosting guide", 12),
			pr("Secret plan", 1, { repository: { nameWithOwner: "corp/secret", isPrivate: true } }),
			pr("Support Slovenian translations for čšž", 20, {
				repository: { nameWithOwner: "opentools/polyglot", isPrivate: false },
			}),
		],
		[
			repo("ada/engine", {
				releases: [["v2.0.0", 3, "v2.0.0: Offline mode"]],
				commits: [["Add keyboard shortcuts", 4]],
			}),
			repo("ada/notes", {
				commits: [
					["wip", 1],
					["Add search", 8],
				],
			}),
		],
	);
