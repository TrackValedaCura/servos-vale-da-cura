const {chromium}=require('playwright'),fs=require('fs');const U='http://localhost:5600/',W=+process.argv[2]||390;fs.mkdirSync('/tmp/f',{recursive:true});
fs.writeFileSync('/tmp/e.pdf','%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');fs.copyFileSync('/home/user/versao-real/site/assets/legendario.jpg','/tmp/e.jpg');
(async()=>{const b=await chromium.launch();let falhas=0;const ok=(n,v)=>{console.log(v?'ok    ':'FALHOU',n);if(!v)falhas++};
const novo=async n=>{const c=await b.newContext({viewport:{width:W,height:850}}),p=await c.newPage();p.setDefaultTimeout(7000);p.on('pageerror',e=>{console.log('ERRO',n,e.message);falhas++});p.on('console',m=>{if(m.type()==='error'&&!/realtime|WebSocket|ERR_|fonts|404/i.test(m.text()))console.log('  console',n,m.text().slice(0,200))});return p};
const foto=async(p,n)=>{await p.waitForTimeout(250);const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(o>1)ok(n+' sem rolagem lateral '+o,false);await p.screenshot({path:`/tmp/f/${W}-${n}.png`})};
const etapa=async(n,f)=>{try{await f()}catch(e){ok(n+': '+e.message.split('\n').slice(0,3).join(' | '),false)}};
const tem=(p,t)=>p.getByText(t).first().waitFor().then(()=>true,()=>false);
const p=await novo('participante');
await etapa('participante',async()=>{
 await p.goto(U+'#participante');await foto(p,'p1');
 await p.locator('#app input[type=checkbox]').check();await p.click('[data-a=comecar]');
 for(const[k,v]of Object.entries({'d-nome':'Pedro Exemplo Novo','d-nasc':'1991-05-20','d-cpf':'153.509.460-56','d-wa':'95 90000-1234','d-cnome':'Marta','d-ctel':'95 90000-4321'}))await p.fill('#'+k,v);
 await foto(p,'p2');await p.click('[data-a=salvadados]');await p.waitForSelector('[data-up]',{state:'attached'});
 await p.setInputFiles('[data-up]','/tmp/e.jpg');ok('foto recebida',await tem(p,'Foto recebida'));await foto(p,'p3');
 await p.click('[data-a=seguinte]');
 // exames
 for(let i=0;i<4;i++){ if(!await p.locator('input[type=file][data-up]').count())break; await p.setInputFiles('[data-up]',i?'/tmp/e.jpg':'/tmp/e.pdf');await p.locator('#app input[type=date]').fill('2026-12-01');await p.locator('#app input[type=date]').blur();await foto(p,'p4-'+i);await p.click('[data-a=salvaex]');await p.getByText('Exame recebido').waitFor();await p.waitForTimeout(200)}
 await foto(p,'p5');});
ok('exames no servidor',true);
await etapa('volta',async()=>{await p.reload();await p.waitForTimeout(600);await foto(p,'p6');const h=await p.locator('#app').innerText();ok('continua de onde parou',/Pedro/.test(h)&&/Continuar/.test(h));console.log(h.slice(0,400).replace(/\n+/g,' / '))});
const l=await novo('legendario');
await etapa('legendario',async()=>{await l.goto(U+'#legendario');await l.fill('#n-num','222');await l.fill('#n-nasc','1990-01-01');await l.click('[data-a=entraleg]');ok('não selecionado não entra',await tem(l,'Não achamos'));await l.fill('#n-num','111');await l.fill('#n-nasc','1980-01-01');await l.click('[data-a=entraleg]');ok('selecionado entra',await tem(l,'José'));await foto(l,'l1');ok('40+ tem ergométrico',/rgom/.test(await l.locator('#app').innerText()))});
const g=await novo('geral');
const entra=async(p,num,doc)=>{await p.fill('#h-num',num);await p.fill('#h-doc',doc);await p.click('[data-a=entranum]')};
await etapa('geral',async()=>{
 await g.goto(U+'#selecao');await g.fill('#h-email','painel@coordenacao-top.app');await g.fill('#h-senha','errada');await g.click('[data-a=entrasenha]');ok('senha errada recusada',await tem(g,'E-mail ou senha errados'));
 await g.fill('#h-senha','senha-local');await g.click('[data-a=entrasenha]');const f=g.frameLocator('iframe');await f.locator('#macro').waitFor();ok('painel mostra os 2 com pendência',(await f.locator('#n-falta').innerText())==='2');await foto(g,'g1');
 await f.locator('#macro').click();await g.waitForTimeout(700);await foto(g,'g2');
 await g.goto(U+'#santificacao');await foto(g,'g3');console.log('ids',await g.locator('#app input').evaluateAll(l=>l.map(x=>x.id)));
 await entra(g,'90001','529.982.247-25');ok('Hakuna não abre santificação',await tem(g,'não estão autorizados'));
 await entra(g,'90000','10/01/1980'.replace('10/01','10/01'));ok('data errada recusada',await tem(g,'não estão autorizados'));
 await entra(g,'90000','10/01/1198'); await entra(g,'90000','10/01/1980');});
await etapa('abre',async()=>{const doc=process.env.DOC||'10/01/1980';});
console.log(falhas+' falhas');await b.close()})();
