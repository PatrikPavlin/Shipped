// Runs before the page is drawn, so a saved choice doesn't flash the other mode.
const root = document.documentElement;

function setMode(mode) {
	root.dataset.mode = mode;
	for (const button of document.querySelectorAll(".mode")) {
		button.textContent = mode === "dark" ? "Light mode" : "Dark mode";
	}
}

let saved = null;
try {
	saved = localStorage.getItem("mode");
} catch {
	// Storage is blocked, so the choice lasts until the page closes.
}
setMode(saved === "light" ? "light" : "dark");

document.addEventListener("DOMContentLoaded", () => setMode(root.dataset.mode));
document.addEventListener("click", (event) => {
	if (!event.target.closest(".mode")) return;
	const mode = root.dataset.mode === "dark" ? "light" : "dark";
	setMode(mode);
	try {
		localStorage.setItem("mode", mode);
	} catch {
		// See above.
	}
});
