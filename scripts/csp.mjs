// Keeps the CSP script hash in index.html in step with its inline import map. Run: npm run csp
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** sha256 (base64) of the inline <script type="importmap"> body, as browsers hash it. */
export function importMapHash(html) {
  const m = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error("index.html has no import map.");
  return createHash("sha256").update(m[1], "utf8").digest("base64");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL("../index.html", import.meta.url);
  const html = readFileSync(file, "utf8");
  const next = html.replace(/'sha256-[^']*'/, `'sha256-${importMapHash(html)}'`);
  writeFileSync(file, next);
  console.log(next === html ? "CSP hash already current" : "CSP hash updated");
}
