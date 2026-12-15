// PDF to images: each page saved as a PNG or JPG picture.
import { h, button, segmented } from "../ui/dom.js";
import { dropZone, isPdf, readBytes, stem, zipFiles } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { openPdf, renderPage, canvasBytes } from "../ui/pdfview.js";
import { parseRanges } from "../core/ranges.js";

export default {
  id: "to-images",
  title: "PDF to images",
  blurb: "Save each page as a PNG or JPG picture, for slides, posts or chats.",
  icon: "export",
  mount(root) {
    let file = null; // {name, bytes, pages}
    let cancelled = false;
    const status = createStatus();
    const info = h("p", { class: "hint" });
    const format = segmented([["png", "PNG (sharp)"], ["jpg", "JPG (smaller)"]], "png");
    const dpi = segmented([["96", "Screen"], ["150", "Good"], ["300", "Print"]], "150");
    const which = h("input", { type: "text", placeholder: "All pages (or type e.g. 1-3, 5)", "aria-label": "Pages" });
    const go = button("Make pictures", { iconName: "export", primary: true, onClick: convert });
    const work = h("div", { class: "panel stack hidden" }, info,
      h("label", { class: "field" }, "Format", format.el),
      h("label", { class: "field" }, "Sharpness", dpi.el),
      h("label", { class: "field" }, "Pages", which),
      h("div", { class: "row" }, go));

    async function open([f]) {
      if (!f) return status.error("That isn't a PDF.");
      await run(status, "Opening…", async () => {
        const bytes = await readBytes(f);
        const doc = await openPdf(bytes);
        file = { name: f.name, bytes, pages: doc.numPages };
        doc.destroy();
        info.textContent = `${f.name}: ${file.pages} page${file.pages === 1 ? "" : "s"}`;
        work.classList.remove("hidden");
        status.clear();
      });
    }

    async function convert() {
      await run(status, "Starting…", async (progress) => {
        const list = which.value.trim() ? [...new Set(parseRanges(which.value, file.pages).flat())] : [...Array(file.pages).keys()];
        const ext = format.value();
        const doc = await openPdf(file.bytes);
        const files = [];
        for (const [k, i] of list.entries()) {
          if (cancelled) throw new Error("Stopped.");
          progress(`Page ${k + 1} of ${list.length}…`);
          const { canvas } = await renderPage(doc, i + 1, { scale: Number(dpi.value()) / 72, density: 1 });
          files.push({ name: `${stem(file.name)}-page${i + 1}.${ext}`, bytes: await canvasBytes(canvas, ext === "png" ? "image/png" : "image/jpeg", 0.9) });
          canvas.width = canvas.height = 0;
        }
        doc.destroy();
        status.done(files.length === 1
          ? { title: "Done.", files }
          : { title: `Made ${files.length} pictures, packed in one .zip file.`, files: [{ name: `${stem(file.name)}-images.zip`, bytes: zipFiles(files) }] });
      });
    }

    root.append(dropZone({ title: "Choose a PDF or drop it here", accept: ".pdf,application/pdf", filter: isPdf, onFiles: open }), work, status.el);
    return () => { cancelled = true; };
  },
};
