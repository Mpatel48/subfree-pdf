// Drawing on top of pages: typed text, signatures and other pictures, white-out and highlight boxes. Pure pdf-lib.
// All positions are PDF points measured from the bottom-left of the page as the PDF stores it (before any page rotation).
import { StandardFonts, rgb, degrees } from "pdf-lib";
import { loadPdf } from "./pages.js";

/**
 * True when Helvetica (WinAnsi encoding) can draw every character. Other text (Arabic, Hindi, emoji...)
 * has to be stamped as a picture instead.
 * @param {string} text
 */
export function fitsStandardFont(text) {
  // WinAnsi is Latin-1 plus a few extra characters (curly quotes, dashes, euro sign...).
  return /^[\n\r\t\x20-\x7e\xa0-\xff‘’“”–—…€•ŒœŠšŸŽž™‰‹›ˆ˜ƒ‚„†‡]*$/.test(text);
}

/** "#rrggbb" to a pdf-lib colour. */
function hex(color) {
  const m = /^#?([0-9a-f]{6})$/i.exec(color);
  if (!m) throw new RangeError(`"${color}" is not a colour like #1d4ed8.`);
  const n = parseInt(m[1], 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/**
 * @typedef {{page: number, kind: "text", x: number, y: number, text: string, size: number, color: string, rotate?: number}} TextStamp
 *   x, y: baseline start of the first line. rotate: degrees, so text stays upright on a rotated page.
 * @typedef {{page: number, kind: "image", x: number, y: number, w: number, h: number, png: Uint8Array, rotate?: number}} ImageStamp
 *   x, y: the corner that is bottom-left once rotated. rotate: degrees about that corner.
 * @typedef {{page: number, kind: "box", x: number, y: number, w: number, h: number, color: string, opacity: number}} BoxStamp
 */

/**
 * Applies stamps and returns the new PDF.
 * @param {Uint8Array} bytes
 * @param {(TextStamp|ImageStamp|BoxStamp)[]} stamps
 * @returns {Promise<Uint8Array>}
 */
export async function applyStamps(bytes, stamps) {
  const doc = await loadPdf(bytes);
  const pages = doc.getPages();
  let font = null;
  const pngCache = new Map();
  for (const s of stamps) {
    const page = pages[s.page];
    if (!page) throw new RangeError(`Page ${s.page + 1} doesn't exist.`);
    if (s.kind === "box") {
      page.drawRectangle({ x: s.x, y: s.y, width: s.w, height: s.h, color: hex(s.color), opacity: s.opacity, borderWidth: 0 });
    } else if (s.kind === "text") {
      if (!fitsStandardFont(s.text)) throw new RangeError("This text has characters the built-in font can't draw. Stamp it as a picture instead.");
      font ??= await doc.embedFont(StandardFonts.Helvetica);
      page.drawText(s.text, { x: s.x, y: s.y, size: s.size, font, color: hex(s.color), lineHeight: s.size * 1.2, rotate: degrees(s.rotate ?? 0) });
    } else if (s.kind === "image") {
      let img = pngCache.get(s.png);
      if (!img) { img = await doc.embedPng(s.png); pngCache.set(s.png, img); }
      page.drawImage(img, { x: s.x, y: s.y, width: s.w, height: s.h, rotate: degrees(s.rotate ?? 0) });
    } else {
      throw new RangeError(`Unknown stamp kind "${s.kind}".`);
    }
  }
  return doc.save();
}
