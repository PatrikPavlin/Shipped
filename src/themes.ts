export interface Theme {
	/** The two ends of the background gradient. */
	from: string;
	to: string;
	/** The border and the timeline. */
	line: string;
	text: string;
	muted: string;
	accent: string;
}

export const THEMES = {
	light: {
		from: "#ffffff",
		to: "#eff5fd",
		line: "#d3dce8",
		text: "#1b2430",
		muted: "#586475",
		accent: "#1f6feb",
	},
	dark: {
		from: "#0d1117",
		to: "#142033",
		line: "#2c3747",
		text: "#e6edf3",
		muted: "#93a1b3",
		accent: "#58a6ff",
	},
	midnight: {
		from: "#0a0f24",
		to: "#1d2256",
		line: "#323b7a",
		text: "#e9ecff",
		muted: "#a5aee0",
		accent: "#7aa2ff",
	},
	sunset: {
		from: "#fff6ec",
		to: "#ffdcd2",
		line: "#f0bfae",
		text: "#47201b",
		muted: "#85504a",
		accent: "#c02f45",
	},
	forest: {
		from: "#0b1c15",
		to: "#153a2b",
		line: "#2a5743",
		text: "#e5f5ec",
		muted: "#9cc5b0",
		accent: "#5fd699",
	},
	lavender: {
		from: "#faf7ff",
		to: "#e7ddff",
		line: "#cfc0f3",
		text: "#2c214d",
		muted: "#655889",
		accent: "#7447ee",
	},
} satisfies Record<string, Theme>;

export type ThemeName = keyof typeof THEMES | "auto";

export const isTheme = (name: string): name is ThemeName =>
	name === "auto" || Object.hasOwn(THEMES, name);
