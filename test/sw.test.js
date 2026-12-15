// sw.js stores a fixed list of files for offline use. A missing or misspelled entry makes the whole install fail,
// and a forgotten new module breaks that tool offline, so check the list against the files on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const list = JSON.parse(`[${/const PRECACHE = \[([\s\S]*?)\];/.exec(readFileSync(new URL("sw.js", root), "utf8"))[1].replace(/,\s*$/, "")}]`);

test("every precached file exists", () => {
  for (const f of list.filter((f) => f !== "./")) assert.ok(existsSync(new URL(f, root)), `${f} is in sw.js but not on disk`);
});

test("every app module is precached", () => {
  const modules = readdirSync(new URL("src/", root), { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => `src/${f.replaceAll("\\", "/")}`);
  for (const m of modules) assert.ok(list.includes(m), `${m} is missing from PRECACHE in sw.js`);
});
