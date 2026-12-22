// Imita o Supabase no computador para testar o site de verdade: entrada, banco (PostgREST + Postgres local) e arquivos.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync,spawn}=require('child_process');
const SEG='segredo-local-de-teste-com-mais-de-32-letras',b64=x=>Buffer.from(typeof x==='string'?x:JSON.stringify(x)).toString('base64url');
const jwt=c=>{const h=b64({alg:'HS256',typ:'JWT'})+'.'+b64(c);return h+'.'+crypto.createHmac('sha256',SEG).update(h).digest('base64url')};
const sql=q=>execFileSync('psql',['-h','/tmp','-p','5544','-U','postgres','-d','t','-Atq','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8'});
const ANON=jwt({role:'anon',exp:4e9}),SITE=path.join(__dirname,'..'),ARQ={},CODIGO='123456',USUARIOS=['painel@coordenacao-top.app','adm@exemplo.com'];
fs.writeFileSync('/tmp/pgrst/c.conf',`db-uri="postgres://postgres@/t?host=/tmp&port=5544"\ndb-schemas="public"\ndb-anon-role="anon"\njwt-secret="${SEG}"\nserver-port=5601\n`);
const pr=spawn('/tmp/pgrst/postgrest',['/tmp/pgrst/c.conf'],{stdio:['ignore','ignore',fs.openSync('/tmp/pgrst.log','w')]});process.on('exit',()=>pr.kill());process.on('SIGTERM',()=>process.exit());
const sessao=email=>{const sid=crypto.randomUUID(),u={id:crypto.randomUUID(),email,role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{}};return{access_token:jwt({role:'authenticated',email,session_id:sid,sub:u.id,exp:Math.floor(Date.now()/1000)+3600}),token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'r',user:u}};
const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',pdf:'application/pdf'};
const comoUsuario=(tok,q)=>{const c=JSON.parse(Buffer.from(tok.split('.')[1],'base64url'));return sql(`begin; set local role ${c.role}; select set_config('request.jwt.claims','${JSON.stringify(c)}',true); ${q}; commit`)};
http.createServer((q,r)=>{const L=[];q.on('data',d=>L.push(d));q.on('end',()=>{
  const B=Buffer.concat(L),u=new URL(q.url,'http://x'),p=decodeURIComponent(u.pathname),H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  const fim=(c,o,t='application/json')=>{r.writeHead(c,{...H,'content-type':t});r.end(Buffer.isBuffer(o)?o:typeof o==='string'?o:JSON.stringify(o))};
  if(q.method==='OPTIONS')return fim(200,'');
  const tok=(q.headers.authorization||'').replace('Bearer ','')||ANON;
  try{
    if(p==='/auth/v1/token'){const b=JSON.parse(B);return USUARIOS.includes(b.email)&&b.password==='senha-local'?fim(200,sessao(b.email)):fim(400,{code:400,error_code:'invalid_credentials',msg:'Invalid login credentials'})}
    if(p==='/auth/v1/otp'){const b=JSON.parse(B);return USUARIOS.includes(b.email)?fim(200,{}):fim(422,{error_code:'otp_disabled',msg:'Signups not allowed for otp'})}
    if(p==='/auth/v1/verify'){const b=JSON.parse(B);return b.token===CODIGO?fim(200,sessao(b.email)):fim(403,{error_code:'otp_expired',msg:'Token has expired or is invalid'})}
    if(p==='/auth/v1/logout')return fim(204,'');
    if(p.startsWith('/rest/v1/')){
      const h={...q.headers,host:'x'};delete h['content-length'];if(tok.startsWith('sb_')||!tok.includes('.'))delete h.authorization;h['content-length']=B.length;
      const y=http.request({port:5601,path:q.url.replace('/rest/v1',''),method:q.method,headers:h},z=>{r.writeHead(z.statusCode,{...z.headers,...H});z.pipe(r)});y.on('error',e=>fim(500,{message:String(e)}));return y.end(B);
    }
    let m;
    if(m=p.match(/^\/storage\/v1\/object\/sign\/triagem$/)){const ns=JSON.parse(B).paths,v=comoUsuario(tok,`select name from storage.objects where bucket_id='triagem'`).split('\n');return fim(200,ns.map(n=>v.includes(n)?{path:n,signedURL:`/object/sign/triagem/${n}?token=1`,error:null}:{path:n,signedURL:null,error:'not found'}))}
    if((m=p.match(/^\/storage\/v1\/object\/sign\/triagem\/(.+)/))&&ARQ[m[1]])return fim(200,ARQ[m[1]].d,ARQ[m[1]].t);
    if((m=p.match(/^\/storage\/v1\/object\/triagem\/(.+)/))&&q.method==='POST'){
      try{comoUsuario(tok.includes('.')?tok:ANON,`insert into storage.objects(bucket_id,name) values('triagem','${m[1].replace(/'/g,"''")}')`)}catch(e){return fim(403,{statusCode:'403',error:'Unauthorized',message:'new row violates row-level security policy'})}
      let d=B,t=q.headers['content-type'];const bd=/boundary=(.+)/.exec(t||'');
      if(bd){const s=B.toString('latin1');for(const x of s.split('--'+bd[1])){const f=/content-type: ([^\r]+)\r\n\r\n/i.exec(x);if(f){t=f[1];d=Buffer.from(x.slice(f.index+f[0].length,-2),'latin1')}}}
      ARQ[m[1]]={d,t};return fim(200,{Key:m[1],Id:'1'})}
    if(p.startsWith('/realtime'))return fim(404,'');
    if(p==='/config.js')return fim(200,fs.readFileSync(SITE+p,'utf8').replace(/SUPABASE_URL: "[^"]*"/,'SUPABASE_URL: location.origin').replace(/ANON_KEY: "[^"]*"/,`ANON_KEY: "${ANON}"`)+(process.env.INICIO?`\nwindow.APP_CONFIG.TOP_INICIO="${process.env.INICIO}";`:''),T.js);
    const f=path.join(SITE,p==='/'?'index.html':p);return fs.existsSync(f)?fim(200,fs.readFileSync(f),T[f.split('.').pop()]||'text/plain'):fim(404,'nada');
  }catch(e){console.error(p,e.message);fim(500,{message:e.message})}
})}).listen(5600,()=>console.log('pronto'));
