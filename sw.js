/* Deixa a plataforma abrir sem internet. Guarda só as páginas e imagens do site; dados e exames nunca passam por aqui. */
const CAIXA = "top-v14";
const BASE = ["./", "index.html", "cronograma.html", "config.js", "assets/theme.css", "assets/plataforma.js", "assets/vendor/supabase-2.120.1.js", "assets/vendor/xlsx-js-style-1.2.0.js", "assets/jspdf.umd.min.js", "assets/relatorio.js", "assets/relatorio-fontes.js"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(BASE))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (/\/(teste|novo)\//.test(u.pathname)) return;
  if (e.request.method !== "GET" || (u.origin !== location.origin && !/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  e.respondWith((async () => {
    const c = await caches.open(CAIXA), guarda = () => c.match(e.request, { ignoreSearch: true });
    const rede = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    const lenta = new Promise((ok) => setTimeout(ok, 5000)).then(guarda);
    try { return (await Promise.race([rede, lenta])) || (await rede); } catch (x) { const g = await guarda(); if (g) return g; throw x; }
  })());
});
