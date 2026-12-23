-- Chat de dúvidas e sugestões da equipe. Rodar depois de supabase-plataforma.sql e supabase-plataforma-virada.sql.
-- Só acrescenta uma tabela e funções. Quem entrou pela Entrada da equipe escreve e vê só as próprias mensagens;
-- só quem autoriza as outras pessoas (coordenador do movimento) vê e responde as de todos.

create table if not exists public.ajuda (
  id            uuid primary key,                -- criado no aparelho: reenviar a mesma mensagem não duplica
  autor         uuid references public.acessos(id) on delete set null,
  nome          text not null,
  cargo         text,
  tipo          text not null check (tipo in ('duvida', 'sugestao')),
  texto         text not null check (char_length(texto) between 2 and 1000),
  tela          text check (char_length(tela) <= 30),
  guia          text check (char_length(guia) <= 40),   -- resposta pronta que o chat mostrou
  situacao      text not null check (situacao in ('guia', 'aberta', 'vai_fazer', 'feita', 'respondida')),
  resposta      text check (char_length(resposta) <= 1000),
  respondida_em timestamptz,
  vista         boolean not null default true,   -- o autor já viu a última resposta
  criada_em     timestamptz not null default now()
);
create index if not exists ajuda_autor on public.ajuda (autor, criada_em);
alter table public.ajuda enable row level security;
revoke all on public.ajuda from public, anon, authenticated;

/* Guarda a mensagem. Uma dúvida que o guia respondeu pode virar "aberta" depois, se não resolveu. */
create or replace function public.ajuda_envia(p_id uuid, p_tipo text, p_texto text, p_tela text, p_guia text, p_aberta boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.acessos;
begin
  select * into a from public.acessos where id = privado.acesso_id();
  if a.id is null then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if (select count(*) from public.ajuda where autor = a.id and criada_em > now() - interval '1 hour') >= 60 then raise exception 'Muitas mensagens' using errcode = '54000'; end if;
  insert into public.ajuda (id, autor, nome, cargo, tipo, texto, tela, guia, situacao)
    values (p_id, a.id, a.nome, a.cargo, p_tipo, trim(p_texto), left(p_tela, 30), p_guia, case when p_aberta or p_tipo = 'sugestao' then 'aberta' else 'guia' end)
    on conflict (id) do update set situacao = excluded.situacao, guia = excluded.guia where public.ajuda.autor = a.id and public.ajuda.situacao = 'guia';
end $$;

create or replace function public.ajuda_minhas() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', id, 'tipo', tipo, 'texto', texto, 'guia', guia, 'situacao', situacao, 'resposta', resposta, 'vista', vista, 'criada_em', criada_em) order by criada_em), '[]')
  from (select * from public.ajuda where autor = privado.acesso_id() order by criada_em desc limit 60) x
$$;
create or replace function public.ajuda_vi() returns void
language sql security definer set search_path = '' as $$
  update public.ajuda set vista = true where autor = privado.acesso_id() and not vista
$$;

create or replace function public.ajuda_recebidas() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exige('acessos');
  return (select coalesce(json_agg(json_build_object('id', id, 'nome', nome, 'cargo', cargo, 'tipo', tipo, 'texto', texto, 'tela', tela, 'guia', guia, 'situacao', situacao, 'resposta', resposta, 'criada_em', criada_em) order by criada_em desc), '[]')
    from (select * from public.ajuda order by (situacao in ('aberta', 'vai_fazer')) desc, criada_em desc limit 400) x);
end $$;
create or replace function public.ajuda_responde(p_id uuid, p_situacao text, p_resposta text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('acessos');
  update public.ajuda set situacao = p_situacao, resposta = coalesce(nullif(trim(p_resposta), ''), resposta), respondida_em = now(), vista = (autor = privado.acesso_id()) is true where id = p_id;
end $$;

do $$ declare f text; begin
  foreach f in array array['ajuda_envia(uuid,text,text,text,text,boolean)','ajuda_minhas()','ajuda_vi()','ajuda_recebidas()','ajuda_responde(uuid,text,text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
notify pgrst, 'reload schema';
