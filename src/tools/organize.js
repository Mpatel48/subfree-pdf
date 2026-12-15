// Organize: reorder, rotate, delete and extract pages of one PDF, with thumbnails.
import { h, button } from "../ui/dom.js";
import { dropZone, isPdf, readBytes, stem } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { openPdf, renderPage } from "../ui/pdfview.js";
import { rebuildPages } from "../core/pages.js";

export default {
  id: "organize",
  title: "Organize pages",
  blurb: "Reorder, rotate, delete or pull out pages. Drag pages to move them.",
  icon: "organize",
  mount(root) {
    let file = null; // {name, bytes}
    /** @type {{index: number, rotate: number, gone: boolean, sel: boolean, canvas: HTMLCanvasElement}[]} */
    let pages = [];
    let dragFrom = -1;
    let cancelled = false;
    const status = createStatus();
    const grid = h("div", { class: "pages" });
    const save = button("Save PDF", { iconName: "download", primary: true, onClick: () => output(pages.filter((p) => !p.gone), "organized") });
    const extract = button("Extract selected", { iconName: "split", onClick: () => output(pages.filter((p) => p.sel && !p.gone), "extract") });
    const work = h("div", { class: "hidden" },
      h("div", { class: "panel row between" },
        h("div", { class: "row" },
          button("Rotate all left", { iconName: "rotl", onClick: () => { pages.forEach((p) => (p.rotate -= 90)); draw(); } }),
          button("Rotate all right", { iconName: "rotr", onClick: () => { pages.forEach((p) => (p.rotate += 90)); draw(); } }),
          button("Select all", { onClick: () => { const all = pages.every((p) => p.sel); pages.forEach((p) => (p.sel = !all)); draw(); } }),
          button("Delete selected", { iconName: "trash", onClick: () => { pages.forEach((p) => p.sel && (p.gone = true, p.sel = false)); draw(); } })),
        h("div", { class: "row" }, extract, save)),
      h("p", { class: "hint", text: "Click a page to select it. Drag to reorder, or use the arrows." }),
      grid);

    async function open([f]) {
      if (!f) return status.error("That isn't a PDF.");
      await run(status, "Opening…", async (progress) => {
        const bytes = await readBytes(f);
        const doc = await openPdf(bytes);
        file = { name: f.name, bytes };
        pages = [];
        work.classList.remove("hidden");
        for (let n = 1; n <= doc.numPages && !cancelled; n++) {
          progress(`Drawing page ${n} of ${doc.numPages}…`);
          const { canvas } = await renderPage(doc, n, { fit: 150 });
          pages.push({ index: n - 1, rotate: 0, gone: false, sel: false, canvas });
          if (n === 1 || n % 6 === 0 || n === doc.numPages) draw();
        }
        doc.destroy();
        status.clear();
      });
    }

    function moveTo(from, to) {
      if (from === to || to < 0 || to >= pages.length) return;
      const [p] = pages.splice(from, 1);
      pages.splice(to, 0, p);
      draw();
    }

    function card(p, i) {
      const turn = ((p.rotate % 360) + 360) % 360;
      p.canvas.className = turn ? `r${turn}` : "";
      const el = h("div", {
        class: `page${p.sel ? " sel" : ""}${p.gone ? " gone" : ""}`, draggable: "true", role: "button", tabindex: "0",
        "aria-pressed": String(p.sel), "aria-label": `Page ${p.index + 1}${p.gone ? ", deleted" : ""}`,
        onClick: (e) => { if (!e.target.closest("button")) { p.sel = !p.sel; draw(); } },
        onKeydown: (e) => { if ((e.key === " " || e.key === "Enter") && e.target === el) { e.preventDefault(); p.sel = !p.sel; draw(); } },
        onDragstart: () => (dragFrom = i),
        onDragover: (e) => { e.preventDefault(); el.classList.add("drag-over"); },
        onDragleave: () => el.classList.remove("drag-over"),
        onDrop: (e) => { e.preventDefault(); moveTo(dragFrom, i); },
      },
        h("div", { class: "frame" }, p.canvas),
        h("div", { class: "num", text: `Page ${p.index + 1}${p.gone ? " (deleted)" : ""}` }),
        h("div", { class: "tools" },
          button("Move earlier", { iconName: "left", iconOnly: true, onClick: () => moveTo(i, i - 1) }),
          button("Rotate left", { iconName: "rotl", iconOnly: true, onClick: () => { p.rotate -= 90; draw(); } }),
          button("Rotate right", { iconName: "rotr", iconOnly: true, onClick: () => { p.rotate += 90; draw(); } }),
          p.gone ? button("Restore page", { iconName: "undo", iconOnly: true, onClick: () => { p.gone = false; draw(); } })
            : button("Delete page", { iconName: "trash", iconOnly: true, cls: "danger", onClick: () => { p.gone = true; p.sel = false; draw(); } }),
          button("Move later", { iconName: "right", iconOnly: true, onClick: () => moveTo(i, i + 1) })));
      return el;
    }

    function draw() {
      grid.replaceChildren(...pages.map(card));
      const kept = pages.filter((p) => !p.gone).length;
      save.disabled = kept === 0;
      extract.disabled = !pages.some((p) => p.sel && !p.gone);
    }

    async function output(list, suffix) {
      await run(status, "Building your PDF…", async () => {
        const out = await rebuildPages(file.bytes, list.map((p) => ({ index: p.index, rotate: p.rotate })));
        status.done({ title: `Done: ${list.length} page${list.length === 1 ? "" : "s"}.`, files: [{ name: `${stem(file.name)}-${suffix}.pdf`, bytes: out }] });
      });
    }

    root.append(dropZone({ title: "Choose a PDF or drop it here", accept: ".pdf,application/pdf", filter: isPdf, onFiles: open }), work, status.el);
    return () => { cancelled = true; };
  },
};
