// Merge: several PDFs into one, in the order the user arranges.
import { h, button } from "../ui/dom.js";
import { dropZone, isPdf, readBytes, formatSize } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { openPdf, renderPage } from "../ui/pdfview.js";
import { mergePdfs } from "../core/pages.js";

export default {
  id: "merge",
  title: "Merge PDFs",
  blurb: "Combine several PDFs into one file, in the order you choose.",
  icon: "merge",
  mount(root) {
    /** @type {{name: string, bytes: Uint8Array, pages: number, thumb: HTMLCanvasElement}[]} */
    let items = [];
    const status = createStatus();
    const list = h("ul", { class: "files" });
    const go = button("Merge PDFs", { iconName: "merge", primary: true, onClick: doMerge });

    async function add(files, rejected) {
      await run(status, "Reading files…", async () => {
        for (const file of files) {
          const bytes = await readBytes(file);
          const doc = await openPdf(bytes).catch((e) => { throw new Error(`${file.name}: ${e.message}`); });
          const { canvas } = await renderPage(doc, 1, { fit: 56 });
          canvas.className = "thumb";
          items.push({ name: file.name, bytes, pages: doc.numPages, thumb: canvas });
          doc.destroy();
        }
        rejected.length ? status.warn(`Skipped ${rejected.length} file(s) that aren't PDFs.`) : status.clear();
      });
      draw();
    }

    function move(i, d) {
      const j = i + d;
      if (j < 0 || j >= items.length) return;
      [items[i], items[j]] = [items[j], items[i]];
      draw();
    }

    function draw() {
      list.replaceChildren(...items.map((it, i) => h("li", {},
        it.thumb,
        h("div", { class: "name" }, h("div", { text: it.name }), h("div", { class: "meta", text: `${it.pages} page${it.pages === 1 ? "" : "s"} · ${formatSize(it.bytes.length)}` })),
        button("Move up", { iconName: "up", iconOnly: true, onClick: () => move(i, -1) }),
        button("Move down", { iconName: "down", iconOnly: true, onClick: () => move(i, 1) }),
        button("Remove", { iconName: "trash", iconOnly: true, cls: "danger", onClick: () => { items.splice(i, 1); draw(); } }))));
      go.disabled = items.length < 2;
    }

    async function doMerge() {
      await run(status, "Merging…", async () => {
        const out = await mergePdfs(items.map((it) => it.bytes));
        const pages = items.reduce((n, it) => n + it.pages, 0);
        status.done({ title: `Merged ${items.length} files into one ${pages}-page PDF.`, files: [{ name: "merged.pdf", bytes: out }] });
      });
    }

    draw();
    root.append(
      dropZone({ title: "Choose PDFs or drop them here", note: "Add as many as you like. You can add more later.", accept: ".pdf,application/pdf", multiple: true, filter: isPdf, onFiles: add }),
      h("div", { class: "panel stack" }, h("p", { class: "hint", text: "Files are joined top to bottom. Use the arrows to change the order." }), list, h("div", { class: "row" }, go)),
      status.el);
  },
};
