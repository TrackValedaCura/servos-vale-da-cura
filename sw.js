/* Faz a plataforma abrir na hora e sem internet. O aparelho guarda as páginas do site e abre por elas;
   quando sai uma versão nova, ela é baixada inteira por trás e passa a valer na próxima abertura.
   Trocar o número da CAIXA a cada publicação. Dados e exames nunca passam por aqui. */
const CAIXA = "top-v82";
const NUCLEO = ["./", "index.html", "inscricao.html", "consulta.html", "painel.html", "cronograma.html", "legendarios.html", "calendario.html", "album.html", "santificacao.html", "chamada.html", "esposas.html", "curso.html", "config.js", "app.webmanifest", "app-android.webmanifest",
  "assets/theme.css", "assets/plataforma.js", "assets/ajuda.js", "assets/common.js", "assets/esposas.js", "assets/curso.js", "assets/copia.js", "assets/vendor/supabase-2.120.1.js", "assets/fontes/fontes.css",
  ...["barlow-400", "barlow-500", "barlow-600", "barlow-700", "barlow-condensed-500", "barlow-condensed-600", "barlow-condensed-700", "barlow-condensed-800"].map((n) => `assets/fontes/${n}.woff2`)];
/* Imagens e o que só serve para gerar arquivos: vem depois, sem atrasar a abertura. */
const RESTO = ["assets/escudo-vale-da-cura.png", "assets/logo-legendarios.png", "assets/logo-top.png", "assets/hero-bg.jpg", "assets/paisagem.jpg", "assets/legendario.jpg", "assets/participante-top.jpg", ...[1, 2, 5, 4].map((n) => `assets/casal-${n}.jpg`), "assets/icone-192.png", "assets/album/capa.jpg",
  "assets/vendor/xlsx-js-style-1.2.0.js", "assets/jspdf.umd.min.js", "assets/vendor/pdf-lib-1.17.1.js", "assets/relatorio.js", "assets/relatorio-fontes.js", "assets/certificado.js", "assets/certificado-arte.js",
  "assets/vendor/pdfjs-4.10.38/pdf.min.mjs", "assets/vendor/pdfjs-4.10.38/pdf.worker.min.mjs"];
const novo = (u) => new Request(u, { cache: "reload" });

self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(NUCLEO.map(novo)))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => {
  if (e.data !== "resto") return;
  e.waitUntil(caches.open(CAIXA).then(async (c) => {
    for (const u of RESTO) try { if (!(await c.match(u))) { const r = await fetch(novo(u)); if (r.ok) await c.put(u, r); } } catch (x) { /* fica para a próxima abertura */ }
  }).catch(() => {}));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  /* As fotos do álbum são muitas: só as miniaturas vistas ficam no aparelho. */
  if (/\/assets\/album\/\d+\/\d+\.jpg$/.test(u.pathname)) return;
  /* Link antigo (/novo/): leva para o endereço de hoje, também sem internet. */
  if (e.request.mode === "navigate" && u.origin === location.origin && /\/novo\//.test(u.pathname)) { e.respondWith(Response.redirect(u.href.replace("/novo/", "/"), 302)); return; }
  if (e.request.method !== "GET" || u.origin !== location.origin || /\/(teste|novo)\//.test(u.pathname)) return;
  e.respondWith((async () => {
    let c = null;
    /* Aparelho sem espaço ou em aba anônima pode recusar a cópia: aí vai direto pela internet. */
    try { c = await caches.open(CAIXA); const g = await c.match(e.request, { ignoreSearch: true }); if (g) return g; } catch (x) { c = null; }
    let r;
    /* Sem internet, um endereço do site que não existe na cópia leva para o início em vez da tela de erro. */
    try { r = await fetch(e.request); } catch (x) { if (c && e.request.mode === "navigate" && await c.match("./")) return Response.redirect(self.registration.scope, 302); throw x; }
    if (c && r.ok && r.status === 200 && !r.redirected) { const copia = r.clone(); e.waitUntil(c.put(e.request, copia).catch(() => {})); }
    return r;
  })());
});
