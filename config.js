/* =============================================================
   CONFIGURAÇÃO DO SITE — edite só este arquivo
   =============================================================
   1. Crie um projeto grátis em https://supabase.com
   2. Rode o arquivo supabase.sql no "SQL Editor" do projeto
   3. Em Project Settings > API, copie "Project URL" e a chave "anon public"
      e cole abaixo.
   Enquanto SUPABASE_URL estiver vazio, o site roda em MODO DEMONSTRAÇÃO
   (os dados ficam só no navegador de quem está testando).
   ============================================================= */

window.APP_CONFIG = {
  SUPABASE_URL: "https://opzcyihkgrvknjnugppk.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_eEVB2-WsV2QbPORROtUpiQ_D1lPlFo-",

  // Conta única do painel: todos os coordenadores entram com o MESMO código.
  // Crie no Supabase um usuário com este e-mail e use o código como senha.
  PAINEL_EMAIL: "painel@coordenacao-top.app",

  // Textos do evento. Com o banco configurado, valem os do painel (botão "Inscrições");
  // estes só aparecem se o banco não responder.
  EVENTO_NOME: "TOP 2034 · Track Vale da Cura",
  EVENTO_DATA: "25 a 28 de março · Boa Vista/RR",
  EVENTO_EDICAO: "Pré-inscrição de servos",

  // Prazo: agora é definido no painel (botão "Inscrições") e fica no banco.
  // Este campo só vale no modo demonstração.
  PRAZO_INSCRICAO: "",

  // Primeiro dia do TOP: é o Dia 1 do cronograma
  TOP_INICIO: "2027-03-25",

  // Áreas de serviço (aparecem em ordem alfabética)
  AREAS: [
    { id: "adm",         nome: "ADM",          desc: "Administração" },
    { id: "comunicacao", nome: "Comunicação",  desc: "Rádio e GPS" },
    { id: "doc",         nome: "DOC",          desc: "Apóstolos, evangelistas, bispos e pastores" },
    { id: "eventos",     nome: "Eventos",      desc: "Sussurro do Espírito Santo" },
    { id: "hakunas",     nome: "Hakunas",      desc: "Equipe médica e primeiros socorros" },
    { id: "logistica",   nome: "Logística",    desc: "Estrutura, transporte e materiais" },
    { id: "louvor",      nome: "Louvor",       desc: "Música e adoração" },
    { id: "midia",       nome: "Mídias",       desc: "Câmera, filmagem e fotos" },
    { id: "qap",         nome: "QAP",          desc: "Suporte e logística na cidade" },
    { id: "seguranca",   nome: "Segurança",    desc: "Proteção e trilha" }
  ]
};

/* Acesso com prazo: quando vence, o que ficou guardado neste aparelho é apagado em qualquer página, também sem internet. */
(function () {
  try {
    const a = JSON.parse(localStorage.getItem("top_conta") || "null");
    if (a && a.vence && new Date(a.vence) <= new Date()) ["top_conta", "top_pode", "top_id", "top_baixadas", "top_cronograma", "top_copia_controle", "top_copia_selecao"].forEach((k) => localStorage.removeItem(k));
  } catch (e) { /* sem armazenamento */ }
})();
