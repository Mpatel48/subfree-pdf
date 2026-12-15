// Split: one PDF into several, by every page, every N pages or typed ranges.
import { h, button, segmented } from "../ui/dom.js";
import { dropZone, isPdf, readBytes, stem, zipFiles } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { pageCount, splitPdf } from "../core/pages.js";
import { parseRanges, chunkPages, groupLabel } from "../core/ranges.js";

export default {
  id: "split",
  title: "Split PDF",
  blurb: "Cut a PDF into separate files: every page, every few pages, or the ranges you type.",
  icon: "split",
  mount(root) {
    let file = null; // {name, bytes, pages}
    const status = createStatus();
    const info = h("p", { class: "hint" });
    const n = h("input", { type: "number", min: "1", value: "2", "aria-label": "Pages per file", onInput: preview });
    const ranges = h("input", { type: "text", placeholder: "e.g. 1-3, 5, 8-", "aria-label": "Page ranges", onInput: preview });
    const nRow = h("label", { class: "field hidden" }, "Pages per file", n);
    const rRow = h("label", { class: "field hidden" }, "Ranges (each one becomes a file)", ranges);
    const mode = segmented([["each", "Every page"], ["n", "Every N pages"], ["ranges", "Custom ranges"]], "each", (m) => {
      nRow.classList.toggle("hidden", m !== "n");
      rRow.classList.toggle("hidden", m !== "ranges");
      preview();
    });
    const plan = h("p", { class: "hint" });
    const go = button("Split PDF", { iconName: "split", primary: true, onClick: doSplit });
    const work = h("div", { class: "panel stack hidden" }, info, mode.el, nRow, rRow, plan, h("div", { class: "row" }, go));

    function groups() {
      const m = mode.value();
      if (m === "each") return chunkPages(file.pages, 1);
      if (m === "n") return chunkPages(file.pages, Number(n.value));
      return parseRanges(ranges.value, file.pages);
    }

    function preview() {
      try {
        const g = groups();
        const labels = g.map(groupLabel);
        plan.textContent = `Makes ${g.length} file${g.length === 1 ? "" : "s"}: pages ${labels.slice(0, 8).join(", ")}${labels.length > 8 ? ", …" : ""}`;
        go.disabled = false;
      } catch (e) {
        plan.textContent = e.message;
        go.disabled = true;
      }
    }

    async function open([f]) {
      if (!f) return status.error("That isn't a PDF.");
      await run(status, "Opening…", async () => {
        const bytes = await readBytes(f);
        file = { name: f.name, bytes, pages: await pageCount(bytes) };
        info.textContent = `${f.name}: ${file.pages} page${file.pages === 1 ? "" : "s"}`;
        work.classList.remove("hidden");
        preview();
        status.clear();
      });
    }

    async function doSplit() {
      await run(status, "Splitting…", async () => {
        const g = groups();
        const parts = await splitPdf(file.bytes, g);
        const files = parts.map((bytes, i) => ({ name: `${stem(file.name)}-p${groupLabel(g[i])}.pdf`, bytes }));
        status.done(files.length === 1
          ? { title: "Done.", files }
          : { title: `Made ${files.length} PDFs, packed in one .zip file.`, files: [{ name: `${stem(file.name)}-split.zip`, bytes: zipFiles(files) }] });
      });
    }

    root.append(dropZone({ title: "Choose a PDF or drop it here", accept: ".pdf,application/pdf", filter: isPdf, onFiles: open }), work, status.el);
  },
};
