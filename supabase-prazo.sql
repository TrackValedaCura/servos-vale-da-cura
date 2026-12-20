-- =============================================================
-- Prazo das inscrições + reaproveitar para o próximo TOP
-- (já aplicado no projeto servos-vale-da-cura em 20/12; pode rodar de novo)
-- =============================================================

-- Configuração do evento atual (uma linha só)
create table if not exists public.configuracao (
  id int primary key default 1 check (id = 1),
  evento_nome text not null default 'TOP 2034 · Track Vale da Cura',
  evento_data text not null default '25 a 28 de março · Boa Vista/RR',
  inscricoes_abertas boolean not null default true,
  prazo timestamptz default '2027-02-28 23:59:59-04',
  atualizado_por text,
  atualizado_em timestamptz default now()
);
insert into public.configuracao (id) values (1) on conflict (id) do nothing;
alter table public.configuracao enable row level security;
drop policy if exists "todos leem configuracao" on public.configuracao;
create policy "todos leem configuracao" on public.configuracao for select to anon, authenticated using (true);
drop policy if exists "coordenador edita configuracao" on public.configuracao;
create policy "coordenador edita configuracao" on public.configuracao for update to authenticated using (public.is_coordenador()) with check (public.is_coordenador());
grant select on public.configuracao to anon, authenticated;
grant update on public.configuracao to authenticated;

create or replace function public.inscricoes_estao_abertas() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select inscricoes_abertas and (prazo is null or now() <= prazo) from configuracao where id = 1), true)
$$;
grant execute on function public.inscricoes_estao_abertas() to anon, authenticated;

-- Depois do prazo (ou com as inscrições fechadas) o banco recusa novas pré-inscrições
drop policy if exists "publico envia pre-inscricao" on public.inscricoes;
create policy "publico envia pre-inscricao" on public.inscricoes
  for insert to anon, authenticated
  with check (public.inscricoes_estao_abertas() and cpf is not null and status = 'pendente' and area_selecionada is null
              and selecionado_por is null and docs = '{}'::jsonb and observacoes is null);

-- Arquivo: guarda uma cópia de tudo antes de zerar para o próximo TOP
create table if not exists public.arquivo (
  id bigint generated always as identity primary key,
  arquivado_em timestamptz not null default now(),
  evento text,
  tipo text not null,
  dados jsonb not null
);
alter table public.arquivo enable row level security;
drop policy if exists "coordenador le arquivo" on public.arquivo;
create policy "coordenador le arquivo" on public.arquivo for select to authenticated using (public.is_coordenador());
grant select on public.arquivo to authenticated;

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
  delete from inscricoes where true;
  delete from historico where true;
  insert into historico (quem, acao, detalhe) values (coalesce(quem, '?'), 'zerou o painel para o próximo TOP', ev || ' · ' || n || ' inscrições guardadas no arquivo');
  return n;
end $$;
revoke execute on function public.zerar_para_proximo_top(text, text) from public, anon;
grant execute on function public.zerar_para_proximo_top(text, text) to authenticated;

notify pgrst, 'reload schema';
