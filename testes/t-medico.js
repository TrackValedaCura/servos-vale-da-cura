require('./lib')('médico',+process.argv[2]||390,async({U,ok,novo,foto,etapa,tem,entra,equipe})=>{const p=await novo();
await etapa('perguntas',async()=>{await p.goto(U+'#legendario');await p.fill('#n-num','333');await p.fill('#n-nasc','1992-01-01');await p.click('[data-a=entraleg]');await tem(p,/Carlos/i);await p.locator('#app input[type=checkbox]').check();
 await p.locator('[data-ir]').last().click();
 for(let i=0;i<60;i++){await p.waitForTimeout(60);if(await p.getByText('Respostas enviadas').count())break;
  if(await p.locator('#f-peso').count()){await p.fill('#f-peso','82');await p.fill('#f-alt','178');await p.click('[data-a=medidas]');continue}
  if(await p.locator('[data-a=declara]').count()){await foto(p,'m-decl');await p.click('[data-a=declara]');continue}
  const r=await p.evaluate(()=>{const o=[...document.querySelectorAll('#app button')].filter(b=>b.offsetParent&&!/Voltar|Sair|linkb/.test(b.innerText+b.className));const n=o.find(b=>/^(Não|Nenhum|Nenhuma|O\+)$/i.test(b.innerText.trim()))||o.find(b=>!b.dataset.a);const s=document.querySelector('[data-a=qsegue]');if(s&&!s.disabled&&document.querySelector('#app [aria-pressed=true],#app .on')){s.click();return'segue'}if(n){n.click();return n.innerText}return document.querySelector('#app').innerText.slice(0,200)});if(i>55)console.log(r)}
 ok('respostas enviadas',await tem(p,/Respostas enviadas/));await foto(p,'m-0')});
const m=await novo();
await etapa('triagem',async()=>{await equipe(m,'triagem');await m.waitForSelector('#h-num');await entra(m,'90001','529.982.247-25');ok('lista abre',await tem(m,/Faltam documentos/));await foto(m,'m-1');
 await m.click('[data-sit=falta]').catch(()=>{});await foto(m,'m-2');await m.locator('[data-abrir]').first().click();await m.waitForTimeout(900);await foto(m,'m-3');
 await m.click('[data-a=extra]');const c=m.locator('.rv input[type=text],dialog input').first();await foto(m,'m-4');const ex=m.locator('[data-extra]').first();await ex.click();await m.waitForTimeout(600);ok('pediu exame diferente',await tem(m,/pedid|precisa|Pedido/i));await foto(m,'m-5')});
await etapa('intercorrência',async()=>{await m.goto(U+'#triagem');await m.reload();await m.locator('[data-sub=inter]').click();await foto(m,'m-6');await m.getByRole('button',{name:/registrar|atendimento/i}).first().click();await foto(m,'m-7');console.log((await m.locator('#app').innerText()).slice(0,900).replace(/\n+/g,' / '))});
});
