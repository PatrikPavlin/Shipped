export type Kind = "release" | "feature" | "fix" | "docs" | "speed" | "upkeep";

/** One thing somebody shipped, as we keep it in the database. */
export interface Item {
	url: string;
	/** owner/name */
	repo: string;
	kind: Kind;
	/** The original title on GitHub. */
	title: string;
	/** A short extract of the description, given to the AI as context. */
	details: string;
	/** ISO date. */
	date: string;
	/** The sentence written by rules. Always there. */
	plain: string;
	/** The sentence written by AI, once there is one. */
	ai?: string;
}

export interface Profile {
	login: string;
	name: string;
	items: Item[];
	/** True while AI sentences are still being written. */
	pending: boolean;
	/** Which version of the AI instructions was used. */
	writer?: number;
}

export type Lookup =
	{ status: "ok"; profile: Profile } | { status: "missing" } | { status: "unavailable" };

export interface Env {
	DB: D1Database;
	/** Workers AI. Optional: without it, or a Claude key, sentences are written by rules. */
	AI?: { run(model: string, input: Record<string, unknown>): Promise<unknown> };
	GITHUB_TOKEN?: string;
	GITHUB_GRAPHQL_URL?: string;
	ANTHROPIC_API_KEY?: string;
	CLAUDE_MODEL?: string;
	WORKERS_AI_MODEL?: string;
	AI_DAILY_LIMIT?: string;
}
