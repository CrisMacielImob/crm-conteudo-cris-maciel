/* CAP: as duas linhas do Marketing, por corretor e por mes.
   Regras do documento "Meu papel no CAP" (24/11/2026):
     Instagram  8 posts de feed no mes com o @crismacielimob marcado.
     Google     6 avaliacoes no mes que falem bem e citem o corretor; citou
                dois, conta para os dois.
   Apelido, avaliacao sem nome e collab com marcacao ficam pendentes e so contam
   depois que o Breno resolve em Para decidir. */
const CAP_METAS={post:8,avaliacao:6};
const CAP_CORRETORES=[
  ['drialvescarvalho','Adriana Alves'],['alinedoyle.imoveis','Aline Doyle'],['amandacrispim_corretora','Amanda Crispim'],
  ['anajamileimoveis','Ana Jamile'],['andercastro.imoveis','Anderson Castro'],['flaviapumputis','Flavia Pumputis'],
  ['josieliascorretora','Josiane Cristiana Elias'],['karenimoveisindaiatuba','Karen Muller'],['lazaroduarte55','Lázaro Duarte'],
  ['monica.indaia','Monica Ramalho'],['vanderleialves.corretor','Vanderlei Alves'],['corretora.vanessareis','Vanessa Reis'],
];
let capItens=[];
let capMes=null;   // 'AAAA-MM'

const mesAtual=()=>todayISO().slice(0,7);
function fimDoMes(iso){ const [a,m]=iso.split('-').map(Number); return new Date(a,m,0,17,0).getTime(); }
function mesNome(m){ const [a,n]=m.split('-').map(Number); return MESES[n-1]+' de '+a; }
function mudaMes(n){ const [a,m]=capMes.split('-').map(Number), d=new Date(a,m-1+n,1); capMes=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
const capDoMes=m=>capItens.filter(x=>x.data.slice(0,7)===m);
function capConta(itens,corretor,tipo){ return itens.filter(x=>x.status==='conta'&&x.tipo===tipo&&x.corretores.includes(corretor)); }

function quadradinhos(n,tipo,pend,houve){
  const meta=CAP_METAS[tipo], rot=tipo==='post'?'Instagram':'Google';
  if(!houve) return `<div class="cap-q" data-r="${rot}"><em style="margin:0;font-weight:500;color:#6B6661">sem coleta</em></div>`;
  return `<div class="cap-q ${n>=meta?'meta':''}" data-r="${rot}">${Array.from({length:meta},(_,i)=>`<i class="${i<n?'x':''}"></i>`).join('')}
    <em>${n} de ${meta}</em>${pend?`<small>${pend} em dúvida</small>`:''}</div>`;
}
function resumoDoMes(m){
  const it=capDoMes(m);
  const parte=(k,t,um,varios)=>{
    if(!it.some(x=>x.tipo===t)) return varios+' sem coleta no mês';
    const n=capConta(it,k,t).length; return `${n} ${n===1?um:varios} (meta ${CAP_METAS[t]}${n>=CAP_METAS[t]?', batida':''})`;
  };
  const linhas=CAP_CORRETORES.map(([k,nome])=>`${nome}: ${parte(k,'post','post','posts')}, ${parte(k,'avaliacao','avaliação','avaliações')}`);
  return `CAP de ${mesNome(m)}, linhas do Marketing\n\n${linhas.join('\n')}\n\n`+
    'Posts: feed do corretor com o @crismacielimob marcado. Avaliações: no Google, citando o corretor pelo nome.';
}
function renderCap(){
  if(!capMes) capMes=mesAtual();
  const it=capDoMes(capMes), pend=it.filter(x=>x.status==='pendente');
  const houve={post:it.some(x=>x.tipo==='post'),avaliacao:it.some(x=>x.tipo==='avaliacao')};
  const ult=capItens.map(x=>x.criado_em).filter(Boolean).sort().pop();
  const res=decisoes.find(d=>d.tipo==='relatorio'&&d.dados&&d.dados.cap===capMes&&d.status!=='recusado');
  const box=document.getElementById('capView'), abertos=[...box.querySelectorAll('details[open]')].map(d=>d.dataset.k);
  const btRes=!res||res.status==='ajuste'?`<button class="cap-bt" data-cap="resumo" ${it.length?'':'disabled style="opacity:.5"'}>Preparar resumo para a Sandra</button>`
    :res.status==='pendente'?`<button class="cap-bt" data-cap="fila">Resumo esperando o seu OK</button>`
    :`<button class="cap-bt" data-cap="copiar">Copiar resumo aprovado</button>`;
  box.innerHTML=`<div class="cap-topo"><h2>CAP</h2>
      <div class="mes"><button data-cap="antes" aria-label="Mês anterior">‹</button><b>${esc(mesNome(capMes))}</b><button data-cap="depois" aria-label="Próximo mês">›</button></div>
      <div class="cap-acoes"><button class="cap-bt" data-cap="novo">Adicionar post ou avaliação</button>${btRes}</div></div>
    ${it.some(x=>x.exemplo)?'<p class="cap-exemplo">Números inventados, só para você ver a tela funcionando. A coleta de verdade ainda não começou.</p>':''}
    <p class="cap-info">${pend.length?`<button class="pv-link" data-cap="fila">${pend.length} ${pend.length===1?'item em dúvida espera':'itens em dúvida esperam'} você</button> e ainda não ${pend.length===1?'entra':'entram'} na conta. `:''}${ult?'Última coleta em '+esc(fmtQuando(new Date(ult).getTime()))+'.':'Nenhuma coleta ainda.'}</p>
    <div class="cap-tab"><div class="cap-cab"><span>Corretor</span><span>Posts no Instagram dele, meta 8</span><span>Avaliações no Google, meta 6</span></div>
    ${CAP_CORRETORES.map(([k,nome])=>{
      const ps=capConta(it,k,'post'), as=capConta(it,k,'avaliacao'), duv=t=>pend.filter(x=>x.tipo===t&&x.corretores.includes(k)).length;
      const li=x=>`<li><time>${fmtISO(x.data)}</time><span>${x.tipo==='avaliacao'?`<b>${esc(x.cliente||'Cliente')}</b>: ${esc(x.texto)}`:esc(x.texto||'Post')}${/^https?:/.test(x.url)?` <a class="pv-link" href="${esc(x.url)}" target="_blank" rel="noopener">abrir</a>`:''}</span>
        <button data-capnao="${esc(x.id)}" aria-label="Tirar da conta">Não conta</button></li>`;
      return `<details data-k="${k}" ${abertos.includes(k)?'open':''}><summary><span class="cap-nome"><b>${esc(nome)}</b><span>@${esc(k)}</span></span>
        ${quadradinhos(ps.length,'post',duv('post'),houve.post)}${quadradinhos(as.length,'avaliacao',duv('avaliacao'),houve.avaliacao)}</summary>
        <div class="cap-det">${ps.length||as.length?`<ul>${ps.concat(as).sort((a,b)=>a.data<b.data?-1:1).map(li).join('')}</ul>`:'Nada contado neste mês.'}
        <a class="pv-link" href="https://www.instagram.com/${esc(k)}/" target="_blank" rel="noopener">Abrir o Instagram</a></div></details>`;
    }).join('')}</div>`;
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
  const n=capDoMes(capMes).filter(x=>x.status==='pendente').length;
  const d={id:crypto.randomUUID(),tipo:'relatorio',titulo:'CAP de '+mesNome(capMes)+' para a Sandra'+(n?` (${n} ${n===1?'dúvida fora':'dúvidas fora'} da conta)`:''),
    texto:resumoDoMes(capMes),
    dados:{cap:capMes},criado_por:'breno',criado_em:new Date().toISOString(),status:'pendente',resposta:''};
  if(cloud){ const {error}=await sb.from('decisoes').insert(d); if(error){ console.error(error); return toast('Não salvou. Tente de novo.'); } }
  if(!decisoes.some(x=>x.id===d.id)) decisoes.unshift(d);
  render(); toast('Resumo pronto. Está em Para decidir.');
}
function abreCapNovo(){
  const $=id=>document.getElementById(id);
  $('cnTipo').value='post'; $('cnData').value=capMes===mesAtual()?todayISO():capMes+'-01';
  $('cnCliente').value=$('cnTexto').value=$('cnUrl').value=''; $('cnChips').innerHTML=chipsCorretor([]);
  $('cnClienteBox').style.display='none'; $('cnErro').textContent='';
  $('overlayCap').classList.add('open');
}
function fechaCapNovo(){ document.getElementById('overlayCap').classList.remove('open'); }
async function salvaCapNovo(){
  const $=id=>document.getElementById(id), corr=[...$('cnChips').querySelectorAll('input:checked')].map(i=>i.value);
  if(!$('cnData').value||!corr.length){ $('cnErro').textContent=$('cnData').value?'Marque pelo menos um corretor.':'Escolha a data.'; return; }
  const x={id:crypto.randomUUID(),tipo:$('cnTipo').value,data:$('cnData').value,corretores:corr,cliente:$('cnTipo').value==='avaliacao'?$('cnCliente').value.trim():'',
    texto:$('cnTexto').value.trim(),url:$('cnUrl').value.trim(),status:'conta',motivo:'',criado_por:'breno',criado_em:new Date().toISOString()};
  if(cloud){ const {error}=await sb.from('cap_itens').insert(x); if(error){ console.error(error); $('cnErro').textContent='Não salvou. Tente de novo.'; return; } }
  if(!capItens.some(i=>i.id===x.id)) capItens.unshift(x);
  capMes=x.data.slice(0,7); fechaCapNovo(); render();
}
function ligaCap(){
  const $=id=>document.getElementById(id);
  document.addEventListener('click',e=>{
    const el=e.target.closest&&e.target.closest('[data-cap],[data-capsim],[data-capnao]'); if(!el) return;
    if(el.dataset.capnao){ const x=capItens.find(i=>i.id===el.dataset.capnao); return x&&resolveCap(x.id,'nao_conta',x.corretores); }
    if(el.dataset.capsim) return resolveCap(el.dataset.capsim,'conta',[...el.closest('[data-capitem]').querySelectorAll('input:checked')].map(i=>i.value));
    const a=el.dataset.cap;
    if(a==='antes'||a==='depois'){ mudaMes(a==='antes'?-1:1); render(); }
    else if(a==='novo') abreCapNovo();
    else if(a==='resumo') preparaResumo();
    else if(a==='fila'){ view='decidir'; render(); }
    else if(a==='copiar'){
      const d=decisoes.find(d=>d.dados&&d.dados.cap===capMes&&d.status==='aprovado');
      navigator.clipboard.writeText(d.texto).then(()=>toast('Copiado. É só colar na conversa com a Sandra.'),()=>toast('O navegador não deixou copiar.'));
    }
  });
  $('cnTipo').addEventListener('change',e=>{ $('cnClienteBox').style.display=e.target.value==='avaliacao'?'':'none'; });
  $('cnFecha').addEventListener('click',fechaCapNovo); $('cnCancela').addEventListener('click',fechaCapNovo);
  $('cnSalva').addEventListener('click',salvaCapNovo);
  $('overlayCap').addEventListener('click',e=>{ if(e.target.id==='overlayCap') fechaCapNovo(); });
}
