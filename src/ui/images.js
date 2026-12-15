// Decoding pictures the user picks. Photos are redrawn through a canvas so their EXIF rotation is applied
// (a phone photo taken sideways would otherwise land sideways in the PDF).
import { canvasBytes } from "./pdfview.js";

/**
 * @param {File} file
 * @returns {Promise<{bytes: Uint8Array, type: "png"|"jpg", width: number, height: number, url: string}>} url: a preview for <img>
 */
export async function loadImage(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`${file.name}: this browser can't open that picture. Try a JPG or PNG.`);
  }
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d");
  const png = file.type === "image/png" || file.type === "image/gif"; // keep sharp edges and transparency
  if (!png) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const bytes = await canvasBytes(canvas, png ? "image/png" : "image/jpeg", 0.92);
  return { bytes, type: png ? "png" : "jpg", width: canvas.width, height: canvas.height, url: URL.createObjectURL(file) };
}

/** A picture file as PNG bytes plus its size (signatures and stamps are embedded as PNG). */
export async function toPng(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("This browser can't open that picture. Try a JPG or PNG.");
  });
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("2d").drawImage(bmp, 0, 0);
  bmp.close();
  return { png: await canvasBytes(canvas), width: canvas.width, height: canvas.height };
}
