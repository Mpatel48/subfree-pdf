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
  const tools = h("section", { class: "tools", id: "tools" },
    h("div", { class: "sec-head" }, h("h2", { text: "Pick a tool" }), h("span", { class: "mono", text: "Everything runs on your device" })),
    h("div", { class: "grid" }, TOOLS.map((t) => h("a", { class: "tool-card", href: `#/${t.id}` },
      h("div", { class: "ic" }, icon(t.icon)),
      h("h3", { text: t.title }),
      h("p", { text: t.blurb }),
      h("span", { class: "cta mono", text: "Open →" }),
      h("span", { class: "chev" }, icon("right"))))));
  const line = (label, price, cls) => h("div", { class: `line ${cls ?? ""}` }, h("span", { text: label }), h("span", { text: price }));
  return [
    h("section", { class: "hero" },
      h("div", { class: "copy" },
        h("p", { class: "eyebrow mono", text: "Free · Open source · Works offline" }),
        h("h1", {}, "Stop ", h("s", { text: "paying" }), " for ", h("em", { text: "PDF tools." })),
        h("p", { class: "lead", text: "Merge, split, compress, sign and fill PDFs right in your browser. No account, no watermark, no upload: your files never leave your device." }),
        h("div", { class: "ctas" },
          h("button", { type: "button", class: "btn primary pill", onClick: () => tools.scrollIntoView({ behavior: "smooth" }) }, "Pick a tool", icon("arrowDown")),
          h("span", { class: "mono soft", text: "8 tools · $0 forever" }))),
      h("div", { class: "receipt-wrap", "aria-label": "Acrobat Pro costs $239.88 a year. SubFree PDF costs nothing.", role: "img" },
        h("div", { class: "receipt mono", "aria-hidden": "true" },
          h("p", { class: "cap", text: "Your PDF bill" }),
          line("Acrobat Pro, per month", "$19.99", "full"),
          h("div", { class: "line year" }, h("span", {}, h("span", { class: "wide", text: "× 12 months" }), h("span", { class: "narrow", text: "Acrobat Pro, a year" })), h("span", { text: "$239.88" })),
          line("× 5 years", "$1,199.40", "soft full"),
          h("hr"),
          line("SubFree PDF", "$0.00", "total"),
          h("p", { class: "soft full", text: "No card. No trial. No catch." }),
          h("p", { class: "soft fine", text: "Acrobat Pro US list price, annual plan billed monthly, Dec 2026." })),
        h("span", { class: "stamp mono", "aria-hidden": "true", text: "Cancelled" }))),
    tools,
    h("section", { class: "facts" }, [
      ["No uploads", "The page is blocked from sending your files anywhere. It only ever loads its own code."],
      ["No account, no limits", "No sign-up, no watermark, no daily cap."],
      ["Works offline", "After your first visit it keeps working without internet."],
      ["Open source", "MIT licensed. Read every line on GitHub."],
    ].map(([title, body], i) => h("div", {}, h("span", { class: "num mono", text: `0${i + 1}` }), h("b", { text: title }), body))),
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
