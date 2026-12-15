// Page-level PDF operations: merge, reorder/rotate/delete, split, extract. Pure pdf-lib, runs in the browser and in Node.
import { PDFDocument, degrees } from "pdf-lib";

/** Loads PDF bytes, turning pdf-lib's errors into messages a person can act on. */
export async function loadPdf(bytes) {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (err) {
    if (err && err.name === "EncryptedPDFError") {
      throw new Error("This PDF is password-protected. Open it in your PDF viewer, save an unlocked copy, then try again.");
    }
    throw new Error("This file couldn't be read as a PDF. It may be damaged or not a PDF.");
  }
}

/** Copies the given 0-based pages of `src` (in that order) onto the end of `out`. */
async function copyInto(out, src, indices) {
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
}

/**
 * Joins several PDFs into one, in the order given.
 * @param {Uint8Array[]} files
 * @returns {Promise<Uint8Array>}
 */
export async function mergePdfs(files) {
  if (files.length < 2) throw new Error("Add at least two PDFs to merge.");
  const out = await PDFDocument.create();
  for (const bytes of files) {
    const src = await loadPdf(bytes);
    await copyInto(out, src, src.getPageIndices());
  }
  return out.save();
}

/**
 * Builds a new PDF from pages of one PDF: any order, any subset, each with an extra rotation.
 * @param {Uint8Array} bytes
 * @param {{index: number, rotate?: number}[]} plan  0-based source page, rotation to add in degrees (multiple of 90)
 * @returns {Promise<Uint8Array>}
 */
export async function rebuildPages(bytes, plan) {
  if (plan.length === 0) throw new Error("Keep at least one page.");
  const src = await loadPdf(bytes);
  const out = await PDFDocument.create();
  await copyInto(out, src, plan.map((p) => p.index));
  out.getPages().forEach((page, i) => {
    const add = plan[i].rotate ?? 0;
    if (add % 90 !== 0) throw new RangeError("Pages can only turn in steps of 90 degrees.");
    page.setRotation(degrees((((page.getRotation().angle + add) % 360) + 360) % 360));
  });
  return out.save();
}

/**
 * Makes one PDF per group of 0-based page indices.
 * @param {Uint8Array} bytes
 * @param {number[][]} groups
 * @returns {Promise<Uint8Array[]>}
 */
export async function splitPdf(bytes, groups) {
  const src = await loadPdf(bytes);
  const results = [];
  for (const group of groups) {
    const out = await PDFDocument.create();
    await copyInto(out, src, group);
    results.push(await out.save());
  }
  return results;
}

/** Number of pages in a PDF. */
export async function pageCount(bytes) {
  return (await loadPdf(bytes)).getPageCount();
}

/**
 * Re-saves a PDF with compressed object streams and unused objects dropped. Lossless: text stays text.
 * @param {Uint8Array} bytes
 * @returns {Promise<Uint8Array>}
 */
export async function resaveCompact(bytes) {
  const src = await loadPdf(bytes);
  const out = await PDFDocument.create();
  await copyInto(out, src, src.getPageIndices());
  const title = src.getTitle();
  if (title) out.setTitle(title);
  return out.save({ useObjectStreams: true });
}
