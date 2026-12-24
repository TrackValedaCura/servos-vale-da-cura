-- Banco de legendários do Track Vale da Cura: fichas, situação no grupo da Manada e avisos por WhatsApp.
-- Rodar depois de supabase-plataforma.sql e supabase-plataforma-virada.sql. Só acrescenta.
-- Só abre para quem tem 'legendarios' em acessos.pode. Zerar para o próximo TOP NÃO apaga estas tabelas.
-- Nenhum dado pessoal pode ficar neste arquivo, que é público.

alter table public.acessos drop constraint if exists acessos_pode_check;
alter table public.acessos add constraint acessos_pode_check check (pode <@ array['selecao','santificacao','triagem','decide','controle','cronograma','acessos','legendarios']);

create table if not exists public.legendarios (
  id            uuid primary key default gen_random_uuid(),
  numero        text not null unique check (numero ~ '^\d{1,10}$'),
  nome          text not null check (char_length(nome) between 2 and 120),
  top           text check (top ~ '^\d{1,6}$'),
  nascimento    date,
  ddi           text not null default '55' check (ddi ~ '^\d{1,4}$'),
  telefone      text check (telefone ~ '^\d{6,15}$'),
  email         text check (char_length(email) <= 160),
  cidade        text check (char_length(cidade) <= 80),
  estado        text check (char_length(estado) <= 40),
  igreja        text check (char_length(igreja) <= 120),
  profissao     text check (char_length(profissao) <= 80),
  instagram     text check (char_length(instagram) <= 80),
  marca         text check (char_length(marca) <= 60),     -- etiqueta livre, ex.: a casa que levou a pessoa
  fora_manada   boolean not null default false,            -- não entra na conferência do grupo
  nao_enviar    boolean not null default false,            -- pediu para não receber mensagens
  observacoes   text check (char_length(observacoes) <= 1000),
  no_grupo      boolean,                                   -- vazio: ainda não conferido
  grupo_em      timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz, atualizado_por text
);
create table if not exists public.legendarios_avisos (
  id uuid primary key default gen_random_uuid(), criado_em timestamptz not null default now(), quem text not null,
  titulo text not null check (char_length(titulo) between 2 and 80), texto text not null check (char_length(texto) between 2 and 2000),
  alvo uuid[] not null check (cardinality(alvo) between 1 and 5000)
);
create table if not exists public.legendarios_envios (
  aviso_id uuid not null references public.legendarios_avisos(id) on delete cascade,
  legendario_id uuid not null references public.legendarios(id) on delete cascade,
  quem text not null, quando timestamptz not null default now(), primary key (aviso_id, legendario_id)
);
create index if not exists legendarios_envios_pessoa on public.legendarios_envios (legendario_id);
alter table public.legendarios enable row level security;
alter table public.legendarios_avisos enable row level security;
alter table public.legendarios_envios enable row level security;
revoke all on public.legendarios, public.legendarios_avisos, public.legendarios_envios from public, anon, authenticated;

create or replace function public.legendarios_lista() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  return json_build_object(
    'lista', (select coalesce(json_agg(to_jsonb(l) - 'criado_em' || jsonb_build_object('inscrito', i.numero is not null) order by lower(l.nome)), '[]')
      from public.legendarios l left join (select distinct public.so_digitos(numero_legendario) numero from public.inscricoes) i on i.numero = l.numero),
    'avisos', (select coalesce(json_agg(json_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'alvo', a.alvo, 'quem', a.quem, 'criado_em', a.criado_em,
      'enviados', (select coalesce(json_agg(e.legendario_id), '[]') from public.legendarios_envios e where e.aviso_id = a.id)) order by a.criado_em desc), '[]')
      from (select * from public.legendarios_avisos order by criado_em desc limit 30) a));
end $$;

/* Cria (sem p_id) ou altera uma ficha. Só mexe nos campos que vieram. */
create or replace function public.legendario_salvar(p_id uuid, p jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare v public.legendarios; n public.legendarios;
begin
  perform privado.exige('legendarios');
  if p_id is not null then
    select * into v from public.legendarios where id = p_id for update;
    if v.id is null then return json_build_object('status', 'nao_encontrado'); end if;
  else v.id := gen_random_uuid(); v.ddi := '55'; v.fora_manada := false; v.nao_enviar := false; v.criado_em := now(); end if;
  select jsonb_object_agg(k, case when jsonb_typeof(x) = 'string' then to_jsonb(nullif(trim(x #>> '{}'), '')) else x end) into p from jsonb_each(p) j(k, x)
    where k in ('numero','nome','top','nascimento','ddi','telefone','email','cidade','estado','igreja','profissao','instagram','marca','fora_manada','nao_enviar','observacoes','no_grupo');
  n := jsonb_populate_record(v, coalesce(p, '{}'));
  n.atualizado_em := now(); n.atualizado_por := privado.eu();
  if n.no_grupo is distinct from v.no_grupo then n.grupo_em := now();
  -- Telefone novo: o que se sabia do grupo pelo número antigo deixa de valer.
  elsif p_id is not null and (n.ddi, n.telefone) is distinct from (v.ddi, v.telefone) then n.no_grupo := null; n.grupo_em := null; end if;
  if p_id is null then insert into public.legendarios select n.*;
  else update public.legendarios l set (numero,nome,top,nascimento,ddi,telefone,email,cidade,estado,igreja,profissao,instagram,marca,fora_manada,nao_enviar,observacoes,no_grupo,grupo_em,atualizado_em,atualizado_por)
    = (n.numero,n.nome,n.top,n.nascimento,n.ddi,n.telefone,n.email,n.cidade,n.estado,n.igreja,n.profissao,n.instagram,n.marca,n.fora_manada,n.nao_enviar,n.observacoes,n.no_grupo,n.grupo_em,n.atualizado_em,n.atualizado_por) where l.id = p_id; end if;
  return json_build_object('status', 'ok', 'id', n.id);
exception when unique_violation then return json_build_object('status', 'ja_existe');
  when check_violation or not_null_violation or datetime_field_overflow or invalid_datetime_format or invalid_text_representation then return json_build_object('status', 'dados_invalidos');
end $$;

create or replace function public.legendario_apaga(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  delete from public.legendarios where id = p_id;
end $$;

/* Lista de um TOP: cria quem não existe e, em quem já existe, só preenche o que está vazio. */
create or replace function public.legendarios_importa(p jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare total int; novos int;
begin
  perform privado.exige('legendarios');
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 2000 then raise exception 'Lista inválida' using errcode = '22023'; end if;
  with x as (select distinct on (r.numero) r.* from jsonb_populate_recordset(null::public.legendarios, p) r order by r.numero),
  g as (insert into public.legendarios as l (numero,nome,top,nascimento,ddi,telefone,email,cidade,estado,igreja,profissao,instagram,atualizado_em,atualizado_por)
    select numero,nome,top,nascimento,coalesce(ddi,'55'),telefone,email,cidade,estado,igreja,profissao,instagram,now(),privado.eu() from x
    on conflict (numero) do update set top = coalesce(l.top, excluded.top), nascimento = coalesce(l.nascimento, excluded.nascimento),
      ddi = case when l.telefone is null then excluded.ddi else l.ddi end, telefone = coalesce(l.telefone, excluded.telefone), email = coalesce(l.email, excluded.email),
      cidade = coalesce(l.cidade, excluded.cidade), estado = coalesce(l.estado, excluded.estado), igreja = coalesce(l.igreja, excluded.igreja),
      profissao = coalesce(l.profissao, excluded.profissao), instagram = coalesce(l.instagram, excluded.instagram)
    returning (xmax = 0) novo)
  select count(*), count(*) filter (where novo) into total, novos from g;
  return json_build_object('status', 'ok', 'novos', novos, 'ja_tinha', total - novos);
exception when check_violation or not_null_violation then return json_build_object('status', 'dados_invalidos');
end $$;

/* Resultado da conferência com o grupo. */
create or replace function public.legendarios_grupo(p_sim uuid[], p_nao uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  update public.legendarios set no_grupo = id = any (p_sim), grupo_em = now() where id = any (p_sim || p_nao);
end $$;

create or replace function public.legendarios_aviso(p_titulo text, p_texto text, p_alvo uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  perform privado.exige('legendarios');
  insert into public.legendarios_avisos (quem, titulo, texto, alvo) values (privado.eu(), trim(p_titulo), trim(p_texto), p_alvo) returning id into i;
  return i;
end $$;
create or replace function public.legendarios_aviso_apaga(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  delete from public.legendarios_avisos where id = p_id;
end $$;
create or replace function public.legendarios_enviou(p_aviso uuid, p_id uuid, p_sim boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  if p_sim then insert into public.legendarios_envios (aviso_id, legendario_id, quem) values (p_aviso, p_id, privado.eu()) on conflict do nothing;
  else delete from public.legendarios_envios where aviso_id = p_aviso and legendario_id = p_id; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['legendarios_lista()','legendario_salvar(uuid,jsonb)','legendario_apaga(uuid)','legendarios_importa(jsonb)','legendarios_grupo(uuid[],uuid[])','legendarios_aviso(text,text,uuid[])','legendarios_aviso_apaga(uuid)','legendarios_enviou(uuid,uuid,boolean)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
notify pgrst, 'reload schema';
