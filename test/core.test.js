// Runs with `npm test` (node --test). Builds small PDFs in memory, runs each core operation, and reads the results back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, PDFName, StandardFonts, degrees } from "pdf-lib";
import { parseRanges, chunkPages, groupLabel } from "../src/core/ranges.js";
import { mergePdfs, rebuildPages, splitPdf, pageCount, resaveCompact, loadPdf } from "../src/core/pages.js";
import { imagesToPdf, layoutImage, pagePicturesToPdf } from "../src/core/images.js";
import { readFields, fillFields } from "../src/core/forms.js";
import { applyStamps, fitsStandardFont } from "../src/core/stamps.js";

/** A PDF whose pages have widths 100, 101, 102... so each page can be recognised after reordering. */
async function makePdf(n, firstWidth = 100) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage([firstWidth + i, 200]);
  return doc.save();
}
const widths = async (bytes) => (await PDFDocument.load(bytes)).getPages().map((p) => p.getWidth());

// 1×1 PNG (red) and the smallest valid baseline JPEG (1×1 grey).
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64"));
const JPG = Uint8Array.from(Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=",
  "base64"));

test("parseRanges reads pages, ranges, open ends and backwards ranges", () => {
  assert.deepEqual(parseRanges("1-3, 5, 8-", 10), [[0, 1, 2], [4], [7, 8, 9]]);
  assert.deepEqual(parseRanges("5-3", 5), [[4, 3, 2]]);
  assert.deepEqual(parseRanges("-2", 5), [[0, 1]]);
  assert.deepEqual(parseRanges(" 2 ", 5), [[1]]);
});

test("parseRanges explains bad input", () => {
  assert.throws(() => parseRanges("", 5), /at least one page/);
  assert.throws(() => parseRanges("abc", 5), /not a page or range/);
  assert.throws(() => parseRanges("0", 5), /Page 0 doesn't exist/);
  assert.throws(() => parseRanges("4-9", 5), /Page 9 doesn't exist\. This PDF has 5 pages/);
  assert.throws(() => parseRanges("-", 5), /not a page or range/);
});

test("chunkPages and groupLabel", () => {
  assert.deepEqual(chunkPages(5, 2), [[0, 1], [2, 3], [4]]);
  assert.throws(() => chunkPages(5, 0), /at least 1/);
  assert.equal(groupLabel([0, 1, 2]), "1-3");
  assert.equal(groupLabel([4]), "5");
});

test("mergePdfs joins files in order", async () => {
  const out = await mergePdfs([await makePdf(2, 100), await makePdf(1, 300)]);
  assert.deepEqual(await widths(out), [100, 101, 300]);
  await assert.rejects(mergePdfs([await makePdf(1)]), /at least two/);
});

test("rebuildPages reorders, drops and rotates on top of existing rotation", async () => {
  const doc = await PDFDocument.create();
  [100, 101, 102].forEach((w) => doc.addPage([w, 200]));
  doc.getPage(2).setRotation(degrees(90));
  const out = await rebuildPages(await doc.save(), [{ index: 2, rotate: 90 }, { index: 0, rotate: -90 }]);
  const pages = (await PDFDocument.load(out)).getPages();
  assert.deepEqual(pages.map((p) => p.getWidth()), [102, 100]);
  assert.deepEqual(pages.map((p) => p.getRotation().angle), [180, 270]);
  await assert.rejects(rebuildPages(await makePdf(1), []), /at least one page/);
  await assert.rejects(rebuildPages(await makePdf(1), [{ index: 0, rotate: 45 }]), /steps of 90/);
});

test("splitPdf makes one file per group; pageCount counts", async () => {
  const src = await makePdf(5);
  const parts = await splitPdf(src, parseRanges("1-2,5", 5));
  assert.equal(parts.length, 2);
  assert.deepEqual(await widths(parts[0]), [100, 101]);
  assert.deepEqual(await widths(parts[1]), [104]);
  assert.equal(await pageCount(src), 5);
});

test("resaveCompact keeps every page and the form fields", async () => {
  assert.deepEqual(await widths(await resaveCompact(await makePdf(3))), [100, 101, 102]);
  const doc = await PDFDocument.create();
  doc.getForm().createTextField("name").addToPage(doc.addPage([200, 200]), { x: 10, y: 10, width: 100, height: 20 });
  assert.equal((await readFields(await resaveCompact(await doc.save()))).length, 1);
});

test("loadPdf gives a plain message for a file that isn't a PDF", async () => {
  await assert.rejects(loadPdf(new TextEncoder().encode("hello")), /couldn't be read as a PDF/);
});

test("layoutImage fits, centres and never enlarges", () => {
  const big = layoutImage(4000, 3000, "a4", 24); // landscape image -> landscape A4
  assert.ok(big.pageW > big.pageH);
  assert.ok(big.drawW <= big.pageW - 48 + 1e-9 && big.drawH <= big.pageH - 48 + 1e-9);
  assert.ok(Math.abs(big.x - (big.pageW - big.drawW) / 2) < 1e-9);
  const small = layoutImage(96, 96, "a4", 24); // 1 inch at 96 dpi stays 72 pt
  assert.equal(small.drawW, 72);
  const fit = layoutImage(96, 192, "fit", 10);
  assert.deepEqual([fit.pageW, fit.pageH], [92, 164]);
  assert.throws(() => layoutImage(1, 1, "a3", 0), /Unknown page size/);
});

test("imagesToPdf and pagePicturesToPdf make one page per image", async () => {
  const out = await imagesToPdf([{ bytes: PNG, type: "png", width: 1, height: 1 }, { bytes: JPG, type: "jpg", width: 1, height: 1 }], { size: "letter" });
  assert.deepEqual(await widths(out), [612, 612]);
  const pics = await pagePicturesToPdf([{ jpg: JPG, pageW: 300, pageH: 400 }]);
  assert.deepEqual(await widths(pics), [300]);
  await assert.rejects(imagesToPdf([]), /at least one image/);
});

test("readFields and fillFields round-trip every field type", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  const form = doc.getForm();
  form.createTextField("name").addToPage(page, { x: 10, y: 350, width: 200, height: 20 });
  form.createCheckBox("agree").addToPage(page, { x: 10, y: 300, width: 15, height: 15 });
  const dd = form.createDropdown("state"); dd.addOptions(["IL", "NY"]); dd.addToPage(page, { x: 10, y: 250, width: 100, height: 20 });
  const rg = form.createRadioGroup("size");
  rg.addOptionToPage("S", page, { x: 10, y: 200, width: 15, height: 15 });
  rg.addOptionToPage("L", page, { x: 40, y: 200, width: 15, height: 15 });
  const src = await doc.save();

  const fields = await readFields(src);
  assert.deepEqual(fields.map((f) => [f.name, f.type]), [["name", "text"], ["agree", "checkbox"], ["state", "dropdown"], ["size", "radio"]]);
  assert.deepEqual(fields[3].options, ["S", "L"]);

  const filled = await fillFields(src, { name: "Ada", agree: true, state: "NY", size: "L" });
  const back = Object.fromEntries((await readFields(filled)).map((f) => [f.name, f.value]));
  assert.deepEqual(back, { name: "Ada", agree: true, state: "NY", size: "L" });

  const flat = await fillFields(src, { name: "Ada" }, { flatten: true });
  assert.equal((await readFields(flat)).length, 0);
});

test("fillFields saves text the built-in font can't draw, for the viewer to draw", async () => {
  const doc = await PDFDocument.create();
  doc.getForm().createTextField("name").addToPage(doc.addPage([400, 400]), { x: 10, y: 350, width: 200, height: 20 });
  const src = await doc.save();
  const out = await fillFields(src, { name: "سلام" });
  assert.equal((await readFields(out))[0].value, "سلام");
  const back = await PDFDocument.load(out);
  assert.equal(back.getForm().acroForm.dict.get(PDFName.of("NeedAppearances"))?.toString(), "true");
  await assert.rejects(fillFields(src, { name: "سلام" }, { flatten: true }), /can't be locked/);
});

test("applyStamps draws text, pictures and boxes", async () => {
  const src = await makePdf(2);
  const out = await applyStamps(src, [
    { page: 0, kind: "text", x: 10, y: 10, text: "Signed – José", size: 12, color: "#000000" },
    { page: 1, kind: "image", x: 10, y: 10, w: 50, h: 20, png: PNG },
    { page: 1, kind: "box", x: 0, y: 0, w: 20, h: 20, color: "#ffffff", opacity: 1 },
  ]);
  const doc = await PDFDocument.load(out);
  assert.equal(doc.getPageCount(), 2);
  assert.ok(out.length > src.length);
  await assert.rejects(applyStamps(src, [{ page: 5, kind: "box", x: 0, y: 0, w: 1, h: 1, color: "#000000", opacity: 1 }]), /Page 6 doesn't exist/);
  await assert.rejects(applyStamps(src, [{ page: 0, kind: "text", x: 0, y: 0, text: "سلام", size: 12, color: "#000000" }]), /as a picture/);
  await assert.rejects(applyStamps(src, [{ page: 0, kind: "box", x: 0, y: 0, w: 1, h: 1, color: "red", opacity: 1 }]), /not a colour/);
});

test("fitsStandardFont", () => {
  assert.equal(fitsStandardFont("Café – “quoted” €5"), true);
  assert.equal(fitsStandardFont("नमस्ते"), false);
  assert.equal(fitsStandardFont("😀"), false);
});

test("Helvetica really can draw what fitsStandardFont allows", async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let all = "";
  for (let c = 0x20; c <= 0xff; c++) if (c < 0x7f || c >= 0xa0) all += String.fromCharCode(c);
  all += "‘’“”–—…€•ŒœŠšŸŽž™‰‹›ˆ˜ƒ‚„†‡";
  assert.equal(fitsStandardFont(all), true);
  assert.doesNotThrow(() => font.encodeText(all));
});
