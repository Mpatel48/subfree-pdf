// Offline support. On install it stores the whole app (PRECACHE), so every tool works offline after the first visit.
// Requests go to the network first (so updates show up straight away) and fall back to the stored copy offline.
// Only this site's own files are cached; there is nothing else to fetch. test/sw.test.js keeps PRECACHE complete.
const CACHE = "subfree-pdf-v2";
const PRECACHE = [
  "./",
  "index.html",
  "css/app.css",
  "icon.svg",
  "manifest.webmanifest",
  "src/app.js",
  "src/core/forms.js",
  "src/core/images.js",
  "src/core/pages.js",
  "src/core/ranges.js",
  "src/core/stamps.js",
  "src/tools/compress.js",
  "src/tools/forms.js",
  "src/tools/images.js",
  "src/tools/merge.js",
  "src/tools/organize.js",
  "src/tools/sign.js",
  "src/tools/split.js",
  "src/tools/to-images.js",
  "src/ui/dom.js",
  "src/ui/files.js",
  "src/ui/icons.js",
  "src/ui/images.js",
  "src/ui/pdfview.js",
  "src/ui/status.js",
  "vendor/fflate.js",
  "vendor/pdf-lib.esm.min.js",
  "vendor/pdfjs/pdf.min.mjs",
  "vendor/pdfjs/pdf.worker.min.mjs",
  "vendor/fonts/geist.woff2",
  "vendor/fonts/geist-mono.woff2",
  "vendor/fonts/instrument-serif-400.woff2",
  "vendor/fonts/instrument-serif-400-italic.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
    }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit ?? Response.error())));
});
