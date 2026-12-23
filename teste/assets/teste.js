/* Link de teste: imita o banco dentro do navegador. Nada sai do aparelho e tudo volta ao começo quando a página é recarregada. */
(function () {
  const ACESSOS = [{"n":"Geral Exemplo","num":"1001","doc":"01011981","cargo":"Coordenador Geral","t":"Vê e faz tudo"},{"n":"Hakuna Exemplo","num":"1002","doc":"02021982","cargo":"Coordenador dos Hakunas","t":"Triagem médica e decisão"},{"n":"Adm Exemplo","num":"1003","doc":"03031983","cargo":"Equipe do ADM","t":"Controle do ADM e cronograma"},{"n":"Coordenador Exemplo","num":"1004","doc":"04041984","cargo":"Coordenador da segurança","t":"Seleção, só com as pendências da própria área"}], PESSOAS = [["legendario","5005","1974-05-14","André Exemplo Farias","Legendário selecionado, ainda sem enviar nada"],["participante","00000030694","1981-06-15","Felipe Exemplo Alves","Participante, ainda sem enviar nada"],["participante","00000030422","1991-04-13","Davi Exemplo Gomes","Participante que respondeu e não enviou os exames"]];
  /* O que o teste guarda no aparelho não se mistura com o site de verdade, que fica no mesmo endereço. */
  for (const m of ["getItem", "setItem", "removeItem"]) { const o = Storage.prototype[m]; Storage.prototype[m] = function (k, ...r) { return o.call(this, "teste:" + k, ...r); }; }
  let raiz = window; try { while (raiz.parent !== raiz && raiz.parent.location.origin === location.origin) raiz = raiz.parent; } catch (e) {}
  const eu = raiz === window;
  if (eu) try { Object.keys(localStorage).filter((k) => k.startsWith("teste:")).forEach((k) => localStorage.removeItem(k.slice(6))); } catch (e) {}

  if (eu) {
    const base = new URL("assets/banco/", location.href);
    const pega = async (f, gz) => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(f); if (!gz) return r; return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))); };
    let fila = Promise.resolve();
    window.BANCO = {
      arq: new Map(), sessao: null, ouvintes: new Set(), canais: new Set(),
      db: (async () => {
        const [{ PGlite }, w, d, z] = await Promise.all([import(new URL("index.js", base)), pega("pglite.wasm").then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b)), pega("pglite.data.gz", 1).then((r) => r.blob()), pega("dados.tar.gz").then((r) => r.blob())]);
        const db = new PGlite({ wasmModule: w, fsBundle: d, loadDataDir: new Blob([z], { type: "application/x-gzip" }) }); await db.waitReady; return db;
      })(),
      /* Cada pedido roda como o Supabase faria: com o papel e a sessão de quem pediu. */
      roda(sql, vals = []) {
        const s = this.sessao, faz = async () => { const db = await this.db; return db.transaction(async (t) => { await t.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(s ? { role: "authenticated", is_anonymous: true, session_id: s.id, sub: s.user.id } : { role: "anon" })]); await t.exec("set local role " + (s ? "authenticated" : "anon")); return t.query(sql, vals); }); };
        const r = fila.then(faz); fila = r.catch(() => {}); return r;
      }
    };
    window.BANCO.db.catch((e) => { console.error(e); addEventListener("load", () => {}); const f = () => { const b = document.getElementById("t-carga"); if (b) b.innerHTML = "<p>Este navegador não conseguiu abrir o teste. Atualize o navegador ou abra em outro aparelho.</p>"; }; document.readyState === "loading" ? addEventListener("DOMContentLoaded", f) : f(); });
  }
  const B = raiz.BANCO, erro = (e) => ({ data: null, error: { message: String((e && e.message) || e), code: e && e.code } });
  const nome = (n) => { if (!/^[a-z_0-9]+$/i.test(n)) throw new Error("nome " + n); return '"' + n + '"'; };
  const val = (v) => (v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);

  class Consulta {
    constructor(t) { this.t = nome(t); this.f = []; this.v = []; this.o = []; this.cols = null; this.op = "select"; }
    par(v) { this.v.push(v); return "$" + this.v.length; }
    select(c = "*") { this.cols = c.trim() === "*" ? "*" : c.split(",").map((x) => nome(x.trim())).join(","); return this; }
    insert(x) { this.op = "insert"; this.x = x; return this; }
    upsert(x, o = {}) { this.op = "insert"; this.x = x; this.conf = o; return this; }
    update(x) { this.op = "update"; this.x = x; return this; }
    delete() { this.op = "delete"; return this; }
    eq(c, v) { this.f.push([c, v]); return this; }
    order(c, o = {}) { this.o.push(nome(c) + (o.ascending === false ? " desc" : "")); return this; }
    limit(n) { this.n = +n; return this; }
    single() { this.um = 1; return this; } maybeSingle() { this.um = 2; return this; }
    async faz() {
      try {
        const tb = "public." + this.t; let q, k;
        const corpo = this.x && [].concat(this.x), j = corpo && this.par(JSON.stringify(corpo)); if (corpo) k = Object.keys(corpo[0]).map(nome);
        const onde = this.f.length ? " where " + this.f.map(([c, v]) => `${nome(c)}::text = ${this.par(String(v))}::text`).join(" and ") : "", volta = this.cols ? " returning " + this.cols : "";
        if (this.op === "select") q = `select ${this.cols || "*"} from ${tb}${onde}${this.o.length ? " order by " + this.o : ""}${this.n ? " limit " + this.n : ""}`;
        else if (this.op === "insert") { q = `insert into ${tb} (${k}) select ${k} from json_populate_recordset(null::${tb}, ${j}::json)`; if (this.conf) { const chave = this.conf.onConflict ? this.conf.onConflict.split(",").map(nome) : this.t === '"cronograma_marcas"' ? ['"atividade_id"', '"equipe"'] : ['"id"']; q += ` on conflict (${chave}) do ` + (this.conf.ignoreDuplicates ? "nothing" : "update set " + k.map((c) => `${c}=excluded.${c}`)); } q += volta; }
        else if (this.op === "update") q = `update ${tb} set ${k.length > 1 ? `(${k}) = (select ${k} from json_populate_recordset(null::${tb}, ${j}::json))` : `${k[0]} = (select ${k[0]} from json_populate_recordset(null::${tb}, ${j}::json))`}${onde}${volta}`;
        else q = `delete from ${tb}${onde}${volta}`;
        // json para receber os mesmos tipos que a API entrega
        if (this.op === "select") q = `select to_json(t) r from (${q}) t`; else if (this.cols) q = `with t as (${q}) select to_json(t) r from t`;
        const l = (await B.roda(q, this.v)).rows.map((x) => x.r);
        if (this.um) { if (l.length === 1) return { data: l[0], error: null }; if (!l.length && this.um === 2) return { data: null, error: null }; return erro({ message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" }); }
        return { data: this.op === "select" || this.cols ? l : null, error: null };
      } catch (e) { return erro(e); }
    }
    then(a, b) { return (this.p ||= this.faz()).then(a, b); }
  }
  const urls = new Map();
  const cliente = {
    from: (t) => new Consulta(t),
    rpc: async (f, a = {}) => { try { const k = Object.keys(a || {}).filter((x) => a[x] !== undefined), r = await B.roda(`select to_json(x) r from public.${nome(f)}(${k.map((x, i) => `${nome(x)} => $${i + 1}`)}) x`, k.map((x) => Array.isArray(a[x]) && f !== "controle_planilha" && f !== "controle_confere" ? a[x] : val(a[x]))); const v = r.rows[0] ? r.rows[0].r : null; return { data: v === "" ? null : v, error: null }; } catch (e) { return erro(e); } },
    storage: { from: () => ({
      upload: async (n, b) => { try { await B.roda("insert into storage.objects(bucket_id,name) values('triagem',$1)", [n]); B.arq.set(n, b); return { data: { path: n }, error: null }; } catch (e) { return erro(e); } },
      createSignedUrls: async (ns) => { try { const v = new Set((await B.roda("select name from storage.objects where bucket_id='triagem'")).rows.map((x) => x.name)); return { data: ns.map((n) => { if (!v.has(n)) return { path: n, signedUrl: null, error: "não encontrado" }; if (n.startsWith("semente/")) return { path: n, signedUrl: new URL(n, raiz.location.href.split("#")[0]).href }; if (!urls.has(n)) urls.set(n, URL.createObjectURL(B.arq.get(n))); return { path: n, signedUrl: urls.get(n) }; }), error: null }; } catch (e) { return erro(e); } },
      remove: async (ns) => { try { for (const n of ns) await B.roda("delete from storage.objects where name=$1", [n]); return { data: [], error: null }; } catch (e) { return erro(e); } }
    }) },
    auth: {
      getSession: async () => ({ data: { session: B.sessao }, error: null }), getUser: async () => ({ data: { user: B.sessao && B.sessao.user }, error: null }),
      signInAnonymously: async () => { B.sessao = { id: crypto.randomUUID(), user: { id: crypto.randomUUID() } }; return { data: { session: B.sessao }, error: null }; },
      signInWithPassword: async () => erro({ message: "Invalid login credentials" }),
      signOut: async () => { B.sessao = null; B.ouvintes.forEach((f) => { try { f("SIGNED_OUT", null); } catch (e) {} }); return { error: null }; },
      onAuthStateChange: (f) => { B.ouvintes.add(f); return { data: { subscription: { unsubscribe() { B.ouvintes.delete(f); } } } }; }
    },
    channel: () => { const c = { on: () => c, subscribe: (f) => { f && setTimeout(() => f("SUBSCRIBED"), 50); return c; }, unsubscribe() {} }; return c; }, removeChannel() {}
  };
  window.supabase = { createClient: () => cliente };
  if (!eu) return;

  /* Barra do teste: trocar de papel com um toque, sem decorar número nem data */
  addEventListener("DOMContentLoaded", () => {
    const e = document.createElement("div"); e.id = "teste"; const T = (x) => String(x).replace(/[<&]/g, (c) => ({ "<": "&lt;", "&": "&amp;" }[c]));
    e.innerHTML = `<style>:root{--aj-pe:58px}#teste{font-family:Barlow,system-ui,sans-serif;color:#fff}#t-barra{position:fixed;left:0;right:0;bottom:0;z-index:400;display:flex;gap:10px;align-items:center;justify-content:center;padding:8px 12px calc(8px + env(safe-area-inset-bottom));background:#17263a;border-top:1px solid #3d6ea8;font-size:15px}#t-barra button,#t-lista .x{min-height:40px;padding:0 16px;border-radius:9px;border:0;background:#cfe3ff;color:#10233b;font:700 15px Barlow,system-ui,sans-serif;cursor:pointer}#t-lista{position:fixed;inset:0;z-index:401;background:rgba(5,9,15,.72);display:grid;align-items:end;justify-items:center}#t-lista[hidden]{display:none}#t-lista>div{width:min(560px,100%);max-height:88vh;overflow:auto;background:#142133;border-radius:16px 16px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom))}#t-lista h2{font:800 25px "Barlow Condensed",sans-serif;margin:0 0 4px}#t-lista h3{font:700 16px Barlow,sans-serif;margin:18px 0 8px;color:#a9cbf7}#t-lista p{margin:0 0 6px;font-size:15px;line-height:1.45;color:#d3deec}#t-lista .p{display:block;width:100%;text-align:left;margin:0 0 8px;padding:11px 14px;border-radius:11px;border:1px solid #35557e;background:#1c2f49;color:#fff;font:700 16px Barlow,sans-serif;cursor:pointer}#t-lista .p small{display:block;font-weight:400;font-size:14px;color:#c3d3e8;margin-top:2px}#t-lista a{color:#a9cbf7}#t-carga{position:fixed;inset:0;z-index:399;display:grid;place-items:center;background:#0b0b0c;text-align:center;padding:24px;font-size:18px}#t-carga i{display:block;width:42px;height:42px;margin:0 auto 18px;border:4px solid #333;border-top-color:#ff4d0a;border-radius:50%;animation:tg 1s linear infinite}@keyframes tg{to{transform:rotate(1turn)}}body{padding-bottom:70px}</style>
    <div id="t-carga" role="status"><div><i></i>Preparando o teste.<br>A primeira vez pode levar alguns segundos.</div></div>
    <div id="t-barra"><span>Teste, pessoas inventadas</span><button type="button" data-t="abre">Entrar como…</button></div>
    <div id="t-lista" hidden role="dialog" aria-modal="true" aria-label="Entrar como"><div><h2>Entrar como</h2><p>Toque e o teste entra sozinho. Pode mexer em tudo: nada vai para o sistema de verdade, e recarregar a página volta tudo ao começo.</p>
      <h3>Equipe</h3>${ACESSOS.map((a, i) => `<button type="button" class="p" data-ta="${i}">${T(a.cargo)}<small>${T(a.t)}</small></button>`).join("")}
      <h3>Página pública</h3><button type="button" class="p" data-ti="inscricao">Fazer uma pré-inscrição para servir<small>Preencha com dados inventados</small></button>${PESSOAS.map((p, i) => `<button type="button" class="p" data-tp="${i}">${T(p[3])}<small>${T(p[4])}</small></button>`).join("")}
      <h3>Planilhas de exemplo da Ticket and Go</h3><p>Baixe e envie no Controle do ADM, na aba Planilhas: <a href="planilhas/inscritos-e-termo.csv" download>inscritos e termo</a> e <a href="planilhas/check-in.csv" download>check-in</a>. Depois do check-in, o relatório de saúde sai completo em Triagem médica, na aba Resumo.</p>
      <p style="margin-top:16px"><button type="button" class="x" data-t="fecha">Fechar</button></p></div></div>`;
    document.body.append(e);
    const $ = (s) => document.querySelector(s), li = $("#t-lista"), espera = async (s, ms = 9000) => { for (let i = 0; i < ms / 60; i++) { const x = typeof s === "string" ? $(s) : s(); if (x) return x; await new Promise((r) => setTimeout(r, 60)); } throw new Error("demorou: " + s); };
    B.db.then(() => { $("#t-carga").remove(); if (!location.hash || location.hash === "#") li.hidden = false; }, () => {});
    const limpa = async () => { if (window.P) await P.sai(); for (const k of ["top_par", "top_leg", "lgnd_minha_area_v1", "lgnd_coord_nome", "top_area"]) localStorage.removeItem(k); await new Promise((r) => setTimeout(r, 120)); location.hash = ""; await new Promise((r) => setTimeout(r, 120)); };
    e.addEventListener("click", async (ev) => {
      const b = ev.target.closest("button"); if (ev.target === li) li.hidden = true; if (!b) return; const d = b.dataset;
      if (d.t) { li.hidden = d.t !== "abre"; return; } li.hidden = true;
      try {
        await limpa(); if (d.ti) { location.hash = d.ti; return; }
        if (d.ta) { const a = ACESSOS[d.ta]; location.hash = "equipe"; (await espera("#h-num")).value = a.num; $("#h-doc").value = a.doc.replace(/(..)(..)(....)/, "$1/$2/$3"); $("[data-a=entranum]").click(); return; }
        const p = PESSOAS[d.tp]; location.hash = p[0]; const sair = await espera(() => $("[data-a=naosoueu]") || $("[data-a=javoltei]") || $("#n-num")); if (sair.dataset.a === "naosoueu") { sair.click(); location.hash = p[0]; }
        await espera(() => $("#n-num") || $("[data-a=javoltei]")); if (!$("#n-num")) $("[data-a=javoltei]").click(); (await espera("#n-num")).value = p[1]; $("#n-nasc").value = p[2]; $("[data-a=entraleg]").click();
      } catch (x) { console.error(x); li.hidden = false; }
    });
  });
})();
