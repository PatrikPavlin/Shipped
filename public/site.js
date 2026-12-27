const $ = (id) => document.getElementById(id);
const card = $("card");
const options = $("options");
const status = $("status");

let login = "";
let lookupId = 0;
let version = 0;

const valid = (name) => /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name);

function query(theme) {
	const form = new FormData(options);
	const params = new URLSearchParams();
	const chosen = theme ?? form.get("theme");
	if (chosen !== "auto") params.set("theme", chosen);
	if (form.get("accent") === "own") params.set("accent", $("color").value.slice(1));
	if (form.get("size") === "compact") params.set("size", "compact");
	if (form.get("ai") === "off") params.set("ai", "off");
	const text = params.toString();
	return text && `?${text}`;
}

const cardPath = (theme) => `/shipped/${login}.svg${query(theme)}`;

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

function show() {
	const path = login ? cardPath() : `/example.svg${query()}`;
	// The number gets past the browser's copy once new sentences are ready.
	card.src = version ? `${path}${path.includes("?") ? "&" : "?"}v=${version}` : path;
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
		login = data.login;
		version = Date.now();
		show();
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
	timer = setTimeout(show, 120);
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
} else if (query()) {
	show(); // The browser kept the options from an earlier visit.
}
