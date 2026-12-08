// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * Build the web app (web/) into src/web/assets.generated.ts: the page, its script bundled for browsers
 * with React's production build, its styles and the logo, as strings the server serves. Kept in the
 * TypeScript build, so `tradingagents web` works from dist/ and from the single-file executable alike,
 * with nothing to read from disk at run time. Run with Bun: `bun scripts/web.ts`.
 */
import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const at = (path: string) => new URL(path, root).pathname;

const result = await Bun.build({
  entrypoints: [at("web/src/main.tsx")],
  target: "browser",
  format: "esm",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
const [bundle] = result.outputs;
if (!bundle) throw new Error("The web build gave no output.");

const assets = {
  html: await readFile(at("web/index.html"), "utf8"),
  js: await bundle.text(),
  css: await readFile(at("web/src/styles.css"), "utf8"),
  /** The wordmark on a dark background, and on a light one. */
  logoDark: await readFile(at("assets/tauric-logo-dark.svg"), "utf8"),
  logoLight: await readFile(at("assets/tauric-logo.svg"), "utf8"),
};

const header = [
  "// Copyright 2026 Tauric Research",
  "// SPDX-License-Identifier: Apache-2.0",
  "// Generated from web/ by scripts/web.ts; do not edit.",
  "",
].join("\n");
await writeFile(
  at("src/web/assets.generated.ts"),
  `${header}export const ASSETS = ${JSON.stringify(assets)} as const;\n`,
);
console.log(
  `web: ${Math.round(assets.js.length / 1024)} KiB of script, ${Math.round(assets.css.length / 1024)} KiB of styles`,
);
