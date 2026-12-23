\set QUIET 1
\pset tuples_only on
set client_min_messages=notice;
create or replace function public.t(nome text, ok boolean) returns void language plpgsql as $$ begin raise notice '%  %', case when ok then 'ok   ' else 'FALHOU' end, nome; end $$;
create or replace function public.quem(j text) returns void language sql as $$ select set_config('request.jwt.claims', j, false) $$;
create or replace function public.nega(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;
grant execute on all functions in schema public to anon, authenticated;
-- as permissões verdadeiras voltam
\i supabase-plataforma.sql
\i supabase-plataforma-virada.sql
insert into inscricoes (nome,numero_legendario,whatsapp,nascimento,area_1,area_2,tops_servidos,train_day,top_service_global,igreja,pastor,esposa_ou_mae,telefone_pastor,telefone_esposa_ou_mae,cpf,status,area_selecionada,docs)
values ('José Teste','111','95900000001','1980-01-01','adm','doc','nunca',true,true,'i','p','e','95900000002','95900000003','52998224725','selecionado','adm','{"train_day":true,"tsg":true,"audio_pastor":true,"audio_esposa":true}'),
('Não Selecionado','222','95900000011','1990-01-01','adm','doc','nunca',true,true,'i','p','e','95900000012','95900000013','11144477735','pendente',null,'{}');
insert into acessos (nome,numero,doc_hash,pode) values ('Geral','1',extensions.crypt('01011970',extensions.gen_salt('bf',4)),array['selecao','santificacao','triagem','decide','controle','cronograma','acessos']);
select quem('{"email":"painel@coordenacao-top.app","session_id":"s1"}');
set role authenticated;
select t('senha única não abre triagem', nega('select triagem_lista()'));
select t('senha única não abre controle', nega('select controle_lista()'));
select t('senha única não lê tabelas', nega('select * from pessoas') and nega('select * from exames') and nega('select * from acessos') and nega('select * from privado.sessoes'));
select t('coordenador vê o que falta', (falta_selecionados()::text like '%"ergo" : "falta"%'));
select t('coordenador não autoriza gente', nega($$select acesso_salvar(null,'x',null,'5','52998224725','{triagem}')$$));
select t('documento errado não abre', entrar('1','02011970')->>'status'='nao_autorizado');
select t('certo abre', entrar('1','01/01/1970')->>'status'='ok');
select t('cadastra Hakuna por CPF', acesso_salvar(null,'Hakuna',null,'2','529.982.247-25','{triagem,decide}')->>'status'='ok');
select t('cadastra ADM por e-mail', acesso_salvar(null,'Adm','ADM@x.com',null,null,'{controle}')->>'status'='ok');
select t('repetido avisa', acesso_salvar(null,'Adm','adm@x.com',null,null,'{controle}')->>'status'='ja_existe');
select t('CPF inválido recusado', acesso_salvar(null,'H',null,'3','52998224700','{triagem}')->>'status'='documento_invalido');
select t('ninguém mais vira geral', acesso_salvar(null,'H',null,'3','52998224725','{acessos}')->>'status'='so_coordenador_geral');
select t('lista não mostra documento', acessos_lista()::text not like '%doc%');
insert into cronograma (id,dia,inicio,atividade) values ('00000000-0000-0000-0000-000000000001',0,840,'Abertura');
select t('geral edita cronograma', (select count(*)=1 from cronograma));
select quem('{"email":"painel@coordenacao-top.app","session_id":"s2"}');
select t('outro aparelho não herda acesso', nega('select triagem_lista()'));
select t('coordenador vê cronograma', (select count(*)=1 from cronograma));
with u as (update cronograma set atividade='x' returning 1) select t('coordenador não edita cronograma', (select count(*)=0 from u));
select t('coordenador não cria atividade', nega($$insert into cronograma (dia,atividade) values (0,'z')$$));
select t('coordenador não cronometra', nega($$insert into cronograma_marcas (atividade_id,equipe,inicio) values ('00000000-0000-0000-0000-000000000001','1',1)$$));
select t('coordenador não abre santificação nem zera', (select count(*)=0 from santificacao_dias) and nega($$select zerar_para_proximo_top('ZERAR')$$));
select t('Hakuna abre triagem', entrar('2','52998224725')->>'status'='ok');
reset role; update acessos set doc2_hash=extensions.crypt('03041985',extensions.gen_salt('bf',4)) where numero='2'; set role authenticated;
select t('vale o CPF ou o nascimento', entrar('2','03/04/1985')->>'status'='ok' and entrar('2','52998224725')->>'status'='ok');
select t('Hakuna lê triagem', triagem_lista()::text like '%José Teste%' and triagem_lista()::text not like '%Não Selecionado%');
select t('Hakuna não abre santificação nem zera', nega($$select zerar_para_proximo_top('ZERAR')$$) and (meu_acesso()->'pode')::text not like '%santifica%');
select t('Hakuna não vê controle nem autorizados', nega('select controle_lista()') and nega('select acessos_lista()'));
select quem('{"email":"adm@x.com","session_id":"s3"}');
select t('ADM vê controle', controle_lista()::text like '%José Teste%');
select t('ADM não vê triagem', nega('select triagem_lista()') and nega('select triagem_registros()'));
select t('ADM não lê pré-inscrições', (select count(*)=0 from inscricoes));
select t('ADM não lê o que falta da coordenação', nega('select falta_selecionados()'));
insert into cronograma_marcas (atividade_id,equipe,inicio) values ('00000000-0000-0000-0000-000000000001','1',841);
insert into cronograma_notas (atividade_id,texto) values ('00000000-0000-0000-0000-000000000001','nota');
select t('ADM cronometra e anota com o próprio nome', (select quem='Adm' from cronograma_marcas) and (select quem='Adm' from cronograma_notas));
with u as (update cronograma set atividade='x' returning 1) select t('ADM não edita cronograma', (select count(*)=0 from u));
select t('ADM importa planilha', controle_planilha('[{"nome":"Pedro Novo","cpf":"111.444.777-35","nascimento":"1991-05-20","termo":true},{"nome":"José Teste","cpf":"52998224725","termo":true},{"nome":"Sem Cpf Silva","termo":true}]')::text='{"status" : "ok", "novos" : 2, "tem" : 1}');
select t('importar de novo não repete CPF', (controle_planilha('[{"nome":"Pedro Novo","cpf":"11144477735"}]')->>'novos')='0');
reset role; select quem('{"email":"painel@coordenacao-top.app","session_id":"s1"}'); set role authenticated;
select t('cadastra ADM por número', acesso_salvar(null,'Adm Numero',null,'7','02/09/1983','{controle}')->>'status'='ok');
select quem('{"is_anonymous":true,"session_id":"a1"}');
select t('anônimo sem número não vê nada', nega('select controle_lista()') and (select count(*)=0 from inscricoes) and (select count(*)=0 from cronograma) and meu_acesso()->>'coordenacao'='false');
select t('ADM entra por número sem a senha única', entrar('7','02091983')->>'status'='ok' and controle_lista()::text like '%José Teste%');
select t('ADM por número só tem controle e cronograma', nega('select triagem_lista()') and nega('select falta_selecionados()') and (select count(*)=0 from inscricoes) and (select count(*)=1 from cronograma) and (meu_acesso()->'pode')::text='["controle"]');
select t('trocar de pessoa no mesmo aparelho troca o acesso', entrar('1','01011970')->>'status'='ok');
select t('e passa a ver tudo', not nega('select acessos_lista()') and (select count(*)>0 from inscricoes));
select fechar_area(); select t('sair tira tudo', nega('select acessos_lista()') and (select count(*)=0 from inscricoes));
reset role; insert into acessos (nome,numero,doc_hash,pode) values ('Coord Area','8',extensions.crypt('03031983',extensions.gen_salt('bf',4)),'{selecao}'); update acessos set area='seguranca' where numero='8'; select quem('{"is_anonymous":true,"session_id":"a2"}'); set role authenticated;
select t('coordenador de área entra pelo número e vê a seleção', entrar('8','03/03/1983')->>'status'='ok');
select t('e vê a seleção e o cronograma', (select count(*)>0 from inscricoes) and (select count(*)=1 from cronograma) and meu_acesso()->>'nome'='Coord Area' and meu_acesso()->>'area'='seguranca');
select t('coordenador de área não vê triagem, controle nem autorizados', nega('select triagem_lista()') and nega('select controle_lista()') and nega('select acessos_lista()') and (select count(*)=0 from santificacao_dias));
select quem('{"email":"estranho@x.com","session_id":"s4"}');
select t('e-mail estranho não vê nada', nega('select controle_lista()') and (select count(*)=0 from cronograma));
reset role; select quem(''); set role anon;
select t('público não chama a equipe', nega('select controle_lista()') and nega('select triagem_lista()') and nega('select falta_selecionados()') and nega('select meu_acesso()') and nega('select * from pessoas') and nega('select * from cronograma') and nega('select privado.junta_selecionados()'));
select t('participante menor recusado', pessoa_participante('{"cpf":"11144477735","nascimento":"2015-01-01","nome":"A B"}')->>'status'='nascimento_invalido');
select t('CPF de outro com data errada não entra', pessoa_participante('{"cpf":"11144477735","nascimento":"1991-05-21","nome":"A B"}')->>'status'='nao_confere');
select t('legendário não entra como participante', pessoa_participante('{"cpf":"52998224725","nascimento":"1980-01-01","nome":"A B"}')->>'status'='e_legendario');
select t('não selecionado não envia exames', pessoa_legendario('222','1990-01-01')->>'status'='nao_encontrado');
select pessoa_participante('{"cpf":"11144477735","nascimento":"1991-05-20","nome":"Pedro Novo","whatsapp":"9","contato_nome":"M","contato_tel":"8"}')->>'chave' k \gset
select t('participante entra', length(:'k')=48 and pessoa_estado(:'k')->>'nome'='Pedro Novo');
select t('estado não devolve respostas', pessoa_estado(:'k')::text not like '%respostas%');
select t('sem autorizar não envia', nega(format('select pessoa_abre_envio(%L,''ecg'')',:'k')) and nega(format('select pessoa_responde(%L,''{"verdade":true}'')',:'k')));
select pessoa_aceita(:'k');
select t('exame que não é dele recusado', nega(format('select pessoa_abre_envio(%L,''ergo'')',:'k')));
select pessoa_abre_envio(:'k','ecg') e \gset
insert into storage.objects (bucket_id,name) values ('triagem', :'e'||'/1.pdf');
select t('arquivo fora da pasta recusado', nega($$insert into storage.objects (bucket_id,name) values ('triagem','00000000-0000-0000-0000-000000000009/1.pdf')$$));
select t('quem envia não lê arquivos', (select count(*)=0 from storage.objects));
select t('exame vencido recusado', nega(format('select pessoa_conclui_envio(%L,%L,''2025-01-01'')',:'k',:'e')));
select t('exame válido entra', pessoa_conclui_envio(:'k',:'e',current_date)::text like '%"ecg" : "ok"%');
select t('respostas entram', pessoa_responde(:'k','{"verdade":true,"sangue":"O+"}')->>'perguntas'='true');
select t('chave inventada não entra', pessoa_estado('abc') is null and nega($$select pessoa_aceita('abc')$$));
select count(pessoa_legendario('111','1999-01-01')) from generate_series(1,9) \g /dev/null
select t('bloqueia após tentativas erradas', pessoa_legendario('111','1980-01-01')->>'status'='bloqueado');
reset role; select quem('{"email":"painel@coordenacao-top.app","session_id":"s2"}'); set role authenticated;
select id p from (select (x->>'id') id, x->>'nome' n from json_array_elements(triagem_lista()) x) q where n='Pedro Novo' \gset
select t('Hakuna abre arquivo', (select count(*)=1 from storage.objects));
select t('não dá apto faltando exame', triagem_decide(:'p','apto','','')->>'status'='falta_algo');
select t('inapto pede motivo', triagem_decide(:'p','inapto','','')->>'status'='falta_motivo');
select t('inapto com motivo', triagem_decide(:'p','inapto','motivo reservado','fale conosco')->>'status'='ok');
select triagem_pede(:'p','ecg','apagado');
select id j from (select (x->>'id') id, x->>'nome' n from json_array_elements(triagem_lista()) x) q where n='José Teste' \gset
select triagem_pede(:'j','x_holter',null,'Holter 24 horas');
select t('coordenador sabe que falta, sem o nome do exame', falta_selecionados()::text like '%"extra" : true%' and falta_selecionados()::text not like '%olter%');
select t('pede exame de novo', triagem_lista()::text like '%apagado%');
insert into intercorrencias (pessoa_id,dados) values (:'p','{}');
reset role; select quem('{"email":"adm@x.com","session_id":"s3"}'); set role authenticated;
select t('ADM não vê motivo, resposta ou arquivo', controle_lista()::text not like '%apagado%' and controle_lista()::text not like '%O+%' and (select count(*)=0 from storage.objects) and (select count(*)=0 from intercorrencias));
select t('ADM não dá ok faltando algo', controle_marca(:'p','ok',true)->>'status'='falta_algo');
reset role; select quem('{"email":"painel@coordenacao-top.app","session_id":"s5"}'); set role authenticated;
select count(entrar('2','11111111')) from generate_series(1,5) \g /dev/null
select t('bloqueia a equipe após 5 erros', entrar('2','52998224725')->>'status'='bloqueado');
reset role; update inscricoes set docs='{}' where numero_legendario='111'; insert into privado.envios (pasta,pessoa_id,tipo) select '00000000-0000-0000-0000-0000000000aa', id, 'cert_tsg' from privado.todos where numero='111';
insert into storage.objects (bucket_id,name) values ('triagem','00000000-0000-0000-0000-0000000000aa/01.pdf'),('triagem','00000000-0000-0000-0000-0000000000bb/01.pdf');
select privado.nova_chave(id) as ch from privado.todos where numero='111' \gset
update pessoas set aceite_em=now() where inscricao_id=(select id from inscricoes where numero_legendario='111');
select quem(''); set role anon;
select t('certificado anexado fica ok sem data', pessoa_conclui_envio(:'ch','00000000-0000-0000-0000-0000000000aa',null)->'certs'->>'tsg'='true');
reset role; select t('entrega fica registrada para os próximos TOPs', (select tsg is not null and train_day is null from privado.certificados_entregues where numero='111'));
update inscricoes set docs='{}' where numero_legendario='111'; select t('coordenação desmarcou: registro sai', (select tsg is null from privado.certificados_entregues where numero='111'));
update privado.certificados_entregues set tsg=now(); update inscricoes set docs=docs where numero_legendario='111'; select privado.junta_selecionados(); select t('já provou em outro TOP: volta marcado', (select docs->>'tsg'='true' from inscricoes where numero_legendario='111'));
update inscricoes set tops_servidos='1-2' where numero_legendario='111'; set role anon;
select t('quem já serviu não anexa certificado', nega(format('select pessoa_abre_envio(%L,%L)', :'ch','cert_tsg')) and pessoa_estado(:'ch')->>'certs' is null);
reset role; select quem('{"is_anonymous":true,"session_id":"a2"}'); set role authenticated;
select t('coordenador abre só o certificado', (select count(*)=1 from storage.objects) and falta_selecionados()::text like '%0000aa/01.pdf%');
reset role; select quem('{"is_anonymous":true,"session_id":"zz"}'); set role authenticated;
select t('sem entrar não abre certificado', (select count(*)=0 from storage.objects));
reset role; select quem('{"email":"painel@coordenacao-top.app","session_id":"s6"}'); set role authenticated;
select t('santificação futura não conta falta', (select value->'sant'->>'faltas'='0' and value->'sant'->>'presencas'='0' and value->'sant'->>'acabou'='false' and value->'sant'->>'limite'='2' from json_each(falta_selecionados()) limit 1));
reset role; create temp table guarda as select id, data from santificacao_dias; update santificacao_dias set data = (now() at time zone 'America/Boa_Vista')::date - 3 + (data - '2027-03-15'::date);
insert into santificacao_presencas (dia_id, inscricao_id) select d.id, i.id from santificacao_dias d, inscricoes i where i.numero_legendario='111' and d.data in ((now() at time zone 'America/Boa_Vista')::date, (now() at time zone 'America/Boa_Vista')::date - 1);
set role authenticated;
select t('3 dias passados, 1 presença antes e 1 hoje: 2 faltas', (select value->'sant'->>'faltas'='2' and value->'sant'->>'presencas'='2' from json_each(falta_selecionados()) limit 1));
select t('resumo não abre a lista da santificação', (select count(*)=0 from santificacao_presencas));
reset role; delete from santificacao_presencas; update santificacao_dias d set data = g.data from guarda g where g.id=d.id;
reset role; delete from inscricoes where numero_legendario='111';
select t('zerar/excluir pré-inscrição continua funcionando', not exists(select 1 from privado.todos where tipo='leg'));

reset role; select quem('{"email":"painel@coordenacao-top.app","session_id":"s1"}'); set role authenticated;
select t('geral vê santificação', (select count(*)>0 from santificacao_dias));
select t('não zera com arquivos ainda guardados', nega($$select zerar_para_proximo_top('ZERAR')$$) = (json_array_length(arquivos_triagem())>0));
with d as (delete from storage.objects where bucket_id='triagem' returning 1) select from d;
select t('geral zera', zerar_para_proximo_top('ZERAR')>0);
select t('a saúde some e o cronograma fica de base', triagem_lista()::text='[]' and (select count(*)=1 from cronograma_passado));
reset role; select t('zerou: a entrega dos certificados continua registrada', (select count(*)=1 from privado.certificados_entregues));
select t('nada de saúde no arquivo', (select count(*)=0 from pessoas) and (select count(*)=0 from exames) and (select count(*)=0 from arquivo where dados::text ~ 'respostas'));
