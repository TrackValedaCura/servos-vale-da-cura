-- =============================================================
-- Limpeza de permissões (aplicado no projeto servos-vale-da-cura em 20/12/2026)
-- O público (anon) só pode ENVIAR inscrição e ler a configuração do evento.
-- Coordenadores (authenticated) ficam só com o que o painel usa.
-- As regras de segurança (RLS) continuam valendo por cima disso.
-- =============================================================
revoke all on public.inscricoes, public.coordenadores, public.historico, public.arquivo, public.configuracao from anon;
revoke all on public.inscricoes, public.coordenadores, public.historico, public.arquivo, public.configuracao from authenticated;

grant insert on public.inscricoes to anon;
grant select on public.configuracao to anon;

grant select, insert, update, delete on public.inscricoes to authenticated;
grant select on public.coordenadores to authenticated;
grant select, insert on public.historico to authenticated;
grant usage, select on sequence public.historico_id_seq to authenticated;
grant select on public.arquivo to authenticated;
grant select, update on public.configuracao to authenticated;

-- Funções auxiliares com caminho fixo (aviso do Supabase)
alter function public.so_digitos(text) set search_path = public;
alter function public.cpf_valido(text) set search_path = public;

-- O público não precisa saber se é coordenador
revoke execute on function public.is_coordenador() from anon, public;
grant execute on function public.is_coordenador() to authenticated;

notify pgrst, 'reload schema';
