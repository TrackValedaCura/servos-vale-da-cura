-- Pessoas inventadas, só para o teste local
insert into inscricoes (nome,numero_legendario,whatsapp,nascimento,area_1,area_2,tops_servidos,train_day,top_service_global,igreja,pastor,esposa_ou_mae,telefone_pastor,telefone_esposa_ou_mae,cpf,status,area_selecionada,docs)
values ('José Exemplo Silva','111','95900000001','1980-01-01','adm','doc','nunca',true,true,'Igreja','Pastor','Marta','95900000002','95900000003','52998224725','selecionado','adm','{"train_day":true}'),
('Carlos Exemplo Souza','333','95900000021','1992-01-01','seguranca','doc','nunca',true,true,'Igreja','Pastor','Ana','95900000022','95900000023','39053344705','selecionado','seguranca','{}'),
('Paulo Não Selecionado','222','95900000011','1990-01-01','adm','doc','nunca',true,true,'Igreja','Pastor','Eva','95900000012','95900000013','11144477735','pendente',null,'{}');
insert into acessos (nome,numero,doc_hash,pode) values ('Geral Exemplo','90000',extensions.crypt('10011980',extensions.gen_salt('bf',4)),array['selecao','santificacao','triagem','decide','controle','cronograma','acessos']);
insert into acessos (nome,numero,doc_hash,pode) values ('Hakuna Exemplo','90001',extensions.crypt('52998224725',extensions.gen_salt('bf',4)),array['selecao','triagem','decide']);
insert into acessos (nome,numero,doc_hash,pode) values ('Adm Exemplo','90007',extensions.crypt('02091983',extensions.gen_salt('bf',4)),array['controle']);
insert into cronograma (dia,ordem,inicio,fim,atividade,local,responsavel,predicante,equipe,cor) values
(0,0,840,960,'ABERTURA DAS PORTAS','ESTACIONAMENTO','QAP','','1',''),(0,1,1050,1080,'Mensagem 0: Discurso inicial','Estacionamento','','Fulano','2','o'),(1,2,365,375,'CAFÉ DA MANHÃ','Acampamento','Equipe','','3','');

insert into acessos (nome,numero,doc_hash,pode) values ('Coord Exemplo','90003',extensions.crypt('05051985',extensions.gen_salt('bf',4)),array['selecao']);
update acessos set area='seguranca' where numero='90003';
