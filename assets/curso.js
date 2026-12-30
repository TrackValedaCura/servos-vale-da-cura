/* Curso Training Day (curso.html): inscrição com o comprovante, chamada do dia (?c=CODIGO) e painel do coordenador do movimento (#painel).
   As permissões são conferidas no servidor (supabase-curso.sql); aqui só pedimos. */
(function () {
  const { Store, esc } = window.LGND, sb = Store.client;
  const $ = (s, e) => (e || document).querySelector(s);
  const app = $("#app"), dg = $("#dg"), dig = (v) => String(v || "").replace(/\D/g, ""), limpo = (v) => String(v || "").trim().replace(/\s+/g, " ");
  let tt; const recado = $("#toast"), avisa = (t) => { (dg.open ? dg : document.body).append(recado); recado.textContent = t; recado.hidden = false; clearTimeout(tt); tt = setTimeout(() => { recado.hidden = true; }, 4500); };
  const dm = (d) => d.slice(8) + "/" + d.slice(5, 7), SEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"], semana = (d) => SEM[new Date(d + "T12:00:00Z").getUTCDay()];
  const hora = (h) => { const [a, b] = h.split(":"); return +a + "h" + (b === "00" ? "" : b); }, reais = (v) => "R$ " + (+v % 1 ? (+v).toFixed(2).replace(".", ",") : +v);
  const guarda = (v) => { try { if (v) localStorage.setItem("curso_eu", JSON.stringify(v)); else localStorage.removeItem("curso_eu"); } catch (e) { /* aba anônima */ } };
  const guardado = () => { try { return JSON.parse(localStorage.getItem("curso_eu")); } catch (e) { return null; } };

  /* ---------- Conversa com o banco ---------- */
  const semRede = () => Object.assign(new Error("Sem conexão. Confira a internet e tente de novo."), { rede: true });
  async function pede(f, ms) {
    if (!sb || navigator.onLine === false) throw semRede();
    let r; try { r = await Promise.race([f(), new Promise((_, no) => setTimeout(() => no(semRede()), ms || 25000))]); } catch (e) { throw semRede(); }
    if (r.error) throw /fetch|network|load failed/i.test(r.error.message || "") ? semRede() : Object.assign(new Error(r.error.message), { code: r.error.code });
    return r.data;
  }
  const rpc = (n, d) => pede(() => sb.rpc(n, d));
  async function insiste(f) { for (let n = 1; ; n++) try { return await f(); } catch (e) { if (/exists|duplicate/i.test(e.message)) return null; if (!e.rede || n > 2) throw e; await new Promise((ok) => setTimeout(ok, n * 1500)); } }
  const erroTxt = (e) => (e.rede ? e.message : e.code === "42501" ? "A sua entrada venceu. Entre de novo." : /Muitas tentativas/.test(e.message) ? e.message : "Não deu certo. Tente de novo.");

  /* ---------- Arquivo do comprovante ---------- */
  const EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };
  const tipoDe = (f) => (EXT[f.type] ? f.type : Object.keys(EXT).find((t) => EXT[t] === (f.name || "").split(".").pop().toLowerCase().replace("jpeg", "jpg")) || "");
  /* Foto grande é reduzida no aparelho. Se ele não consegue abrir a foto, ela vai como está. */
  async function prepara(f) {
    const t = tipoDe(f);
    if (!t) throw new Error("Envie uma foto, um print ou um PDF.");
    if (t !== "application/pdf" && (f.size > 6e5 || /hei/.test(t))) {
      const u = URL.createObjectURL(f);
      try {
        const i = new Image(); i.src = u; await i.decode();
        const r = Math.min(1, 1800 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = Math.round(i.width * r); c.height = Math.round(i.height * r);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82)); if (b) return { b, t: "image/jpeg", nome: f.name };
      } catch (e) { /* segue com o original */ } finally { URL.revokeObjectURL(u); }
    }
    if (f.size > 10485760) throw new Error("Esse arquivo passa de 10 MB. Mande um print do comprovante.");
    return { b: f, t, nome: f.name };
  }
  const sobe = (pasta, a) => insiste(() => pede(() => sb.storage.from("curso").upload(`${pasta}/01.${EXT[a.t]}`, a.b, { contentType: a.t, cacheControl: "3600" }), 120000));
  const NUVEM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M4.5 15v3.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>';
  let arq = null, mini = "";
  const caixaArq = () => (arq ? `<div class="arq"><i ${mini ? `style="background-image:url('${mini}')"` : ""}>${mini ? "" : "PDF"}</i><span>${esc(arq.nome || "Comprovante")}</span><button class="b" type="button" data-a="tiraarq">Trocar</button></div>`
    : `<label class="solta">${NUVEM}<b>Anexar comprovante</b><span class="dica">Foto, print ou PDF</span><input type="file" id="arq" accept="image/*,application/pdf" aria-label="Anexar comprovante"></label>`);
  async function escolhe(f) {
    if (!f) return; $("#e-msg").hidden = true;
    try { arq = await prepara(f); if (mini) URL.revokeObjectURL(mini); mini = arq.t === "application/pdf" || /hei/.test(arq.t) ? "" : URL.createObjectURL(arq.b); } catch (e) { arq = null; falha(e.message); }
    $("#cx-arq").innerHTML = caixaArq();
  }
  const falha = (t) => { const m = $("#e-msg"); m.textContent = t; m.hidden = false; m.scrollIntoView({ block: "center", behavior: "smooth" }); };

  /* ---------- Página da pessoa ---------- */
  let C = null, eu = null;
  const capa = () => `<header class="capa"><img src="assets/escudo-vale-da-cura.png" alt="Track Vale da Cura"><h1 class="display">Training Day</h1><p>Curso obrigatório para servir no TOP.</p></header>
    <div class="dados"><div><b>${dm(C.data)} · ${hora(C.hora)}</b><span>${semana(C.data)}</span></div><div><b>Online</b><span>${C.horas} horas</span></div><div><b>${reais(C.valor)}</b><span>pelo Pix</span></div></div>`;
  const PE = '<p class="pe"><a href="./">Ir para a página inicial</a></p>';
  const pix = () => (C.pix ? `<div class="pix"><div><small>Chave Pix</small><b>${esc(C.pix)}</b></div><button class="b pri" type="button" data-a="pix">Copiar</button></div>` : "");
  const campos = (d) => `<div class="c"><label for="nome">Nome completo</label><input class="input" id="nome" autocomplete="name" autocapitalize="words" maxlength="120" value="${esc((d && d.nome) || "")}"><span class="dica">Ele sai no certificado do jeito que você escrever.</span></div>
    <div class="c"><label for="numero">Número de legendário</label><input class="input" id="numero" inputmode="numeric" autocomplete="off" maxlength="10" value="${esc((d && d.numero) || "")}"></div>`;
  const MSG = '<div class="msg" id="e-msg" role="alert" hidden></div>';
  function telaInscricao(d) {
    app.innerHTML = `<div class="pub">${capa()}${C.abertas ? `<section class="cartao"><h2>1. Faça o Pix</h2><p>${reais(C.valor)} para a chave abaixo. Já pagou? Vá direto para a inscrição.</p>${pix()}</section>
      <form class="cartao" id="f-insc" novalidate><h2>2. Inscreva-se</h2>${campos(d)}<div class="c"><span class="rot">Comprovante do Pix</span><div id="cx-arq">${caixaArq()}</div></div>${MSG}<button class="btn btn-primary larga" style="margin-top:22px" id="go">Enviar inscrição</button></form>`
      : '<section class="cartao"><h2>Inscrições encerradas</h2><p>Se você já se inscreveu, veja abaixo a sua situação e o seu certificado.</p></section>'}
      <button class="volta" type="button" data-a="ja">Já me inscrevi, ver minha situação</button>${PE}</div>`;
  }
  function telaJa(d) {
    app.innerHTML = `<div class="pub">${capa()}<form class="cartao" id="f-ja" novalidate><h2>Minha inscrição</h2><p>Use o nome e o número que você colocou na inscrição.</p>${campos(d).replace(/<span class="dica">.*?<\/span>/, "")}${MSG}<button class="btn btn-primary larga" style="margin-top:22px" id="go">Ver minha situação</button></form><button class="volta" type="button" data-a="nova">Ainda não me inscrevi</button>${PE}</div>`;
  }
  const item = (ok, t, p) => `<li class="${ok ? "ok" : ""}"><b>${t}</b><p>${p}</p></li>`;
  function telaEu(novo) {
    const passou = C.data < C.hoje, n = esc(eu.nome.split(" ")[0]);
    app.innerHTML = `<div class="pub">${capa()}<section class="cartao" id="situacao"><h2>${eu.certificado ? `Parabéns, ${n}!` : eu.pago ? (novo ? `Você está dentro, ${n}!` : `Tudo certo, ${n}`) : `Falta o comprovante, ${n}`}</h2>
      <ol class="etapas">
      ${eu.pago ? item(1, "Inscrição e comprovante", "Recebidos.") : `<li><b>Inscrição e comprovante</b>${eu.recusa ? `<p class="err">O comprovante não foi aceito: ${esc(eu.recusa)}</p>` : "<p>Anexe o comprovante do Pix para entrar no curso.</p>"}${pix()}<div style="margin-top:12px" id="cx-arq">${caixaArq()}</div>${MSG}<button class="b pri larga" type="button" data-a="reenvia">Enviar comprovante</button></li>`}
      ${eu.pago && eu.grupo ? `<li><b>Grupo do WhatsApp</b><p>O link da reunião online vai ser enviado no grupo. Se você ainda não está nele, entre agora.</p><a class="b zap larga" href="${esc(eu.grupo)}" target="_blank" rel="noopener">Entrar no grupo</a></li>` : ""}
      ${eu.presente ? item(1, "Presença na reunião online", "Confirmada.") : item(0, "Presença na reunião online", passou && eu.pago ? "A sua presença não foi registrada. Se você participou, fale com a coordenação." : `${semana(C.data).replace(/^./, (x) => x.toUpperCase())}, ${dm(C.data)}, às ${hora(C.hora)}. Participe e responda à chamada: sem ela, o certificado não sai.`)}
      ${eu.certificado ? `<li class="ok"><b>Certificado</b><p>O seu certificado está pronto.</p><button class="b pri larga" type="button" data-a="cert">Baixar certificado</button></li>` : item(0, "Certificado", "Aparece aqui depois do curso, para baixar.")}
      </ol></section><button class="volta" type="button" data-a="sair">Sair, não sou ${n}</button>${PE}</div>`;
    if (novo) $("#situacao").scrollIntoView({ block: "start" });
  }
  const NOMES = (n) => n.split(" ").filter((p) => p.length > 2).length >= 2;
  const lidos = () => { const d = { nome: limpo($("#nome").value), numero: dig($("#numero").value) }; if (!NOMES(d.nome)) { falha("Escreva o seu nome completo."); $("#nome").focus(); return null; } if (!d.numero) { falha("Escreva o seu número de legendário."); $("#numero").focus(); return null; } return d; };
  async function ocupa(b, t, f) { const era = b.innerHTML; b.disabled = true; b.textContent = t; try { await f(); } catch (e) { console.error(e); falha(erroTxt(e)); } finally { if (b.isConnected) { b.disabled = false; b.innerHTML = era; } } }
  const ST = { ja_existe: "Esse número já está inscrito com outro nome. Confira o número ou fale com a coordenação.", fechada: "As inscrições já foram encerradas.", dados_invalidos: "Confira o nome completo e o número.", bloqueado: "Muitas tentativas. Espere 15 minutos e tente de novo." };
  async function envia(d) {
    if (!arq) return falha("Anexe o comprovante do Pix.");
    const r = await insiste(() => rpc("curso_inscreve", { p_nome: d.nome, p_numero: d.numero }));
    if (r.status !== "ok") return falha(ST[r.status] || "Não deu certo. Tente de novo.");
    await sobe(r.pasta, arq);
    eu = await rpc("curso_conclui_envio", { p_pasta: r.pasta }).catch(async (e) => { const x = await rpc("curso_entra", { p_numero: d.numero, p_nome: d.nome }); if (x.pago) return x; throw e; });
    arq = null; guarda({ nome: eu.nome, numero: eu.numero }); telaEu(true);
  }

  /* ---------- Chamada do dia ---------- */
  const codigo = (new URLSearchParams(location.search).get("c") || "").trim().toUpperCase();
  const quadro = (t, p, extra) => { app.innerHTML = `<div class="pub"><header class="capa"><img src="assets/escudo-vale-da-cura.png" alt="Track Vale da Cura"><h1 class="display">Training Day</h1></header><section class="cartao"><h2>${t}</h2><p>${p}</p>${extra || ""}</section></div>`; };
  const EXPIROU = () => quadro("Este link não vale mais", "O link da chamada só funciona durante a reunião. Se você participou e não conseguiu responder, fale com a coordenação.");
  async function telaChamada() {
    quadro("Carregando…", "");
    let s; try { s = await insiste(() => rpc("curso_chamada", { p_codigo: codigo })); } catch (e) { return quadro("Sem conexão", "Confira a internet e abra o link de novo.", '<button class="b pri larga" style="margin-top:18px" data-a="denovo">Tentar de novo</button>'); }
    if (!s.ativo) return EXPIROU();
    app.innerHTML = `<div class="pub"><header class="capa"><img src="assets/escudo-vale-da-cura.png" alt="Track Vale da Cura"><h1 class="display">Training Day</h1><p>Chamada de ${dm(s.data)}</p></header><form class="cartao" id="f-cham" novalidate><h2>Responda à chamada</h2><p>Use o nome e o número da sua inscrição no curso.</p>${campos(guardado()).replace(/<span class="dica">.*?<\/span>/, "")}${MSG}<button class="btn btn-primary larga" style="margin-top:22px" id="go">Estou presente</button></form></div>`;
  }
  const VER = '<a class="b pri larga" style="margin-top:18px" href="curso.html#eu">Ver minha situação</a>';
  async function responde(d) {
    const r = await insiste(() => rpc("curso_presenca", { p_codigo: codigo, p_numero: d.numero, p_nome: d.nome, p_aparelho: Store.aparelho() })), n = esc(r.nome || "");
    if (r.status === "ok") { guarda(d); return quadro(`Presença confirmada, ${n}!`, r.pago ? "O seu certificado já está liberado." : "Falta só o comprovante do pagamento. Assim que você anexar, o certificado é liberado.", VER.replace("Ver minha situação", r.pago ? "Ver o certificado" : "Anexar comprovante")); }
    if (r.status === "link_invalido" || r.status === "link_expirado") return EXPIROU();
    if (r.status === "aparelho_usado") return quadro("Este celular já respondeu", `Ele já marcou a presença de ${n}. Cada um responde no próprio celular. Se vocês assistiram juntos, fale com a coordenação.`);
    falha(r.status === "nao_encontrado" ? "Não encontramos essa inscrição no curso. Confira o nome e o número. Se ainda não se inscreveu, faça a inscrição e volte a este link." : ST[r.status] || "Feche a página e abra o link de novo.");
  }

  /* ---------- Toques ---------- */
  const copia = async (t, ok) => { try { await navigator.clipboard.writeText(t); avisa(ok); } catch (e) { const x = document.createElement("textarea"); x.value = t; (dg.open ? dg : document.body).append(x); x.select(); const foi = document.execCommand("copy"); x.remove(); avisa(foi ? ok : "Não consegui copiar. Segure o texto para copiar."); } };
  document.addEventListener("submit", (ev) => {
    const f = ev.target.id; if (!/^f-(insc|ja|cham)$/.test(f)) return; ev.preventDefault(); $("#e-msg").hidden = true;
    const d = lidos(); if (!d) return; if (f === "f-insc" && !arq) return falha("Anexe o comprovante do Pix.");
    ocupa($("#go"), f === "f-insc" ? "Enviando…" : "Conferindo…", async () => {
      if (f === "f-insc") return envia(d);
      if (f === "f-cham") return responde(d);
      const r = await rpc("curso_entra", { p_numero: d.numero, p_nome: d.nome });
      if (r.status !== "ok") return falha("Não encontramos essa inscrição. Confira o nome e o número.");
      eu = r; guarda({ nome: eu.nome, numero: eu.numero }); telaEu();
    });
  });
  document.addEventListener("change", (ev) => { if (ev.target.id === "arq") escolhe(ev.target.files[0]); });
  document.addEventListener("input", (ev) => { if (ev.target.id === "numero") ev.target.value = dig(ev.target.value); });
  const TOQUE = {
    pix: () => copia(C.pix, "Chave Pix copiada"), tiraarq: () => { arq = null; $("#cx-arq").innerHTML = caixaArq(); }, ja: () => { telaJa(guardado()); scrollTo(0, 0); }, nova: () => { telaInscricao(); scrollTo(0, 0); },
    sair: () => { guarda(null); eu = null; arq = null; telaInscricao(); scrollTo(0, 0); }, denovo: () => location.reload(),
    reenvia: (b) => { $("#e-msg").hidden = true; ocupa(b, "Enviando…", () => envia(eu)); }
  };
  document.addEventListener("click", (ev) => { const b = ev.target.closest("[data-a]"); if (b && TOQUE[b.dataset.a]) TOQUE[b.dataset.a](b); });

  async function inicio() {
    if (codigo) return telaChamada();
    app.innerHTML = '<p class="dica" style="text-align:center;padding:80px 20px">Carregando…</p>';
    try { C = await insiste(() => rpc("curso_abre")); } catch (e) { return quadro("Sem conexão", "Confira a internet e tente de novo.", '<button class="b pri larga" style="margin-top:18px" data-a="denovo">Tentar de novo</button>'); }
    const g = guardado();
    if (g) try { const r = await rpc("curso_entra", { p_numero: g.numero, p_nome: g.nome }); if (r.status === "ok") { eu = r; return telaEu(); } guarda(null); } catch (e) { /* segue para a inscrição */ }
    telaInscricao(g);
  }
  const rota = () => inicio();
  addEventListener("hashchange", rota); rota();
})();
