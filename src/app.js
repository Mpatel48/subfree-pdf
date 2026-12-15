// App shell: the home grid and hash routing (#/merge, #/sign...). Each tool lives in src/tools/.
import { h, icon } from "./ui/dom.js";
import merge from "./tools/merge.js";
import organize from "./tools/organize.js";
import split from "./tools/split.js";
import compress from "./tools/compress.js";
import sign from "./tools/sign.js";
import forms from "./tools/forms.js";
import images from "./tools/images.js";
import toImages from "./tools/to-images.js";

const TOOLS = [merge, organize, split, compress, sign, forms, images, toImages];
const view = document.getElementById("view");
let cleanup = null;

function home() {
  document.title = "SubFree PDF: free PDF tools that never upload your files";
  return [
    h("section", { class: "hero" },
      h("h1", {}, "Stop paying for ", h("em", { text: "PDF tools" }), "."),
      h("p", { text: "Merge, split, compress, sign and fill PDFs for free. It all runs inside your browser, so your files never leave your device." })),
    h("div", { class: "grid" }, TOOLS.map((t) => h("a", { class: "tool-card", href: `#/${t.id}` },
      h("div", { class: "ic" }, icon(t.icon)), h("h2", { text: t.title }), h("p", { text: t.blurb })))),
    h("section", { class: "facts" },
      h("div", {}, h("b", { text: "No uploads" }), "The page is blocked from sending data anywhere. Check it in your browser's network tab."),
      h("div", {}, h("b", { text: "No account, no limits" }), "No sign-up, no watermark, no daily cap."),
      h("div", {}, h("b", { text: "Works offline" }), "Once you have used it, it keeps working without internet."),
      h("div", {}, h("b", { text: "Open source" }), "MIT licensed. Read every line on GitHub.")),
  ];
}

function route() {
  cleanup?.();
  cleanup = null;
  const id = location.hash.replace(/^#\/?/, "");
  const tool = TOOLS.find((t) => t.id === id);
  if (!tool) {
    view.replaceChildren(...home());
  } else {
    document.title = `${tool.title} · SubFree PDF`;
    const body = h("div");
    view.replaceChildren(
      h("a", { class: "back", href: "#/" }, icon("back"), "All tools"),
      h("div", { class: "tool-head" }, h("h1", { text: tool.title }), h("p", { text: tool.blurb })),
      body);
    cleanup = tool.mount(body) ?? null;
  }
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
route();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Offline mode unavailable:", err));
}
