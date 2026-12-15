// Copies the browser builds of the three libraries from node_modules into vendor/ (served as-is, no bundler).
// Run after `npm install` or a version bump: npm run vendor
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const nm = (p) => join(root, "node_modules", p);
const vendor = (p) => join(root, "vendor", p);

rmSync(vendor(""), { recursive: true, force: true });
mkdirSync(vendor("licenses"), { recursive: true });

const copies = [
  ["pdf-lib/dist/pdf-lib.esm.min.js", "pdf-lib.esm.min.js"],
  ["pdf-lib/LICENSE.md", "licenses/pdf-lib-LICENSE.md"],
  ["fflate/esm/browser.js", "fflate.js"],
  ["fflate/LICENSE", "licenses/fflate-LICENSE"],
  ["pdfjs-dist/build/pdf.min.mjs", "pdfjs/pdf.min.mjs"],
  ["pdfjs-dist/build/pdf.worker.min.mjs", "pdfjs/pdf.worker.min.mjs"],
  ["pdfjs-dist/cmaps", "pdfjs/cmaps"],
  ["pdfjs-dist/standard_fonts", "pdfjs/standard_fonts"],
  ["pdfjs-dist/LICENSE", "licenses/pdfjs-LICENSE"],
  // Fonts (SIL Open Font License), served from this site so the CSP can stay 'self'.
  ["@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", "fonts/instrument-serif-400.woff2"],
  ["@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2", "fonts/instrument-serif-400-italic.woff2"],
  ["@fontsource-variable/geist/files/geist-latin-wght-normal.woff2", "fonts/geist.woff2"],
  ["@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2", "fonts/geist-mono.woff2"],
  ["@fontsource/instrument-serif/LICENSE", "licenses/instrument-serif-OFL"],
  ["@fontsource-variable/geist/LICENSE", "licenses/geist-OFL"],
];
for (const [from, to] of copies) cpSync(nm(from), vendor(to), { recursive: true });
console.log(`vendor/ ready (${copies.length} items)`);
