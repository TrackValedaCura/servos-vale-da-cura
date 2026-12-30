-- Acesso só para ver (acessos.so_ver): o servidor recusa qualquer gravação, venha da tela, de uma função ou direto da API.
-- Rodar por último, e de novo sempre que nascer uma tabela nova. Ficam de fora só as tabelas da própria entrada e o registro
-- de quem abriu ou baixou ficha (triagem_registro), que precisa continuar anotando também quem só vê.
create or replace function privado.barra_so_ver() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige_mudar();
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function privado.barra_so_ver() from public;
do $$ declare t record; begin
  for t in select schemaname s, tablename n from pg_tables where schemaname in ('public', 'privado')
    and schemaname || '.' || tablename not in ('privado.sessoes', 'privado.tentativas', 'privado.aparelhos', 'privado.entradas_fora', 'privado.esposas_sessoes', 'privado.copia_antes_da_troca', 'public.triagem_registro') loop
    execute format('drop trigger if exists a_so_ver on %I.%I', t.s, t.n);
    execute format('create trigger a_so_ver before insert or update or delete on %I.%I for each row execute function privado.barra_so_ver()', t.s, t.n);
  end loop;
end $$;
-- Arquivos: exames, fotos e comprovantes também não podem ser enviados, trocados nem apagados.
grant execute on function privado.so_ver() to authenticated, anon;
drop policy if exists "so ver nao envia" on storage.objects;
create policy "so ver nao envia" on storage.objects as restrictive for insert to authenticated with check (not privado.so_ver());
drop policy if exists "so ver nao troca" on storage.objects;
create policy "so ver nao troca" on storage.objects as restrictive for update to authenticated using (not privado.so_ver());
drop policy if exists "so ver nao apaga" on storage.objects;
create policy "so ver nao apaga" on storage.objects as restrictive for delete to authenticated using (not privado.so_ver());
