const $ = (id) => document.getElementById(id);
const card = $("card");
const options = $("options");
const status = $("status");

let login = "";
let lookupId = 0;
let shown = card.getAttribute("src");
let sentences = "";

const valid = (name) => /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name);

function query(theme) {
	const form = new FormData(options);
	const params = new URLSearchParams();
	const chosen = theme ?? form.get("theme");
	params.set("theme", chosen);
	if (form.get("accent") === "own") params.set("accent", $("color").value.slice(1));
	if (form.get("size") === "compact") params.set("size", "compact");
	if (form.get("ai") === "off") params.set("ai", "off");
	return `?${params}`;
}

const cardPath = (theme) => `/shipped/${login}.svg${query(theme)}`;

const hash = (text) =>
	[...text].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7).toString(36);

/** "Match GitHub" needs two pictures, because GitHub's own theme can differ from the device's. */
function snippet() {
	const { origin } = location;
	const alt = `What ${login} recently shipped`;
	if (new FormData(options).get("theme") !== "auto") {
		return `[![${alt}](${origin}${cardPath()})](${origin}/u/${login})`;
	}
	const src = (theme) => `${origin}${cardPath(theme)}`.replaceAll("&", "&amp;");
	return `<a href="${origin}/u/${login}">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="${src("dark")}">
    <img alt="${alt}" src="${src("light")}">
  </picture>
</a>`;
}

/**
 * Swaps the picture only when it is different and fully loaded. It fades in
 * once for each person, so nothing flashes while the AI is still writing.
 */
async function swap(path, animated) {
	if (path === shown) return;
	shown = path;
	const src = animated ? path : `${path}&animation=off`;
	const next = new Image();
	next.src = src;
	await next.decode().catch(() => {});
	if (path === shown) card.src = src;
}

function show(animated = false) {
	// `v` changes with the sentences, which gets past the browser's saved copy.
	swap(login ? `${cardPath()}&v=${hash(sentences)}` : `/example.svg${query()}`, animated);
	card.alt = login ? `What ${login} recently shipped` : "Example card listing six pieces of work";
	$("readme-user").textContent = login || "example";
	$("snippet").hidden = !login;
	if (login) {
		$("code").textContent = snippet();
		$("history").href = `/u/${login}`;
	}
}

async function lookup(name) {
	const id = ++lookupId;
	status.textContent = `Looking up ${name}…`;
	for (let attempt = 0; attempt < 8; attempt++) {
		let response;
		let data;
		try {
			response = await fetch(`/api/shipped/${name}.json`, { cache: "no-store" });
			data = await response.json();
		} catch {
			response = undefined;
		}
		if (id !== lookupId) return;
		if (!response?.ok) {
			status.textContent =
				response?.status === 404
					? `There is no GitHub user called ${name}. Check the spelling.`
					: "GitHub can't be reached right now. Try again in a minute.";
			return;
		}
		const isNew = login !== data.login;
		login = data.login;
		sentences = data.items.map((item) => item.sentence).join("\n");
		show(isNew);
		history.replaceState(null, "", `?user=${login}`);
		if (data.items.length === 0) {
			status.textContent = "Nothing public in the last year yet. New work will show up by itself.";
			return;
		}
		if (!data.pending) {
			status.textContent = "Your card is ready. Pick a look, then copy the code below.";
			return;
		}
		status.textContent = "Your card is ready. The AI is still improving the sentences.";
		await new Promise((resolve) => setTimeout(resolve, 3000));
		if (id !== lookupId) return;
	}
	status.textContent = "Your card is ready. Pick a look, then copy the code below.";
}

$("lookup").addEventListener("submit", (event) => {
	event.preventDefault();
	const name = $("user")
		.value.trim()
		.replace(/^@/, "")
		.replace(/^https?:\/\/github\.com\//i, "")
		.replace(/\/$/, "");
	if (valid(name)) lookup(name);
	else
		status.textContent = "That isn't a GitHub username. Use letters, numbers and single hyphens.";
});

$("color").addEventListener("input", () => {
	options.elements.accent.value = "own";
});
options.addEventListener("submit", (event) => event.preventDefault());

let timer;
options.addEventListener("input", () => {
	clearTimeout(timer);
	timer = setTimeout(() => show(), 120);
});

$("copy").addEventListener("click", async () => {
	const button = $("copy");
	try {
		await navigator.clipboard.writeText($("code").textContent);
		button.textContent = "Copied";
	} catch {
		getSelection().selectAllChildren($("code"));
		button.textContent = "Selected, now press copy";
	}
	setTimeout(() => {
		button.textContent = "Copy";
	}, 2000);
});

// Images report their real size, so the page doesn't jump when the card changes.
card.addEventListener("load", () => {
	card.width = card.naturalWidth;
	card.height = card.naturalHeight;
});

const asked = new URLSearchParams(location.search).get("user");
if (asked && valid(asked)) {
	$("user").value = asked;
	lookup(asked);
} else {
	show(); // The browser kept the options from an earlier visit.
}
