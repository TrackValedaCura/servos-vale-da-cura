/* Ajuda da equipe: responde dúvidas sobre a plataforma com o guia abaixo, leva até a tela certa e guarda dúvidas e sugestões.
   Sozinho neste arquivo: o index.html só o carrega. O banco está em supabase-ajuda.sql.
   Ao mudar uma tela ou um botão, corrija aqui a resposta que fala dele. Nada secreto pode ficar neste arquivo, que é público. */
(function () {
  /* c: começos de palavra que apontam para a resposta. "a+b" exige as duas e vale mais.
     AREA é o quadro da área de quem pergunta. ir: tela que abre; toca: abas a abrir antes; mostra: o que fica destacado; so: quem abre a tela. */
  const GUIA = [
    { id: "selecionar", p: "Como seleciono alguém para a minha área?", c: "selecion selecao escolh+pessoa escolh+area coloc+area equipe+mont selecion+area aguardando", ir: "selecao", toca: ['[data-v="pendente"]'], mostra: '[data-v="pendente"]',
      r: "Em Seleção, abra a aba Aguardando. Ali estão os pré-inscritos que nenhuma área escolheu ainda. Toque em Selecionar na linha da pessoa. Para ver as respostas antes, toque no nome." },
    { id: "tirar", p: "Como tiro alguém da minha equipe?", c: "remov+selec tirar+equipe tirar+area tirar+selec desfaz+selec errad+selec selecion+errad desselecion trocar+area mudar+area", ir: "selecao", mostra: "AREA",
      r: "Em Seleção, toque no quadro da sua área e depois no nome da pessoa. No quadro que abre, toque em Remover seleção. Ela volta para Aguardando. Para passar a outra área, é só tocar na área certa nesse mesmo quadro." },
    { id: "outra-area", p: "O que quer dizer “Em” com o nome de outra área?", c: "outra+area ja+selecion ja+escolh mesma+pessoa duas+areas aparece+em", ir: "selecao", toca: ['[data-v="todos"]'], mostra: '[data-v="todos"]',
      r: "Quer dizer que outra área já selecionou aquela pessoa. Se você tocar ali, ela sai daquela área e vem para a sua. Combine antes com o outro coordenador." },
    { id: "falta-equipe", p: "Onde vejo o que falta da minha equipe?", c: "pendenc falta+equipe falta+area falta+entreg falta+selecion quem+falta que+falta falta+enviar minha+equipe", ir: "selecao", mostra: "AREA",
      r: "Em Seleção, toque no quadro da sua área. Cada pessoa mostra item por item o que já entregou e o que falta. Você só vê as pendências da sua própria área." },
    { id: "marcar-doc", p: "Como marco que recebi um áudio ou certificado?", c: "audio marc+certific marc+document receb+certific receb+document receb+audio document+receb", ir: "selecao", mostra: "AREA",
      r: "Em Seleção, toque no quadro da sua área e depois no nome do item, na linha da pessoa: ele muda para recebido. Tocando de novo, desmarca. Os áudios do pastor e da esposa chegam pelo seu WhatsApp, então é você quem marca." },
    { id: "certificados", p: "Quem precisa enviar certificados?", c: "certific training global+serv primeira+vez precis+certific", ir: "",
      r: "Só quem vai servir pela primeira vez. São dois: Top Service Training Day e Top Global Service. A própria pessoa anexa, no mesmo lugar dos exames. Quem já serviu não precisa." },
    { id: "planilha", p: "Como baixo a planilha da minha equipe?", c: "planilh+baix planilh+equipe planilh+area excel exporta baix+lista baix+equipe imprim planilh", ir: "selecao", so: "selecao", mostra: "#export",
      r: "Em Seleção, toque em Baixar planilha. Dá para baixar só a equipe de uma área, só quem está aguardando ou a planilha completa." },
    { id: "contato", p: "Como acho o telefone de alguém?", c: "telefone whatsapp contat numero+pessoa ligar+pessoa falar+inscrito pastor+telefone esposa+telefone", ir: "selecao", toca: ['[data-v="todos"]'], mostra: '[data-v="todos"]',
      r: "Em Seleção, abra a aba Todos e procure pelo nome. O WhatsApp aparece na linha. Tocando no nome, você vê também o contato do pastor e da esposa ou mãe." },
    { id: "observacao", p: "Onde anoto uma observação sobre a pessoa?", c: "observac anotac anotar+pessoa anotar+inscrito escrever+sobre comentario", ir: "selecao", mostra: "#seg",
      r: "Em Seleção, toque no nome da pessoa e role até Observações da coordenação. Escreva e toque em Salvar observação. Não anote ali nada de saúde." },
    { id: "historico", p: "Onde vejo quem mudou alguma coisa?", c: "historico quem+mudou quem+alterou quem+selecionou quem+tirou", ir: "selecao", mostra: "#hist-btn",
      r: "Em Seleção, o botão Histórico, no alto da tela, mostra quem alterou o quê e quando." },
    { id: "consulta", p: "Como a pessoa sabe se foi selecionada?", c: "foi+selecion fui+selecion saber+selecion consulta avis+selecion", ir: "",
      r: "Na página inicial do site, em “Já fez a pré-inscrição para servir? Consulte se foi selecionado”. A pessoa usa o número de legendário e a data de nascimento." },
    { id: "inscricao-link", p: "Qual é o link da pré-inscrição?", c: "link+inscri link+pre inscri+onde fazer+inscri link+servir como+inscrev", ir: "", copia: "#inscricao",
      r: "O link abaixo abre direto a pré-inscrição para servir. Toque para copiar e colar no WhatsApp." },
    { id: "inscricao-prazo", p: "Até quando vai a pré-inscrição?", c: "prazo+inscri quando+inscri fecha+inscri encerr+inscri abr+inscri reabr ate+inscri", ir: "",
      r: "As pré-inscrições para servir fecham em 28/02/2027. Só o coordenador do movimento decide reabrir." },
    { id: "exames-quais", p: "Quais exames são obrigatórios?", c: "exame+quais exame+obrigat exame+precis exame+necess eletro ergometr laudo cardiolog quais+exame exame+lista", ir: "",
      r: "Todos enviam o eletrocardiograma e o laudo de aptidão física dado por um cardiologista. Quem tem 40 anos ou mais envia também o teste ergométrico. Além disso, vão uma foto do rosto e as perguntas de saúde." },
    { id: "exames-prazo", p: "Qual é o prazo e a validade dos exames?", c: "exame+prazo exame+valid exame+venc exame+quando exame+data prazo+envi exame+antig ate+exame exame+pass exame+vale dia+exame", ir: "",
      r: "Os exames precisam ter sido feitos a partir de 28/03/2026, e o envio vai até 22/03/2027. Sem os exames, o participante não sobe a montanha." },
    { id: "exames-enviar", p: "Como a pessoa envia os exames?", c: "envi+exame mand+exame link+exame anex+exame onde+exame foto+envi pergunt+saude ficha+saude respond+pergunt exame+como", ir: "", copia: "#exames",
      r: "Quem fez a pré-inscrição já pode enviar, sem esperar a seleção. Ela abre o link abaixo e escolhe Sou participante ou Sou legendário. O participante entra com CPF e data de nascimento; o legendário, com o número e a data. Aparece o que já está pronto e o que falta. Vale foto do papel ou PDF." },
    { id: "exames-ver", p: "Posso ver os exames das pessoas?", c: "ver+exame abr+exame quem+exame exame+equipe resultado+exame ver+saude sigil privacid", ir: "",
      r: "Só a equipe médica abre exames e respostas de saúde. O coordenador da área vê apenas se cada item já chegou ou se falta." },
    { id: "nao-consegue-enviar", p: "A pessoa não consegue enviar o arquivo. E agora?", c: "consegu+envi consegu+anex erro+envi erro+arquivo arquivo+grande arquiv+nao carreg+arquivo foto+carreg foto+abr heic", ir: "controle", so: "controle", mostra: "#f-adm",
      r: "Cada arquivo pode ter até 50 MB, em PDF ou foto. Se a foto não abrir, peça um print dela ou um PDF. Se mesmo assim não der, a equipe do ADM pode anexar por ela: em Controle do ADM, no quadro da pessoa." },
    { id: "adm-lista", p: "Onde vejo quem está devendo algo, como ADM?", c: "controle+adm quem+dev dev+adm lista+falta falt+termo falt+foto falt+exame confer+adm participantes", ir: "controle", mostra: ".sits.seis",
      r: "Em Controle do ADM, os quadros do alto mostram quantos ainda estão sem termo, triagem, exames ou foto. Toque em um deles para ver só essas pessoas. Participantes e legendários ficam em abas separadas." },
    { id: "adm-cobrar", p: "Como cobro quem está com pendência?", c: "cobra lembr+falta mensagem+falta avis+falta copi+falta copi+cobran mensagem+whatsapp", ir: "controle", mostra: "#l-adm",
      r: "Em Controle do ADM, toque em Copiar cobrança no quadro da pessoa: a mensagem sai pronta, só com o que falta, para colar no WhatsApp. Copiar lista do que falta faz o mesmo para a família ou a área inteira." },
    { id: "ticket", p: "Como envio a planilha da Ticket and Go?", c: "ticket planilh+ticket planilh+termo planilh+pagament planilh+envi subir+planilh import+planilh pagament", ir: "controle", toca: ['[data-agr="tkt"]'], mostra: ".drop",
      r: "Em Controle do ADM, abra Planilhas da Ticket and Go e escolha o arquivo em Excel ou CSV. O sistema mostra o que vai mudar antes de salvar. Confira e toque em Confirmar e salvar. Enviar de novo não repete ninguém." },
    { id: "termo", p: "Por que o termo da pessoa não fica verde?", c: "termo assin+termo termo+verde termo+falt termo+vermelh", ir: "controle", toca: ['[data-agr="tkt"]'], mostra: ".drop",
      r: "O termo só fica verde quando a planilha da Ticket and Go diz que foi assinado. “Enviado” ainda não conta. Se a pessoa já assinou, baixe a planilha de novo na Ticket and Go e envie aqui." },
    { id: "checkin", p: "Como funciona o check-in?", c: "check checkin chegada+top entrada+top cheg+particip presenc+top", ir: "controle", toca: ['[data-agr="chk"]'], mostra: '[data-agr="chk"]',
      r: "O check-in é feito na Ticket and Go. Depois, a equipe do ADM envia a planilha aqui ou marca a pessoa na aba Check-in, separada por família e por setor. A tela mostra quem pode subir e o que está pendente." },
    { id: "pode-subir", p: "Quem não pode subir a montanha?", c: "pode+subir nao+sobe subir+montanh subir+exame inapto subir+termo impediment liber+subir", ir: "controle", toca: ['[data-agr="chk"]'], mostra: ".sits.seis",
      r: "O participante só sobe com pagamento, termo, exames, triagem respondida e foto. O legendário precisa de pagamento e termo (coordenador é isento dos dois); exame pendente vira aviso para cobrar depois. Quem está inapto não sobe até os Hakunas liberarem." },
    { id: "familia", p: "Como coloco o participante em uma família?", c: "famili divis+famil famili+coloc famili+mudar", ir: "controle", toca: ['[data-agr="par"]'], mostra: "#l-adm",
      r: "Em Controle do ADM, na aba Participantes do TOP, escolha a família no quadro de cada pessoa. A mudança salva na hora." },
    { id: "triagem", p: "Como analiso uma ficha na triagem médica?", c: "triagem analis+ficha analis+exame aprov+exame liber+pessoa apto restric medic hakuna parecer ficha+medic", ir: "triagem", mostra: '[data-a="analisar"]',
      r: "Em Triagem médica, toque em Analisar em sequência. A ficha mostra as respostas, os exames e uma pré-análise, que só ajuda. Os Hakunas decidem: apto, apto com restrição ou inapto. Se faltar algum documento, a tela avisa." },
    { id: "pedir-exame", p: "Como peço um exame de novo?", c: "exame+novo pedir+exame repet+exame exame+errad exame+ilegiv outro+exame exame+extra", ir: "triagem", mostra: "#lista",
      r: "Em Triagem médica, abra a pessoa, escolha o exame e toque em Pedir de novo, com o motivo. Para um exame que não está na lista, use + Pedir exame. Ela vê o pedido quando entrar pelo link dos exames." },
    { id: "fichas-pdf", p: "Como levo as fichas médicas sem internet?", c: "ficha+pdf ficha+baix ficha+internet ficha+levar ficha+campo ficha+sinal baix+ficha", ir: "triagem", toca: ['[data-sub="campo"]'], mostra: '[data-a="baixafalta"]',
      r: "Em Triagem médica, abra Ficha de campo e toque em Baixar as que faltam. Sai um PDF que abre sem internet. Abra o arquivo uma vez antes de subir." },
    { id: "intercorrencia", p: "Onde registro um atendimento médico no TOP?", c: "intercorr+medic atendiment acident machuc passou+mal emergenc tenda socorro", ir: "triagem", toca: ['[data-sub="inter"]'], mostra: '[data-sub="inter"]',
      r: "Em uma emergência, chame os Hakunas primeiro. O registro é deles, em Triagem médica, na aba Intercorrências. Por aqui, não escreva nome nem dados de saúde de ninguém." },
    { id: "relatorio", p: "Onde sai o relatório de saúde do TOP?", c: "relator resumo+saude numeros+top estatistic", ir: "triagem", toca: ['[data-sub="resumo"]'], mostra: ".baixa",
      r: "Em Triagem médica, na aba Resumo. O relatório em PDF sai depois do TOP, com quem fez check-in, e só os Hakunas que decidem conseguem gerar. Antes disso sai uma prévia." },
    { id: "cronograma", so: "cronograma", p: "Onde vejo o cronograma?", c: "cronogram horario programac ministrac predicant atividade agenda que+horas", ir: "cronograma",
      r: "Em Cronograma do TOP, no menu. Só os coordenadores e a equipe do ADM veem os horários, os locais e quem vai ministrar. Não mostre nem envie para outras pessoas. Depois de aberto uma vez com internet, ele também abre sem sinal." },
    { id: "cronometrar", p: "Como marco o horário real de uma atividade?", c: "cronometr marc+horario horario+real atras+atividade inicio+fim marc+inicio marc+atras intercorr+cronogram anotar+atividade", ir: "cronograma", so: "anotar", mostra: "main .b",
      r: "Quem marca é a equipe do ADM. No Cronograma, cada atividade tem Marcar horário, para o início e o fim, e Intercorrências, para o que aconteceu. Sem sinal, a marcação fica no aparelho e sobe quando a internet voltar." },
    { id: "corrigir-marcacao", p: "Marquei um horário ou uma intercorrência errada. Como corrijo?", c: "marq+errad marc+errad errei+horario errei+intercorr exclu+horario exclu+intercorr apag+horario apag+intercorr edit+intercorr edit+horario corrig+horario corrig+intercorr corrig+marc desfaz+horario exclu+marc apag+marc horario+errad", ir: "cronograma", so: "anotar", mostra: "main .b",
      r: "No Cronograma, embaixo de cada horário e de cada intercorrência marcada, ficam Editar e Excluir. Para excluir, toque duas vezes; se foi engano, toque em Desfazer. Todo o ADM corrige os horários. A intercorrência, só quem escreveu edita; o coordenador do movimento também pode excluir." },
    { id: "mudar-cronograma", so: "cronograma", p: "Como mudo algo no cronograma?", c: "mudar+cronogram edit+cronogram alter+cronogram trocar+predicant mudar+horario mudar+predicant corrig+cronogram", ir: "cronograma",
      r: "Só o coordenador do movimento edita o cronograma. Escreva aqui o que precisa mudar, com o dia e a atividade, e toque em Não resolveu para eu encaminhar." },
    { id: "santificacao", p: "Como funciona a santificação?", c: "santific presenc falta+dias reuniao meet duas+faltas quantas+faltas", ir: "santificacao", so: "santificacao",
      r: "São cinco reuniões on-line, de 15 a 19 de março, às 10h, no Google Meet. Em cada dia, a pessoa selecionada marca presença pelo link daquele dia. Com 2 faltas, fica inapta. A aba é só do coordenador do movimento." },
    { id: "autorizar", p: "Como libero o acesso de outra pessoa?", c: "autoriz liber+acesso dar+acesso novo+coordenador cadastr+coordenador acesso+outra acesso+pessoa sub+acesso permiss", ir: "acessos", so: "acessos", mostra: "#a-nome",
      r: "Só o coordenador do movimento libera acessos, na aba Autorizados, com nome, número de legendário, data de nascimento e cargo. Se você precisa de um acesso para alguém, toque em Não resolveu e eu encaminho o pedido." },
    { id: "legendarios", p: "Onde fica o banco de legendários?", c: "banco+legendar ficha+legendar manada grupo+falta grupo+whatsapp mensagem+todos todos+legendar censo igreja+censo igrejas profissao pastor+quantos convid convite nao+inscreve falta+inscreve training day cham+curso", ir: "legendarios", so: "legendarios",
      r: "Na aba Legendários. Ali ficam as fichas de todos os formados no Track Vale da Cura, as profissões, a área sugerida quem ainda não se inscreveu para servir, com o convite pronto no botão Convidar, quem provavelmente não fez o curso, com o convite do Training Day no botão Chamar para o curso, o censo das igrejas, quem falta no grupo da Manada, as mensagens e os contatos para o celular. Depois de adicionar alguém no WhatsApp, toque em No grupo, ao lado do nome. Só abre para quem o coordenador do movimento autorizou." },
    { id: "calendario", p: "Como cadastro um evento e lembro os legendários?", c: "calendario evento+cadastr lembrete lembrar+legendar rpm acao+social subida+monte agenda", ir: "calendario",
      r: "Na aba Calendário ficam o TOP, os RPMs, as ações sociais e as outras atividades. Quem cuida do banco de legendários toca em Cadastrar e escolhe quando lembrar (já vem marcado 48 e 24 horas antes). Quando chega a hora, o evento aparece no alto da tela: toque em Mandar no grupo e o WhatsApp abre com o texto pronto, com a hora, o local, uma palavra de ânimo e um versículo. Um por um manda no particular. O botão Divulgar traz o convite para todos verem o calendário. As outras pessoas veem o calendário e podem pôr na agenda do celular." },
    { id: "entrar", p: "Alguém da equipe não consegue entrar. O que fazer?", c: "consegu+entrar nao+entra login senha bloquead entrar+equipe acesso+nega cadeado codigo+acesso", ir: "",
      r: "A entrada fica no cadeado da página inicial, com o número de legendário, a data de nascimento e o código da equipe, que é o mesmo para todos. Quem não tem o código pede ao coordenador do movimento. Depois de 5 erros, a entrada trava por 15 minutos. Se aparecer Aparelho novo, toque em Pedir liberação pelo WhatsApp e mande o código ao coordenador do movimento: ele libera uma vez e aquele aparelho passa a entrar direto. Se os dados estão certos e ainda não entra, o coordenador do movimento precisa conferir o cadastro." },
    { id: "saiu-sozinho", p: "Por que preciso entrar de novo?", c: "entrar+novo saiu+sozinh desconect sess+expir pede+novo caiu", ir: "",
      r: "Por segurança, a entrada vale 12 horas em cada aparelho. Para quem só cuida do ADM, vale 7 dias. O cronograma continua abrindo e marcando mesmo com a entrada vencida: quando tiver internet, entre de novo para enviar." },
    { id: "sem-internet", p: "O que funciona sem internet?", c: "sem+internet sem+sinal offline sinal+mata sem+rede", ir: "",
      r: "Depois de abrir uma vez com internet, o site e o cronograma abrem sem sinal, mesmo depois de fechar o navegador ou desligar o celular. Na véspera do TOP, abra o cronograma com internet e confira se aparece que o celular está pronto. Seleção e Controle do ADM mostram a última lista vista no aparelho, só para consultar. Triagem, envio de arquivos e qualquer mudança nas listas precisam de internet. O que você escrever nesta ajuda sem sinal fica guardado e sobe depois." },
    { id: "celular", p: "O site não abre ou parece desatualizado. O que faço?", c: "nao+abre tela+branc tela+preta tela+vazi trav+site desatualiz atualiz+site nao+carreg erro+tela nao+funcion", ir: "",
      r: "Abra o site com internet, espere uns 10 segundos, feche e abra de novo. Se continuar, toque em Não resolveu e diga qual é o celular e o que aparece na tela." }
  ];
  const TELAS = { selecao: "Seleção", santificacao: "Santificação", triagem: "Triagem médica", controle: "Controle do ADM", cronograma: "Cronograma do TOP", acessos: "Autorizados", legendarios: "Legendários", anotar: "Cronograma do TOP" };
  const INICIAIS = { legendarios: ["legendarios", "sem-internet", "entrar"], selecao: ["selecionar", "falta-equipe", "planilha"], controle: ["adm-lista", "ticket", "checkin"], triagem: ["triagem", "pedir-exame", "fichas-pdf"], cronograma: ["cronograma", "cronometrar", "sem-internet"], acessos: ["autorizar", "entrar", "sem-internet"], santificacao: ["santificacao", "consulta", "falta-equipe"] };
  const porId = Object.fromEntries(GUIA.map((g) => [g.id, g]));

  /* ---------- Achar a resposta ---------- */
  const limpa = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/pre[- ]inscri/g, "inscri").replace(/check[- ]?in/g, "checkin").replace(/[^a-z0-9]+/g, " ").trim();
  const VAZIAS = new Set("a o as os um uma de do da dos das e em no na nos nas para pra pro por que qual com se eu meu minha ele ela isso esse essa este esta me voce tem ter".split(" "));
  function procura(texto) {
    const ps = limpa(texto).split(" "), uteis = ps.filter((p) => !VAZIAS.has(p)), tem = (c) => (c.length < 4 ? ps.includes(c) : uteis.some((p) => p.startsWith(c)));
    return GUIA.map((g) => {
      const n = g.c.split(" ").reduce((s, c) => { const l = c.split("+"); return s + (l.every(tem) ? (l.length > 1 ? 3 : 2) : 0); }, 0);
      const t = limpa(g.p).split(" ").filter((p) => p.length > 3 && !VAZIAS.has(p)), igual = t.filter((p) => uteis.some((u) => u.slice(0, 6) === p.slice(0, 6))).length;
      return { g, n: n + igual * 0.6 };
    }).filter((x) => x.n >= 1.2).sort((a, b) => b.n - a.n);
  }
  const SUGERE = /\b(sugest\w*|suger\w*|(poderia|podia|deveria|devia|precisa|precisava|tinha que|falta|faltou|faltava) (ter|haver|existir|colocar|criar|um|uma|botao|opcao)\b|precisa(mos|va) de|(seria|ficaria) (bom|legal|melhor|otimo|importante|interessante)|sent\w+ falta|(gostaria|queria) que|melhori\w*|implement\w*|acrescent\w*)/;
  const CORTESIA = /^(oi|ola|opa|bom dia|boa tarde|boa noite|obrigad[oa]|muito obrigad[oa]|valeu|ok|blz|beleza|ahu|amem|tmj|show)( (oi|ahu|irmao|claude|a todos|tudo bem))*$/;

  /* ---------- Estado ---------- */
  const le = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, poe = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const conta = () => { try { return JSON.parse(le("top_conta") || "null") || {}; } catch (e) { return {}; } };
  const pode = () => conta().pode || [], geral = () => pode().includes("acessos");
  const abre = (h) => h === "cronograma" ? !!conta().coordenacao || pode().some((k) => k === "selecao" || k === "controle" || k === "cronograma") : (h === "anotar" ? pode().some((k) => k === "controle" || k === "acessos") : pode().includes(h));
  const FILA = "top_ajuda_fila", fila = () => { try { return JSON.parse(le(FILA) || "[]"); } catch (e) { return []; } };
  const E = { aba: "chat", modo: "", lista: [], dono: "", receb: null, filtro: "aberta", carregou: false, erro: "", novas: 0 };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const quando = (t) => { const d = new Date(t), z = (n) => String(n).padStart(2, "0"); return `${z(d.getDate())}/${z(d.getMonth() + 1)} ${z(d.getHours())}:${z(d.getMinutes())}`; };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

  /* ---------- Guardar: o que não subir por falta de sinal fica no aparelho e vai depois ---------- */
  const ENVIO = (m, aberta) => ({ p_id: m.id, p_tipo: m.tipo, p_texto: m.texto, p_tela: m.tela || "", p_guia: m.guia || null, p_aberta: !!aberta });
  let subindo = Promise.resolve();
  function guarda(m, aberta) {
    const dono = conta().id; poe(FILA, JSON.stringify([...fila().filter((x) => x.d.p_id !== m.id || x.dono !== dono), { dono, d: ENVIO(m, aberta) }]));
    m.espera = true; return sobe();
  }
  function sobe() {
    subindo = subindo.then(async () => {
      const dono = conta().id; if (!dono) return;
      for (const x of fila().filter((y) => y.dono === dono)) {
        const m = E.lista.find((y) => y.id === x.d.p_id);
        try { await P.rpc("ajuda_envia", x.d); if (m) { m.espera = false; m.falhou = ""; } }
        catch (e) { if (e.rede) break; console.error(e); if (m) { m.espera = false; m.falhou = e.code === "54000" ? "Foram muitas mensagens em uma hora. Tente de novo mais tarde." : "Não consegui guardar esta mensagem. Escreva de novo."; } }
        poe(FILA, JSON.stringify(fila().filter((y) => JSON.stringify(y) !== JSON.stringify(x))));
      }
    }).catch((e) => console.error(e)).then(() => { if (cx.open && E.aba === "chat") desenha(true); });
    return subindo;
  }
  async function carrega() {
    const dono = conta().id; if (!dono || !window.P) return;
    if (E.dono !== dono) { E.dono = dono; E.lista = []; E.receb = null; E.aba = "chat"; E.carregou = false; }
    await sobe();
    try {
      const l = await P.rpc("ajuda_minhas"); if (conta().id !== dono) return;
      const sv = new Map(l.map((m) => [m.id, m]));
      E.lista = [...l.map((m) => { const a = E.lista.find((x) => x.id === m.id); return a ? { ...a, ...m, espera: false } : m; }), ...E.lista.filter((m) => !sv.has(m.id))];
      if (geral()) E.receb = await P.rpc("ajuda_recebidas");
      E.erro = "";
    } catch (e) { if (!e.rede) console.error(e); E.erro = e.rede ? "Sem internet. As respostas do guia funcionam, e o que você escrever sobe depois." : "Não consegui carregar as mensagens anteriores."; }
    E.carregou = true; conta1();
  }
  function conta1() {
    const n = E.lista.filter((m) => m.vista === false).length + (geral() && E.receb ? E.receb.filter((m) => m.situacao === "aberta").length : 0);
    const i = bt.querySelector("i"); i.textContent = n > 99 ? "99+" : n; i.hidden = !n; bt.setAttribute("aria-label", n ? `Ajuda, ${n} ${n === 1 ? "mensagem nova" : "mensagens novas"}` : "Ajuda, dúvidas e sugestões");
  }

  /* ---------- Conversa ---------- */
  function escreve(texto) {
    texto = texto.trim().slice(0, 1000); if (texto.length < 2) return;
    const t = limpa(texto), m = { id: uuid(), tipo: "duvida", texto, tela: location.hash.slice(1), criada_em: new Date().toISOString(), agora: true }; E.lista.push(m);
    if (!E.modo && CORTESIA.test(t)) { m.fala = /obrig|valeu|show/.test(t) ? "Estou por aqui. Se lembrar de mais alguma coisa, é só escrever." : "Olá! Escreva a sua dúvida ou o que está faltando na plataforma."; return desenha(); }
    if (E.modo === "sugestao" || (E.modo !== "duvida" && SUGERE.test(t))) { m.tipo = "sugestao"; m.situacao = "aberta"; m.palpite = E.modo !== "sugestao"; E.modo = ""; guarda(m, true); return desenha(); }
    E.modo = ""; responde(m); desenha();
  }
  function responde(m) {
    const l = procura(m.texto), a = l[0], b = l[1];
    if (!a) { m.situacao = "aberta"; guarda(m, true); }
    else if (a.n >= 2 && (!b || a.n - b.n >= 1)) { m.guia = a.g.id; m.situacao = "guia"; guarda(m, false); }
    else { m.opcoes = l.slice(0, 3).map((x) => x.g.id); m.guia = null; m.situacao = "guia"; guarda(m, false); }
  }
  function pergunta(id) { const g = porId[id], m = { id: uuid(), tipo: "duvida", texto: g.p, tela: location.hash.slice(1), guia: id, situacao: "guia", criada_em: new Date().toISOString(), agora: true }; E.lista.push(m); guarda(m, false); desenha(); }
  const quem = (m) => (m.espera && !navigator.onLine ? "Vou encaminhar ao coordenador do movimento, e a resposta aparece aqui." : geral() ? "Ficou em Recebidos." : "Já encaminhei ao coordenador do movimento. A resposta aparece aqui.");
  function resposta(m) {
    const fala = (x, c = "") => `<div class="aj-b ${c}">${x}</div>`, bot = (f, t, c = "") => `<button type="button" class="aj-o ${c}" data-f="${f}" data-m="${m.id}">${t}</button>`;
    if (m.falhou) return fala(`<p>${m.falhou}</p>`, "ruim");
    if (m.fala) return fala(`<p>${m.fala}</p>`);
    let h = ""; const pend = m.espera && !navigator.onLine ? '<p class="aj-n">Guardada neste aparelho. Sobe quando a internet voltar.</p>' : "";
    if (m.opcoes) return fala(`<p>${m.opcoes.length > 1 ? "É alguma destas?" : "É esta?"}</p><div class="aj-os">${m.opcoes.map((id) => `<button type="button" class="aj-o" data-f="escolhe" data-m="${m.id}" data-g="${id}">${esc(porId[id].p)}</button>`).join("")}${bot("nenhuma", "Nenhuma, encaminhar")}</div>${pend}`);
    const g = porId[m.guia];
    if (g) {
      const alvo = g.so || g.ir, ok = !g.ir || abre(alvo), corpo = `<p>${esc(g.r)}</p>${g.ir && !ok ? `<p class="aj-n">O seu acesso não abre ${TELAS[alvo]}.${geral() ? "" : " Se precisar, toque em Não resolveu e eu encaminho."}</p>` : ""}
      <div class="aj-os">${g.ir && ok ? bot("leva", `Mostrar onde fica`, "p") : ""}${g.copia ? bot("copia", "Copiar o link", "p") : ""}</div>`;
      h += fala(m.agora ? corpo : `<details><summary>${esc(g.p)}</summary>${corpo}</details>`);
      if (m.situacao === "guia" && m.agora) h += m.fim ? fala("<p>Que bom. Estou por aqui.</p>") : `<div class="aj-os fora">${bot("resolveu", "Resolveu")}${bot("nenhuma", "Não resolveu")}</div>`;
    }
    if (m.tipo === "sugestao" && m.situacao === "aberta") h += fala(`<p><b>Sugestão anotada.</b> ${geral() ? "Ficou em Recebidos." : "O coordenador do movimento vai ver e a resposta aparece aqui."}</p>${m.palpite ? `<div class="aj-os">${bot("eraduvida", "Era uma dúvida, me responda")}</div>` : ""}`);
    else if (m.situacao === "aberta") h += fala(`<p>${g || m.pediu ? "Certo." : "Essa eu ainda não sei responder."} ${quem(m)}</p>`);
    if (m.situacao === "vai_fazer") h += fala("<p><b>Vamos fazer.</b> Entrou na lista das próximas atualizações.</p>", "boa");
    if (m.situacao === "feita") h += fala("<p><b>Está pronto.</b> A sua sugestão já foi feita.</p>", "boa");
    if (m.resposta) h += fala(`<small>Resposta do coordenador do movimento</small><p>${esc(m.resposta)}</p>`, "boa");
    return h + pend;
  }
  function vChat() {
    const h = location.hash.slice(1), ini = (INICIAIS[h] && abre(h) ? INICIAIS[h] : INICIAIS[["selecao", "controle", "triagem"].find((k) => pode().includes(k))] || INICIAIS.cronograma);
    const nome = (conta().nome || "").split(" ")[0];
    return `<div class="aj-l" id="aj-l" role="log" aria-label="Conversa">${E.lista.map((m) => `<div class="aj-eu"><p>${esc(m.texto)}</p>${m.agora ? "" : `<small>${quando(m.criada_em)}</small>`}</div>${resposta(m)}`).join("")}
      ${E.lista.length && E.lista[E.lista.length - 1].agora ? "" : `<div class="aj-b"><p>${E.lista.length ? "Mais alguma coisa? Estas são comuns nesta tela:" : `Olá${nome ? ", " + esc(nome) : ""}. Escreva a sua dúvida e eu mostro onde fica. Se sentiu falta de algo, escreva também: eu anoto para a próxima atualização.`}</p><div class="aj-os">${ini.map((id) => `<button type="button" class="aj-o" data-f="pergunta" data-g="${id}">${esc(porId[id].p)}</button>`).join("")}</div></div>`}
      ${E.erro ? `<p class="aj-n" role="status">${E.erro}</p>` : ""}</div>
    <form class="aj-f" id="aj-f"><div class="aj-m" role="group" aria-label="O que você quer escrever">${[["duvida", "Dúvida"], ["sugestao", "Sugestão"]].map(([k, t]) => `<button type="button" data-f="modo" data-k="${k}" aria-pressed="${(E.modo || "duvida") === k}">${t}</button>`).join("")}</div>
      <div class="aj-e"><textarea id="aj-t" rows="1" maxlength="1000" aria-label="${E.modo === "sugestao" ? "Sua sugestão" : "Sua mensagem"}" placeholder="${E.modo === "sugestao" ? "O que está faltando ou pode melhorar?" : "Escreva a sua dúvida"}"></textarea><button class="btn btn-primary" aria-label="Enviar"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
      <p class="aj-n">Não escreva dados de saúde nem CPF de ninguém aqui.</p></form>`;
  }

  /* ---------- Recebidos: só para o coordenador do movimento ---------- */
  const SIT = { aberta: "Para resolver", vai_fazer: "Vamos fazer", feita: "Feita", respondida: "Respondida", guia: "O guia respondeu" };
  function vReceb() {
    if (!E.receb) return `<div class="aj-l"><p class="aj-n">${E.erro || "Carregando…"}</p></div>`;
    const n = (k) => E.receb.filter((m) => m.situacao === k).length, l = E.receb.filter((m) => E.filtro === "todas" || m.situacao === E.filtro), sug = E.receb.filter((m) => m.tipo === "sugestao" && ["aberta", "vai_fazer"].includes(m.situacao));
    return `<div class="aj-l"><div class="aj-os">${[["aberta", "Para resolver", n("aberta")], ["vai_fazer", "Vamos fazer", n("vai_fazer")], ["todas", "Todas", E.receb.length]].map(([k, t, q]) => `<button type="button" class="aj-o ${E.filtro === k ? "p" : ""}" aria-pressed="${E.filtro === k}" data-f="filtro" data-k="${k}">${t} (${q})</button>`).join("")}</div>
      ${sug.length ? `<button type="button" class="btn btn-ghost aj-c" data-f="copialista">Copiar as sugestões para mandar ao Claude (${sug.length})</button>` : ""}
      ${l.map((m) => `<article class="aj-r"><header><b>${esc(m.nome)}</b><span class="${m.tipo}">${m.tipo === "sugestao" ? "Sugestão" : "Dúvida"}</span></header><small>${m.cargo ? esc(m.cargo) + " · " : ""}${quando(m.criada_em)}${TELAS[m.tela] ? " · estava em " + TELAS[m.tela] : ""}</small><p>${esc(m.texto)}</p>
        ${m.guia && porId[m.guia] ? `<small>O guia mostrou: ${esc(porId[m.guia].p)}${m.situacao === "guia" ? "" : " Não resolveu."}</small>` : ""}${m.resposta ? `<p class="aj-rr"><small>Sua resposta</small>${esc(m.resposta)}</p>` : ""}
        ${m.situacao === "aberta" ? "" : `<small class="aj-s">${SIT[m.situacao]}</small>`}
        ${["aberta", "vai_fazer"].includes(m.situacao) ? `<textarea rows="2" maxlength="1000" data-r="${m.id}" aria-label="Resposta para ${esc(m.nome)}" placeholder="Resposta${m.tipo === "sugestao" ? " (se quiser)" : ""}"></textarea><div class="aj-os">${m.tipo === "sugestao" ? (m.situacao === "aberta" ? `<button type="button" class="aj-o p" data-f="situa" data-k="vai_fazer" data-m="${m.id}">Vamos fazer</button>` : "") + `<button type="button" class="aj-o" data-f="situa" data-k="feita" data-m="${m.id}">Já está pronta</button>` : ""}<button type="button" class="aj-o ${m.tipo === "sugestao" ? "" : "p"}" data-f="situa" data-k="respondida" data-m="${m.id}">Só responder</button></div>` : ""}</article>`).join("") || `<p class="aj-n">${E.filtro === "aberta" ? "Nada esperando por você." : "Nada aqui ainda."}</p>`}<p class="aj-n" id="aj-av" role="status"></p></div>`;
  }

  /* ---------- Tela ---------- */
  const st = document.createElement("style");
  st.textContent = `
  #aj-bt{position:fixed;right:max(14px,env(safe-area-inset-right));bottom:calc(16px + var(--aj-pe,0px) + env(safe-area-inset-bottom));z-index:150;min-height:46px;padding:0 16px 0 13px;border-radius:999px;border:1px solid rgba(255,77,10,.65);background:#1a1410;color:#f3f1ec;font-weight:600;font-size:15.5px;display:inline-flex;align-items:center;gap:8px;box-shadow:0 6px 20px rgba(0,0,0,.55)}#aj-bt svg{color:var(--orange-2);width:21px;height:21px}#aj-bt[hidden]{display:none}#aj-bt:hover{border-color:var(--orange);background:#2a1a12}
  #aj-bt i{position:absolute;top:-8px;right:-4px;font-style:normal;background:var(--orange);color:#150500;font-weight:700;border-radius:999px;min-width:25px;padding:0 6px;font-size:14px;line-height:25px;text-align:center}#aj-bt i[hidden]{display:none}
  body.com-aj:not(.quadro){padding-bottom:calc(92px + var(--aj-pe,0px))}body.com-aj>.toast{bottom:calc(84px + var(--aj-pe,0px))}
  #aj{position:fixed;inset:0 0 0 auto;width:min(440px,100vw);height:100vh;height:100dvh;margin:0;border-left:1px solid var(--line-2);background:var(--bg-2);color:var(--text)}#aj[open]{display:flex;flex-direction:column}#aj::backdrop{background:rgba(0,0,0,.55)}
  .aj-h{display:flex;align-items:center;gap:10px;padding:12px 14px 12px 18px;border-bottom:1px solid var(--line);background:#1a1410}.aj-h h2{flex:1;font-family:var(--display);font-weight:800;font-size:24px;line-height:1.1}.aj-h button{min-height:44px;padding:0 14px;border-radius:9px;border:1px solid var(--line-2);background:none;font-weight:600}
  .aj-t{display:flex;border-bottom:1px solid var(--line)}.aj-t button{flex:1;min-height:46px;background:none;border:0;border-bottom:3px solid transparent;color:var(--muted);font-weight:600}.aj-t [aria-pressed=true]{color:var(--text);border-color:var(--orange)}
  .aj-l{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px 16px 20px;display:flex;flex-direction:column;gap:10px;align-items:flex-start}.aj-l>*{flex:none}
  .aj-b,.aj-eu{max-width:90%;border-radius:14px;padding:11px 14px;overflow-wrap:anywhere}.aj-b{background:var(--panel-2);border:1px solid var(--line);border-bottom-left-radius:4px}.aj-b.boa{border-color:rgba(62,194,122,.5)}.aj-b.ruim{border-color:rgba(255,90,79,.55)}.aj-b small,.aj-r small{color:var(--muted);font-size:14px;display:block}
  .aj-eu{align-self:flex-end;background:#3b1a0c;border:1px solid rgba(255,77,10,.4);border-bottom-right-radius:4px;margin-top:8px}.aj-eu p,.aj-r p{white-space:pre-wrap}.aj-eu small{color:#d8b5a4;font-size:13px}.aj-b summary{cursor:pointer;font-weight:600;min-height:28px}.aj-b details p{margin-top:8px}
  .aj-os{display:flex;flex-wrap:wrap;gap:8px}.aj-b .aj-os:not(:empty){margin-top:10px}.aj-o{min-height:44px;padding:8px 14px;border-radius:12px;border:1px solid var(--line-2);background:#0d0d0c;font-weight:600;font-size:15px;text-align:left;line-height:1.3}.aj-o:hover{border-color:var(--orange)}.aj-o.p{background:var(--orange);border-color:var(--orange);color:#150500}
  .aj-n{color:var(--muted);font-size:14px}.aj-b .aj-n{margin-top:8px}.aj-f{border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:var(--bg-2)}.aj-f .aj-n{margin-top:7px}
  .aj-m{display:inline-flex;border:1px solid var(--line-2);border-radius:10px;overflow:hidden;margin-bottom:9px}.aj-m button{min-height:40px;padding:0 16px;border:0;background:none;color:var(--muted);font-weight:600;font-size:15px}.aj-m [aria-pressed=true]{background:#33312d;color:var(--text)}
  .aj-e{display:flex;gap:9px;align-items:flex-end}.aj-e .btn{min-height:48px;width:52px;padding:0;flex:none;display:grid;place-items:center}#aj textarea{width:100%;background:#0d0d0c;border:1px solid var(--line-2);border-radius:11px;padding:11px 13px;font-size:16px;line-height:1.4;resize:none;max-height:150px}
  .aj-r{width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:14px;padding:13px 14px;display:grid;gap:8px;overflow-wrap:anywhere}.aj-r header{display:flex;gap:10px;justify-content:space-between;align-items:center}.aj-r header span{font-size:13.5px;font-weight:700;border-radius:7px;padding:3px 9px;background:#2a2a27;flex:none}.aj-r header .sugestao{background:#3b1a0c;color:#ffb38f}.aj-r .aj-s{color:#8fe3b2;font-weight:600}.aj-rr{border-left:2px solid var(--line-2);padding-left:10px}.aj-c{width:100%;font-size:15px}
  @media(max-width:520px){#aj{width:100vw;border:0}}
  #aj button:focus-visible,#aj textarea:focus-visible,#aj summary:focus-visible,#aj-bt:focus-visible{outline:2px solid #fff;outline-offset:2px}`;
  const bt = document.createElement("button"); bt.id = "aj-bt"; bt.type = "button"; bt.hidden = true; bt.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8 8 0 0 1-8 8c-1.3 0-2.600-.3-3.700-.8L4 20l1.300-4.200a8 8 0 1 1 15.200-4.300Z"/><path d="M8.800 11.500h.01M12.500 11.500h.01M16.200 11.500h.01"/></svg>Ajuda<i hidden></i>'; bt.setAttribute("aria-label", "Ajuda, dúvidas e sugestões");
  const cx = document.createElement("dialog"); cx.id = "aj"; cx.setAttribute("aria-labelledby", "aj-ti");
  const $ = (s) => cx.querySelector(s);
  function desenha(parado) {
    const tx = $("#aj-t") && $("#aj-t").value, foco = document.activeElement && document.activeElement.id === "aj-t", lista = $(".aj-l"), y = lista ? lista.scrollTop : 0;
    const resp = Object.fromEntries([...cx.querySelectorAll("[data-r]")].map((t) => [t.dataset.r, t.value]));
    cx.innerHTML = `<div class="aj-h"><h2 id="aj-ti">Dúvidas e melhorias</h2><button type="button" data-f="fecha">Fechar</button></div>${geral() ? `<div class="aj-t" role="group" aria-label="Ajuda">${[["chat", "Conversa"], ["receb", `Recebidos${E.receb ? ` (${E.receb.filter((m) => m.situacao === "aberta").length})` : ""}`]].map(([k, t]) => `<button type="button" data-f="aba" data-k="${k}" aria-pressed="${E.aba === k}">${t}</button>`).join("")}</div>` : ""}${E.aba === "receb" && geral() ? vReceb() : vChat()}`;
    cx.querySelectorAll("[data-r]").forEach((t) => { t.value = resp[t.dataset.r] || ""; });
    if ($("#aj-t")) { if (tx) { $("#aj-t").value = tx; cresce($("#aj-t")); } if (foco) $("#aj-t").focus({ preventScroll: true }); }
    const l = $(".aj-l"); if (parado) l.scrollTop = y; else if (E.aba === "chat") { const eu = [...cx.querySelectorAll(".aj-eu")].pop(); l.scrollTop = eu && E.lista[E.lista.length - 1].agora ? eu.offsetTop - l.offsetTop - 10 : l.scrollHeight; }
  }
  const cresce = (t) => { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 2, 150) + "px"; };
  function avisa(t) { const e = $("#aj-av"); if (e) { e.textContent = t; e.scrollIntoView({ block: "nearest" }); } }

  /* Abre a tela da resposta e destaca o lugar. Só toca em abas, nunca em botão que muda dados. */
  async function leva(g) {
    cx.close(); if (location.hash !== "#" + g.ir) location.hash = g.ir;
    const acha = async (s) => { for (let i = 0; i < 80; i++) { const q = document.querySelector("iframe.moldura"); let d = document; if (q) try { d = q.contentDocument || document; } catch (e) {} const x = document.querySelector("#app .espera") ? null : [...d.querySelectorAll(s === "AREA" ? (conta().area ? `.abox[data-area="${conta().area}"]` : ".abox") : s)].find((e) => e.getClientRects().length); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } return null; };
    await new Promise((r) => setTimeout(r, 60));
    for (const s of g.toca || []) { const x = await acha(s); if (!x) return; x.click(); await new Promise((r) => setTimeout(r, 120)); }
    if (!g.mostra) return; const x = await acha(g.mostra); if (!x || location.hash !== "#" + g.ir) return;
    x.scrollIntoView({ block: "center" }); const a = [x.style.outline, x.style.outlineOffset]; x.style.outline = "3px solid #fff"; x.style.outlineOffset = "4px"; setTimeout(() => { [x.style.outline, x.style.outlineOffset] = a; }, 4500);
  }
  async function copia(t, b, ok) { const v = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = ok; } catch (e) { b.textContent = "Não deu para copiar aqui"; } setTimeout(() => { b.textContent = v; }, 2500); }
  const acoes = {
    fecha() { cx.close(); },
    aba(d) { E.aba = d.k; desenha(); if (d.k === "receb") carrega().then(() => desenha(true)); },
    modo(d) { E.modo = d.k; desenha(true); $("#aj-t").focus(); },
    pergunta(d) { pergunta(d.g); },
    escolhe(d, m) { m.opcoes = null; m.guia = d.g; guarda(m, false); desenha(); },
    nenhuma(d, m) { m.opcoes = null; m.pediu = true; m.situacao = "aberta"; guarda(m, true); desenha(); },
    resolveu(d, m) { m.fim = true; desenha(); },
    eraduvida(d, m) { m.palpite = false; const l = procura(m.texto); const n = { id: uuid(), tipo: "duvida", texto: m.texto, tela: m.tela, criada_em: m.criada_em, agora: true }; E.lista.push(n); if (l.length) { n.opcoes = l.slice(0, 3).map((x) => x.g.id); n.situacao = "guia"; guarda(n, false); } else { n.situacao = "aberta"; guarda(n, true); } desenha(); },
    leva(d, m) { leva(porId[m.guia]); },
    copia(d, m, b) { copia(location.origin + location.pathname + porId[m.guia].copia, b, "Link copiado"); },
    filtro(d) { E.filtro = d.k; desenha(); },
    copialista(d, m, b) { const l = E.receb.filter((x) => x.tipo === "sugestao" && ["aberta", "vai_fazer"].includes(x.situacao)); copia("Sugestões da equipe para a próxima atualização da plataforma:\n\n" + l.map((x, i) => `${i + 1}. ${x.texto}\n   (${x.cargo || "equipe"}${TELAS[x.tela] ? ", em " + TELAS[x.tela] : ""}, ${quando(x.criada_em)}, ${SIT[x.situacao].toLowerCase()})`).join("\n\n"), b, "Copiado. Cole na conversa com o Claude"); },
    async situa(d, m, b) {
      const x = E.receb.find((y) => y.id === d.m), r = cx.querySelector(`[data-r="${d.m}"]`).value.trim(); if (d.k === "respondida" && !r) return avisaEm(b, "Escreva a resposta primeiro.");
      b.disabled = true;
      try { await P.rpc("ajuda_responde", { p_id: x.id, p_situacao: d.k, p_resposta: r }); x.situacao = d.k; if (r) x.resposta = r; const meu = E.lista.find((y) => y.id === x.id); if (meu) { meu.situacao = d.k; if (r) meu.resposta = r; } conta1(); desenha(true); avisa(`${{ vai_fazer: "Foi para Vamos fazer", feita: "Marcada como pronta", respondida: "Resposta enviada" }[d.k]}. ${x.nome.split(" ")[0]} vê quando abrir a Ajuda.`); }
      catch (e) { console.error(e); b.disabled = false; avisaEm(b, e.rede ? "Sem conexão. Tente de novo." : "Não salvou. Tente de novo."); }
    }
  };
  function avisaEm(b, t) { let e = b.parentNode.querySelector(".aj-n"); if (!e) { e = document.createElement("p"); e.className = "aj-n"; e.setAttribute("role", "status"); b.parentNode.append(e); } e.textContent = t; }
  cx.addEventListener("click", (ev) => {
    ev.stopPropagation(); /* os cliques da ajuda não chegam aos botões da página */
    if (ev.target === cx) { const r = cx.getBoundingClientRect(); if (ev.clientX && ev.clientX < r.left) cx.close(); return; }
    const b = ev.target.closest("[data-f]"); if (b) acoes[b.dataset.f](b.dataset, E.lista.find((x) => x.id === b.dataset.m), b);
  });
  function manda() { const t = $("#aj-t"), v = t.value; if (v.trim().length < 2) return t.focus(); t.value = ""; escreve(v); $("#aj-t").focus({ preventScroll: true }); }
  cx.addEventListener("submit", (ev) => { ev.preventDefault(); manda(); });
  cx.addEventListener("input", (ev) => { ev.stopPropagation(); if (ev.target.id === "aj-t") cresce(ev.target); });
  cx.addEventListener("keydown", (ev) => { if (ev.key !== "Escape") ev.stopPropagation(); if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && ev.target.id === "aj-t") { ev.preventDefault(); manda(); } });
  bt.addEventListener("click", async (ev) => {
    ev.stopPropagation(); if (E.dono !== conta().id) { E.dono = conta().id; E.lista = []; E.receb = null; E.aba = "chat"; }
    E.lista = E.lista.filter((m) => !m.fala); if (geral() && E.receb && E.receb.some((m) => m.situacao === "aberta")) { E.aba = "receb"; E.filtro = "aberta"; }
    desenha(); cx.showModal(); await carrega(); if (!cx.open) return; desenha();
    if (E.lista.some((m) => m.vista === false)) P.rpc("ajuda_vi").then(() => { E.lista.forEach((m) => { m.vista = true; }); conta1(); }, () => {});
  });

  /* O botão fica no canto de baixo, à direita, só nas telas da equipe, depois de entrar. Nunca no início nem em página pública. */
  const nav = document.getElementById("nav-eq"), app = document.getElementById("app"); if (!nav || !app) return;
  document.head.append(st); document.body.append(bt, cx);
  let visto = "";
  /* Sobra no fim de cada tela, para o botão nunca tampar a última linha nem os avisos. */
  function folga() {
    const q = app.querySelector("iframe.moldura"); if (!q || bt.hidden) return;
    const poe = () => { try { const d = q.contentDocument; if (!d || !d.head || d.getElementById("aj-folga")) return; const e = d.createElement("style"); e.id = "aj-folga"; e.textContent = "body{padding-bottom:calc(92px + var(--aj-pe,0px))!important}.d-body{padding-bottom:96px!important}.toast-box,#toast{bottom:84px!important}"; d.head.append(e); } catch (e) { /* página ainda abrindo */ } };
    poe(); if (!q.dataset.aj) { q.dataset.aj = "1"; q.addEventListener("load", poe); }
  }
  function mostra() {
    const v = !!conta().id && !nav.hidden; bt.hidden = !v; document.body.classList.toggle("com-aj", v); if (!v && cx.open) cx.close();
    if (!v) { visto = ""; return; } folga(); if (visto !== conta().id) { visto = conta().id; carrega(); }
  }
  new MutationObserver(mostra).observe(nav, { attributes: true, childList: true }); new MutationObserver(mostra).observe(app, { childList: true }); mostra();
  addEventListener("online", () => { if (visto) sobe(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && visto && !cx.open) carrega(); });
  window.AJUDA = { procura, GUIA }; /* para os testes */
})();
