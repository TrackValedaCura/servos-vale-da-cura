-- Rodar só no dia em que a plataforma nova substituir o site atual, depois de supabase-plataforma.sql.
-- Fecha a santificação para quem não foi autorizado e faz a limpeza do próximo TOP incluir a triagem.

/* ---------- Santificação: só quem o coordenador do movimento autorizou ---------- */
drop policy if exists "coordenador gerencia dias" on public.santificacao_dias;
create policy "coordenador gerencia dias" on public.santificacao_dias for all to authenticated using (privado.pode('santificacao')) with check (privado.pode('santificacao'));
drop policy if exists "coordenador gerencia presencas" on public.santificacao_presencas;
create policy "coordenador gerencia presencas" on public.santificacao_presencas for all to authenticated using (privado.pode('santificacao')) with check (privado.pode('santificacao'));

/* ---------- Próximo TOP: só o coordenador do movimento zera. Dados de saúde são apagados, não arquivados ---------- */
create or replace function public.zerar_para_proximo_top(confirmacao text, quem text default null) returns int
language plpgsql security definer set search_path = public as $$
declare ev text; n int;
begin
  perform privado.exige('acessos');
  if confirmacao is distinct from 'ZERAR' then raise exception 'Confirmação incorreta'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'triagem') then raise exception 'Apague primeiro os arquivos da triagem'; end if;
  select evento_nome into ev from configuracao where id = 1;
  insert into arquivo (evento, tipo, dados) select ev, 'inscricao', to_jsonb(i) from inscricoes i;
  get diagnostics n = row_count;
  insert into arquivo (evento, tipo, dados) select ev, 'historico', to_jsonb(h) from historico h;
  insert into arquivo (evento, tipo, dados)
    select ev, 'santificacao', to_jsonb(p) || jsonb_build_object('data', d.data) from santificacao_presencas p join santificacao_dias d on d.id = p.dia_id;
  if exists (select 1 from cronograma_marcas) then
    insert into cronograma_passado (nome, dados) select ev, json_agg(json_build_object('id', c.id, 'd', c.dia, 'p0', c.inicio, 'p1', c.fim, 't', c.atividade, 'l', c.local, 'r', c.responsavel,
      'pr', c.predicante, 'eq', c.equipe, 'mv', c.deslocamento, 'c', c.cor,
      'm', coalesce((select json_object_agg(m.equipe, json_build_array(m.inicio, m.fim)) from cronograma_marcas m where m.atividade_id = c.id and m.inicio is not null), '{}'),
      'st', coalesce((select max(m.situacao) from cronograma_marcas m where m.atividade_id = c.id), ''),
      'ob', (select string_agg(a.texto, ' ' order by a.quando) from cronograma_notas a where a.atividade_id = c.id)) order by c.dia, c.ordem) from cronograma c;
  end if;
  delete from cronograma_marcas where true; delete from cronograma_notas where true;
  delete from intercorrencias where true; delete from triagem_registro where true; delete from exames where true; delete from pessoas where true;
  delete from privado.envios where true; delete from privado.chaves where true;
  delete from santificacao_presencas where true;
  update santificacao_dias set aberta_em = null, aberta_ate = null, encerrada = false, codigo = public.novo_codigo_santificacao() where true;
  delete from inscricoes where true;
  delete from historico where true;
  insert into historico (quem, acao, detalhe) values (privado.eu(), 'zerou o painel para o próximo TOP', ev || ' · ' || n || ' inscrições guardadas no arquivo');
  return n;
end $$;
/* ---------- Permissões de execução ---------- */
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.so_ver(), privado.pode(text), privado.acesso_id(), privado.eu(), privado.envio_ok(text), privado.e_certificado(text), privado.e_foto(text) to authenticated;
grant execute on function privado.envio_ok(text) to anon;
