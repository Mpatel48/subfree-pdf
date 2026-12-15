// Images to PDF and "pictures of pages" to PDF (used by Images to PDF and Compress). Pure pdf-lib.
import { PDFDocument } from "pdf-lib";

/** Page sizes in PDF points (1/72 inch). */
export const PAGE_SIZES = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/**
 * Lays an image of `w`×`h` onto a page: fitted inside the margin, centred, never enlarged past its natural size at 96 dpi.
 * Orientation follows the image (a wide image gets a landscape page).
 * @param {number} w  image width in pixels
 * @param {number} h  image height in pixels
 * @param {"fit"|"a4"|"letter"} size
 * @param {number} margin  in points
 * @returns {{pageW: number, pageH: number, x: number, y: number, drawW: number, drawH: number}}
 */
export function layoutImage(w, h, size, margin) {
  const naturalW = (w * 72) / 96;
  const naturalH = (h * 72) / 96;
  if (size === "fit") {
    return { pageW: naturalW + 2 * margin, pageH: naturalH + 2 * margin, x: margin, y: margin, drawW: naturalW, drawH: naturalH };
  }
  const base = PAGE_SIZES[size];
  if (!base) throw new RangeError(`Unknown page size "${size}".`);
  const [pageW, pageH] = w > h ? [base[1], base[0]] : base;
  const scale = Math.min((pageW - 2 * margin) / naturalW, (pageH - 2 * margin) / naturalH, 1);
  const drawW = naturalW * scale;
  const drawH = naturalH * scale;
  return { pageW, pageH, x: (pageW - drawW) / 2, y: (pageH - drawH) / 2, drawW, drawH };
}

/**
 * One page per image.
 * @param {{bytes: Uint8Array, type: "png"|"jpg", width: number, height: number}[]} images
 * @param {{size?: "fit"|"a4"|"letter", margin?: number}} [opts]
 * @returns {Promise<Uint8Array>}
 */
export async function imagesToPdf(images, { size = "a4", margin = 24 } = {}) {
  if (images.length === 0) throw new Error("Add at least one image.");
  const doc = await PDFDocument.create();
  for (const img of images) {
    const embedded = img.type === "png" ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
    const l = layoutImage(img.width, img.height, size, margin);
    doc.addPage([l.pageW, l.pageH]).drawImage(embedded, { x: l.x, y: l.y, width: l.drawW, height: l.drawH });
  }
  return doc.save();
}

/**
 * Builds a PDF where each page is one JPEG filling a page of the given size in points.
 * Used by the strong Compress mode, which redraws every page as a picture.
 * @param {{jpg: Uint8Array, pageW: number, pageH: number}[]} pages
 * @returns {Promise<Uint8Array>}
 */
export async function pagePicturesToPdf(pages) {
  const doc = await PDFDocument.create();
  for (const p of pages) {
    const embedded = await doc.embedJpg(p.jpg);
    doc.addPage([p.pageW, p.pageH]).drawImage(embedded, { x: 0, y: 0, width: p.pageW, height: p.pageH });
  }
  return doc.save({ useObjectStreams: true });
}
