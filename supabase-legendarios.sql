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
-- Esposa ou outro contato que a pessoa informou. As mensagens nunca vão para estes contatos.
alter table public.legendarios add column if not exists contato_nome text check (char_length(contato_nome) <= 120);
alter table public.legendarios add column if not exists contato_tel text check (char_length(contato_tel) <= 25);
alter table public.legendarios add column if not exists contato_email text check (char_length(contato_email) <= 160);
-- Quem serviu conosco e se formou em outro TOP também tem ficha.
alter table public.legendarios add column if not exists formado_aqui boolean not null default true;
alter table public.legendarios add column if not exists sede text check (char_length(sede) <= 80);
-- O que a própria pessoa declarou sobre serviços anteriores, que podem ser em outros TOPs.
alter table public.legendarios add column if not exists declarado text check (char_length(declarado) <= 200);
alter table public.legendarios add column if not exists habilidades text check (char_length(habilidades) <= 300);
alter table public.legendarios add column if not exists area_indicada text check (char_length(area_indicada) <= 60);
alter table public.legendarios add column if not exists igreja_grupo text check (char_length(igreja_grupo) <= 80);
-- Curso para servir (Training Day e Global Service). Vazio = o sistema deduz.
alter table public.legendarios add column if not exists curso text check (curso in ('fez','um','nao'));
-- Convite para se inscrever: quando, por quem e para qual TOP. No TOP seguinte, o convite antigo deixa de contar.
alter table public.legendarios add column if not exists convite_em timestamptz;
alter table public.legendarios add column if not exists convite_por text;
alter table public.legendarios add column if not exists convite_evento text;
-- Já está no grupo de WhatsApp do curso: fica fora dos envios por enquanto. Não quer dizer que fez o curso.
alter table public.legendarios add column if not exists grupo_curso boolean not null default false;
-- Sem número próprio: usa o da esposa. Não entra nos grupos nem nos convites para eles.
alter table public.legendarios add column if not exists tel_esposa boolean not null default false;
-- Serviu, mas não se sabe em quais TOPs: o total de vezes e a área. Os TOPs conhecidos já entram nesse total.
alter table public.legendarios add column if not exists serviu_vezes smallint check (serviu_vezes between 1 and 50), add column if not exists serviu_area text check (char_length(serviu_area) <= 60);
-- Convite para o curso Training Day, separado do convite para se inscrever.
alter table public.legendarios add column if not exists chamado_curso_em timestamptz;
alter table public.legendarios add column if not exists chamado_curso_por text;
-- Link do grupo do curso. É privado: fica só aqui no banco, nunca escrever neste arquivo.
create table if not exists public.legendarios_links (
  id int primary key default 1 check (id = 1),
  training text check (training ~ '^https://chat\.whatsapp\.com/\S+$' and char_length(training) <= 200),
  atualizado_em timestamptz, atualizado_por text
);
alter table public.legendarios_links add column if not exists manada text check (manada ~ '^https://chat\.whatsapp\.com/\S+$' and char_length(manada) <= 200);
-- Convite para entrar no grupo da Manada.
alter table public.legendarios add column if not exists chamado_manada_em timestamptz;
alter table public.legendarios add column if not exists chamado_manada_por text;
alter table public.legendarios_links enable row level security;
revoke all on public.legendarios_links from public, anon, authenticated;
create table if not exists public.legendarios_servicos (
  legendario_id uuid not null references public.legendarios(id) on delete cascade,
  top text not null check (top ~ '^\d{1,6}$'), area text not null, presente boolean not null,
  numero_informado text,   -- só quando a planilha trouxe um número diferente do da ficha
  primary key (legendario_id, top)
);
alter table public.legendarios_servicos enable row level security;
revoke all on public.legendarios_servicos from public, anon, authenticated;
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
    'lista', (with n as materialized (select public.so_digitos(numero_legendario) numero, right(public.so_digitos(whatsapp), 8) tel, split_part(privado.limpa(x.nome), ' ', 1) primeiro,
        not exists (select 1 from public.legendarios z where z.numero = public.so_digitos(x.numero_legendario)) solto,
        x.id, x.nome, x.nascimento, x.created_at, x.igreja, x.pastor, x.train_day, x.top_service_global from public.inscricoes x)
      select coalesce(json_agg(to_jsonb(l) - 'criado_em' || jsonb_build_object('inscrito', i.numero is not null, 'insc_numero', nullif(i.numero, l.numero), 'convidado', l.convite_evento is not distinct from (select evento_nome from public.configuracao limit 1) and l.convite_em is not null, 'insc_igreja', i.igreja, 'insc_pastor', i.pastor, 'insc_td', i.train_day, 'insc_gs', i.top_service_global, 'certificados', i.certs, 'servicos',
        (select coalesce(jsonb_agg(jsonb_build_object('top', s.top, 'area', s.area, 'presente', s.presente, 'outro', s.numero_informado) order by s.top::int), '[]') from public.legendarios_servicos s where s.legendario_id = l.id)) order by lower(l.nome)), '[]')
      -- Vale o número. Se ele foi digitado errado e não é de outra ficha, vale o mesmo telefone ou nascimento com o mesmo nome.
      from public.legendarios l left join lateral (select n.*, (select count(*) from public.pessoas x, jsonb_object_keys(x.certificados) where x.inscricao_id = n.id) certs from n
        where n.numero = l.numero or (n.solto and (n.tel = right(l.telefone, 8) or n.nascimento = l.nascimento)
          and n.primeiro = split_part(privado.limpa(l.nome), ' ', 1) and privado.nomes_iguais(n.nome, l.nome) >= 2)
        order by n.numero = l.numero desc, n.created_at desc limit 1) i on true),
    'evento', (select json_build_object('nome', evento_nome, 'data', evento_data, 'prazo', prazo, 'abertas', inscricoes_abertas and (prazo is null or prazo > now())) from public.configuracao limit 1),
    'link_curso', (select training from public.legendarios_links),
    'link_manada', (select manada from public.legendarios_links),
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
  else v.id := gen_random_uuid(); v.ddi := '55'; v.fora_manada := false; v.nao_enviar := false; v.grupo_curso := false; v.tel_esposa := false; v.formado_aqui := true; v.criado_em := now(); end if;
  select jsonb_object_agg(k, case when jsonb_typeof(x) = 'string' then to_jsonb(nullif(trim(x #>> '{}'), '')) else x end) into p from jsonb_each(p) j(k, x)
    where k in ('numero','nome','top','nascimento','ddi','telefone','email','cidade','estado','igreja','profissao','instagram','marca','fora_manada','nao_enviar','observacoes','no_grupo','contato_nome','contato_tel','contato_email','sede','area_indicada','igreja_grupo','curso','grupo_curso','tel_esposa','serviu_vezes','serviu_area');
  n := jsonb_populate_record(v, coalesce(p, '{}'));
  n.atualizado_em := now(); n.atualizado_por := privado.eu();
  if n.no_grupo is distinct from v.no_grupo then n.grupo_em := now();
  -- Telefone novo: o que se sabia do grupo pelo número antigo deixa de valer.
  elsif p_id is not null and (n.ddi, n.telefone) is distinct from (v.ddi, v.telefone) then n.no_grupo := null; n.grupo_em := null; end if;
  if p_id is null then insert into public.legendarios select n.*;
  else update public.legendarios l set (numero,nome,top,nascimento,ddi,telefone,email,cidade,estado,igreja,profissao,instagram,marca,fora_manada,nao_enviar,observacoes,no_grupo,grupo_em,atualizado_em,atualizado_por,contato_nome,contato_tel,contato_email,sede,area_indicada,igreja_grupo,curso,grupo_curso,tel_esposa,serviu_vezes,serviu_area)
    = (n.numero,n.nome,n.top,n.nascimento,n.ddi,n.telefone,n.email,n.cidade,n.estado,n.igreja,n.profissao,n.instagram,n.marca,n.fora_manada,n.nao_enviar,n.observacoes,n.no_grupo,n.grupo_em,n.atualizado_em,n.atualizado_por,n.contato_nome,n.contato_tel,n.contato_email,n.sede,n.area_indicada,n.igreja_grupo,n.curso,n.grupo_curso,n.tel_esposa,n.serviu_vezes,n.serviu_area) where l.id = p_id; end if;
  return json_build_object('status', 'ok', 'id', n.id);
exception when unique_violation then return json_build_object('status', 'ja_existe');
  when check_violation or not_null_violation or datetime_field_overflow or invalid_datetime_format or invalid_text_representation then return json_build_object('status', 'dados_invalidos');
end $$;

-- Serviço registrado à mão, para quem foi isento e não veio na planilha. Área nula tira o registro.
create or replace function public.legendario_servico(p_id uuid, p_top text, p_area text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  if p_area is null then delete from public.legendarios_servicos where legendario_id = p_id and top = p_top;
  else
    if trim(p_area) = '' or char_length(p_area) > 60 then return json_build_object('status', 'dados_invalidos'); end if;
    insert into public.legendarios_servicos (legendario_id, top, area, presente) values (p_id, p_top, trim(p_area), true)
      on conflict (legendario_id, top) do update set area = excluded.area, presente = true;
  end if;
  update public.legendarios set atualizado_em = now(), atualizado_por = privado.eu() where id = p_id;
  return json_build_object('status', 'ok');
exception when check_violation or foreign_key_violation or not_null_violation then return json_build_object('status', 'dados_invalidos');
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
declare total int; novos int; q record; outros text[];
begin
  perform privado.exige('legendarios');
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 2000 then raise exception 'Lista inválida' using errcode = '22023'; end if;
  -- Quem serviu com o número digitado errado já pode ter ficha: a lista de formados é que manda no número.
  for q in select l.id, l.numero antigo, y.numero certo from public.legendarios l join jsonb_populate_recordset(null::public.legendarios, p) y on y.numero <> l.numero and y.nascimento = l.nascimento
      and split_part(privado.limpa(y.nome), ' ', 1) = split_part(privado.limpa(l.nome), ' ', 1) and privado.nomes_iguais(y.nome, l.nome) >= 2
    where not l.formado_aqui and not exists (select 1 from public.legendarios o where o.numero = y.numero) loop
    update public.legendarios_servicos set numero_informado = coalesce(numero_informado, q.antigo) where legendario_id = q.id;
    update public.legendarios set numero = q.certo where id = q.id;
  end loop;
  -- Número que já está na ficha de outro homem: não mistura os dados, avisa.
  select array_agg(y.nome) into outros from jsonb_populate_recordset(null::public.legendarios, p) y join public.legendarios l on l.numero = y.numero
    where not (l.nascimento is null or l.nascimento = y.nascimento or l.telefone = y.telefone or privado.nomes_iguais(l.nome, y.nome) >= 2);
  with x as (select distinct on (r.numero) r.* from jsonb_populate_recordset(null::public.legendarios, p) r where r.nome <> all (coalesce(outros, '{}')) order by r.numero),
  g as (insert into public.legendarios as l (numero,nome,top,nascimento,ddi,telefone,email,cidade,estado,igreja,profissao,instagram,contato_nome,contato_tel,contato_email,atualizado_em,atualizado_por)
    select numero,nome,top,nascimento,coalesce(ddi,'55'),telefone,email,cidade,estado,igreja,profissao,instagram,contato_nome,contato_tel,contato_email,now(),privado.eu() from x
    on conflict (numero) do update set formado_aqui = true, fora_manada = l.fora_manada and l.formado_aqui, top = coalesce(l.top, excluded.top), nascimento = coalesce(l.nascimento, excluded.nascimento),
      ddi = case when l.telefone is null then excluded.ddi else l.ddi end, telefone = coalesce(l.telefone, excluded.telefone), email = coalesce(l.email, excluded.email),
      cidade = coalesce(l.cidade, excluded.cidade), estado = coalesce(l.estado, excluded.estado), igreja = coalesce(l.igreja, excluded.igreja),
      profissao = coalesce(l.profissao, excluded.profissao), instagram = coalesce(l.instagram, excluded.instagram),
      contato_nome = coalesce(l.contato_nome, excluded.contato_nome), contato_tel = coalesce(l.contato_tel, excluded.contato_tel), contato_email = coalesce(l.contato_email, excluded.contato_email)
    returning (xmax = 0) novo)
  select count(*), count(*) filter (where novo) into total, novos from g;
  return json_build_object('status', 'ok', 'novos', novos, 'ja_tinha', total - novos, 'sem_ficha', coalesce(outros, '{}'));
exception when check_violation or not_null_violation then return json_build_object('status', 'dados_invalidos');
end $$;

create or replace function privado.limpa(t text) returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(translate(lower(coalesce(t, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', ' ', 'g'))
$$;
create or replace function privado.nomes_iguais(a text, b text) returns int language sql immutable set search_path = '' as $$
  select count(*)::int from (select unnest(string_to_array(privado.limpa(a), ' ')) intersect select unnest(string_to_array(privado.limpa(b), ' '))) x(p) where length(p) > 2
$$;
/* O nome do ingresso muda a cada TOP: aqui vira a área. As áreas internas saem do banco, nunca deste arquivo. */
create or replace function privado.area_do_ingresso(t text) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select a.nome from public.areas_internas a where ' ' || privado.limpa(t) || ' ' like '% ' || privado.limpa(a.nome) || ' %' limit 1),
    case when x ~ 'coord' then 'Coordenação' when x ~ 'segur' then 'Segurança' when x ~ 'event' then 'Eventos' when x ~ 'hakun' then 'Hakunas' when x ~ 'midia' then 'Mídias'
      when x ~ 'radio|comunic' then 'Comunicação' when x ~ 'louvor' then 'Louvor' when x ~ '\mqap\M' then 'QAP' when x ~ '\mdoc\M|interces' then 'DOC' when x ~ '\madm\M' then 'ADM' when x ~ '\mlog' then 'Logística'
      else left(coalesce(nullif(trim(t), ''), 'Sem área'), 60) end) from (select privado.limpa(t) x) y
$$;

/* Planilha de quem serviu. Acha a ficha pelo número, com o nome conferindo; senão, por nascimento ou telefone junto com o nome. Quem não tem ficha ganha uma. */
create or replace function public.legendarios_importa_servicos(p jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare r record; i uuid; n text; novos int := 0; total int := 0; conferir int := 0; sem text[] := '{}';
begin
  perform privado.exige('legendarios');
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 3000 then raise exception 'Lista inválida' using errcode = '22023'; end if;
  for r in select * from jsonb_to_recordset(p) x(numero text, nome text, nascimento date, ddi text, telefone text, email text, cidade text, estado text, igreja text, sede text, declarado text, habilidades text,
      contato_nome text, contato_tel text, contato_email text, top text, ingresso text, presente boolean) order by x.top::int desc, x.presente desc loop
    i := null;
    select l.id into i from public.legendarios l where l.numero = r.numero and privado.nomes_iguais(l.nome, r.nome) >= 1 and (privado.nomes_iguais(l.nome, r.nome) >= 2 or l.nascimento = r.nascimento or l.telefone = r.telefone);
    if i is null then
      select l.id into i from public.legendarios l where (l.nascimento = r.nascimento and split_part(privado.limpa(l.nome), ' ', 1) = split_part(privado.limpa(r.nome), ' ', 1))
        or (l.telefone = r.telefone and privado.nomes_iguais(l.nome, r.nome) >= 2) order by privado.nomes_iguais(l.nome, r.nome) desc limit 1;
    end if;
    if i is null then
      insert into public.legendarios (numero,nome,nascimento,ddi,telefone,email,cidade,estado,igreja,sede,contato_nome,contato_tel,contato_email,formado_aqui,fora_manada,atualizado_em,atualizado_por)
        values (r.numero,r.nome,r.nascimento,coalesce(r.ddi,'55'),r.telefone,r.email,r.cidade,r.estado,r.igreja,r.sede,r.contato_nome,r.contato_tel,r.contato_email,false,coalesce(r.sede,'') !~* 'vale da cura',now(),privado.eu())
        on conflict (numero) do nothing returning id into i;
      if i is null then sem := sem || r.nome; continue; end if;   -- número de outra pessoa
      novos := novos + 1;
    end if;
    select numero into n from public.legendarios where id = i;
    update public.legendarios set declarado = coalesce(declarado, r.declarado), sede = coalesce(sede, r.sede), habilidades = coalesce(habilidades, r.habilidades) where id = i;
    insert into public.legendarios_servicos as s values (i, r.top, privado.area_do_ingresso(r.ingresso), r.presente, nullif(r.numero, n))
      on conflict (legendario_id, top) do update set area = excluded.area, presente = excluded.presente, numero_informado = excluded.numero_informado where excluded.presente >= s.presente;
    total := total + 1; if n <> r.numero then conferir := conferir + 1; end if;
  end loop;
  return json_build_object('status', 'ok', 'novos', novos, 'servicos', total, 'conferir', conferir, 'sem_ficha', sem);
exception when check_violation or not_null_violation then return json_build_object('status', 'dados_invalidos');
end $$;

/* Resultado da conferência com o grupo. */
create or replace function public.legendarios_grupo(p_sim uuid[], p_nao uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  update public.legendarios set no_grupo = id = any (p_sim), grupo_em = now() where id = any (p_sim || p_nao);
end $$;

/* Marca quem já recebeu o convite para se inscrever no TOP aberto. */
create or replace function public.legendario_convidou(p_id uuid, p_sim boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  update public.legendarios set convite_em = case when p_sim then now() end, convite_por = case when p_sim then privado.eu() end,
    convite_evento = case when p_sim then (select evento_nome from public.configuracao limit 1) end where id = p_id;
end $$;

create or replace function public.legendario_chamou_curso(p_id uuid, p_sim boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  update public.legendarios set chamado_curso_em = case when p_sim then now() end, chamado_curso_por = case when p_sim then privado.eu() end where id = p_id;
end $$;
create or replace function public.legendario_chamou_manada(p_id uuid, p_sim boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  update public.legendarios set chamado_manada_em = case when p_sim then now() end, chamado_manada_por = case when p_sim then privado.eu() end where id = p_id;
  -- Uma marca só: vale também para a mensagem comum que levou o link da Manada, e o contrário em legendarios_enviou.
  if p_sim then insert into public.legendarios_envios (aviso_id, legendario_id, quem)
    select a.id, p_id, privado.eu() from public.legendarios_avisos a, public.legendarios_links k where p_id = any (a.alvo) and position(k.manada in a.texto) > 0 on conflict do nothing;
  else delete from public.legendarios_envios e using public.legendarios_avisos a, public.legendarios_links k where e.legendario_id = p_id and a.id = e.aviso_id and position(k.manada in a.texto) > 0; end if;
end $$;
create or replace function public.legendarios_guarda_link_manada(p_link text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  insert into public.legendarios_links (id, manada, atualizado_em, atualizado_por) values (1, nullif(trim(p_link), ''), now(), privado.eu())
    on conflict (id) do update set manada = excluded.manada, atualizado_em = excluded.atualizado_em, atualizado_por = excluded.atualizado_por;
  return json_build_object('status', 'ok');
exception when check_violation then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.legendarios_guarda_link(p_link text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  insert into public.legendarios_links (id, training, atualizado_em, atualizado_por) values (1, nullif(trim(p_link), ''), now(), privado.eu())
    on conflict (id) do update set training = excluded.training, atualizado_em = excluded.atualizado_em, atualizado_por = excluded.atualizado_por;
  return json_build_object('status', 'ok');
exception when check_violation then return json_build_object('status', 'dados_invalidos');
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
  if exists (select 1 from public.legendarios_avisos a, public.legendarios_links k where a.id = p_aviso and position(k.manada in a.texto) > 0) then
    update public.legendarios set chamado_manada_em = case when p_sim then now() end, chamado_manada_por = case when p_sim then privado.eu() end where id = p_id;
  end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['legendarios_lista()','legendario_salvar(uuid,jsonb)','legendario_apaga(uuid)','legendario_servico(uuid,text,text)','legendarios_importa(jsonb)','legendarios_importa_servicos(jsonb)','legendarios_grupo(uuid[],uuid[])','legendario_convidou(uuid,boolean)','legendario_chamou_curso(uuid,boolean)','legendarios_guarda_link(text)','legendario_chamou_manada(uuid,boolean)','legendarios_guarda_link_manada(text)','legendarios_aviso(text,text,uuid[])','legendarios_aviso_apaga(uuid)','legendarios_enviou(uuid,uuid,boolean)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke execute on function privado.limpa(text), privado.nomes_iguais(text,text), privado.area_do_ingresso(text) from public, anon, authenticated;
select privado.preenche_pista(); -- pista de quem já se inscreveu e se formou aqui
notify pgrst, 'reload schema';
