// Saytni internetsiz ham ochish uchun kesh
const CACHE = "sanoq-1";
const LIBS = [
  "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
  "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js",
];
const HOSTS = ["cdn.sheetjs.com", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];
const good = (r) => (r.ok && !r.redirected) || r.type === "opaque";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    const page = await fetch("/", { cache: "reload" });
    if (page.ok && !page.redirected) await c.put("/", page);
    await Promise.all(LIBS.map(async (url) => {
      const res = await fetch(url).catch(() => fetch(url, { mode: "no-cors" }));
      if (good(res)) await c.put(url, res);
    }));
    await self.skipWaiting();
  }));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (req.mode === "navigate" && url.origin === location.origin) {
    // Sahifa: avval internet (4 soniya), bo'lmasa kesh
    const net = fetch(req).then(async (res) => {
      if (res.ok && !res.redirected) await (await caches.open(CACHE)).put("/", res.clone());
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    const late = new Promise((r) => setTimeout(r, 4000)).then(() => caches.match("/"));
    e.respondWith(Promise.race([net, late.then((r) => r || net)]).catch(async () => (await caches.match("/")) || Response.error()));
  } else if (HOSTS.includes(url.hostname)) {
    // Kutubxona va shriftlar: avval kesh
    e.respondWith(caches.match(req.url).then((hit) => hit || fetch(req).then(async (res) => {
      if (good(res)) await (await caches.open(CACHE)).put(req.url, res.clone());
      return res;
    })));
  }
});
