-- Plataforma do TOP: acessos por pessoa, triagem, controle do ADM e cronograma.
-- Só acrescenta tabelas e funções. Nada do que já existe é alterado ou apagado.
-- Nenhum dado pessoal, senha ou conteúdo do cronograma fica neste arquivo.

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated, anon;

/* ---------- Quem pode entrar ---------- */
create table if not exists public.acessos (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null check (char_length(nome) between 2 and 120),
  email     text unique check (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  numero    text unique check (numero ~ '^\d{1,10}$'),
  doc_hash  text,                              -- data de nascimento, nunca em texto
  pode      text[] not null default '{}' check (pode <@ array['selecao','santificacao','triagem','decide','controle','cronograma','acessos']),
  ativo     boolean not null default true,
  criado_em timestamptz not null default now(),
  check ((email is not null) <> (numero is not null and doc_hash is not null))
);
-- Acesso com prazo: depois desta hora a pessoa não entra mais e quem está dentro sai. Vazio = sem prazo.
alter table public.acessos add column if not exists vence timestamptz;
-- Só ver: abre tudo o que estiver em 'pode' e não grava nada. Quem garante são os gatilhos de supabase-so-ver.sql, não a tela.
alter table public.acessos add column if not exists so_ver boolean not null default false;
alter table public.acessos add column if not exists cargo text check (char_length(cargo) between 2 and 60); -- aparece nas boas-vindas
-- Cada entrada vale só para o aparelho em que a pessoa entrou (sessão do login) e por 12 horas.
create table if not exists privado.sessoes (
  sessao    text primary key,
  acesso_id uuid not null references public.acessos(id) on delete cascade,
  expira    timestamptz not null
);
create table if not exists privado.tentativas (
  id     bigint generated always as identity primary key,
  chave  text not null,
  quando timestamptz not null default now()
);
create index if not exists tentativas_chave on privado.tentativas (chave, quando);

create or replace function privado.bloqueado(p_chave text, p_max int) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) >= p_max from privado.tentativas where chave = p_chave and quando > now() - interval '15 minutes'
$$;
create or replace function privado.origem() returns text language sql stable set search_path = '' as $$
  select 'ip:' || coalesce(split_part(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ',', 1), '?')
$$;

create or replace function privado.acesso_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.id from public.acessos a where a.ativo and a.email = lower(auth.jwt() ->> 'email')),
    (select a.id from privado.sessoes s join public.acessos a on a.id = s.acesso_id
      where a.ativo and (a.vence is null or a.vence > now()) and s.expira > now() and s.sessao = auth.jwt() ->> 'session_id'))
$$;
create or replace function privado.so_ver() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select so_ver from public.acessos where id = privado.acesso_id()), false)
$$;
-- Para o que os gatilhos não cobrem: as tabelas da própria entrada.
create or replace function privado.exige_mudar() returns void language plpgsql stable security definer set search_path = '' as $$
begin if privado.so_ver() then raise exception 'Seu acesso é só para ver. Nada foi alterado.' using errcode = 'P0001'; end if; end $$;
create or replace function privado.pode(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.acessos where id = privado.acesso_id() and p = any (pode))
$$;
-- Vale como coordenador quem entrou pelo número e tem a seleção liberada. O e-mail único do painel atual continua valendo.
create or replace function public.is_coordenador() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coordenadores c where lower(c.email) = lower(coalesce(auth.jwt() ->> 'email', ''))) or privado.pode('selecao')
$$;
create or replace function privado.eu() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nome from public.acessos where id = privado.acesso_id()), 'Coordenação')
$$;
create or replace function privado.exige(p text) returns void language plpgsql stable set search_path = '' as $$
begin if not privado.pode(p) then raise exception 'Sem permissão' using errcode = '42501'; end if; end $$;

-- Área que a pessoa coordena: a seleção já abre nela.
alter table public.acessos add column if not exists area text check (area ~ '^[a-z_]{2,30}$');
alter table public.acessos enable row level security;
revoke all on public.acessos from anon, authenticated;

create or replace function public.meu_acesso() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('coordenacao', public.is_coordenador(), 'id', privado.acesso_id(), 'nome', privado.eu(),
    'email', (select email from public.acessos where id = privado.acesso_id()), 'area', (select area from public.acessos where id = privado.acesso_id()),
    'cargo', (select cargo from public.acessos where id = privado.acesso_id()), 'vence', (select vence from public.acessos where id = privado.acesso_id()), 'so_ver', privado.so_ver(),
    'pode', coalesce((select json_agg(p) from public.acessos, unnest(pode) p where id = privado.acesso_id() and privado.pode(p)), '[]'::json))
$$;

/* ---------- Aparelhos da equipe ----------
   Cada navegador guarda uma chave sorteada; aqui fica só o hash dela. Com a trava ligada, aparelho novo espera o ok do coordenador
   do movimento, mesmo com número e data certos. O fuso do aparelho mostra se ele está fora daqui. O IP não é guardado: na mesma
   conexão ele aparece ora em Boa Vista, ora em São Paulo (Starlink, iCloud), e barraria gente certa. */
create table if not exists privado.aparelhos (
  id          uuid primary key default gen_random_uuid(),
  acesso_id   uuid not null references public.acessos(id) on delete cascade,
  hash        text not null,
  nome        text not null default 'Aparelho' check (char_length(nome) <= 60),
  situacao    text not null default 'novo' check (situacao in ('novo','liberado','recusado')),
  codigo      text not null default lpad((('x' || encode(extensions.gen_random_bytes(3), 'hex'))::bit(24)::int % 10000)::text, 4, '0'),
  criado_em   timestamptz not null default now(),
  visto_em    timestamptz not null default now(),
  fuso        text check (char_length(fuso) <= 60),
  unique (acesso_id, hash)
);
-- Entradas feitas de fora do fuso daqui. Some depois de 60 dias.
create table if not exists privado.entradas_fora (
  id bigint generated always as identity primary key, aparelho_id uuid not null references privado.aparelhos(id) on delete cascade,
  quando timestamptz not null default now(), fuso text not null, entrou boolean not null
);
create table if not exists privado.seguranca (
  id int primary key default 1 check (id = 1), trava boolean not null default false, reserva_hash text
);
-- Código da equipe: o mesmo para todos. Só o hash fica no banco, gravado à parte; nunca escrever o código neste repositório. Vazio = não pede.
alter table privado.seguranca add column if not exists codigo_hash text;
insert into privado.seguranca (id) values (1) on conflict do nothing;
alter table privado.sessoes add column if not exists aparelho_id uuid references privado.aparelhos(id) on delete cascade;
-- Roraima e Amazonas usam o mesmo horário, e muito celular daqui vem marcado como Manaus.
create or replace function privado.fora(p_fuso text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_fuso, '') not in ('', 'America/Boa_Vista', 'America/Manaus')
$$;

-- Uma entrada só para toda a equipe: número de legendário, data de nascimento e o código da equipe. A sessão do aparelho não vale nada antes disso.
drop function if exists public.abrir_area(text, text, text);
drop function if exists public.entrar(text, text);
drop function if exists public.entrar(text, text, text, text, text, text);
create or replace function public.entrar(p_numero text, p_doc text, p_aparelho text default null, p_nome text default null, p_fuso text default null, p_reserva text default null, p_codigo text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare a public.acessos; ap privado.aparelhos; g privado.seguranca; n text := public.so_digitos(p_numero); d text := public.so_digitos(p_doc); s text := auth.jwt() ->> 'session_id';
  r text := upper(regexp_replace(coalesce(p_reserva, ''), '[^A-Za-z0-9]', '', 'g')); c text := regexp_replace(lower(coalesce(p_codigo, '')), '[^a-z0-9]', '', 'g'); entra boolean;
begin
  if s is null then return json_build_object('status', 'sem_login'); end if;
  if privado.bloqueado('num:' || n, 5) or privado.bloqueado('ses:' || s, 5) or privado.bloqueado(privado.origem() || ':equipe', 20) then return json_build_object('status', 'bloqueado'); end if;
  select * into g from privado.seguranca where id = 1;
  if g.codigo_hash is not null and c = '' then return json_build_object('status', 'codigo_falta'); end if;
  select * into a from public.acessos where numero = n and ativo;
  -- a resposta não diz qual dos três está errado
  if a.id is null or length(d) <> 8 or a.doc_hash <> extensions.crypt(d, a.doc_hash) or g.codigo_hash <> extensions.crypt(c, g.codigo_hash) then
    insert into privado.tentativas (chave) values ('num:' || n), ('ses:' || s), (privado.origem() || ':equipe');
    return json_build_object('status', 'nao_autorizado');
  end if;
  if a.vence <= now() then return json_build_object('status', 'vencido'); end if;
  if length(p_aparelho) between 32 and 100 then
    insert into privado.aparelhos as x (acesso_id, hash, nome, fuso) values (a.id, encode(extensions.digest(p_aparelho, 'sha256'), 'hex'), coalesce(nullif(left(trim(p_nome), 60), ''), 'Aparelho'), left(p_fuso, 60))
      on conflict (acesso_id, hash) do update set visto_em = now(), nome = excluded.nome, fuso = excluded.fuso returning * into ap;
    -- quem fica tentando com aparelhos descartáveis não enche a lista
    delete from privado.aparelhos where acesso_id = a.id and situacao = 'novo' and id not in (select id from privado.aparelhos where acesso_id = a.id and situacao = 'novo' order by visto_em desc limit 10);
  end if;
  -- Código de reserva: só do coordenador do movimento, para quando perder ou trocar todos os aparelhos.
  if r <> '' and 'acessos' = any (a.pode) and not a.so_ver and ap.id is not null and ap.situacao <> 'liberado' then
    if g.reserva_hash is null or g.reserva_hash <> encode(extensions.digest(r, 'sha256'), 'hex') then
      insert into privado.tentativas (chave) values ('num:' || n), ('ses:' || s), (privado.origem() || ':equipe');
      return json_build_object('status', 'reserva_errada', 'codigo', ap.codigo);
    end if;
    update privado.aparelhos set situacao = 'liberado' where id = ap.id; ap.situacao := 'liberado';
    update privado.seguranca set reserva_hash = null where id = 1; -- vale uma vez só
  end if;
  entra := coalesce(ap.situacao, 'novo') = 'liberado' or not g.trava and coalesce(ap.situacao, 'novo') = 'novo';
  if ap.id is not null and privado.fora(ap.fuso) then insert into privado.entradas_fora (aparelho_id, fuso, entrou) values (ap.id, ap.fuso, entra); end if;
  delete from privado.entradas_fora where quando < now() - interval '60 days';
  if not entra then
    delete from privado.sessoes where sessao = s;
    return json_build_object('status', case when ap.id is null then 'atualize' when ap.situacao = 'recusado' then 'aparelho_recusado' else 'aparelho_novo' end, 'codigo', ap.codigo, 'aparelho', ap.nome, 'geral', 'acessos' = any (a.pode));
  end if;
  delete from privado.sessoes where expira < now();
  insert into privado.sessoes (sessao, acesso_id, expira, aparelho_id) values (s, a.id, least(a.vence, now() + case when a.pode <@ array['controle'] then interval '7 days' else interval '12 hours' end), ap.id) -- o ADM passa o TOP inteiro na mata
    on conflict (sessao) do update set acesso_id = excluded.acesso_id, expira = excluded.expira, aparelho_id = excluded.aparelho_id;
  delete from privado.tentativas where chave in ('num:' || n, 'ses:' || s);
  return json_build_object('status', 'ok', 'nome', a.nome, 'pode', a.pode);
end $$;

create or replace function privado.este_aparelho() returns uuid language sql stable security definer set search_path = '' as $$
  select aparelho_id from privado.sessoes where sessao = auth.jwt() ->> 'session_id' and expira > now()
$$;
create or replace function public.aparelhos_lista() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exige('acessos');
  return json_build_object('trava', (select trava from privado.seguranca), 'reserva', (select reserva_hash is not null from privado.seguranca), 'este', privado.este_aparelho(),
    'lista', (select coalesce(json_agg(json_build_object('id', p.id, 'acesso', a.id, 'pessoa', a.nome, 'cargo', a.cargo, 'nome', p.nome, 'situacao', p.situacao, 'codigo', p.codigo,
        'criado', p.criado_em, 'visto', p.visto_em, 'fuso', p.fuso, 'fora', privado.fora(p.fuso),
        'outros', (select count(*) from privado.aparelhos o where o.acesso_id = a.id and o.situacao = 'liberado' and o.id <> p.id),
        'viagens', (select coalesce(json_agg(json_build_object('quando', v.quando, 'fuso', v.fuso, 'entrou', v.entrou) order by v.quando desc), '[]') from (select * from privado.entradas_fora e where e.aparelho_id = p.id order by e.quando desc limit 3) v)
      ) order by p.visto_em desc), '[]') from privado.aparelhos p join public.acessos a on a.id = p.acesso_id and a.ativo));
end $$;
-- Quantos aparelhos esperam resposta: aparece no menu só do coordenador do movimento.
create or replace function public.aparelhos_espera() returns int
language sql stable security definer set search_path = '' as $$
  select case when privado.pode('acessos') then (select count(*)::int from privado.aparelhos p join public.acessos a on a.id = p.acesso_id and a.ativo where p.situacao = 'novo') else 0 end
$$;
create or replace function public.aparelho_decide(p_id uuid, p_sim boolean) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige_mudar(); perform privado.exige('acessos');
  if not p_sim and p_id = privado.este_aparelho() then return json_build_object('status', 'este'); end if;
  update privado.aparelhos set situacao = case when p_sim then 'liberado' else 'recusado' end where id = p_id;
  if not found then return json_build_object('status', 'nao_encontrado'); end if;
  if not p_sim then delete from privado.sessoes where aparelho_id = p_id; end if; -- sai na hora
  return json_build_object('status', 'ok');
end $$;
create or replace function public.aparelhos_reserva() returns json
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  perform privado.exige_mudar(); perform privado.exige('acessos');
  if not exists (select 1 from privado.aparelhos where id = privado.este_aparelho() and situacao = 'liberado') then return json_build_object('status', 'sem_aparelho'); end if;
  c := upper(encode(extensions.gen_random_bytes(6), 'hex'));
  update privado.seguranca set reserva_hash = encode(extensions.digest(c, 'sha256'), 'hex') where id = 1;
  return json_build_object('status', 'ok', 'codigo', substr(c, 1, 4) || '-' || substr(c, 5, 4) || '-' || substr(c, 9, 4));
end $$;
-- Ligar libera o aparelho de quem liga e tira da plataforma quem está em aparelho ainda não liberado.
create or replace function public.aparelhos_trava(p_sim boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare e uuid := privado.este_aparelho(); r json;
begin
  perform privado.exige_mudar(); perform privado.exige('acessos');
  if p_sim then
    if e is null then return json_build_object('status', 'sem_aparelho'); end if;
    update privado.aparelhos set situacao = 'liberado' where id = e;
    r := public.aparelhos_reserva();
    delete from privado.sessoes s where not exists (select 1 from privado.aparelhos p where p.id = s.aparelho_id and p.situacao = 'liberado');
  end if;
  update privado.seguranca set trava = p_sim where id = 1;
  return json_build_object('status', 'ok', 'codigo', r ->> 'codigo');
end $$;

create or replace function public.fechar_area() returns void
language sql security definer set search_path = '' as $$ delete from privado.sessoes where sessao = auth.jwt() ->> 'session_id' $$;

create or replace function public.acessos_lista() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exige('acessos');
  return (select coalesce(json_agg(json_build_object('id', id, 'nome', nome, 'email', email, 'numero', numero, 'area', area, 'cargo', cargo, 'pode', pode, 'vence', vence, 'so_ver', so_ver) order by criado_em), '[]') from public.acessos where ativo);
end $$;
drop function if exists public.acesso_salvar(uuid, text, text, text, text, text[]);
drop function if exists public.acesso_salvar(uuid, text, text, text, text, text[], text);
drop function if exists public.acesso_salvar(uuid, text, text, text, text, text[], text, text);
create or replace function public.acesso_salvar(p_id uuid, p_nome text, p_email text, p_numero text, p_doc text, p_pode text[], p_area text default null, p_cargo text default null, p_dias int default null) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := public.so_digitos(p_doc); novo uuid;
begin
  perform privado.exige('acessos');
  if p_pode && array['acessos','santificacao','cronograma'] then return json_build_object('status', 'so_coordenador_geral'); end if;
  if p_id is not null then
    update public.acessos set nome = coalesce(nullif(trim(p_nome), ''), nome), pode = p_pode, area = coalesce(p_area, area), cargo = coalesce(nullif(trim(p_cargo), ''), cargo)
      where id = p_id and not ('acessos' = any (pode)) returning id into novo;
    return json_build_object('status', case when novo is null then 'nao_encontrado' else 'ok' end, 'id', novo);
  end if;
  if p_email is null and length(d) <> 8 then return json_build_object('status', 'documento_invalido'); end if;
  if p_dias not between 1 and 365 then return json_build_object('status', 'dados_invalidos'); end if;
  insert into public.acessos (vence, nome, area, cargo, email, numero, doc_hash, pode) values (now() + make_interval(days => p_dias), trim(p_nome), nullif(p_area, ''), nullif(trim(p_cargo), ''), lower(trim(p_email)),
    case when p_email is null then public.so_digitos(p_numero) end,
    case when p_email is null then extensions.crypt(d, extensions.gen_salt('bf', 9)) end, p_pode) returning id into novo;
  return json_build_object('status', 'ok', 'id', novo);
exception when unique_violation then return json_build_object('status', 'ja_existe');
  when check_violation then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.acesso_tirar(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('acessos');
  delete from public.acessos where id = p_id and (so_ver or not 'acessos' = any (pode));
end $$;

/* ---------- Pessoas do TOP: participantes e legendários selecionados ---------- */
create table if not exists public.triagem_config (
  id int primary key default 1 check (id = 1),
  inicio date not null default '2027-03-25', fim date not null default '2027-03-28',
  prazo timestamptz not null default '2027-03-22 23:59:59-04', idade_ergo int not null default 40
);
insert into public.triagem_config (id) values (1) on conflict do nothing;

create table if not exists public.pessoas (
  id           uuid primary key default gen_random_uuid(),
  criado_em    timestamptz not null default now(),
  tipo         text not null check (tipo in ('par','leg')),
  inscricao_id uuid unique references public.inscricoes(id) on delete set null,
  nome         text check (char_length(nome) between 2 and 160),   -- participantes; o legendário usa a pré-inscrição
  nascimento   date,
  cpf          text check (cpf is null or cpf ~ '^\d{11}$'),
  whatsapp     text check (char_length(whatsapp) <= 25),
  email        text check (char_length(email) <= 160),
  contato_nome text check (char_length(contato_nome) <= 120),
  contato_tel  text check (char_length(contato_tel) <= 25),
  familia      int check (familia between 1 and 99),
  pre_cadastro boolean not null default false,
  comprou      boolean not null default false,
  termo        boolean not null default false,
  aceite_em    timestamptz,
  foto         text,
  respostas    jsonb check (respostas is null or pg_column_size(respostas) < 20000),
  respondeu_em timestamptz,
  extras       text[] not null default '{}',
  parecer      jsonb,
  ok_por       text, ok_em timestamptz
);
create unique index if not exists pessoas_cpf on public.pessoas (cpf) where cpf is not null and tipo = 'par';

create table if not exists public.exames (
  id         uuid primary key default gen_random_uuid(),
  pessoa_id  uuid not null references public.pessoas(id) on delete cascade,
  tipo       text not null check (tipo ~ '^[a-z0-9_]{2,40}$'),
  titulo     text check (char_length(titulo) <= 80),   -- nome do exame diferente pedido pelos Hakunas
  feito_em   date,
  arquivos   text[] not null default '{}' check (cardinality(arquivos) <= 10),
  enviado_em timestamptz,
  pedido     text check (char_length(pedido) <= 300),   -- motivo do pedido de novo exame
  unique (pessoa_id, tipo)
);
create table if not exists public.triagem_registro (
  id bigint generated always as identity primary key, quando timestamptz not null default now(),
  quem text not null, oque text not null, pessoa_id uuid references public.pessoas(id) on delete cascade
);
create table if not exists public.intercorrencias (
  id uuid primary key default gen_random_uuid(), criado_em timestamptz not null default now(),
  pessoa_id uuid references public.pessoas(id) on delete set null, quem text not null default privado.eu(),
  dados jsonb not null check (pg_column_size(dados) < 20000)
);
create table if not exists privado.chaves (   -- aparelho de quem envia os próprios exames
  hash text primary key, pessoa_id uuid not null references public.pessoas(id) on delete cascade, expira timestamptz not null
);
create table if not exists privado.envios (
  pasta uuid primary key default gen_random_uuid(), pessoa_id uuid not null references public.pessoas(id) on delete cascade,
  tipo text not null, expira timestamptz not null default now() + interval '6 hours'
);

alter table privado.envios add column if not exists por text;   -- nome de quem da equipe ADM anexou pela pessoa

alter table public.triagem_config enable row level security;
alter table public.pessoas enable row level security;
alter table public.exames enable row level security;
alter table public.triagem_registro enable row level security;
alter table public.intercorrencias enable row level security;
revoke all on public.triagem_config, public.pessoas, public.exames, public.triagem_registro, public.intercorrencias from anon, authenticated;
grant select on public.triagem_config to anon, authenticated;
drop policy if exists "todos leem prazos" on public.triagem_config;
create policy "todos leem prazos" on public.triagem_config for select to anon, authenticated using (true);
grant select on public.intercorrencias to authenticated;
grant insert (pessoa_id, dados), update (dados) on public.intercorrencias to authenticated;
drop policy if exists "medicos leem" on public.intercorrencias;
create policy "medicos leem" on public.intercorrencias for select to authenticated using (privado.pode('triagem'));
drop policy if exists "medicos registram" on public.intercorrencias;
create policy "medicos registram" on public.intercorrencias for insert to authenticated with check (privado.pode('decide'));
drop policy if exists "medicos atualizam" on public.intercorrencias;
create policy "medicos atualizam" on public.intercorrencias for update to authenticated using (privado.pode('decide')) with check (privado.pode('decide'));

/* ---------- Foto da pré-inscrição: a mesma serve para o coordenador e para a triagem ---------- */
alter table public.inscricoes add column if not exists foto text;
alter table public.inscricoes add column if not exists pista text check (char_length(pista) between 2 and 80); -- pista em que o legendário se formou
-- Quem escolhe Mídias conta o que faz, há quanto tempo e a experiência em poucas palavras
alter table public.inscricoes add column if not exists area_midia text check (char_length(area_midia) <= 80);
alter table public.inscricoes add column if not exists tempo_midia text check (char_length(tempo_midia) <= 40);
alter table public.inscricoes add column if not exists sobre_midia text check (char_length(sobre_midia) <= 300);
-- Casado no papel, só mora junto ou não é casado. Vazio = se inscreveu antes desta pergunta (01/01/2027)
alter table public.inscricoes add column if not exists casado text check (casado in ('papel', 'junto', 'nao'));
-- Pasta de uso único. Só um caminho que nasceu aqui, ou a foto que a própria pessoa enviou na triagem, pode virar foto da inscrição:
-- assim ninguém aponta a foto para o exame de outra pessoa.
create table if not exists privado.fotos_envio (
  pasta uuid primary key default gen_random_uuid(), expira timestamptz not null default now() + interval '6 hours'
);
create or replace function public.foto_abre_envio() returns uuid
language plpgsql security definer set search_path = '' as $$
declare k text := privado.origem() || ':foto'; r uuid;
begin
  if privado.bloqueado(k, 100) then raise exception 'Muitos envios. Tente mais tarde.' using errcode = 'P0001'; end if;
  insert into privado.tentativas (chave) values (k);
  delete from privado.fotos_envio where expira < now();
  insert into privado.fotos_envio default values returning pasta into r;
  return r;
end $$;
create or replace function privado.confere_foto() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.foto is null or tg_op = 'UPDATE' and new.foto is not distinct from old.foto then return new; end if;
  if exists (select 1 from public.pessoas p where p.inscricao_id = new.id and p.foto = new.foto) then return new; end if;
  if exists (select 1 from privado.fotos_envio e where e.pasta::text || '/01.jpg' = new.foto and e.expira > now())
    and exists (select 1 from storage.objects o where o.bucket_id = 'triagem' and o.name = new.foto) then
    delete from privado.fotos_envio e where e.pasta::text || '/01.jpg' = new.foto;
    return new;
  end if;
  if tg_op = 'UPDATE' then raise exception 'Foto inválida' using errcode = 'P0001'; end if;
  new.foto := null; -- a inscrição nunca se perde por causa da foto
  return new;
end $$;
drop trigger if exists confere_foto on public.inscricoes;
create trigger confere_foto before insert or update of foto on public.inscricoes for each row execute function privado.confere_foto();
-- Quem enviou a foto pela triagem aparece com ela também na seleção.
create or replace function privado.foto_na_inscricao() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.inscricoes set foto = new.foto where id = new.inscricao_id and foto is distinct from new.foto; return null; end $$;
drop trigger if exists foto_na_inscricao on public.pessoas;
create trigger foto_na_inscricao after insert or update of foto on public.pessoas for each row when (new.foto is not null and new.inscricao_id is not null) execute function privado.foto_na_inscricao();
-- Quem se inscreveu antes de a foto existir completa pela consulta. Só preenche o que falta, nunca troca a foto de ninguém.
create or replace function public.foto_completa(p_numero text, p_nascimento date, p_pasta uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare v public.inscricoes; o text := privado.origem(); k text := 'leg:' || public.so_digitos(p_numero);
begin
  if privado.bloqueado(k, 8) or privado.bloqueado(o, 40) then return json_build_object('status', 'bloqueado'); end if;
  select * into v from public.inscricoes i where length(public.so_digitos(p_numero)) > 0 and public.so_digitos(i.numero_legendario) = public.so_digitos(p_numero) and i.nascimento = p_nascimento order by i.created_at desc limit 1;
  if v.id is null then insert into privado.tentativas (chave) values (k), (o); return json_build_object('status', 'nao_encontrada'); end if;
  if v.foto is not null then return json_build_object('status', 'ja_tem'); end if;
  update public.inscricoes set foto = p_pasta::text || '/01.jpg' where id = v.id;
  return json_build_object('status', 'ok');
end $$;

-- Junta a pessoa com a pré-inscrição. O legendário só aparece enquanto estiver selecionado.
-- Certificados que o próprio legendário anexa: {"train_day":{"arquivos":[...],"em":"..."}, "tsg":{...}}
alter table public.pessoas add column if not exists certificados jsonb not null default '{}';
-- Check-in na entrada do TOP: vem da planilha da Ticket and Go ou da marca do ADM.
alter table public.pessoas add column if not exists checkin_em timestamptz, add column if not exists checkin_por text;
-- Fica até um Hakuna decidir de novo: pedir ou receber outro exame não libera sozinho.
alter table public.pessoas add column if not exists inapto_desde timestamptz;
-- Quem é da equipe (tabela acessos) tem ficha sem precisar de pré-inscrição nem de seleção.
alter table public.pessoas add column if not exists acesso_id uuid unique references public.acessos(id) on delete set null;
create or replace function privado.e_coordenador(a public.acessos) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(a.id is not null and (a.cargo ~* 'coordenador' or 'selecao' = any (a.pode)), false)
$$;
-- fichas: todo mundo que pode enviar exames, também o pré-inscrito que ainda aguarda a seleção.
-- todos: só quem é do TOP (participante, selecionado ou equipe). Controle do ADM, seleção e check-in usam esta.
create or replace view privado.fichas as
  select p.id, p.tipo, p.inscricao_id, coalesce(i.nome, p.nome, a.nome) nome, coalesce(i.nascimento, p.nascimento) nascimento,
    coalesce(nullif(public.so_digitos(i.cpf), ''), p.cpf) cpf, coalesce(i.whatsapp, p.whatsapp) whatsapp, p.email, coalesce(i.numero_legendario, a.numero) numero,
    case when x.area in (select id from public.areas_internas) then null else x.area end area,
    coalesce(p.contato_nome, i.esposa_ou_mae) contato_nome, coalesce(p.contato_tel, i.telefone_esposa_ou_mae) contato_tel,
    p.familia, p.pre_cadastro, p.comprou, p.termo, p.aceite_em, coalesce(p.foto, i.foto) foto, p.respostas, p.extras, p.parecer, p.ok_por, p.ok_em, coalesce(i.docs, '{}') docs,
    p.certificados, coalesce(p.tipo = 'leg' and i.tops_servidos = 'nunca', false) primeira_vez, p.checkin_em, p.checkin_por, p.inapto_desde,
    x.area area_real, a.id acesso_id, privado.e_coordenador(a) coord, a.cargo, coalesce(i.status = 'selecionado' and i.area_selecionada is not null, false) selecionado
  from public.pessoas p left join public.inscricoes i on i.id = p.inscricao_id left join public.acessos a on a.id = p.acesso_id and a.ativo
  -- a área de quem coordena vale mais que a da pré-inscrição ainda não selecionada; quem só tem o controle é do ADM
  cross join lateral (select coalesce(case when i.status = 'selecionado' then i.area_selecionada end, a.area, case when 'controle' = any (a.pode) and not 'acessos' = any (a.pode) then 'adm' end) area) x
  where p.tipo = 'par' or i.id is not null or a.id is not null;
create or replace view privado.todos as
  select * from privado.fichas f where f.tipo = 'par' or f.selecionado or f.acesso_id is not null;
-- Cargo que pode aparecer na triagem: o nome das áreas internas não sai do banco.
create or replace function privado.cargo_publico(t privado.todos) returns text language sql stable security definer set search_path = '' as $$
  select case when not t.coord then null when t.area is distinct from t.area_real then 'Coordenador' else coalesce(t.cargo, 'Coordenador') end
$$;

-- Quem já provou os certificados uma vez. Não é apagado ao zerar: no próximo TOP o sistema já sabe. Guarda nome, número e a data da entrega, não o arquivo.
create table if not exists privado.certificados_entregues (
  numero text primary key check (numero ~ '^\d{1,10}$'), nome text, train_day timestamptz, tsg timestamptz
);
create or replace function privado.guarda_certificado() returns trigger language plpgsql security definer set search_path = '' as $$
declare c text := public.so_digitos(new.numero_legendario); td boolean := coalesce((new.docs ->> 'train_day')::boolean, false); ts boolean := coalesce((new.docs ->> 'tsg')::boolean, false);
begin
  if c ~ '^\d{1,10}$' then
    insert into privado.certificados_entregues as e (numero, nome, train_day, tsg) values (c, new.nome, case when td then now() end, case when ts then now() end)
      on conflict (numero) do update set nome = excluded.nome,
        train_day = case when td then coalesce(e.train_day, now()) end, tsg = case when ts then coalesce(e.tsg, now()) end;
  end if;
  return null;
exception when others then return null; -- nunca atrapalha a seleção
end $$;
drop trigger if exists guarda_certificado on public.inscricoes;
create trigger guarda_certificado after update of docs on public.inscricoes for each row when (old.docs is distinct from new.docs) execute function privado.guarda_certificado();
-- A pré-inscrição de quem é da equipe: mesmo número e mesma data de nascimento, para ninguém tomar a ficha de outro.
create or replace function privado.inscricao_da_equipe(a public.acessos) returns uuid
language sql stable security definer set search_path = '' as $$
  select i.id from public.inscricoes i where public.so_digitos(i.numero_legendario) = a.numero and i.nascimento is not null
    and case when public.so_digitos(i.numero_legendario) = a.numero then a.doc_hash = extensions.crypt(to_char(i.nascimento, 'DDMMYYYY'), a.doc_hash) else false end
  order by (i.status = 'selecionado') desc, i.created_at desc limit 1
$$;
-- Acesso com prazo não vira pessoa do TOP: não tem ficha médica nem exames.
create or replace function privado.junta_equipe() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if privado.so_ver() then return; end if; -- quem só vê abre as listas sem mexer nelas
  update public.pessoas p set acesso_id = a.id from public.acessos a
    where a.ativo and a.vence is null and a.numero is not null and p.acesso_id is null and p.inscricao_id is not null and p.inscricao_id = privado.inscricao_da_equipe(a) and not exists (select 1 from public.pessoas q where q.acesso_id = a.id);
  insert into public.pessoas (tipo, nome, acesso_id) select 'leg', a.nome, a.id from public.acessos a
    where a.ativo and a.vence is null and a.numero is not null and not exists (select 1 from public.pessoas q where q.acesso_id = a.id) on conflict (acesso_id) do nothing;
  update public.pessoas p set inscricao_id = privado.inscricao_da_equipe(a) from public.acessos a
    where a.id = p.acesso_id and a.ativo and a.vence is null and p.inscricao_id is null and not exists (select 1 from public.pessoas q where q.inscricao_id = privado.inscricao_da_equipe(a));
  -- nascimento e WhatsApp do banco de legendários, só quando a data é a mesma do cadastro da equipe
  if to_regclass('public.legendarios') is not null then
    update public.pessoas p set nascimento = l.nascimento, whatsapp = coalesce(p.whatsapp, left(l.telefone, 25)) from public.acessos a, public.legendarios l
      where a.id = p.acesso_id and a.ativo and a.vence is null and p.inscricao_id is null and p.nascimento is null and l.numero = a.numero and l.nascimento is not null
        and case when l.numero = a.numero then a.doc_hash = extensions.crypt(to_char(l.nascimento, 'DDMMYYYY'), a.doc_hash) else false end;
  end if;
end $$;
create or replace function privado.junta_selecionados() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if privado.so_ver() then return; end if;
  perform privado.junta_equipe();
  -- certificado provado em outro TOP volta marcado, a não ser que a coordenação já tenha decidido o contrário
  update public.inscricoes i set docs = (case when e.train_day is not null then '{"train_day":true}'::jsonb else '{}' end || case when e.tsg is not null then '{"tsg":true}'::jsonb else '{}' end) || coalesce(i.docs, '{}')
  from privado.certificados_entregues e where i.status = 'selecionado' and e.numero = public.so_digitos(i.numero_legendario)
    and (e.train_day is not null and not coalesce(i.docs, '{}') ? 'train_day' or e.tsg is not null and not coalesce(i.docs, '{}') ? 'tsg');
  insert into public.pessoas (tipo, inscricao_id)
  select 'leg', i.id from public.inscricoes i where i.status = 'selecionado' and i.area_selecionada is not null
  on conflict (inscricao_id) do nothing;
end $$;
create or replace function privado.precisa(p_nasc date, p_extras text[]) returns text[]
language sql stable security definer set search_path = '' as $$
  select array['ecg','laudo'] || case when p_nasc is not null and extract(year from age(c.inicio, p_nasc)) >= c.idade_ergo then array['ergo'] else '{}'::text[] end || coalesce(p_extras, '{}')
  from public.triagem_config c
$$;
create or replace function privado.exames_situacao(p_pessoa uuid, p_nasc date, p_extras text[]) returns json
language sql stable security definer set search_path = '' as $$
  select json_object_agg(k, case when e.pedido is not null then 'pedido' when e.enviado_em is null then 'falta'
      when e.feito_em + interval '1 year' < c.fim then 'vencido' else 'ok' end)
  from unnest(privado.precisa(p_nasc, p_extras)) k cross join public.triagem_config c
  left join public.exames e on e.pessoa_id = p_pessoa and e.tipo = k
$$;

/* ---------- O que falta: coordenadores e ADM. Nunca sai resposta, exame ou motivo. ---------- */
create or replace function public.falta_selecionados() returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_coordenador() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  perform privado.junta_selecionados();
  -- Santificação: só o resumo da pessoa. A falta conta a partir do dia seguinte, igual à tela da santificação.
  return (with s as (select count(*) dias, count(*) filter (where data < (now() at time zone 'America/Boa_Vista')::date) feitos, min(data) inicio, max(data) fim from public.santificacao_dias),
    p as (select x.inscricao_id, count(*) presencas, count(*) filter (where d.data < (now() at time zone 'America/Boa_Vista')::date) antes from public.santificacao_presencas x join public.santificacao_dias d on d.id = x.dia_id group by 1)
    select coalesce(json_object_agg(t.inscricao_id, json_build_object('foto', t.foto is not null, 'perguntas', t.respostas is not null,
    'termo', t.termo, 'isento', t.coord, 'exames', privado.exames_situacao(t.id, t.nascimento, '{}'),
    'extra', coalesce((select bool_or(value <> 'ok') from json_each_text(privado.exames_situacao(t.id, t.nascimento, t.extras)) where key <> all (array['ecg','laudo','ergo'])), false), 'parecer', t.parecer ->> 'st', 'primeira', t.primeira_vez,
    'certs', (select json_object_agg(key, value -> 'arquivos') from jsonb_each(t.certificados)),
    'sant', json_build_object('dias', s.dias, 'inicio', s.inicio, 'fim', s.fim, 'presencas', coalesce(p.presencas, 0), 'faltas', s.feitos - coalesce(p.antes, 0), 'acabou', s.feitos = s.dias,
      'limite', coalesce((select santificacao_limite_faltas from public.configuracao where id = 1), 2)))), '{}')
    from privado.todos t cross join s left join p on p.inscricao_id = t.inscricao_id
    -- Cada coordenador vê só a própria área. Sem área no cadastro (ou coordenador geral), vê todas.
    -- A área vem da inscrição, porque privado.todos esconde o nome das áreas internas.
    join public.inscricoes i on i.id = t.inscricao_id
    where t.tipo = 'leg' and t.selecionado and (privado.pode('acessos') or coalesce((select a.area from public.acessos a where a.id = privado.acesso_id()), i.area_selecionada) = i.area_selecionada));
end $$;

-- A área "Coordenadores" da seleção é só para quem o coordenador do movimento escolheu (coluna ve_coordenadores). Para os outros devolve null.
alter table public.acessos add column if not exists ve_coordenadores boolean not null default false;
create or replace function public.coordenadores_lista() returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((select a.ativo and a.ve_coordenadores from public.acessos a where a.id = privado.acesso_id()), false) then return null; end if;
  perform privado.junta_selecionados();
  return (select coalesce(json_agg(json_build_object('nome', t.nome, 'numero', t.numero, 'cargo', coalesce(t.cargo, 'Coordenador'), 'area', coalesce(t.area_real, ''),
      'area_nome', (select a.nome from public.areas_internas a where a.id = t.area_real), 'nascimento', t.nascimento, 'whatsapp', t.whatsapp, 'foto', t.foto, 'perguntas', t.respostas is not null, 'termo', t.termo,
      'exames', privado.exames_situacao(t.id, t.nascimento, t.extras), 'parecer', t.parecer ->> 'st') order by t.nome), '[]') from privado.todos t where t.coord);
end $$;
create or replace function public.controle_lista() returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('controle');
  perform privado.junta_selecionados();
  return (select coalesce(json_agg(json_build_object('id', t.id, 'tipo', t.tipo, 'nome', t.nome, 'nascimento', t.nascimento, 'cpf', t.cpf, 'whatsapp', t.whatsapp, 'email', t.email,
    'numero', t.numero, 'area', t.area, 'familia', t.familia, 'pre', t.pre_cadastro,
    'interna', (select json_build_object('id', a.id, 'nome', a.nome) from public.areas_internas a where a.id = t.area_real), 'coord', t.coord, 'cargo', case when t.coord then coalesce(t.cargo, 'Coordenador') end, 'selecionado', t.selecionado, 'comprou', t.comprou, 'termo', t.termo, 'foto', t.foto is not null, 'perguntas', t.respostas is not null,
    'exames', privado.exames_situacao(t.id, t.nascimento, t.extras), 'parecer', t.parecer ->> 'st', 'ok_por', t.ok_por, 'ok_em', t.ok_em, 'checkin', t.checkin_em, 'checkin_por', t.checkin_por, 'inapto', t.inapto_desde is not null, 'docs', t.docs, 'primeira', t.primeira_vez, 'certs', (select json_object_agg(key, value -> 'arquivos') from jsonb_each(t.certificados)), 'titulos', (select json_object_agg(e.tipo, e.titulo) from public.exames e where e.pessoa_id = t.id and e.titulo is not null)) order by t.nome), '[]') from privado.todos t);
end $$;

create or replace function public.controle_marca(p_id uuid, p_item text, p_valor boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare t privado.todos; ex boolean;
begin
  perform privado.exige('controle');
  select * into t from privado.todos where id = p_id;
  if t.id is null then return json_build_object('status', 'nao_encontrado'); end if;
  if p_item in ('train_day','tsg','audio_pastor','audio_esposa') and t.selecionado then
    update public.inscricoes set docs = docs || jsonb_build_object(p_item, p_valor) where id = t.inscricao_id;
    insert into public.historico (quem, acao, inscricao_id, inscrito, detalhe) values (privado.eu(), case when p_valor then 'marcou documento recebido' else 'desmarcou documento' end, t.inscricao_id, t.nome, p_item);
    if not p_valor then update public.pessoas set ok_por = null, ok_em = null where id = p_id; end if;
  elsif p_item = 'checkin' then
    update public.pessoas set checkin_em = case when p_valor then now() end, checkin_por = case when p_valor then privado.eu() end where id = p_id;
  elsif p_item = 'ok' then
    if p_valor then
      select bool_and(value = 'ok') into ex from json_each_text(privado.exames_situacao(t.id, t.nascimento, t.extras));
      if t.inapto_desde is not null or not (ex and (t.termo or t.coord) and t.foto is not null and t.respostas is not null and (t.tipo = 'par' and t.comprou or t.tipo = 'leg'
        and t.docs @> '{"audio_pastor":true,"audio_esposa":true}' and (not t.primeira_vez or t.docs @> '{"train_day":true,"tsg":true}'))) then return json_build_object('status', 'falta_algo'); end if;
    end if;
    update public.pessoas set ok_por = case when p_valor then privado.eu() end, ok_em = case when p_valor then now() end where id = p_id;
  else return json_build_object('status', 'item_invalido'); end if;
  return json_build_object('status', 'ok');
end $$;
create or replace function public.controle_familia(p_id uuid, p_familia int) returns void
language plpgsql security definer set search_path = '' as $$
begin perform privado.exige('controle'); update public.pessoas set familia = p_familia where id = p_id and tipo = 'par'; end $$;

-- Planilha da Ticket and Go já conferida na tela: [{id?, nome, cpf, nascimento, email, whatsapp, termo?, pago?, checkin?, checkin_em?}]
-- pago vazio: na planilha de inscritos vale como pago; na de check-in não muda o que já se sabia.
create or replace function privado.chave_nome(p text) returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', ' ', 'g'))
$$;
-- Quais linhas da planilha são de pré-inscritos que nenhuma área selecionou ainda. Devolve só o número da linha.
create or replace function public.controle_confere(p_linhas jsonb) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exige('controle');
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 3000 then return '[]'; end if;
  return (with l as (select (x ->> 'i')::int i, public.so_digitos(x ->> 'cpf') cpf, privado.chave_nome(x ->> 'nome') nome from jsonb_array_elements(p_linhas) x),
    s as (select public.so_digitos(cpf) cpf, privado.chave_nome(nome) nome from public.inscricoes where status <> 'selecionado' or area_selecionada is null)
    select coalesce(json_agg(distinct l.i), '[]') from l join s on l.cpf <> '' and l.cpf = s.cpf or l.nome <> '' and l.nome = s.nome and (coalesce(l.cpf, '') = '' or coalesce(s.cpf, '') = ''));
end $$;
create or replace function public.controle_planilha(p_linhas jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare l jsonb; v_id uuid; v_cpf text; novos int := 0; tem int := 0; veio boolean;
begin
  perform privado.exige('controle');
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 3000 then return json_build_object('status', 'planilha_invalida'); end if;
  for l in select * from jsonb_array_elements(p_linhas) loop
    v_cpf := nullif(public.so_digitos(l ->> 'cpf'), ''); if not public.cpf_valido(v_cpf) then v_cpf := null; end if;
    v_id := nullif(l ->> 'id', '')::uuid; veio := coalesce((l ->> 'checkin')::boolean, false);
    if v_id is null and v_cpf is not null then
      select t.id into v_id from privado.todos t where t.cpf = v_cpf order by (t.tipo = 'leg') desc limit 1;
    end if;
    if v_id is null then
      insert into public.pessoas (tipo, nome, cpf, nascimento, email, whatsapp, familia, pre_cadastro, comprou, termo, checkin_em, checkin_por)
      values ('par', left(trim(l ->> 'nome'), 160), v_cpf, nullif(l ->> 'nascimento', '')::date, left(l ->> 'email', 160), left(l ->> 'whatsapp', 25), nullif(l ->> 'familia', '')::int, true, coalesce((l ->> 'pago')::boolean, not veio), coalesce((l ->> 'termo')::boolean, false),
        case when veio then coalesce((l ->> 'checkin_em')::timestamptz, now()) end, case when veio then privado.eu() end);
      novos := novos + 1;
    else
      update public.pessoas set comprou = coalesce((l ->> 'pago')::boolean, comprou or not veio), termo = coalesce((l ->> 'termo')::boolean, termo), email = coalesce(email, left(l ->> 'email', 160)), familia = case when tipo = 'par' then coalesce(nullif(l ->> 'familia', '')::int, familia) else familia end,
        cpf = case when inscricao_id is null then coalesce(cpf, v_cpf) else cpf end, nascimento = case when tipo = 'par' then coalesce(nascimento, nullif(l ->> 'nascimento', '')::date) else nascimento end,
        checkin_por = case when veio and checkin_em is null then privado.eu() else checkin_por end,
        checkin_em = case when veio then coalesce((l ->> 'checkin_em')::timestamptz, checkin_em, now()) else checkin_em end where id = v_id;
      tem := tem + 1;
    end if;
  end loop;
  return json_build_object('status', 'ok', 'novos', novos, 'tem', tem);
end $$;

/* ---------- Triagem: só quem foi autorizado. Decidir é só dos Hakunas e do coordenador do movimento. ---------- */
create or replace function public.triagem_lista() returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('triagem');
  perform privado.junta_selecionados();
  return (select coalesce(json_agg(json_build_object('id', t.id, 'tipo', t.tipo, 'nome', t.nome, 'nascimento', t.nascimento, 'cpf', t.cpf, 'whatsapp', t.whatsapp, 'numero', t.numero, 'area', t.area, 'coord', t.coord, 'cargo', case when t.coord then (select privado.cargo_publico(c) from privado.todos c where c.id = t.id) end, 'aguarda', t.tipo = 'leg' and not t.selecionado and t.acesso_id is null, 'propria', coalesce(t.acesso_id = privado.acesso_id(), false), 'familia', t.familia,
    'contato_nome', t.contato_nome, 'contato_tel', t.contato_tel, 'foto', t.foto, 'respostas', t.respostas, 'extras', t.extras, 'parecer', t.parecer, 'veio', t.checkin_em is not null, 'inapto', t.inapto_desde is not null,
    'decisoes', (select count(*) from public.triagem_registro g where g.pessoa_id = t.id and g.oque in ('decidiu: apto','decidiu: restricao','decidiu: inapto')), 'pediu', (select count(*) from public.triagem_registro g where g.pessoa_id = t.id and g.oque = 'pediu exame'),
    'exames', (select coalesce(json_object_agg(e.tipo, json_build_object('data', e.feito_em, 'arquivos', e.arquivos, 'pedido', e.pedido, 'enviado_em', e.enviado_em, 'titulo', e.titulo)), '{}') from public.exames e where e.pessoa_id = t.id)) order by t.nome), '[]') from privado.fichas t
    -- quem aguarda a seleção só entra na lista depois de enviar alguma coisa
    where t.tipo = 'par' or t.selecionado or t.acesso_id is not null or t.respostas is not null or exists (select 1 from public.exames e where e.pessoa_id = t.id and e.enviado_em is not null));
end $$;
create or replace function public.triagem_registra(p_id uuid, p_oque text) returns void
language plpgsql security definer set search_path = '' as $$
begin perform privado.exige('triagem'); insert into public.triagem_registro (quem, oque, pessoa_id) values (privado.eu(), left(p_oque, 60), p_id); end $$;
create or replace function public.triagem_registros() returns json
language plpgsql stable security definer set search_path = '' as $$
begin perform privado.exige('decide');
  return (select coalesce(json_agg(r), '[]') from (select g.quando, g.quem, g.oque, t.nome from public.triagem_registro g left join privado.fichas t on t.id = g.pessoa_id order by g.id desc limit 100) r); end $$;
-- Quando o relatório de saúde foi gerado pela última vez. Zerar apaga o que ele usa.
create or replace function public.relatorio_saude_em() returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
begin perform privado.exige('decide'); return (select max(quando) from public.triagem_registro where oque = 'gerou o relatório de saúde'); end $$;
create or replace function public.triagem_decide(p_id uuid, p_st text, p_obs text, p_simples text) returns json
language plpgsql security definer set search_path = '' as $$
declare t privado.todos; ex boolean;
begin
  perform privado.exige('decide');
  select * into t from privado.fichas where id = p_id;
  if t.id is null then return json_build_object('status', 'nao_encontrado'); end if;
  if t.acesso_id = privado.acesso_id() then return json_build_object('status', 'propria'); end if; -- ninguém aprova a si mesmo
  if p_st is null then update public.pessoas set parecer = null, inapto_desde = null where id = p_id;
  elsif p_st not in ('apto','restricao','inapto') then return json_build_object('status', 'invalido');
  else
    select bool_and(value = 'ok') into ex from json_each_text(privado.exames_situacao(t.id, t.nascimento, t.extras));
    if p_st <> 'inapto' and not (ex and t.respostas is not null and t.foto is not null) then return json_build_object('status', 'falta_algo'); end if;
    if p_st <> 'apto' and coalesce(trim(p_obs), '') = '' then return json_build_object('status', 'falta_motivo'); end if;
    update public.pessoas set parecer = jsonb_build_object('st', p_st, 'obs', left(p_obs, 2000), 'simples', left(p_simples, 1000), 'quem', privado.eu(), 'quando', now()), inapto_desde = case when p_st = 'inapto' then coalesce(inapto_desde, now()) end where id = p_id;
  end if;
  insert into public.triagem_registro (quem, oque, pessoa_id) values (privado.eu(), 'decidiu: ' || coalesce(p_st, 'voltou para análise'), p_id);
  return json_build_object('status', 'ok');
end $$;
-- Pedir de novo (com motivo), desfazer o pedido (sem motivo) ou pedir um exame diferente.
create or replace function public.triagem_pede(p_id uuid, p_tipo text, p_motivo text, p_titulo text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('decide');
  if p_titulo is not null then update public.pessoas set extras = array(select distinct unnest(extras || p_tipo)) where id = p_id and p_tipo not in ('ecg','laudo','ergo'); end if;
  insert into public.exames (pessoa_id, tipo, pedido, titulo) values (p_id, p_tipo, nullif(trim(p_motivo), ''), left(p_titulo, 80))
    on conflict (pessoa_id, tipo) do update set pedido = excluded.pedido, titulo = coalesce(excluded.titulo, public.exames.titulo);
  update public.pessoas set parecer = null, ok_por = null, ok_em = null where id = p_id;
  if nullif(trim(p_motivo), '') is not null then insert into public.triagem_registro (quem, oque, pessoa_id) values (privado.eu(), 'pediu exame', p_id); end if;
end $$;
create or replace function public.triagem_tira_extra(p_id uuid, p_tipo text) returns void
language plpgsql security definer set search_path = '' as $$
begin perform privado.exige('decide');
  update public.pessoas set extras = array_remove(extras, p_tipo) where id = p_id and p_tipo not in ('ecg','laudo','ergo'); end $$;

/* ---------- A própria pessoa: envia, mas nunca lê de volta respostas ou exames ---------- */
create or replace function privado.dono(p_chave text) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.pessoa_id from privado.chaves c join privado.fichas t on t.id = c.pessoa_id
  where c.hash = encode(extensions.digest(p_chave, 'sha256'), 'hex') and c.expira > now()
$$;
create or replace function privado.nova_chave(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare k text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into privado.chaves values (encode(extensions.digest(k, 'sha256'), 'hex'), p_id, now() + interval '30 days');
  return k;
end $$;
-- Contato meio escondido: dá para a pessoa reconhecer, não para outro copiar.
create or replace function privado.esconde(p text) returns text language sql immutable set search_path = '' as $$
  select case when p like '%@%' then left(p, 2) || '•••' || substring(p from '@.*$') when length(public.so_digitos(p)) >= 8 then '•••• ' || right(public.so_digitos(p), 4) end
$$;
create or replace function privado.estado(p_id uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('cad', json_build_object('nascimento', t.nascimento is not null, 'cpf', t.cpf is not null, 'whatsapp', privado.esconde(t.whatsapp), 'email', privado.esconde(t.email), 'contato', nullif(t.contato_nome, '') is not null and nullif(t.contato_tel, '') is not null),
    'dados', t.inscricao_id is not null or ((t.tipo = 'par' or t.cpf is not null) and nullif(t.whatsapp, '') is not null and nullif(t.contato_nome, '') is not null and nullif(t.contato_tel, '') is not null), 'termo', t.termo, 'isento', t.coord, 'aguarda', t.tipo = 'leg' and not t.selecionado and t.acesso_id is null,
    'tipo', t.tipo, 'nome', t.nome, 'area', t.area, 'numero', t.numero, 'aceite', t.aceite_em is not null, 'foto', t.foto is not null, 'proprio', t.inscricao_id is null, 'cargo', case when t.coord then t.cargo end, 'selecionado', t.selecionado, 'pista', t.inscricao_id is null or exists (select 1 from public.inscricoes i where i.id = t.inscricao_id and i.pista is not null), 'perguntas', t.respostas is not null,
    'exames', privado.exames_situacao(t.id, t.nascimento, t.extras), 'datas', (select json_object_agg(e.tipo, e.feito_em) from public.exames e where e.pessoa_id = t.id and e.enviado_em is not null),
    'pedidos', (select json_object_agg(e.tipo, e.pedido) from public.exames e where e.pessoa_id = t.id and e.pedido is not null),
    'titulos', (select json_object_agg(e.tipo, e.titulo) from public.exames e where e.pessoa_id = t.id and e.titulo is not null),
    'parecer', t.parecer ->> 'st', 'recado', t.parecer ->> 'simples',
    'certs', case when t.primeira_vez then json_build_object('train_day', coalesce((t.docs ->> 'train_day')::boolean, false), 'tsg', coalesce((t.docs ->> 'tsg')::boolean, false)) end, 'prazo', c.prazo, 'fechado', now() > c.prazo and not exists (select 1 from public.pessoas q where q.id = t.id and q.checkin_em is not null))
  from privado.fichas t cross join public.triagem_config c where t.id = p_id
$$;
create or replace function public.pessoa_legendario(p_numero text, p_nascimento date) returns json
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; o text := privado.origem(); k text := 'leg:' || public.so_digitos(p_numero);
begin
  if privado.bloqueado(k, 8) or privado.bloqueado(o, 40) then return json_build_object('status', 'bloqueado'); end if;
  perform privado.junta_selecionados();
  perform privado.preenche_pista();
  select t.id into v_id from privado.todos t where t.tipo = 'leg' and length(public.so_digitos(p_numero)) > 0 and public.so_digitos(t.numero) = public.so_digitos(p_numero) and t.nascimento = p_nascimento limit 1;
  if v_id is null and p_nascimento is not null then  -- equipe: os mesmos dados da entrada, sem precisar de seleção
    select p.id into v_id from public.acessos a join public.pessoas p on p.acesso_id = a.id where a.ativo and a.numero = public.so_digitos(p_numero) and a.doc_hash = extensions.crypt(to_char(p_nascimento, 'DDMMYYYY'), a.doc_hash);
    update public.pessoas set nascimento = p_nascimento where id = v_id and inscricao_id is null;
  end if;
  if v_id is null then  -- pré-inscrito que ainda aguarda a seleção já adianta a ficha e os exames
    insert into public.pessoas (tipo, inscricao_id) select 'leg', i.id from public.inscricoes i
      where length(public.so_digitos(p_numero)) > 0 and public.so_digitos(i.numero_legendario) = public.so_digitos(p_numero) and i.nascimento = p_nascimento order by i.created_at desc limit 1
      on conflict (inscricao_id) do update set tipo = excluded.tipo returning id into v_id;
  end if;
  if v_id is null then insert into privado.tentativas (chave) values (k), (o); return json_build_object('status', 'nao_encontrado'); end if;
  return json_build_object('status', 'ok', 'chave', privado.nova_chave(v_id), 'estado', privado.estado(v_id));
end $$;
-- Quem acabou de entrar no painel vai direto para a própria ficha, sem digitar de novo.
create or replace function public.minha_ficha() returns json
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; begin
  if privado.acesso_id() is null then raise exception 'Sem permissão' using errcode = '42501'; end if;
  perform privado.junta_selecionados();
  select t.id into v_id from privado.todos t where t.acesso_id = privado.acesso_id();
  if v_id is null then return json_build_object('status', 'nao_encontrado'); end if;
  return json_build_object('status', 'ok', 'chave', privado.nova_chave(v_id), 'estado', privado.estado(v_id));
end $$;
-- Participante: o CPF junta com o pré-cadastro da planilha. Se já respondeu antes, só entra com o nascimento certo.
create or replace function public.pessoa_participante(p_dados jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare v_cpf text := public.so_digitos(p_dados ->> 'cpf'); v_nasc date := (p_dados ->> 'nascimento')::date; v_nome text := left(trim(p_dados ->> 'nome'), 160);
        x public.pessoas; v_id uuid; o text := privado.origem(); n int;
begin
  if privado.bloqueado('cpf:' || v_cpf, 8) or privado.bloqueado(o, 40) then return json_build_object('status', 'bloqueado'); end if;
  if not public.cpf_valido(v_cpf) then return json_build_object('status', 'cpf_invalido'); end if;
  if v_nasc is null or v_nasc > current_date - interval '18 years' or v_nasc < '1920-01-01' then return json_build_object('status', 'nascimento_invalido'); end if;
  if exists (select 1 from privado.todos t where t.tipo = 'leg' and t.cpf = v_cpf) then return json_build_object('status', 'e_legendario'); end if;
  select * into x from public.pessoas where tipo = 'par' and cpf = v_cpf;
  if x.id is not null and x.nascimento is distinct from v_nasc and x.nascimento is not null then
    insert into privado.tentativas (chave) values ('cpf:' || v_cpf), (o); return json_build_object('status', 'nao_confere');
  end if;
  if x.id is null and coalesce(v_nome, '') !~ '\S+\s+\S+' then return json_build_object('status', 'falta_cadastro'); end if;
  if x.nascimento is null and coalesce(v_nome, '') !~ '\S+\s+\S+' then return json_build_object('status', 'falta_cadastro'); end if;  -- a planilha não trouxe o nascimento: precisa se identificar
  if x.id is null then  -- pré-cadastro sem CPF, só quando o nome é único
    select count(*), min(p.id::text)::uuid into n, v_id from public.pessoas p where p.tipo = 'par' and p.pre_cadastro and p.cpf is null and public.nome_normal(p.nome) = public.nome_normal(v_nome) and (p.nascimento is null or p.nascimento = v_nasc);
    if n = 0 then  -- nome escrito de outro jeito: vale o mesmo telefone com o mesmo primeiro nome
      select count(*), min(p.id::text)::uuid into n, v_id from public.pessoas p where p.tipo = 'par' and p.pre_cadastro and p.cpf is null and length(public.so_digitos(p.whatsapp)) >= 8 and right(public.so_digitos(p.whatsapp), 8) = right(public.so_digitos(p_dados ->> 'whatsapp'), 8)
        and split_part(privado.chave_nome(p.nome), ' ', 1) = split_part(privado.chave_nome(v_nome), ' ', 1) and (p.nascimento is null or p.nascimento = v_nasc);
    end if;
    if n = 1 then select * into x from public.pessoas where id = v_id; end if;
  end if;
  if x.id is null then
    insert into public.pessoas (tipo, nome, cpf, nascimento) values ('par', v_nome, v_cpf, v_nasc) returning id into v_id;
    insert into privado.tentativas (chave) values (o);
  else v_id := x.id; end if;
  if coalesce(v_nome, '') ~ '\S+\s+\S+' then
    update public.pessoas set nome = v_nome, cpf = v_cpf, nascimento = v_nasc, pre_cadastro = false, whatsapp = left(p_dados ->> 'whatsapp', 25),
      contato_nome = left(p_dados ->> 'contato_nome', 120), contato_tel = left(p_dados ->> 'contato_tel', 25) where id = v_id;
  else update public.pessoas set pre_cadastro = false where id = v_id;
  end if;
  return json_build_object('status', 'ok', 'chave', privado.nova_chave(v_id), 'estado', privado.estado(v_id));
end $$;
create or replace function public.pessoa_estado(p_chave text) returns json
language sql stable security definer set search_path = '' as $$ select privado.estado(privado.dono(p_chave)) $$;

create or replace function privado.pode_enviar(p_chave text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := privado.dono(p_chave);
begin
  if v is null then raise exception 'Entre de novo' using errcode = '28000'; end if;
  if now() > (select prazo from public.triagem_config) and not exists (select 1 from public.exames where pessoa_id = v and pedido is not null)
    and not exists (select 1 from public.pessoas where id = v and checkin_em is not null) then raise exception 'Prazo encerrado' using errcode = 'P0001'; end if;
  return v;
end $$;

/* ---------- Pista em que o legendário se formou ---------- */
-- Quem já tinha se inscrito: o banco de legendários responde por quem se formou aqui (mesmo número e pelo menos dois nomes iguais).
-- Quem não consta, ou só serviu aqui, responde quando for enviar os exames. Nunca troca uma resposta já dada.
create or replace function privado.preenche_pista() returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if to_regclass('public.legendarios') is null then return 0; end if;
  update public.inscricoes i set pista = 'Vale da Cura, RR' from public.legendarios l
    where i.pista is null and l.formado_aqui and l.top is not null and l.numero = public.so_digitos(i.numero_legendario) and privado.nomes_iguais(i.nome, l.nome) >= 2;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function privado.preenche_pista() from public, anon, authenticated;
create or replace function public.pessoa_pista(p_chave text, p_pista text) returns json
language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.pode_enviar(p_chave); t text := regexp_replace(trim(coalesce(p_pista, '')), '\s+', ' ', 'g');
begin
  if char_length(t) not between 2 and 80 then raise exception 'Escreva o nome da pista.' using errcode = 'P0001'; end if;
  update public.inscricoes i set pista = t from public.pessoas p where p.id = v and i.id = p.inscricao_id and i.pista is null;
  return privado.estado(v);
end $$;

create or replace function public.pessoa_aceita(p_chave text) returns void
language plpgsql security definer set search_path = '' as $$
begin update public.pessoas set aceite_em = coalesce(aceite_em, now()) where id = privado.pode_enviar(p_chave); end $$;
-- Participante, ou coordenador sem pré-inscrição, completa o contato. Campo vazio não apaga o que já existe.
create or replace function public.pessoa_dados(p_chave text, p_dados jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.pode_enviar(p_chave); c text := nullif(public.so_digitos(p_dados ->> 'cpf'), '');
begin
  if c is not null and not public.cpf_valido(c) then raise exception 'Esse CPF não existe. Confira os números.' using errcode = 'P0001'; end if;
  update public.pessoas set cpf = case when tipo = 'leg' then coalesce(cpf, c) else cpf end, whatsapp = coalesce(nullif(left(trim(p_dados ->> 'whatsapp'), 25), ''), whatsapp), email = coalesce(nullif(left(trim(p_dados ->> 'email'), 160), ''), email),
    contato_nome = coalesce(nullif(left(trim(p_dados ->> 'contato_nome'), 120), ''), contato_nome), contato_tel = coalesce(nullif(left(trim(p_dados ->> 'contato_tel'), 25), ''), contato_tel)
    where id = v and inscricao_id is null;
  return privado.estado(v);
end $$;
create or replace function public.pessoa_responde(p_chave text, p_respostas jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.pode_enviar(p_chave);
begin
  if not coalesce((p_respostas ->> 'verdade')::boolean, false) then raise exception 'Falta confirmar'; end if;
  update public.pessoas set respostas = p_respostas, respondeu_em = now(), parecer = null, ok_por = null, ok_em = null where id = v and aceite_em is not null;
  if not found then raise exception 'Falta autorizar'; end if;
  return privado.estado(v);
end $$;
-- Corrige uma pergunta já enviada, com as que dependem dela. O aparelho nunca recebe as respostas de volta.
create or replace function public.pessoa_corrige(p_chave text, p_respostas jsonb, p_tira text[]) returns json
language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.pode_enviar(p_chave);
begin
  if jsonb_typeof(p_respostas) is distinct from 'object' or p_respostas = '{}' then raise exception 'Falta responder'; end if;
  update public.pessoas set respostas = (respostas - coalesce(p_tira, '{}') - 'trocas') || (p_respostas - 'trocas') || '{"verdade":true}', respondeu_em = now(), parecer = null, ok_por = null, ok_em = null
    where id = v and aceite_em is not null and respostas is not null;
  if not found then raise exception 'Falta responder'; end if;
  return privado.estado(v);
end $$;
create or replace function public.pessoa_abre_envio(p_chave text, p_tipo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.pode_enviar(p_chave); r uuid;
begin
  if not exists (select 1 from public.pessoas where id = v and aceite_em is not null) then raise exception 'Falta autorizar'; end if;
  if p_tipo <> 'foto' and not exists (select 1 from privado.fichas t where t.id = v and (p_tipo = any (privado.precisa(t.nascimento, t.extras)) or t.primeira_vez and p_tipo in ('cert_train_day','cert_tsg'))) then raise exception 'Exame inválido'; end if;
  if (select count(*) from privado.envios where pessoa_id = v and expira > now()) >= 30 then raise exception 'Muitos envios. Tente mais tarde.'; end if;
  insert into privado.envios (pessoa_id, tipo) values (v, p_tipo) returning pasta into r;
  return r;
end $$;
-- p_por: quem da equipe ADM anexou no lugar da pessoa; vazio quando foi ela mesma.
create or replace function privado.conclui_envio(v uuid, p_pasta uuid, p_feito_em date, p_por text) returns void
language plpgsql security definer set search_path = '' as $$
declare e privado.envios; arq text[]; fim date;
begin
  select * into e from privado.envios where pasta = p_pasta and pessoa_id = v and expira > now();
  if e.pasta is null or e.por is distinct from p_por then raise exception 'Envio expirado'; end if;
  select array_agg(name order by name) into arq from storage.objects where bucket_id = 'triagem' and name like p_pasta::text || '/%';
  if arq is null then raise exception 'Nenhum arquivo chegou'; end if;
  if cardinality(arq) > 10 then raise exception 'São no máximo 10 arquivos'; end if;
  -- Certificado não é exame: vale na hora, sem data e sem passar pelos médicos. Se não servir, a coordenação desmarca e a pessoa envia outro.
  if e.tipo in ('cert_train_day','cert_tsg') then
    update public.pessoas set certificados = certificados || jsonb_build_object(substr(e.tipo, 6), jsonb_build_object('arquivos', arq, 'em', now())) where id = v;
    update public.inscricoes i set docs = coalesce(i.docs, '{}') || jsonb_build_object(substr(e.tipo, 6), true) from public.pessoas p where p.id = v and i.id = p.inscricao_id;
    insert into public.historico (quem, acao, inscricao_id, inscrito, detalhe) select coalesce(p_por, t.nome), case when p_por is null then 'anexou certificado' else 'anexou certificado pela pessoa' end, t.inscricao_id, t.nome, substr(e.tipo, 6) from privado.fichas t where t.id = v;
    delete from privado.envios where pasta = p_pasta;
    return;
  end if;
  if e.tipo = 'foto' then update public.pessoas set foto = arq[1] where id = v;
  else
    select c.fim into fim from public.triagem_config c;
    if p_feito_em is null or p_feito_em > current_date or p_feito_em + interval '1 year' < fim then raise exception 'Exame fora da validade'; end if;
    insert into public.exames (pessoa_id, tipo, feito_em, arquivos, enviado_em) values (v, e.tipo, p_feito_em, arq, now())
      on conflict (pessoa_id, tipo) do update set feito_em = excluded.feito_em, arquivos = excluded.arquivos, enviado_em = now(), pedido = null;
  end if;
  update public.pessoas set parecer = null, ok_por = null, ok_em = null where id = v;
  if p_por is not null then insert into public.triagem_registro (quem, oque, pessoa_id) values (p_por, case when e.tipo = 'foto' then 'anexou a foto de' else 'anexou um exame de' end, v); end if;
  delete from privado.envios where pasta = p_pasta;
end $$;
create or replace function public.pessoa_conclui_envio(p_chave text, p_pasta uuid, p_feito_em date) returns json
language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.pode_enviar(p_chave);
begin perform privado.conclui_envio(v, p_pasta, p_feito_em, null); return privado.estado(v); end $$;

-- O ADM anexa por quem não consegue. Só envia: continua sem abrir foto ou exame. Perguntas de saúde e autorização seguem com a pessoa.
create or replace function public.controle_abre_envio(p_id uuid, p_tipo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  perform privado.exige('controle');
  if not exists (select 1 from privado.todos t where t.id = p_id and (p_tipo = 'foto' or p_tipo = any (privado.precisa(t.nascimento, t.extras)) or t.primeira_vez and p_tipo in ('cert_train_day','cert_tsg'))) then raise exception 'Item inválido'; end if;
  if (select count(*) from privado.envios where pessoa_id = p_id and expira > now()) >= 30 then raise exception 'Muitos envios. Tente mais tarde.'; end if;
  insert into privado.envios (pessoa_id, tipo, por) values (p_id, p_tipo, privado.eu()) returning pasta into r;
  return r;
end $$;
create or replace function public.controle_conclui_envio(p_id uuid, p_pasta uuid, p_feito_em date) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('controle');
  perform privado.conclui_envio(p_id, p_pasta, p_feito_em, privado.eu());
  return json_build_object('status', 'ok');
end $$;

/* ---------- Arquivos: pasta fechada. A pessoa só envia; só a triagem abre. ---------- */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('triagem', 'triagem', false, 52428800,
  array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif','image/avif']) on conflict (id) do nothing;
create or replace function privado.envio_ok(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.envios where pasta::text = split_part(p_nome, '/', 1) and expira > now()) and p_nome ~ '^[0-9a-f-]{36}/[a-z0-9-]{1,60}\.[a-z0-9]{2,5}$'
    or exists (select 1 from privado.fotos_envio where p_nome in (pasta::text || '/01.jpg', pasta::text || '/02.jpg') and expira > now()) -- foto e miniatura da pré-inscrição
$$;
drop policy if exists "envio da triagem" on storage.objects;
create policy "envio da triagem" on storage.objects for insert to anon, authenticated with check (bucket_id = 'triagem' and privado.envio_ok(name));
drop policy if exists "triagem abre arquivos" on storage.objects;
create policy "triagem abre arquivos" on storage.objects for select to authenticated using (bucket_id = 'triagem' and privado.pode('triagem'));
-- Coordenadores e ADM abrem os certificados, nunca exame.
create or replace function privado.e_certificado(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.is_coordenador() or privado.pode('controle')) and exists (select 1 from public.pessoas p, jsonb_each(p.certificados) c where c.value -> 'arquivos' ? p_nome)
$$;
revoke execute on function privado.e_certificado(text) from public, anon;
grant execute on function privado.e_certificado(text) to authenticated;
drop policy if exists "equipe abre certificados" on storage.objects;
create policy "equipe abre certificados" on storage.objects for select to authenticated using (bucket_id = 'triagem' and privado.e_certificado(name));

-- Todo coordenador vê a foto (01) e a miniatura (02) de quem se inscreveu. Exames continuam fechados.
create or replace function privado.e_foto(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_coordenador() and exists (select 1 from public.inscricoes i where i.foto in (p_nome, replace(p_nome, '/02.', '/01.')))
$$;
revoke execute on function privado.e_foto(text) from public, anon;
grant execute on function privado.e_foto(text) to authenticated;
drop policy if exists "coordenador abre fotos" on storage.objects;
create policy "coordenador abre fotos" on storage.objects for select to authenticated using (bucket_id = 'triagem' and privado.e_foto(name));

/* ---------- Cronograma: coordenação vê, ADM cronometra e anota, só o coordenador do movimento edita ---------- */
create table if not exists public.cronograma (
  id uuid primary key default gen_random_uuid(), dia int not null check (dia between 0 and 6), ordem int not null default 0,
  inicio int, fim int, atividade text not null check (char_length(atividade) between 1 and 500), local text not null default '', responsavel text not null default '',
  predicante text not null default '', equipe text not null default '', deslocamento boolean not null default false, cor text not null default '' check (cor in ('','o','d','y','r'))
);
create table if not exists public.cronograma_marcas (
  atividade_id uuid references public.cronograma(id) on delete cascade, equipe text check (equipe in ('1','2','3')),
  inicio int, fim int, situacao text not null default '' check (situacao in ('','cancel','moved')), quem text not null default privado.eu(), quando timestamptz not null default now(), primary key (atividade_id, equipe)
);
create or replace function privado.assina_marca() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.quem := privado.eu(); new.quando := now(); return new; end $$;
drop trigger if exists assina on public.cronograma_marcas;
create trigger assina before insert or update on public.cronograma_marcas for each row execute function privado.assina_marca();
create table if not exists public.cronograma_notas (
  id uuid primary key default gen_random_uuid(), atividade_id uuid not null references public.cronograma(id) on delete cascade, equipe text not null default '',
  texto text not null check (char_length(texto) between 1 and 2000), autor uuid default privado.acesso_id(), quem text not null default privado.eu(), quando timestamptz not null default now()
);
alter table public.cronograma enable row level security;
alter table public.cronograma_marcas enable row level security;
alter table public.cronograma_notas enable row level security;
revoke all on public.cronograma, public.cronograma_marcas, public.cronograma_notas from anon, authenticated;
grant select, insert, update, delete on public.cronograma, public.cronograma_marcas to authenticated;
grant select, insert (id, atividade_id, equipe, texto, quando), update (texto), delete on public.cronograma_notas to authenticated;
drop policy if exists "equipe ve cronograma" on public.cronograma;
create policy "equipe ve cronograma" on public.cronograma for select to authenticated using (public.is_coordenador() or privado.pode('controle') or privado.pode('cronograma'));
drop policy if exists "coordenador do movimento cria" on public.cronograma;
create policy "coordenador do movimento cria" on public.cronograma for insert to authenticated with check (privado.pode('cronograma'));
drop policy if exists "coordenador do movimento edita" on public.cronograma;
create policy "coordenador do movimento edita" on public.cronograma for update to authenticated using (privado.pode('cronograma')) with check (privado.pode('cronograma'));
drop policy if exists "coordenador do movimento apaga" on public.cronograma;
create policy "coordenador do movimento apaga" on public.cronograma for delete to authenticated using (privado.pode('cronograma'));
drop policy if exists "adm cronometra" on public.cronograma_marcas;
create policy "adm cronometra" on public.cronograma_marcas for all to authenticated using (privado.pode('controle') or privado.pode('cronograma')) with check (privado.pode('controle') or privado.pode('cronograma'));
drop policy if exists "adm le notas" on public.cronograma_notas;
create policy "adm le notas" on public.cronograma_notas for select to authenticated using (privado.pode('controle') or privado.pode('cronograma'));
drop policy if exists "adm anota" on public.cronograma_notas;
create policy "adm anota" on public.cronograma_notas for insert to authenticated with check (privado.pode('controle') or privado.pode('cronograma'));
drop policy if exists "autor corrige" on public.cronograma_notas;
create policy "autor corrige" on public.cronograma_notas for update to authenticated using (autor = privado.acesso_id()) with check (autor = privado.acesso_id());
drop policy if exists "autor apaga" on public.cronograma_notas;
-- Cada um exclui o que escreveu; o coordenador do movimento pode excluir qualquer uma.
create policy "autor apaga" on public.cronograma_notas for delete to authenticated using (autor = privado.acesso_id() or privado.pode('cronograma'));


-- Cronogramas de TOPs anteriores, previsto e real, para comparar e planejar o próximo.
create table if not exists public.cronograma_passado (
  id uuid primary key default gen_random_uuid(), criado_em timestamptz not null default now(), nome text not null, dados jsonb not null
);
alter table public.cronograma_passado enable row level security;
revoke all on public.cronograma_passado from anon, authenticated;
grant select on public.cronograma_passado to authenticated;
drop policy if exists "adm compara" on public.cronograma_passado;
create policy "adm compara" on public.cronograma_passado for select to authenticated using (privado.pode('controle') or privado.pode('cronograma'));

/* ---------- Limpeza dos arquivos para o próximo TOP ---------- */
create or replace function public.arquivos_triagem() returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('acessos');
  return (select coalesce(json_agg(name), '[]') from storage.objects where bucket_id = 'triagem');
end $$;
drop policy if exists "coordenador do movimento apaga arquivos" on storage.objects;
create policy "coordenador do movimento apaga arquivos" on storage.objects for delete to authenticated using (bucket_id = 'triagem' and privado.pode('acessos'));
drop policy if exists "coordenador do movimento lista arquivos" on storage.objects;
create policy "coordenador do movimento lista arquivos" on storage.objects for select to authenticated using (bucket_id = 'triagem' and privado.pode('acessos'));


revoke execute on function public.pessoa_pista(text,text) from public;
grant execute on function public.pessoa_pista(text,text) to anon, authenticated;
revoke execute on function public.foto_abre_envio(), public.foto_completa(text,date,uuid) from public;
grant execute on function public.foto_abre_envio(), public.foto_completa(text,date,uuid) to anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['meu_acesso()','minha_ficha()','coordenadores_lista()','entrar(text,text,text,text,text,text,text)','aparelhos_lista()','aparelhos_espera()','aparelho_decide(uuid,boolean)','aparelhos_reserva()','aparelhos_trava(boolean)','fechar_area()','acessos_lista()','acesso_salvar(uuid,text,text,text,text,text[],text,text,int)','acesso_tirar(uuid)','falta_selecionados()','controle_lista()',
    'arquivos_triagem()','controle_marca(uuid,text,boolean)','controle_abre_envio(uuid,text)','controle_conclui_envio(uuid,uuid,date)','controle_familia(uuid,int)','controle_confere(jsonb)','controle_planilha(jsonb)','triagem_lista()','triagem_registra(uuid,text)','triagem_registros()','relatorio_saude_em()','triagem_decide(uuid,text,text,text)',
    'triagem_pede(uuid,text,text,text)','triagem_tira_extra(uuid,text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  foreach f in array array['pessoa_legendario(text,date)','pessoa_participante(jsonb)','pessoa_estado(text)','pessoa_aceita(text)','pessoa_dados(text,jsonb)','pessoa_responde(text,jsonb)','pessoa_corrige(text,jsonb,text[])','pessoa_abre_envio(text,text)','pessoa_conclui_envio(text,uuid,date)'] loop
    execute 'revoke execute on function public.' || f || ' from public'; execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
  -- funções internas: só chamadas por dentro das outras
  foreach f in array array['exige_mudar()','so_ver()','fora(text)','este_aparelho()','dono(text)','conclui_envio(uuid,uuid,date,text)','esconde(text)','nova_chave(uuid)','estado(uuid)','pode_enviar(text)','junta_selecionados()','junta_equipe()','inscricao_da_equipe(public.acessos)','e_coordenador(public.acessos)','cargo_publico(privado.todos)','exames_situacao(uuid,date,text[])','precisa(date,text[])','bloqueado(text,int)','chave_nome(text)'] loop
    execute 'revoke execute on function privado.' || f || ' from public';
  end loop;
end $$;
notify pgrst, 'reload schema';
