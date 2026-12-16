/* CAP, trimestral, 7 metas por corretor (plano de 04/12/2026, que vale no lugar
   da versao mensal de 24/11):
     Sandra preenche: 1 venda ou 2 locacoes no mes, 20 captacoes no mes, CRM em
       dia e atualizacao minima, estes dois por trimestre. Tabela cap_fichas.
     Rotina conta:   8 posts e 1 video no mes, 6 avaliacoes no trimestre. Tabela
       cap_itens. So vale o que o corretor fez; material do marketing, nao.
   Meta mensal so conta como batida quando os 3 meses fecharam.
   Apelido, avaliacao sem nome e collab ficam pendentes e so contam depois de
   resolvidos, ou quando o corretor reivindica. */
const CAP_POSTS=8, CAP_VIDEOS=1, CAP_AVALIACOES=6, CAP_CAPTACOES=20;
const CAP_CORRETORES=[
  ['drialvescarvalho','Adriana Alves'],['alinedoyle.imoveis','Aline Doyle'],['amandacrispim_corretora','Amanda Crispim'],
  ['anajamileimoveis','Ana Jamile'],['andercastro.imoveis','Anderson Castro'],['flaviapumputis','Flavia Pumputis'],
  ['josieliascorretora','Josiane Cristiana Elias'],['karenimoveisindaiatuba','Karen Muller'],['lazaroduarte55','Lázaro Duarte'],
  ['monica.indaia','Monica Ramalho'],['vanderleialves.corretor','Vanderlei Alves'],['corretora.vanessareis','Vanessa Reis'],
];
let capItens=[];
let capTri=null;   // 'AAAA-Tn'

const mesAtual=()=>todayISO().slice(0,7);
function fimDoMes(iso){ const [a,m]=iso.split('-').map(Number); return new Date(a,m,0,17,0).getTime(); }
function mesNome(m){ const [a,n]=m.split('-').map(Number); return MESES[n-1]+' de '+a; }
const triDe=m=>m.slice(0,4)+'-T'+Math.ceil(Number(m.slice(5))/3);
const mesesDoTri=t=>[2,1,0].map(n=>t.slice(0,5)+String(Number(t.slice(-1))*3-n).padStart(2,'0'));
function triNome(t){ const ms=mesesDoTri(t).map(m=>MESES[Number(m.slice(5))-1]); return `${ms[0]} a ${ms[2]} de ${t.slice(0,4)}`; }
function mudaTri(n){ const i=Number(capTri.slice(0,4))*4+Number(capTri.slice(-1))-1+n; capTri=Math.floor(i/4)+'-T'+(i%4+1); }
const capDoTri=t=>{ const ms=mesesDoTri(t); return capItens.filter(x=>ms.includes(x.data.slice(0,7))); };
function capConta(itens,corretor,tipo){ return itens.filter(x=>x.status==='conta'&&x.tipo===tipo&&x.corretores.includes(corretor)); }

/* As 7 metas de um corretor. `sandra` marca as que dependem de login. */
function metasCap(k,tri){
  const it=capDoTri(tri), ms=mesesDoTri(tri), ps=capConta(it,k,'post'), as=capConta(it,k,'avaliacao').length;
  const f=p=>capFichas.find(x=>x.corretor===k&&x.periodo===p)||{}, t=f(tri), num=v=>v==null?null:Number(v);
  const mensal=(nome,curto,feito,falta,extra)=>{ const r=ms.map(m=>({m,ok:feito(m),txt:falta(m)})), n=r.filter(x=>x.ok).length; return {nome,curto,ok:n===3,txt:`${n} de 3 meses`,meses:r,...extra}; };
  const capt=m=>{ const x=f(m); return x.captacoes_venda==null&&x.captacoes_locacao==null?null:(num(x.captacoes_venda)||0)+(num(x.captacoes_locacao)||0); };
  const noMes=(m,v)=>ps.filter(x=>x.data.slice(0,7)===m&&(!v||x.video)).length;
  const simNao=(nome,curto,v)=>({nome,curto,ok:v===true,txt:v==null?'Falta preencher':v?'Sim':'Não',sandra:true});
  return [
    mensal('1 venda ou 2 locações por mês','Vendas',m=>(f(m).vendas||0)>=1||(f(m).locacoes||0)>=2,m=>f(m).vendas==null&&f(m).locacoes==null?'falta preencher':`${f(m).vendas||0} ${f(m).vendas===1?'venda':'vendas'}, ${f(m).locacoes||0} ${f(m).locacoes===1?'locação':'locações'}`,{sandra:true}),
    mensal('20 captações por mês','Captações',m=>(capt(m)||0)>=CAP_CAPTACOES,m=>capt(m)===null?'falta preencher':`${capt(m)} de ${CAP_CAPTACOES} (${f(m).captacoes_venda||0} venda, ${f(m).captacoes_locacao||0} locação)`,{sandra:true}),
    simNao('CRM preenchido e atualizado','CRM',t.crm_ok), simNao('Atualização a cada 2 meses','Atualização',t.atualizacao_ok),
    {nome:'6 avaliações no Google no trimestre',curto:'Avaliações',ok:as>=CAP_AVALIACOES,txt:`${as} de ${CAP_AVALIACOES}`},
    mensal('8 posts no feed por mês','Posts',m=>noMes(m)>=CAP_POSTS,m=>`${noMes(m)} de ${CAP_POSTS}`),
    mensal('1 vídeo por mês','Vídeo',m=>noMes(m,true)>=CAP_VIDEOS,m=>`${noMes(m,true)} de ${CAP_VIDEOS}`),
  ];
}
/* O resumo fica em `decisoes`, que e publica: so leva as linhas do Marketing. */
function resumoDoTri(t){
  const doMk=CAP_CORRETORES.map(([k,nome])=>`${nome}: `+metasCap(k,t).filter(m=>!m.sandra).map(m=>`${m.curto.toLowerCase()} ${m.txt}${m.ok?' (batida)':''}`).join(', '));
  return `CAP de ${triNome(t)}, metas do Marketing\n\n${doMk.join('\n')}\n\nPosts e vídeos: feitos pelo corretor, no feed dele, com o @crismacielimob marcado. Avaliações: no Google, somadas no trimestre.`;
}
function renderCap(){
  if(!capTri) capTri=triDe(mesAtual());
  const it=capDoTri(capTri), pend=it.filter(x=>x.status==='pendente'), corr=souCorretor(), ve=!!eu&&!!eu.papel, dir=souDirecao();
  const ult=capItens.map(x=>x.criado_em).filter(Boolean).sort().pop();
  const res=decisoes.find(d=>d.tipo==='relatorio'&&d.dados&&d.dados.cap===capTri&&d.status!=='recusado');
  const box=document.getElementById('capView'), abertos=[...box.querySelectorAll('details[open]')].map(d=>d.dataset.k);
  const btRes=!res||res.status==='ajuste'?`<button class="cap-bt" data-cap="resumo" ${it.length?'':'disabled style="opacity:.5"'}>Preparar resumo para a Sandra</button>`
    :res.status==='pendente'?`<button class="cap-bt" data-cap="fila">Resumo esperando o seu OK</button>`
    :`<button class="cap-bt" data-cap="copiar">Copiar resumo aprovado</button>`;
  const linhas=CAP_CORRETORES.map(([k,nome])=>{ const ms=metasCap(k,capTri), meu=!corr||eu.corretor===k, mk=ms.filter(m=>!m.sandra&&m.ok).length;
    return {k,nome,ms,meu,n:meu&&ve?ms.filter(m=>m.ok).length:mk+(corr?capParcial[k]||0:0)}; }).sort((a,b)=>b.n-a.n||a.nome.localeCompare(b.nome));
  const total=ve?7:3, abertas=it.filter(x=>x.tipo==='avaliacao'&&x.status!=='nao_conta'&&((x.status==='pendente'&&!x.corretores.length)||(x.reivindicacoes||[]).length));
  const cel=(l,m)=>!l.meu||(m.sandra&&!ve)?'<span class="cm">·</span>':`<span class="cm ${m.ok?'ok':''}" data-r="${esc(m.curto)}">${m.ok?'✓ ':''}${esc(m.txt.replace(' de 3 meses','/3').replace('Falta preencher','—').replace(' de ','/'))}</span>`;
  const ficha=l=>{ const ps=capConta(it,l.k,'post').concat(capConta(it,l.k,'avaliacao')).sort((a,b)=>a.data<b.data?1:-1), ms=mesesDoTri(capTri);
    const li=x=>`<li><time>${fmtISO(x.data)}</time><span>${x.tipo==='avaliacao'?`<b>${esc(x.cliente||'Cliente')}</b>: ${esc(x.texto)}`:(x.video?'<b>Vídeo.</b> ':'')+esc(x.texto||'Post')}${/^https?:/.test(x.url)?` <a class="pv-link" href="${esc(x.url)}" target="_blank" rel="noopener">abrir</a>`:''}</span>${corr?'':`<button data-capnao="${esc(x.id)}" aria-label="Tirar da conta">Não conta</button>`}</li>`;
    return `<ul class="cap-metas">${l.ms.map(m=>`<li class="${m.ok?'ok':''}"><b>${esc(m.nome)}</b><span>${m.sandra&&!ve?'Entre para ver':m.meses?m.meses.map(x=>`<em class="${x.ok?'ok':''}">${esc(MESES[Number(x.m.slice(5))-1].slice(0,3))}: ${esc(x.txt)}</em>`).join(''):`<em class="${m.ok?'ok':''}">${esc(m.txt)}</em>`}</span></li>`).join('')}</ul>
      ${dir?`<div class="pl-bts"><b class="cap-pre">Sandra preenche:</b>${ms.map(m=>`<button class="cap-bt" data-ficha-cap="${l.k}|${m}">${esc(MESES[Number(m.slice(5))-1])}</button>`).join('')}<button class="cap-bt" data-ficha-cap="${l.k}|${capTri}">CRM e atualização</button></div>`:''}
      ${ps.length?`<details class="cap-itens" data-k="i-${l.k}" ${abertos.includes('i-'+l.k)?'open':''}><summary>Ver o que foi contado (${ps.length})</summary><ul>${ps.map(li).join('')}</ul></details>`:''}
      <a class="pv-link" href="https://www.instagram.com/${esc(l.k)}/" target="_blank" rel="noopener">Abrir o Instagram</a>`; };
  box.innerHTML=`<div class="cap-topo"><h2>CAP</h2>
      <div class="mes"><button data-cap="antes" aria-label="Trimestre anterior">‹</button><b>${esc(triNome(capTri))}</b><button data-cap="depois" aria-label="Próximo trimestre">›</button></div>
      <div class="cap-acoes">${corr?'':`<button class="cap-bt" data-cap="novo">Adicionar post ou avaliação</button>${btRes}`}${quemSou()}</div></div>
    ${it.some(x=>x.exemplo)?'<p class="cap-exemplo">Números inventados, só para você ver a tela funcionando. A coleta de verdade ainda não começou.</p>':''}
    <p class="cap-info">${pend.length&&!corr?`<button class="pv-link" data-cap="fila">${pend.length} ${pend.length===1?'item em dúvida espera':'itens em dúvida esperam'} resposta</button> e ainda não ${pend.length===1?'entra':'entram'} na conta. `:''}${ult?'Última coleta em '+esc(fmtQuando(new Date(ult).getTime()))+'.':'Nenhuma coleta ainda.'} Meta mensal conta como batida quando fecha nos 3 meses.${ve?'':' As 4 metas que a Sandra preenche só aparecem para quem <button class="pv-link" data-cap="entrar">entra com senha</button>.'}</p>
    ${corr&&abertas.length?`<h4 class="dc-grupo">Avaliações sem dono</h4><div class="dc-lista" style="margin-bottom:18px">${abertas.map(x=>{ const rs=x.reivindicacoes||[], ja=rs.some(r=>r.corretor===eu.corretor);
      return `<article class="dc"><div class="dc-cab"><span>${esc(x.cliente||'Cliente')}</span><b>${fmtISO(x.data)}</b></div><div class="dc-texto">${esc(x.texto||'Sem texto')}</div>${rs.length?`<p class="dc-sub">${esc(rs.map(r=>nomeCorretor(r.corretor)+' disse que é dele em '+fmtISO(String(r.at).slice(0,10))).join('. '))}.${rs.length>1?' A Sandra decide.':''}</p>`:''}${ja?'':`<button class="cap-bt forte" data-reiv="${esc(x.id)}">${rs.length?'Também é minha':'Esta é minha'}</button>`}</article>`; }).join('')}</div>`:''}
    <div class="cap-tab tri"><div class="cap-cab"><span>Corretor</span><span>Metas</span>${linhas[0].ms.map(m=>`<span>${esc(m.curto)}</span>`).join('')}</div>
    ${linhas.map((l,i)=>`<details data-k="${l.k}" ${abertos.includes(l.k)||(corr&&l.meu&&!abertos.length)?'open':''}><summary><span class="cap-nome"><b>${i+1}. ${esc(l.nome)}</b><span>@${esc(l.k)}</span></span>
        <span class="cap-n"><b>${l.n}</b> de ${total}</span>${l.ms.map(m=>cel(l,m)).join('')}</summary><div class="cap-det">${l.meu?ficha(l):'A ficha de cada um só aparece para ele e para a equipe.'}</div></details>`).join('')}</div>`;
}
function preencheFicha(k,periodo){
  const x=capFichas.find(f=>f.corretor===k&&f.periodo===periodo), v=c=>x?x[c]:null, sn=b=>b==null?'':b?'sim':'nao', op=[['','Ainda não conferi'],['sim','Sim'],['nao','Não']];
  const tri=periodo.includes('T');
  abreForm({titulo:nomeCorretor(k)+', '+(tri?triNome(periodo):mesNome(periodo)),campos:tri?[{k:'crm_ok',l:'CRM totalmente preenchido e atualizado?',t:'opcoes',op,v:sn(v('crm_ok'))},{k:'atualizacao_ok',l:'Fez a atualização mínima a cada 2 meses?',t:'opcoes',op,v:sn(v('atualizacao_ok'))}]
    :[['vendas','Vendas'],['locacoes','Locações'],['captacoes_venda','Captações de venda'],['captacoes_locacao','Captações de locação']].map(([c,l])=>({k:c,l,t:'numero',v:v(c)})),
    salvar:d=>{ if(tri) Object.keys(d).forEach(c=>d[c]=d[c]===''?null:d[c]==='sim'); return pGrava('cap_fichas',{corretor:k,periodo},d,!x); }});
}
async function reivindica(id){
  if(PREVIA){ const x=capItens.find(i=>i.id===id), rs=x.reivindicacoes||[]; x.status=rs.length?'pendente':'conta'; x.motivo=rs.length?'Mais de um corretor disse que é dele. A Sandra decide.':''; x.corretores=[...x.corretores,eu.corretor]; x.reivindicacoes=[...rs,{corretor:eu.corretor,at:new Date().toISOString()}]; render(); return toast('Registrado.'); }
  const {error}=await sb.rpc('cap_reivindicar',{item:id});
  if(error){ console.error(error); return toast('Não consegui registrar. Atualize a página e tente de novo.'); }
  const {data}=await sb.from('cap_itens').select('*').eq('id',id).single(); if(data) capItens=capItens.filter(i=>i.id!==id).concat(data);
  render(); toast('Registrado.');
}
/* Duvida do CAP dentro da fila Para decidir. */
function itemCapHtml(x){
  return `<article class="dc" data-capitem="${esc(x.id)}"><div class="dc-cab"><span>CAP, ${x.tipo==='post'?'post':'avaliação no Google'}${x.exemplo?' · exemplo':''}</span><b>${fmtISO(x.data)}</b></div>
    <h3>${x.tipo==='post'?'Este post conta?':'Esta avaliação é de quem?'}</h3>
    <p class="dc-sub">${esc(x.motivo||'Precisa da sua confirmação')}</p>
    <div class="dc-texto">${x.cliente?`<b>${esc(x.cliente)}</b>\n`:''}${esc(x.texto||'Sem texto')}</div>
    ${/^https?:/.test(x.url)?`<div class="dc-mais"><a class="pv-link" href="${esc(x.url)}" target="_blank" rel="noopener">Abrir</a></div>`:''}
    ${chipsCorretor(x.corretores)}
    <div class="dc-acoes duas"><button class="dc-ok" data-capsim="${esc(x.id)}">Contar para os marcados</button><button class="dc-no" data-capnao="${esc(x.id)}">Não conta</button></div></article>`;
}
function chipsCorretor(sel){
  return `<div class="cap-chips" role="group" aria-label="Corretores">${CAP_CORRETORES.map(([k,n])=>
    `<label><input type="checkbox" value="${k}" ${sel.includes(k)?'checked':''}><span>${esc(n)}</span></label>`).join('')}</div>`;
}
async function gravaCapItem(x,antes){
  if(!cloud) return true;
  const {data,error}=await sb.from('cap_itens').update({status:x.status,corretores:x.corretores}).eq('id',x.id).select('id');
  if(!error&&data&&data.length){ flashSaving(); return true; }
  console.error('gravar CAP',error); Object.assign(x,antes); return false;
}
async function resolveCap(id,status,corretores){
  const x=capItens.find(i=>i.id===id); if(!x) return;
  if(status==='conta'&&!corretores.length) return toast('Marque de qual corretor é.');
  const antes={status:x.status,corretores:[...x.corretores]};
  Object.assign(x,{status,corretores}); render();
  if(!await gravaCapItem(x,antes)){ render(); return toast('Não salvou. Confira a internet e tente de novo.'); }
  mostraDesfazer(status==='conta'?'Contado no CAP':'Fora da conta do CAP',async()=>{
    const a=capItens.find(i=>i.id===id)||x, dep={status:a.status,corretores:a.corretores};
    Object.assign(a,antes); render();
    if(!await gravaCapItem(a,dep)){ render(); toast('Não consegui desfazer. Tente de novo.'); }
  });
}
async function preparaResumo(){
  const n=capDoTri(capTri).filter(x=>x.status==='pendente').length;
  const d={id:crypto.randomUUID(),tipo:'relatorio',titulo:'CAP de '+triNome(capTri)+' para a Sandra'+(n?` (${n} ${n===1?'dúvida fora':'dúvidas fora'} da conta)`:''),
    texto:resumoDoTri(capTri),
    dados:{cap:capTri},criado_por:'breno',criado_em:new Date().toISOString(),status:'pendente',resposta:''};
  if(cloud){ const {error}=await sb.from('decisoes').insert(d); if(error){ console.error(error); return toast('Não salvou. Tente de novo.'); } }
  if(!decisoes.some(x=>x.id===d.id)) decisoes.unshift(d);
  render(); toast('Resumo pronto. Está em Para decidir.');
}
function abreCapNovo(){
  const $=id=>document.getElementById(id);
  $('cnTipo').value='post'; $('cnData').value=capTri===triDe(mesAtual())?todayISO():mesesDoTri(capTri)[0]+'-01';
  $('cnCliente').value=$('cnTexto').value=$('cnUrl').value=''; $('cnChips').innerHTML=chipsCorretor([]);
  $('cnClienteBox').style.display='none'; $('cnErro').textContent='';
  $('overlayCap').classList.add('open');
}
function fechaCapNovo(){ document.getElementById('overlayCap').classList.remove('open'); }
async function salvaCapNovo(){
  const $=id=>document.getElementById(id), corr=[...$('cnChips').querySelectorAll('input:checked')].map(i=>i.value);
  if(!$('cnData').value||!corr.length){ $('cnErro').textContent=$('cnData').value?'Marque pelo menos um corretor.':'Escolha a data.'; return; }
  const tipo=$('cnTipo').value, video=tipo==='video';
  const x={id:crypto.randomUUID(),tipo:video?'post':tipo,...(video?{video}:{}),data:$('cnData').value,corretores:corr,cliente:$('cnTipo').value==='avaliacao'?$('cnCliente').value.trim():'',
    texto:$('cnTexto').value.trim(),url:$('cnUrl').value.trim(),status:'conta',motivo:'',criado_por:'breno',criado_em:new Date().toISOString()};
  if(cloud){ const {error}=await sb.from('cap_itens').insert(x); if(error){ console.error(error); $('cnErro').textContent='Não salvou. Tente de novo.'; return; } }
  if(!capItens.some(i=>i.id===x.id)) capItens.unshift(x);
  capTri=triDe(x.data.slice(0,7)); fechaCapNovo(); render();
}
function ligaCap(){
  const $=id=>document.getElementById(id);
  document.addEventListener('click',e=>{
    const el=e.target.closest&&e.target.closest('[data-cap],[data-capsim],[data-capnao],[data-ficha-cap],[data-reiv]'); if(!el) return;
    if(el.dataset.fichaCap) return preencheFicha(...el.dataset.fichaCap.split('|'));
    if(el.dataset.reiv) return reivindica(el.dataset.reiv);
    if(el.dataset.capnao){ const x=capItens.find(i=>i.id===el.dataset.capnao); return x&&resolveCap(x.id,'nao_conta',x.corretores); }
    if(el.dataset.capsim) return resolveCap(el.dataset.capsim,'conta',[...el.closest('[data-capitem]').querySelectorAll('input:checked')].map(i=>i.value));
    const a=el.dataset.cap;
    if(a==='antes'||a==='depois'){ mudaTri(a==='antes'?-1:1); leParcial().then(render); render(); }
    else if(a==='entrar'){ view='plano'; render(); }
    else if(a==='novo') abreCapNovo();
    else if(a==='resumo') preparaResumo();
    else if(a==='fila'){ view='decidir'; render(); }
    else if(a==='copiar'){
      const d=decisoes.find(d=>d.dados&&d.dados.cap===capTri&&d.status==='aprovado');
      navigator.clipboard.writeText(d.texto).then(()=>toast('Copiado. É só colar na conversa com a Sandra.'),()=>toast('O navegador não deixou copiar.'));
    }
  });
  $('cnTipo').addEventListener('change',e=>{ $('cnClienteBox').style.display=e.target.value==='avaliacao'?'':'none'; });
  $('cnFecha').addEventListener('click',fechaCapNovo); $('cnCancela').addEventListener('click',fechaCapNovo);
  $('cnSalva').addEventListener('click',salvaCapNovo);
  $('overlayCap').addEventListener('click',e=>{ if(e.target.id==='overlayCap') fechaCapNovo(); });
}
