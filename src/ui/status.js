// The busy / error / result area under each tool.
import { h, button } from "./dom.js";
import { download, formatSize } from "./files.js";

/** Returns an element plus methods to show what's happening. */
export function createStatus() {
  const el = h("div", { "aria-live": "polite" });
  const show = (node) => el.replaceChildren(node ?? "");
  return {
    el,
    clear: () => show(null),
    busy: (msg) => show(h("div", { class: "status busy" }, h("div", { class: "spinner" }), h("span", { text: msg }))),
    /** Messages may mix strings and nodes (e.g. a link). */
    error: (...parts) => show(h("div", { class: "status error", role: "alert" }, parts)),
    warn: (...parts) => show(h("div", { class: "status warn" }, parts)),
    /**
     * @param {{title: string, notes?: (string|Node)[], files: {name: string, bytes: Uint8Array}[]}} r
     */
    done({ title, notes = [], files }) {
      show(h("div", { class: "result" },
        h("h3", { text: title }),
        notes.length > 0 && h("ul", {}, notes.map((n) => h("li", {}, n))),
        h("div", { class: "row" }, files.map((f) => button(`Download ${f.name} (${formatSize(f.bytes.length)})`, {
          iconName: "download", primary: true, onClick: () => download(f.bytes, f.name),
        })))));
    },
  };
}

/**
 * Runs a tool action with the busy state, turning any thrown error into a plain message.
 * @param {ReturnType<typeof createStatus>} status
 * @param {string} busyMsg
 * @param {(progress: (msg: string) => void) => Promise<void>} fn
 */
export async function run(status, busyMsg, fn) {
  status.busy(busyMsg);
  try {
    await fn((msg) => status.busy(msg));
  } catch (err) {
    console.error(err);
    status.error(err?.message || "Something went wrong. Try again with a different file.");
  }
}
