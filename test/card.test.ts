import { describe, expect, it } from "vitest";
import { lookupCard, measure, profileCard, readOptions, wrap } from "../src/card";
import { EXAMPLE } from "../src/example";
import { pickItems } from "../src/github";
import { THEMES } from "../src/themes";
import type { Profile } from "../src/types";
import { busyUser } from "./fixtures";

const options = (query = "") => readOptions(new URLSearchParams(query));
const profile: Profile = {
	login: "Ada",
	name: "Ada <Lovelace>",
	items: pickItems(busyUser(), 24),
	pending: false,
};

describe("readOptions", () => {
	it("falls back to the defaults for unknown values", () => {
		const defaults = { theme: "dark", size: "full", ai: true, animated: true };
		expect(options()).toEqual(defaults);
		expect(options("theme=constructor&accent=red;}&size=huge&ai=maybe")).toEqual(defaults);
	});

	it("reads every option", () => {
		expect(options("theme=Midnight&accent=f0a&size=compact&ai=off&animation=off")).toEqual({
			theme: "midnight",
			accent: "#ff00aa",
			size: "compact",
			ai: false,
			animated: false,
		});
		expect(options("accent=%23A1B2C3").accent).toBe("#a1b2c3");
	});
});

describe("profileCard", () => {
	it("shows six items and escapes text", () => {
		const svg = profileCard(profile, options());
		expect(svg.match(/class="item"/g)).toHaveLength(6);
		expect(svg).toContain("Ada &lt;Lovelace&gt;");
		expect(svg).not.toContain("<Lovelace>");
	});

	it("fills the dot for releases only", () => {
		expect(profileCard(profile, options()).match(/class="dot release"/g)).toHaveLength(1);
	});

	it("names the owner only for other people's projects", () => {
		const svg = profileCard(profile, options());
		expect(svg).toContain(">engine · Feature<");
		expect(svg).toContain(">opentools/polyglot · Feature<");
	});

	it("switches between AI and plain sentences", () => {
		expect(profileCard(EXAMPLE, options())).toContain("Added sign-in with Google");
		expect(profileCard(EXAMPLE, options("ai=off"))).toContain("Added google oauth provider");
	});

	it("follows the viewer only in the auto theme", () => {
		expect(profileCard(profile, options("theme=auto"))).toContain("prefers-color-scheme:dark");
		expect(profileCard(profile, options())).not.toContain("prefers-color-scheme");
	});

	it("can leave out the fade-in", () => {
		expect(profileCard(profile, options())).toContain("@keyframes");
		expect(profileCard(profile, options("animation=off"))).not.toContain("@keyframes");
	});

	it("explains an empty card", () => {
		expect(profileCard({ ...profile, items: [] }, options())).toContain("Nothing public");
	});
});

it("draws a card for missing users and outages", () => {
	expect(lookupCard({ status: "missing" }, "nobody", options())).toContain("no GitHub user");
	expect(lookupCard({ status: "unavailable" }, "ada", options())).toMatch(/can&#39;t be reached/);
});

describe("wrap", () => {
	it("never goes past the width, even for one long word", () => {
		const lines = wrap(`${"x".repeat(50)} and 日本語日本語日本語日本語`, 20, 9);
		for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(20);
		expect(lines.join("").replaceAll(" ", "")).toHaveLength(50 + 3 + 12);
	});

	it("marks cut text", () => {
		const lines = wrap("one two three four five six", 9, 2);
		expect(lines).toHaveLength(2);
		expect(lines[1]?.endsWith("…")).toBe(true);
	});
});

describe("themes", () => {
	const luminance = (hex: string): number => {
		const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
			const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
			return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const contrast = (a: string, b: string): number => {
		const [high = 0, low = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
		return (high + 0.05) / (low + 0.05);
	};

	// 4.5 is the WCAG AA minimum for small text.
	it.each(Object.entries(THEMES))("%s is readable on both ends of its gradient", (_, theme) => {
		for (const background of [theme.from, theme.to]) {
			for (const color of [theme.text, theme.muted]) {
				expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
			}
		}
		// The title sits in the top left corner, where the gradient has not started.
		expect(contrast(theme.accent, theme.from)).toBeGreaterThanOrEqual(4.5);
	});
});
