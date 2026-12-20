-- =============================================================
-- Banco de dados da pré-inscrição de servos (Supabase / Postgres)
-- Cole tudo no "SQL Editor" do seu projeto Supabase e clique em RUN.
-- =============================================================

-- 1) Tabela das pré-inscrições
create table if not exists public.inscricoes (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  nome                  text not null check (char_length(nome) between 3 and 160),
  numero_legendario     text not null check (char_length(numero_legendario) between 1 and 20),
  whatsapp              text not null check (char_length(whatsapp) between 8 and 25),
  nascimento            date not null,
  area_1                text not null,
  area_2                text not null check (area_2 <> area_1),
  titulo_ministerial    text,   -- quando escolhe DOC: Apóstolo, Bispo, Evangelista ou Pastor
  area_saude            text,   -- quando escolhe Hakunas: Médico, Enfermeiro, Dentista...
  tops_servidos         text not null check (tops_servidos in ('nunca','1-2','3-4','5+')),
  historico_areas       jsonb not null default '{}'::jsonb,  -- { "seguranca": 2, "eventos": 1 }
  train_day             boolean not null,
  top_service_global    boolean not null,
  levando_participante  boolean not null default false,
  participantes         text[] not null default '{}',
  igreja                text not null check (char_length(igreja) <= 200),
  pastor                text not null check (char_length(pastor) <= 160),
  esposa_ou_mae         text not null check (char_length(esposa_ou_mae) <= 160),
  telefone_pastor       text not null check (char_length(telefone_pastor) between 8 and 25),
  telefone_esposa_ou_mae text not null check (char_length(telefone_esposa_ou_mae) between 8 and 25),
  -- campos da coordenação
  status                text not null default 'pendente' check (status in ('pendente','selecionado')),
  area_selecionada      text,
  selecionado_por       text,
  selecionado_em        timestamptz,
  docs                  jsonb not null default '{}'::jsonb,
  observacoes           text
);

-- (se a tabela já existia antes desta versão)
alter table public.inscricoes add column if not exists historico_areas jsonb not null default '{}'::jsonb;
alter table public.inscricoes add column if not exists telefone_pastor text;
alter table public.inscricoes add column if not exists titulo_ministerial text;
alter table public.inscricoes add column if not exists area_saude text;
alter table public.inscricoes add column if not exists telefone_esposa_ou_mae text;

-- Os telefones do pastor e da esposa/mãe não podem ser iguais ao do inscrito (nem entre si)
create or replace function public.so_digitos(t text) returns text language sql immutable as $$ select regexp_replace(coalesce(t,''), '\D', '', 'g') $$;
alter table public.inscricoes drop constraint if exists telefones_diferentes;
alter table public.inscricoes add constraint telefones_diferentes check (
  public.so_digitos(telefone_pastor) <> public.so_digitos(whatsapp)
  and public.so_digitos(telefone_esposa_ou_mae) <> public.so_digitos(whatsapp)
  and public.so_digitos(telefone_pastor) <> public.so_digitos(telefone_esposa_ou_mae)
);

-- 2) Lista de coordenadores com acesso ao painel (por e-mail)
create table if not exists public.coordenadores (
  email    text primary key check (email = lower(email)),
  nome     text,
  telefone text   -- só dígitos, com DDD: permite entrar digitando o celular
);
alter table public.coordenadores add column if not exists nome text;
alter table public.coordenadores add column if not exists telefone text;

-- Função que diz se quem está logado é coordenador
create or replace function public.is_coordenador()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.coordenadores c
    where lower(c.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 3) Segurança (RLS): o público só ENVIA; só coordenadores LEEM e EDITAM
alter table public.inscricoes   enable row level security;
alter table public.coordenadores enable row level security;

drop policy if exists "publico envia pre-inscricao" on public.inscricoes;
create policy "publico envia pre-inscricao" on public.inscricoes
  for insert to anon, authenticated
  with check (status = 'pendente' and area_selecionada is null and selecionado_por is null
              and docs = '{}'::jsonb and observacoes is null);

drop policy if exists "coordenador le" on public.inscricoes;
create policy "coordenador le" on public.inscricoes
  for select to authenticated using (public.is_coordenador());

drop policy if exists "coordenador edita" on public.inscricoes;
create policy "coordenador edita" on public.inscricoes
  for update to authenticated using (public.is_coordenador()) with check (public.is_coordenador());

drop policy if exists "coordenador exclui" on public.inscricoes;
create policy "coordenador exclui" on public.inscricoes
  for delete to authenticated using (public.is_coordenador());

drop policy if exists "coordenador ve lista" on public.coordenadores;
create policy "coordenador ve lista" on public.coordenadores
  for select to authenticated using (public.is_coordenador());

-- Histórico: quem entrou no painel e quem alterou o quê
create table if not exists public.historico (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  quem         text not null,
  acao         text not null,
  inscricao_id uuid,
  inscrito     text,
  detalhe      text
);
alter table public.historico enable row level security;
drop policy if exists "coordenador le historico" on public.historico;
create policy "coordenador le historico" on public.historico for select to authenticated using (public.is_coordenador());
drop policy if exists "coordenador registra historico" on public.historico;
create policy "coordenador registra historico" on public.historico for insert to authenticated with check (public.is_coordenador());

-- 4) Tempo real: o painel recebe cada nova inscrição/seleção na hora
do $$ begin
  alter publication supabase_realtime add table public.inscricoes;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.historico;
exception when duplicate_object then null; end $$;

-- 5) Libere a conta única do painel (o mesmo e-mail que está em PAINEL_EMAIL no config.js)
insert into public.coordenadores (email, nome) values ('painel@coordenacao-top.app', 'Coordenação')
on conflict (email) do nothing;

-- 6) Permissões da API (garante o acesso mesmo se o projeto foi criado sem
--    "Grant API access to new tables automatically"). Quem pode ver o quê
--    continua decidido pelas regras de segurança (RLS) acima.
grant usage on schema public to anon, authenticated;
grant insert on public.inscricoes to anon;
grant select, insert, update, delete on public.inscricoes to authenticated;
grant select on public.coordenadores to authenticated;
grant select, insert on public.historico to authenticated;
grant usage, select on sequence public.historico_id_seq to authenticated;
grant execute on function public.is_coordenador() to anon, authenticated;

-- 7) Bloqueio de inscrições duplicadas (o mesmo conteúdo de supabase-cpf.sql)

-- Função que confere se um CPF é válido (dígitos verificadores)
create or replace function public.cpf_valido(t text) returns boolean
language plpgsql immutable as $$
declare d text := public.so_digitos(t); s int; r int; i int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  for k in 9..10 loop
    s := 0;
    for i in 1..k loop s := s + substr(d, i, 1)::int * (k + 2 - i); end loop;
    r := (s * 10) % 11; if r = 10 then r := 0; end if;
    if r <> substr(d, k + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;

-- Coluna do CPF (inscrições antigas ficam sem CPF)
alter table public.inscricoes add column if not exists cpf text;
alter table public.inscricoes drop constraint if exists cpf_formato;
alter table public.inscricoes add constraint cpf_formato check (cpf is null or public.cpf_valido(cpf));

-- O mesmo CPF não pode se inscrever duas vezes (vale para o banco, não só para o site)
create unique index if not exists inscricoes_cpf_unico on public.inscricoes (public.so_digitos(cpf)) where cpf is not null;

-- O mesmo WhatsApp também não (se já houver números repetidos, este passo é pulado e avisa)
do $$ begin
  create unique index if not exists inscricoes_whatsapp_unico on public.inscricoes (public.so_digitos(whatsapp));
exception when unique_violation then
  raise notice 'Já existem WhatsApps repetidos; o bloqueio por WhatsApp não foi criado. Exclua os repetidos no painel e rode de novo.';
end $$;

-- Novas inscrições precisam do CPF
drop policy if exists "publico envia pre-inscricao" on public.inscricoes;
create policy "publico envia pre-inscricao" on public.inscricoes
  for insert to anon, authenticated
  with check (cpf is not null and status = 'pendente' and area_selecionada is null and selecionado_por is null
              and docs = '{}'::jsonb and observacoes is null);

-- O formulário pergunta, logo no 1º passo, se o CPF/WhatsApp já está inscrito.
-- Responde só 'cpf', 'whatsapp' ou nada; não mostra dados de ninguém.
create or replace function public.ja_inscrito(p_cpf text, p_whatsapp text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from inscricoes where cpf is not null and so_digitos(cpf) = so_digitos(p_cpf)) then 'cpf'
    when length(so_digitos(p_whatsapp)) >= 10 and exists (select 1 from inscricoes where so_digitos(whatsapp) = so_digitos(p_whatsapp)) then 'whatsapp'
  end
$$;
grant execute on function public.ja_inscrito(text, text) to anon, authenticated;
grant execute on function public.cpf_valido(text) to anon, authenticated;
grant execute on function public.so_digitos(text) to anon, authenticated;

notify pgrst, 'reload schema';
