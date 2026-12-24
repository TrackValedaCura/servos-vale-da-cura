-- =============================================================
-- Áreas internas (só o painel vê) + consulta pública da situação da inscrição
-- (aplicado no projeto servos-vale-da-cura em 20/12/2026; pode rodar de novo)
-- As áreas internas são cadastradas direto no banco e NÃO ficam neste arquivo.
-- =============================================================
create table if not exists public.areas_internas (
  id    text primary key check (id ~ '^[a-z0-9_]+$'),
  nome  text not null,
  descr text,
  ordem int not null default 0
);
alter table public.areas_internas enable row level security;
drop policy if exists "coordenador le areas internas" on public.areas_internas;
create policy "coordenador le areas internas" on public.areas_internas for select to authenticated using (public.is_coordenador());
revoke all on public.areas_internas from anon, authenticated;
grant select on public.areas_internas to authenticated;

alter table public.inscricoes add column if not exists foto text; -- regras em supabase-plataforma.sql

-- Consulta pública: nº de legendário + data de nascimento.
-- Devolve só a situação (a área, se for uma área pública, e se já tem foto). Nenhum dado pessoal.
create or replace function public.consultar_inscricao(p_numero text, p_nascimento date)
returns json language sql stable security definer set search_path = public as $$
  with r as (
    select i.status, i.area_selecionada, i.foto is not null foto
    from inscricoes i
    where so_digitos(i.numero_legendario) = so_digitos(p_numero)
      and length(so_digitos(p_numero)) > 0
      and i.nascimento = p_nascimento
    order by i.created_at desc
    limit 1
  )
  select case
    when not exists (select 1 from r) then json_build_object('status', 'nao_encontrada')
    when (select status from r) = 'selecionado' and (select area_selecionada from r) is not null then
      json_build_object('status', 'selecionado', 'foto', (select foto from r),
        'area', case when exists (select 1 from areas_internas a where a.id = (select area_selecionada from r)) then null
                     else (select area_selecionada from r) end)
    else json_build_object('status', 'aguardando', 'foto', (select foto from r))
  end
$$;
revoke execute on function public.consultar_inscricao(text, date) from public;
grant execute on function public.consultar_inscricao(text, date) to anon, authenticated;

notify pgrst, 'reload schema';
