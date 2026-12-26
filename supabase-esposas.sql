-- Pré-inscrição das esposas dos legendários e painel da coordenação delas.
-- Rodar depois de supabase-legendarios.sql e de supabase-esposas-previa.sql. Só acrescenta: não muda nenhuma tabela nem função que já existe.
-- Zerar para o próximo TOP NÃO apaga estas tabelas, e as fotos ficam em uma pasta separada da triagem.
-- Nenhum dado pessoal pode ficar neste arquivo, que é público.

create table if not exists public.esposas_config (id int primary key default 1 check (id = 1), abertas boolean not null default true);
insert into public.esposas_config default values on conflict do nothing;
create table if not exists public.esposas_areas (
  id uuid primary key default gen_random_uuid(), nome text not null check (char_length(nome) between 2 and 40),
  descr text check (char_length(descr) <= 80), ativa boolean not null default true, criada_em timestamptz not null default clock_timestamp()
);
-- As áreas do formulário de voluntárias do TOP 1908. A coordenação muda pelo painel.
insert into public.esposas_areas (nome, descr) select x.n, x.d from (values
  ('Vendas', 'Loja oficial, de quarta a domingo'), ('Recepção', 'Acolhimento e credenciamento'), ('Intercessão', 'Oração antes e durante o TOP e live de 21 dias'), ('Mídia', 'Comunicação, redes sociais, lives, fotos e vídeos'),
  ('Logística', 'Organização, montagem e desmontagem'), ('Relações Públicas', 'Acolhimento das esposas, cronograma, brindes e entrevistas'), ('Cantina', 'Vendas na quinta e no domingo'), ('Ornamentação', 'Decoração e ambientação')
) x(n, d) where not exists (select 1 from public.esposas_areas);

create table if not exists public.esposas (
  id            uuid primary key,                          -- nasce no aparelho: reenviar a mesma ficha não duplica
  criado_em     timestamptz not null default now(),
  nome          text not null check (char_length(nome) between 5 and 120),
  whatsapp      text not null unique check (whatsapp ~ '^\d{10,11}$'),
  foto          text,
  igreja        text not null check (char_length(igreja) between 2 and 120),
  pastor        text not null check (char_length(pastor) between 2 and 120),
  pastor_whatsapp text not null check (pastor_whatsapp ~ '^\d{10,11}$' and pastor_whatsapp <> whatsapp),
  serve_igreja  text check (char_length(serve_igreja) between 2 and 120),   -- vazio: não serve em nenhuma área da igreja
  marido_nome   text not null check (char_length(marido_nome) between 2 and 120),
  marido_numero text not null check (marido_numero ~ '^\d{1,10}$'),
  area_1        uuid not null references public.esposas_areas(id),
  area_2        uuid references public.esposas_areas(id) check (area_2 <> area_1),
  historico     jsonb not null default '{}' check (jsonb_typeof(historico) = 'object'),   -- { área: vezes }; vazio: nunca serviu
  historico_outra text check (char_length(historico_outra) <= 80),
  no_grupo      boolean not null default false,
  area_selecionada uuid references public.esposas_areas(id),
  selecionada_por text, selecionada_em timestamptz,
  observacoes   text check (char_length(observacoes) <= 1000),
  atualizado_em timestamptz, atualizado_por text
);
-- Quem coordena as esposas entra com o próprio WhatsApp e a data de nascimento. Fica separado da equipe do TOP:
-- não dá acesso a nada dos legendários e não cria ficha na triagem.
create table if not exists public.esposas_equipe (
  id uuid primary key default gen_random_uuid(), nome text not null check (char_length(nome) between 2 and 120),
  whatsapp text not null unique check (whatsapp ~ '^\d{10,11}$'), doc_hash text not null, criado_em timestamptz not null default now(),
  area uuid references public.esposas_areas(id)   -- vazia: coordena todas as áreas
);
create table if not exists privado.esposas_sessoes (
  sessao text primary key, equipe_id uuid not null references public.esposas_equipe(id) on delete cascade, expira timestamptz not null
);
create table if not exists privado.esposas_fotos (pasta uuid primary key default gen_random_uuid(), expira timestamptz not null default now() + interval '6 hours');
alter table public.esposas_config enable row level security;
alter table public.esposas_areas enable row level security;
alter table public.esposas enable row level security;
alter table public.esposas_equipe enable row level security;
alter table privado.esposas_sessoes enable row level security;
alter table privado.esposas_fotos enable row level security;
revoke all on public.esposas_config, public.esposas_areas, public.esposas, public.esposas_equipe, privado.esposas_sessoes, privado.esposas_fotos from public, anon, authenticated;

/* ---------- Permissões ---------- */
-- Coordenação geral: escolhe quem coordena as esposas.
create or replace function privado.esposas_geral() returns boolean
language sql stable security definer set search_path = '' as $$ select privado.pode('acessos') or privado.pode('legendarios') $$;
-- Nome de quem está no painel; vazio para quem não pode entrar.
create or replace function privado.esposas_quem() returns text
language sql stable security definer set search_path = '' as $$
  select case when privado.esposas_geral() then privado.eu() else
    (select e.nome from privado.esposas_sessoes s join public.esposas_equipe e on e.id = s.equipe_id where s.expira > now() and s.sessao = auth.jwt() ->> 'session_id') end
$$;
create or replace function privado.esposas_exige(p_geral boolean default false) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if privado.esposas_quem() is null or p_geral and not privado.esposas_geral() then raise exception 'Sem permissão' using errcode = '42501'; end if;
end $$;

-- Área de quem coordena uma só. Vazia: vê e mexe em todas.
create or replace function privado.esposas_minha_area() returns uuid
language sql stable security definer set search_path = '' as $$
  select case when not privado.esposas_geral() then
    (select e.area from privado.esposas_sessoes s join public.esposas_equipe e on e.id = s.equipe_id where s.expira > now() and s.sessao = auth.jwt() ->> 'session_id') end
$$;
-- O que vale para todas (áreas, abrir e fechar, excluir ficha) não é de quem coordena uma área só.
create or replace function privado.esposas_exige_todas() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.esposas_exige();
  if privado.esposas_minha_area() is not null then raise exception 'Só a coordenação geral das esposas' using errcode = 'P0001'; end if;
end $$;

create or replace function public.esposas_entrar(p_whatsapp text, p_nascimento text) returns json
language plpgsql security definer set search_path = '' as $$
declare e public.esposas_equipe; w text := public.so_digitos(p_whatsapp); d text := public.so_digitos(p_nascimento); s text := auth.jwt() ->> 'session_id';
begin
  if s is null then return json_build_object('status', 'sem_login'); end if;
  if privado.bloqueado('esp:' || w, 5) or privado.bloqueado('ses:' || s, 5) or privado.bloqueado(privado.origem() || ':esposas', 20) then return json_build_object('status', 'bloqueado'); end if;
  select * into e from public.esposas_equipe where whatsapp = w;
  if e.id is null or length(d) <> 8 or e.doc_hash <> extensions.crypt(d, e.doc_hash) then
    insert into privado.tentativas (chave) values ('esp:' || w), ('ses:' || s), (privado.origem() || ':esposas');
    return json_build_object('status', 'nao_autorizado');
  end if;
  delete from privado.esposas_sessoes where expira < now();
  insert into privado.esposas_sessoes values (s, e.id, now() + interval '12 hours') on conflict (sessao) do update set equipe_id = excluded.equipe_id, expira = excluded.expira;
  delete from privado.tentativas where chave in ('esp:' || w, 'ses:' || s);
  return json_build_object('status', 'ok');
end $$;
create or replace function public.esposas_sair() returns void
language sql security definer set search_path = '' as $$ delete from privado.esposas_sessoes where sessao = auth.jwt() ->> 'session_id' $$;

/* ---------- Página pública ---------- */
create or replace function public.esposas_abre() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('abertas', (select abertas from public.esposas_config), 'areas',
    (select coalesce(json_agg(json_build_object('id', id, 'nome', nome, 'descr', descr) order by criada_em), '[]') from public.esposas_areas where ativa))
$$;
-- Vazio: esse WhatsApp já tem pré-inscrição, e a foto nem sobe.
create or replace function public.esposas_foto_abre(p_whatsapp text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k text := privado.origem() || ':foto_esposa'; r uuid;
begin
  if not (select abertas from public.esposas_config) then raise exception 'Inscrições fechadas' using errcode = 'P0001'; end if;
  if privado.bloqueado(k, 100) then raise exception 'Muitos envios. Tente mais tarde.' using errcode = 'P0001'; end if;
  insert into privado.tentativas (chave) values (k);
  if exists (select 1 from public.esposas where whatsapp = public.so_digitos(p_whatsapp)) then return null; end if;
  delete from privado.esposas_fotos where expira < now();
  insert into privado.esposas_fotos default values returning pasta into r;
  return r;
end $$;
create or replace function public.esposa_inscreve(p jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare v public.esposas; k text := privado.origem() || ':esposa'; pasta_foto uuid; h jsonb;
begin
  if exists (select 1 from public.esposas where id = (p ->> 'id')::uuid and whatsapp = public.so_digitos(p ->> 'whatsapp')) then return json_build_object('status', 'ok'); end if;
  if not (select abertas from public.esposas_config) then return json_build_object('status', 'fechada'); end if;
  if privado.bloqueado(k, 60) then return json_build_object('status', 'bloqueado'); end if;
  insert into privado.tentativas (chave) values (k);
  if exists (select 1 from public.esposas where whatsapp = public.so_digitos(p ->> 'whatsapp')) then return json_build_object('status', 'ja_existe'); end if;
  -- A foto só vale se nasceu na pasta de uso único e o arquivo chegou.
  select f.pasta into pasta_foto from privado.esposas_fotos f where f.pasta = (p ->> 'pasta')::uuid and f.expira > now()
    and exists (select 1 from storage.objects o where o.bucket_id = 'esposas' and o.name = f.pasta::text || '/01.jpg');
  if pasta_foto is null then return json_build_object('status', 'sem_foto'); end if;
  if not exists (select 1 from public.esposas_areas where ativa and id = (p ->> 'area_1')::uuid)
    or p ->> 'area_2' is not null and not exists (select 1 from public.esposas_areas where ativa and id = (p ->> 'area_2')::uuid) then return json_build_object('status', 'area_mudou'); end if;
  select coalesce(jsonb_object_agg(j.a, least(j.n::int, 99)), '{}') into h from jsonb_each_text(coalesce(p -> 'historico', '{}')) j(a, n)
    where j.n ~ '^[1-9]\d{0,2}$' and (j.a = 'outra' or exists (select 1 from public.esposas_areas x where x.id::text = j.a));
  insert into public.esposas (id, nome, whatsapp, foto, igreja, pastor, pastor_whatsapp, serve_igreja, marido_nome, marido_numero, area_1, area_2, historico, historico_outra) values (
    (p ->> 'id')::uuid, trim(p ->> 'nome'), public.so_digitos(p ->> 'whatsapp'), pasta_foto::text || '/01.jpg', trim(p ->> 'igreja'), trim(p ->> 'pastor'), public.so_digitos(p ->> 'pastor_whatsapp'), nullif(trim(p ->> 'serve_igreja'), ''),
    trim(p ->> 'marido_nome'), public.so_digitos(p ->> 'marido_numero'), (p ->> 'area_1')::uuid, (p ->> 'area_2')::uuid, h, case when h ? 'outra' then nullif(trim(p ->> 'historico_outra'), '') end);
  delete from privado.esposas_fotos where pasta = pasta_foto;
  return json_build_object('status', 'ok');
exception when unique_violation then return json_build_object('status', 'ja_existe');
  when check_violation or not_null_violation or invalid_text_representation then return json_build_object('status', 'dados_invalidos');
end $$;

/* ---------- Painel da coordenação ---------- */
create or replace function public.esposas_lista() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.esposas_exige();
  return json_build_object('quem', privado.esposas_quem(), 'geral', privado.esposas_geral(), 'minha_area', privado.esposas_minha_area(), 'abertas', (select abertas from public.esposas_config),
    'areas', (select coalesce(json_agg(json_build_object('id', id, 'nome', nome, 'descr', descr, 'ativa', ativa) order by criada_em), '[]') from public.esposas_areas),
    -- Do cadastro do marido sai só o resultado da conferência, nunca os dados dele.
    'lista', (select coalesce(json_agg(to_jsonb(e) || jsonb_build_object('marido', case when m.iguais is null then 'sem_ficha' when m.iguais >= 2 then 'confere' else 'diferente' end) order by e.criado_em desc), '[]')
      from public.esposas e cross join lateral (select max(privado.nomes_iguais(x.nome, e.marido_nome)) iguais from (
        select l.nome from public.legendarios l where l.numero = e.marido_numero union all
        select i.nome from public.inscricoes i where public.so_digitos(i.numero_legendario) = e.marido_numero) x) m));
end $$;
/* Só mexe no que veio: no_grupo, observacoes, area_selecionada (nula tira a seleção). */
create or replace function public.esposa_marca(p_id uuid, p jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare q text := privado.esposas_quem(); a uuid; m uuid := privado.esposas_minha_area();
begin
  perform privado.esposas_exige();
  a := (p ->> 'area_selecionada')::uuid;
  -- Quem coordena uma área só põe na própria equipe quem está livre, e só tira da própria equipe.
  if m is not null and p ? 'area_selecionada' and (a is not null and a <> m or exists (select 1 from public.esposas where id = p_id and area_selecionada <> m)) then return json_build_object('status', 'outra_area'); end if;
  update public.esposas e set no_grupo = coalesce((p ->> 'no_grupo')::boolean, e.no_grupo),
    observacoes = case when p ? 'observacoes' then nullif(trim(p ->> 'observacoes'), '') else e.observacoes end,
    area_selecionada = case when p ? 'area_selecionada' then a else e.area_selecionada end,
    selecionada_por = case when not p ? 'area_selecionada' then e.selecionada_por when a is not null then q end,
    selecionada_em = case when not p ? 'area_selecionada' then e.selecionada_em when a is not null then now() end,
    atualizado_em = now(), atualizado_por = q where e.id = p_id;
  return json_build_object('status', case when found then 'ok' else 'nao_encontrada' end);
exception when check_violation or foreign_key_violation or invalid_text_representation then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.esposa_apaga(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin perform privado.esposas_exige_todas(); delete from public.esposas where id = p_id; end $$;
create or replace function public.esposas_abertas(p_sim boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin perform privado.esposas_exige_todas(); update public.esposas_config set abertas = p_sim where id = 1; end $$;
/* Área nova (sem p_id) ou alterada. Tirar uma área só a esconde: as fichas antigas continuam certas. */
create or replace function public.esposas_area(p_id uuid, p_nome text, p_descr text, p_ativa boolean) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.esposas_exige_todas();
  if p_ativa and exists (select 1 from public.esposas_areas where ativa and privado.limpa(nome) = privado.limpa(p_nome) and id is distinct from p_id) then return json_build_object('status', 'ja_existe'); end if;
  if p_id is null then insert into public.esposas_areas (nome, descr) values (trim(p_nome), nullif(trim(p_descr), ''));
  else update public.esposas_areas set nome = trim(p_nome), descr = nullif(trim(p_descr), ''), ativa = p_ativa where id = p_id; end if;
  return json_build_object('status', 'ok');
exception when check_violation or not_null_violation then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.esposas_equipe_lista() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.esposas_exige(true);
  return (select coalesce(json_agg(json_build_object('id', id, 'nome', nome, 'whatsapp', whatsapp, 'area', area) order by criado_em), '[]') from public.esposas_equipe);
end $$;
create or replace function public.esposas_equipe_poe(p_nome text, p_whatsapp text, p_nascimento text, p_area uuid default null) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := public.so_digitos(p_nascimento);
begin
  perform privado.esposas_exige(true);
  if length(d) <> 8 then return json_build_object('status', 'dados_invalidos'); end if;
  insert into public.esposas_equipe (nome, whatsapp, doc_hash, area) values (trim(p_nome), public.so_digitos(p_whatsapp), extensions.crypt(d, extensions.gen_salt('bf', 9)), p_area);
  return json_build_object('status', 'ok');
exception when unique_violation then return json_build_object('status', 'ja_existe');
  when check_violation or not_null_violation or foreign_key_violation then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.esposas_equipe_tira(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin perform privado.esposas_exige(true); delete from public.esposas_equipe where id = p_id; end $$;

/* ---------- Pré-cadastro: quem já conhecemos por planilha e ainda não se inscreveu ---------- */
-- Só para quem coordena todas as áreas. "inscrita": já fez a pré-inscrição, achada pelo WhatsApp dela, ou pelo número do marido com o mesmo primeiro nome.
create or replace function public.esposas_previa_lista() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.esposas_exige_todas();
  return (select coalesce(json_agg(json_build_object('id', v.id, 'nome', v.nome, 'whatsapp', v.whatsapp, 'marido_nome', v.marido_nome, 'marido_numero', v.marido_numero, 'conferir', v.conferir,
      'original', case when v.conferir is not null then v.original end, 'servicos', v.servicos, 'voluntaria', v.voluntaria,
      'inscrita', exists (select 1 from public.esposas e where e.whatsapp = v.whatsapp or e.marido_numero = v.marido_numero and (v.nome is null or split_part(privado.limpa(e.nome), ' ', 1) = split_part(privado.limpa(v.nome), ' ', 1)))) order by privado.limpa(v.nome), v.chave), '[]') from public.esposas_previa v);
end $$;
/* Corrige nome e WhatsApp. Salvar vale como conferido, desde que os dois estejam preenchidos. */
create or replace function public.esposa_previa_corrige(p_id uuid, p_nome text, p_whatsapp text) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := nullif(trim(p_nome), ''); w text := nullif(public.so_digitos(p_whatsapp), '');
begin
  perform privado.esposas_exige_todas();
  update public.esposas_previa set nome = n, whatsapp = w, atualizado_em = now(), atualizado_por = privado.esposas_quem(),
    conferir = nullif(concat_ws('; ', case when n is null then 'falta o nome dela' end, case when w is null then 'falta um WhatsApp válido' end), '') where id = p_id;
  return json_build_object('status', case when found then 'ok' else 'nao_encontrada' end);
exception when check_violation then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.esposa_previa_apaga(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin perform privado.esposas_exige_todas(); delete from public.esposas_previa where id = p_id; end $$;

/* ---------- Fotos: pasta fechada e própria. A pessoa só envia; só o painel das esposas abre. ---------- */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('esposas', 'esposas', false, 5242880, array['image/jpeg']) on conflict (id) do nothing;
create or replace function privado.esposas_foto_ok(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.esposas_fotos where p_nome in (pasta::text || '/01.jpg', pasta::text || '/02.jpg') and expira > now())
$$;
drop policy if exists "envio da foto da esposa" on storage.objects;
create policy "envio da foto da esposa" on storage.objects for insert to anon, authenticated with check (bucket_id = 'esposas' and privado.esposas_foto_ok(name));
drop policy if exists "coordenacao das esposas abre fotos" on storage.objects;
create policy "coordenacao das esposas abre fotos" on storage.objects for select to authenticated using (bucket_id = 'esposas' and privado.esposas_quem() is not null);
drop policy if exists "coordenacao das esposas apaga fotos" on storage.objects;
create policy "coordenacao das esposas apaga fotos" on storage.objects for delete to authenticated using (bucket_id = 'esposas' and privado.esposas_quem() is not null and privado.esposas_minha_area() is null);

/* ---------- Permissões de execução ---------- */
do $$ declare f text; begin
  foreach f in array array['esposas_abre()','esposas_foto_abre(text)','esposa_inscreve(jsonb)'] loop
    execute 'revoke execute on function public.' || f || ' from public'; execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
  foreach f in array array['esposas_entrar(text,text)','esposas_sair()','esposas_lista()','esposa_marca(uuid,jsonb)','esposa_apaga(uuid)','esposas_abertas(boolean)','esposas_area(uuid,text,text,boolean)','esposas_equipe_lista()','esposas_equipe_poe(text,text,text,uuid)','esposas_equipe_tira(uuid)','esposas_previa_lista()','esposa_previa_corrige(uuid,text,text)','esposa_previa_apaga(uuid)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke execute on function privado.esposas_geral(), privado.esposas_quem(), privado.esposas_minha_area(), privado.esposas_exige_todas(), privado.esposas_exige(boolean), privado.esposas_foto_ok(text) from public, anon, authenticated;
grant execute on function privado.esposas_foto_ok(text) to anon, authenticated;
grant execute on function privado.esposas_quem(), privado.esposas_minha_area() to authenticated;
notify pgrst, 'reload schema';
