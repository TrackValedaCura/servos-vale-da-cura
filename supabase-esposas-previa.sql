-- Pré-cadastro das esposas: quem a coordenação já conhece por planilha, antes de ela fazer a pré-inscrição.
-- Rodar depois de supabase-legendarios.sql e antes de supabase-esposas.sql. Só acrescenta.
-- Ninguém abre esta tabela direto: só as funções do painel das esposas. Os dados entram pelo conector.
-- Nenhum dado pessoal pode ficar neste arquivo, que é público.
create table if not exists public.esposas_previa (
  id            uuid primary key default gen_random_uuid(),
  chave         text not null unique,                       -- nome do marido (ou o dela, nas voluntárias) sem acento: carregar de novo não duplica
  nome          text check (char_length(nome) between 2 and 120),       -- vazio: a planilha não trouxe um nome que sirva
  whatsapp      text check (whatsapp ~ '^\d{10,11}$'),
  marido_nome   text check (char_length(marido_nome) between 2 and 120),
  marido_telefone text,
  marido_numero text check (marido_numero ~ '^\d{1,10}$'),  -- vazio: não está no banco de legendários
  conferir      text check (char_length(conferir) <= 300),  -- vazio: nada a conferir
  original      text,                                       -- como veio na planilha, quando há algo a conferir
  origem        text not null,
  servicos      jsonb not null default '[]' check (jsonb_typeof(servicos) = 'array'),   -- [{ top, area }]: onde já serviu
  voluntaria    jsonb not null default '[]' check (jsonb_typeof(voluntaria) = 'array'), -- inscrição de voluntária por TOP: [{ top, area_1, area_2, ja_serviu, tops, igreja, serve_igreja, dias, turnos, obs }]. É a área que ela PEDIU
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz, atualizado_por text
);
create index if not exists esposas_previa_whatsapp on public.esposas_previa (whatsapp);
create index if not exists esposas_previa_marido on public.esposas_previa (marido_numero);
alter table public.esposas_previa enable row level security;
revoke all on public.esposas_previa from public, anon, authenticated;
