/* Relatório de saúde do TOP, em PDF. Carregado só quando um Hakuna pede, e usa as funções da triagem que estão no index.html.
   Regra: só números do grupo. Nenhum nome, telefone, documento ou resposta escrita entra aqui, e contagem de 1 ou 2 sai como "<3". */
const REL = { top:'TOP 2034', praca:'Boa Vista / RR', data:'25 a 28.03.2027', marca:'TRACK VALE DA CURA' };
const RC = { preto:[14,14,15], tinta:[26,26,28], cinza:[104,104,110], papel:[250,249,246], pedra:[238,237,232], trilho:[228,227,221], linha:[206,205,199], lar:[255,77,10], lar2:[205,60,4], ver:[190,32,30], amb:[196,128,12], verde:[28,124,78], branco:[255,255,255] };
window.relatorioSaude = (T, opcoes) => {
const { S, pegaPdf, paraJpeg, remCor, remDia, textoRem, imc, idade, coracao, temC, temPressao, temDiab, usaF, afina, grave, pre, precisa, estado, naoBate, EXAMES, DESF, norm } = T;
/* Remédios citados, por classe. Só leitura do que a pessoa escreveu */
const RCLASSES = [
  ['Pressão e coração', f=>!!remCor(f)], ['Diabetes', f=>!!remDia(f)],
  ['Humor, ansiedade ou sono', f=>/sertralina|fluoxetina|escitalopram|citalopram|paroxetina|venlafaxina|desvenlafaxina|duloxetina|bupropiona|trazodona|amitriptilina|clonazepam|rivotril|alprazolam|diazepam|zolpidem|quetiapina|risperidona|litio|lamotrigina|metilfenidato|ritalina|venvanse|lisdexanfetamina/.test(textoRem(f))],
  ['Tireoide', f=>/levotiroxina|puran|euthyrox|synthroid/.test(textoRem(f))],
  ['Pulmão', f=>/salbutamol|aerolin|budesonida|formoterol|alenia|symbicort|montelucaste|beclometasona/.test(textoRem(f))] ];
const RALERTA = ['Oscilando','Esgotado','Irritado'];

function relDados(previa){
  const todos=S.ps.filter(p=>p.dados!==false), subiu=todos.filter(p=>previa?p.ficha:p.veio);
  const G={par:subiu.filter(p=>p.tipo==='par'),leg:subiu.filter(p=>p.tipo!=='par')}, R={par:G.par.filter(p=>p.ficha),leg:G.leg.filter(p=>p.ficha)};
  const g=subiu, r=[...R.par,...R.leg], dois=G.par.length>=10&&G.leg.length>=10;
  const n=(t,l=r)=>l.filter(t).length, F=t=>p=>!!p.ficha&&t(p.ficha,p);
  return {todos,g,r,G,R,dois,n,F,previa,evs:S.evs.filter(e=>previa||e.pid==null||S.ps[e.pid].veio||e.quando)};
}

async function relatorioSaude({previa=false,exemplo=false}={}){
  const JS=await pegaPdf(), d=new JS({unit:'mm',format:'a4',compress:true}), D=relDados(previa), {g,r,G,R,dois,n,F,evs}=D;
  for(const [k,b] of Object.entries(window.FONTES_REL)){ d.addFileToVFS(k+'.ttf',b); d.addFont(k+'.ttf','rel',k); }
  const logo=await paraJpeg('assets/escudo-vale-da-cura.png',420,0,'#0e0e0f').catch(()=>null), logoC=await paraJpeg('assets/escudo-vale-da-cura.png',420,0,'#faf9f6').catch(()=>null);
  const M=17,W=210-2*M,FIM=280; let pg=0,escuro=false; const sobra=[];
  /* ---------- Escrita ---------- */
  const limpa=t=>String(t??'').replace(/≥\s*/g,'a partir de ').replace(/[^\x20-\x7e\xa0-\xff–•“”−\n]/g,'');
  const fonte=(k,t)=>{d.setFont('rel',k);d.setFontSize(t)};
  const txt=(t,x,y,tam=9,k='normal',c=escuro?RC.branco:RC.tinta,o)=>{fonte(k,tam);d.setTextColor(...c);d.text(Array.isArray(t)?t:limpa(t),x,y,o)};
  const quebra=(t,w,tam,k='normal')=>{fonte(k,tam);return d.splitTextToSize(limpa(t),w)};
  const par=(t,x,y,w,tam=9.6,c,k='normal',e=1.42)=>{const l=quebra(String(t).replace(/^[a-z]/,z=>z.toUpperCase()),w,tam,k);l.forEach((z,i)=>txt(z,x,y+i*tam*.3528*e,tam,k,c));return y+l.length*tam*.3528*e};
  const cap=(t,x,y,c=RC.lar2,tam=7.2,o)=>{ t=limpa(t).toUpperCase(); fonte('bold',tam); const w=d.getTextWidth(t)+.35*(t.length-1), al=o&&o.align; d.setTextColor(...c); d.setCharSpace(.35); d.text(t,al==='right'?x-w:al==='center'?x-w/2:x,y); d.setCharSpace(0) };
  const cx=(x,y,w,h,c)=>{d.setFillColor(...c);d.rect(x,y,w,h,'F')}, risco=(x,y,w,c=RC.linha,e=.2)=>{d.setDrawColor(...c);d.setLineWidth(e);d.line(x,y,x+w,y)};
  /* ---------- Números ---------- */
  const pn=(a,t)=>t?Math.round(a/t*100):0, pq=(a,t)=>!t?'':a&&a<3?'':pn(a,t)+'%', q=a=>a>0&&a<3?'<3':String(a), v1=v=>v.toFixed(1).replace('.',',');
  const pes=(a,um='pessoa',mais=um+'s')=>a>0&&a<3?'menos de 3 '+mais:`${a||'nenhuma'} ${a===1||!a?um:mais}`;
  const med=(l,f)=>l.length?l.reduce((a,p)=>a+f(p),0)/l.length:0, dez=(a,t)=>Math.round(a/t*10);
  const conta=t=>({n:n(t),par:n(t,R.par),leg:n(t,R.leg)});
  /* ---------- Blocos ---------- */
  const titulo=(t,y,tam=33)=>{ // {trecho} sai em laranja
    fonte('cond',tam); const esp=d.getTextWidth(' '); let x=M,on=false; const alt=tam*.3528*.98;
    for(const p of limpa(t).split(/\s+/)){ let s=p; if(s.startsWith('{')){on=true;s=s.slice(1)} const fecha=s.includes('}'),[a,b='']=s.split('}'); fonte('cond',tam); const w=d.getTextWidth(a+b); if(x>M&&x+w>M+150){x=M;y+=alt} txt(a,x,y,tam,'cond',on?(escuro?RC.lar:RC.lar2):undefined); if(b) txt(b,x+d.getTextWidth(a),y,tam,'cond'); if(fecha) on=false; x+=w+esp; }
    return y+alt*.55; };
  const pagina=(sec,kicker,tit,lead,esc=false)=>{ d.addPage(); pg++; escuro=esc; cx(0,0,210,297,esc?RC.preto:RC.papel); const L=esc?logo:logoC,c2=esc?[160,160,165]:RC.cinza;
    if(L) d.addImage(L.d,'JPEG',M,11,8.6,8.6*L.r); txt(REL.marca,M+12,16,10.5,'bold'); cap('Relatório de saúde · '+REL.top,M+12,20,c2,6);
    cap('Seção '+String(pg).padStart(2,'0'),210-M,16,esc?RC.lar:RC.lar2,6.6,{align:'right'}); cap(sec,210-M,20,c2,6,{align:'right'}); risco(M,25.5,W,esc?[60,60,64]:RC.linha);
    risco(M,284,W,esc?[60,60,64]:RC.linha); cap(REL.marca+' · Equipe Hakunas',M,288.5,c2,6); cap(REL.top+' · '+REL.praca,105,288.5,c2,6,{align:'center'}); cap('Página '+String(pg+1).padStart(2,'0'),210-M,288.5,c2,6,{align:'right'});
    if(exemplo) cap('Exemplo com pessoas inventadas',105,8,esc?RC.lar:RC.ver,7,{align:'center'}); else if(previa) cap('Prévia, antes do check-in',105,8,RC.ver,7,{align:'center'});
    cap(kicker,M,35,esc?RC.lar:RC.lar2); let y=titulo(tit,46.5); return lead?par(lead,M,y+2.5,150,10.2,esc?[205,205,210]:[70,70,75])+3:y+4; };
  const usou=y=>{ if(y>FIM+1) sobra.push([pg+1,Math.round(y)]); return y; };
  const sub=(t,y,x=M,nota)=>{ txt(t,x,y+4,12.5,'bold'); if(nota) cap(nota,x,y+8.4,RC.cinza,6); return y+(nota?12:8.5); };
  const grandes=(y,l)=>{ const w=W/3; for(let i=0;i<l.length;i+=3){ risco(M,y,W,i?RC.linha:RC.tinta,i?.2:.6); let m=0; l.slice(i,i+3).forEach(([v,t,s],j)=>{const x=M+j*w; txt(v,x,y+12.5,32,'cond',RC.lar2); txt(t,x,y+18.2,9.4,'bold'); m=Math.max(m,par(s,x,y+22.6,w-7,7.8,RC.cinza))}); y=m+2.5; } return usou(y+1); };
  const caixa=(y,kicker,t,{x=M,w=W,h=0,e=false}={})=>{ const l=quebra(t,w-12,8.8), H=Math.max(h,l.length*8.8*.3528*1.42+12.5); cx(x,y,w,H,e?RC.preto:RC.pedra); cx(x,y,1.1,H,RC.lar); cap(kicker,x+6,y+6.6,e?RC.lar:RC.lar2,6.6); par(t,x+6,y+11.6,w-12,8.8,e?RC.branco:RC.tinta); return usou(y+H+5); };
  const legenda=(y,x=M)=>{ if(!dois) return; cx(x,y-2.3,3,3,RC.lar); txt(`Participantes (${R.par.length})`,x+4.4,y+.3,8,'normal',RC.cinza); cx(x+38,y-2.3,3,3,RC.tinta); txt(`Legendários (${R.leg.length})`,x+42.4,y+.3,8,'normal',RC.cinza); };
  /* Barras: uma por grupo, em % de cada grupo. Assim 40 participantes e 120 legendários podem ser comparados. */
  const barras=(y,l,{x=M,w=W,rot=54,cor,passo=dois&&!cor?9.4:7.4,tam=9}={})=>{ const lista=l.map(([t,f,c])=>[t,typeof f==='function'?conta(f):f,c]), bw=w-rot-(dois&&!cor?34:21), base=k=>dois?R[k].length:r.length;
    const mx=Math.max(1,...lista.flatMap(([,c])=>dois&&!cor?[pn(c.par,base('par')),pn(c.leg,base('leg'))]:[pn(c.n,r.length)]));
    lista.forEach(([t,c,cc])=>{ txt(quebra(t,rot-3,tam)[0],x,y+3.4,tam,'normal'); const b=(yy,h,p,co)=>{cx(x+rot,yy,bw,h,RC.trilho); if(p) cx(x+rot,yy,Math.max(.8,bw*p/mx),h,co)};
      if(dois&&!cor){ b(y,2.7,pn(c.par,R.par.length),RC.lar); b(y+3.3,2.7,pn(c.leg,R.leg.length),RC.tinta); const X=x+rot+bw; txt(pq(c.par,R.par.length)||q(c.par),X+11,y+2.4,7.6,'bold',RC.lar2,{align:'right'}); txt(pq(c.leg,R.leg.length)||q(c.leg),X+11,y+5.8,7.6,'bold',RC.tinta,{align:'right'}); txt(q(c.n),x+w,y+4.4,10,'bold',undefined,{align:'right'}); }
      else { b(y,4.6,pn(c.n,r.length),cc||cor||RC.lar); txt(q(c.n),x+w-10,y+3.9,9.4,'bold',undefined,{align:'right'}); txt(pq(c.n,r.length),x+w,y+3.9,7.4,'normal',RC.cinza,{align:'right'}); }
      y+=passo; }); return usou(y+1.5); };
  /* cols: [título, largura, alinhado à direita]; linhas: valores, com {b:1} forte e {c:cor} */
  const tabela=(y,cols,ls,{x=M,alt=7}={})=>{ let X=x; const xs=cols.map(([t,w,dr])=>{const o=[X,w,dr];X+=w;return o}), T=X-x; xs.forEach(([a,w,dr],i)=>cap(cols[i][0],dr?a+w:a,y+3,RC.cinza,6,dr?{align:'right'}:undefined)); y+=5; risco(x,y,T,RC.tinta,.5);
    ls.forEach(l=>{ const o=l[l.length-1]&&typeof l[l.length-1]==='object'&&!Array.isArray(l[l.length-1])?l[l.length-1]:{}, cs=xs.map(([,w,dr],i)=>quebra(l[i]??'',w-(dr?0:3),i?8.8:9,o.b||(!i&&o.f)?'bold':'normal')), h=Math.max(alt,Math.max(...cs.map(z=>z.length))*3.9+3.2); if(o.b) risco(x,y,T,RC.tinta,.35);
      cs.forEach((z,i)=>{const [a,w,dr]=xs[i];z.forEach((s,k)=>txt(s,dr?a+w:a,y+4.7+k*3.9,i?8.8:9,o.b||i===o.d?'bold':'normal',i===o.d?RC.lar2:undefined,dr?{align:'right'}:undefined))}); y+=h; risco(x,y,T); }); return usou(y+4); };
  const COL=(t,extra=[])=>dois?[[t,W-84-extra.reduce((a,e)=>a+e[1],0)],['Participantes',28,1],['Legendários',28,1],['Total',28,1],...extra]:[[t,W-40],['Total',40,1]];
  const lin=(t,c,o={})=>{const f=(a,b)=>q(a)+(pq(a,b)&&o.p!==false?`  (${pq(a,b)})`:''),b=o.base||{par:R.par.length,leg:R.leg.length,n:r.length};return dois?[t,f(c.par,b.par),f(c.leg,b.leg),f(c.n,b.n),{...o,d:3}]:[t,f(c.n,b.n),{...o,d:1}]};
  const cG=t=>({n:g.filter(t).length,par:G.par.filter(t).length,leg:G.leg.filter(t).length}), bG={n:g.length,par:G.par.length,leg:G.leg.length};
  /* Uma faixa por grupo, dividida em partes que somam 100% */
  const faixas=(y,cats)=>{ const l=dois?[['Participantes',R.par],['Legendários',R.leg]]:[['Todos',r]]; l.forEach(([t,g_])=>{ txt(t,M,y+6,9.4,'bold'); let x=M+27; const w=W-27; cats.forEach(([,f,c,ct])=>{const a=g_.filter(f).length,L=g_.length?w*a/g_.length:0; if(!L) return; cx(x,y,Math.max(.4,L-.5),9.5,c); if(L>10&&a>2) txt(pn(a,g_.length)+'%',x+L/2,y+6.2,9,'bold',ct||RC.branco,{align:'center'}); x+=L}); y+=12; });
    const lw=W/cats.length; cats.forEach(([t,f,c],i)=>{const x=M+i*lw; cx(x,y+1.5,lw-4,1,c); txt(t,x,y+6.8,8.8,'bold'); txt(`${q(n(f))} de ${r.length}${pq(n(f),r.length)?' · '+pq(n(f),r.length):''}`,x,y+10.8,7.8,'normal',RC.cinza)}); return usou(y+16); };

  /* ---------- Contas usadas em mais de uma página ---------- */
  const IMCv=p=>imc(p.ficha), medOk=p=>!!p.ficha&&IMCv(p)>=15&&IMCv(p)<=60, rM=r.filter(medOk);
  const obeso=F((f,p)=>medOk(p)&&imc(f)>=30), acima=F((f,p)=>medOk(p)&&imc(f)>=25), sed=F(f=>f.treino==='Nenhuma'), curto=F(f=>f.caminha==='Menos de 1 km'), cinco=F(f=>['Menos de 1 km','De 1 a 5 km'].includes(f.caminha));
  const emo=F(f=>RALERTA.includes(f.emocional)), rEmo=r.filter(p=>p.ficha.emocional), rPla=r.filter(p=>p.ficha.plano!==undefined), semPlano=F(f=>f.plano===false), cond=F(f=>f.cond&&(f.cond_que||[]).length>0), card=F((f,p)=>coracao(p).n===2), has=F(f=>temPressao(f)), dia=F(f=>temDiab(f)), osso=F(f=>temC(f,'Coluna ou joelho')), ans=F(f=>temC(f,'Ansiedade ou pânico'));
  const remd=F(f=>f.remedio), alg=F(f=>f.alergia), ana=F(f=>f.alergia&&grave(f)), anti=F(f=>afina(f)), alto=F((f,p)=>pre(p).nivel>=2), crit=F((f,p)=>pre(p).nivel===3), esf=F(f=>f.esforco), naoSabe=F(f=>f.sangue==='Não sei'), neg=F(f=>/-$/.test(f.sangue||''));
  const falta=p=>precisa(p).filter(k=>estado(p,k)!=='ok'), semEx=p=>falta(p).length>0, inap=p=>p.inapto||(p.parecer&&p.parecer.st==='inapto'), lib=p=>!!p.parecer&&p.parecer.st!=='inapto', reav=p=>p.decisoes>1;
  const atend=new Set(evs.filter(e=>e.pid!=null).map(e=>e.pid)), foiAt=p=>atend.has(p.id), nAt=g.filter(foiAt).length, preAlto=g.filter(p=>foiAt(p)&&alto(p)).length, graves=evs.filter(e=>e.grav==='Grave').length, sairam=evs.filter(e=>['Desceu da montanha','Levado ao hospital'].includes(e.fim)).length;
  const N=r.length, idd=r.filter(p=>p.nasc), T=g.length, sTop=previa?'responderam à triagem':'subiram a montanha', cids=(()=>{const m={},nome={};r.forEach(p=>{const c=cidadeRel(p.ficha);if(!c) return;const k=norm(c);m[k]=(m[k]||0)+1;if(!nome[k]||norm(nome[k])===nome[k].toLowerCase()) nome[k]=c});return Object.entries(m).map(([k,q])=>[nome[k],q]).sort((a,b)=>b[1]-a[1])})(), nCid=cids.reduce((a,c)=>a+c[1],0), foraBV=nCid-(cids.find(c=>c[0]==='Boa Vista')||[0,0])[1];
  const dif=(t)=>pn(n(t,R.par),R.par.length)-pn(n(t,R.leg),R.leg.length);
  const CONDS=['Coluna ou joelho','Ansiedade ou pânico','Pressão alta','Asma ou pulmão','Diabetes','Coração','Rins','Convulsão ou epilepsia','Sangramento fácil','Doença de Chagas','AVC (derrame)','Outro'].map(c=>[c==='Outro'?'Outra condição':c,c==='Pressão alta'?has:c==='Diabetes'?dia:F(f=>temC(f,c))]).sort((a,b)=>(a[0]==='Outra condição')-(b[0]==='Outra condição')||n(b[1])-n(a[1]));

  const nSE=g.filter(semEx).length, e_=(a,b)=>conta(p=>a(p)&&b(p));
  const cont=(l,f)=>{const m={};l.forEach(e=>[].concat(f(e)).forEach(k=>k&&(m[k]=(m[k]||0)+1)));return Object.entries(m).sort((a,b)=>b[1]-a[1])}, tipos=cont(evs,e=>e.tipo), aBase=r.filter(alto).length, bBase=N-aBase;
  const rec=[
    n(alto)>2&&[9,`Montar a equipe médica pensando em ${n(alto)} pessoas.`,`${pn(n(alto),N)}% ficaram em risco moderado ou crítico. Esse número define quantos socorristas, pontos de apoio e materiais levar.`],
    !previa&&nSE>2&&[8.5,'Fechar os exames antes do dia da subida.',`${pes(nSE)} subiram com exame pendente. Começar a cobrança um mês antes e repetir toda semana, pela lista do controle do ADM.`],
    n(cinco)>2&&[8,'Criar um subgrupo de caminhada com retaguarda.',`${pes(n(cinco))} param antes dos 5 km. Um subgrupo com equipe própria evita que o ritmo de todos dependa deles.`],
    n(emo)>2&&[7.6,'Ter um responsável pelo acolhimento.',`${pes(n(emo))} chegaram oscilando, esgotadas ou irritadas. O cuidado emocional merece o mesmo planejamento do cuidado físico.`],
    n(has)>2&&[7.2,'Medir a pressão em pontos fixos.',`${pes(n(has))} têm pressão alta${e_(obeso,has).n>2?`, ${e_(obeso,has).n} delas também com obesidade`:''}. Medir por rotina, sem esperar a queixa.`],
    tipos.length&&tipos[0][1]>2&&!previa&&[8.2,`Prevenir ${tipos[0][0].toLowerCase()}, o motivo mais comum na tenda.`,`Foram ${tipos[0][1]} atendimentos por esse motivo. ${{'Torção ou fratura':'Reforçar a orientação sobre calçado, bastão e ritmo na descida.','Desidratação':'Aumentar os pontos de água e lembrar de beber em cada parada.','Corte':'Orientar o uso de luva e calça comprida, e levar mais curativos.','Queda':'Rever os trechos escorregadios e sinalizar antes da subida.','Mal-estar':'Garantir pausas e comida leve nos trechos longos.','Pressão':'Conferir se cada um levou e tomou o remédio.','Alergia ou picada':'Levar repelente e deixar a adrenalina na trilha, não só na tenda.'}[tipos[0][0]]||'Rever com os Hakunas o que poderia ter evitado cada caso.'}`],
    n(remd)>2&&[6.5,'Conferir os remédios no check-in.',`${pes(n(remd))} tomam remédio todo dia. Cada um deve mostrar que levou para todos os dias e mais dois de reserva.`],
    n(ana)>0&&[7,'Deixar a adrenalina perto de quem precisa.',`${pes(n(ana))} têm risco de alergia grave. Ela precisa estar na trilha, com alguém treinado para aplicar.`],
    n(naoSabe)/N>.1&&[5,'Pedir o tipo sanguíneo na inscrição.',`${pes(n(naoSabe))} não sabem o próprio tipo. Dá tempo de descobrir junto com os outros exames.`],
    rPla.length&&n(semPlano)/rPla.length>.4&&[5.5,'Combinar o socorro com a rede pública.',`${pn(n(semPlano),rPla.length)}% não têm plano de saúde. Avisar o hospital de referência e definir o transporte antes do TOP.`]
  ].filter(Boolean).sort((a,b)=>b[0]-a[0]).slice(0,7);

  /* ---------- Capa ---------- */
  cx(0,0,210,297,RC.preto); d.setFillColor(...RC.lar); d.circle(166,104,50,'F');
  { const s=[[0,168],[24,142],[44,158],[70,126],[92,147],[117,112],[143,150],[161,136],[186,160],[210,146]]; d.setFillColor(...RC.preto); d.setDrawColor(...RC.preto); d.lines([...s.slice(1).map((p,i)=>[p[0]-s[i][0],p[1]-s[i][1]]),[0,150],[-210,0]],0,168,[1,1],'F',true); d.setDrawColor(120,118,114); d.setLineWidth(.3); s.slice(1).forEach((p,i)=>d.line(...s[i],...p)); }
  escuro=true; if(logo) d.addImage(logo.d,'JPEG',M,15,21,21*logo.r); txt(REL.marca,M+27,27,17,'cond'); cap('Equipe Hakunas · Relatório de saúde',M+27,32,[170,170,175],6.6);
  if(exemplo||previa) { cx(M,192-14,exemplo?74:58,7.5,RC.lar); cap(exemplo?'Exemplo com pessoas inventadas':'Prévia, antes do check-in',M+3,183,RC.preto,7.4); }
  txt('Os números de saúde',M,203,45,'cond'); { txt('do',M,220,45,'cond'); const w=d.getTextWidth('do '); txt(REL.top,M+w,220,45,'cond',RC.lar); }
  risco(M,230,W,[70,70,74]); [['Praça',REL.praca],['Data',REL.data],['Participantes',String(G.par.length)],['Legendários',String(G.leg.length)]].forEach(([a,b],i)=>{const x=M+[0,48,102,140][i]; cap(a,x,237,[150,150,155],6.2); txt(b,x,243,12,'bold')});
  par(previa?'Retrato de quem respondeu à triagem até agora. O relatório final usa só quem fez check-in.':'Quem subiu a montanha pela primeira vez e quem subiu para servir: como chegaram, o que aconteceu lá em cima e o que melhorar no próximo TOP.',M,252,140,10,[200,200,205]);
  cap('Documento interno · só números do grupo · ninguém é identificado',M,276,[150,150,155],6.4); cap('Gerado em '+new Date().toLocaleDateString('pt-BR',{timeZone:'America/Boa_Vista'}),M,281,[150,150,155],6.4);

  /* ---------- 1. Resumo ---------- */
  const pior=CONDS.filter(c=>c[0]!=='Outra condição')[0];
  const ach=[
    [n(obeso)/Math.max(1,rM.length)*1.1,'O peso pede atenção no ritmo da caminhada.',`${pn(n(acima),rM.length)}% estão acima do peso e ${pn(n(obeso),rM.length)}% já em obesidade. Isso muda o ritmo, a água e o tempo de resgate de todo o grupo.`],
    dois&&[Math.abs(dif(cond))/60+.1,dif(cond)>=0?'Participantes chegam com mais problemas de saúde.':'Quem serve também precisa de cuidado.',`${pn(n(cond,R.par),R.par.length)}% dos participantes declararam algum problema de saúde. Entre os legendários são ${pn(n(cond,R.leg),R.leg.length)}%.`],
    pior&&[n(pior[1])/N*1.1,`${pior[0]} é o problema mais declarado.`,`Aparece em ${pes(n(pior[1]))}, ${pn(n(pior[1]),N)}% de quem respondeu. ${{'Coluna ou joelho':'Descida com carga é o momento de maior risco.','Ansiedade ou pânico':'O acolhimento em campo precisa ser planejado.','Pressão alta':'Aferir a pressão em pontos fixos evita surpresa.'}[pior[0]]||'A equipe precisa ter conduta combinada antes de subir.'}`],
    rPla.length&&[n(semPlano)/rPla.length*.5,`${pn(n(semPlano),rPla.length)}% não têm plano de saúde.`,`São ${pes(n(semPlano))} que dependem da rede pública e da estrutura montada pela organização.`],
    rEmo.length&&n(emo)>2&&[n(emo)/rEmo.length*1.4,`${pn(n(emo),rEmo.length)}% chegaram fora do equilíbrio emocional.`,`${pes(n(emo))} se descreveram oscilando, esgotadas ou irritadas. É o dado que nenhum exame mostra.`],
    !previa&&nAt>2&&[.6,`${pn(nAt,T)}% precisaram de atendimento na montanha.`,`Foram ${pes(evs.length,'atendimento')} para ${pes(nAt)}. ${preAlto>2?`${pn(preAlto,nAt)}% dos atendidos já apareciam na triagem como risco moderado ou crítico.`:'A maior parte não tinha alerta importante na triagem.'}`],
    !previa&&g.filter(semEx).length>2&&[.55,`${pn(g.filter(semEx).length,T)}% subiram com exame pendente.`,`${pes(g.filter(semEx).length)} fizeram check-in sem todos os exames válidos. A cobrança precisa terminar antes da data do TOP.`]
  ].filter(Boolean).sort((a,b)=>b[0]-a[0]).slice(0,4);
  let y=pagina('Resumo','O TOP em uma página',`${T} pessoas ${sTop}. {${pn(n(alto),N)}% pediam atenção especial}.`,`${G.par.length} participantes e ${G.leg.length} legendários. ${N===T?'Todos responderam':`${pn(N,T)}% responderam`} ao questionário de saúde, e é dessas respostas que saem os números deste relatório.`);
  y=grandes(y,[[pn(N,T)+'%','Responderam à triagem',`${N} de ${T} pessoas`],[String(Math.round(med(idd,idade))),'Anos, idade média',dois?`Participantes ${Math.round(med(R.par.filter(p=>p.nasc),idade))}, legendários ${Math.round(med(R.leg.filter(p=>p.nasc),idade))}`:'Idade no primeiro dia do TOP'],[v1(med(rM,IMCv)),'IMC médio',`${pn(n(obeso),rM.length)}% com obesidade`],
    [pn(n(cond),N)+'%','Com problema de saúde',`${pes(n(cond))} com pelo menos um`],[pn(n(alto),N)+'%','Risco moderado ou crítico',`${pes(n(alto))} na pré-análise`],previa?[pn(g.filter(semEx).length,T)+'%','Com exame pendente',pes(g.filter(semEx).length)]:[String(evs.length),'Atendimentos na montanha',evs.length?`${pes(graves,'grave','graves').replace('nenhuma grave','nenhum grave')}, ${sairam?pes(sairam,'saída antecipada','saídas antecipadas'):'ninguém precisou descer'}`:'Nenhum registro na tenda']]);
  y=sub('O que mais chama atenção',y+3);
  ach.forEach(([,t,s],i)=>{ risco(M,y,W); txt(String(i+1).padStart(2,'0'),M,y+8.6,17,'cond',RC.lar2); txt(t,M+14,y+6.4,10.6,'bold'); y=par(s,M+14,y+11.4,W-16,9,RC.cinza)+2; });
  if(rec.length){ y+=4; const t=rec.slice(0,3), H=t.length*7.4+13; cx(M,y,W,H,RC.preto); cap('Por onde começar o próximo TOP',M+7,y+8,RC.lar); t.forEach(([,z],i)=>{txt(String(i+1),M+7,y+16+i*7.4,12,'cond',RC.lar);txt(z,M+14,y+16+i*7.4,10.2,'bold',RC.branco)}); y+=H; } usou(y);

  /* ---------- 2. Quem subiu ---------- */
  const veioCom=p=>semEx(p)||!p.ficha||!p.foto&&!p.fotoArq, pend=g.filter(veioCom).length, bT={n:D.todos.length,par:D.todos.filter(p=>p.tipo==='par').length,leg:D.todos.filter(p=>p.tipo!=='par').length};
  y=pagina('Quem subiu','Cadastro, check-in e documentos',previa?`{${N} pessoas} já responderam à triagem.`:pend?`${T} subiram. {${pend>2?pn(pend,T)+'%':'Menos de 3'} com algo pendente}.`:`${T} subiram, {todos com tudo entregue}.`,previa?'Esta prévia mostra o cadastro até agora.':'A lista vem do check-in da Ticket and Go. Quem se inscreveu e não apareceu fica fora de todas as contas das próximas páginas.');
  y=tabela(y,COL('Etapa'),[lin('No cadastro do TOP',bT,{p:false}),...(previa?[]:[lin('Fizeram check-in',bG,{base:bT})]),lin('Responderam à triagem',cG(p=>p.ficha),{base:bG}),lin('Com todos os exames válidos',cG(p=>!semEx(p)),{base:bG}),lin('Liberados pelos Hakunas',cG(lib),{base:bG}),lin(previa?'Com algo pendente':'Subiram com algo pendente',cG(veioCom),{base:bG,b:1})]);
  const inc=r.filter(p=>naoBate(p).length).length, medR=N-rM.length;
  y=sub('Confiança nas respostas',y+3); y=grandes(y,[[pn(inc,N)+'%','Com resposta para conferir','Uma resposta não combina com a outra. O médico confirma com a pessoa'],[q(medR),'Peso ou altura improvável','Ficaram fora das contas de IMC'],[pn(nCid,N)+'%','Informaram a cidade','A pergunta mostra quem vem de longe']]);
  const wx=(W-6)/2,h0=y+3, tx1='Cada pessoa soma pontos pelo que respondeu: sinais do coração, pressão, diabetes, cigarro, sedentarismo, alergia grave, idade, obesidade e respostas que não batem. A soma define quatro faixas: sem alerta, atenção, risco moderado e risco crítico.', tx2='Este documento só tem números do grupo. Contagem de uma ou duas pessoas aparece como “<3”. Cidades com menos de três pessoas entram juntas em “Outras cidades”. '+(dois?'As porcentagens comparam cada grupo com ele mesmo.':'Um dos grupos tem menos de dez pessoas, então a comparação entre os grupos foi retirada.');
  caixa(h0,'Como o risco é calculado',tx1,{w:wx,h:43}); y=caixa(h0,'Como protegemos as pessoas',tx2,{x:M+wx+6,w:wx,h:43});

  /* ---------- 3. Perfil ---------- */
  const FX=[['Até 24 anos',0,24],['25 a 34 anos',25,34],['35 a 44 anos',35,44],['45 a 54 anos',45,54],['55 anos ou mais',55,200]].map(([t,a,b])=>[t,p=>!!p.nasc&&idade(p)>=a&&idade(p)<=b]), fm=FX.slice().sort((a,b)=>n(b[1])-n(a[1]))[0];
  y=pagina('Perfil','Idade, cidade e tipo sanguíneo',`${dez(n(fm[1]),N)} em cada 10 têm {${fm[0].toLowerCase()}}.`,`A idade média é de ${v1(med(idd,idade))} anos. ${n(p=>p.nasc&&idade(p)>=40)?`${pes(n(p=>p.nasc&&idade(p)>=40))} têm 40 anos ou mais e precisaram também do teste ergométrico.`:'Ninguém precisou do teste ergométrico pela idade.'}`);
  y=sub('Faixa de idade',y); legenda(y,M); y=barras(y+4.5,FX); const y3=y+4;
  { const gr=cids.filter(c=>c[1]>2).slice(0,6), out=nCid-gr.reduce((a,c)=>a+c[1],0), l=[...gr.map(([c,k])=>[c,{n:k}]),...(out?[['Outras cidades',{n:out}]]:[]),...(N-nCid?[['Não informado',{n:N-nCid}]]:[])];
    y=sub('De onde vieram',y3); y=barras(y,l,{w:100,rot:38,cor:RC.lar}); y=par(nCid?`${pes(foraBV)} vieram de fora de Boa Vista e dependem da nossa estrutura durante todo o TOP.`:'A pergunta sobre a cidade ainda não tinha respostas.',M,y+3,98,8.8,RC.cinza); }
  { const x=M+110,w=W-110; cx(x,y3,w,86,RC.pedra); cap('Tipo sanguíneo referido',x+6,y3+7,RC.lar2,6.6); let z=y3+14; ['O+','A+','B+','AB+','O-','A-','B-','AB-','Não sei'].forEach(t=>{const a=n(F(f=>f.sangue===t));txt(t==='Não sei'?'Não sabe':t,x+6,z,9.6,'bold',t.endsWith('-')?RC.ver:RC.tinta);txt(q(a),x+w-6,z,9.6,'bold',undefined,{align:'right'});z+=5.4;risco(x+6,z-3.7,w-12)}); par(`Rh negativo: ${pes(n(neg))}. É o sangue mais difícil de conseguir numa emergência.`,x+6,z+2,w-12,8,RC.cinza); usou(Math.max(y,y3+86)); }

  /* ---------- 4. Peso ---------- */
  const IMf=(a,b)=>p=>medOk(p)&&IMCv(p)>=a&&IMCv(p)<b;
  y=pagina('Peso e altura',`IMC de ${rM.length} pessoas`,`${pn(n(acima),rM.length)}% acima do peso, {${pn(n(obeso),rM.length)}% em obesidade}.`,'O peso define o ritmo da caminhada, o consumo de água, o desgaste do joelho e quantas pessoas são necessárias para carregar uma maca.');
  y=faixas(y+1,[['Abaixo ou normal',IMf(0,25),RC.verde],['Sobrepeso',IMf(25,30),RC.amb],['Obesidade grau 1',IMf(30,35),RC.lar],['Grau 2 ou 3',IMf(35,99),RC.ver]]);
  y=grandes(y+2,[[v1(med(rM,IMCv)),'IMC médio',dois?`Participantes ${v1(med(R.par.filter(medOk),IMCv))}, legendários ${v1(med(R.leg.filter(medOk),IMCv))}`:'Normal vai até 25'],[Math.round(med(rM,p=>p.ficha.medidas.peso))+' kg','Peso médio',`Altura média de ${v1(med(rM,p=>+p.ficha.medidas.altura)/100).replace(/,(\d)$/,(m,z)=>','+(med(rM,p=>+p.ficha.medidas.altura)/100).toFixed(2).slice(2))} m`],[q(n(p=>medOk(p)&&+p.ficha.medidas.peso>=110)),'Com 110 kg ou mais','Conferir a capacidade da maca']]);
  y=sub('Quando o peso soma com outro fator',y+4);
  y=tabela(y,COL('Combinação'),[lin('Obesidade e pressão alta',e_(obeso,has)),lin('Obesidade e sedentarismo',e_(obeso,sed)),lin('Obesidade e dor na coluna ou no joelho',e_(obeso,osso)),lin('Obesidade e 40 anos ou mais',e_(obeso,p=>idade(p)>=40)),lin('Obesidade, no total',conta(obeso),{b:1})]);
  y=caixa(y+2,'Na prática','Quem soma obesidade com pressão alta, sedentarismo ou dor no joelho não precisa ficar de fora, mas precisa de ritmo controlado, água e alguém da equipe por perto na subida e principalmente na descida.');

  /* ---------- 5. Preparo ---------- */
  y=pagina('Preparo físico','Treino, caminhada e esforço',`${pn(n(sed),N)}% não treinam e {${n(cinco)?pn(n(cinco),N)+'% param antes dos 5 km':'todos passam dos 5 km'}}.`,`${pn(N-n(sed),N)}% fazem algum exercício toda semana. ${n(curto)?`O grupo que pede plano próprio é de ${pes(n(curto))}: quem não consegue caminhar nem 1 km sem parar.`:'Ninguém declarou limite abaixo de 1 km.'}`);
  { const w=(W-10)/2, x2=M+w+10, a=(f,l)=>l.map(o=>[o,F(z=>z[f]===o)]); legenda(y+1); const y0=y+5; sub('Exercício por semana',y0); sub('Caminha sem parar',y0,x2); const o={w,rot:29,tam:8.6}; const y1=barras(y0+9,a('treino',['Nenhuma','1 ou 2 vezes','3 ou 4 vezes','5 ou mais']),o); y=Math.max(y1,barras(y0+9,a('caminha',['Menos de 1 km','De 1 a 5 km','De 5 a 10 km','Mais de 10 km']),{...o,x:x2})); }
  y=sub('Depois de três lances de escada',y+4); y=barras(y,['Normal','Um pouco ofegante','Preciso parar','Com dor no peito ou tontura'].map(o=>[o,F(f=>f.escada===o)]),{rot:58});
  y=sub('Já passou mal fazendo esforço',y+4); y=tabela(y,COL('Situação'),[lin('Já sentiu algo no esforço',conta(esf)),lin('Dor no peito, desmaio ou coração disparado',conta(F(f=>f.esforco&&['Dor no peito','Desmaio','Coração disparado'].some(z=>(f.esforco_que||[]).includes(z))))),lin('Sentiu e nenhum médico investigou',conta(F(f=>f.esforco&&!f.esforco_med)),{b:1})]);
  y=caixa(y,'Na prática',n(cinco)?`${pes(n(cinco))} param antes dos 5 km. Sem um subgrupo com retaguarda, elas definem o ritmo de toda a coluna ou ficam para trás sem cobertura.`:'O grupo tem fôlego para a caminhada. Vale manter a retaguarda para imprevistos.');

  /* ---------- 6. Condições ---------- */
  const nC=p=>p.ficha&&p.ficha.cond?(p.ficha.cond_que||[]).length:0, cs=CONDS.filter(c=>n(c[1])).slice(0,12);
  y=pagina('Problemas de saúde','O que declararam ter ou já ter tido',cs.length?`{${cs[0][0]}} ${/ ou /.test(cs[0][0])?'lideram':'lidera'} a lista de problemas declarados.`:'Ninguém declarou problema de saúde.',`${pes(n(cond))} declararam pelo menos um problema, ${pn(n(cond),N)}% de quem respondeu. São respostas da própria pessoa, sem confirmação de diagnóstico.`);
  if(cs.length){ legenda(y+1); y=barras(y+6,cs); }
  y=sub('Quantos problemas cada pessoa soma',y+3); y=tabela(y,COL('Ao mesmo tempo'),[lin('Nenhum',conta(p=>nC(p)===0)),lin('Um',conta(p=>nC(p)===1)),lin('Dois',conta(p=>nC(p)===2)),lin('Três ou mais',conta(p=>nC(p)>2)),lin('Pelo menos um',conta(cond),{b:1})],{alt:6.6});

  /* ---------- 7. Remédios e alergias ---------- */
  y=pagina('Remédios e alergias','O que a equipe precisa saber antes de medicar',`${pn(n(remd),N)}% tomam remédio todo dia e {${pn(n(alg),N)}% têm alergia}.`,'Remédio esquecido em casa e remédio dado a quem tem alergia são dois riscos que a organização consegue evitar antes de subir.');
  y=grandes(y,[[q(n(remd)),'Tomam remédio todo dia',`${pes(n(F(f=>f.remedio&&f.sem_remedio)))} passam mal se ficarem um dia sem`],[q(n(anti)),'Usam remédio que afina o sangue','Qualquer batida na cabeça pede avaliação'],[q(n(ana)),'Com risco de alergia grave',`${pes(n(F(f=>f.alergia&&grave(f)&&f.adrenalina)))} com caneta de adrenalina`]]);
  { const w=(W-10)/2,y0=y+3; sub('Para que servem os remédios',y0); const ou=F(f=>f.remedio&&!RCLASSES.some(c=>c[1](f))); const y1=barras(y0+9.5,[...RCLASSES.map(([t,f])=>[t,{n:n(F(f))}]),['Outros',{n:n(ou)}]].filter(z=>z[1].n),{w,rot:43,cor:RC.lar,tam:8.6}); caixa(y0+2,'O que isso exige','Pedir que cada um leve o remédio para todos os dias do TOP e mais dois de reserva, com o nome na embalagem. A equipe confere no check-in quem toma remédio de pressão, diabetes, convulsão ou que afina o sangue.',{x:M+w+10,w,h:50}); y=Math.max(y1,y0+56); }
  const AL=[['Remédio','Conferir a ficha antes de dar qualquer remédio'],['Picada de inseto','Adrenalina ao alcance durante a trilha'],['Alimento','Avisar quem cuida da comida'],['Iodo ou contraste','Informar ao hospital em caso de remoção'],['Látex','Usar luva sem látex'],['Outra','Ler o detalhe na ficha']];
  y=sub('Alergias declaradas',y+2); y=tabela(y,[['Alergia a',46],['Pessoas',24,1],['',8],['O que fazer em campo',W-78]],AL.map(([a,c])=>[a,q(n(F(f=>f.alergia&&(f.alergia_que||[]).includes(a)))),'',c,{d:1}]),{alt:6.6});
  usou(par(`Vacina de tétano em dia: ${pn(n(F(f=>f.tetano==='Sim')),N)}%. ${pes(N-n(F(f=>f.tetano==='Sim')))} não tomaram ou não sabem. Um corte na montanha nesses casos pede vacina depois.`,M,y+1,W,8.8,RC.cinza));

  /* ---------- 8. Emocional e apoio ---------- */
  y=pagina('Estado emocional e apoio','O que os exames não mostram',rEmo.length?`${pn(n(emo),rEmo.length)}% chegaram {fora do equilíbrio emocional}.`:'Estado emocional {ainda sem respostas}.',rEmo.length?`${pes(n(emo))} se descreveram oscilando, esgotadas ou irritadas, e ${pes(n(F(f=>f.emocional==='Ansioso')))} disseram estar ansiosas. O TOP mexe com o emocional, então saber disso antes é cuidado.`:'As pessoas deste grupo responderam antes de a pergunta existir.');
  y=sub('Como estavam se sentindo',y); legenda(y); y=barras(y+4.5,['Equilibrado','Ansioso','Oscilando','Esgotado','Irritado'].map(o=>[o,F(f=>f.emocional===o)]));
  y=sub('Hábitos que mudam o cuidado',y+4); y=barras(y,[['Cigarro ou vape','Cigarro ou vape'],['Bebida quase todo dia','Bebida quase todo dia'],['Pré-treino ou termogênico','Pré-treino ou termogênico'],['Anabolizante','Anabolizante'],['Estimulante sexual','Estimulante sexual'],['Drogas','Droga']].map(([t,k])=>[t,F(f=>usaF(f,k))]));
  { const w=(W-6)/2,y0=y+3, a=pn(n(semPlano),rPla.length); cx(M,y0,w,48,RC.preto); cap('Sem plano de saúde',M+6,y0+7.5,RC.lar,6.6); txt(rPla.length?a+'%':'?',M+6,y0+24,42,'cond',RC.lar); par(rPla.length?`${pes(n(semPlano))} dependem da rede pública.${dois?` Participantes ${pn(n(semPlano,R.par),R.par.length)}%, legendários ${pn(n(semPlano,R.leg),R.leg.length)}%.`:''}`:'A pergunta ainda não tinha respostas.',M+6,y0+32,w-12,9,RC.branco); y=caixa(y0,'Na prática',`Combinar uma pessoa responsável pelo acolhimento, com a lista desses casos vista só pelos Hakunas. Bebida quase todo dia também importa: parar de repente pode causar tremor e confusão entre 6 e 72 horas depois.`,{x:M+w+6,w,h:48}); }

  /* ---------- 9. Risco ---------- */
  const nv=k=>F((f,p)=>pre(p).nivel===k), maior=[['sedentarismo',sed],['problema de saúde',cond],['obesidade',obeso],['sinal de alerta do coração',card],['falta de plano de saúde',semPlano],['alteração emocional',emo]].sort((a,b)=>Math.abs(dif(b[1]))-Math.abs(dif(a[1])))[0];
  y=pagina('Níveis de risco','Tudo somado',`${pn(n(nv(0)),N)}% sem alerta. {${pes(n(crit)).replace(/^\w/,c=>c.toUpperCase())} em risco crítico}.`,`${pes(n(alto))} ficaram em risco moderado ou crítico. É esse número, e não o total de pessoas, que define o tamanho da equipe médica no próximo TOP.`);
  y=faixas(y+1,[['Sem alerta',nv(0),RC.verde],['Atenção',nv(1),RC.amb],['Risco moderado',nv(2),RC.lar],['Risco crítico',nv(3),RC.ver]]);
  y=sub(dois?'Participantes e legendários lado a lado':'Indicadores',y+4); const IND=[['Algum problema de saúde',cond],['Sinal de alerta do coração',card],['Pressão alta',has],['Obesidade',obeso],['Não fazem exercício',sed],['Param antes dos 5 km',cinco],['Passaram mal no esforço',esf],['Alteração emocional',emo],['Remédio todo dia',remd],['Risco de alergia grave',ana],['Não sabem o tipo sanguíneo',naoSabe],['Sem plano de saúde',semPlano]];
  y=dois?tabela(y,[['Indicador',W-90],['Participantes',30,1],['Legendários',30,1],['Diferença',30,1]],[['Idade média',v1(med(R.par,idade)),v1(med(R.leg,idade)),(z=>(z>0?'+':z<0?'−':'')+v1(Math.abs(z)))(med(R.leg,idade)-med(R.par,idade)),{}],...IND.map(([t,f])=>{const c=conta(f),a=pq(c.par,R.par.length)||q(c.par),b=pq(c.leg,R.leg.length)||q(c.leg),z=pn(c.leg,R.leg.length)-pn(c.par,R.par.length),ok=!/</.test(a+b);return [t,a,b,ok?(z>0?'+':z<0?'−':'')+Math.abs(z)+' pontos':'poucos casos',{d:ok&&Math.abs(z)>=10?3:undefined}]})],{alt:6.7}):tabela(y,COL('Indicador'),IND.map(([t,f])=>lin(t,conta(f))),{alt:6.7});
  if(dois) usou(par(`A diferença mostra os legendários em relação aos participantes, em pontos de porcentagem. A maior distância está em ${maior[0]}.`,M,y,W,8.6,RC.cinza));

  /* ---------- 10. Exames ---------- */
  const exs=['ecg','laudo','ergo'], pediram=g.filter(p=>p.pediu).length, nRe=g.filter(reav).length;
  y=pagina('Exames e liberação','O trabalho dos Hakunas antes da subida',nSE?`${pn(T-nSE,T)}% com exames em dia. {${pes(nSE).replace(/^\w/,c=>c.toUpperCase())} ${previa?'com pendência':'subiram sem'}}.`:`{Todos} com os exames em dia.`,previa?'Situação dos exames até agora.':'Participante não sobe sem todos os exames. Legendário pode subir com exame pendente, e a cobrança continua depois.');
  y=grandes(y,[[String(g.filter(lib).length),'Liberados',`${pn(g.filter(lib).length,T)}% de quem ${previa?'respondeu':'subiu'}`],[q(pediram),'Com novo exame pedido','O Hakuna quis ver algo a mais'],[q(nRe),'Avaliados mais de uma vez','Decisão revista depois de conversa ou de novo exame']]);
  y=sub('Exame por exame',y+3); y=tabela(y,[['Exame',W-120],['Precisavam',24,1],['Válidos',24,1],['Vencidos',24,1],['Pedidos de novo',24,1],['Faltando',24,1]],[...exs.map(k=>[EXAMES[k].nome,p=>precisa(p).includes(k)?estado(p,k):'']),['Outros exames pedidos',null]].map(([t,f])=>{const es=f?g.map(f).filter(Boolean):g.flatMap(p=>precisa(p).filter(k=>!exs.includes(k)).map(k=>estado(p,k))),c=k=>q(es.filter(z=>z===k).length);return [t,q(es.length),c('ok'),c('vencido'),c('pedido'),c('falta'),{d:5}]}));
  y=sub('Situação na decisão médica',y+2); const st=k=>p=>!!p.parecer&&p.parecer.st===k;
  y=tabela(y,COL('Decisão'),[lin('Apto para o TOP',cG(st('apto')),{base:bG}),lin('Apto com restrição',cG(st('restricao')),{base:bG}),lin('Inapto',cG(inap),{base:bG}),lin('Sem decisão registrada',cG(p=>!p.parecer&&!p.inapto),{base:bG}),lin('Com exame pendente',cG(semEx),{base:bG,b:1})],{alt:6.6});
  { const ruim=g.filter(p=>inap(p)||p.tipo==='par'&&semEx(p)).length; y=caixa(y,ruim&&!previa?'Ponto grave':'Na prática',ruim&&!previa?`Há ${pes(ruim)} no check-in entre inaptos e participantes sem exame válido. Isso não deveria acontecer: a lista do controle do ADM precisa estar aberta na entrada.`:'Quanto antes o exame chega, mais tempo o Hakuna tem para pedir outro. O prazo de envio protege a equipe e a própria pessoa.'); }

  /* ---------- 11. Montanha ---------- */
  if(!previa){
    y=pagina('Atendimentos na montanha','O que aconteceu lá em cima',evs.length?`${pes(evs.length,'atendimento')}. {${sairam?pes(sairam,'saída antecipada','saídas antecipadas').replace(/^\w/,c=>c.toUpperCase()):'Ninguém precisou descer'}}.`:'{Nenhum atendimento} registrado na tenda.',evs.length?`${pes(nAt)} da lista ${nAt===1?'passou':'passaram'} pela tenda, ${pn(nAt,T)}% de quem subiu. Uma pessoa pode ter sido atendida mais de uma vez.`:'Se houve atendimento, ele não foi anotado na triagem. Registrar tudo, mesmo o curativo simples, é o que permite melhorar o próximo TOP.');
    if(evs.length){ const w=(W-10)/2, x2=M+w+10, y0=y; sub('Motivo do atendimento',y0); const mx=tipos[0][1]; let a=y0+10; tipos.slice(0,11).forEach(([t,k])=>{txt(t,M,a+3.3,8.8);cx(M+36,a,w-46,4.4,RC.trilho);cx(M+36,a,(w-46)*Math.max(k,k<3?2:0)/Math.max(mx,2),4.4,RC.lar);txt(q(k),M+w,a+3.6,9.4,'bold',undefined,{align:'right'});a+=7});
      sub('Como a pessoa ficou',y0,x2); const cols=[['',w-24],['Atendimentos',24,1]]; let b=tabela(y0+6,cols,DESF.map(t=>[t,q(evs.filter(e=>e.fim===t).length),{d:1}]),{x:x2,alt:6.6}); b=tabela(b+1,[['Gravidade',w-24],['Atendimentos',24,1]],['Leve','Moderada','Grave'].map(t=>[t,q(evs.filter(e=>e.grav===t).length),{d:1}]),{x:x2,alt:6.6}); y=Math.max(a,b)+3;
      y=sub('A triagem acertou?',y); const A=r.filter(p=>alto(p)&&foiAt(p)).length,B=r.filter(p=>!alto(p)&&foiAt(p)).length; { const x=M,h=40,w1=(W-6)/2; [[aBase,A,'Risco moderado ou crítico'],[bBase,B,'Sem alerta ou atenção']].forEach(([t,k,nm],i)=>{const X=x+i*(w1+6); cx(X,y,w1,h,i?RC.pedra:RC.preto); cap(nm,X+6,y+7.5,i?RC.lar2:RC.lar,6.6); txt(k&&k<3?'<3':pn(k,t)+'%',X+6,y+23.5,38,'cond',i?RC.tinta:RC.lar); par(`precisaram de atendimento, ${k&&k<3?'menos de 3':k} de ${t} pessoas`,X+6,y+31,w1-12,9,i?RC.tinta:RC.branco)}); y+=h+5; }
      const ra=aBase?A/aBase:0,rb=bBase?B/bBase:0; y=par(aBase>=10&&bBase>=10&&A>2&&B>2?ra>rb*1.2?`Quem a triagem apontou como risco moderado ou crítico precisou de atendimento ${v1(ra/rb)} vezes o que os outros precisaram. A triagem está olhando para as pessoas certas.`:'A diferença entre os dois grupos foi pequena. Vale um médico rever, com estes casos, os pontos usados na pré-análise.':'Os números são pequenos para uma conclusão firme. Repetir esta comparação nos próximos TOPs vai mostrar se a triagem aponta as pessoas certas.',M,y+2,W,9.4);
      const per=[['Madrugada, 0h às 6h',0,6],['Manhã, 6h às 12h',6,12],['Tarde, 12h às 18h',12,18],['Noite, 18h às 24h',18,24]], hr=evs.map(e=>+(String(e.quando).match(/(\d{1,2}):\d\d/)||[])[1]).filter(h=>h>=0), dias=cont(evs,e=>(String(e.quando).match(/^\d\d\/\d\d/)||[])[0]).sort((p,s)=>p[0].slice(3)+p[0].slice(0,2)<s[0].slice(3)+s[0].slice(0,2)?-1:1).slice(0,5);
      y=sub('Quando aconteceram',y+4); const cw=W/4; per.forEach(([t,i,f],j)=>{const k=hr.filter(h=>h>=i&&h<f).length;txt(q(k),M+j*cw,y+8,24,'cond',RC.lar2);txt(t,M+j*cw,y+13,8,'normal',RC.cinza)}); y=usou(y+17); usou(par('Por dia: '+dias.map(([k,v])=>`${k}, ${q(v)}`).join(' · ')+'. O horário é o do registro na tenda.',M,y+1.5,W,8.8,RC.cinza)); }
  }

  /* ---------- 12. Recomendações ---------- */
  const NUM=['Nenhuma','Uma','Duas','Três','Quatro','Cinco','Seis','Sete'];
  y=pagina('Próximo TOP','Do número para a decisão',rec.length?`${NUM[rec.length]} ${rec.length===1?'medida':'medidas'} para {o próximo TOP}.`:'O próximo TOP {começa aqui}.',rec.length?'Estas recomendações saem dos próprios números deste TOP. Os Hakunas decidem o que entra no planejamento.':'Ainda não há números suficientes para recomendar mudanças.',true);
  rec.forEach(([,t,s],i)=>{ risco(M,y,W,[60,60,64]); txt(String(i+1).padStart(2,'0'),M,y+9,18,'cond',RC.lar); txt(t,M+15,y+6.6,11,'bold'); y=par(s,M+15,y+11.8,W-17,9.2,[190,190,195])+2.6; }); usou(y);
  { const t=`${previa?'Base: pessoas que responderam à triagem até a data de emissão.':'Base: pessoas com check-in no TOP.'} As condições, os remédios, os hábitos e o estado emocional são declarados pela própria pessoa e não confirmam diagnóstico. O IMC usa ${rM.length} medidas válidas. As porcentagens são arredondadas e podem não somar 100. Os pontos de risco são uma proposta que o médico responsável precisa validar. Os atendimentos são os registrados na tenda de intercorrências.`, l=quebra(t,W,7.6), y0=280-l.length*3.8; if(y>y0-8) sobra.push([pg+1,'nota']); cap('Como ler estes números',M,y0-4,[150,150,155],6.2); par(t,M,y0+.5,W,7.6,[150,150,155]); }
  d.sobra=sobra; return d;
}
/* Cidade para a conta. O que a pessoa escreveu só aparece se três ou mais escreveram igual. */
function cidadeRel(f){ if(!f.cidade) return ''; if(!/^Outra/.test(f.cidade)) return f.cidade; const t=String(f.cidade_qual||'').toLowerCase().replace(/[,\-/(].*$/,'').trim().replace(/\s+(rr|am|pa|ro|ac|ap)$/,'').trim().slice(0,28); return t?t.replace(/(^|\s)(?!d[aeo]s?\s)\S/g,c=>c.toUpperCase()):'Outra cidade'; }
return relatorioSaude(opcoes);
};
