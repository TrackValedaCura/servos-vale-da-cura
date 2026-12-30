-- Curso Training Day: inscrição com comprovante do pagamento, conferência, chamada no dia e certificado.
-- Rodar depois de supabase-plataforma.sql, supabase-legendarios.sql e supabase-santificacao-link.sql. Só acrescenta.
-- Quem anexa o comprovante já está dentro. O certificado sai para quem também respondeu à chamada da reunião online.
-- O comprovante é dado financeiro: a pessoa só envia, e só o coordenador do movimento abre; ele pode recusar um arquivo errado.
-- Nenhum dado pessoal, nem a chave Pix, nem o link do grupo ficam neste arquivo, que é público.

create table if not exists public.curso_config (
  id int primary key default 1 check (id = 1), data date not null default '2027-01-30', hora time not null default '09:00', horas int not null default 3 check (horas between 1 and 99),
  valor numeric(8,2) not null default 150 check (valor >= 0), pix text check (char_length(pix) between 3 and 120), abertas boolean not null default true,
  grupo text check (grupo ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$'),   -- só aparece para quem anexou o comprovante
  link_codigo text, link_ate timestamptz, link_por text
);
insert into public.curso_config default values on conflict do nothing;
create table if not exists public.curso_inscritos (
  id uuid primary key default gen_random_uuid(), criado_em timestamptz not null default now(),
  nome text not null check (char_length(nome) between 5 and 120), numero text not null unique check (numero ~ '^\d{1,10}$'),
  comprovante text[] not null default '{}', enviado_em timestamptz, recusa text check (char_length(recusa) <= 300),
  pago_em timestamptz, pago_por text,                                       -- marcado pela coordenação, com ou sem comprovante aqui
  presente_em timestamptz, presente_por text, aparelho text, ip text,         -- presente_por vazio: a própria pessoa respondeu
  cert_em timestamptz, baixa boolean not null default false,                  -- baixa: foi este curso que marcou o certificado como entregue
  incluido_por text
);
create table if not exists privado.curso_envios (pasta uuid primary key default gen_random_uuid(), inscrito_id uuid not null references public.curso_inscritos(id), expira timestamptz not null default now() + interval '2 hours');
alter table public.curso_config enable row level security;
alter table public.curso_inscritos enable row level security;
alter table privado.curso_envios enable row level security;
revoke all on public.curso_config, public.curso_inscritos, privado.curso_envios from public, anon, authenticated;

create or replace function privado.curso_pode() returns boolean language sql stable security definer set search_path = '' as $$ select privado.pode('acessos') $$;
create or replace function privado.curso_exige() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not privado.curso_pode() then raise exception 'Sem permissão' using errcode = '42501'; end if; end $$;

/* ---------- Página pública ---------- */
create or replace function public.curso_abre() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('data', data, 'hoje', privado.hoje_bv(), 'hora', to_char(hora, 'HH24:MI'), 'horas', horas, 'valor', valor, 'pix', pix, 'abertas', abertas and data >= privado.hoje_bv()) from public.curso_config
$$;
-- Está em dia: anexou o comprovante e ele não foi recusado, ou a coordenação marcou como pago.
create or replace function privado.curso_em_dia(i public.curso_inscritos) returns boolean language sql immutable set search_path = '' as $$
  select i.pago_em is not null or i.enviado_em is not null and i.recusa is null
$$;
-- O que a própria pessoa vê. O comprovante não volta para o aparelho.
create or replace function privado.curso_estado(p_id uuid) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('status', 'ok', 'nome', i.nome, 'numero', i.numero, 'recusa', i.recusa, 'pago', privado.curso_em_dia(i), 'presente', i.presente_em is not null, 'certificado', i.cert_em is not null,
    'grupo', case when privado.curso_em_dia(i) then (select grupo from public.curso_config) end) from public.curso_inscritos i where i.id = p_id
$$;
-- Quem é: número e nome (dois nomes iguais aos da inscrição). Quem erra muito espera 15 minutos.
create or replace function privado.curso_quem(p_numero text, p_nome text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare n text := public.so_digitos(p_numero);
begin
  if privado.bloqueado('curso:' || n, 10) or privado.bloqueado(privado.origem() || ':curso', 80) then raise exception 'Muitas tentativas. Espere 15 minutos.' using errcode = 'P0001'; end if;
  return (select id from public.curso_inscritos where numero = n and privado.nomes_iguais(nome, p_nome) >= 2);
end $$;
create or replace function privado.curso_errou(p_numero text) returns void language sql volatile security definer set search_path = '' as $$
  insert into privado.tentativas (chave) values ('curso:' || public.so_digitos(p_numero)), (privado.origem() || ':curso')
$$;
create or replace function public.curso_entra(p_numero text, p_nome text) returns json language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.curso_quem(p_numero, p_nome);
begin
  if v is null then perform privado.curso_errou(p_numero); return json_build_object('status', 'nao_encontrado'); end if;
  return privado.curso_estado(v);
end $$;
-- Inscreve, ou reconhece quem já se inscreveu, e abre a pasta de uso único para o comprovante.
create or replace function public.curso_inscreve(p_nome text, p_numero text) returns json language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.curso_quem(p_numero, p_nome); n text := public.so_digitos(p_numero); k text := privado.origem() || ':cursoinsc'; r uuid;
begin
  if v is null then
    if exists (select 1 from public.curso_inscritos where numero = n) then perform privado.curso_errou(p_numero); return json_build_object('status', 'ja_existe'); end if;
    if not (select abertas and data >= privado.hoje_bv() from public.curso_config) then return json_build_object('status', 'fechada'); end if;
    if privado.nomes_iguais(p_nome, p_nome) < 2 then return json_build_object('status', 'dados_invalidos'); end if;
    if privado.bloqueado(k, 80) then return json_build_object('status', 'bloqueado'); end if;
    insert into privado.tentativas (chave) values (k);
    insert into public.curso_inscritos (nome, numero) values (regexp_replace(trim(p_nome), '\s+', ' ', 'g'), n) returning id into v;
  end if;
  if (select count(*) from privado.curso_envios where inscrito_id = v and expira > now()) >= 10 then return json_build_object('status', 'bloqueado'); end if;
  insert into privado.curso_envios (inscrito_id) values (v) returning pasta into r;
  return json_build_object('status', 'ok', 'pasta', r);
exception when unique_violation then return json_build_object('status', 'ja_existe');
  when check_violation or not_null_violation then return json_build_object('status', 'dados_invalidos');
end $$;
-- Junta os arquivos que chegaram. Um envio novo tira a recusa anterior; os últimos nove arquivos ficam guardados.
create or replace function privado.curso_junta(p_pasta uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare arq text[]; v uuid;
begin
  select inscrito_id into v from privado.curso_envios where pasta = p_pasta and expira > now();
  if v is null then raise exception 'Envio expirado' using errcode = 'P0001'; end if;
  select array_agg(name order by name) into arq from storage.objects where bucket_id = 'curso' and name like p_pasta::text || '/%';
  if arq is null then raise exception 'Nenhum arquivo chegou' using errcode = 'P0001'; end if;
  update public.curso_inscritos set comprovante = (arq || comprovante)[1:9], enviado_em = now(), recusa = null where id = v;
  update privado.curso_envios set expira = now() where pasta = p_pasta; -- uso único
  perform privado.curso_ajusta(v);
  return v;
end $$;
create or replace function public.curso_conclui_envio(p_pasta uuid) returns json language plpgsql security definer set search_path = '' as $$
declare v uuid := privado.curso_junta(p_pasta);
begin return privado.curso_estado(v); end $$;

/* ---------- Certificado: sai sozinho quando a pessoa está em dia e respondeu à chamada ---------- */
-- Dá baixa também no certificado do Training Day pedido a quem vai servir. Se a coordenação voltar atrás, desfaz o que fez aqui.
create or replace function privado.curso_ajusta(v uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.curso_inscritos; ja boolean;
begin
  select * into r from public.curso_inscritos where id = v for update;
  if r.id is null or (privado.curso_em_dia(r) and r.presente_em is not null) = (r.cert_em is not null) then return; end if;
  if r.cert_em is null then
    ja := exists (select 1 from privado.certificados_entregues where numero = r.numero and train_day is not null)
      or exists (select 1 from public.inscricoes i where public.so_digitos(i.numero_legendario) = r.numero and coalesce((i.docs ->> 'train_day')::boolean, false));
    update public.inscricoes i set docs = coalesce(i.docs, '{}') || '{"train_day":true}' where public.so_digitos(i.numero_legendario) = r.numero and public.nome_confere(r.nome, i.nome) and not coalesce((i.docs ->> 'train_day')::boolean, false);
    insert into privado.certificados_entregues as e (numero, nome, train_day) values (r.numero, r.nome, now()) on conflict (numero) do update set train_day = coalesce(e.train_day, now());
    update public.curso_inscritos set cert_em = now(), baixa = not ja where id = v;
  else
    if r.baixa then
      update public.inscricoes i set docs = i.docs - 'train_day' where public.so_digitos(i.numero_legendario) = r.numero and public.nome_confere(r.nome, i.nome);
      update privado.certificados_entregues set train_day = null where numero = r.numero;
    end if;
    update public.curso_inscritos set cert_em = null, baixa = false where id = v;
  end if;
end $$;

/* ---------- Chamada: link gerado na hora, só no dia do curso ---------- */
create or replace function public.curso_chamada(p_codigo text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('valido', c.link_codigo is not null and c.link_codigo = upper(trim(p_codigo)), 'ativo', coalesce(c.link_codigo = upper(trim(p_codigo)) and now() <= c.link_ate, false), 'data', c.data) from public.curso_config c
$$;
create or replace function public.curso_presenca(p_codigo text, p_numero text, p_nome text, p_aparelho text) returns json language plpgsql security definer set search_path = '' as $$
declare c public.curso_config; r public.curso_inscritos; ap text := nullif(left(trim(p_aparelho), 64), ''); outro text; k text := privado.origem() || ':cursocham';
begin
  select * into c from public.curso_config;
  if c.link_codigo is null or c.link_codigo is distinct from upper(trim(p_codigo)) then return json_build_object('status', 'link_invalido'); end if;
  if c.link_ate is null or now() > c.link_ate then return json_build_object('status', 'link_expirado'); end if;
  if ap is null then return json_build_object('status', 'atualize'); end if;
  if privado.bloqueado(k, 80) then return json_build_object('status', 'bloqueado'); end if;
  select * into r from public.curso_inscritos where numero = public.so_digitos(p_numero) and public.nome_confere(p_nome, nome);
  if r.id is null then insert into privado.tentativas (chave) values (k); return json_build_object('status', 'nao_encontrado'); end if;
  select split_part(nome, ' ', 1) into outro from public.curso_inscritos where aparelho = ap and id <> r.id and presente_em is not null limit 1;
  if outro is not null then return json_build_object('status', 'aparelho_usado', 'nome', outro); end if;
  update public.curso_inscritos set presente_em = now(), presente_por = null, aparelho = ap, ip = left(substr(privado.origem(), 4), 60) where id = r.id and presente_em is null;
  perform privado.curso_ajusta(r.id);
  return json_build_object('status', 'ok', 'nome', split_part(r.nome, ' ', 1), 'pago', privado.curso_em_dia(r));
end $$;

/* ---------- Painel do coordenador do movimento ---------- */
create or replace function public.curso_lista() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.curso_exige();
  return (select json_build_object('hoje', privado.hoje_bv(), 'data', c.data, 'hora', to_char(c.hora, 'HH24:MI'), 'horas', c.horas, 'valor', c.valor, 'pix', c.pix, 'abertas', c.abertas, 'grupo', c.grupo,
    'codigo', case when now() <= c.link_ate then c.link_codigo end, 'ate', case when now() <= c.link_ate then c.link_ate end,
    'lista', (select coalesce(json_agg(to_jsonb(i) - 'aparelho' - 'ip' - 'baixa' || jsonb_build_object('em_dia', privado.curso_em_dia(i), 'whatsapp', (select public.so_digitos(l.ddi || l.telefone) from public.legendarios l where l.numero = i.numero and privado.nomes_iguais(l.nome, i.nome) >= 2 limit 1)) order by i.criado_em desc), '[]') from public.curso_inscritos i)) from public.curso_config c);
end $$;
/* Só mexe no que veio: pago, recusa, presente, nome, numero. */
create or replace function public.curso_marca(p_id uuid, p jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare q text := privado.eu();
begin
  perform privado.curso_exige();
  -- Mudou o número: solta a baixa do número antigo antes.
  if p ? 'numero' and exists (select 1 from public.curso_inscritos where id = p_id and cert_em is not null and numero <> public.so_digitos(p ->> 'numero')) then return json_build_object('status', 'tem_certificado'); end if;
  update public.curso_inscritos i set
    pago_em = case when nullif(trim(p ->> 'recusa'), '') is not null then null when not p ? 'pago' then i.pago_em when (p ->> 'pago')::boolean then coalesce(i.pago_em, now()) end, pago_por = case when not p ? 'pago' then i.pago_por when (p ->> 'pago')::boolean then coalesce(i.pago_por, q) end,
    recusa = case when p ? 'recusa' then nullif(trim(p ->> 'recusa'), '') when (p ->> 'pago')::boolean then null else i.recusa end,
    presente_em = case when not p ? 'presente' then i.presente_em when (p ->> 'presente')::boolean then coalesce(i.presente_em, now()) end, presente_por = case when not p ? 'presente' then i.presente_por when (p ->> 'presente')::boolean and i.presente_em is null then q when (p ->> 'presente')::boolean then i.presente_por end,
    aparelho = case when p ? 'presente' and not (p ->> 'presente')::boolean then null else i.aparelho end,
    nome = coalesce(nullif(regexp_replace(trim(p ->> 'nome'), '\s+', ' ', 'g'), ''), i.nome), numero = coalesce(nullif(public.so_digitos(p ->> 'numero'), ''), i.numero)
    where id = p_id;
  if not found then return json_build_object('status', 'nao_encontrado'); end if;
  perform privado.curso_ajusta(p_id);
  return json_build_object('status', 'ok');
exception when unique_violation then return json_build_object('status', 'ja_existe');
  when check_violation or invalid_text_representation or datetime_field_overflow or invalid_datetime_format then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.curso_poe(p_nome text, p_numero text, p_pago boolean) returns json language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform privado.curso_exige();
  insert into public.curso_inscritos (nome, numero, pago_em, pago_por, incluido_por) values (regexp_replace(trim(p_nome), '\s+', ' ', 'g'), public.so_digitos(p_numero), case when p_pago then now() end, case when p_pago then privado.eu() end, privado.eu()) returning id into v;
  return json_build_object('status', 'ok', 'id', v);
exception when unique_violation then return json_build_object('status', 'ja_existe'); when check_violation then return json_build_object('status', 'dados_invalidos');
end $$;
create or replace function public.curso_painel_envio(p_id uuid, p_pasta uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  perform privado.curso_exige();
  if p_pasta is not null then perform privado.curso_junta(p_pasta); return p_pasta; end if;
  insert into privado.curso_envios (inscrito_id) values (p_id) returning pasta into r; return r;
end $$;
create or replace function public.curso_config_salva(p jsonb) returns json language plpgsql security definer set search_path = '' as $$
begin
  perform privado.curso_exige();
  update public.curso_config set data = coalesce((p ->> 'data')::date, data), hora = coalesce((p ->> 'hora')::time, hora), horas = coalesce((p ->> 'horas')::int, horas), valor = coalesce((p ->> 'valor')::numeric, valor),
    pix = case when p ? 'pix' then nullif(trim(p ->> 'pix'), '') else pix end, grupo = case when p ? 'grupo' then nullif(trim(p ->> 'grupo'), '') else grupo end, abertas = coalesce((p ->> 'abertas')::boolean, abertas) where id = 1;
  return json_build_object('status', 'ok');
exception when check_violation or invalid_text_representation or datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range then return json_build_object('status', 'dados_invalidos');
end $$;
-- p_minutos vazio encerra o link. Gerar de novo troca o código.
create or replace function public.curso_link(p_minutos int default null) returns json language plpgsql security definer set search_path = '' as $$
begin
  perform privado.curso_exige();
  if p_minutos is null then update public.curso_config set link_codigo = null, link_ate = null where id = 1; return json_build_object('status', 'ok'); end if;
  if (select data from public.curso_config) <> privado.hoje_bv() then return json_build_object('status', 'fora_do_dia'); end if;
  update public.curso_config set link_codigo = public.novo_codigo_santificacao(), link_por = privado.eu(), link_ate = now() + make_interval(mins => greatest(15, least(p_minutos, 300))) where id = 1;
  return json_build_object('status', 'ok');
end $$;

/* ---------- Comprovantes: pasta fechada e própria ---------- */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('curso', 'curso', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif']) on conflict (id) do nothing;
create or replace function privado.curso_envio_ok(p_nome text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_nome ~ '^[0-9a-f-]{36}/0[1-3]\.[a-z]{3,4}$' and exists (select 1 from privado.curso_envios where pasta::text = split_part(p_nome, '/', 1) and expira > now())
$$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'envio do comprovante do curso') then
    create policy "envio do comprovante do curso" on storage.objects for insert to anon, authenticated with check (bucket_id = 'curso' and privado.curso_envio_ok(name));
    create policy "coordenador do movimento abre comprovantes" on storage.objects for select to authenticated using (bucket_id = 'curso' and privado.curso_pode());
  end if;
end $$;

/* ---------- Permissões de execução ---------- */
do $$ declare f text; begin
  foreach f in array array['curso_abre()','curso_entra(text,text)','curso_inscreve(text,text)','curso_conclui_envio(uuid)','curso_chamada(text)','curso_presenca(text,text,text,text)'] loop
    execute 'revoke execute on function public.' || f || ' from public'; execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
  foreach f in array array['curso_lista()','curso_marca(uuid,jsonb)','curso_poe(text,text,boolean)','curso_painel_envio(uuid,uuid)','curso_config_salva(jsonb)','curso_link(int)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  foreach f in array array['curso_exige()','curso_estado(uuid)','curso_em_dia(public.curso_inscritos)','curso_quem(text,text)','curso_errou(text)','curso_junta(uuid)','curso_ajusta(uuid)','curso_pode()','curso_envio_ok(text)'] loop
    execute 'revoke execute on function privado.' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function privado.curso_pode() to authenticated;
grant execute on function privado.curso_envio_ok(text) to anon, authenticated;
notify pgrst, 'reload schema';

-- Números de quem já se inscreveu, para a aba Legendários não chamar de novo. Só para quem tem 'legendarios'.
create or replace function public.curso_numeros() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  return (select coalesce(json_agg(i.numero), '[]') from public.curso_inscritos i where privado.curso_em_dia(i));
end $$;
revoke execute on function public.curso_numeros() from public, anon;
grant execute on function public.curso_numeros() to authenticated;
notify pgrst, 'reload schema';
