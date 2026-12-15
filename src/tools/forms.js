// Fill forms: shows every fillable field of a PDF as a normal web form.
import { h, button } from "../ui/dom.js";
import { dropZone, isPdf, readBytes, stem } from "../ui/files.js";
import { createStatus, run } from "../ui/status.js";
import { readFields, fillFields } from "../core/forms.js";

let nextId = 0;

/** One input for one PDF field. Returns [element, () => value]. */
function fieldInput(f) {
  const id = `field-${nextId++}`; // links the label to its input
  if (f.type === "checkbox") {
    const box = h("input", { type: "checkbox", id, checked: f.value || null });
    return [h("label", { class: "check", for: id }, box, f.name), () => box.checked];
  }
  let input;
  if (f.type === "text") {
    input = f.multiline ? h("textarea", { id }) : h("input", { type: "text", id });
    input.value = f.value;
  } else {
    input = h("select", { id }, h("option", { value: "", text: "(none)" }), f.options.map((o) => h("option", { value: o, text: o })));
    input.value = f.value;
  }
  return [h("label", { class: "field", for: id }, f.name, input), () => input.value];
}

export default {
  id: "forms",
  title: "Fill forms",
  blurb: "Type into a PDF's form fields, tick boxes and pick options, then save.",
  icon: "form",
  mount(root) {
    let file = null;
    let readers = [];
    const status = createStatus();
    const fieldsBox = h("div", { class: "stack" });
    const flatten = h("input", { type: "checkbox" });
    const go = button("Save filled PDF", { iconName: "download", primary: true, onClick: save });
    const work = h("div", { class: "panel stack hidden" }, fieldsBox,
      h("label", { class: "check" }, flatten, "Lock the answers (flatten) so they can't be changed later"),
      h("div", { class: "row" }, go));

    async function open([f]) {
      if (!f) return status.error("That isn't a PDF.");
      await run(status, "Reading the form…", async () => {
        const bytes = await readBytes(f);
        const fields = await readFields(bytes);
        file = { name: f.name, bytes };
        fieldsBox.replaceChildren();
        if (fields.length === 0) {
          work.classList.add("hidden");
          status.warn("This PDF has no fillable fields. To type on it anyway, use ", h("a", { href: "#/sign", text: "Sign & edit" }), ".");
          return;
        }
        readers = fields.map((fd) => { const [el, read] = fieldInput(fd); fieldsBox.append(el); return [fd.name, read]; });
        fieldsBox.prepend(h("p", { class: "hint", text: `${fields.length} field${fields.length === 1 ? "" : "s"} found in ${f.name}.` }));
        work.classList.remove("hidden");
        status.clear();
      });
    }

    async function save() {
      await run(status, "Saving…", async () => {
        const values = Object.fromEntries(readers.map(([name, read]) => [name, read()]));
        const out = await fillFields(file.bytes, values, { flatten: flatten.checked });
        status.done({ title: "Your form is filled in.", files: [{ name: `${stem(file.name)}-filled.pdf`, bytes: out }] });
      });
    }

    root.append(dropZone({ title: "Choose a PDF form or drop it here", accept: ".pdf,application/pdf", filter: isPdf, onFiles: open }), work, status.el);
  },
};
