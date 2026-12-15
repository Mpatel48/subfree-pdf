// Compress: a lossless tidy-up, or a strong mode that redraws every page as a JPEG (best for scans and photos).
import { h, button, segmented } from "../ui/dom.js";
import { dropZone, isPdf, readBytes, stem, formatSize } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { openPdf, renderPage, canvasBytes } from "../ui/pdfview.js";
import { resaveCompact } from "../core/pages.js";
import { pagePicturesToPdf } from "../core/images.js";

const STRONG = {
  high: { dpi: 150, quality: 0.8 },
  medium: { dpi: 120, quality: 0.68 },
  small: { dpi: 96, quality: 0.55 },
};

export default {
  id: "compress",
  title: "Compress PDF",
  blurb: "Make a PDF smaller so it fits in an email or upload form.",
  icon: "compress",
  mount(root) {
    let file = null;
    let cancelled = false;
    const status = createStatus();
    const info = h("p", { class: "hint" });
    const level = segmented([["high", "Better quality"], ["medium", "Balanced"], ["small", "Smallest"]], "medium");
    const strongOpts = h("div", { class: "stack hidden" }, level.el,
      h("p", { class: "hint", text: "Every page becomes a picture: text can't be selected or searched afterwards, and links and form fields are dropped. Best for scans and photo-heavy PDFs." }));
    const mode = segmented([["light", "Keep text (lossless)"], ["strong", "Strong (scans & photos)"]], "light",
      (m) => strongOpts.classList.toggle("hidden", m !== "strong"));
    const go = button("Compress PDF", { iconName: "compress", primary: true, onClick: doCompress });
    const work = h("div", { class: "panel stack hidden" }, info, mode.el, strongOpts, h("div", { class: "row" }, go));

    async function open([f]) {
      if (!f) return status.error("That isn't a PDF.");
      file = { name: f.name, bytes: await readBytes(f) };
      info.textContent = `${f.name}: ${formatSize(file.bytes.length)}`;
      work.classList.remove("hidden");
      status.clear();
    }

    async function strong(progress) {
      const { dpi, quality } = STRONG[level.value()];
      const doc = await openPdf(file.bytes);
      const pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        if (cancelled) throw new Error("Stopped.");
        progress(`Compressing page ${n} of ${doc.numPages}…`);
        const { canvas, page } = await renderPage(doc, n, { scale: dpi / 72, density: 1 });
        const size = page.getViewport({ scale: 1 }); // page size in points, rotation applied
        pages.push({ jpg: await canvasBytes(canvas, "image/jpeg", quality), pageW: size.width, pageH: size.height });
        canvas.width = canvas.height = 0; // free the pixels now; big PDFs otherwise run out of memory
      }
      doc.destroy();
      return pagePicturesToPdf(pages);
    }

    async function doCompress() {
      await run(status, "Compressing…", async (progress) => {
        const out = mode.value() === "strong" ? await strong(progress) : await resaveCompact(file.bytes);
        const before = file.bytes.length;
        const saved = Math.round((1 - out.length / before) * 100);
        if (saved < 1) {
          status.warn(`This PDF is already as small as this mode can make it (the result would be ${formatSize(out.length)}).${mode.value() === "light" ? " Try Strong mode if it's a scan." : ""}`);
          return;
        }
        status.done({ title: `${formatSize(before)} → ${formatSize(out.length)} (${saved}% smaller)`, files: [{ name: `${stem(file.name)}-compressed.pdf`, bytes: out }] });
      });
    }

    root.append(dropZone({ title: "Choose a PDF or drop it here", accept: ".pdf,application/pdf", filter: isPdf, onFiles: open }), work, status.el);
    return () => { cancelled = true; };
  },
};
