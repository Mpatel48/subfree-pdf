// The Content-Security-Policy in index.html only lets the inline import map run if its sha256 matches.
// `npm run csp` rewrites the hash; this test fails if someone edits the import map and forgets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importMapHash } from "../scripts/csp.mjs";

test("index.html CSP allows exactly the current import map", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes(`'sha256-${importMapHash(html)}'`), "Import map hash is stale: run `npm run csp`.");
});

test("index.html CSP keeps the no-upload promise", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /connect-src 'self';/);
  assert.doesNotMatch(html, /unsafe-eval|unsafe-inline/);
});
