/* PLANO 2027: login, Gravacoes e Planejamento (mes, estrategias, orcamento).
   Carrega depois de sistema.js e cap.js. As tabelas daqui exigem login (ver
   supabase/plano-2027.sql); quem manda e o banco, a tela so esconde o botao
   que ele recusaria. */
const ETAPAS=['Pedido','Agendado','Gravado','Em edição','Revisão do Breno','Material pronto','Postado'];
const MATERIAIS={fotos:'Fotos',tour:'Tour com o corretor',imovel:'Vídeo só do imóvel'};
const EST_STATUS={ideia:'Ideia',aprovada:'Aprovada',execucao:'Em execução',feita:'Feita',nao_aprovada:'Não aprovada'};
const ORC_CATEGORIAS=['Equipe','Deslocamento','Tráfego pago','Agência','Ferramentas','Ações de marca','Equipamento'];
const ORC_TIPOS={fixo:'Fixo mensal',variavel:'Variável',acao:'Por ação',unica:'Compra única'};
const PLANO_SECOES=[
  ['norte','O norte do mês','Em poucas linhas: a prioridade e as 3 coisas que não podem deixar de acontecer.'],
  ['funcionou','O que deu certo e o que não deu','Com números e o link de cada post citado.'],
  ['mercado','Mercado','Juros, crédito, preços e lançamentos em Indaiatuba, com fonte e data.'],
  ['concorrentes','Concorrentes','O que fizeram, o que funcionou para eles e o que dá para aproveitar.'],
  ['ideias','Ideias de post','Tema, formato, gancho, quem aparece e por que deve funcionar.'],
  ['acoes','Ações e quanto custam','Cada ação com passo a passo, custo, responsável e como medir.'],
  ['mudancas','O que mudar','Parar, começar e continuar.'],
  ['gravacoes','Gravações do mês','O que o filmmaker precisa captar, por semana.'],
];
let eu=null, pronto2027=true, pedidos=[], estrategias=[], orcamento=[], planos=[], capFichas=[], capParcial={}, ocupados=[];
let semana=null, planoMes=null, orcMes=null, planoAba='mes', exemplo2027=false;

const souDirecao=()=>!!eu&&eu.papel==='direcao', souCorretor=()=>!!eu&&eu.papel==='corretor', decido=()=>!!eu&&!!eu.decide;
const nomeCorretor=k=>(CAP_CORRETORES.find(c=>c[0]===k)||[k,k])[1];
const reais=n=>n==null?'—':Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const somaMes=(m,n)=>{ const [a,b]=m.split('-').map(Number), d=new Date(a,b-1+n,1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); };
const diasNoMes=m=>{ const [a,b]=m.split('-').map(Number); return new Date(a,b,0).getDate(); };
const somaDia=(iso,n)=>{ const d=new Date(iso+'T12:00:00'); d.setDate(d.getDate()+n); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const segunda=iso=>somaDia(iso,-((new Date(iso+'T12:00:00').getDay()+6)%7));
const tsMes=ts=>{ const d=new Date(ts); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); };
const linkOk=u=>/^https?:\/\//.test(u||'');
/* Texto do plano: paragrafo, "- item", "## titulo", **negrito** e link. */
function textoRico(t){
  const linha=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(https?:\/\/[^\s<]+[^\s<.,;)])/g,'<a class="pv-link" href="$1" target="_blank" rel="noopener">$1</a>');
  return (t||'').split(/\n{2,}|\n(?=#)|(?<=^#.*)\n/m).filter(b=>b.trim()).map(b=>{
    const ls=b.trim().split('\n');
    if(/^#+\s/.test(ls[0])) return `<h5>${linha(ls[0].replace(/^#+\s/,''))}</h5>`+(ls.length>1?textoRico(ls.slice(1).join('\n')):'');
    let h='',lista=false;
    ls.forEach(l=>{ const it=/^\s*[-•]\s+/.test(l);
      if(it&&!lista) h+='<ul>'; if(!it&&lista) h+='</ul>'; lista=it;
      h+=it?`<li>${linha(l.replace(/^\s*[-•]\s+/,''))}</li>`:`<p>${linha(l)}</p>`; });
    return h+(lista?'</ul>':'');
  }).join('');
}

/* ---------- LOGIN E LEITURA ---------- */
async function carregaPlano(){
  if(PREVIA||!sb) return;
  const {data:{session}}=await sb.auth.getSession();
  const limpa=()=>{ eu=null; pedidos=[];estrategias=[];orcamento=[];planos=[];capFichas=[];capParcial={};ocupados=[]; };
  if(!session) return limpa();
  const email=session.user.email.toLowerCase();
  const r=await sb.from('equipe').select('*').eq('email',email).maybeSingle();
  pronto2027=!r.error;
  if(r.error||!r.data){ if(r.error) console.error('equipe',r.error); limpa(); eu={email,papel:null}; return; }
  eu=r.data;
  const le=async(t,ordem)=>{ const x=await sb.from(t).select('*').order(ordem).limit(2000); if(x.error) console.error(t,x.error); return x.data||[]; };
  const corr=souCorretor();
  [pedidos,capFichas,estrategias,planos,orcamento]=await Promise.all([le('pedidos','data'),le('cap_fichas','periodo'),
    corr?[]:le('estrategias','criado_em'),corr?[]:le('planos','mes'),souDirecao()?le('orcamento','mes'):[]]);
  await leAgenda(); await leParcial();
  if(corr&&!['grav','cap'].includes(view)) view='grav';
}
async function leAgenda(){
  if(PREVIA||!souCorretor()) return;
  if(!semana) semana=segunda(todayISO());
  const {data}=await sb.rpc('agenda_ocupada',{de:semana,ate:somaDia(semana,6)}); ocupados=data||[];
}
async function leParcial(){
  if(PREVIA||!souCorretor()) return;
  if(!capTri) capTri=triDe(mesAtual());
  const {data}=await sb.rpc('cap_parcial',{tri:capTri}); capParcial=Object.fromEntries((data||[]).map(x=>[x.corretor,x.batidas]));
}
function telaLogin(oque){
  const semPapel=eu&&!eu.papel;
  return `<div class="pl-login"><h2>${esc(oque)}</h2>
    ${!pronto2027?'<p>Falta a atualização do banco para esta área funcionar.</p>'
    :semPapel?`<p>Você entrou como ${esc(eu.email)}, mas este e-mail ainda não está na lista da equipe. Peça para o Breno incluir.</p><button class="cap-bt" data-pl="sair">Sair</button>`
    :`<p>Esta parte tem dados da empresa e pede senha.</p>
    <form id="plLogin"><div class="field"><label for="plEmail">E-mail</label><input id="plEmail" type="email" autocomplete="username" required></div>
      <div class="field"><label for="plSenha">Senha</label><input id="plSenha" type="password" autocomplete="current-password" required></div>
      <div id="plErro" role="alert" class="pl-erro"></div><button class="btn-primary" type="submit">Entrar</button></form>`}</div>`;
}
const quemSou=()=>eu&&!PREVIA?`<span class="pl-quem">${esc(eu.nome||eu.email)} <button class="pv-link" data-pl="sair">Sair</button></span>`:'';
const avisoExemplo=()=>exemplo2027?'<p class="cap-exemplo">Pedidos, nomes de rua e valores desta tela são inventados, só para você ver funcionando.</p>':'';

/* ---------- GRAVAR ---------- */
const LISTAS={pedidos:()=>pedidos,estrategias:()=>estrategias,orcamento:()=>orcamento,planos:()=>planos,cap_fichas:()=>capFichas};
const CHAVES={planos:['mes'],cap_fichas:['corretor','periodo']};
/* Devolve a mensagem de erro, ou null. `novo` insere; senao muda so os campos. */
async function pGrava(tabela,chave,campos,novo){
  const ks=CHAVES[tabela]||['id'], lista=LISTAS[tabela](), igual=x=>ks.every(k=>x[k]===chave[k]);
  let linha;
  if(PREVIA){
    linha={...(lista.find(igual)||{}),...chave,...campos};
    if(novo&&ks[0]==='id') linha.id=crypto.randomUUID();
    if(novo&&!linha.criado_em) linha.criado_em=new Date().toISOString();
  }else{
    const q=novo?sb.from(tabela).insert({...chave,...campos}):ks.reduce((a,k)=>a.eq(k,chave[k]),sb.from(tabela).update(campos));
    const {data,error}=await q.select();
    if(error||!data||!data.length){ console.error('gravar',tabela,error);
      return error&&/^So o Breno/.test(error.message)?error.message.replace(/^So/,'Só'):'Não salvou. Confira a internet e tente de novo.'; }
    linha=data[0]; flashSaving();
  }
  const i=lista.findIndex(x=>ks.every(k=>x[k]===linha[k]));
  if(i<0) lista.push(linha); else lista[i]=linha;
  render(); return null;
}

/* ---------- FORMULARIO UNICO ---------- */
let formCtx=null;
function abreForm({titulo,nota,campos,botao='Salvar',salvar}){
  formCtx={campos,salvar}; const box=document.getElementById('plForm');
  const campo=c=>{
    const id='plf_'+c.k, v=c.v==null?'':String(c.v), rot=`<label for="${id}">${esc(c.l)}</label>`;
    if(c.t==='area') return `<div class="field">${rot}<textarea id="${id}" rows="${c.linhas||3}" placeholder="${esc(c.p||'')}">${esc(v)}</textarea></div>`;
    if(c.t==='opcoes') return `<div class="field">${rot}<select id="${id}">${c.op.map(([k,n])=>`<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(n)}</option>`).join('')}</select></div>`;
    if(c.t==='varios') return `<fieldset class="field"><legend>${esc(c.l)}</legend><div class="cap-chips">${c.op.map(([k,n])=>`<label><input type="checkbox" name="${id}" value="${esc(k)}" ${(c.v||[]).includes(k)?'checked':''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>`;
    const num=c.t==='dinheiro'||c.t==='numero';
    return `<div class="field">${rot}<input id="${id}" type="${num?'text':c.t||'text'}" ${num?'inputmode="decimal"':''} value="${esc(c.t==='dinheiro'&&v!==''?Number(v).toLocaleString('pt-BR'):v)}" placeholder="${esc(c.p||'')}"></div>`;
  };
  box.innerHTML=`<div class="modal-head"><h2 id="plfTitulo">${esc(titulo)}</h2><button type="button" class="x" data-pl="fecha" aria-label="Fechar">&times;</button></div>
    <div class="modal-body">${nota?`<p class="pl-nota">${esc(nota)}</p>`:''}${campos.map(campo).join('')}<div id="plfErro" role="alert" class="pl-erro"></div></div>
    <div class="modal-foot"><button type="button" class="btn-ghost" data-pl="fecha">Cancelar</button><button type="submit" class="btn-primary">${esc(botao)}</button></div>`;
  document.getElementById('overlayPlano').classList.add('open');
  const p=box.querySelector('input,select,textarea'); if(p) p.focus();
}
function fechaForm(){ formCtx=null; document.getElementById('overlayPlano').classList.remove('open'); }
function leNumero(s){ s=s.trim().replace(/R\$|\s/g,''); if(!s) return null;
  if(/,/.test(s)) s=s.replace(/\./g,'').replace(',','.'); else if(/^\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
  return /^\d+(\.\d+)?$/.test(s)?Number(s):NaN; }
async function enviaForm(){
  if(!formCtx) return; const ctx=formCtx, v={}, erro=t=>{ document.getElementById('plfErro').textContent=t; };
  for(const c of ctx.campos){
    const el=document.getElementById('plf_'+c.k);
    let x=c.t==='varios'?[...document.querySelectorAll(`[name="plf_${c.k}"]:checked`)].map(i=>i.value):el.value.trim();
    if(c.t==='dinheiro'||c.t==='numero'){ x=leNumero(x); if(Number.isNaN(x)||(c.t==='numero'&&x!==null&&x%1)){ el.focus(); return erro(`Confira o número em "${c.l}".`); } }
    if(c.t==='date'&&!x) x=null;
    if(c.t==='url'&&x&&!linkOk(x)){ el.focus(); return erro('O link precisa começar com https://'); }
    if(c.ob&&(x===null||x===''||(Array.isArray(x)&&!x.length))){ if(el) el.focus(); return erro(`Preencha "${c.l}".`); }
    v[c.k]=x;
  }
  const bt=document.querySelector('#plForm [type=submit]'); bt.disabled=true;
  const e=await ctx.salvar(v); bt.disabled=false;
  if(e) return erro(e);
  if(formCtx===ctx) fechaForm();
}

/* ---------- GRAVACOES ---------- */
function novoPedido(data){
  const meu=souCorretor();
  abreForm({titulo:'Pedir gravação',nota:'A data precisa estar combinada com o proprietário.',botao:'Enviar pedido',campos:[
    ...(meu?[]:[{k:'corretor',l:'Corretor',t:'opcoes',op:[['','Escolha'],...CAP_CORRETORES],ob:1}]),
    {k:'endereco',l:'Endereço do imóvel',ob:1},{k:'codigo',l:'Código no Kenlo',ob:1},
    {k:'tipo_imovel',l:'Tipo',t:'opcoes',op:[['','Escolha'],...['Casa em condomínio','Casa','Apartamento','Terreno','Chácara','Comercial'].map(x=>[x,x])],ob:1},
    {k:'valor',l:'Valor (R$)',t:'dinheiro',ob:1},
    {k:'data',l:'Dia combinado',t:'date',v:data||'',ob:1},{k:'hora',l:'Horário combinado',t:'time',v:'09:00',ob:1},
    {k:'materiais',l:'O que precisa',t:'varios',op:Object.entries(MATERIAIS),ob:1},{k:'obs',l:'Observação',t:'area'}],
    salvar:async v=>{
      if(v.data<todayISO()) return 'Escolha uma data a partir de hoje.';
      if(new Date(v.data+'T12:00').getDay()===0) return 'Domingo não tem gravação. Escolha outro dia.';
      if(horaOcupada(v.data,v.hora)) return 'Esse horário já está ocupado. Veja a agenda e escolha outro.';
      const e=await pGrava('pedidos',{}, {...v,corretor:meu?eu.corretor:v.corretor,etapa:1,cancelado:false,ajuste:'',link_material:'',link_post:'',historico:[]},true);
      if(!e){ semana=segunda(v.data); await leAgenda(); render(); toast('Pedido enviado.'); } return e;
    }});
}
/* Uma gravacao ocupa cerca de 1h30 com deslocamento. */
function horaOcupada(data,hora,menos){
  const min=h=>{ const [a,b]=h.split(':').map(Number); return a*60+b; };
  return agendados(data).some(p=>p.id!==menos&&Math.abs(min(p.hora)-min(hora))<90)||(souCorretor()&&ocupados.some(o=>o.data===data&&Math.abs(min(o.hora)-min(hora))<90));
}
const agendados=data=>pedidos.filter(p=>!p.cancelado&&p.etapa>=2&&p.data===data).sort((a,b)=>a.hora<b.hora?-1:1);
function avisoCorretor(p){
  const nome=nomeCorretor(p.corretor).split(' ')[0], q=`${fmtISO(p.data)} às ${p.hora.slice(0,5)}`;
  if(p.etapa===2) return `Oi, ${nome}! A gravação do imóvel ${p.codigo} está marcada para ${q}, em ${p.endereco}.`;
  if(p.etapa===6) return `Oi, ${nome}! O material do imóvel ${p.codigo} está pronto: ${p.link_material}`;
  if(p.etapa===7) return `Oi, ${nome}! O post do imóvel ${p.codigo} está no ar. Compartilhe: ${p.link_post}`;
  return '';
}
function linkAgenda(p){
  const i=p.data.replace(/-/g,'')+'T'+p.hora.slice(0,5).replace(':','')+'00', f=new Date(p.data+'T'+p.hora.slice(0,5)); f.setMinutes(f.getMinutes()+90);
  const z=n=>String(n).padStart(2,'0'), fim=f.getFullYear()+z(f.getMonth()+1)+z(f.getDate())+'T'+z(f.getHours())+z(f.getMinutes())+'00';
  return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:`Gravação ${p.codigo} (${nomeCorretor(p.corretor)})`,dates:i+'/'+fim,
    ctz:'America/Sao_Paulo',location:p.endereco,details:p.materiais.map(m=>MATERIAIS[m]).join(', ')});
}
function pedidoHtml(p){
  const equipe=!souCorretor(), b=(a,t,c='cap-bt')=>`<button class="${c}" data-pd="${a}|${esc(p.id)}">${t}</button>`, bts=[];
  if(equipe&&!p.cancelado){
    if(p.etapa===1) bts.push(b('agendar','Agendar','cap-bt forte'));
    if(p.etapa===2) bts.push(b('3','Já foi gravado','cap-bt forte'),b('agendar','Mudar data'));
    if(p.etapa===3) bts.push(b('4','Começar a edição','cap-bt forte'));
    if(p.etapa===4) bts.push(b('revisao','Enviar para revisão','cap-bt forte'));
    if(p.etapa===5&&decido()) bts.push(b('6','Aprovar material','cap-bt ok'),b('ajuste','Pedir ajuste'));
    if(p.etapa===6&&decido()) bts.push(...(p.card_id?[]:[b('post','Criar o post em Produções')]),b('postado','Marcar como postado','cap-bt forte'));
    if(avisoCorretor(p)) bts.push(b('aviso','Copiar aviso para o corretor'));
    if(p.etapa===2) bts.push(`<a class="cap-bt" href="${esc(linkAgenda(p))}" target="_blank" rel="noopener">Pôr no Google Agenda</a>`);
    if(p.etapa<3) bts.push(b('cancelar','Cancelar','pv-link perigo'));
  }
  return `<article class="dc pd ${p.etapa===5&&!p.cancelado?'vez':''}"><div class="dc-cab"><span>${p.cancelado?'Cancelado':`${p.etapa}. ${ETAPAS[p.etapa-1]}`}</span><b>${esc(fmtISO(p.data))}, ${esc(p.hora.slice(0,5))}</b></div>
    <div class="pd-passos" aria-hidden="true">${ETAPAS.map((_,i)=>`<i class="${!p.cancelado&&i<p.etapa?'x':''}"></i>`).join('')}</div>
    <h3>${esc(p.tipo_imovel)} ${esc(p.codigo)}</h3>
    <p class="dc-sub">${esc(nomeCorretor(p.corretor))} · ${esc(reais(p.valor))}<br>${esc(p.endereco)}<br>${esc(p.materiais.map(m=>MATERIAIS[m]||m).join(', '))}</p>
    ${p.obs?`<p class="dc-sub">${esc(p.obs)}</p>`:''}${p.ajuste&&p.etapa===4?`<div class="dc-aviso"><b>Ajuste pedido:</b> ${esc(p.ajuste)}</div>`:''}
    ${linkOk(p.link_material)?`<a class="pv-link" href="${esc(p.link_material)}" target="_blank" rel="noopener">Abrir o material</a> `:''}${linkOk(p.link_post)?`<a class="pv-link" href="${esc(p.link_post)}" target="_blank" rel="noopener">Abrir o post</a>`:''}
    ${bts.length?`<div class="pl-bts">${bts.join('')}</div>`:''}</article>`;
}
function renderGrav(){
  const box=document.getElementById('gravView');
  if(!eu||!eu.papel){ box.innerHTML=telaLogin('Gravações'); return; }
  if(!semana) semana=segunda(todayISO());
  const hoje=todayISO(), dias=Array.from({length:6},(_,i)=>somaDia(semana,i)), sem=['Seg','Ter','Qua','Qui','Sex','Sáb'];
  const vivos=pedidos.filter(p=>!p.cancelado), grupo=(t,f,vazio)=>{ const l=vivos.filter(f).sort((a,b)=>(a.data+a.hora)<(b.data+b.hora)?-1:1);
    return l.length||vazio?`<h4 class="dc-grupo">${t}${l.length?` (${l.length})`:''}</h4>${l.length?`<div class="dc-lista">${l.map(pedidoHtml).join('')}</div>`:`<p class="cap-info">${vazio}</p>`}`:''; };
  const fim=vivos.filter(p=>p.etapa===7).concat(pedidos.filter(p=>p.cancelado)).sort((a,b)=>a.data<b.data?1:-1).slice(0,12);
  box.innerHTML=`<div class="cap-topo"><h2>Gravações</h2><div class="cap-acoes">${eu.papel==='maquina'?'':'<button class="cap-bt forte" data-pl="pedir">Pedir gravação</button>'}${quemSou()}</div></div>${avisoExemplo()}
    <div class="cap-topo"><div class="mes"><button data-pl="sem-1" aria-label="Semana anterior">‹</button><b>${fmtISO(dias[0])} a ${fmtISO(dias[5])}</b><button data-pl="sem1" aria-label="Próxima semana">›</button></div>
      <span class="cap-info" style="margin:0">Gravação de manhã, edição à tarde.</span></div>
    <div class="ag">${dias.map((d,i)=>{ const meus=agendados(d), so=souCorretor()?ocupados.filter(o=>o.data===d&&!meus.some(p=>p.hora.slice(0,5)===o.hora.slice(0,5))):[];
      const l=[...meus.map(p=>({h:p.hora.slice(0,5),t:`${p.codigo}, ${nomeCorretor(p.corretor).split(' ')[0]}`})),...so.map(o=>({h:o.hora.slice(0,5),t:'Ocupado'}))].sort((a,b)=>a.h<b.h?-1:1);
      return `<section class="${d===hoje?'hoje':''}"><h4>${sem[i]} <span>${fmtISO(d)}</span></h4>${l.map(x=>`<div class="ag-i"><b>${esc(x.h)}</b> ${esc(x.t)}</div>`).join('')}
        ${d>=hoje&&eu.papel!=='maquina'?`<button data-dia="${d}">${l.length?'Pedir outro horário':'Dia livre, pedir'}</button>`:l.length?'':'<em>Sem gravação</em>'}</section>`; }).join('')}</div>
    ${decido()?grupo('Esperando a sua revisão',p=>p.etapa===5):''}
    ${grupo(souCorretor()?'Pedidos enviados':'Pedidos para agendar',p=>p.etapa===1,souCorretor()?'Nenhum pedido esperando.':'Nenhum pedido novo.')}
    ${grupo('Agendadas',p=>p.etapa===2)}
    ${grupo('Gravadas e em edição',p=>p.etapa===3||p.etapa===4||(p.etapa===5&&!decido()))}
    ${grupo('Material pronto',p=>p.etapa===6)}
    ${fim.length?`<details class="pr-rec" style="max-height:none"><summary>Postados e cancelados (${fim.length})</summary><div class="dc-lista" style="max-width:none">${fim.map(pedidoHtml).join('')}</div></details>`:''}`;
}
async function acaoPedido(acao,id){
  const p=pedidos.find(x=>x.id===id); if(!p) return;
  const muda=async(campos,msg)=>{ const e=await pGrava('pedidos',{id},campos); toast(e||msg); return e; };
  if(acao==='agendar') return abreForm({titulo:p.etapa===1?'Agendar gravação':'Mudar a data',botao:p.etapa===1?'Agendar':'Salvar',campos:[{k:'data',l:'Dia',t:'date',v:p.data,ob:1},{k:'hora',l:'Horário',t:'time',v:p.hora.slice(0,5),ob:1}],
    salvar:async v=>horaOcupada(v.data,v.hora,id)?'Já tem gravação perto desse horário.':muda({...v,etapa:2},'Agendado. Copie o aviso para o corretor.')});
  if(acao==='revisao') return abreForm({titulo:'Enviar para revisão',botao:'Enviar',campos:[{k:'link_material',l:'Link da pasta no SharePoint',t:'url',v:p.link_material,ob:1}],salvar:v=>muda({...v,etapa:5,ajuste:''},'Enviado para o Breno.')});
  if(acao==='ajuste') return abreForm({titulo:'Pedir ajuste',botao:'Enviar pedido',campos:[{k:'ajuste',l:'O que precisa mudar',t:'area',ob:1}],salvar:v=>muda({...v,etapa:4},'Voltou para a edição.')});
  if(acao==='postado') return abreForm({titulo:'Marcar como postado',botao:'Marcar',campos:[{k:'link_post',l:'Link do post',t:'url',v:p.link_post,ob:1}],salvar:v=>muda({...v,etapa:7},'Marcado como postado.')});
  if(acao==='cancelar') return abreForm({titulo:'Cancelar este pedido?',nota:`${p.codigo}, ${fmtISO(p.data)}. Ele fica guardado em "Postados e cancelados".`,botao:'Cancelar o pedido',campos:[],salvar:()=>muda({cancelado:true},'Pedido cancelado.')});
  if(acao==='aviso') return navigator.clipboard.writeText(avisoCorretor(p)).then(()=>toast('Aviso copiado. É só colar no WhatsApp.'),()=>toast('O navegador não deixou copiar.'));
  if(acao==='post') return criaPostDoPedido(p);
  muda({etapa:Number(acao)},acao==='6'?'Aprovado. Copie o aviso para o corretor.':ETAPAS[acao-1]+'.');
}
async function criaPostDoPedido(p){
  const c={id:crypto.randomUUID(),title:`${p.tipo_imovel} ${p.codigo} (${nomeCorretor(p.corretor)})`,classificacoes:p.materiais.some(m=>m!=='fotos')?['Vídeo curto']:[],corretor:nomeCorretor(p.corretor),codigo:p.codigo,
    dataGravacao:p.data,dataEntrega:'',areas:[],pubHora:'',link:'',obs:'Material: '+p.link_material,checklist:[],stage:S_ENTR,archived:false,createdAt:Date.now(),
    agendadoAt:Date.now(),gravadoAt:Date.now(),entregueAt:Date.now(),postadoAt:null,deliveryStatus:null,deliveryDays:null,autoArchiveOptOut:false,aprov:{desde:Date.now()},ajustes:[],resultado:null,fase:'entrada',autor:'breno'};
  c.checklist=checklistFor(c.classificacoes); cards.push(c); await syncNewCard(c);
  const e=await pGrava('pedidos',{id:p.id},{card_id:c.id}); toast(e||'Post criado. Está em Produções, na Entrada.');
}

/* ---------- PLANEJAMENTO ---------- */
function renderPlano(){
  const box=document.getElementById('planoView');
  if(!eu||!eu.papel||souCorretor()){ box.innerHTML=telaLogin('Planejamento'); return; }
  const abas=[['mes','Plano do mês'],['est','Estratégias'],...(eu.papel==='filmmaker'?[]:[['orc','Orçamento']])];
  if(!abas.some(a=>a[0]===planoAba)) planoAba='mes';
  box.innerHTML=`<div class="cap-topo"><h2>Planejamento</h2><div class="seg pl-abas">${abas.map(([k,n])=>`<button data-aba="${k}" aria-pressed="${k===planoAba}" class="${k===planoAba?'active':''}">${n}</button>`).join('')}</div>${quemSou()?`<div class="cap-acoes">${quemSou()}</div>`:''}</div>
    ${planoAba==='mes'?mesHtml():planoAba==='est'?estHtml():orcHtml()}`;
}
/* Boa parte dos cards nao tem classificacao, mas o formato esta no titulo. */
const tipoPost=c=>c.classificacoes.includes('Vídeo longo / YouTube')?'YouTube':c.classificacoes.includes('Vídeo curto')||/\breels?\b/i.test(c.title)?'Reel':/carrossel/i.test(c.title)?'Carrossel':c.classificacoes[0]||'Outro';
const prazoPlano=m=>somaMes(m,-1)+'-20';
function metasDoMes(m){
  const d=diasNoMes(m), noMes=t=>t&&tsMes(t)===m, sai=c=>c.postadoAt?noMes(c.postadoAt):noMes(momentoPub(c));
  return [
    {n:'Gravações',meta:Math.round(5*d/7),dica:'5 por semana',v:pedidos.filter(p=>!p.cancelado&&p.etapa>=2&&p.data.slice(0,7)===m).length,u:'marcadas'},
    {n:'Reels',meta:Math.round(4*d/7),dica:'4 por semana',v:cards.filter(c=>tipoPost(c)==='Reel'&&sai(c)).length,u:'com data'},
    {n:'Vídeos no YouTube',meta:2,dica:'2 por mês',v:cards.filter(c=>tipoPost(c)==='YouTube'&&sai(c)).length,u:'com data'},
    {n:'Stories',meta:d,dica:'todo dia',v:null},
  ];
}
function mesHtml(){
  if(!planoMes) planoMes=somaMes(mesAtual(),1);
  const m=planoMes, p=planos.find(x=>x.mes===m), ant=somaMes(m,-1), prazo=prazoPlano(m);
  const falta=Math.round((new Date(prazo+'T12:00')-new Date(todayISO()+'T12:00'))/DAY), st=p?p.status:null;
  const situ=st==='aprovado'?['ok','Aprovado pelo Breno']:st==='pronto'?['duv','Pronto, esperando o OK do Breno']:[falta<0?'nao':'duv',(p?'Rascunho. ':'Ainda não começou. ')+(falta<0?`O prazo era ${fmtISO(prazo)}.`:falta===0?'O prazo é hoje.':`Prazo: ${fmtISO(prazo)}, ${falta===1?'falta 1 dia':`faltam ${falta} dias`}.`)];
  const posts=cards.filter(c=>momentoPub(c)&&tsMes(momentoPub(c))===m).sort((a,b)=>momentoPub(a)-momentoPub(b));
  const feitos=cards.filter(c=>c.postadoAt&&tsMes(c.postadoAt)===ant), porTipo={};
  feitos.forEach(c=>{ const k=tipoPost(c); porTipo[k]=(porTipo[k]||0)+1; });
  const faltam=p&&st!=='aprovado'?PLANO_SECOES.filter(s=>!(p.secoes[s[0]]||'').trim()).map(s=>s[1]):[];
  const entregues=pedidos.filter(x=>!x.cancelado&&x.etapa===7&&x.data.slice(0,7)===ant).length;
  const podeEditar=(souDirecao()||eu.papel==='maquina')&&(st!=='aprovado'||decido());
  return `<div class="cap-topo"><div class="mes"><button data-pl="mes-1" aria-label="Mês anterior">‹</button><b>${esc(mesNome(m))}</b><button data-pl="mes1" aria-label="Próximo mês">›</button></div>
      <span class="pl-st ${situ[0]}">${esc(situ[1])}</span>
      <div class="cap-acoes">${podeEditar?`<button class="cap-bt" data-pl="editar-plano">${p?'Editar plano':'Escrever plano'}</button>`:''}
        ${st==='pronto'&&decido()?'<button class="cap-bt ok" data-pl="aprovar-plano">Aprovar plano</button><button class="cap-bt" data-pl="ajuste-plano">Pedir ajuste</button>':''}</div></div>
    ${p&&p.ajuste&&st==='rascunho'?`<div class="dc-aviso"><b>Ajuste pedido:</b> ${esc(p.ajuste)}</div>`:''}
    ${faltam.length?`<p class="cap-info">Falta escrever: ${esc(faltam.join(', '))}.</p>`:''}
    <div class="pl-metas">${metasDoMes(m).map(x=>`<div><span>${esc(x.n)}</span><b>${x.v===null?x.meta:`${x.v} <small>de ${x.meta}</small>`}</b><em>${esc(x.v===null?x.dica+', a Central não conta':x.u+', '+x.dica)}</em></div>`).join('')}</div>
    <div class="pl-duas"><div>${p?`<article class="pl-doc">${PLANO_SECOES.filter(s=>(p.secoes[s[0]]||'').trim()).map(s=>`<section><h3>${esc(s[1])}</h3>${textoRico(p.secoes[s[0]])}</section>`).join('')||'<p>O plano ainda está em branco.</p>'}${linkOk(p.link)?`<a class="pv-link" href="${esc(p.link)}" target="_blank" rel="noopener">Abrir o documento completo</a>`:''}</article>`
      :`<article class="pl-doc"><h3>O que entra neste plano</h3><ul>${PLANO_SECOES.map(s=>`<li><b>${esc(s[1])}.</b> ${esc(s[2])}</li>`).join('')}</ul></article>`}</div>
    <aside><section><h4 class="dc-grupo">Posts de ${esc(mesNome(m).split(' ')[0])} (${posts.length})</h4>${posts.length?`<ul class="pl-lista">${posts.map(c=>`<li><time>${fmtISO(new Date(momentoPub(c)).toLocaleDateString('sv'))}</time><button class="pv-link" data-ficha="${esc(c.id)}">${esc(c.title)}</button></li>`).join('')}</ul>`:'<p class="cap-info">Nenhum post com data neste mês.</p>'}</section>
      <section><h4 class="dc-grupo">Fechamento de ${esc(mesNome(ant).split(' ')[0])}</h4><p class="cap-info">${feitos.length} ${feitos.length===1?'post publicado':'posts publicados'}${ant===mesAtual()?' até agora':''}${Object.keys(porTipo).length?': '+esc(Object.entries(porTipo).map(([k,n])=>`${n} ${k}`).join(', ')):''}. ${entregues} ${entregues===1?'gravação chegou':'gravações chegaram'} até o post.</p></section></aside></div>`;
}
function editaPlano(){
  const p=planos.find(x=>x.mes===planoMes);
  abreForm({titulo:'Plano de '+mesNome(planoMes),nota:'Use "- " para listas e **negrito** para destacar.',campos:[...PLANO_SECOES.map(s=>({k:s[0],l:s[1],t:'area',linhas:5,p:s[2],v:p?p.secoes[s[0]]:''})),
    {k:'link',l:'Link do documento completo',t:'url',v:p?p.link:''},{k:'status',l:'Situação',t:'opcoes',v:p?p.status:'rascunho',op:[['rascunho','Rascunho'],['pronto','Pronto para o Breno aprovar'],...(p&&p.status==='aprovado'?[['aprovado','Aprovado']]:[])]}],
    salvar:v=>{ const {link,status,...s}=v; return pGrava('planos',{mes:planoMes},{secoes:{...(p?p.secoes:{}),...s},link,status,...(status==='pronto'?{ajuste:''}:{})},!p); }});
}

/* ---------- ESTRATEGIAS ---------- */
function estHtml(){
  const ordem=['ideia','aprovada','execucao','feita','nao_aprovada'], pode=eu.papel!=='maquina';
  const card=e=>{ const b=(a,t,c='cap-bt')=>`<button class="${c}" data-es="${a}|${esc(e.id)}">${t}</button>`, bts=[];
    if(e.status==='ideia'&&decido()) bts.push(b('aprovar','Aprovar','cap-bt ok'),b('reprovar','Não aprovar'));
    if(souDirecao()&&e.status==='aprovada') bts.push(b('execucao','Começar','cap-bt forte'));
    if(souDirecao()&&e.status==='execucao') bts.push(b('feita','Concluir','cap-bt forte'));
    if(decido()&&e.status==='nao_aprovada') bts.push(b('ideia','Voltar para a mesa'));
    if(souDirecao()) bts.push(b('editar','Editar','pv-link'));
    const custo=e.custo_real!=null?`Custou ${reais(e.custo_real)}${e.custo_estimado!=null?`, previsto ${reais(e.custo_estimado)}`:''}`:e.custo_estimado!=null?`Custo estimado: ${reais(e.custo_estimado)}`:'Custo: falta levantar';
    return `<article class="dc es-${e.status}"><h3>${esc(e.titulo)}</h3><p class="dc-sub">${esc([custo,e.responsavel,e.prazo?'até '+fmtISO(e.prazo):''].filter(Boolean).join(' · '))}</p>
      ${e.descricao?`<div class="pl-desc">${textoRico(e.descricao)}</div>`:''}${e.motivo&&e.status==='nao_aprovada'?`<div class="dc-aviso"><b>Motivo:</b> ${esc(e.motivo)}</div>`:''}${e.resultado?`<p class="dc-sub"><b>Resultado:</b> ${esc(e.resultado)}</p>`:''}
      ${bts.length?`<div class="pl-bts">${bts.join('')}</div>`:''}</article>`; };
  return `<div class="cap-topo"><span class="cap-info" style="margin:0">Ações de marketing, com custo e resultado. Ideia de post fica na aba Ideias.</span>${pode?'<div class="cap-acoes"><button class="cap-bt forte" data-pl="nova-est">Nova ideia</button></div>':''}</div>
    ${ordem.map(s=>{ const l=estrategias.filter(e=>e.status===s); return l.length||s==='ideia'?`<h4 class="dc-grupo"><span class="es-sel es-${s}">${EST_STATUS[s]}</span> ${l.length}</h4>${l.length?`<div class="dc-lista">${l.map(card).join('')}</div>`:'<p class="cap-info">Nenhuma ideia esperando.</p>'}`:''; }).join('')}`;
}
function formEst(e){
  abreForm({titulo:e?'Editar':'Nova ideia de marketing',campos:[{k:'titulo',l:'Título',v:e&&e.titulo,ob:1},{k:'descricao',l:'Como funciona',t:'area',linhas:6,v:e&&e.descricao},{k:'custo_estimado',l:'Custo estimado (R$)',t:'dinheiro',v:e&&e.custo_estimado,p:'Deixe vazio se ainda não sabe'},
    ...(e&&e.status!=='ideia'?[{k:'responsavel',l:'Responsável',v:e.responsavel},{k:'prazo',l:'Prazo',t:'date',v:e.prazo}]:[]),...(e&&e.status==='feita'?[{k:'custo_real',l:'Custo real (R$)',t:'dinheiro',v:e.custo_real},{k:'resultado',l:'Resultado',t:'area',v:e.resultado}]:[])],
    salvar:v=>pGrava('estrategias',e?{id:e.id}:{},e?v:{...v,status:'ideia',criado_por:eu.nome||''},!e)});
}
function acaoEst(acao,id){
  const e=estrategias.find(x=>x.id===id); if(!e) return; const g=c=>pGrava('estrategias',{id},c);
  if(acao==='editar') return formEst(e);
  if(acao==='aprovar') return abreForm({titulo:'Aprovar ideia',nota:e.titulo,botao:'Aprovar',campos:[{k:'responsavel',l:'Responsável',v:e.responsavel,ob:1},{k:'prazo',l:'Prazo',t:'date',v:e.prazo,ob:1},{k:'custo_estimado',l:'Custo estimado (R$)',t:'dinheiro',v:e.custo_estimado,ob:1,p:'0 se não custa nada'}],salvar:v=>g({...v,status:'aprovada',motivo:''})});
  if(acao==='reprovar') return abreForm({titulo:'Não aprovar',nota:e.titulo+'. A ideia fica guardada com o motivo.',botao:'Não aprovar',campos:[{k:'motivo',l:'Motivo',t:'area',ob:1}],salvar:v=>g({...v,status:'nao_aprovada'})});
  if(acao==='feita') return abreForm({titulo:'Concluir',nota:e.titulo,botao:'Concluir',campos:[{k:'custo_real',l:'Quanto custou (R$)',t:'dinheiro',v:e.custo_real,ob:1},{k:'resultado',l:'O que trouxe',t:'area',p:'Contatos, alcance, vendas'}],salvar:v=>g({...v,status:'feita',feita_em:todayISO()})});
  g({status:acao}).then(x=>toast(x||EST_STATUS[acao]+'.'));
}

/* ---------- ORCAMENTO ---------- */
/* Ideia aprovada pesa no mes do prazo; feita, no mes em que terminou. */
function linhasOrc(m){
  const de=estrategias.filter(e=>['aprovada','execucao','feita'].includes(e.status)&&((e.status==='feita'&&e.feita_em)||e.prazo||'').slice(0,7)===m)
    .map(e=>({id:null,categoria:'Ideias aprovadas',descricao:e.titulo,tipo:'acao',previsto:e.custo_estimado,realizado:e.status==='feita'?e.custo_real:null}));
  return orcamento.filter(o=>o.mes===m).concat(de);
}
const somaOrc=(l,k)=>l.reduce((s,o)=>s+(Number(o[k])||0),0);
function orcHtml(){
  if(!orcMes) orcMes=mesAtual();
  const l=linhasOrc(orcMes), cats=[...ORC_CATEGORIAS,'Ideias aprovadas'].filter(c=>l.some(o=>o.categoria===c)), vazias=l.filter(o=>o.previsto==null&&o.realizado==null).length;
  const antes=orcamento.filter(o=>o.mes===somaMes(orcMes,-1)&&o.tipo==='fixo'), copiar=souDirecao()&&antes.some(a=>!orcamento.some(o=>o.mes===orcMes&&o.categoria===a.categoria&&o.descricao===a.descricao));
  const dif=(p,r)=>r>p?`<span class="passou">${reais(r-p)} acima</span>`:reais(p-r);
  return `<div class="cap-topo"><div class="mes"><button data-pl="orc-1" aria-label="Mês anterior">‹</button><b>${esc(mesNome(orcMes))}</b><button data-pl="orc1" aria-label="Próximo mês">›</button></div>
      ${souDirecao()?`<div class="cap-acoes">${copiar?'<button class="cap-bt" data-pl="copiar-fixos">Repetir os fixos do mês anterior</button>':''}<button class="cap-bt forte" data-pl="novo-gasto">Adicionar gasto</button></div>`:''}</div>${avisoExemplo()}
    ${vazias?`<p class="cap-info">${vazias===1?'1 gasto está sem valor':vazias+' gastos estão sem valor'} e ainda não ${vazias===1?'entra':'entram'} na soma.</p>`:''}
    ${l.length?`<div class="or-tab"><table><thead><tr><th>Gasto</th><th>Previsto</th><th>Realizado</th><th>Sobra</th></tr></thead>
      ${cats.map(c=>{ const x=l.filter(o=>o.categoria===c), p=somaOrc(x,'previsto'), r=somaOrc(x,'realizado');
        return `<tbody><tr class="cat"><th scope="rowgroup">${esc(c)}</th><td>${reais(p)}</td><td>${reais(r)}</td><td>${dif(p,r)}</td></tr>${x.map(o=>`<tr><td>${o.id&&souDirecao()?`<button class="pv-link" data-gasto="${esc(o.id)}">${esc(o.descricao)}</button>`:esc(o.descricao)} <small>${esc(ORC_TIPOS[o.tipo])}</small></td><td>${o.previsto==null?'<i>falta</i>':reais(o.previsto)}</td><td>${reais(o.realizado)}</td><td></td></tr>`).join('')}</tbody>`; }).join('')}
      <tfoot><tr><th>Total</th><td>${reais(somaOrc(l,'previsto'))}</td><td>${reais(somaOrc(l,'realizado'))}</td><td>${dif(somaOrc(l,'previsto'),somaOrc(l,'realizado'))}</td></tr></tfoot></table></div>`:'<p class="cap-info">Nenhum gasto lançado neste mês.</p>'}
    <h4 class="dc-grupo">Previsto para os próximos meses</h4><div class="pl-metas">${[1,2,3].map(n=>{ const m=somaMes(orcMes,n), x=linhasOrc(m); return `<div><span>${esc(mesNome(m))}</span><b>${reais(somaOrc(x,'previsto'))}</b><em>${x.length?`${x.length} ${x.length===1?'gasto':'gastos'}`:'nada lançado'}</em></div>`; }).join('')}</div>`;
}
function formGasto(o){
  abreForm({titulo:o?'Editar gasto':'Adicionar gasto em '+mesNome(orcMes),campos:[{k:'descricao',l:'O que é',v:o&&o.descricao,ob:1},{k:'categoria',l:'Categoria',t:'opcoes',v:o&&o.categoria,op:ORC_CATEGORIAS.map(c=>[c,c])},{k:'tipo',l:'Tipo',t:'opcoes',v:o?o.tipo:'variavel',op:Object.entries(ORC_TIPOS)},
    {k:'previsto',l:'Previsto (R$)',t:'dinheiro',v:o&&o.previsto},{k:'realizado',l:'Já gasto (R$)',t:'dinheiro',v:o&&o.realizado}],salvar:v=>pGrava('orcamento',o?{id:o.id}:{},o?v:{...v,mes:orcMes},!o)});
}
async function copiaFixos(){
  for(const a of orcamento.filter(o=>o.mes===somaMes(orcMes,-1)&&o.tipo==='fixo')){
    if(orcamento.some(o=>o.mes===orcMes&&o.categoria===a.categoria&&o.descricao===a.descricao)) continue;
    const e=await pGrava('orcamento',{},{mes:orcMes,categoria:a.categoria,descricao:a.descricao,tipo:'fixo',previsto:a.previsto==null?a.realizado:a.previsto},true); if(e) return toast(e);
  }
  toast('Fixos repetidos.');
}

/* ---------- O QUE ESPERA O BRENO ---------- */
function esperandoBreno(){
  if(!decido()) return [];
  const g=pedidos.filter(p=>!p.cancelado&&p.etapa===5).length, i=estrategias.filter(e=>e.status==='ideia').length, r=[];
  if(g) r.push(['grav','',`${g} ${g===1?'gravação para revisar':'gravações para revisar'}`]);
  planos.filter(p=>p.status==='pronto').forEach(p=>r.push(['plano','mes:'+p.mes,`Plano de ${mesNome(p.mes)} para aprovar`]));
  if(i) r.push(['plano','est',`${i} ${i===1?'ideia de marketing para avaliar':'ideias de marketing para avaliar'}`]);
  return r;
}
const esperandoHtml=()=>{ const l=esperandoBreno(); return l.length?`<div class="pl-espera"><b>Também esperam você:</b> ${l.map(([v,a,t])=>`<button class="pv-link" data-ir="${v}|${a}">${esc(t)}</button>`).join('')}</div>`:''; };

/* ---------- EVENTOS ---------- */
function ligaPlano(){
  const h=(location.hash||'').slice(1); if(h==='gravacoes') view='grav'; else if(h==='cap') view='cap'; else if(h==='planejamento') view='plano';
  const anda=(x,n)=>{ if(x==='sem'){ semana=somaDia(semana,7*n); leAgenda().then(render); } else if(x==='mes') planoMes=somaMes(planoMes,n); else orcMes=somaMes(orcMes,n); render(); };
  document.addEventListener('click',e=>{
    const el=e.target.closest&&e.target.closest('[data-pl],[data-pd],[data-es],[data-aba],[data-dia],[data-gasto],[data-ir]'); if(!el) return; const d=el.dataset;
    if(d.pd) return acaoPedido(...d.pd.split('|')); if(d.es) return acaoEst(...d.es.split('|'));
    if(d.aba){ planoAba=d.aba; return render(); } if(d.dia) return novoPedido(d.dia); if(d.gasto) return formGasto(orcamento.find(o=>o.id===d.gasto));
    if(d.ir){ const [v,a]=d.ir.split('|'); view=v; if(a==='est') planoAba='est'; else if(a){ planoAba='mes'; planoMes=a.slice(4); } return render(); }
    const m=/^(sem|mes|orc)(-?1)$/.exec(d.pl); if(m) return anda(m[1],Number(m[2]));
    ({fecha:fechaForm,pedir:()=>novoPedido(),'nova-est':()=>formEst(),'novo-gasto':()=>formGasto(),'copiar-fixos':copiaFixos,'editar-plano':editaPlano,
      'aprovar-plano':()=>pGrava('planos',{mes:planoMes},{status:'aprovado',aprovado_em:new Date().toISOString(),ajuste:''}).then(x=>toast(x||'Plano aprovado.')),
      'ajuste-plano':()=>abreForm({titulo:'Pedir ajuste no plano',botao:'Enviar pedido',campos:[{k:'ajuste',l:'O que precisa mudar',t:'area',ob:1}],salvar:v=>pGrava('planos',{mes:planoMes},{...v,status:'rascunho'})}),
      sair:async()=>{ await sb.auth.signOut(); await carregaPlano(); render(); }}[d.pl]||(()=>{}))();
  });
  document.addEventListener('submit',async e=>{
    if(e.target.id==='plForm'){ e.preventDefault(); return enviaForm(); }
    if(e.target.id!=='plLogin') return; e.preventDefault();
    const erro=t=>{ const x=document.getElementById('plErro'); if(x) x.textContent=t; };
    if(PREVIA||!sb) return erro('Na prévia não precisa entrar.');
    const {error}=await sb.auth.signInWithPassword({email:document.getElementById('plEmail').value.trim(),password:document.getElementById('plSenha').value});
    if(error) return erro(/invalid/i.test(error.message)?'E-mail ou senha não conferem.':'Não consegui entrar. Tente de novo.');
    await carregaPlano(); render();
  });
  document.getElementById('overlayPlano').addEventListener('mousedown',e=>{ if(e.target.id==='overlayPlano') fechaForm(); });
  const ver=document.getElementById('previaPapel');
  ver.addEventListener('change',()=>{ eu=papeisPrevia()[ver.value]; if(souCorretor()&&!['grav','cap'].includes(view)) view='grav'; preparaCorretorPrevia(); render(); });
}
/* So na previa: deixa o Breno ver a tela como cada pessoa ve. */
const papeisPrevia=()=>({breno:{nome:'Breno',papel:'direcao',decide:true},sandra:{nome:'Sandra',papel:'direcao'},filmmaker:{nome:'Filmmaker',papel:'filmmaker'},corretor:{nome:'Ana Jamile',papel:'corretor',corretor:'anajamileimoveis'},fora:null});
let previaTudo=null;
function preparaCorretorPrevia(){
  if(!previaTudo) previaTudo={pedidos,capFichas};
  if(!souCorretor()){ pedidos=previaTudo.pedidos; capFichas=previaTudo.capFichas; return; }
  ocupados=previaTudo.pedidos.filter(p=>!p.cancelado&&p.etapa>=2).map(p=>({data:p.data,hora:p.hora}));
  if(!capTri) capTri=triDe(mesAtual());
  capFichas=previaTudo.capFichas; capParcial=Object.fromEntries(CAP_CORRETORES.map(([k])=>[k,metasCap(k,capTri).filter(m=>m.sandra&&m.ok).length]));
  pedidos=previaTudo.pedidos.filter(p=>p.corretor===eu.corretor); capFichas=previaTudo.capFichas.filter(f=>f.corretor===eu.corretor);
}
function previaPlano(x){
  if(!x) return; exemplo2027=true; eu=papeisPrevia().breno;
  pedidos=x.pedidos||[]; estrategias=x.estrategias||[]; orcamento=x.orcamento||[]; planos=x.planos||[]; capFichas=x.capFichas||[];
}
