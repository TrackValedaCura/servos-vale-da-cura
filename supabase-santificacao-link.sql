-- =============================================================
-- Santificação: link da reunião gerado na hora (29/12/2026, pedido do Isaque)
-- * Ninguém tem o link antes: o código do dia só passa a valer quando o
--   coordenador geral ou a equipe do ADM toca em "Gerar link" durante a
--   reunião do Google Meet, e vale por pouco tempo (padrão 2 horas, nunca
--   depois da meia-noite de Boa Vista). Gerar de novo troca o código.
-- * Presença dupla: a mesma pessoa só conta uma vez por dia (já era assim)
--   e um aparelho só marca a presença de UMA pessoa por dia.
-- (aplicado no projeto servos-vale-da-cura; pode rodar de novo)
-- =============================================================
alter table public.santificacao_dias add column if not exists link_ate timestamptz;
alter table public.santificacao_dias add column if not exists link_por text;
alter table public.santificacao_presencas add column if not exists aparelho text;
alter table public.santificacao_presencas add column if not exists ip text;

create or replace function public.novo_codigo_santificacao() returns text language sql volatile set search_path = public as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
$$;

-- Os códigos antigos eram conhecidos com antecedência: deixam de valer
do $$ begin
  if exists (select 1 from public.santificacao_dias where length(codigo) < 12) then
    update public.santificacao_dias set codigo = public.novo_codigo_santificacao(), link_ate = null, link_por = null;
  end if;
end $$;

create or replace function privado.hoje_bv() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Boa_Vista')::date
$$;

-- Link de hoje (para quem pode gerar: santificação ou controle do ADM)
create or replace function public.santificacao_link_hoje() returns json
language plpgsql stable security definer set search_path = public as $$
declare d record; v_prox date;
begin
  if not (privado.pode('santificacao') or privado.pode('controle')) then return json_build_object('status', 'sem_permissao'); end if;
  select * into d from santificacao_dias where data = privado.hoje_bv();
  if d.id is null then
    select min(data) into v_prox from santificacao_dias where data > privado.hoje_bv();
    return json_build_object('status', 'sem_dia', 'proximo', v_prox, 'total', (select count(*) from santificacao_dias));
  end if;
  return json_build_object('status', 'ok', 'data', d.data,
    'dia', (select count(*) from santificacao_dias x where x.data <= d.data),
    'total', (select count(*) from santificacao_dias),
    'ativo', d.link_ate is not null and now() <= d.link_ate,
    'codigo', case when d.link_ate is not null and now() <= d.link_ate then d.codigo end,
    'ate', case when d.link_ate is not null and now() <= d.link_ate then d.link_ate end,
    'por', d.link_por,
    'presentes', (select count(*) from santificacao_presencas p where p.dia_id = d.id),
    'inscricoes_abertas', public.inscricoes_estao_abertas());
end $$;

create or replace function public.santificacao_gerar_link(p_minutos int default 120) returns json
language plpgsql volatile security definer set search_path = public as $$
declare d record; v_fim timestamptz := ((privado.hoje_bv() + 1)::timestamp at time zone 'America/Boa_Vista') - interval '1 second';
begin
  if not (privado.pode('santificacao') or privado.pode('controle')) then return json_build_object('status', 'sem_permissao'); end if;
  select * into d from santificacao_dias where data = privado.hoje_bv();
  if d.id is null then return public.santificacao_link_hoje(); end if;
  update santificacao_dias set codigo = public.novo_codigo_santificacao(),
    link_ate = least(now() + make_interval(mins => greatest(15, least(coalesce(p_minutos, 120), 300))), v_fim),
    link_por = (select nome from acessos where id = privado.acesso_id())
  where id = d.id;
  return public.santificacao_link_hoje();
end $$;

create or replace function public.santificacao_fechar_link() returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not (privado.pode('santificacao') or privado.pode('controle')) then return json_build_object('status', 'sem_permissao'); end if;
  update santificacao_dias set link_ate = now() - interval '1 second' where data = privado.hoje_bv() and link_ate >= now();
  return public.santificacao_link_hoje();
end $$;

revoke execute on function public.santificacao_link_hoje(), public.santificacao_gerar_link(int), public.santificacao_fechar_link() from public, anon;
grant execute on function public.santificacao_link_hoje(), public.santificacao_gerar_link(int), public.santificacao_fechar_link() to authenticated;

-- Público: o link é válido agora? (sem dados de ninguém)
create or replace function public.chamada_status(p_codigo text) returns json
language sql stable security definer set search_path = public as $$
  select coalesce((
    select json_build_object('valido', true,
      'ativo', d.data = privado.hoje_bv() and d.link_ate is not null and now() <= d.link_ate,
      'hoje', d.data = privado.hoje_bv(),
      'data', d.data,
      'dia', (select count(*) from santificacao_dias x where x.data <= d.data),
      'total', (select count(*) from santificacao_dias),
      'inscricoes_abertas', public.inscricoes_estao_abertas())
    from santificacao_dias d where d.codigo = upper(trim(p_codigo)) and length(trim(p_codigo)) >= 12
  ), json_build_object('valido', false))
$$;

-- Versão antiga da página (sem aparelho): pede para atualizar
create or replace function public.registrar_presenca(p_codigo text, p_numero text, p_nome text) returns json
language sql stable security definer set search_path = public as $$ select json_build_object('status', 'atualize') $$;

-- Público: registrar presença.
-- Responde: ok | ja_registrada | link_invalido | link_expirado | inscricoes_abertas | nao_encontrado | nao_selecionado | aparelho_usado
create or replace function public.registrar_presenca(p_codigo text, p_numero text, p_nome text, p_aparelho text) returns json
language plpgsql security definer set search_path = public as $$
declare d record; v_dia_num int; v_total int; r record; v_ok int; v_outro text; v_ap text := nullif(left(trim(coalesce(p_aparelho, '')), 64), '');
begin
  if length(trim(coalesce(p_codigo, ''))) < 12 then return json_build_object('status', 'link_invalido'); end if;
  select * into d from santificacao_dias where codigo = upper(trim(p_codigo));
  if d.id is null then return json_build_object('status', 'link_invalido'); end if;
  if public.inscricoes_estao_abertas() then return json_build_object('status', 'inscricoes_abertas'); end if;
  if d.data <> privado.hoje_bv() or d.link_ate is null or now() > d.link_ate or d.encerrada then
    return json_build_object('status', 'link_expirado', 'data', d.data);
  end if;
  if v_ap is null then return json_build_object('status', 'atualize'); end if;
  select count(*) into v_dia_num from santificacao_dias x where x.data <= d.data;
  select count(*) into v_total from santificacao_dias;

  select i.id, i.nome, i.status, i.area_selecionada into r
  from inscricoes i
  where length(so_digitos(p_numero)) > 0
    and so_digitos(i.numero_legendario) = so_digitos(p_numero)
    and public.nome_confere(p_nome, i.nome)
  order by (i.status = 'selecionado' and i.area_selecionada is not null) desc, i.created_at desc
  limit 1;

  if r.id is null then return json_build_object('status', 'nao_encontrado'); end if;
  if r.status <> 'selecionado' or r.area_selecionada is null then return json_build_object('status', 'nao_selecionado'); end if;

  -- Um aparelho marca a presença de uma pessoa só por dia
  select split_part(i.nome, ' ', 1) into v_outro
  from santificacao_presencas p join inscricoes i on i.id = p.inscricao_id
  where p.dia_id = d.id and p.aparelho = v_ap and p.inscricao_id <> r.id limit 1;
  if v_outro is not null then return json_build_object('status', 'aparelho_usado', 'nome', v_outro); end if;

  insert into santificacao_presencas (dia_id, inscricao_id, origem, nome_digitado, aparelho, ip)
  values (d.id, r.id, 'chamada', left(p_nome, 160), v_ap,
          left(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), 60))
  on conflict (dia_id, inscricao_id) do nothing;
  get diagnostics v_ok = row_count;

  return json_build_object(
    'status', case when v_ok = 0 then 'ja_registrada' else 'ok' end,
    'nome', split_part(r.nome, ' ', 1),
    'dia', v_dia_num, 'total', v_total, 'data', d.data,
    'area', case when exists (select 1 from areas_internas a where a.id = r.area_selecionada) then null else r.area_selecionada end
  );
end $$;
revoke execute on function public.registrar_presenca(text, text, text, text) from public;
grant execute on function public.registrar_presenca(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
