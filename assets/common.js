/* Código compartilhado entre a página de pré-inscrição e o painel. */
(function () {
  const CFG = window.APP_CONFIG || {};
  const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

  const AREAS = (CFG.AREAS || []).slice().sort((a, b) => collator.compare(a.nome, b.nome));
  const AREA_BY_ID = Object.fromEntries(AREAS.map((a) => [a.id, a]));

  // Ícones de traço simples (24x24)
  const ICONS = {
    adm: '<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1Z"/><path d="M8 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2"/><path d="M9 12h6M9 16h4"/>',
    comunicacao: '<rect x="7" y="8" width="10" height="13" rx="1.5"/><path d="M10 8V3"/><path d="M10 12h4M10 15h4"/><circle cx="12" cy="18" r=".8"/><path d="M15 4.5a3 3 0 0 1 2.5 2.5M15 2a5.5 5.5 0 0 1 5 5"/>',
    midia: '<rect x="3" y="7" width="12" height="10" rx="1.5"/><path d="m15 10.5 6-3v9l-6-3"/><circle cx="7" cy="10" r=".9"/>',
    doc: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z"/><path d="M5 17a3 3 0 0 1 3-3h10"/><path d="M11.5 6.5v5M9.5 8.5h4"/>',
    eventos: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    hakunas: '<path d="M9 3.5h6v5.5h5.5v6H15v5.5H9V15H3.5V9H9V3.5Z"/>',
    logistica: '<path d="M3 7h11v10H3z"/><path d="M14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
    louvor: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    qap: '<path d="M3 21h18"/><path d="M5 21V9l5-3v15"/><path d="M10 21V4h9v17"/><path d="M13 8h3M13 11.5h3M13 15h3M7 12h1M7 15.5h1"/>',
    seguranca: '<path d="M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>'
  };
  const iconSvg = (id, cls = "ico") =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id] || '<circle cx="12" cy="12" r="8"/>'}</svg>`;

  const TOPS_LABEL = {
    nunca: "Primeira vez (nunca servi)",
    "1-2": "1 ou 2 TOPs",
    "3-4": "3 ou 4 TOPs",
    "5+": "5 TOPs ou mais"
  };

  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Logos: se o arquivo não existir, mostra a marca em texto no lugar.
  function wireLogos(root = document) {
    root.querySelectorAll("img[data-logo]").forEach((img) => {
      const fallback = () => {
        const span = document.createElement("span");
        span.className = "logo-fallback " + (img.dataset.logoClass || "");
        span.textContent = img.dataset.logo;
        img.replaceWith(span);
      };
      if (img.complete && img.naturalWidth === 0) fallback();
      else img.addEventListener("error", fallback, { once: true });
    });
  }

  /* ---------------- Camada de dados ---------------- */
  // Banco configurado no config.js. Se estiver configurado mas a biblioteca não carregou,
  // o site fica em modo "offline": mostra erro e NUNCA finge que enviou (sem modo demonstração).
  const configured = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  const hasSupabase = configured && !!window.supabase;
  const OFFLINE = configured && !hasSupabase;
  const TABLE = "inscricoes";
  const DEMO_KEY = "lgnd_demo_inscricoes_v1";
  let bc = null;
  try { bc = "BroadcastChannel" in window ? new BroadcastChannel("lgnd_demo") : null; } catch { bc = null; }

  let sb = null;
  if (hasSupabase) {
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "top_sessao" }
    });
  }

  let memRows = null; // se o navegador bloquear o armazenamento, guarda só na memória
  const demo = {
    read() {
      try { const v = localStorage.getItem(DEMO_KEY); if (v) return JSON.parse(v) || []; } catch {}
      return memRows ? memRows.slice() : [];
    },
    write(rows) {
      memRows = rows.slice();
      try { localStorage.setItem(DEMO_KEY, JSON.stringify(rows)); } catch {}
    },
    uuid() {
      return (crypto.randomUUID && crypto.randomUUID()) || "id-" + Date.now() + "-" + Math.random().toString(16).slice(2);
    }
  };

  const INCERTO_KEY = "lgnd_envio_incerto";
  // Desiste de esperar a resposta do banco depois de "ms" (internet travada)
  function comPrazo(q, ms) {
    try {
      if (typeof AbortController !== "undefined" && q.abortSignal) {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), ms);
        return Promise.resolve(q.abortSignal(ctl.signal)).then(
          (r) => { clearTimeout(t); return r; },
          (e) => { clearTimeout(t); return { data: null, error: { message: String((e && e.message) || e), code: "" } }; }
        );
      }
    } catch {}
    return Promise.resolve(q).catch((e) => ({ data: null, error: { message: String((e && e.message) || e), code: "" } }));
  }
  // Falha de internet: sem código de erro do banco (fetch falhou, tempo esgotado)
  const ehErroDeRede = (er) => !!er && (!er.code || er.code === "20" || /fetch|network|abort|timeout|load failed/i.test(er.message || ""));
  function erroDeRede() { const e = new Error("sem conexão"); e.offline = true; return e; }

  const Store = {
    mode: hasSupabase ? "supabase" : OFFLINE ? "offline" : "demo",
    client: sb,

    // Devolve "cpf" ou "whatsapp" se já houver pré-inscrição com esse dado; senão null.
    async alreadyRegistered(cpf, whatsapp) {
      const d = (v) => String(v || "").replace(/\D/g, "");
      if (sb) {
        try {
          const { data, error } = await comPrazo(sb.rpc("ja_inscrito", { p_cpf: cpf, p_whatsapp: whatsapp }), 12000);
          if (error) { console.warn(error); return null; }
          return data || null;
        } catch (e) { console.warn(e); return null; }
      }
      const rows = demo.read();
      if (d(cpf) && rows.some((r) => d(r.cpf) === d(cpf))) return "cpf";
      if (d(whatsapp).length >= 10 && rows.some((r) => d(r.whatsapp) === d(whatsapp))) return "whatsapp";
      return null;
    },

    /* Configuração do TOP atual: nome, data, prazo e se as inscrições estão abertas.
       Fica no banco (tabela configuracao); o banco recusa inscrições fora do prazo. */
    async config() {
      const base = {
        evento_nome: CFG.EVENTO_NOME || "", evento_data: CFG.EVENTO_DATA || "",
        inscricoes_abertas: true, prazo: CFG.PRAZO_INSCRICAO || "2027-02-28T23:59:59-04:00"
      };
      if (sb) {
        try {
          const { data, error } = await sb.from("configuracao").select("*").eq("id", 1).maybeSingle();
          if (error) { console.warn(error); return { ...base, prazo: CFG.PRAZO_INSCRICAO || null }; }
          return data ? { ...base, ...data } : base;
        } catch (e) { console.warn(e); return { ...base, prazo: CFG.PRAZO_INSCRICAO || null }; }
      }
      try { return { ...base, ...(JSON.parse(localStorage.getItem("lgnd_demo_cfg_v1")) || {}) }; } catch { return base; }
    },
    async saveConfig(patch) {
      const p = { ...patch, atualizado_por: this.auth.name() || null, atualizado_em: new Date().toISOString() };
      if (sb) {
        const { data, error } = await sb.from("configuracao").update(p).eq("id", 1).select().single();
        if (error) throw error;
        return data;
      }
      const cur = await this.config();
      const next = { ...cur, ...p };
      try { localStorage.setItem("lgnd_demo_cfg_v1", JSON.stringify(next)); } catch {}
      return next;
    },
    isOpen(c) {
      if (!c) return true;
      if (c.inscricoes_abertas === false) return false;
      return !c.prazo || new Date() <= new Date(c.prazo);
    },
    // Guarda tudo no arquivo do banco e esvazia inscrições e histórico (para o próximo TOP)
    async resetForNextTop() {
      if (sb) {
        // Fotos e exames são apagados de vez antes de zerar
        const arq = await sb.rpc("arquivos_triagem");
        if (arq.error) throw arq.error;
        for (let i = 0; i < arq.data.length; i += 100) {
          const r = await sb.storage.from("triagem").remove(arq.data.slice(i, i + 100));
          if (r.error) throw r.error;
        }
        const { data, error } = await sb.rpc("zerar_para_proximo_top", { confirmacao: "ZERAR", quem: this.auth.name() || null });
        if (error) throw error;
        return data;
      }
      const n = demo.read().length;
      this.clearDemo();
      try { localStorage.removeItem("lgnd_demo_hist_v1"); } catch {}
      this._hist = [];
      return n;
    },

    /* Foto do rosto: reduzida no aparelho antes de subir (uma grande e uma miniatura para a lista). */
    async preparaFoto(arq) {
      const u = URL.createObjectURL(arq);
      try {
        const i = await new Promise((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = no; x.src = u; });
        const w = i.naturalWidth, h = i.naturalHeight, r = Math.min(1, 800 / Math.max(w, h)), l = Math.min(w, h);
        const faz = (cw, ch, q, ...rec) => new Promise((ok, no) => {
          const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(cw)); c.height = Math.max(1, Math.round(ch));
          const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, ...rec, 0, 0, c.width, c.height);
          c.toBlob((b) => (b ? ok(b) : no(new Error("foto"))), "image/jpeg", q);
        });
        return { grande: await faz(w * r, h * r, 0.82, 0, 0, w, h), mini: await faz(144, 144, 0.78, (w - l) / 2, (h - l) * 0.3, l, l) };
      } finally { URL.revokeObjectURL(u); }
    },
    async subirFoto(foto) {
      const espera = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(erroDeRede()), ms))]);
      const insiste = async (f) => {
        for (let n = 1; ; n++) {
          let e;
          try { const r = await espera(f(), 60000); if (!r.error || /exists|duplicate/i.test(r.error.message || "")) return r.data; e = r.error; } catch (x) { e = x; }
          if (n >= 3) throw e;
          await new Promise((ok) => setTimeout(ok, n * 1500));
        }
      };
      const pasta = await insiste(() => sb.rpc("foto_abre_envio"));
      const sobe = (n, b) => insiste(() => sb.storage.from("triagem").upload(`${pasta}/${n}.jpg`, b, { contentType: "image/jpeg", cacheControl: "3600" }));
      await sobe("01", foto.grande);
      await sobe("02", foto.mini);
      return pasta;
    },
    async completarFoto(numero, nascimento, foto) {
      const pasta = await this.subirFoto(foto);
      const { data, error } = await comPrazo(sb.rpc("foto_completa", { p_numero: numero, p_nascimento: nascimento, p_pasta: pasta }), 20000);
      if (error) throw ehErroDeRede(error) ? erroDeRede() : error;
      return data;
    },
    /* Endereços temporários das fotos, só para coordenadores: { caminho: { grande, mini } } */
    async fotos(caminhos) {
      const mini = (c) => c.replace("/01.", "/02."), out = {};
      for (let i = 0; i < caminhos.length; i += 100) {
        const l = caminhos.slice(i, i + 100);
        const { data, error } = await sb.storage.from("triagem").createSignedUrls([...new Set([...l, ...l.map(mini)])], 3600);
        if (error) throw error;
        const u = {}; data.forEach((x) => { if (x.signedUrl) u[x.path] = x.signedUrl; });
        l.forEach((c) => { if (u[c]) out[c] = { grande: u[c], mini: u[mini(c)] || u[c] }; });
      }
      return out;
    },

    async submit(row) {
      if (sb) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) throw erroDeRede();
        const cpfDig = String(row.cpf || "").replace(/\D/g, "");
        let incerto = false; // houve tentativa que pode ter chegado ao banco sem resposta
        try { incerto = sessionStorage.getItem(INCERTO_KEY) === cpfDig; } catch {}
        let error = null;
        // A inscrição vai inteira, num envio só: ou o banco grava tudo, ou não grava nada.
        // Com internet fraca, tenta até 3 vezes antes de mostrar o erro.
        for (let tentativa = 1; tentativa <= 3; tentativa++) {
          ({ error } = await comPrazo(sb.from(TABLE).insert(row), 30000));
          if (!error || !ehErroDeRede(error)) break;
          incerto = true;
          try { sessionStorage.setItem(INCERTO_KEY, cpfDig); } catch {}
          if (tentativa < 3) await new Promise((ok) => setTimeout(ok, tentativa * 2000));
        }
        // Recusado pela regra do banco: prazo encerrado ou inscrições fechadas pela coordenação
        if (error && error.code === "42501") {
          const e = new Error("encerrada"); e.closed = true; throw e;
        }
        if (error && error.code === "23505") {
          const qual = /whatsapp/i.test(error.message || "") ? "whatsapp" : "cpf";
          // Uma tentativa anterior deste mesmo envio chegou ao banco (a resposta é que se perdeu):
          // a inscrição já está gravada, completa.
          if (incerto && qual === "cpf") { try { sessionStorage.removeItem(INCERTO_KEY); } catch {} return; }
          const e = new Error("duplicada"); e.duplicate = qual; throw e;
        }
        if (error && ehErroDeRede(error)) throw erroDeRede();
        if (error) throw error;
        try { sessionStorage.removeItem(INCERTO_KEY); } catch {}
        return;
      }
      if (!this.isOpen(await this.config())) { const e = new Error("encerrada"); e.closed = true; throw e; }
      const dup = await this.alreadyRegistered(row.cpf, row.whatsapp);
      if (dup) { const e = new Error("duplicada"); e.duplicate = dup; throw e; }
      const rows = demo.read();
      const full = { id: demo.uuid(), created_at: new Date().toISOString(), status: "pendente", docs: {}, ...row };
      rows.push(full);
      demo.write(rows);
      bc && bc.postMessage({ type: "INSERT", row: full });
    },

    /* Áreas que só o painel conhece (vêm do banco, só para coordenadores logados) */
    async loadInternalAreas() {
      if (!sb) return [];
      const poe = (l) => { l.forEach((a) => { if (AREA_BY_ID[a.id]) return; const area = { id: a.id, nome: a.nome, desc: a.descr || a.desc || "", interna: true }; AREAS.push(area); AREA_BY_ID[a.id] = area; }); return l; };
      const copia = window.Copia && Copia.le("selecao"), guardadas = () => poe((copia && copia.extra && copia.extra.areas) || []);
      if (copia && navigator.onLine === false) return guardadas();
      const { data, error } = await comPrazo(sb.from("areas_internas").select("id,nome,descr,ordem").order("ordem"), copia ? 6000 : 20000);
      return error || !data ? guardadas() : poe(data);
    },

    /* O que falta para cada selecionado servir: só os nomes dos itens, nunca o motivo */
    async falta() {
      if (!sb) return {};
      const { data, error } = await sb.rpc("falta_selecionados");
      if (error) throw error;
      return data || {};
    },
    /* Coordenadores, só para ver. O servidor devolve null para quem não foi autorizado a esta lista. */
    async coordenadores() {
      if (!sb) return null;
      const { data, error } = await sb.rpc("coordenadores_lista");
      if (error) throw error;
      return data;
    },
    async arquivo(nome) {
      const { data, error } = await sb.storage.from("triagem").createSignedUrls([nome], 600);
      if (error || !data[0].signedUrl) throw error || new Error("arquivo");
      return data[0].signedUrl;
    },
    /* Última vez que o relatório de saúde deste TOP foi gerado, ou null */
    async relatorioEm() {
      if (!sb) return null;
      const { data, error } = await sb.rpc("relatorio_saude_em");
      if (error) throw error;
      return data;
    },
    async pode() {
      if (!sb) return [];
      const { data, error } = await sb.rpc("meu_acesso");
      if (error) throw error;
      return data.pode || [];
    },

    /* Consulta pública: o legendário vê só a situação da própria pré-inscrição */
    async consultar(numero, nascimento) {
      if (sb) {
        const { data, error } = await comPrazo(sb.rpc("consultar_inscricao", { p_numero: numero, p_nascimento: nascimento }), 20000);
        if (error) throw ehErroDeRede(error) ? erroDeRede() : error;
        return data || { status: "nao_encontrada" };
      }
      const d = (v) => String(v || "").replace(/\D/g, "");
      const r = demo.read().filter((x) => d(x.numero_legendario) === d(numero) && d(numero) && x.nascimento === nascimento).pop();
      if (!r) return { status: "nao_encontrada" };
      return r.status === "selecionado" && r.area_selecionada ? { status: "selecionado", area: r.area_selecionada } : { status: "aguardando" };
    },

    /* Chamada da santificação (página pública chamada.html) */
    async chamadaStatus(codigo) {
      if (!sb) throw erroDeRede();
      const { data, error } = await comPrazo(sb.rpc("chamada_status", { p_codigo: codigo || "" }), 15000);
      if (error) throw ehErroDeRede(error) ? erroDeRede() : error;
      return data || { valido: false };
    },
    // Identificação deste aparelho: um aparelho marca a presença de uma pessoa só por dia
    aparelho() {
      const K = "lgnd_aparelho";
      let v = "";
      try { v = localStorage.getItem(K) || ""; } catch {}
      if (!v) {
        try { v = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, "0")).join(""); }
        catch { v = Date.now().toString(16) + Math.random().toString(16).slice(2); }
        try { localStorage.setItem(K, v); } catch {}
      }
      return v;
    },
    async registrarPresenca(codigo, numero, nome) {
      if (!sb) throw erroDeRede();
      const ap = this.aparelho();
      for (let tentativa = 1; tentativa <= 3; tentativa++) {
        const { data, error } = await comPrazo(sb.rpc("registrar_presenca", { p_codigo: codigo || "", p_numero: numero, p_nome: nome, p_aparelho: ap }), 20000);
        if (!error) return data || { status: "nao_encontrado" };
        if (!ehErroDeRede(error)) throw error;
        if (tentativa < 3) await new Promise((ok) => setTimeout(ok, tentativa * 2000));
      }
      throw erroDeRede();
    },

    /* Santificação no painel (só coordenadores) */
    santificacao: {
      // Link da reunião de hoje: só existe depois que alguém gera, e vale por pouco tempo
      async linkHoje() { const { data, error } = await sb.rpc("santificacao_link_hoje"); if (error) throw error; return data; },
      async gerarLink(min) { const { data, error } = await sb.rpc("santificacao_gerar_link", { p_minutos: min }); if (error) throw error; return data; },
      async fecharLink() { const { data, error } = await sb.rpc("santificacao_fechar_link"); if (error) throw error; return data; },
      async dias() {
        const { data, error } = await sb.from("santificacao_dias").select("*").order("data");
        if (error) throw error;
        return data || [];
      },
      async presencas() {
        const { data, error } = await sb.from("santificacao_presencas").select("*");
        if (error) throw error;
        return data || [];
      },
      async salvarDia(id, patch) {
        const q = id ? sb.from("santificacao_dias").update(patch).eq("id", id) : sb.from("santificacao_dias").insert(patch);
        const { data, error } = await q.select().single();
        if (error) throw error;
        return data;
      },
      async excluirDia(id) {
        const { error } = await sb.from("santificacao_dias").delete().eq("id", id);
        if (error) throw error;
      },
      async marcar(diaId, inscricaoId, quem) {
        const { data, error } = await sb.from("santificacao_presencas")
          .upsert({ dia_id: diaId, inscricao_id: inscricaoId, origem: "coordenador", marcado_por: quem }, { onConflict: "dia_id,inscricao_id", ignoreDuplicates: true })
          .select();
        if (error) throw error;
        return data;
      },
      async desmarcar(diaId, inscricaoId) {
        const { error } = await sb.from("santificacao_presencas").delete().eq("dia_id", diaId).eq("inscricao_id", inscricaoId);
        if (error) throw error;
      },
      subscribe(cb, onStatus) {
        const ch = sb.channel("santificacao-live")
          .on("postgres_changes", { event: "*", schema: "public", table: "santificacao_presencas" }, (p) => cb("presenca", p.eventType, p.eventType === "DELETE" ? p.old : p.new))
          .on("postgres_changes", { event: "*", schema: "public", table: "santificacao_dias" }, (p) => cb("dia", p.eventType, p.eventType === "DELETE" ? p.old : p.new))
          .on("postgres_changes", { event: "*", schema: "public", table: TABLE }, (p) => cb("inscricao", p.eventType, p.eventType === "DELETE" ? p.old : p.new))
          .subscribe((status) => onStatus && onStatus(status === "SUBSCRIBED"));
        return () => sb.removeChannel(ch);
      }
    },

    async list() {
      if (sb) {
        const { data, error } = await sb.from(TABLE).select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return data;
      }
      return demo.read().sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async update(id, patch) {
      if (sb) {
        const { data, error } = await sb.from(TABLE).update(patch).eq("id", id).select().single();
        if (error) throw error;
        return data;
      }
      const rows = demo.read();
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) throw new Error("Inscrição não encontrada");
      rows[i] = { ...rows[i], ...patch };
      demo.write(rows);
      bc && bc.postMessage({ type: "UPDATE", row: rows[i] });
      return rows[i];
    },

    async remove(id) {
      if (sb) {
        const { error } = await sb.from(TABLE).delete().eq("id", id);
        if (error) throw error;
        return;
      }
      demo.write(demo.read().filter((r) => r.id !== id));
      bc && bc.postMessage({ type: "DELETE", row: { id } });
    },

    // cb(type, row) — type: INSERT | UPDATE | DELETE ; status(cb) para indicador "ao vivo"
    subscribe(cb, onStatus) {
      if (sb) {
        const ch = sb
          .channel("inscricoes-live")
          .on("postgres_changes", { event: "*", schema: "public", table: TABLE }, (p) => {
            cb(p.eventType, p.eventType === "DELETE" ? p.old : p.new);
          })
          .subscribe((status) => onStatus && onStatus(status === "SUBSCRIBED"));
        return () => sb.removeChannel(ch);
      }
      const h = (e) => cb(e.data.type, e.data.row);
      bc && bc.addEventListener("message", h);
      const s = (e) => { if (e.key === DEMO_KEY) cb("RELOAD", null); };
      window.addEventListener("storage", s);
      onStatus && onStatus(true);
      return () => { bc && bc.removeEventListener("message", h); window.removeEventListener("storage", s); };
    },

    /* Histórico de ações dos coordenadores */
    async log(entry) {
      const e = { quem: this.auth.name() || "?", ...entry };
      if (sb) { const { error } = await sb.from("historico").insert(e); if (error) console.error(error); return; }
      let l = []; try { l = JSON.parse(localStorage.getItem("lgnd_demo_hist_v1")) || []; } catch {}
      l.unshift({ id: Date.now(), created_at: new Date().toISOString(), ...e });
      try { localStorage.setItem("lgnd_demo_hist_v1", JSON.stringify(l.slice(0, 500))); } catch { this._hist = l; }
    },
    async history() {
      if (sb) {
        const { data, error } = await sb.from("historico").select("*").order("created_at", { ascending: false }).limit(300);
        if (error) throw error;
        return data;
      }
      try { return JSON.parse(localStorage.getItem("lgnd_demo_hist_v1")) || this._hist || []; } catch { return this._hist || []; }
    },

    /* Login dos coordenadores: um código único, igual para todos */
    auth: {
      NAME_KEY: "lgnd_coord_nome",
      name() { try { return localStorage.getItem(this.NAME_KEY) || ""; } catch { return ""; } },
      async session() {
        if (!sb) {
          try { return sessionStorage.getItem("lgnd_demo_login") ? { user: {} } : null; } catch { return null; }
        }
        // Sem sinal, a renovação da entrada não responde: com lista guardada, o painel abre só para consulta
        const copia = window.Copia && Copia.le("selecao") ? { user: {}, copia: true } : null;
        if (copia && navigator.onLine === false) return copia;
        const { data, error } = await Promise.race([sb.auth.getSession(), new Promise((ok) => setTimeout(() => ok({ data: {}, error: { name: "AuthRetryableFetchError" } }), copia ? 6000 : 30000))]);
        return data.session || (error && error.name === "AuthRetryableFetchError" ? copia : null);
      },
      async signIn(nome, code) {
        try { localStorage.setItem(this.NAME_KEY, nome); } catch {}
        if (!sb) {
          try { sessionStorage.setItem("lgnd_demo_login", "1"); } catch {}
          return { user: {} };
        }
        const { data, error } = await sb.auth.signInWithPassword({ email: CFG.PAINEL_EMAIL, password: String(code).trim() });
        if (error) throw error;
        return data.session;
      },
      async signOut() {
        if (sb) { try { await sb.rpc("fechar_area"); } catch {} await sb.auth.signOut({ scope: "local" }); } // só este aparelho
        else try { sessionStorage.removeItem("lgnd_demo_login"); } catch {}
      }
    },

    // Só no modo demonstração: cria inscrições fictícias para visualizar o painel
    seedDemo() {
      if (sb) return;
      const nomes = [
        ["João Batista Ferreira", "seguranca", "eventos", "3-4", true, true],
        ["Marcos Vinícius Rocha", "louvor", "comunicacao", "1-2", true, false],
        ["Pr. André Luiz Souza", "doc", "adm", "5+", true, true],
        ["Rafael Monteiro Alves", "logistica", "seguranca", "nunca", false, false],
        ["Thiago Henrique Lima", "comunicacao", "eventos", "1-2", true, true],
        ["Carlos Eduardo Nunes", "qap", "logistica", "3-4", true, true],
        ["Paulo Sérgio Andrade", "hakunas", "logistica", "nunca", true, false],
        ["Felipe Augusto Prado", "eventos", "louvor", "1-2", false, true],
        ["Gustavo Ribeiro Costa", "seguranca", "qap", "5+", true, true],
        ["Lucas Gabriel Martins", "midia", "comunicacao", "nunca", false, false],
        ["Daniel Oliveira Santos", "hakunas", "eventos", "3-4", true, true],
        ["Bruno César Teixeira", "logistica", "hakunas", "1-2", true, false]
      ];
      const now = Date.now();
      const rows = nomes.map((n, i) => ({
        id: demo.uuid(),
        created_at: new Date(now - (nomes.length - i) * 3600e3 * 5).toISOString(),
        nome: n[0],
        numero_legendario: String(1200 + i * 137),
        whatsapp: "(11) 9" + String(8000 + i * 71).padStart(4, "0") + "-" + String(1000 + i * 313).slice(0, 4),
        nascimento: `19${78 + (i % 18)}-0${(i % 9) + 1}-1${i % 9}`,
        area_1: n[1],
        area_2: n[2],
        titulo_ministerial: [n[1], n[2]].includes("doc") ? "Pastor" : null,
        area_saude: [n[1], n[2]].includes("hakunas") ? ["Enfermeiro", "Fisioterapeuta", "Médico", "Massoterapeuta"][i % 4] : null,
        area_midia: [n[1], n[2]].includes("midia") ? ["Videomaker", "Storymaker", "Gravo com o celular"][i % 3] : null,
        tempo_midia: [n[1], n[2]].includes("midia") ? "3 a 5 anos" : null,
        sobre_midia: [n[1], n[2]].includes("midia") ? "Gravo eventos da igreja" : null,
        tops_servidos: n[3],
        historico_areas: n[3] === "nunca" ? {} : n[3] === "1-2" ? { [n[2]]: 1 } : n[3] === "3-4" ? { [n[1]]: 2, [n[2]]: 1 } : { [n[1]]: 4, [n[2]]: 2 },
        train_day: n[4],
        top_service_global: n[5],
        levando_participante: i % 3 === 0,
        participantes: i % 3 === 0 ? ["Mateus Ferreira"] : [],
        igreja: ["Igreja Batista Vale da Cura", "Comunidade Videira", "Assembleia de Deus Central"][i % 3],
        pastor: ["Pr. Ricardo Mendes", "Pr. Samuel Tavares", "Pr. Jonas Freitas"][i % 3],
        casado: ["papel", "junto", "papel", "nao"][i % 4],
        esposa_ou_mae: ["Ana Paula", "Juliana", "Maria das Graças", "Renata"][i % 4],
        telefone_pastor: "(95) 99" + String(410 + i * 7) + "-" + String(2200 + i * 41),
        telefone_esposa_ou_mae: "(95) 98" + String(520 + i * 9) + "-" + String(3100 + i * 57),
        status: i % 4 === 0 ? "selecionado" : "pendente",
        area_selecionada: i % 4 === 0 ? n[1] : null,
        selecionado_por: i % 4 === 0 ? "coordenador@demo" : null,
        selecionado_em: i % 4 === 0 ? new Date(now - i * 600e3).toISOString() : null,
        docs: i % 4 === 0 ? { train_day: true, tsg: true } : {},
        observacoes: ""
      }));
      demo.write(demo.read().concat(rows)); // mantém o que já foi enviado no teste
      bc && bc.postMessage({ type: "RELOAD" });
    },
    clearDemo() {
      demo.write([]);
      bc && bc.postMessage({ type: "RELOAD" });
    }
  };

  // Banco configurado, mas a biblioteca não carregou: tudo falha com aviso claro (nada de dados de teste)
  if (OFFLINE) {
    const falha = async () => { throw erroDeRede(); };
    ["submit", "list", "update", "remove", "history", "saveConfig", "resetForNextTop"].forEach((k) => { Store[k] = falha; });
    Store.log = async () => {};
    Store.seedDemo = () => {};
    Store.alreadyRegistered = async () => null;
    Store.config = async () => ({ evento_nome: CFG.EVENTO_NOME || "", evento_data: CFG.EVENTO_DATA || "", inscricoes_abertas: true, prazo: null });
    Store.subscribe = (cb, onStatus) => { onStatus && onStatus(false); return () => {}; };
    Store.auth.session = async () => null;
    Store.auth.signIn = falha;
    Store.consultar = falha;
    Store.loadInternalAreas = async () => [];
    Store.chamadaStatus = falha;
    Store.registrarPresenca = falha;
  }

  /* Campo da foto: câmera ou galeria. Avisa por "muda" quando a foto está pronta, ou null quando não abriu. */
  function campoFoto(el, muda) {
    el.classList.add("fotoc");
    el.innerHTML = `<div class="rosto" role="img" aria-label="Sem foto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg></div>
      <div class="txt"><p>Só o rosto, de frente, sem boné e sem óculos escuros. Só a coordenação e a equipe médica do TOP veem a sua foto.</p>
      <div class="bts"><label class="cam"><span>Tirar foto</span><input type="file" accept="image/*" capture="user" aria-label="Tirar foto com a câmera"></label><label class="gal"><span>Escolher foto</span><input type="file" accept="image/*" aria-label="Escolher uma foto do aparelho"></label></div></div>`;
    const rosto = el.querySelector(".rosto"); let url = "", vez = 0;
    el.querySelectorAll("input").forEach((i) => i.addEventListener("change", async () => {
      const f = i.files[0]; if (!f) return;
      const minha = ++vez; let foto = null;
      try { foto = await Store.preparaFoto(f); } catch (e) { console.warn(e); }
      i.value = "";
      if (minha !== vez) return;
      if (url) URL.revokeObjectURL(url);
      url = foto ? URL.createObjectURL(foto.grande) : "";
      rosto.style.backgroundImage = url ? `url("${url}")` : "";
      rosto.setAttribute("aria-label", foto ? "A sua foto" : "Sem foto");
      el.classList.toggle("tem", !!foto);
      el.querySelector(".cam span").textContent = foto ? "Tirar outra" : "Tirar foto";
      el.querySelector(".gal span").textContent = foto ? "Trocar foto" : "Escolher foto";
      muda(foto);
    }));
  }

  window.LGND = { campoFoto, CFG, AREAS, AREA_BY_ID, ICONS, iconSvg, TOPS_LABEL, esc, wireLogos, Store };
})();
