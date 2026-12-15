// Tiny DOM helpers. Text always goes in through textContent, so file names can never inject markup.
import { ICONS } from "./icons.js";

/**
 * Creates an element. props: class, text, on{Event} handlers, any other key becomes an attribute (false/null skips it).
 * Children may be nodes, strings or arrays of them; null/false are skipped.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** An inline SVG icon from the fixed set in icons.js. */
export function icon(name) {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}

/** A button with an icon and a label (the label is the accessible name; `iconOnly` hides it visually via title). */
export function button(label, { iconName, onClick, primary = false, iconOnly = false, cls = "" } = {}) {
  return h("button", {
    type: "button",
    class: ["btn", primary && "primary", iconOnly && "icon", cls].filter(Boolean).join(" "),
    title: iconOnly ? label : null,
    "aria-label": iconOnly ? label : null,
    onClick,
  }, iconName && icon(iconName), !iconOnly && label);
}

/** A segmented choice control. Returns { el, value() }. */
export function segmented(options, initial, onChange = () => {}) {
  let value = initial;
  const buttons = options.map(([v, label]) => h("button", { type: "button", "aria-pressed": String(v === value), onClick: () => {
    value = v;
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === v)));
    onChange(v);
  } }, label));
  return { el: h("div", { class: "seg", role: "group" }, buttons), value: () => value };
}
