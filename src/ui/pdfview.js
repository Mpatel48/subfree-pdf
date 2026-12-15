// Drawing PDF pages to <canvas> with PDF.js (loaded on first use, from vendor/, worker included).
let lib = null;
const asset = (p) => new URL(`../../vendor/pdfjs/${p}`, import.meta.url).href;

async function pdfjs() {
  if (!lib) {
    lib = await import("../../vendor/pdfjs/pdf.min.mjs");
    lib.GlobalWorkerOptions.workerSrc = asset("pdf.worker.min.mjs");
  }
  return lib;
}

/**
 * Opens PDF bytes for viewing. The bytes are copied, because PDF.js takes ownership of what it's given.
 * @param {Uint8Array} bytes
 */
export async function openPdf(bytes) {
  const { getDocument } = await pdfjs();
  try {
    return await getDocument({
      data: bytes.slice(),
      cMapUrl: asset("cmaps/"),
      cMapPacked: true,
      standardFontDataUrl: asset("standard_fonts/"),
      isEvalSupported: false,
    }).promise;
  } catch (err) {
    if (err?.name === "PasswordException") throw new Error("This PDF is password-protected. Open it in your PDF viewer, save an unlocked copy, then try again.");
    throw new Error("This file couldn't be read as a PDF. It may be damaged or not a PDF.");
  }
}

/**
 * Renders one page (1-based) into a new canvas.
 * Give `scale` (1 = 72 dpi) or `fit` (CSS pixels the longer side should fit in). The canvas is drawn at the
 * screen's pixel density for crisp text; `viewport` is in CSS pixels. `background` fills before drawing (white for JPEG).
 * @returns {Promise<{canvas: HTMLCanvasElement, viewport: any, page: any}>}
 */
export async function renderPage(doc, pageNumber, { scale, fit, density = window.devicePixelRatio || 1 } = {}) {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const s = scale ?? fit / Math.max(base.width, base.height);
  const viewport = page.getViewport({ scale: s });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width * density));
  canvas.height = Math.max(1, Math.floor(viewport.height * density));
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, transform: density === 1 ? null : [density, 0, 0, density, 0, 0] }).promise;
  return { canvas, viewport, page };
}

/** Canvas contents as encoded image bytes. */
export function canvasBytes(canvas, type = "image/png", quality) {
  return new Promise((resolve, reject) => canvas.toBlob(async (blob) => {
    if (!blob) return reject(new Error("This page is too big to turn into a picture."));
    resolve(new Uint8Array(await blob.arrayBuffer()));
  }, type, quality));
}
