import { BOLD, REGULAR } from "./fonts";
import { byNewest } from "./github";
import { escapeXml, truncate } from "./text";
import { isTheme, THEMES, type Theme, type ThemeName } from "./themes";
import type { Item, Kind, Lookup, Profile } from "./types";

export interface CardOptions {
	theme: ThemeName;
	/** "#rrggbb", or undefined for the theme's own accent. */
	accent?: string;
	size: "full" | "compact";
	/** False shows the sentences written by rules, even when there are AI ones. */
	ai: boolean;
	/** The fade-in. The website turns it off when it swaps one card for another. */
	animated: boolean;
}

export const CARD_ITEMS = 6;

/** Unknown values fall back to the default, because a card should always show. */
export function readOptions(params: URLSearchParams): CardOptions {
	const theme = params.get("theme")?.toLowerCase() ?? "";
	const accent = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(params.get("accent") ?? "")?.[1];
	const hex = accent?.length === 3 ? [...accent].map((digit) => digit + digit).join("") : accent;
	return {
		theme: isTheme(theme) ? theme : "dark",
		...(hex && { accent: `#${hex.toLowerCase()}` }),
		size: params.get("size") === "compact" ? "compact" : "full",
		ai: params.get("ai") !== "off",
		animated: params.get("animation") !== "off",
	};
}

const SIZES = {
	full: {
		width: 840,
		pad: 32,
		name: 20,
		title: 13,
		text: 15,
		meta: 12.5,
		line: 22,
		gap: 20,
		lines: 2,
	},
	compact: {
		width: 420,
		pad: 22,
		name: 17,
		title: 12,
		text: 13,
		meta: 11.5,
		line: 19,
		gap: 16,
		lines: 3,
	},
};

/** Drawn on a 16 by 16 grid. */
export const ICONS: Record<Kind, string> = {
	release: "M2.5 2.5h5L14 9l-5 5-6.5-6.5zM5.3 5.3h.01",
	feature: "M8 1.8l1.6 4.6L14.2 8l-4.6 1.6L8 14.2l-1.6-4.6L1.8 8l4.6-1.6z",
	fix: "M14.2 8A6.2 6.2 0 1 1 1.8 8a6.2 6.2 0 0 1 12.4 0zM5.4 8.2l1.8 1.8 3.5-3.9",
	docs: "M3.5 1.8h6l3 3v9.4h-9zM6 7.5h4M6 10.5h4",
	speed: "M9 1.5L3 9h4.5L7 14.5 13 7H8.5z",
	upkeep: "M13.8 6.5A6 6 0 0 0 3 5M2.2 9.5A6 6 0 0 0 13 11M3 1.8V5h3.2M13 14.2V11H9.8",
};

export const KIND_NAMES: Record<Kind, string> = {
	release: "Release",
	feature: "Feature",
	fix: "Fix",
	docs: "Docs",
	speed: "Performance",
	upkeep: "Upkeep",
};

export const sentenceOf = (item: Item, ai: boolean): string => (ai && item.ai) || item.plain;

export function projectName(item: Item, login: string): string {
	const [owner = "", name = ""] = item.repo.split("/");
	return owner.toLowerCase() === login.toLowerCase() ? name : item.repo;
}

/** JetBrains Mono letters are 0.6 em wide. Emoji and CJK come from wider fallback fonts. */
const ADVANCE = 0.6;
const WIDE =
	/[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\u{1F000}-\u{3FFFD}]/u;
export const measure = (text: string): number =>
	[...text].reduce((sum, char) => sum + (WIDE.test(char) ? 1.8 : 1), 0);

export function wrap(text: string, columns: number, maxLines: number): string[] {
	const lines: string[] = [];
	let line = "";
	const pieces = text.split(" ").flatMap((word) => {
		if (measure(word) <= columns) return [word];
		const parts: string[] = [""];
		for (const char of word) {
			const last = parts[parts.length - 1] ?? "";
			if (measure(last + char) > columns) parts.push(char);
			else parts[parts.length - 1] = last + char;
		}
		return parts;
	});
	for (const word of pieces) {
		const next = line ? `${line} ${word}` : word;
		if (measure(next) <= columns) {
			line = next;
		} else {
			lines.push(line);
			line = word;
		}
	}
	lines.push(line);
	if (lines.length <= maxLines) return lines;
	const kept = lines.slice(0, maxLines);
	let last = kept[maxLines - 1] ?? "";
	while (measure(last) > columns - 1) last = [...last].slice(0, -1).join("");
	kept[maxLines - 1] = `${last.trimEnd()}…`;
	return kept;
}

const variables = (theme: Theme, accent?: string): string =>
	`--from:${theme.from};--to:${theme.to};--line:${theme.line};--text:${theme.text};--muted:${theme.muted};--accent:${accent ?? theme.accent}`;

const FADE_IN = `@media (prefers-reduced-motion:no-preference){
.item{animation:in .6s ease-out backwards}
@keyframes in{from{opacity:0;transform:translateY(6px)}}
}`;

function styles(options: CardOptions): string {
	const size = SIZES[options.size];
	const { theme, accent } = options;
	const colors =
		theme === "auto"
			? `svg{${variables(THEMES.light, accent)}}@media (prefers-color-scheme:dark){svg{${variables(THEMES.dark, accent)}}}`
			: `svg{${variables(THEMES[theme], accent)}}`;
	return `@font-face{font-family:M;src:url(data:font/woff2;base64,${REGULAR})}
@font-face{font-family:M;font-weight:700;src:url(data:font/woff2;base64,${BOLD})}
${colors}
text{font-family:M,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.from{stop-color:var(--from)}.to{stop-color:var(--to)}
.edge{stroke:var(--line)}
.name{font-size:${size.name}px;font-weight:700;fill:var(--text)}
.title{font-size:${size.title}px;fill:var(--accent)}
.text{font-size:${size.text}px;fill:var(--text)}
.meta{font-size:${size.meta}px;fill:var(--muted)}
.icon{fill:none;stroke:var(--muted);stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
.dot{fill:var(--from);stroke:var(--accent);stroke-width:2}
.release{fill:var(--accent)}
${options.animated ? FADE_IN : ""}`;
}

/** The empty and error states use the same frame as a full card. */
interface Content {
	name: string;
	title: string;
	items: Item[];
	login: string;
	note?: string;
}

function draw(content: Content, options: CardOptions): string {
	const size = SIZES[options.size];
	const { width, pad } = size;
	const textX = pad + 28;
	const dotX = pad + 6;
	const nameColumns = Math.floor((width - pad * 2) / (size.name * ADVANCE));
	const textColumns = Math.floor((width - textX - pad) / (size.text * ADVANCE));
	const metaColumns = Math.floor((width - textX - pad - 20) / (size.meta * ADVANCE));

	const nameY = pad + size.name * 0.75;
	const titleY = nameY + size.title + 9;
	let y = titleY + size.gap + 14;

	const dots: number[] = [];
	const rows = content.items.map((item, index) => {
		const lines = wrap(sentenceOf(item, options.ai), textColumns, size.lines);
		const firstY = y + size.text * 0.75;
		const dotY = firstY - size.text * 0.33;
		const metaY = firstY + (lines.length - 1) * size.line + size.meta + 9;
		dots.push(dotY);
		y = metaY + size.gap + 2;

		const kind = KIND_NAMES[item.kind];
		const project = truncate(projectName(item, content.login), metaColumns - kind.length - 3);
		const text = lines
			.map(
				(line, i) =>
					`<tspan x="${textX}" y="${round(firstY + i * size.line)}">${escapeXml(line)}</tspan>`,
			)
			.join("");
		const release = item.kind === "release";
		return `<g class="item" style="animation-delay:${(index * 0.09).toFixed(2)}s">
<circle class="dot${release ? " release" : ""}" cx="${dotX}" cy="${round(dotY)}" r="${release ? 5.5 : 4.5}"/>
<text class="text">${text}</text>
<path class="icon" transform="translate(${textX} ${round(metaY - size.meta * 0.86)}) scale(${round(size.meta / 16)})" d="${ICONS[item.kind]}"/>
<text class="meta" x="${textX + 20}" y="${round(metaY)}">${escapeXml(project)} · ${kind}</text>
</g>`;
	});

	const note = content.note
		? wrap(content.note, Math.floor((width - pad * 2) / (size.text * ADVANCE)), 3).map((line) => {
				const text = `<text class="text" x="${pad}" y="${round(y + size.text * 0.75)}">${escapeXml(line)}</text>`;
				y += size.line;
				return text;
			})
		: [];
	const height = Math.round(y - (content.items.length > 0 ? size.gap + 2 : 8) + pad);

	const spine =
		dots.length > 1
			? `<path class="edge" stroke-width="1.5" d="M${dotX} ${round(dots[0] ?? 0)}V${round(dots[dots.length - 1] ?? 0)}"/>`
			: "";
	const label = content.items.length > 0 ? `What ${content.name} recently shipped` : content.name;
	const description =
		content.note ?? `${content.items.map((item) => sentenceOf(item, options.ai)).join(". ")}.`;

	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="t d">
<title id="t">${escapeXml(label)}</title>
<desc id="d">${escapeXml(description)}</desc>
<style>${styles(options)}</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop class="from" offset=".35"/><stop class="to" offset="1"/></linearGradient></defs>
<rect class="edge" x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="12" fill="url(#bg)"/>
<text class="name" x="${pad}" y="${round(nameY)}">${escapeXml(wrap(content.name, nameColumns, 1)[0] ?? "")}</text>
<text class="title" x="${pad}" y="${round(titleY)}">${escapeXml(content.title)}</text>
${spine}
${rows.join("\n")}${note.join("\n")}
</svg>`;
}

const round = (value: number): number => Math.round(value * 100) / 100;

export function profileCard(profile: Profile, options: CardOptions): string {
	const items = byNewest(profile.items.slice(0, CARD_ITEMS));
	return draw(
		{
			name: profile.name,
			title: "Recently shipped",
			items,
			login: profile.login,
			...(items.length === 0 && {
				note: "Nothing public in the last year yet. The next thing shipped will show up here.",
			}),
		},
		options,
	);
}

export function lookupCard(lookup: Lookup, login: string, options: CardOptions): string {
	if (lookup.status === "ok") return profileCard(lookup.profile, options);
	const note =
		lookup.status === "missing"
			? "There is no GitHub user with this name. Check the spelling in the card's address."
			: "GitHub can't be reached right now. This card will come back by itself.";
	return draw(
		{ name: truncate(login, 39), title: "Recently shipped", items: [], login, note },
		options,
	);
}
