import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [
		cloudflareTest(async () => ({
			main: "./src/index.ts",
			miniflare: {
				compatibilityDate: "2026-08-01",
				compatibilityFlags: ["nodejs_compat"],
				d1Databases: ["DB"],
				bindings: { MIGRATIONS: await readD1Migrations("migrations") },
			},
		})),
	],
});
