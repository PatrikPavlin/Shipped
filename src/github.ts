import { classify, isNoise, plainSentence, releaseSentence, stripHtml, truncate } from "./text";
import type { Env, Item } from "./types";

export const QUERY = `query Shipped($login: String!) {
  user(login: $login) {
    login
    name
    pullRequests(states: MERGED, first: 40, orderBy: { field: UPDATED_AT, direction: DESC }) {
      nodes {
        url
        title
        bodyText
        mergedAt
        labels(first: 5) { nodes { name } }
        repository { nameWithOwner isPrivate }
      }
    }
    repositories(first: 12, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) {
      nodes {
        nameWithOwner
        isPrivate
        releases(first: 4, orderBy: { field: CREATED_AT, direction: DESC }) {
          nodes { url name tagName publishedAt isDraft isPrerelease shortDescriptionHTML(limit: 400) }
        }
        defaultBranchRef {
          target {
            ... on Commit {
              history(first: 15) {
                nodes { url messageHeadline committedDate author { user { login } } }
              }
            }
          }
        }
      }
    }
  }
}`;

interface Nodes<T> {
	nodes: (T | null)[] | null;
}

export interface GitHubUser {
	login: string;
	name: string | null;
	pullRequests: Nodes<{
		url: string;
		title: string;
		bodyText: string;
		mergedAt: string | null;
		labels: Nodes<{ name: string }> | null;
		repository: { nameWithOwner: string; isPrivate: boolean };
	}>;
	repositories: Nodes<{
		nameWithOwner: string;
		isPrivate: boolean;
		releases: Nodes<{
			url: string;
			name: string | null;
			tagName: string;
			publishedAt: string | null;
			isDraft: boolean;
			isPrerelease: boolean;
			shortDescriptionHTML: string | null;
		}>;
		defaultBranchRef: {
			target: {
				history?: Nodes<{
					url: string;
					messageHeadline: string;
					committedDate: string;
					author: { user: { login: string } | null } | null;
				}>;
			} | null;
		} | null;
	}>;
}

export class GitHubError extends Error {}

/** Returns null when there is no such user. */
export async function fetchUser(env: Env, login: string): Promise<GitHubUser | null> {
	if (!env.GITHUB_TOKEN) throw new GitHubError("GITHUB_TOKEN is not set");
	const response = await fetch(env.GITHUB_GRAPHQL_URL || "https://api.github.com/graphql", {
		method: "POST",
		headers: {
			authorization: `Bearer ${env.GITHUB_TOKEN}`,
			"content-type": "application/json",
			"user-agent": "shipped-card",
		},
		body: JSON.stringify({ query: QUERY, variables: { login } }),
		signal: AbortSignal.timeout(8000),
	});
	if (!response.ok) throw new GitHubError(`GitHub answered ${response.status}`);
	const body = (await response.json()) as {
		data?: { user: GitHubUser | null } | null;
		errors?: { type?: string; message: string }[];
	};
	if (body.data?.user) return body.data.user;
	if (body.errors?.some((error) => error.type === "NOT_FOUND")) return null;
	throw new GitHubError(body.errors?.[0]?.message ?? "GitHub sent an empty answer");
}

const YEAR = 365 * 24 * 60 * 60 * 1000;
const MAX_COMMITS_PER_REPO = 4;

const present = <T>(list: Nodes<T> | null | undefined): T[] =>
	(list?.nodes ?? []).filter((node): node is NonNullable<typeof node> => node !== null) as T[];

/**
 * Picks what goes on the card, newest first.
 *
 * Releases and pull requests come first. If there are too few, commits pushed
 * straight to the default branch fill the gaps, so people who work alone and
 * never open pull requests still get a full card. Upkeep fills what is left.
 */
export function pickItems(user: GitHubUser, limit: number, now = Date.now()): Item[] {
	const main: Item[] = [];
	const commits: Item[] = [];
	const upkeep: Item[] = [];
	const recent = (date: string | null): date is string =>
		date !== null && now - Date.parse(date) < YEAR;

	for (const pr of present(user.pullRequests)) {
		if (pr.repository.isPrivate || !recent(pr.mergedAt) || isNoise(pr.title)) continue;
		const kind = classify(
			pr.title,
			present(pr.labels).map((label) => label.name),
		);
		(kind === "upkeep" ? upkeep : main).push({
			url: pr.url,
			repo: pr.repository.nameWithOwner,
			kind,
			title: pr.title,
			details: truncate(pr.bodyText.replace(/\s+/g, " ").trim(), 400),
			date: pr.mergedAt,
			plain: plainSentence(pr.title, kind),
		});
	}

	for (const repo of present(user.repositories)) {
		if (repo.isPrivate) continue;
		for (const release of present(repo.releases)) {
			if (release.isDraft || release.isPrerelease || !recent(release.publishedAt)) continue;
			main.push({
				url: release.url,
				repo: repo.nameWithOwner,
				kind: "release",
				title: release.name || release.tagName,
				details: truncate(stripHtml(release.shortDescriptionHTML ?? ""), 400),
				date: release.publishedAt,
				plain: releaseSentence(repo.nameWithOwner, release.tagName, release.name),
			});
		}

		// The profile README's own repository is not shipped work.
		if (repo.nameWithOwner.toLowerCase() === `${user.login}/${user.login}`.toLowerCase()) continue;
		let taken = 0;
		for (const commit of present(repo.defaultBranchRef?.target?.history)) {
			if (taken === MAX_COMMITS_PER_REPO) break;
			const title = commit.messageHeadline;
			const mine = commit.author?.user?.login.toLowerCase() === user.login.toLowerCase();
			// "(#12)" marks a squashed pull request, which is already in the list.
			if (!mine || !recent(commit.committedDate) || isNoise(title) || /\(#\d+\)$/.test(title)) {
				continue;
			}
			const kind = classify(title);
			(kind === "upkeep" ? upkeep : commits).push({
				url: commit.url,
				repo: repo.nameWithOwner,
				kind,
				title,
				details: "",
				date: commit.committedDate,
				plain: plainSentence(title, kind),
			});
			taken++;
		}
	}

	const newestFirst = (a: Item, b: Item) => Date.parse(b.date) - Date.parse(a.date);
	const seen = new Set<string>();
	const picked: Item[] = [];
	for (const tier of [main, commits, upkeep]) {
		for (const item of tier.sort(newestFirst)) {
			const key = `${item.repo} ${item.plain}`.toLowerCase();
			if (picked.length === limit || seen.has(key)) continue;
			seen.add(key);
			picked.push(item);
		}
	}
	return picked;
}

export const byNewest = (items: Item[]): Item[] =>
	[...items].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
