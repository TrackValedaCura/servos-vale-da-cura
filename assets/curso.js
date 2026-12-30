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
  const falha = (t) => { const m = $("#e-msg"); if (!m) return avisa(t); m.textContent = t; m.hidden = false; m.scrollIntoView({ block: "center", behavior: "smooth" }); };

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
      <form class="cartao" id="f-insc" novalidate><h2>2. Inscreva-se</h2><p>Após o pagamento e o envio dos seus dados, o link da reunião será enviado no grupo oficial do Training Day.</p>${campos(d)}<div class="c"><span class="rot">Comprovante do Pix</span><div id="cx-arq">${caixaArq()}</div></div>${MSG}<button class="btn btn-primary larga" style="margin-top:22px" id="go">Enviar inscrição</button></form>`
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
      ${eu.pago && eu.grupo && !eu.certificado ? `<li><b>Grupo do WhatsApp</b><p>O link da reunião online vai ser enviado no grupo. Se você ainda não está nele, entre agora.</p><a class="b zap larga" href="${esc(eu.grupo)}" target="_blank" rel="noopener">Entrar no grupo</a></li>` : ""}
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
  const VER = '<a class="b pri larga" style="margin-top:18px" href="curso.html">Ver minha situação</a>';
  async function responde(d) {
    const r = await insiste(() => rpc("curso_presenca", { p_codigo: codigo, p_numero: d.numero, p_nome: d.nome, p_aparelho: Store.aparelho() })), n = esc(r.nome || "");
    if (r.status === "ok") { guarda(d); return quadro(`Presença confirmada, ${n}!`, r.pago ? "O seu certificado já está liberado." : "Falta só o comprovante do pagamento. Assim que você anexar, o certificado é liberado.", VER.replace("Ver minha situação", r.pago ? "Ver o certificado" : "Anexar comprovante")); }
    if (r.status === "link_invalido" || r.status === "link_expirado") return EXPIROU();
    if (r.status === "aparelho_usado") return quadro("Este celular já respondeu", `Ele já marcou a presença de ${n}. Cada um responde no próprio celular. Se vocês assistiram juntos, fale com a coordenação.`);
    falha(r.status === "nao_encontrado" ? "Não encontramos essa inscrição no curso. Confira o nome e o número. Se ainda não se inscreveu, faça a inscrição e volte a este link." : ST[r.status] || "Feche a página e abra o link de novo.");
  }

  /* ---------- Certificado em PDF ---------- */
  const poe = (src) => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(semRede()); }; document.head.append(s); });
  async function certificado(nomes, c, arquivo) { for (const s of ["assets/jspdf.umd.min.js", "assets/certificado-arte.js", "assets/certificado.js"]) await poe(s); window.certificadoPdf(nomes, c).save(arquivo + ".pdf"); }
  const arqNome = (n) => "Certificado Training Day - " + n.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "");

  /* ---------- Painel do coordenador do movimento ---------- */
  let P = null, F = { q: "", f: "" }, relogio = 0;
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const PAG = () => new URL("curso.html", location.href.split(/[?#]/)[0]).href;
  const quando = (t) => new Date(t).toLocaleString("pt-BR", { timeZone: "America/Boa_Vista", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
  const pagto = (i) => (i.pago_em ? ["ok", "Pagamento conferido"] : i.recusa ? ["no", "Comprovante recusado"] : i.enviado_em ? ["av", "Conferir comprovante"] : ["no", "Falta o comprovante"]);
  const situ = (i) => (i.cert_em ? ["ok", "Certificado liberado"] : i.presente_em ? ["av", "Presente"] : ["", P.data < P.hoje ? "Não participou" : "Aguardando o curso"]);
  const FIL = { "": ["Todos", () => true], falta: ["Falta o comprovante", (i) => !i.em_dia], conf: ["Comprovante para conferir", (i) => i.em_dia && !i.pago_em], pres: ["Presentes", (i) => i.presente_em], aus: ["Sem presença", (i) => !i.presente_em], cert: ["Certificado liberado", (i) => i.cert_em] };
  const falaGrupo = () => `Fala, legendários!\n\nO nosso curso *Training Day* será dia *${dm(P.data)}*, ${semana(P.data)}, às *${hora(P.hora)}*, de forma online.\n\nEle é *obrigatório* para servir no TOP.\n\nValor: *${reais(P.valor)}*${P.pix ? `\nChave Pix: ${P.pix}` : ""}\n\nFaça a sua inscrição e anexe o comprovante aqui:\n${PAG()}\n\nO certificado é liberado para quem se inscreveu e respondeu à chamada durante a reunião.\n\nAHU!`;
  const linkCh = () => PAG() + "?c=" + P.codigo;
  function blocoChamada() {
    if (P.codigo) return `<section class="bl viva"><h2>Chamada aberta até ${new Date(P.ate).toLocaleTimeString("pt-BR", { timeZone: "America/Boa_Vista", hour: "2-digit", minute: "2-digit" })}</h2><p>Cole o link no chat do Google Meet. Já responderam: ${P.lista.filter((i) => i.presente_em).length}.</p><div class="acoes"><button class="b pri" data-a="copiach">Copiar link da chamada</button><button class="b" data-a="fechach">Encerrar</button></div></section>`;
    if (P.data === P.hoje) return `<section class="bl"><h2>Chamada de hoje</h2><p>Gere o link durante a reunião. Ele vale 1 hora, e cada celular responde por uma pessoa.</p><button class="b pri" data-a="abrech">Gerar link da chamada</button></section>`;
    return `<section class="bl"><h2>Chamada</h2><p>${P.data > P.hoje ? `No dia ${dm(P.data)}, durante a reunião, gere aqui o link e cole no chat do Google Meet.` : `O curso foi no dia ${dm(P.data)}. Se alguém participou e não respondeu, abra a pessoa e marque a presença.`}</p></section>`;
  }
  function desenha() {
    const l = P.lista, n = (f) => l.filter(f).length, ct = n((i) => i.cert_em);
    app.innerHTML = `<div class="wrap"><div class="topo"><div><h1>Training Day</h1><p class="dica">${semana(P.data)}, ${dm(P.data)}, às ${hora(P.hora)}. ${P.abertas && P.data >= P.hoje ? "Inscrições abertas." : "Inscrições encerradas."}</p></div><div class="acoes"><button class="b" data-a="config">Dados do curso</button><button class="b" data-a="planilha">Baixar planilha</button></div></div>
      <div class="nums"><div><b>${l.length}</b><span>${l.length === 1 ? "inscrito" : "inscritos"}</span></div><div><b>${n((i) => i.em_dia)}</b><span>com pagamento</span></div><div><b>${n((i) => i.presente_em)}</b><span>presentes</span></div><div><b>${ct}</b><span>${ct === 1 ? "certificado" : "certificados"}</span></div></div>
      <div class="par"><section class="bl"><h2>Inscrição e comprovante</h2><p>Mande no grupo. A pessoa se inscreve e anexa o comprovante pelo link.</p><div class="acoes"><button class="b pri" data-a="copiamsg">Copiar mensagem</button><button class="b" data-a="copialink">Copiar só o link</button></div></section>${blocoChamada()}</div>
      <div class="barraf"><input class="input" id="q" type="search" placeholder="Buscar por nome ou número" aria-label="Buscar" value="${esc(F.q)}"><select class="input" id="fl" aria-label="Filtrar">${Object.keys(FIL).map((k) => `<option value="${k}" ${F.f === k ? "selected" : ""}>${FIL[k][0]} (${n(FIL[k][1])})</option>`).join("")}</select><button class="b" data-a="inclui">Incluir pessoa</button>${ct ? '<button class="b" data-a="todoscert">Baixar todos os certificados</button>' : ""}</div>
      <div class="lista" id="lista"></div></div>`;
    linhas();
  }
  function linhas() {
    const q = norm(F.q), l = P.lista.filter((i) => FIL[F.f][1](i) && (!q || norm(i.nome).includes(q) || i.numero.includes(q)));
    $("#lista").innerHTML = l.map((i) => { const a = pagto(i), b = situ(i); return `<button class="pess" data-id="${i.id}"><span><b>${esc(i.nome)}</b><small>Nº ${i.numero}</small></span><span class="et ${a[0]}">${a[1]}</span><span class="et ${b[0]}">${b[1]}</span><i aria-hidden="true">›</i></button>`; }).join("") || `<p class="nada">${P.lista.length ? "Ninguém nesta busca." : "Ninguém se inscreveu ainda. Copie a mensagem e mande no grupo."}</p>`;
  }
  const janela = (t, h) => { document.body.append(recado); dg.innerHTML = `<div class="dt"><h2>${esc(t)}</h2><button class="x" data-a="fecha" aria-label="Fechar">✕</button></div>${h}`; if (!dg.open) dg.showModal(); };
  const acha = (id) => P.lista.find((i) => i.id === id);
  async function ficha(id) {
    const i = acha(id), n = i.nome.split(" ")[0], tem = i.comprovante.length;
    const zap = i.whatsapp ? `https://wa.me/${i.whatsapp}?text=${encodeURIComponent(i.cert_em ? `Parabéns, ${n}! O seu certificado do Training Day está pronto. Baixe aqui, com o seu nome e o seu número de legendário:\n${PAG()}` : i.recusa ? `${n}, o comprovante do Training Day não foi aceito: ${i.recusa}\n\nAnexe de novo por aqui:\n${PAG()}` : !i.em_dia ? `${n}, falta anexar o comprovante do Training Day. É por aqui:\n${PAG()}` : `${n}, `)}` : "";
    janela(i.nome, `<p class="dica">Legendário nº ${i.numero}. ${i.incluido_por ? "Incluído por " + esc(i.incluido_por) : "Inscrito"} em ${quando(i.criado_em)}.</p>
      <section class="blc"><h3 class="et ${pagto(i)[0]}">${pagto(i)[1]}</h3><p>${i.pago_em ? `Por ${esc(i.pago_por)}, em ${quando(i.pago_em)}.` : i.recusa ? esc(i.recusa) : i.enviado_em ? `Anexado em ${quando(i.enviado_em)}. A pessoa já está dentro; se o comprovante estiver errado, recuse.` : "Se ele já pagou e mandou no grupo, anexe aqui ou marque como pago."}</p>
        ${tem ? '<div id="comp"><p>Abrindo o comprovante…</p></div>' : ""}<div class="acoes">${i.pago_em ? '<button class="b" data-m="naopago">Desmarcar pagamento</button>' : `<button class="b pri" data-m="pago">${tem ? "Pagamento conferido" : "Marcar como pago"}</button>`}${tem && !i.recusa ? '<button class="b mau" data-a="recusa">Recusar comprovante</button>' : ""}<label class="b" style="position:relative;overflow:hidden">Anexar por ele<input type="file" id="arq-adm" accept="image/*,application/pdf" style="position:absolute;inset:0;opacity:0;font-size:0;cursor:pointer"></label></div></section>
      <section class="blc"><h3 class="et ${i.presente_em ? "ok" : ""}">${i.presente_em ? "Presente no curso" : "Sem presença"}</h3><p>${i.presente_em ? (i.presente_por ? `Marcado por ${esc(i.presente_por)}, em ${quando(i.presente_em)}.` : `Respondeu à chamada em ${quando(i.presente_em)}.`) : "Ele responde pelo link da chamada. Você também pode marcar."}</p><div class="acoes"><button class="b" data-m="${i.presente_em ? "ausente" : "presente"}">${i.presente_em ? "Tirar presença" : "Marcar presença"}</button></div></section>
      <section class="blc"><h3 class="et ${i.cert_em ? "ok" : ""}">${i.cert_em ? "Certificado liberado" : "Certificado"}</h3><p>${i.cert_em ? "Ele baixa pela página do curso. Você também pode baixar e enviar." : "Sai quando houver pagamento e presença."}</p><div class="acoes">${i.cert_em ? '<button class="b pri" data-a="umcert">Baixar certificado</button>' : ""}${zap ? `<a class="b zap" href="${esc(zap)}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ""}<button class="b" data-a="edita">Corrigir nome ou número</button></div></section>`);
    dg.dataset.id = id;
    if (tem) {
      let h; try {
        const u = await pede(() => sb.storage.from("curso").createSignedUrls(i.comprovante, 3600));
        h = u.filter((x) => x.signedUrl).map((x) => (/\.(jpg|png|webp)$/.test(x.path) ? `<a class="comp" href="${esc(x.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(x.signedUrl)}" alt="Comprovante"></a>` : `<a class="b" style="margin-top:12px" href="${esc(x.signedUrl)}" target="_blank" rel="noopener">Abrir o comprovante em ${x.path.split(".").pop().toUpperCase()}</a>`)).join("");
      } catch (e) { h = ""; }
      const c = $("#comp"); if (c && dg.dataset.id === id) c.innerHTML = h || "<p>Não consegui abrir o comprovante. Feche e tente de novo.</p>";
    }
  }
  const campo = (id, rot, attr) => `<div class="c"><label for="${id}">${rot}</label><input class="input" id="${id}" ${attr}></div>`;
  const ERR = { ja_existe: "Esse número já está inscrito.", dados_invalidos: "Confira os dados.", tem_certificado: "Tire a presença antes de trocar o número: o certificado já saiu com ele.", nao_encontrado: "Essa inscrição não existe mais.", fora_do_dia: "O link da chamada só pode ser gerado no dia do curso." };
  async function faz(b, f, ok) {
    if (b) b.disabled = true;
    try { const r = await f(); if (r && r.status && r.status !== "ok") { avisa(ERR[r.status] || "Não deu certo."); return false; } P = await rpc("curso_lista"); desenha(); if (ok) avisa(ok); return true; }
    catch (e) { console.error(e); if (e.code === "42501") { if (dg.open) dg.close(); semEntrada(); } else avisa(/PDF|10 MB/.test(e.message) ? e.message : erroTxt(e)); return false; } finally { if (b && b.isConnected) b.disabled = false; }
  }
  const semEntrada = () => { P = null; quadro("Área do coordenador", "Entre pela Entrada da equipe com o seu número e a sua data de nascimento.", '<a class="b pri larga" style="margin-top:18px" href="./#equipe" target="_top">Entrada da equipe</a>'); };
  async function telaPainel() {
    app.innerHTML = '<p class="dica" style="text-align:center;padding:80px 20px">Carregando…</p>';
    try { if (!sb || !(await sb.auth.getSession()).data.session) return semEntrada(); P = await rpc("curso_lista"); } catch (e) { return e.code === "42501" ? semEntrada() : quadro("Sem conexão", "Confira a internet e tente de novo.", '<button class="b pri larga" style="margin-top:18px" data-a="denovo">Tentar de novo</button>'); }
    desenha();
    /* Com a chamada aberta, os nomes entram sozinhos */
    relogio = setInterval(async () => { if (!P || document.hidden || dg.open || !P.codigo && P.data !== P.hoje || document.activeElement && document.activeElement.id === "q") return; try { P = await rpc("curso_lista"); if (!dg.open) desenha(); } catch (e) { /* tenta na próxima */ } }, 12000);
  }
  async function planilha() {
    await poe("assets/vendor/xlsx-js-style-1.2.0.js"); const X = window.XLSX, T = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "FF4D0A" } } };
    const w = X.utils.aoa_to_sheet([["Nome", "Número", "WhatsApp", "Pagamento", "Presença", "Certificado"].map((v) => ({ v, t: "s", s: T })), ...P.lista.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map((i) => [i.nome, i.numero, i.whatsapp || "", pagto(i)[1], i.presente_em ? "Presente" : "Sem presença", i.cert_em ? "Liberado" : ""])]);
    w["!cols"] = [36, 12, 18, 24, 16, 14].map((wch) => ({ wch })); const b = X.utils.book_new(); X.utils.book_append_sheet(b, w, "Training Day"); X.writeFile(b, `Training Day ${dm(P.data).replace("/", "-")}.xlsx`);
  }
  const MARCA = { pago: [{ pago: true }, "Pagamento conferido"], naopago: [{ pago: false }, "Pagamento desmarcado"], presente: [{ presente: true }, "Presença marcada"], ausente: [{ presente: false }, "Presença retirada"] };
  const marca = async (b, p, ok) => { const id = dg.dataset.id; if (await faz(b, () => rpc("curso_marca", { p_id: id, p }), ok)) ficha(id); };
  const ADM = {
    fecha: () => dg.close(), copiamsg: () => copia(falaGrupo(), "Mensagem copiada"), copialink: () => copia(PAG(), "Link copiado"), copiach: () => copia(linkCh(), "Link da chamada copiado"),
    abrech: async (b) => { if (await faz(b, () => rpc("curso_link", { p_minutos: 60 }))) copia(linkCh(), "Link gerado e copiado"); }, fechach: (b) => faz(b, () => rpc("curso_link", { p_minutos: null }), "Chamada encerrada"),
    planilha: (b) => faz(b, planilha), umcert: (b) => { const i = acha(dg.dataset.id); return faz(b, () => certificado([i.nome], P, arqNome(i.nome))); },
    todoscert: (b) => faz(b, () => certificado(P.lista.filter((i) => i.cert_em).map((i) => i.nome).sort((x, y) => x.localeCompare(y)), P, "Certificados Training Day")),
    recusa: () => janela("Recusar comprovante", `<p class="dica">A pessoa vê o motivo e pode anexar de novo. Sem comprovante aceito, o certificado não sai.</p>${campo("motivo", "Motivo", 'maxlength="300" placeholder="Ex.: o valor está diferente"')}<button class="btn btn-primary larga" style="margin-top:20px" data-a="recusar">Recusar</button>`),
    recusar: (b) => { const m = limpo($("#motivo").value); if (!m) return avisa("Escreva o motivo."); marca(b, { recusa: m }, "Comprovante recusado"); },
    edita: () => { const i = acha(dg.dataset.id); janela("Corrigir", `${campo("e-nome", "Nome completo", `maxlength="120" value="${esc(i.nome)}"`)}${campo("e-num", "Número de legendário", `inputmode="numeric" maxlength="10" value="${i.numero}"`)}<button class="btn btn-primary larga" style="margin-top:20px" data-a="corrige">Salvar</button>`); },
    corrige: (b) => { const nome = limpo($("#e-nome").value), numero = dig($("#e-num").value); if (!NOMES(nome) || !numero) return avisa("Preencha o nome completo e o número."); marca(b, { nome, numero }, "Salvo"); },
    inclui: () => janela("Incluir pessoa", `<p class="dica">Para quem já pagou e mandou o comprovante no grupo. Depois de incluir, você pode anexar o comprovante.</p>${campo("e-nome", "Nome completo", 'maxlength="120"')}${campo("e-num", "Número de legendário", 'inputmode="numeric" maxlength="10"')}<label class="ck"><input type="checkbox" id="e-pago" checked><span>Já pagou</span></label><button class="btn btn-primary larga" style="margin-top:20px" data-a="incluir">Incluir</button>`),
    incluir: async (b) => { const nome = limpo($("#e-nome").value), numero = dig($("#e-num").value), pago = $("#e-pago").checked; if (!NOMES(nome) || !numero) return avisa("Preencha o nome completo e o número."); if (await faz(b, () => rpc("curso_poe", { p_nome: nome, p_numero: numero, p_pago: pago }), "Pessoa incluída")) { const i = P.lista.find((x) => x.numero === numero); if (i) ficha(i.id); } },
    config: () => janela("Dados do curso", `<div class="g2">${campo("k-data", "Data", `type="date" value="${P.data}"`)}${campo("k-hora", "Horário", `type="time" value="${P.hora}"`)}${campo("k-horas", "Carga horária", `inputmode="numeric" maxlength="2" value="${P.horas}"`)}${campo("k-valor", "Valor (R$)", `inputmode="decimal" value="${String(+P.valor).replace(".", ",")}"`)}</div>${campo("k-pix", "Chave Pix", `maxlength="120" value="${esc(P.pix || "")}"`)}${campo("k-grupo", "Link do grupo do WhatsApp", `value="${esc(P.grupo || "")}"`)}<label class="ck"><input type="checkbox" id="k-ab" ${P.abertas ? "checked" : ""}><span>Inscrições abertas</span></label><button class="btn btn-primary larga" style="margin-top:20px" data-a="salvaconf">Salvar</button>`),
    salvaconf: async (b) => { const v = (k) => $("#k-" + k).value.trim(); if (!v("data") || !v("hora")) return avisa("Preencha a data e o horário."); if (await faz(b, () => rpc("curso_config_salva", { p: { data: v("data"), hora: v("hora"), horas: v("horas"), valor: (v("valor").includes(",") ? v("valor").replace(/\./g, "") : v("valor")).replace(",", "."), pix: v("pix"), grupo: v("grupo").split("?")[0], abertas: $("#k-ab").checked } }), "Salvo")) dg.close(); }
  };
  document.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (!b) return; if (b.dataset.id) return void ficha(b.dataset.id); if (b.dataset.m) return void marca(b, ...MARCA[b.dataset.m]); if (ADM[b.dataset.a]) ADM[b.dataset.a](b); });
  document.addEventListener("input", (ev) => { if (ev.target.id === "q") { F.q = ev.target.value; linhas(); } if (ev.target.id === "e-num") ev.target.value = dig(ev.target.value); });
  document.addEventListener("change", (ev) => {
    if (ev.target.id === "fl") { F.f = ev.target.value; linhas(); }
    if (ev.target.id === "arq-adm" && ev.target.files[0]) { const id = dg.dataset.id, f = ev.target.files[0]; avisa("Enviando…"); faz(null, async () => { const a = await prepara(f), pasta = await rpc("curso_painel_envio", { p_id: id }); await sobe(pasta, a); await rpc("curso_painel_envio", { p_id: id, p_pasta: pasta }); }, "Comprovante anexado").then((ok) => ok && ficha(id)); }
  });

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
    cert: (b) => ocupa(b, "Preparando…", () => certificado([eu.nome], C, arqNome(eu.nome))),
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
  const rota = () => { clearInterval(relogio); if (dg.open) dg.close(); if (location.hash === "#painel" && !codigo) telaPainel(); else inicio(); };
  addEventListener("hashchange", rota); rota();
})();
