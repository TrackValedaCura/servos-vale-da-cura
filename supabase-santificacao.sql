-- =============================================================
-- Chamada da santificação (reuniões online na semana antes do TOP)
-- O servo selecionado confirma presença em chamada.html (nome + nº de legendário)
-- enquanto a coordenação deixa a chamada do dia aberta. Painel: santificacao.html.
-- (aplicado no projeto servos-vale-da-cura em 21/12/2026; pode rodar de novo)
-- =============================================================

-- Limite de faltas: com este número de faltas (ou mais) o servo fica inapto
alter table public.configuracao add column if not exists santificacao_limite_faltas int not null default 2;

-- Dias de santificação (datas editáveis no painel)
create table if not exists public.santificacao_dias (
  id          bigint generated always as identity primary key,
  data        date not null unique,
  titulo      text,
  aberta_em   timestamptz,           -- quando a chamada foi aberta
  aberta_ate  timestamptz,           -- chamada aceita presença até este horário
  encerrada   boolean not null default false  -- dia concluído: quem não marcou levou falta
);

-- Presenças (uma por servo por dia)
create table if not exists public.santificacao_presencas (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  dia_id        bigint not null references public.santificacao_dias(id) on delete cascade,
  inscricao_id  uuid not null references public.inscricoes(id) on delete cascade,
  origem        text not null default 'chamada' check (origem in ('chamada','coordenador')),
  nome_digitado text,
  marcado_por   text,
  unique (dia_id, inscricao_id)
);

-- 5 dias padrão na semana antes do TOP 2034 (25 a 28/03/2027); a coordenação ajusta no painel
insert into public.santificacao_dias (data, titulo)
select d::date, null from generate_series('2027-03-20'::date, '2027-03-24'::date, interval '1 day') d
where not exists (select 1 from public.santificacao_dias);

alter table public.santificacao_dias      enable row level security;
alter table public.santificacao_presencas enable row level security;

drop policy if exists "coordenador gerencia dias" on public.santificacao_dias;
create policy "coordenador gerencia dias" on public.santificacao_dias for all to authenticated
  using (public.is_coordenador()) with check (public.is_coordenador());
drop policy if exists "coordenador gerencia presencas" on public.santificacao_presencas;
create policy "coordenador gerencia presencas" on public.santificacao_presencas for all to authenticated
  using (public.is_coordenador()) with check (public.is_coordenador());

revoke all on public.santificacao_dias, public.santificacao_presencas from anon, authenticated;
grant select, insert, update, delete on public.santificacao_dias, public.santificacao_presencas to authenticated;

-- Nome sem acento, minúsculo, só letras e espaços
create or replace function public.nome_normal(t text) returns text language sql immutable set search_path = public as $$
  select trim(regexp_replace(translate(lower(coalesce(t, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z ]+', ' ', 'g'))
$$;

-- Algum nome (3+ letras) digitado aparece no nome da pré-inscrição?
create or replace function public.nome_confere(digitado text, cadastrado text) returns boolean
language sql immutable set search_path = public as $$
  select exists (
    select 1 from unnest(string_to_array(public.nome_normal(digitado), ' ')) p
    where length(p) >= 3 and p = any (string_to_array(public.nome_normal(cadastrado), ' '))
  )
$$;

-- Dia com chamada aberta agora (ou nenhum). A chamada só funciona depois que as pré-inscrições fecharem.
create or replace function public.santificacao_dia_aberto() returns bigint
language sql stable security definer set search_path = public as $$
  select id from santificacao_dias
  where not public.inscricoes_estao_abertas()
    and aberta_ate is not null and now() <= aberta_ate and not encerrada
  order by data desc limit 1
$$;
revoke execute on function public.santificacao_dia_aberto() from public, anon;

-- Público: a chamada está aberta? (sem dados de ninguém)
create or replace function public.chamada_status() returns json
language sql stable security definer set search_path = public as $$
  select coalesce((
    select json_build_object('aberta', true, 'dia', (select count(*) from santificacao_dias x where x.data <= d.data),
                             'total', (select count(*) from santificacao_dias), 'data', d.data, 'ate', d.aberta_ate)
    from santificacao_dias d where d.id = public.santificacao_dia_aberto()
  ), json_build_object('aberta', false, 'inscricoes_abertas', public.inscricoes_estao_abertas(), 'total', (select count(*) from santificacao_dias)))
$$;
revoke execute on function public.chamada_status() from public;
grant execute on function public.chamada_status() to anon, authenticated;

-- Público: registrar presença. Só para quem foi SELECIONADO e com a chamada aberta.
-- Responde: ok | ja_registrada | inscricoes_abertas | fechada | nao_encontrado | nao_selecionado
create or replace function public.registrar_presenca(p_numero text, p_nome text) returns json
language plpgsql security definer set search_path = public as $$
declare v_dia bigint; v_dia_num int; v_total int; r record; v_ok int;
begin
  if public.inscricoes_estao_abertas() then return json_build_object('status', 'inscricoes_abertas'); end if;
  v_dia := public.santificacao_dia_aberto();
  if v_dia is null then return json_build_object('status', 'fechada'); end if;
  select count(*) into v_dia_num from santificacao_dias x where x.data <= (select data from santificacao_dias where id = v_dia);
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

  insert into santificacao_presencas (dia_id, inscricao_id, origem, nome_digitado)
  values (v_dia, r.id, 'chamada', left(p_nome, 160))
  on conflict (dia_id, inscricao_id) do nothing;
  get diagnostics v_ok = row_count;

  return json_build_object(
    'status', case when v_ok = 0 then 'ja_registrada' else 'ok' end,
    'nome', split_part(r.nome, ' ', 1),
    'dia', v_dia_num, 'total', v_total,
    'area', case when exists (select 1 from areas_internas a where a.id = r.area_selecionada) then null else r.area_selecionada end,
    'presencas', (select count(*) from santificacao_presencas p where p.inscricao_id = r.id)
  );
end $$;
revoke execute on function public.registrar_presenca(text, text) from public;
grant execute on function public.registrar_presenca(text, text) to anon, authenticated;

-- Tempo real no painel da santificação
do $$ begin alter publication supabase_realtime add table public.santificacao_presencas; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.santificacao_dias; exception when duplicate_object then null; end $$;

-- Zerar para o próximo TOP também guarda e apaga as presenças e reabre os dias
create or replace function public.zerar_para_proximo_top(confirmacao text, quem text default null) returns int
language plpgsql security definer set search_path = public as $$
declare ev text; n int;
begin
  if not public.is_coordenador() then raise exception 'Sem permissão'; end if;
  if confirmacao is distinct from 'ZERAR' then raise exception 'Confirmação incorreta'; end if;
  select evento_nome into ev from configuracao where id = 1;
  insert into arquivo (evento, tipo, dados) select ev, 'inscricao', to_jsonb(i) from inscricoes i;
  get diagnostics n = row_count;
  insert into arquivo (evento, tipo, dados) select ev, 'historico', to_jsonb(h) from historico h;
  insert into arquivo (evento, tipo, dados)
    select ev, 'santificacao', to_jsonb(p) || jsonb_build_object('data', d.data) from santificacao_presencas p join santificacao_dias d on d.id = p.dia_id;
  delete from santificacao_presencas where true;
  update santificacao_dias set aberta_em = null, aberta_ate = null, encerrada = false where true;
  delete from inscricoes where true;
  delete from historico where true;
  insert into historico (quem, acao, detalhe) values (coalesce(quem, '?'), 'zerou o painel para o próximo TOP', ev || ' · ' || n || ' inscrições guardadas no arquivo');
  return n;
end $$;
revoke execute on function public.zerar_para_proximo_top(text, text) from public, anon;
grant execute on function public.zerar_para_proximo_top(text, text) to authenticated;

notify pgrst, 'reload schema';
