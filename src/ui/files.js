// Picking files, reading them and handing results back to the user. Nothing here touches the network.
import { h } from "./dom.js";
import { zipSync } from "fflate";

/** File contents as bytes. */
export async function readBytes(file) {
  return new Uint8Array(await file.arrayBuffer());
}

/** "report.final.pdf" -> "report.final" */
export function stem(name) {
  return name.replace(/\.[^.]+$/, "") || "document";
}

/** 1536 -> "1.5 KB" */
export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const MIME = { pdf: "application/pdf", zip: "application/zip", png: "image/png", jpg: "image/jpeg" };

/** Saves bytes as a file through the browser's normal download. */
export function download(bytes, name) {
  const ext = name.split(".").pop().toLowerCase();
  const url = URL.createObjectURL(new Blob([bytes], { type: MIME[ext] ?? "application/octet-stream" }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Packs files into a .zip without recompressing (PDFs and images are already compressed). */
export function zipFiles(files) {
  return zipSync(Object.fromEntries(files.map((f) => [f.name, [f.bytes, { level: 0 }]])));
}

export const isPdf = (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
export const isImage = (file) => file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);

/**
 * A click-or-drop area for files.
 * @param {{title: string, note?: string, accept: string, multiple?: boolean, filter: (f: File) => boolean, onFiles: (files: File[], rejected: File[]) => void, compact?: boolean}} o
 */
export function dropZone({ title, note, accept, multiple = false, filter, onFiles, compact = false }) {
  const input = h("input", { type: "file", accept, multiple, onChange: () => { take([...input.files]); input.value = ""; } });
  const zone = h("label", { class: `drop${compact ? " compact" : ""}` }, input, h("strong", { text: title }), note && h("span", { text: note }));
  const take = (files) => {
    const ok = files.filter(filter);
    if (files.length) onFiles(multiple ? ok : ok.slice(0, 1), files.filter((f) => !filter(f)));
  };
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("over"); take([...e.dataTransfer.files]); });
  return zone;
}
