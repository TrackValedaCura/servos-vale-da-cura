-- Calendário de atividades do Track Vale da Cura e lembretes para os legendários.
-- Rodar depois de supabase-legendarios.sql. Só acrescenta. Zerar para o próximo TOP NÃO apaga esta tabela.
-- Qualquer pessoa vê os eventos abertos; cadastrar, ver os internos e lembrar é de quem tem 'legendarios'.

create table if not exists public.eventos (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('top','rpm','acao','santificacao','monte','curso','reuniao','outro')),
  titulo        text not null check (char_length(titulo) between 2 and 80),
  dia           date not null check (dia between '2020-01-01' and '2100-01-01'),
  fim           date check (fim > dia and fim <= dia + 60),   -- só quando dura mais de um dia
  hora          time,
  hora_fim      time,
  local         text check (char_length(local) <= 160),
  descricao     text check (char_length(descricao) <= 600),
  mensagem      text check (char_length(mensagem) <= 1000),   -- o recado que vai no meio do lembrete
  interno       boolean not null default false,
  lembretes     int[] not null default '{2,1}' check (lembretes <@ array[30,15,7,3,2,1,0]),   -- dias antes
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(), atualizado_por text
);
-- Só o mês está certo: o dia guardado é o último do mês, e o site mostra "data a definir".
alter table public.eventos add column if not exists so_mes boolean not null default false;
-- Avisos já mandados no grupo do WhatsApp, como 'AAAA-MM-DD|dias antes'. Se a data muda, o aviso volta a valer.
alter table public.eventos add column if not exists grupo_avisos text[] not null default '{}';
alter table public.eventos enable row level security;
revoke all on public.eventos from public, anon, authenticated;

-- O lembrete é uma mensagem do banco de legendários, ligada ao evento. Se a data do evento muda, ele volta a valer do zero.
alter table public.legendarios_avisos add column if not exists evento_id uuid references public.eventos(id) on delete cascade;
alter table public.legendarios_avisos add column if not exists momento int;   -- dias antes; 400 = antes do primeiro lembrete
alter table public.legendarios_avisos add column if not exists evento_dia date;
create unique index if not exists legendarios_avisos_evento on public.legendarios_avisos (evento_id, momento, evento_dia);

create or replace function public.calendario() returns json
language plpgsql stable security definer set search_path = '' as $$
declare e boolean := coalesce(privado.pode('legendarios'), false);
begin
  return json_build_object('edita', e,
    'eventos', (select coalesce(json_agg(case when e then to_jsonb(v) - 'criado_em' else jsonb_build_object('id', v.id, 'tipo', v.tipo, 'titulo', v.titulo, 'dia', v.dia, 'fim', v.fim, 'hora', v.hora, 'hora_fim', v.hora_fim, 'local', v.local, 'descricao', v.descricao, 'so_mes', v.so_mes) end order by v.dia, v.hora nulls first, v.titulo), '[]')
      from public.eventos v where e or not v.interno),
    'avisos', case when e then (select coalesce(json_agg(json_build_object('id', a.id, 'evento', a.evento_id, 'momento', a.momento, 'dia', a.evento_dia, 'texto', a.texto, 'alvo', a.alvo, 'quem', a.quem,
        'enviados', (select coalesce(json_agg(x.legendario_id), '[]') from public.legendarios_envios x where x.aviso_id = a.id))), '[]')
      from public.legendarios_avisos a join public.eventos v on v.id = a.evento_id and v.dia = a.evento_dia where coalesce(v.fim, v.dia) >= current_date - 30) else '[]' end);
end $$;

/* Só o necessário para mandar: nome e telefone de quem aceita receber e tem o número certo. */
create or replace function public.calendario_pessoas() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  return (select coalesce(json_agg(json_build_object('id', l.id, 'nome', l.nome, 'ddi', l.ddi, 'tel', l.telefone, 'grupo', l.no_grupo, 'nosso', l.formado_aqui or coalesce(l.sede, '') ~* 'vale da cura',
      'serviu', exists (select 1 from public.legendarios_servicos s where s.legendario_id = l.id and s.presente),
      'ok', not l.nao_enviar and case when l.ddi = '55' then l.telefone ~ '^[1-9][1-9]9\d{8}$' and (l.telefone !~ '^55' or privado.limpa(l.estado) = 'rio grande do sul') else l.telefone is not null end) order by lower(l.nome), l.id), '[]')
    from public.legendarios l);
end $$;

/* Sem p_id, cria um evento para cada data. Com p_id, altera aquele. */
create or replace function public.evento_salvar(p_id uuid, p jsonb, p_datas date[]) returns json
language plpgsql security definer set search_path = '' as $$
declare v public.eventos; d date; t text := nullif(trim(p ->> 'titulo'), '');
begin
  perform privado.exige('legendarios');
  if coalesce(cardinality(p_datas), 0) not between 1 and 40 or p_id is not null and cardinality(p_datas) <> 1 then return json_build_object('status', 'dados_invalidos'); end if;
  if p_id is not null and not exists (select 1 from public.eventos where id = p_id) then return json_build_object('status', 'nao_encontrado'); end if;
  foreach d in array p_datas loop
    v := jsonb_populate_record(null::public.eventos, (select jsonb_object_agg(k, case when jsonb_typeof(x) = 'string' then to_jsonb(nullif(trim(x #>> '{}'), '')) else x end) from jsonb_each(p) j(k, x)
      where k in ('tipo','fim','hora','hora_fim','local','descricao','mensagem','interno','lembretes','so_mes')));
    if v.so_mes then d := (date_trunc('month', d) + interval '1 month - 1 day')::date; v.fim := null; v.hora := null; v.hora_fim := null; v.lembretes := '{}'; end if;
    if p_id is null then
      insert into public.eventos (tipo,titulo,dia,fim,hora,hora_fim,local,descricao,mensagem,interno,lembretes,so_mes,atualizado_por)
        values (v.tipo,t,d,v.fim,v.hora,v.hora_fim,v.local,v.descricao,v.mensagem,coalesce(v.interno,false),coalesce(v.lembretes,'{}'),coalesce(v.so_mes,false),privado.eu());
    else
      update public.eventos set (tipo,titulo,dia,fim,hora,hora_fim,local,descricao,mensagem,interno,lembretes,so_mes,atualizado_em,atualizado_por)
        = (v.tipo,t,d,v.fim,v.hora,v.hora_fim,v.local,v.descricao,v.mensagem,coalesce(v.interno,false),coalesce(v.lembretes,'{}'),coalesce(v.so_mes,false),now(),privado.eu()) where id = p_id;
    end if;
  end loop;
  return json_build_object('status', 'ok');
exception when check_violation or not_null_violation or datetime_field_overflow or invalid_datetime_format or invalid_text_representation then return json_build_object('status', 'dados_invalidos');
end $$;

/* Registra, ou desfaz, que o lembrete foi mandado no grupo. */
create or replace function public.evento_no_grupo(p_id uuid, p_momento int, p_sim boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  update public.eventos set grupo_avisos = array_remove(grupo_avisos, dia || '|' || p_momento) || case when p_sim then array[dia || '|' || p_momento] else '{}'::text[] end where id = p_id;
end $$;

create or replace function public.evento_apaga(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exige('legendarios');
  delete from public.eventos where id = p_id;
end $$;

/* Cria o lembrete ou troca o texto e a lista dele, sem perder quem já recebeu. */
create or replace function public.evento_lembrete(p_evento uuid, p_momento int, p_texto text, p_alvo uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i uuid; v public.eventos;
begin
  perform privado.exige('legendarios');
  select * into v from public.eventos where id = p_evento;
  if v.id is null then raise exception 'Evento não encontrado' using errcode = '22023'; end if;
  insert into public.legendarios_avisos (quem, titulo, texto, alvo, evento_id, momento, evento_dia)
    values (privado.eu(), left('Lembrete: ' || v.titulo, 71) || to_char(v.dia, ' (DD/MM)'), trim(p_texto), p_alvo, v.id, p_momento, v.dia)
    on conflict (evento_id, momento, evento_dia) do update set texto = excluded.texto, alvo = excluded.alvo returning id into i;
  return i;
end $$;

do $$ declare f text; begin
  foreach f in array array['calendario_pessoas()','evento_salvar(uuid,jsonb,date[])','evento_apaga(uuid)','evento_no_grupo(uuid,int,boolean)','evento_lembrete(uuid,int,text,uuid[])'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke execute on function public.calendario() from public;
grant execute on function public.calendario() to anon, authenticated;
notify pgrst, 'reload schema';
