import { ICONS, KIND_NAMES, projectName, sentenceOf } from "./card";
import { byNewest } from "./github";
import { escapeXml } from "./text";
import type { Item, Lookup } from "./types";

const monthOf = (item: Item): string =>
	new Date(item.date).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });

const dayOf = (item: Item): string =>
	new Date(item.date).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

function layout(title: string, body: string): string {
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXml(title)}</title>
<meta name="robots" content="noindex">
<meta name="color-scheme" content="dark light">
<script src="/mode.js"></script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/site.css">
</head>
<body>
<header class="bar"><a class="brand" href="/"><span class="brand-dot"></span>Shipped</a><nav><button class="mode" type="button">Light mode</button></nav></header>
${body}
</body>
</html>`;
}

function row(item: Item, login: string): string {
	const release = item.kind === "release" ? " is-release" : "";
	return `<li class="entry${release}">
<a href="${escapeXml(item.url)}">${escapeXml(sentenceOf(item, true))}</a>
<p><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[item.kind]}"/></svg>${escapeXml(projectName(item, login))} · ${KIND_NAMES[item.kind]} · <time datetime="${escapeXml(item.date)}">${dayOf(item)}</time></p>
</li>`;
}

export function historyPage(lookup: Lookup, login: string): string {
	if (lookup.status !== "ok") {
		const missing = lookup.status === "missing";
		return layout(
			missing ? "No such user" : "GitHub can't be reached",
			`<main class="history">
<h1>${escapeXml(login)}</h1>
<p class="lede">${missing ? "There is no GitHub user with this name." : "GitHub can't be reached right now. Try again in a minute."}</p>
<p><a class="button" href="/">Make a card</a></p>
</main>`,
		);
	}

	const { profile } = lookup;
	const months = new Map<string, Item[]>();
	for (const item of byNewest(profile.items)) {
		const month = monthOf(item);
		months.set(month, [...(months.get(month) ?? []), item]);
	}
	const sections = [...months]
		.map(
			([month, items]) =>
				`<section><h2>${month}</h2><ol class="timeline">${items.map((item) => row(item, profile.login)).join("")}</ol></section>`,
		)
		.join("\n");

	return layout(
		`What ${profile.name} recently shipped`,
		`<main class="history">
<h1>${escapeXml(profile.name)}</h1>
<p class="lede">Recently shipped by <a href="https://github.com/${escapeXml(profile.login)}">@${escapeXml(profile.login)}</a></p>
${sections || "<p>Nothing public in the last year yet.</p>"}
<p class="cta"><a class="button" href="/">Make your own card</a></p>
</main>`,
	);
}
