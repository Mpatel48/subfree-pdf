// Images to PDF: photos, scans or screenshots into one PDF, one picture per page.
import { h, button, segmented } from "../ui/dom.js";
import { dropZone, isImage } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { loadImage } from "../ui/images.js";
import { imagesToPdf } from "../core/images.js";

export default {
  id: "images",
  title: "Images to PDF",
  blurb: "Turn photos, scans or screenshots into one PDF, one picture per page.",
  icon: "image",
  mount(root) {
    /** @type {{name: string, img: Awaited<ReturnType<typeof loadImage>>}[]} */
    let items = [];
    const status = createStatus();
    const list = h("ul", { class: "files" });
    const size = segmented([["a4", "A4"], ["letter", "Letter"], ["fit", "Same as picture"]], "a4");
    const margin = segmented([["0", "No margin"], ["24", "Small margin"], ["54", "Big margin"]], "24");
    const go = button("Make PDF", { iconName: "image", primary: true, onClick: make });

    async function add(files, rejected) {
      await run(status, "Reading pictures…", async () => {
        for (const f of files) items.push({ name: f.name, img: await loadImage(f) });
        rejected.length ? status.warn(`Skipped ${rejected.length} file(s) that aren't pictures.`) : status.clear();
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
        h("img", { class: "thumb", src: it.img.url, alt: "" }),
        h("div", { class: "name" }, h("div", { text: it.name }), h("div", { class: "meta", text: `${it.img.width} × ${it.img.height}` })),
        button("Move up", { iconName: "up", iconOnly: true, onClick: () => move(i, -1) }),
        button("Move down", { iconName: "down", iconOnly: true, onClick: () => move(i, 1) }),
        button("Remove", { iconName: "trash", iconOnly: true, cls: "danger", onClick: () => { URL.revokeObjectURL(it.img.url); items.splice(i, 1); draw(); } }))));
      go.disabled = items.length === 0;
    }

    async function make() {
      await run(status, "Making your PDF…", async () => {
        const out = await imagesToPdf(items.map((it) => it.img), { size: size.value(), margin: Number(margin.value()) });
        status.done({ title: `Made a ${items.length}-page PDF.`, files: [{ name: "images.pdf", bytes: out }] });
      });
    }

    draw();
    root.append(
      dropZone({ title: "Choose pictures or drop them here", note: "JPG, PNG, WebP and more. Add as many as you like.", accept: "image/*", multiple: true, filter: isImage, onFiles: add }),
      h("div", { class: "panel stack" }, list,
        h("label", { class: "field" }, "Page size", size.el),
        h("label", { class: "field" }, "Margin", margin.el),
        h("div", { class: "row" }, go)),
      status.el);
    return () => items.forEach((it) => URL.revokeObjectURL(it.img.url));
  },
};
