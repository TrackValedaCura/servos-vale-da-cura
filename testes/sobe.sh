cd /home/user/versao-real; R=/home/user/no-ar; A="psql -h /tmp -p 5544 -U postgres -q"
[ -f /tmp/srv.pid ] && kill $(cat /tmp/srv.pid) 2>/dev/null; sleep .5
$A -c "drop database if exists t with (force)" -c "create database t" 2>/dev/null; P="$A -d t"
sed '/^create role/d' base-local.sql | $P >/dev/null 2>&1
for f in $R/supabase $R/supabase-cpf $R/supabase-prazo $R/supabase-permissoes $R/supabase-areas-consulta $R/supabase-santificacao supabase-plataforma supabase-plataforma-virada teste-local/dados; do $P -f $f.sql 2>&1 | grep ERROR; done
NODE_PATH=$(npm root -g) nohup node teste-local/servidor.js > /tmp/srv.log 2>&1 & echo $! > /tmp/srv.pid; sleep 2; cat /tmp/srv.log
