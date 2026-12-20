-- =============================================================
-- Bloqueio de inscrições duplicadas (CPF)
-- Cole no "SQL Editor" do Supabase e clique em RUN. Pode rodar mais de uma vez.
-- =============================================================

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
