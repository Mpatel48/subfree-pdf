// Sign & edit: place typed text, dates, signatures, pictures, white-out and highlight boxes on pages, then save.
// Items are kept in "display points": the page as it is shown (rotation applied), 1 unit = 1 PDF point, origin top-left.
// On save, PDF.js's viewport converts them to the PDF's own coordinates (bottom-left origin, before page rotation).
import { h, button } from "../ui/dom.js";
import { dropZone, isPdf, readBytes, stem } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { openPdf, renderPage, canvasBytes } from "../ui/pdfview.js";
import { toPng } from "../ui/images.js";
import { applyStamps, fitsStandardFont } from "../core/stamps.js";

const TEXT_FONT = "Helvetica, Arial, sans-serif"; // Arial has Helvetica's widths, so on-screen text matches the saved PDF
const COLORS = [["#111111", "Black"], ["#1d4ed8", "Blue"], ["#b91c1c", "Red"]];

/** Where the first baseline sits inside a line box, as a fraction of the font size (CSS line-height 1.2). */
function baselineRatio() {
  const probe = h("div", { class: "item text" }, "x", h("span"));
  probe.style.fontSize = "100px";
  probe.style.visibility = "hidden";
  probe.lastChild.style.display = "inline-block"; // an empty inline-block's bottom edge sits on the baseline
  document.body.append(probe);
  const r = probe.lastChild.offsetTop / 100;
  probe.remove();
  return r || 0.9;
}

/** Text drawn into a transparent PNG, for characters the built-in PDF font can't draw (Arabic, Hindi, emoji...). */
async function textPicture(text, size, color) {
  const k = 4; // pixels per point, so it stays sharp when printed
  const lines = text.split("\n");
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const font = `${size * k}px ${TEXT_FONT}`;
  ctx.font = font;
  const w = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
  c.width = Math.ceil(w);
  c.height = Math.ceil(lines.length * size * 1.2 * k);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, 0, (i + 0.5) * size * 1.2 * k));
  return { png: await canvasBytes(c), w: c.width / k, h: c.height / k };
}

/** Crops a drawn signature to its ink, plus a small margin. Returns PNG bytes and size, or null if empty. */
async function trimmed(canvas) {
  const { width, height } = canvas;
  const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (x1 < 0) return null;
  const pad = 6;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { png: await canvasBytes(out), width: out.width, height: out.height };
}

/** The signature dialog: draw with a finger/mouse or type a name. Resolves with {png, width, height} or null. */
function askSignature(color) {
  return new Promise((resolve) => {
    const pad = h("canvas", { class: "pad", "aria-label": "Signature pad: draw your signature here" });
    const typed = h("input", { type: "text", placeholder: "Type your name", "aria-label": "Your name" });
    const preview = h("div", { class: "typed-sig", "aria-hidden": "true" });
    typed.addEventListener("input", () => (preview.textContent = typed.value));
    const drawPane = h("div", { class: "stack" }, pad, h("div", { class: "row" }, button("Clear", { iconName: "trash", onClick: () => pad.getContext("2d").clearRect(0, 0, pad.width, pad.height) })));
    const typePane = h("div", { class: "stack hidden" }, typed, preview);
    let mode = "draw";
    const tab = (m, label) => h("button", { type: "button", "aria-pressed": String(m === mode), onClick: (e) => {
      mode = m;
      [...e.target.parentNode.children].forEach((b) => b.setAttribute("aria-pressed", String(b === e.target)));
      drawPane.classList.toggle("hidden", m !== "draw");
      typePane.classList.toggle("hidden", m !== "type");
      if (m === "type") typed.focus();
    } }, label);
    const dlg = h("dialog", {},
      h("h2", { text: "Your signature" }),
      h("div", { class: "stack" },
        h("div", { class: "seg" }, tab("draw", "Draw"), tab("type", "Type")),
        drawPane, typePane,
        h("div", { class: "row between" },
          h("span", { class: "hint", text: "Kept only on this page, never saved or sent." }),
          h("div", { class: "row" }, button("Cancel", { onClick: () => finish(null) }), button("Use signature", { iconName: "check", primary: true, onClick: use })))));
    document.body.append(dlg);
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); finish(null); });
    dlg.showModal();

    const dpr = window.devicePixelRatio || 1;
    const rect = pad.getBoundingClientRect();
    pad.width = Math.round(rect.width * dpr);
    pad.height = Math.round(rect.height * dpr);
    const ctx = pad.getContext("2d");
    Object.assign(ctx, { lineWidth: 2.6 * dpr, lineCap: "round", lineJoin: "round", strokeStyle: color });
    let last = null;
    const at = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
    pad.addEventListener("pointerdown", (e) => { pad.setPointerCapture(e.pointerId); last = at(e); });
    pad.addEventListener("pointermove", (e) => {
      if (!last) return;
      const p = at(e);
      ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke();
      last = p;
    });
    pad.addEventListener("pointerup", () => (last = null));

    async function use() {
      let source = pad;
      if (mode === "type") {
        if (!typed.value.trim()) return typed.focus();
        source = document.createElement("canvas");
        source.width = 1400; source.height = 260;
        const t = source.getContext("2d");
        t.font = `110px ${getComputedStyle(preview).fontFamily}`;
        t.fillStyle = color;
        t.textBaseline = "middle";
        t.fillText(typed.value, 20, 130);
      }
      const sig = await trimmed(source);
      if (!sig) return; // nothing drawn yet
      finish(sig);
    }
    function finish(v) { dlg.close(); dlg.remove(); resolve(v); }
  });
}

export default {
  id: "sign",
  title: "Sign & edit",
  blurb: "Sign, type text, add the date or a picture, white-out mistakes, highlight lines.",
  icon: "sign",
  mount(root) {
    let file = null; // {name, bytes}
    let doc = null;
    let pageNo = 1;
    let scale = 1;
    let pageSize = { w: 0, h: 0 }; // current page in display points
    let color = COLORS[0][0];
    let fontSize = 14;
    let activeId = null;
    let nextId = 1;
    /** @type {{id: number, page: number, kind: "text"|"image"|"box", x: number, y: number, w: number, h: number, text?: string, size?: number, color?: string, png?: Uint8Array, url?: string, style?: "white"|"mark"}[]} */
    let items = [];
    const BASE = baselineRatio();
    const status = createStatus();
    const stage = h("div", { class: "stage" });
    const pageLabel = h("span", { class: "hint" });
    const prev = button("Previous page", { iconName: "left", iconOnly: true, onClick: () => show(pageNo - 1) });
    const next = button("Next page", { iconName: "right", iconOnly: true, onClick: () => show(pageNo + 1) });
    const picInput = h("input", { type: "file", accept: "image/*", class: "hidden", onChange: addPicture });
    const sizeSel = h("select", { "aria-label": "Text size", onChange: () => { fontSize = Number(sizeSel.value); const it = active(); if (it?.kind === "text") { it.size = fontSize; draw(); } } },
      [10, 12, 14, 18, 24, 32].map((s) => h("option", { value: s, text: `${s} pt`, selected: s === fontSize || null })));
    const colorSel = h("select", { "aria-label": "Colour", onChange: () => { color = colorSel.value; const it = active(); if (it?.kind === "text") { it.color = color; draw(); } } },
      COLORS.map(([v, label]) => h("option", { value: v, text: label })));
    const bar = h("div", { class: "panel row between editor-bar" },
      h("div", { class: "row tools-row" },
        button("Signature", { iconName: "pen", onClick: addSignature }),
        button("Text", { iconName: "text", onClick: () => addText("Type here") }),
        button("Date", { iconName: "calendar", onClick: () => addText(new Date().toLocaleDateString()) }),
        button("Picture", { iconName: "image", onClick: () => picInput.click() }),
        button("White-out", { iconName: "box", onClick: () => addBox("white") }),
        button("Highlight", { iconName: "mark", onClick: () => addBox("mark") }),
        sizeSel, colorSel, picInput),
      h("div", { class: "row nav-row" }, h("div", { class: "row" }, prev, pageLabel, next), button("Save PDF", { iconName: "download", primary: true, onClick: save })));
    const work = h("div", { class: "hidden" }, bar,
      h("p", { class: "hint", text: "Drag things to move them, use the round handle to resize, double-click text to edit it. Delete removes the selected item." }),
      h("p", { class: "hint", text: "White-out only covers text: the words underneath are still in the file. Don't use it to hide passwords, ID numbers or other private details." }),
      h("div", { class: "stage-wrap" }, stage));

    const active = () => items.find((i) => i.id === activeId);
    const place = (w, h2) => ({ x: Math.max(0, (pageSize.w - w) / 2), y: Math.max(0, pageSize.h * 0.4 - h2 / 2) });

    function addText(text) {
      const it = { id: nextId++, page: pageNo - 1, kind: "text", text, size: fontSize, color, w: 0, h: 0, ...place(120, fontSize) };
      items.push(it);
      activeId = it.id;
      draw();
      if (text === "Type here") startEditing(it);
    }
    function addBox(style) {
      items.push({ id: nextId++, page: pageNo - 1, kind: "box", style, w: 140, h: style === "mark" ? 16 : 30, ...place(140, 30) });
      activeId = items.at(-1).id;
      draw();
    }
    function addImage({ png, width, height }) {
      const w = Math.min(180, pageSize.w * 0.5);
      const hh = (w * height) / width;
      items.push({ id: nextId++, page: pageNo - 1, kind: "image", png, url: URL.createObjectURL(new Blob([png], { type: "image/png" })), w, h: hh, ...place(w, hh) });
      activeId = items.at(-1).id;
      draw();
    }
    async function addSignature() {
      const sig = await askSignature(color);
      if (sig) addImage(sig);
    }
    async function addPicture() {
      const f = picInput.files[0];
      picInput.value = "";
      if (!f) return;
      try { addImage(await toPng(f)); } catch (e) { status.error(e.message); }
    }

    function startEditing(it) {
      const el = stage.querySelector(`[data-id="${it.id}"]`);
      // Take the resize handle and remove button out while typing, or their text ("×") becomes part of the item's text.
      el.querySelectorAll(".grip, .x").forEach((n) => n.remove());
      el.contentEditable = "plaintext-only";
      el.focus();
      const sel = getSelection();
      sel.selectAllChildren(el);
      el.addEventListener("blur", () => {
        it.text = el.innerText.replace(/\n$/, "");
        if (!it.text.trim()) items = items.filter((i) => i !== it);
        // Blur can fire while draw() is removing this element; redraw after that finishes, not inside it.
        queueMicrotask(() => draw());
      }, { once: true });
    }

    /** Pointer drag for moving (mode "move") or resizing (mode "size") an item. */
    function drag(e, it, mode) {
      e.preventDefault();
      e.stopPropagation();
      activeId = it.id;
      const start = { x: e.clientX, y: e.clientY, it: { ...it } };
      const el = e.currentTarget.closest(".item");
      el.setPointerCapture(e.pointerId);
      const moveFn = (ev) => {
        const dx = (ev.clientX - start.x) / scale;
        const dy = (ev.clientY - start.y) / scale;
        if (mode === "move") {
          it.x = Math.min(Math.max(start.it.x + dx, -it.w / 2), pageSize.w - it.w / 2);
          it.y = Math.min(Math.max(start.it.y + dy, -it.h / 2), pageSize.h - it.h / 2);
        } else if (it.kind === "text") {
          it.size = Math.max(6, Math.min(96, start.it.size * (1 + dy / Math.max(10, start.it.h))));
        } else if (it.kind === "image") {
          it.w = Math.max(10, start.it.w + dx);
          it.h = (it.w * start.it.h) / start.it.w;
        } else {
          it.w = Math.max(6, start.it.w + dx);
          it.h = Math.max(4, start.it.h + dy);
        }
        position(el, it);
      };
      const up = () => { el.removeEventListener("pointermove", moveFn); el.removeEventListener("pointerup", up); draw(); };
      el.addEventListener("pointermove", moveFn);
      el.addEventListener("pointerup", up);
      draw(it.id);
    }

    function position(el, it) {
      el.style.left = `${it.x * scale}px`;
      el.style.top = `${it.y * scale}px`;
      if (it.kind === "text") {
        el.style.fontSize = `${it.size * scale}px`;
        el.style.color = it.color;
      } else {
        el.style.width = `${it.w * scale}px`;
        el.style.height = `${it.h * scale}px`;
      }
    }

    /** Redraws the items of the current page. `keep` is an item id whose element should survive (mid-drag). */
    function draw(keep) {
      stage.querySelectorAll(".item").forEach((el) => { if (Number(el.dataset.id) !== keep) el.remove(); });
      for (const it of items.filter((i) => i.page === pageNo - 1)) {
        if (it.id === keep) { stage.querySelector(`[data-id="${it.id}"]`).classList.toggle("active", true); continue; }
        const el = h("div", { class: `item ${it.kind}${it.style ? ` ${it.style}` : ""}${it.id === activeId ? " active" : ""}`, "data-id": it.id, tabindex: "0",
          role: "group", "aria-label": it.kind === "text" ? `Text: ${it.text}` : it.kind === "image" ? "Picture" : it.style === "mark" ? "Highlight" : "White-out",
          onPointerdown: (e) => { if (e.target.closest(".grip,.x") || el.isContentEditable) return; drag(e, it, "move"); },
          onDblclick: () => it.kind === "text" && startEditing(it),
          onFocus: () => { if (activeId !== it.id) { activeId = it.id; stage.querySelectorAll(".item").forEach((x) => x.classList.toggle("active", x === el)); } },
        },
          it.kind === "text" ? it.text : null,
          it.kind === "image" ? h("img", { src: it.url, alt: "" }) : null,
          h("span", { class: "grip", "aria-hidden": "true", onPointerdown: (e) => drag(e, it, "size") }),
          h("button", { type: "button", class: "x", "aria-label": "Remove", text: "×", onPointerdown: (e) => e.stopPropagation(), onClick: () => remove(it) }));
        position(el, it);
        stage.append(el);
        if (it.kind === "text") { it.w = el.offsetWidth / scale; it.h = el.offsetHeight / scale; }
      }
    }

    function remove(it) {
      if (it.url) URL.revokeObjectURL(it.url);
      items = items.filter((i) => i !== it);
      activeId = null;
      draw();
    }

    async function show(n) {
      if (!doc || n < 1 || n > doc.numPages) return;
      pageNo = n;
      activeId = null;
      const avail = Math.min(900, stage.parentNode.clientWidth - 34);
      const first = await doc.getPage(n);
      const base = first.getViewport({ scale: 1 });
      scale = Math.max(0.3, avail / base.width);
      const { canvas, viewport } = await renderPage(doc, n, { scale });
      pageSize = { w: viewport.width / scale, h: viewport.height / scale };
      stage.style.width = `${viewport.width}px`;
      stage.style.height = `${viewport.height}px`;
      stage.replaceChildren(canvas);
      pageLabel.textContent = `Page ${n} of ${doc.numPages}`;
      prev.disabled = n === 1;
      next.disabled = n === doc.numPages;
      draw();
    }

    async function open([f]) {
      if (!f) return status.error("That isn't a PDF.");
      await run(status, "Opening…", async () => {
        const bytes = await readBytes(f);
        doc?.destroy();
        items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
        items = [];
        doc = await openPdf(bytes);
        file = { name: f.name, bytes };
        work.classList.remove("hidden");
        await show(1);
        status.clear();
      });
    }

    async function save() {
      document.activeElement?.blur(); // finish any text edit first
      await run(status, "Saving…", async () => {
        if (items.length === 0) throw new Error("Add a signature, text or box first.");
        const stamps = [];
        for (const it of items) {
          const page = await doc.getPage(it.page + 1);
          const vp = page.getViewport({ scale: 1 });
          const pt = (x, y) => vp.convertToPdfPoint(x, y);
          if (it.kind === "box") {
            const [ax, ay] = pt(it.x, it.y);
            const [bx, by] = pt(it.x + it.w, it.y + it.h);
            stamps.push({ page: it.page, kind: "box", x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay),
              color: it.style === "mark" ? "#ffdd00" : "#ffffff", opacity: it.style === "mark" ? 0.4 : 1 });
          } else if (it.kind === "text" && fitsStandardFont(it.text)) {
            const [x, y] = pt(it.x, it.y + it.size * BASE);
            stamps.push({ page: it.page, kind: "text", x, y, text: it.text, size: it.size, color: it.color, rotate: page.rotate });
          } else {
            const pic = it.kind === "image" ? { png: it.png, w: it.w, h: it.h } : await textPicture(it.text, it.size, it.color);
            const [x, y] = pt(it.x, it.y + pic.h);
            stamps.push({ page: it.page, kind: "image", x, y, w: pic.w, h: pic.h, png: pic.png, rotate: page.rotate });
          }
        }
        const out = await applyStamps(file.bytes, stamps);
        status.done({ title: "Saved. Your changes are part of the PDF now.", files: [{ name: `${stem(file.name)}-signed.pdf`, bytes: out }] });
      });
    }

    const onKey = (e) => {
      const it = active();
      if (!it || document.activeElement?.isContentEditable) return;
      if (e.key === "Delete" || e.key === "Backspace") { if (document.activeElement?.closest?.(".item")) { e.preventDefault(); remove(it); } }
    };
    document.addEventListener("keydown", onKey);
    stage.addEventListener("pointerdown", (e) => { if (e.target === stage || e.target.tagName === "CANVAS") { activeId = null; draw(); } });

    root.append(dropZone({ title: "Choose a PDF or drop it here", accept: ".pdf,application/pdf", filter: isPdf, onFiles: open }), work, status.el);
    return () => {
      document.removeEventListener("keydown", onKey);
      items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
      doc?.destroy();
    };
  },
};
