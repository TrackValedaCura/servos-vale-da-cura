/* Pré-inscrição das esposas (esposas.html) e painel da coordenação delas (esposas.html#painel).
   As permissões são conferidas no servidor (supabase-esposas.sql); aqui só pedimos. */
(function () {
  const { campoFoto, Store, esc } = window.LGND, sb = Store.client;
  const $ = (s, e) => (e || document).querySelector(s), $$ = (s, e) => [...(e || document).querySelectorAll(s)];
  const app = $("#app"), dg = $("#dg"), dig = (v) => String(v || "").replace(/\D/g, ""), limpo = (v) => String(v || "").trim().replace(/\s+/g, " ");
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tel = (v) => { const d = dig(v).slice(0, 11); return d.length > 7 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d; };
  const data = (v) => { const d = dig(v).slice(0, 8); return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
  const telOk = (v) => /^[1-9][1-9]\d{8,9}$/.test(dig(v));
  const novoId = () => { if (crypto.randomUUID) return crypto.randomUUID(); const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); return h.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5"); };
  let tt; const recado = $("#toast"), avisa = (t) => { const e = recado; (dg.open ? dg : document.body).append(e); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 4500); };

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
  const real = {
    abre: () => insiste(() => rpc("esposas_abre")),
    async sobeFoto(f, whatsapp) {
      const pasta = await insiste(() => rpc("esposas_foto_abre", { p_whatsapp: whatsapp }));
      if (!pasta) return null; // já inscrita: a foto nem sobe
      for (const [n, b] of [["01", f.grande], ["02", f.mini]]) await insiste(() => pede(() => sb.storage.from("esposas").upload(`${pasta}/${n}.jpg`, b, { contentType: "image/jpeg", cacheControl: "3600" }), 60000));
      return pasta;
    },
    inscreve: (p) => insiste(() => rpc("esposa_inscreve", { p })),
    async dentro() { return !!sb && !!(await sb.auth.getSession()).data.session; },
    async entra(w, n) { if (!(await real.dentro())) await pede(() => sb.auth.signInAnonymously()); return rpc("esposas_entrar", { p_whatsapp: w, p_nascimento: n }); },
    async sai() { try { await rpc("esposas_sair"); } catch (e) { /* a entrada vence sozinha */ } await sb.auth.signOut({ scope: "local" }); },
    lista: () => rpc("esposas_lista"),
    async fotos(l) {
      const out = {}, mini = (c) => c.replace("/01.", "/02.");
      for (let i = 0; i < l.length; i += 100) {
        const p = l.slice(i, i + 100), u = {};
        (await pede(() => sb.storage.from("esposas").createSignedUrls([...p, ...p.map(mini)], 3600))).forEach((x) => { if (x.signedUrl) u[x.path] = x.signedUrl; });
        p.forEach((c) => { if (u[c]) out[c] = { grande: u[c], mini: u[mini(c)] || u[c] }; });
      }
      return out;
    },
    marca: (id, p) => rpc("esposa_marca", { p_id: id, p }),
    async apaga(e) { if (e.foto) await pede(() => sb.storage.from("esposas").remove([e.foto, e.foto.replace("/01.", "/02.")])); return rpc("esposa_apaga", { p_id: e.id }); },
    abertas: (sim) => rpc("esposas_abertas", { p_sim: sim }),
    area: (id, nome, descr, ativa) => rpc("esposas_area", { p_id: id, p_nome: nome, p_descr: descr, p_ativa: ativa }),
    equipe: () => rpc("esposas_equipe_lista"),
    equipePoe: (n, w, d, a) => rpc("esposas_equipe_poe", { p_nome: n, p_whatsapp: w, p_nascimento: d, p_area: a }),
    equipeTira: (id) => rpc("esposas_equipe_tira", { p_id: id }),
    previa: () => rpc("esposas_previa_lista"),
    previaCorrige: (id, nome, w) => rpc("esposa_previa_corrige", { p_id: id, p_nome: nome, p_whatsapp: w }),
    previaApaga: (id) => rpc("esposa_previa_apaga", { p_id: id })
  };
  const D = window.ESPOSAS_TESTE || real; // o teste troca o banco por pessoas inventadas
  const erroTxt = (e) => (e.rede ? e.message : e.code === "42501" ? "A sua entrada venceu. Entre de novo." : "Não deu certo. Tente de novo.");

  /* ---------- Inscrição ---------- */
  let areas = [], pick = [], vezes = {}, foto = null, pasta = null, id = null, passo = 0;
  const campo = (k, rot, attr, erro, cls) => `<div class="c ${cls || ""}"><label for="${k}">${rot}</label><input class="input" id="${k}" ${attr}><span class="err">${erro}</span></div>`;
  const simNao = (k, erro) => `<div class="op" role="radiogroup">${[["sim", "Sim"], ["nao", "Não"]].map(([v, t]) => `<label><input type="radio" name="${k}" value="${v}"><span>${t}</span></label>`).join("")}</div><span class="err" style="margin-top:8px">${erro}</span>`;
  const COORD = '<nav><a class="b coord" href="#painel"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>Entrada da coordenação</a></nav>';
  const CAPA = `<section class="capa">` + COORD + `<div><img class="esc" src="assets/escudo-vale-da-cura.png" alt=""><div><h1 class="display">Esposas de Legendários</h1><h2>Inscrição para servir</h2><p>Enquanto ele sobe a montanha, você também pode servir. Preencha os seus dados e escolha a área em que deseja servir no TOP. Leva uns 3 minutos.</p></div></div></section>`;
  const PE = '<p class="pe"><a href="./">Ir para a página dos legendários</a></p>';

  /* No computador, fotos passam dos dois lados do formulário, uma de cada vez: os lados nunca mostram a mesma. No celular nem são baixadas. */
  /* Cada item é o que um lado mostra de cada vez: uma foto em pé, ou três deitadas, uma sobre a outra. [foto, onde centrar da esquerda para a direita]. A 2 (duas mulheres) e a 3 (o casal sai do corte) não passam. */
  const FOTOS = [[[1, 45]], [[12, 40]], [[4, 50]], [[11, 60]], [[5, 28]], [[13, 40]], [[6, 50]], [[14, 30]], [[8, 50]], [[7, 55]], [[9, 65]]];
  const larga = window.matchMedia("(min-width:1100px)"), calma = window.matchMedia("(prefers-reduced-motion: reduce)");
  function mural() {
    if (!larga.matches || $(".mural")) return;
    const g = document.createElement("aside"); g.className = "mural"; g.setAttribute("aria-label", "Fotos dos TOPs");
    g.innerHTML = '<section><div></div><div></div></section><section><div></div><div></div></section><button type="button"></button>'; document.body.append(g);
    const lados = $$("section", g).map((l) => ({ fotos: l.children, cima: 1 })), bt = $("button", g); let n = 0, vez = 0, parada = calma.matches, ocupada = false;
    const rotulo = () => { bt.textContent = parada ? "▶" : "❚❚"; bt.setAttribute("aria-label", parada ? "Passar as fotos" : "Parar as fotos"); g.classList.toggle("parada", parada); };
    const mostra = (depois) => {
      if (ocupada) return; ocupada = true;
      const item = FOTOS[n % FOTOS.length].map(([k, x]) => [`assets/esposas/${k}.jpg`, x]);
      Promise.all(item.map(([u]) => new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = u; }))).then(() => {
        const l = lados[vez]; vez = 1 - vez; l.fotos[l.cima].className = "sai"; l.cima = 1 - l.cima; const f = l.fotos[l.cima];
        f.innerHTML = item.map(([u, x]) => `<i style="background-image:url(${u});background-position-x:${x}%"></i>`).join(""); f.className = "on"; document.body.classList.add("com-mural");
      }).catch(() => {}).then(() => { ocupada = false; n++; if (depois) depois(); });
    };
    bt.onclick = () => { parada = !parada; rotulo(); if (!parada) mostra(); };
    rotulo(); mostra(() => mostra());
    setInterval(() => { if (!parada && !document.hidden && larga.matches && document.body.classList.contains("insc")) mostra(); }, 4000);
  }
  if (larga.addEventListener) larga.addEventListener("change", () => { if (document.body.classList.contains("insc")) mural(); });

  async function telaInscricao() {
    mural(); $("#canto").innerHTML = ""; app.innerHTML = CAPA + '<div class="quadro"><div class="cartao"><p class="dica">Carregando…</p></div></div>' + PE;
    let c; try { c = await D.abre(); } catch (e) {
      if (location.hash === "#painel") return;
      $(".cartao").innerHTML = `<p>${esc(erroTxt(e))}</p><p style="margin-top:16px"><button class="b pri" id="denovo">Tentar de novo</button></p>`; $("#denovo").onclick = telaInscricao; return;
    }
    if (location.hash === "#painel") return;
    if (!c.abertas) { $(".cartao").innerHTML = '<div class="feito"><h2>Inscrições fechadas</h2><p>As pré-inscrições das esposas não estão abertas no momento. Fale com a coordenação.</p></div>'; return; }
    areas = c.areas; pick = []; vezes = {}; foto = null; pasta = null; id = novoId(); passo = 0;
    $(".cartao").innerHTML = `<form id="form" novalidate autocomplete="on">
      <ol class="prog"><li>Você</li><li>Igreja e marido</li><li>Servir</li></ol>
      <fieldset class="passo"><h2>Quem é você</h2><div class="g2">
        ${campo("nome", "Nome completo", 'autocomplete="name" maxlength="120"', "Escreva o seu nome e sobrenome.", "in")}
        ${campo("whatsapp", "Seu WhatsApp", 'type="tel" inputmode="tel" autocomplete="tel" placeholder="(95) 99999-9999"', "Escreva o seu WhatsApp com DDD.", "in")}
        <div class="c in" id="c-foto"><span class="rot">Sua foto</span><div id="foto"></div><span class="err" role="alert">Coloque uma foto do seu rosto para continuar.</span></div>
      </div></fieldset>
      <fieldset class="passo" hidden><h2>Igreja e marido</h2>
        ${campo("igreja", "Qual igreja você frequenta?", 'maxlength="120" autocomplete="off"', "Escreva o nome da sua igreja.")}
        <div class="grupo g2">${campo("pastor", "Nome do seu pastor ou pastora", 'maxlength="120" autocomplete="off"', "Escreva o nome do pastor ou da pastora.")}${campo("pastor_whatsapp", "WhatsApp do pastor ou pastora", 'type="tel" inputmode="tel" autocomplete="off" placeholder="(95) 99999-9999"', "Escreva o WhatsApp com DDD, diferente do seu.")}</div>
        <div class="grupo" id="g-serve"><span class="perg">Você serve em alguma área da igreja?</span>${simNao("serve", "Responda sim ou não.")}
          <div class="abre" id="a-serve" hidden>${campo("serve_igreja", "Em qual área?", 'maxlength="120" autocomplete="off" placeholder="Ex.: louvor, crianças, recepção"', "Escreva a área em que você serve.")}</div></div>
        <div class="grupo g2">
          ${campo("marido_nome", "Nome do seu marido legendário", 'maxlength="120" autocomplete="off"', "Escreva o nome e o sobrenome dele.")}
          ${campo("marido_numero", "Número de legendário dele", 'inputmode="numeric" autocomplete="off" maxlength="12" placeholder="Ex.: 123456"', "Escreva o número de legendário dele.")}
        </div></fieldset>
      <fieldset class="passo" hidden><h2>Onde quer servir</h2>
        <div id="g-areas"><span class="perg">Em qual área você deseja servir?</span><p class="dica" style="margin:-6px 0 14px">Toque na primeira opção. Se quiser, toque em outra para ser a segunda.</p>
          <div class="areas">${areas.map((a) => `<button type="button" class="area" data-area="${a.id}" aria-pressed="false"><i></i><b>${esc(a.nome)}</b>${a.descr ? `<small>${esc(a.descr)}</small>` : ""}</button>`).join("")}</div><span class="err" style="margin-top:10px">Escolha pelo menos uma área.</span></div>
        <div class="grupo" id="g-ja"><span class="perg">Você já serviu em algum TOP?</span>${simNao("ja", "Responda sim ou não.")}</div>
        <div class="grupo" id="g-vezes" hidden><span class="perg">Em quais áreas, e quantas vezes em cada uma?</span>
          <div class="vezes">${[...areas, { id: "outra", nome: "Outra área" }].map((a) => `<div class="vez" data-vez="${a.id}"><span>${esc(a.nome)}</span><div><button type="button" data-d="-1" aria-label="Menos uma vez em ${esc(a.nome)}">−</button><b>0</b><button type="button" data-d="1" aria-label="Mais uma vez em ${esc(a.nome)}">+</button></div></div>`).join("")}</div>
          <p class="dica" id="total" style="margin-top:10px"></p><span class="err" style="margin-top:8px">Toque no + das áreas em que você já serviu.</span>
          <div class="abre" id="a-outra" hidden>${campo("historico_outra", "Qual outra área?", 'maxlength="80" autocomplete="off"', "Escreva qual foi a área.")}</div></div>
        <div class="grupo" id="g-ok"><label class="ck"><input type="checkbox" id="ok"><span>Entendo que esta é uma pré-inscrição e autorizo a coordenação a usar meus dados e minha foto para organizar as equipes.</span></label><span class="err" style="margin-top:8px">Marque a caixa para enviar.</span></div></fieldset>
      <div class="av" id="erro" role="alert" hidden></div>
      <div class="nav"><button type="button" class="btn btn-ghost" id="volta">Voltar</button><button type="submit" class="btn btn-primary" id="vai">Continuar</button></div></form>`;
    campoFoto($("#foto"), (f) => { foto = f; pasta = null; $("#c-foto .err").textContent = f ? "Coloque uma foto do seu rosto para continuar." : "Não consegui abrir essa foto. Tente outra, em JPG ou PNG."; $("#c-foto").classList.toggle("invalid", !f); });
    $("#foto .txt p").textContent = "Só o rosto, de frente e sem óculos escuros. Só a coordenação vê a sua foto.";
    $("#whatsapp").oninput = $("#pastor_whatsapp").oninput = (e) => { e.target.value = tel(e.target.value); };
    $("#marido_numero").oninput = (e) => { e.target.value = dig(e.target.value).slice(0, 10); };
    $("#form").addEventListener("input", (e) => { const c = e.target.closest(".c"); if (c && e.target.type !== "file") c.classList.remove("invalid"); });
    $("#form").addEventListener("change", (e) => {
      const n = e.target.name; if (e.target.id === "ok") $("#g-ok").classList.remove("invalid");
      if (n === "serve") { $("#g-serve").classList.remove("invalid"); $("#a-serve").hidden = e.target.value !== "sim"; }
      if (n === "ja") { $("#g-ja").classList.remove("invalid"); $("#g-vezes").hidden = e.target.value !== "sim"; }
    });
    $("#form").onclick = (e) => {
      const a = e.target.closest("[data-area]"), v = e.target.closest("[data-d]");
      if (a) {
        const x = a.dataset.area; pick = pick.includes(x) ? pick.filter((y) => y !== x) : pick.length < 2 ? [...pick, x] : [pick[0], x]; $("#g-areas").classList.remove("invalid");
        $$(".area").forEach((b) => { const r = pick.indexOf(b.dataset.area) + 1; if (r) b.dataset.r = r; else delete b.dataset.r; $("i", b).textContent = r ? r + "ª" : ""; b.setAttribute("aria-pressed", !!r); });
      }
      if (v) {
        const l = v.closest(".vez"), k = l.dataset.vez, n = Math.max(0, Math.min(99, (vezes[k] || 0) + +v.dataset.d)); if (n) vezes[k] = n; else delete vezes[k];
        $("b", l).textContent = n; l.classList.toggle("on", !!n); $("#a-outra").hidden = !vezes.outra; $("#g-vezes").classList.remove("invalid");
        const t = soma(vezes); $("#total").textContent = t ? `Total: ${t} ${t === 1 ? "vez" : "vezes"} servindo.` : "";
      }
    };
    $("#volta").onclick = () => vaiPasso(passo - 1, true);
    $("#form").onsubmit = (e) => { e.preventDefault(); if (!confere()) return; if (passo < 2) vaiPasso(passo + 1, true); else envia(); };
    vaiPasso(0);
  }
  const soma = (h) => Object.keys(h).reduce((t, k) => t + h[k], 0), marcado = (n) => ($(`input[name=${n}]:checked`) || {}).value;
  function vaiPasso(n, rola) {
    passo = n; $$(".passo").forEach((p, i) => { p.hidden = i !== n; });
    $$(".prog li").forEach((l, i) => { l.className = i === n ? "on" : i < n ? "foi" : ""; if (i === n) l.setAttribute("aria-current", "step"); else l.removeAttribute("aria-current"); });
    $("#volta").style.visibility = n ? "visible" : "hidden"; $("#vai").textContent = n === 2 ? "Enviar" : "Continuar"; $("#erro").hidden = true;
    if (rola) $(".cartao").scrollIntoView({ block: "start" });
  }
  function confere() {
    const ruim = [], ve = (el, ok) => { el.classList.toggle("invalid", !ok); if (!ok) ruim.push(el); }, c = (k, f) => ve($("#" + k).closest(".c"), f(limpo($("#" + k).value)));
    const nome2 = (v) => v.length >= 5 && v.includes(" ");
    if (passo === 0) { c("nome", nome2); c("whatsapp", telOk); ve($("#c-foto"), !!foto); }
    if (passo === 1) { c("igreja", (v) => v.length > 1); c("pastor", (v) => v.length > 1); c("pastor_whatsapp", (v) => telOk(v) && dig(v) !== dig($("#whatsapp").value)); ve($("#g-serve"), !!marcado("serve")); if (marcado("serve") === "sim") c("serve_igreja", (v) => v.length > 1); c("marido_nome", nome2); c("marido_numero", (v) => dig(v).length > 0); }
    if (passo === 2) {
      ve($("#g-areas"), pick.length > 0); ve($("#g-ja"), !!marcado("ja"));
      if (marcado("ja") === "sim") { ve($("#g-vezes"), soma(vezes) > 0); if (vezes.outra) c("historico_outra", (v) => v.length > 1); }
      ve($("#g-ok"), $("#ok").checked);
    }
    if (ruim[0]) ruim[0].scrollIntoView({ behavior: "smooth", block: "center" });
    return !ruim.length;
  }
  async function envia() {
    const v = (k) => limpo($("#" + k).value), ja = marcado("ja") === "sim", bt = [$("#vai"), $("#volta")], erro = (t) => { $("#erro").innerHTML = t; $("#erro").hidden = false; $("#erro").scrollIntoView({ block: "center" }); };
    bt.forEach((b) => { b.disabled = true; }); $("#vai").textContent = "Enviando…"; $("#erro").hidden = true;
    try {
      if (!pasta || Date.now() - pasta.em > 5 * 36e5) { const nome = await D.sobeFoto(foto, dig(v("whatsapp"))); pasta = nome ? { em: Date.now(), nome } : null; }
      const r = !pasta ? { status: "ja_existe" } : await D.inscreve({ id, pasta: pasta.nome, nome: v("nome"), whatsapp: dig(v("whatsapp")), igreja: v("igreja"), pastor: v("pastor"), pastor_whatsapp: dig(v("pastor_whatsapp")), serve_igreja: marcado("serve") === "sim" ? v("serve_igreja") : null, marido_nome: v("marido_nome"), marido_numero: v("marido_numero"),
        area_1: pick[0], area_2: pick[1] || null, historico: ja ? vezes : {}, historico_outra: ja && vezes.outra ? v("historico_outra") : null });
      if (r.status === "ok") {
        const n = v("nome").split(" ")[0], u = URL.createObjectURL(foto.grande);
        $(".cartao").innerHTML = `<div class="feito"><div class="f" style="background-image:url('${u}')"></div><h2>${esc(n)}, recebemos a sua pré-inscrição!</h2><p>A coordenação das esposas vai falar com você pelo WhatsApp ${esc(v("whatsapp"))}. Aguarde o contato para saber em qual área vai servir.</p></div>`;
        $(".cartao").scrollIntoView({ block: "center" }); return;
      }
      if (r.status === "sem_foto") pasta = null;
      erro({ ja_existe: "Já existe uma pré-inscrição com este WhatsApp. Se quiser mudar alguma coisa, fale com a coordenação.", fechada: "As inscrições acabaram de ser fechadas. Fale com a coordenação.", bloqueado: "Muitos envios seguidos desta internet. Espere 15 minutos e tente de novo.",
        sem_foto: "A foto não chegou inteira. Toque em Enviar de novo.", area_mudou: "A coordenação mudou a lista de áreas agora há pouco. Recarregue a página e preencha de novo.", dados_invalidos: "Algum campo não foi aceito. Volte e confira os dados." }[r.status] || "Não deu certo. Tente de novo.");
    } catch (e) { console.error(e); erro("<b>A sua pré-inscrição ainda não foi enviada.</b> Os dados continuam aqui: confira a internet e toque em Enviar de novo."); }
    bt.forEach((b) => { b.disabled = false; }); $("#vai").textContent = "Enviar";
  }

  /* ---------- Painel da coordenação ---------- */
  /* Mesmo modelo do painel de seleção dos legendários: resumo, quadro por área e lista com 1ª e 2ª opção. */
  let P = null, fotos = {}, F = { v: "todas", q: "", area: "", x: "" }, relogio = null, apagar = null;
  const FX = { "": ["Todas as situações", () => true], n: ["Nunca serviu", (e) => !soma(e.historico)], s: ["Já serviu", (e) => soma(e.historico) > 0], f: ["Falta no grupo", (e) => !e.no_grupo], g: ["Já no grupo", (e) => e.no_grupo], m: ["Conferir o marido", (e) => e.marido !== "confere"] };
  const areaDe = (i) => (P.areas.find((a) => a.id === i) || {}).nome || (i === "outra" ? "Outra" : "Área antiga");
  const MARIDO = { confere: ["Marido confere", "ok"], diferente: ["Conferir número do marido", "warn"], sem_ficha: ["Marido fora do banco", "warn"] };
  const serviu = (e) => { const n = soma(e.historico); return n ? `Já serviu ${n} ${n === 1 ? "vez" : "vezes"}` : "Nunca serviu"; };
  const historico = (e) => Object.keys(e.historico).map((k) => `${k === "outra" ? e.historico_outra || "Outra" : areaDe(k)} ${e.historico[k]}x`).join(", ");
  const fotoDe = (e, g) => { const f = fotos[e.foto]; return f ? `<span class="ft" role="img" aria-label="Foto de ${esc(e.nome)}" style="background-image:url('${esc(g ? f.grande : f.mini)}')"></span>` : `<span class="ft">${esc(e.nome[0])}</span>`; };

  function telaEntrar(msg) {
    P = null; clearInterval(relogio); $("#canto").innerHTML = '<a class="b" href="#">Inscrição</a>';
    app.innerHTML = `<form class="entra" id="f-entra" novalidate><h1>Coordenação das esposas</h1><p class="dica">Só entra quem foi autorizada.</p>${campo("e-tel", "Seu WhatsApp", 'type="tel" inputmode="tel" autocomplete="tel" placeholder="(95) 99999-9999"', "Escreva o WhatsApp com DDD.")}${campo("e-nasc", "Sua data de nascimento", 'inputmode="numeric" autocomplete="off" placeholder="dia/mês/ano"', "Escreva dia, mês e ano.")}
      <div class="av" id="e-erro" role="alert" style="margin:0" ${msg ? "" : "hidden"}>${esc(msg || "")}</div><button class="btn btn-primary">Entrar</button><p class="dica">Coordenação dos legendários: entre primeiro pela <a href="./#equipe">entrada da equipe</a> e volte aqui.</p></form>`;
    $("#e-tel").oninput = (e) => { e.target.value = tel(e.target.value); }; $("#e-nasc").oninput = (e) => { e.target.value = data(e.target.value); };
    $("#f-entra").onsubmit = async (e) => {
      e.preventDefault(); const t = $("#e-tel"), n = $("#e-nasc"), er = $("#e-erro"), b = $("#f-entra .btn"); const a = telOk(t.value), c = dig(n.value).length === 8;
      t.closest(".c").classList.toggle("invalid", !a); n.closest(".c").classList.toggle("invalid", !c); if (!a || !c) return; b.disabled = true; er.hidden = true;
      try { const r = await D.entra(dig(t.value), dig(n.value)); if (r.status === "ok") return telaPainel(); er.textContent = r.status === "bloqueado" ? "Muitas tentativas. Espere 15 minutos e tente de novo." : "Esse WhatsApp e essa data não estão autorizados. Confira ou fale com a coordenação."; }
      catch (x) { er.textContent = erroTxt(x); }
      er.hidden = false; b.disabled = false;
    };
  }
  async function busca() {
    const p = await D.lista(); P = p; const falta = p.lista.map((e) => e.foto).filter((c) => c && !fotos[c]);
    if (falta.length) try { Object.assign(fotos, await D.fotos(falta)); } catch (e) { console.warn(e); }
  }
  async function telaPainel() {
    clearInterval(relogio); $("#canto").innerHTML = ""; app.innerHTML = '<div class="wrap"><p class="dica">Carregando…</p></div>';
    try { if (!(await D.dentro())) return telaEntrar(); fotos = {}; await busca(); }
    catch (e) { if (location.hash !== "#painel") return; if (e.code === "42501") return telaEntrar(); app.innerHTML = `<div class="wrap"><p>${esc(erroTxt(e))}</p><p style="margin-top:16px"><button class="b pri" id="denovo">Tentar de novo</button></p></div>`; $("#denovo").onclick = telaPainel; return; }
    if (location.hash !== "#painel") return;
    $("#canto").innerHTML = '<button class="b" data-a="sair">Sair</button>';
    app.innerHTML = `<div class="wrap"><div class="topo"><div><h1>Painel de seleção</h1><p class="dica" id="oi" style="margin-top:8px"></p></div><div class="acoes" id="acoes"></div></div><p class="av" id="fechadas" hidden>As inscrições estão <b>fechadas</b>: quem abre o link não consegue se inscrever.</p><div class="kpis" id="kpis"></div>
      <div class="sec"><h2>Equipes por área</h2><small>Número grande = selecionadas. Toque na área para ver quem se inscreveu nela.</small></div><div class="quadro-areas" id="quadro"></div>
      ${P.minha_area ? "" : '<div class="antigo"><p><b>Pré-cadastro das planilhas antigas.</b> São esposas que ainda não fizeram a pré-inscrição e não entram nos números acima.</p><button class="b" data-a="previa">Abrir pré-cadastro</button></div>'}
      <div class="barraf" id="barraf"><input class="input" id="q" type="search" placeholder="Buscar por nome, marido, número, igreja ou WhatsApp" aria-label="Buscar"><div class="seg" id="seg"></div><button class="chip" id="chip" data-area="" hidden></button><select class="input" id="f-x" aria-label="Situação">${Object.keys(FX).map((k) => `<option value="${k}">${FX[k][0]}</option>`).join("")}</select>
        <div class="baixa"><button class="b" id="bt-baixa" data-a="menu" aria-expanded="false" aria-controls="menu"></button><div class="menu" id="menu" hidden></div></div></div>
      <div class="equipe-topo" id="eq-topo" hidden></div><div class="tabela"><table><thead id="cab"></thead><tbody id="lista"></tbody></table></div></div>`;
    F = { v: "todas", q: "", area: P.minha_area || "", x: "" }; // quem coordena uma área já começa nela
    $("#q").oninput = (e) => { F.q = e.target.value; desenha(); }; $("#f-x").onchange = (e) => { F.x = e.target.value; desenha(); };
    desenha(); relogio = setInterval(() => { if (!document.hidden && !dg.open) atualiza(true); }, 20000);
  }
  async function atualiza(sozinha) {
    const antes = P.lista.map((e) => e.id);
    try {
      await busca(); if (!$("#lista")) return; desenha();
      const n = P.lista.filter((e) => !antes.includes(e.id)); if (sozinha && n.length) avisa(n.length === 1 ? `Nova pré-inscrição: ${n[0].nome}` : `${n.length} novas pré-inscrições`);
    } catch (e) { if (e.code === "42501") { if (dg.open) dg.close(); telaEntrar(erroTxt(e)); } }
  }
  const DES = { loja: '<path d="M4 9.5 5.5 4h13L20 9.5M5 12v8h14v-8M9.5 20v-5h5v5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/>', recepcao: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>', intercessao: '<path d="M12 4v16M7 9h10"/>', midia: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.6"/><path d="m8 7 1.5-3h5L16 7"/>', logistica: '<path d="M3 6h11v11H3zM14 10h4l3 3.5V17h-7"/><circle cx="7.5" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>', "relacoes publicas": '<path d="M4 5h16v11H11l-4.5 4v-4H4z"/><path d="M8 9h8M8 12.3h5"/>', cantina: '<path d="M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M9 3v3M13 3v3"/>', ornamentacao: '<circle cx="12" cy="9" r="2.3"/><path d="M12 6.7c-3-5 3-5 0 0Zm2.3 2.3c5-3 5 3 0 0Zm-4.6 0c-5-3-5 3 0 0ZM12 11.3c3 5-3 5 0 0ZM12 14v7"/>' };
  const desenhoArea = (n) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DES[norm(n)] || '<circle cx="12" cy="12" r="7"/>'}</svg>`;
  const areasVivas = () => P.areas.filter((a) => a.ativa || P.lista.some((e) => [e.area_1, e.area_2, e.area_selecionada].includes(a.id)));
  /* Lugar na lista de uma área: já na equipe, 1ª opção, 2ª opção ou ninguém ainda chamou. */
  const lugar = (e, a) => (e.area_selecionada === a ? 0 : e.area_1 === a ? 1 : e.area_2 === a ? 2 : e.area_selecionada ? 4 : 3);
  const na = (e) => !F.area || lugar(e, F.area) < 3;
  const naAba = { todas: () => true, aguarda: (e) => !e.area_selecionada, sel: (e) => (F.area ? e.area_selecionada === F.area : !!e.area_selecionada) };
  /* Área do botão Selecionar: a que está aberta. Quem coordena uma área só mexe na própria. */
  const alvo = () => (P.minha_area ? (!F.area || F.area === P.minha_area ? P.minha_area : "") : F.area);
  const botaoSel = (e, t) => (e.area_selecionada === t ? `<button class="qb feito-q" data-a="solta" data-id="${e.id}" title="Toque para tirar da equipe">✓ Selecionada</button>`
    : e.area_selecionada ? (P.minha_area ? "" : `<button class="qb outra-q" data-a="escolhe" data-id="${e.id}" title="Toque para trazer para ${esc(areaDe(t))}">Trazer para cá</button>`) : `<button class="qb" data-a="escolhe" data-id="${e.id}">Selecionar</button>`);
  const botaoGrupo = (e) => `<button class="qb grupo-q ${e.no_grupo ? "sim" : ""}" data-grupo="${e.id}" aria-pressed="${e.no_grupo}">${e.no_grupo ? "✓ No grupo" : "Marcar no grupo"}</button>`;
  const opcao = (a, n) => (a ? `<span class="tag ${F.area === a ? "hl" : ""}"><i class="r${n}">${n}ª</i>${esc(areaDe(a))}</span>` : "");
  function desenha() {
    const todas = P.lista, sel = todas.filter((e) => e.area_selecionada).length, gr = todas.filter((e) => e.no_grupo).length, conta = (f) => todas.filter(f).length;
    if (F.area && !areasVivas().some((a) => a.id === F.area)) F.area = "";
    $("#oi").textContent = `${P.quem.split(" ")[0]}, ${P.minha_area ? `você coordena ${areaDe(P.minha_area)}. Toque em outra área para ver quem se inscreveu nela.` : "aqui está quem quer servir. A lista se atualiza sozinha."}`;
    $("#acoes").innerHTML = `<button class="b pri" data-a="link">Copiar link de inscrição</button>${P.minha_area ? "" : '<button class="b" data-a="areas">Áreas</button>'}${P.geral ? '<button class="b" data-a="equipe">Quem coordena</button>' : ""}${P.minha_area ? "" : `<button class="b ${P.abertas ? "" : "mau"}" data-a="abertas">${P.abertas ? "Fechar inscrições" : "Reabrir inscrições"}</button>`}`;
    $("#fechadas").hidden = P.abertas;
    $("#kpis").innerHTML = [["Pré-inscritas", todas.length, todas.length ? `${conta((e) => !soma(e.historico))} servindo pela 1ª vez` : "nenhuma ainda"], ["Selecionadas", sel, todas.length ? `${Math.round((sel / todas.length) * 100)}% da lista` : "nenhuma ainda", "forte"], ["Aguardando seleção", todas.length - sel, "ainda sem área definida"], ["No grupo das esposas", gr, `faltam ${todas.length - gr}`]].map((k) => `<div class="kpi ${k[3] || ""}"><span>${k[0]}</span><b>${k[1]}</b><small>${k[2]}</small></div>`).join("");
    const vivas = areasVivas(), nSel = (a) => conta((e) => e.area_selecionada === a), maior = Math.max(1, ...vivas.map((a) => nSel(a.id)));
    $("#quadro").innerHTML = vivas.map((a) => `<button class="abox ${F.area === a.id ? "on" : ""}" data-area="${a.id}" aria-pressed="${F.area === a.id}">${desenhoArea(a.nome)}<span class="nm">${esc(a.nome)}</span><span class="n">${nSel(a.id)}</span><span class="sub"><span>1ª opção <b>${conta((e) => e.area_1 === a.id)}</b></span><span>2ª opção <b>${conta((e) => e.area_2 === a.id)}</b></span></span><span class="bar"><i style="width:${(nSel(a.id) / maior) * 100}%"></i></span></button>`).join("");
    const nome = F.area ? areaDe(F.area) : "", t = alvo(), time = !!F.area && F.v === "sel";
    $("#seg").innerHTML = [["todas", F.area ? "Inscritas" : "Todas"], ["aguarda", "Aguardando"], ["sel", F.area ? "Equipe" : "Selecionadas"]].map(([k, n]) => `<button data-v="${k}" class="${F.v === k ? "on" : ""}" aria-pressed="${F.v === k}">${n}<span class="n">${conta((e) => na(e) && naAba[k](e))}</span></button>`).join("");
    $("#chip").hidden = !F.area; $("#chip").innerHTML = `Área: ${esc(nome)} <span aria-hidden="true">✕</span>`; $("#chip").setAttribute("aria-label", `Área: ${nome}. Tocar para ver todas`);
    $("#bt-baixa").textContent = F.area ? `Baixar equipe de ${nome} ▾` : "Baixar planilha ▾";
    $("#menu").innerHTML = `<div class="mh">Equipe selecionada de uma área</div>${vivas.map((a) => `<button data-a="planilha" data-id="${a.id}" class="ea" ${nSel(a.id) ? "" : "disabled"}>${esc(a.nome)}<b>${nSel(a.id)}</b></button>`).join("")}<div class="mh">Outras planilhas</div><button data-a="planilha" data-id="aguarda">Aguardando seleção<small>Quem ainda não está em nenhuma equipe</small></button><button data-a="planilha" data-id="completa">Planilha completa<small>Todas, aguardando e uma aba por área</small></button>${P.minha_area ? "" : '<button data-a="planilha" data-id="previa">Pré-cadastro<small>Planilhas antigas, separado das pré-inscrições</small></button>'}`;
    $("#eq-topo").hidden = !time;
    if (time) { const eq = todas.filter((e) => e.area_selecionada === F.area), g = eq.filter((e) => e.no_grupo).length; $("#eq-topo").innerHTML = `<div><small>Equipe selecionada</small><strong>${esc(nome)}</strong></div><p><span><b>${eq.length}</b> ${eq.length === 1 ? "selecionada" : "selecionadas"}</span><span><b>${g}</b> no grupo</span><span><b>${eq.length - g}</b> fora do grupo</span></p>`; }
    $("#cab").innerHTML = `<tr><th>Esposa</th><th class="some-p">WhatsApp</th>${time ? '<th class="some-m">Igreja e pastor</th>' : '<th class="some-m">1ª opção</th><th class="some-m">2ª opção</th>'}<th class="some-m">Já serviu</th><th class="some-p">No grupo</th>${time ? "" : "<th>Situação</th>"}${t ? `<th>${F.area ? "Seleção" : `Para ${esc(areaDe(t))}`}</th>` : ""}</tr>`;
    const q = norm(F.q).trim(), qn = dig(F.q), col = 6 + (t ? 1 : 0) + (time ? 0 : 1);
    const l = todas.filter((e) => (na(e) || (F.v !== "sel" && lugar(e, F.area) === 3)) && naAba[F.v](e) && FX[F.x][1](e) && (!q || norm([e.nome, e.marido_nome, e.marido_numero, e.igreja, e.pastor].join(" ")).includes(q) || (qn.length > 3 && e.whatsapp.includes(qn))));
    if (F.area) l.sort((a, b) => lugar(a, F.area) - lugar(b, F.area)); if (time) l.sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
    const SEP = [`Já na equipe de ${nome}`, `${nome} como 1ª opção`, `${nome} como 2ª opção`, `Disponíveis de outras áreas: não escolheram ${nome}, mas ninguém selecionou ainda`]; let antes = -1;
    const nenhuma = F.area && F.v !== "sel" && !F.q && !F.x && l.length && lugar(l[0], F.area) === 3 ? `<tr class="nada"><td colspan="${col}">Ninguém escolheu ${esc(nome)} ainda.</td></tr>` : "";
    $("#lista").innerHTML = nenhuma + l.map((e) => {
      const g = F.area && !time ? lugar(e, F.area) : -1, sep = g !== antes ? `<tr class="sep"><td colspan="${col}">${esc(SEP[g])}</td></tr>` : ""; antes = g;
      return `${sep}<tr data-ficha="${e.id}"><td><div class="p-id">${fotoDe(e)}<div><button class="p-nome" data-ver="${e.id}">${esc(e.nome)}</button><small>Esposa de ${esc(e.marido_nome)}, nº ${esc(e.marido_numero)}</small>${e.marido !== "confere" ? `<span class="et warn">${MARIDO[e.marido][0]}</span>` : ""}${time ? "" : `<span class="so-m">${opcao(e.area_1, 1)}${opcao(e.area_2, 2)}</span>`}<span class="so-p">${botaoGrupo(e)}</span></div></div></td>
        <td class="some-p"><a class="wa" href="https://wa.me/55${esc(e.whatsapp)}" target="_blank" rel="noopener">${esc(tel(e.whatsapp))}</a></td>${time ? `<td class="some-m">${esc(e.igreja)}<small>${esc(e.pastor)}</small></td>` : `<td class="some-m">${opcao(e.area_1, 1)}</td><td class="some-m">${opcao(e.area_2, 2)}</td>`}
        <td class="some-m">${soma(e.historico) ? `${soma(e.historico)}x<small>${esc(historico(e))}</small>` : "1ª vez"}</td><td class="some-p">${botaoGrupo(e)}</td>${time ? "" : `<td><span class="sit ${e.area_selecionada ? "sel" : ""}">${e.area_selecionada ? esc(areaDe(e.area_selecionada)) : "Aguardando"}</span></td>`}${t ? `<td>${botaoSel(e, t)}</td>` : ""}</tr>`;
    }).join("") || `<tr class="nada"><td colspan="${col}">${!todas.length ? "<b>Nenhuma pré-inscrição ainda</b>Assim que uma esposa enviar o formulário, ela aparece aqui. Copie o link e mande no grupo das esposas." : F.q || F.x ? "<b>Ninguém neste filtro</b>Ajuste a busca ou a situação." : time ? `<b>Ninguém na equipe de ${esc(nome)} ainda</b>Abra Inscritas e toque em Selecionar.` : "<b>Ninguém aqui</b>"}</td></tr>`;
  }
  const janela = (t, h) => { document.body.append(recado); dg.innerHTML = `<div class="dt"><h2>${esc(t)}</h2><button class="x" data-a="fecha" aria-label="Fechar">✕</button></div>${h}`; if (!dg.open) dg.showModal(); dg.scrollTop = 0; };
  function ficha(i) {
    const e = P.lista.find((x) => x.id === i); if (!e) return; apagar = null; const li = (a, b) => (b ? `<div><dt>${a}</dt><dd>${b}</dd></div>` : "");
    janela(e.nome, `<div class="fic"><div>${fotoDe(e, true)}</div><dl>${li("WhatsApp", esc(tel(e.whatsapp)))}${li("Marido legendário", `${esc(e.marido_nome)}, nº ${esc(e.marido_numero)} <span class="et ${MARIDO[e.marido][1]}">${MARIDO[e.marido][0]}</span>`)}${li("Igreja", esc(e.igreja))}${li("Pastor ou pastora", `${esc(e.pastor)}, <a href="https://wa.me/55${esc(e.pastor_whatsapp)}" target="_blank" rel="noopener">${esc(tel(e.pastor_whatsapp))}</a>`)}${li("Serve na igreja", e.serve_igreja ? `Sim: ${esc(e.serve_igreja)}` : "Não")}${li("Deseja servir em", esc([e.area_1, e.area_2].filter(Boolean).map((a, n) => `${n + 1}ª ${areaDe(a)}`).join(", ")))}${li("Experiência", esc(serviu(e) + (soma(e.historico) ? `: ${historico(e)}` : "")))}${li("Inscrita em", new Date(e.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Boa_Vista" }))}</dl></div>
      ${e.marido === "diferente" ? '<p class="av">O número de legendário informado está com outro nome no nosso cadastro. Confirme com ela.</p>' : e.marido === "sem_ficha" ? '<p class="dica" style="margin-top:16px">Não achamos esse número no nosso cadastro. O marido pode ter se formado em outra pista, ou o número pode estar errado.</p>' : ""}
      <label class="blc"><b>Vai servir em</b><select class="input" id="d-area" ${P.minha_area && e.area_selecionada && e.area_selecionada !== P.minha_area ? "disabled" : ""}><option value="">Ainda não selecionada</option>${P.areas.filter((a) => (a.ativa && (!P.minha_area || a.id === P.minha_area)) || a.id === e.area_selecionada).map((a) => `<option value="${a.id}" ${a.id === e.area_selecionada ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}</select></label>
      ${e.selecionada_por ? `<p class="dica" style="margin-top:6px">Selecionada por ${esc(e.selecionada_por)}.</p>` : ""}
      <label class="blc"><b>Observações</b><textarea class="input" id="d-obs" maxlength="1000" placeholder="Só a coordenação vê">${esc(e.observacoes)}</textarea></label>
      <label class="ck" style="margin-top:18px"><input type="checkbox" id="d-grupo" ${e.no_grupo ? "checked" : ""}><span>Já está no grupo das esposas</span></label>
      <div class="acoes" style="margin-top:22px"><button class="b pri" style="flex:1" data-a="salva" data-id="${e.id}">Salvar</button><a class="b" href="https://wa.me/55${esc(e.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>${P.minha_area ? "" : `<button class="b mau" data-a="apaga" data-id="${e.id}">Excluir</button>`}</div>`);
  }
  const telaAreas = () => janela("Áreas para servir", `<p class="dica">Elas aparecem na inscrição, nesta ordem. Tirar uma área não muda quem já escolheu.</p>${P.areas.filter((a) => a.ativa).map((a) => `<div class="lin"><span><b>${esc(a.nome)}</b>${a.descr ? `<br><small class="dica">${esc(a.descr)}</small>` : ""}</span><button class="b" data-a="mudaarea" data-id="${a.id}">Mudar</button><button class="b mau" data-a="tiraarea" data-id="${a.id}">Tirar</button></div>`).join("")}
    <form id="f-area2" class="blc" novalidate><b id="t-area">Nova área</b><input class="input" id="a-nome" maxlength="40" placeholder="Nome" aria-label="Nome da área"><input class="input" id="a-descr" maxlength="80" placeholder="O que faz (opcional)" aria-label="O que a área faz"><button class="b pri">Salvar área</button></form>`);
  async function telaEquipe() {
    const l = await D.equipe();
    janela("Quem coordena as esposas", `<p class="dica">Quem estiver aqui entra neste painel com o próprio WhatsApp e a data de nascimento. Quem coordena uma área monta só a própria equipe. Nenhuma vê nada dos legendários nem da triagem.</p>${l.map((x) => `<div class="lin"><span><b>${esc(x.nome)}</b><br><small class="dica">${x.area ? esc(areaDe(x.area)) : "Todas as áreas"}, ${esc(tel(x.whatsapp))}</small></span><button class="b mau" data-a="tiraequipe" data-id="${x.id}">Tirar</button></div>`).join("") || '<p style="margin-top:16px">Ninguém autorizada ainda.</p>'}
      <form id="f-equipe" class="blc" novalidate><b>Autorizar uma coordenadora</b><input class="input" id="q-nome" maxlength="120" placeholder="Nome completo" aria-label="Nome completo"><input class="input" id="q-tel" type="tel" inputmode="tel" placeholder="WhatsApp com DDD" aria-label="WhatsApp"><input class="input" id="q-nasc" inputmode="numeric" placeholder="Data de nascimento (dia/mês/ano)" aria-label="Data de nascimento"><select class="input" id="q-area" aria-label="Área que coordena"><option value="">Coordena todas as áreas</option>${P.areas.filter((a) => a.ativa).map((a) => `<option value="${a.id}">Coordena ${esc(a.nome)}</option>`).join("")}</select><button class="b pri">Autorizar</button></form>`);
    $("#q-tel").oninput = (e) => { e.target.value = tel(e.target.value); }; $("#q-nasc").oninput = (e) => { e.target.value = data(e.target.value); };
  }
  /* Pré-cadastro: quem veio das planilhas e ainda não fez a pré-inscrição. */
  let V = [], fv = "", qv = "", av = "";
  /* Nas planilhas do TOP 1908 a Loja se chamava Vendas. */
  const loja = (n) => (n === "Vendas" ? "Loja" : n), previas = async () => (await D.previa()).map((v) => ({ ...v, voluntaria: (v.voluntaria || []).map((t) => ({ ...t, area_1: loja(t.area_1), area_2: loja(t.area_2) })) }));
  const pediu = (v) => (v.voluntaria || []).map((t) => `TOP ${t.top}: queria ${[t.area_1, t.area_2 || t.segunda_texto].filter(Boolean).join(", depois ")}`).join("; ");
  const FV = { "": ["faltam se inscrever", (v) => !v.inscrita], conferir: ["para conferir", (v) => !v.inscrita && !!v.conferir], inscrita: ["já se inscreveram", (v) => v.inscrita] };
  const convite = (v) => `https://wa.me/55${v.whatsapp}?text=${encodeURIComponent(`Olá${v.nome && !v.conferir ? ", " + v.nome.split(" ")[0] : ""}! Aqui é da coordenação das Esposas de Legendário, do Vale da Cura. Faça a sua pré-inscrição para servir: ${location.href.split("#")[0]}`)}`;
  async function telaPrevia() {
    V = await previas(); qv = ""; const nomes = V.reduce((l, v) => l.concat(...(v.voluntaria || []).map((t) => [t.area_1, t.area_2])), []).filter((a, i, l) => a && l.indexOf(a) === i).sort((a, b) => a.localeCompare(b, "pt")); if (!nomes.includes(av)) av = "";
    janela("Pré-cadastro", `<p class="dica">Quem veio das planilhas antigas. A área que aparece aqui é a que ela pediu naquele TOP, não é a pré-inscrição de agora. Quando ela faz a pré-inscrição, sai desta lista sozinha.</p><div class="acoes" id="v-nums" style="margin-top:16px"></div><input class="input" id="v-q" type="search" style="margin-top:12px" placeholder="Buscar por nome, marido ou número" aria-label="Buscar no pré-cadastro">${nomes.length ? `<select class="input" id="v-area" style="margin-top:8px" aria-label="Área que pediu"><option value="">Todas, com ou sem área pedida</option>${nomes.map((a) => `<option ${a === av ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>` : ""}<div id="v-lista" style="margin-top:8px"></div>`);
    if ($("#v-area")) $("#v-area").onchange = (e) => { av = e.target.value; desenhaPrevia(); };
    $("#v-q").oninput = (e) => { qv = e.target.value; desenhaPrevia(); }; desenhaPrevia();
  }
  function desenhaPrevia() {
    const q = norm(qv).trim(), naArea = (v) => !av || (v.voluntaria || []).some((t) => t.area_1 === av || t.area_2 === av), l = V.filter((v) => FV[fv][1](v) && naArea(v) && (!q || norm([v.nome, v.marido_nome, v.marido_numero, v.whatsapp].join(" ")).includes(q)));
    $("#v-nums").innerHTML = Object.keys(FV).map((k) => `<button class="b ${fv === k ? "pri" : ""}" data-fv="${k}" aria-pressed="${fv === k}">${V.filter((v) => naArea(v) && FV[k][1](v)).length} ${FV[k][0]}</button>`).join("");
    $("#v-lista").innerHTML = l.map((v) => `<div class="lin" style="flex-wrap:wrap"><span style="flex-basis:220px"><b>${esc(v.nome || "Sem nome")}</b><br><small class="dica">Marido: ${esc(v.marido_nome || "não informado")}${v.marido_numero ? `, nº ${esc(v.marido_numero)}` : ""}</small>${v.servicos.length ? `<br><small class="dica">Já serviu: ${esc(v.servicos.map((s) => `${s.area}, TOP ${s.top}`).join("; "))}</small>` : ""}${pediu(v) ? `<br><small class="dica">${esc(pediu(v))}</small>` : ""}${v.conferir && !v.inscrita ? `<br><span class="et warn" style="display:inline-block;margin-top:6px">Conferir: ${esc(v.conferir)}</span>` : ""}</span>
      ${v.inscrita ? '<span class="et ok" style="flex:none">Inscrita</span>' : `<span class="acoes" style="flex:none"><button class="b" data-a="previacorrige" data-id="${v.id}">Ver ficha</button>${v.whatsapp ? `<a class="b" href="${esc(convite(v))}" target="_blank" rel="noopener">Convidar</a>` : ""}</span>`}</div>`).join("") || `<p class="vazio">${V.length ? "Ninguém aqui." : "O pré-cadastro está vazio."}</p>`;
  }
  function telaCorrige(i) {
    const v = V.find((x) => x.id === i); if (!v) return; apagar = null;
    janela(v.nome || "Sem nome", `<p class="dica">Marido: ${esc(v.marido_nome || "não informado")}${v.marido_numero ? `, nº ${esc(v.marido_numero)}` : ""}</p>${v.conferir ? `<p class="av">Conferir: ${esc(v.conferir)}.${v.original ? `<br>Na planilha estava: ${esc(v.original)}` : ""}</p>` : ""}
      ${(v.voluntaria || []).map((t) => `<div class="blc"><b>Inscrição no TOP ${esc(t.top)}</b><p class="dica">${[["Queria servir em", [t.area_1, t.area_2 || t.segunda_texto].filter(Boolean).join(", depois ")], ["Já serviu antes", t.ja_serviu ? "Sim" + (t.tops ? `, respondeu: ${t.tops}` : "") : "Não"], ["Igreja", t.igreja], ["Na igreja", t.serve_igreja], ["Dias", t.dias], ["Horários", t.turnos], ["Observação", t.obs]].filter((x) => x[1]).map((x) => `${x[0]}: ${esc(x[1])}`).join("<br>")}</p></div>`).join("")}
      <form id="f-previa" class="blc" data-id="${v.id}" novalidate><b>Nome dela</b><input class="input" id="v-nome" maxlength="120" value="${esc(v.nome || "")}" aria-label="Nome dela"><b>WhatsApp dela</b><input class="input" id="v-tel" type="tel" inputmode="tel" value="${esc(tel(v.whatsapp))}" placeholder="(95) 99999-9999" aria-label="WhatsApp dela"><button class="b pri">Está certo, salvar</button></form>
      <div class="acoes" style="margin-top:14px"><button class="b" data-a="previa">Voltar</button><button class="b mau" data-a="previaapaga" data-id="${v.id}">Tirar da lista</button></div>`);
    $("#v-tel").oninput = (e) => { e.target.value = tel(e.target.value); };
  }
  async function planilha(qual) {
    if (window.ESPOSAS_TESTE) return avisa("No teste a planilha não baixa. No site de verdade, sai em Excel.");
    if (!window.XLSX) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "assets/vendor/xlsx-js-style-1.2.0.js"; s.onload = ok; s.onerror = () => no(semRede()); document.head.append(s); });
    const X = window.XLSX, wb = X.utils.book_new(), usados = [], porNome = (a, b) => a.nome.localeCompare(b.nome, "pt");
    const aba = (nome, cab, linhas, larg) => {
      const ws = X.utils.aoa_to_sheet([cab, ...linhas]); ws["!cols"] = larg.map((w) => ({ wch: w })); ws["!autofilter"] = { ref: ws["!ref"] };
      cab.forEach((_, i) => { ws[X.utils.encode_cell({ r: 0, c: i })].s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "D63384" } } }; });
      const base = nome.replace(/[\[\]:*?\/\\']/g, " ").slice(0, 27); let n = base, k = 2; while (usados.includes(n.toLowerCase())) n = `${base} ${k++}`; usados.push(n.toLowerCase()); X.utils.book_append_sheet(wb, ws, n);
    };
    const inscritas = (nome, l) => aba(nome, ["Nome", "WhatsApp", "Marido", "Nº do marido", "Conferência do marido", "Igreja", "Pastor", "WhatsApp do pastor", "Serve na igreja", "1ª opção", "2ª opção", "Vezes que serviu", "Onde já serviu", "Selecionada para", "No grupo", "Observações"],
      l.slice().sort(porNome).map((e) => [e.nome, tel(e.whatsapp), e.marido_nome, e.marido_numero, MARIDO[e.marido][0], e.igreja, e.pastor, tel(e.pastor_whatsapp), e.serve_igreja || "Não", areaDe(e.area_1), e.area_2 ? areaDe(e.area_2) : "", soma(e.historico), historico(e), e.area_selecionada ? areaDe(e.area_selecionada) : "", e.no_grupo ? "Sim" : "Não", e.observacoes || ""]), [30, 17, 30, 13, 26, 28, 26, 17, 22, 18, 18, 10, 34, 18, 10, 40]);
    const espera = P.lista.filter((e) => !e.area_selecionada), da = (a) => P.lista.filter((e) => e.area_selecionada === a); let nome = "esposas-completa";
    if (qual === "previa") {
      nome = "esposas-pre-cadastro";
      aba("Pré-cadastro", ["Nome", "WhatsApp", "Marido", "Nº do marido", "Situação", "Conferir", "1ª opção pedida", "2ª opção pedida", "Já serviu antes", "TOPs (resposta dela)", "Igreja", "Área na igreja", "Dias", "Horários", "Observação"],
        (await previas()).map((v) => { const t = v.voluntaria[0] || {}; return [v.nome || "", tel(v.whatsapp), v.marido_nome || "", v.marido_numero || "", v.inscrita ? "Já se inscreveu" : "Falta se inscrever", v.conferir || "", t.area_1 || "", t.area_2 || t.segunda_texto || "", t.top ? (t.ja_serviu ? "Sim" : "Não") : "", t.tops || "", t.igreja || "", t.serve_igreja || "", t.dias || "", t.turnos || "", t.obs || ""]; }), [30, 17, 30, 13, 20, 36, 18, 18, 14, 22, 26, 26, 30, 18, 40]);
    } else if (qual === "aguarda") { nome = "esposas-aguardando"; inscritas("Aguardando", espera); }
    else if (qual === "completa") { inscritas("Todas", P.lista); inscritas("Aguardando", espera); areasVivas().forEach((a) => { if (da(a.id).length) inscritas(a.nome, da(a.id)); }); }
    else { nome = "esposas-equipe-" + norm(areaDe(qual)).replace(/[^a-z0-9]+/g, "-"); inscritas(areaDe(qual), da(qual)); }
    X.writeFile(wb, nome + ".xlsx");
  }
  const ST = { ja_existe: "Já existe.", outra_area: "Ela já está na equipe de outra área.", dados_invalidos: "Confira os dados.", nao_encontrada: "Essa ficha não existe mais." };
  const certo = (r) => { if (r && r.status && r.status !== "ok") { avisa(ST[r.status] || "Não deu certo."); return false; } return true; };
  async function acao(b) {
    const a = b.dataset.a, i = b.dataset.id;
    if (a === "fecha") return dg.close();
    if (a === "sair") { await D.sai(); return telaEntrar(); }
    if (a === "link") { const u = location.href.split("#")[0]; try { await navigator.clipboard.writeText(u); avisa("Link copiado. Cole no grupo das esposas."); } catch (e) { janela("Link de inscrição", `<p style="overflow-wrap:anywhere">${esc(u)}</p>`); } return; }
    if (a === "escolhe") { const t = alvo(); if (certo(await D.marca(i, { area_selecionada: t }))) avisa(`${P.lista.find((x) => x.id === i).nome.split(" ")[0]} está na equipe de ${areaDe(t)}.`); return atualiza(); }
    if (a === "solta") { if (certo(await D.marca(i, { area_selecionada: null }))) avisa(`${P.lista.find((x) => x.id === i).nome.split(" ")[0]} voltou para aguardando.`); return atualiza(); }
    if (a === "menu") return menu($("#menu").hidden);
    if (a === "planilha") { menu(false); return planilha(i); }
    if (a === "areas") return telaAreas();
    if (a === "previa") return telaPrevia();
    if (a === "previacorrige") return telaCorrige(i);
    if (a === "previaapaga") { if (apagar !== i) { apagar = i; b.textContent = "Toque de novo para tirar"; return; } await D.previaApaga(i); await telaPrevia(); return avisa("Tirada do pré-cadastro."); }
    if (a === "equipe") return telaEquipe();
    if (a === "abertas" && P.abertas && !b.dataset.certeza) return janela("Fechar as inscrições?", '<p>O formulário para de funcionar para todas as esposas, até alguém reabrir aqui no painel.</p><div class="acoes" style="margin-top:20px"><button class="b" data-a="fecha">Deixar abertas</button><button class="b mau" data-a="abertas" data-certeza="1">Sim, fechar</button></div>');
    if (a === "abertas") { if (dg.open) dg.close(); await D.abertas(!P.abertas); await atualiza(); return avisa(P.abertas ? "Inscrições abertas." : "Inscrições fechadas. O link avisa quem abrir."); }
    if (a === "salva") { const s = $("#d-area").value || null, e = P.lista.find((x) => x.id === i), p = { observacoes: $("#d-obs").value, no_grupo: $("#d-grupo").checked }; if (s !== (e.area_selecionada || null)) p.area_selecionada = s; if (!certo(await D.marca(i, p))) return; dg.close(); await atualiza(); return avisa("Ficha salva."); }
    if (a === "apaga") { if (apagar !== i) { apagar = i; b.textContent = "Toque de novo para excluir"; return; } await D.apaga(P.lista.find((x) => x.id === i)); dg.close(); await atualiza(); return avisa("Ficha e foto excluídas."); }
    if (a === "mudaarea") { const x = P.areas.find((y) => y.id === i); $("#f-area2").dataset.id = i; $("#t-area").textContent = "Mudar " + x.nome; $("#a-nome").value = x.nome; $("#a-descr").value = x.descr || ""; return $("#a-nome").focus(); }
    if (a === "tiraarea") { if (P.areas.filter((x) => x.ativa).length < 2) return avisa("Precisa ficar pelo menos uma área."); const x = P.areas.find((y) => y.id === i); if (!certo(await D.area(i, x.nome, x.descr, false))) return; await atualiza(); telaAreas(); return avisa("Área tirada da inscrição."); }
    if (a === "tiraequipe") { await D.equipeTira(i); await telaEquipe(); return avisa("Acesso retirado."); }
  }
  const menu = (sim) => { const m = $("#menu"); if (!m) return; m.hidden = !sim; $("#bt-baixa").setAttribute("aria-expanded", sim); };
  const protege = async (f, b) => { if (b) b.disabled = true; try { await f(); } catch (e) { console.error(e); if (e.code === "42501") { if (dg.open) dg.close(); telaEntrar(erroTxt(e)); } else avisa(erroTxt(e)); } if (b) b.disabled = false; };
  document.addEventListener("click", (ev) => {
    if (ev.target === dg) return dg.close();
    if (!ev.target.closest(".baixa")) menu(false);
    const b = ev.target.closest("button"); if (!b) { const tr = ev.target.closest("tr[data-ficha]"); if (tr && !ev.target.closest("a")) ficha(tr.dataset.ficha); return; } const d = b.dataset;
    if (d.a) return protege(() => acao(b), b);
    if (d.v) { F.v = d.v; return desenha(); }
    if (d.area !== undefined && $("#quadro")) { const abre = d.area && F.area !== d.area; F.area = abre ? d.area : ""; F.v = "todas"; desenha(); if (abre) $("#barraf").scrollIntoView({ behavior: calma.matches ? "auto" : "smooth", block: "start" }); return; }
    if (d.fv !== undefined) { fv = d.fv; return desenhaPrevia(); }
    if (d.ver) return ficha(d.ver);
    if (d.grupo) protege(async () => { const e = P.lista.find((x) => x.id === d.grupo); if (certo(await D.marca(e.id, { no_grupo: !e.no_grupo }))) { e.no_grupo = !e.no_grupo; desenha(); avisa(e.no_grupo ? "Marcada no grupo." : "Tirada do grupo."); } }, b);
  });
  document.addEventListener("submit", (ev) => {
    const f = ev.target; if (!["f-area2", "f-equipe", "f-previa"].includes(f.id)) return; ev.preventDefault();
    protege(async () => {
      if (f.id === "f-area2") { if (!certo(await D.area(f.dataset.id || null, limpo($("#a-nome").value), limpo($("#a-descr").value), true))) return; await atualiza(); telaAreas(); return avisa("Área salva."); }
      if (f.id === "f-previa") {
        const w = $("#v-tel").value; if (dig(w) && !telOk(w)) return avisa("Confira o WhatsApp com DDD.");
        if (!certo(await D.previaCorrige(f.dataset.id, limpo($("#v-nome").value), dig(w)))) return; await telaPrevia(); return avisa("Pré-cadastro salvo.");
      }
      if (!telOk($("#q-tel").value)) return avisa("Confira o WhatsApp com DDD.");
      if (!certo(await D.equipePoe(limpo($("#q-nome").value), dig($("#q-tel").value), dig($("#q-nasc").value), $("#q-area").value || null))) return; await telaEquipe(); avisa("Autorizada. Mande para ela o link deste painel.");
    }, $("button:not([type=button])", f));
  });

  const rota = () => { clearInterval(relogio); if (dg.open) dg.close(); scrollTo(0, 0); document.body.classList.toggle("insc", location.hash !== "#painel"); if (location.hash === "#painel") telaPainel(); else telaInscricao(); };
  addEventListener("hashchange", rota); rota();
})();
