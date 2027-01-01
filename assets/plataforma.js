/* Conversa com o banco: entrada da equipe, triagem, controle do ADM e envio de exames.
   As permissões são conferidas no servidor (supabase-plataforma.sql); aqui só pedimos. */
(function () {
  const CFG = window.APP_CONFIG || {};
  const sb = window.supabase && CFG.SUPABASE_URL ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "top_sessao" } }) : null;
  const semRede = () => Object.assign(new Error("Sem conexão com o sistema. Confira a internet e tente de novo."), { rede: true });
  const limite = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(semRede()), ms))]);
  async function pede(p, ms = 25000) {
    if (!sb || navigator.onLine === false) throw semRede();
    let r;
    try { r = await limite(p(), ms); } catch (e) { throw e.rede ? e : semRede(); }
    if (r.error) {
      if (/fetch|network|load failed/i.test(r.error.message || "")) throw semRede();
      throw Object.assign(new Error(r.error.message), { code: r.error.code });
    }
    return r.data;
  }
  const rpc = (nome, dados) => pede(() => sb.rpc(nome, dados));
  const EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif" };
  const TIPO = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]));
  const tipoDe = (f) => (EXT[f.type] ? f.type : TIPO[(f.name || "").split(".").pop().toLowerCase()] || "");

  /* Este aparelho: uma chave sorteada que fica só neste navegador. O servidor guarda o hash dela e o coordenador do movimento libera. */
  function aparelho() {
    try {
      let k = localStorage.getItem("top_aparelho");
      if (!k || k.length < 32) { k = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => ("0" + b.toString(16)).slice(-2)).join(""); localStorage.setItem("top_aparelho", k); if (localStorage.getItem("top_aparelho") !== k) return null; }
      return k;
    } catch (e) { return null; }
  }
  function nomeAparelho() {
    const u = navigator.userAgent, ipad = /iPad/.test(u) || /Macintosh/.test(u) && navigator.maxTouchPoints > 1;
    const m = /Android [\d.]+; ([^;)]+)/.exec(u), modelo = m && m[1].trim().length > 2 && !/^(wv|Mobile|Tablet)$/.test(m[1].trim()) ? " " + m[1].replace(/ Build.*/, "").trim() : "";
    const oque = /iPhone/.test(u) ? "iPhone" : ipad ? "iPad" : /Android/.test(u) ? "Android" + modelo : /Windows/.test(u) ? "Computador Windows" : /Macintosh/.test(u) ? "Computador Mac" : /CrOS/.test(u) ? "Chromebook" : /Linux/.test(u) ? "Computador Linux" : "Aparelho";
    const nav = /Edg/.test(u) ? "Edge" : /OPR|Opera/.test(u) ? "Opera" : /SamsungBrowser/.test(u) ? "Samsung Internet" : /FxiOS|Firefox/.test(u) ? "Firefox" : /CriOS|Chrome/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "";
    return (oque + (nav ? ", " + nav : "")).slice(0, 60);
  }
  const fuso = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (e) { return null; } };

  window.P = {
    sb, rpc, tipoDe, limite,
    /* Entrada da equipe */
    /* Uma entrada só: número de legendário, data de nascimento e código da equipe. O aparelho só ganha acesso depois que o servidor confere. */
    async entra(numero, doc, codigo, reserva) {
      if (!(await P.sessao())) {
        try { await pede(() => sb.auth.signInAnonymously()); }
        catch (e) { if (/anonymous|signups? not allowed/i.test(e.message)) return { status: "desligada" }; throw e; }
      }
      return rpc("entrar", { p_numero: numero, p_doc: doc, p_aparelho: aparelho(), p_nome: nomeAparelho(), p_fuso: fuso(), p_reserva: reserva || null, p_codigo: codigo || null });
    },
    async sessao() { if (!sb) return null; const { data, error } = await sb.auth.getSession(); if (!data.session && error && error.name === "AuthRetryableFetchError") throw semRede(); return data.session; },
    async sai() { try { await rpc("fechar_area"); } catch {} if (sb) await sb.auth.signOut({ scope: "local" }); },
    /* Envio de foto e exames: abre uma pasta de uso único, sobe os arquivos e só então conclui */
    async sobe(pasta, arquivos, avisa) {
      for (let i = 0; i < arquivos.length; i++) {
        avisa && avisa(i + 1, arquivos.length);
        const f = arquivos[i], t = tipoDe(f), nome = `${pasta}/${String(i + 1).padStart(2, "0")}.${EXT[t]}`;
        for (let n = 0; ; n++) {
          try { await pede(() => sb.storage.from("triagem").upload(nome, f, { contentType: t, cacheControl: "60" }), 300000); break; }
          catch (e) { if (/exists|duplicate/i.test(e.message)) break; if (n >= 2) throw e; await new Promise((r) => setTimeout(r, 1500 * (n + 1))); }
        }
      }
    },
    async envia(chave, tipo, arquivos, data, avisa) {
      const pasta = await rpc("pessoa_abre_envio", { p_chave: chave, p_tipo: tipo });
      await P.sobe(pasta, arquivos, avisa);
      return rpc("pessoa_conclui_envio", { p_chave: chave, p_pasta: pasta, p_feito_em: data || null });
    },
    /* O ADM anexa no lugar da pessoa. O servidor confere a permissão e guarda quem enviou. */
    async enviaPor(id, tipo, arquivos, data, avisa) {
      const pasta = await rpc("controle_abre_envio", { p_id: id, p_tipo: tipo });
      await P.sobe(pasta, arquivos, avisa);
      return rpc("controle_conclui_envio", { p_id: id, p_pasta: pasta, p_feito_em: data || null });
    },
    async links(nomes) {
      if (!nomes.length) return {};
      const l = await pede(() => sb.storage.from("triagem").createSignedUrls(nomes, 3600));
      return Object.fromEntries(l.filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
    }
  };
})();
