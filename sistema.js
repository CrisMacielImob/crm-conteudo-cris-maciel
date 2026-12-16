/* PAINEL DE CONTROLE: "Para decidir" e "Produções".
   Carrega antes do script principal do index.html e usa as funcoes e o estado
   de la (cards, esc, syncCard...) so na hora em que sao chamadas.

   A regra que tudo aqui sustenta: post so vai para o ar com o OK do Breno, e o
   OK que vale e o dado nesta tela. Ele fica em
     aprov.pub.breno = { at, via:'central', visto:{...} }
   `via` separa o clique dele do carimbo que a rotina marcava sozinha, e
   `visto` guarda o que ele aprovou: se a legenda ou a capa mudarem depois, o
   OK deixa de valer e o post volta para a fila. */

/* ---------- MODO PREVIA ----------
   Em localhost (ou com ?previa) a tela le o banco de verdade e nao grava nada.
   Para usar o banco de verdade em localhost, abra com ?real. */
const PREVIA=/[?&]previa\b/.test(location.search) ||
  (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]real\b/.test(location.search));

const CREDITOS_TETO=15;   // proposto em 15/12/2026, falta o Breno confirmar
const FASES=[
  {key:'entrada',   label:'Entrada',             dica:'Material que chegou e ninguém começou.'},
  {key:'producao',  label:'Em produção',         dica:'Sendo montado, ou voltou com pedido de ajuste.'},
  {key:'aguardando',label:'Aguardando aprovação',dica:'Só anda com o seu OK.'},
  {key:'agendado',  label:'Agendado',            dica:'Aprovado por você, com dia e hora.'},
  {key:'publicado', label:'Publicado',           dica:'Já foi ao ar, últimos 30 dias.'},
];
const AUTORES={'mac-mini':'Mac Mini','claude':'Claude','breno':'Breno','nicole':'Nicole'};
const TIPOS_DECISAO={mensagem:'Mensagem para corretor',relatorio:'Relatório',gasto:'Gasto acima do teto'};

let decisoes=[];
let temSistema=true;
let faseAberta='aguardando';   // fase visivel no celular

/* ---------- LEITURA DO CARD ---------- */
function momentoPub(c){
  const datas=(c.areas||[]).map(a=>a.data).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')).sort();
  if(!datas.length) return null;
  const hora=/^\d{2}:\d{2}/.test(c.pubHora||'')?c.pubHora.slice(0,5):'00:00';
  return new Date(datas[0]+'T'+hora+':00').getTime();
}
/* A data sozinha nao publica: post das 18h nao saiu as 9h da manha. */
function chegouAHora(c,dataISO){
  const hoje=todayISO();
  if(dataISO!==hoje) return hoje>dataISO;
  const d=new Date(), agora=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  return !c.pubHora || agora>=c.pubHora.slice(0,5);
}
function noMetricool(c){ return c.fase==='agendado' || /metricool\.com\/planner/.test(c.link||''); }
function conteudoVisto(c){
  return {titulo:(c.pubTitulo||'').trim(),legenda:(c.pubDescricao||'').trim(),capa:(c.pubCapa||'').trim(),
    anexos:anexosDe(c).map(a=>a.id).sort().join(','),
    previa:(c.previa||[]).map(m=>m.url).join(',')};
}
/* So compara o que existia na hora do OK: completar depois um campo que estava
   vazio nao muda o que foi aprovado. Data e hora ficam fora de proposito,
   porque reagendar e do nivel "faz e avisa". */
function mudouDepoisDoOk(c){
  const v=c.aprov&&c.aprov.pub&&c.aprov.pub.breno&&c.aprov.pub.breno.visto;
  if(!v) return false;
  const agora=conteudoVisto(c);
  return Object.keys(v).some(k=>v[k] && v[k]!==agora[k]);
}
function estadoOk(c){
  const a=(c.aprov&&c.aprov.pub)||{};
  if(a.recusa) return 'recusado';
  if(a.breno&&a.breno.at&&a.breno.via==='central') return mudouDepoisDoOk(c)?'mudou':'aprovado';
  const ped=(c.ajustes||[]).filter(x=>x.gate==='pub'&&!x.resolvidoEm).pop();
  if(ped) return 'ajuste';
  if((a.breno&&a.breno.at)||a.legado) return 'antigo';
  return 'pendente';
}
function okCentral(c){ return estadoOk(c)==='aprovado'; }
function faseDe(c){
  const ok=estadoOk(c), t=momentoPub(c), jaFoi=t!==null&&t<=Date.now();
  if(ok==='recusado') return 'recusado';
  if(c.fase==='publicado' || (c.stage===S_POST&&(t===null||jaFoi)) || (jaFoi&&noMetricool(c))) return 'publicado';
  if(ok==='ajuste') return 'producao';
  if(ok==='aprovado') return 'agendado';
  if(noMetricool(c)) return 'aguardando';
  if(['entrada','producao','aguardando'].includes(c.fase)) return c.fase;
  if(c.stage<=S_GRAV) return 'entrada';
  return kitPendencias(c).length?'producao':'aguardando';
}
/* Quem fez e aviso ao corretor: vale o campo; nos cards antigos isso so existe
   escrito nas observacoes. Sem pista, a tela diz que nao sabe. */
function autorDe(c){
  if(c.autor) return AUTORES[c.autor]||c.autor;
  if(/mac mini/i.test(c.obs||'')) return 'Mac Mini';
  if(/pelo Claude/i.test(c.obs||'')) return 'Claude';
  return '';
}
function avisoCorretor(c){
  const a=c.avisoCorretor;
  if(a&&a.status) return {ok:a.status==='avisado',txt:a.status==='avisado'?'Avisado'+(a.at?' em '+fmtQuando(a.at):''):'Ainda não avisado'};
  if((c.checklist||[]).some(i=>i.done&&/corretor avisado/i.test(i.text))) return {ok:true,txt:'Avisado, pelo checklist'};
  const o=c.obs||'', acha=re=>{let p=-1,m;while((m=re.exec(o)))p=m.index;return p;};
  const sim=acha(/avisad[oa] pelo WhatsApp|enviada? a[o ].{0,30}pelo WhatsApp/gi);
  const nao=acha(/Aviso WhatsApp: PENDENTE|Sem aviso ao corretor/gi);
  if(sim<0&&nao<0) return {ok:null,txt:'Sem registro'};
  return sim>nao?{ok:true,txt:'Avisado, pelas observações'}:{ok:false,txt:'Ainda não avisado'};
}
function midiasDe(c){
  const l=(Array.isArray(c.previa)?c.previa:[]).filter(m=>m&&/^https?:/.test(m.url||''));
  if(l.length) return l;
  const im=anexosDe(c).filter(ehImagem).map(a=>({tipo:'imagem',url:a.url,nome:a.nome}));
  if(im.length) return im;
  return /^https?:\/\/\S+\.(png|jpe?g|webp)(\?|$)/i.test(c.pubCapa||'')?[{tipo:'imagem',url:c.pubCapa,nome:'Capa'}]:[];
}
const ehVideo=m=>m.tipo==='video'||/\.(mp4|mov|webm)(\?|$)/i.test(m.url);

/* ---------- CONFERENCIA DAS REGRAS FIXAS ----------
   ok: true passou, false quebrou, null nao da para saber daqui. */
const semAcento=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function nomeNaLegenda(c){
  const partes=(c.title||'').split('·');
  if(partes.length<2||/^(carrossel|reel|story|trial)\b/i.test(partes[0].trim())) return null;
  const pal=partes[0].trim().split(/\s+/);
  const leg=c.pubDescricao||'', corrido=' '+semAcento(leg.replace(/#\S+/g,' ')).replace(/[^a-z0-9]+/g,' ')+' ';
  const tags=(leg.match(/#\S+/g)||[]).map(semAcento).join(' ');
  const min=Math.min(2,pal.length);
  for(let n=pal.length;n>=min;n--){
    if(pal[n-1].length<4) continue;
    const nome=semAcento(pal.slice(0,n).join(' ')).replace(/[^a-z0-9]+/g,' ').trim();
    if(corrido.includes(' '+nome+' ')||tags.includes(nome.replace(/ /g,''))) return pal.slice(0,n).join(' ');
  }
  return '';
}
function confereRegras(c){
  const out=[], leg=(c.pubDescricao||'').trim();
  if(!leg) out.push({ok:null,txt:'A legenda não está no card, então não dá para conferir'});
  else{
    const n=(leg.match(/#[^\s#]+/g)||[]).length;
    out.push({ok:n===4||n===5,txt:n+' hashtag'+(n===1?'':'s')+(n===4||n===5?'':', a regra é 4 ou 5')});
    const cmt=/\bcomente\s+["“'*]?[A-ZÀ-Ú]{3,}/.test(leg.replace(/\bCOMENTE\b/g,'Comente').replace(/\bComente\b/g,'comente'));
    out.push({ok:!cmt,txt:cmt?'Tem "Comente PALAVRA" na legenda':'Sem "Comente PALAVRA"'});
    const nome=nomeNaLegenda(c);
    if(nome!==null) out.push({ok:!nome,txt:nome?'"'+nome+'" aparece na legenda':'Nome do condomínio fora da legenda'});
  }
  const ms=midiasDe(c), mista=ms.length>1&&ms.some(ehVideo)&&ms.some(m=>!ehVideo(m)&&m.tipo!=='folha');
  if((c.areas||[]).some(a=>a.rede==='TikTok')) out.push({ok:true,txt:'Sai também no TikTok'});
  else out.push(mista?{ok:null,txt:'Fora do TikTok: ele não aceita foto e vídeo no mesmo carrossel'}:{ok:false,txt:'Falta o TikTok'});
  if(c.creditos==null) out.push({ok:null,txt:'Créditos gastos não informados'});
  else out.push({ok:c.creditos<=CREDITOS_TETO,txt:String(c.creditos).replace('.',',')+' créditos, teto proposto de '+CREDITOS_TETO});
  const extras=(Array.isArray(c.regras)?c.regras:[]).filter(r=>r&&r.regra)
    .map(r=>({ok:r.ok===true?true:(r.ok===false?false:null),txt:r.regra+(r.nota?': '+r.nota:'')}));
  if(!extras.some(r=>/capa/i.test(r.txt))) out.push({ok:null,txt:'Repetição na capa: olhe a capa, ninguém registrou essa conferência'});
  return out.concat(extras);
}

/* ---------- FILA ---------- */
function filaDecidir(){
  const out=[];
  cards.forEach(c=>{
    if(c.archived) return;
    const f=faseDe(c);
    if(f==='aguardando') out.push({tipo:'post',id:c.id,c,t:momentoPub(c)||Infinity});
    else if(f==='entrada'&&c.stage<S_GRAV&&gateFaltam(c,'pauta').includes('breno'))
      out.push({tipo:'pauta',id:c.id,c,t:c.dataGravacao?tsDia(c.dataGravacao):Infinity});
  });
  decisoes.filter(d=>d.status==='pendente').forEach(d=>
    out.push({tipo:d.tipo,id:d.id,d,t:d.prazo?new Date(d.prazo).getTime():new Date(d.criado_em).getTime()+DAY}));
  capItens.filter(x=>x.status==='pendente').forEach(x=>out.push({tipo:'cap',id:x.id,x,t:fimDoMes(x.data)}));
  return out.sort((a,b)=>a.t-b.t);
}
function quandoTxt(t){
  if(t===Infinity||t===null) return 'sem data';
  const d=new Date(t), h=d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const n=diasEntre(iso);
  const dia=n===0?'hoje':n===1?'amanhã':d.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}).replace('.','');
  return dia+(h==='00:00'?'':' às '+h.replace(':00','h').replace(':','h'));
}

/* ---------- PEDACOS DE TELA ---------- */
function midiasHtml(c){
  const l=midiasDe(c);
  if(!l.length) return `<div class="pv-sem">Sem prévia no card.${noMetricool(c)?' Veja no Metricool antes de decidir.':''}</div>`;
  return `<div class="pv-faixa" tabindex="0" aria-label="Prévia, ${l.length} ${l.length===1?'item':'itens'}">`+l.map((m,i)=>
    `<figure>${ehVideo(m)
      ?`<video controls playsinline preload="${i?'none':'metadata'}" ${m.capa?`poster="${esc(m.capa)}"`:''} src="${esc(m.url)}"></video>`
      :`<a href="${esc(m.url)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(m.url)}" alt="${esc(m.nome||'Imagem '+(i+1))}"></a>`}
      ${l.length>1?`<figcaption>${i+1} de ${l.length}</figcaption>`:''}</figure>`).join('')+`</div>`;
}
function legendaHtml(c,aberta){
  const leg=(c.pubDescricao||'').trim();
  if(!leg) return `<p class="pv-nota">A legenda não está no card.</p>`;
  const tags=leg.match(/#[^\s#]+/g)||[], texto=leg.replace(/#[^\s#]+/g,'').trim();
  const [um,...resto]=texto.split('\n');
  return `<details class="pv-leg" ${aberta?'open':''}><summary>${esc(um)}<span>legenda inteira</span></summary>
    <div>${esc(resto.join('\n').trim())}</div></details>
    ${tags.length?`<div class="pv-tags">${tags.map(esc).join(' ')}</div>`:''}`;
}
function regrasHtml(c,todas){
  const l=confereRegras(c), ver=todas?l:l.filter(r=>r.ok!==true), certas=l.filter(r=>r.ok===true).length;
  return `<ul class="pv-regras">`+ver.map(r=>
    `<li class="${r.ok===true?'sim':r.ok===false?'nao':'duv'}"><b>${r.ok===true?'Certo':r.ok===false?'Atenção':'Não sei'}</b>${esc(r.txt)}</li>`).join('')+
    (!todas&&certas?`<li class="sim"><b>Certo</b>${certas} ${certas===1?'regra conferida':'regras conferidas'}</li>`:'')+`</ul>`;
}
function redesTxt(c){ return [...new Set((c.areas||[]).map(a=>a.rede))].join(' e ')||'sem rede definida'; }
function linkMetricool(c){
  return /^https?:/.test(c.link||'')&&noMetricool(c)?`<a class="pv-link" href="${esc(c.link)}" target="_blank" rel="noopener">Abrir no Metricool</a>`:'';
}
function botoesDecisao(i,nome){
  const k=esc((i.d?'d':i.tipo)+'|'+i.id);
  return `<div class="dc-acoes">
    <button class="dc-ok" data-dc="aprovar|${k}" aria-label="Aprovar ${esc(nome)}">Aprovar</button>
    <button class="dc-aj" data-dc="ajuste|${k}" aria-label="Pedir ajuste em ${esc(nome)}">Pedir ajuste</button>
    ${i.tipo==='pauta'?'':`<button class="dc-no" data-dc="recusar|${k}" aria-label="Recusar ${esc(nome)}">Recusar</button>`}
  </div>`;
}
function itemPostHtml(i){
  const c=i.c, st=estadoOk(c), urg=i.t-Date.now()<2*DAY;
  let aviso='';
  if(st==='mudou') aviso='O conteúdo mudou depois do seu OK. Confira de novo.';
  else if(noMetricool(c)) aviso=(st==='antigo'?'O OK deste card não foi dado nesta tela. ':'')+'Já está agendado no Metricool: se ninguém tirar de lá, sai '+quandoTxt(i.t)+'.';
  return `<article class="dc ${urg?'urg':''}">
    <div class="dc-cab"><span>Post</span><b>${esc(quandoTxt(i.t))}</b></div>
    <h3>${esc(c.title)}</h3>
    <p class="dc-sub">${[c.corretor,redesTxt(c),autorDe(c)?'feito por '+autorDe(c):''].filter(Boolean).map(esc).join(' · ')}</p>
    ${aviso?`<p class="dc-aviso">${esc(aviso)}</p>`:''}
    ${midiasHtml(c)}${legendaHtml(c)}${regrasHtml(c)}
    <div class="dc-mais"><button data-ficha="${esc(c.id)}">Ver ficha completa</button>${linkMetricool(c)}</div>
    ${botoesDecisao(i,c.title)}</article>`;
}
function itemPautaHtml(i){
  return `<article class="dc"><div class="dc-cab"><span>Pauta, antes de gravar</span><b>${esc(quandoTxt(i.t))}</b></div>
    <h3>${esc(i.c.title)}</h3><p class="dc-sub">${esc(i.c.corretor||'')}</p>
    ${i.c.obs?`<div class="dc-texto">${esc(i.c.obs)}</div>`:''}
    <div class="dc-mais"><button data-ficha="${esc(i.c.id)}">Ver ficha completa</button></div>
    ${botoesDecisao(i,i.c.title)}</article>`;
}
function itemOutroHtml(i){
  const d=i.d, x=d.dados||{};
  let sub='';
  if(d.tipo==='mensagem') sub='Para '+(x.para||'destinatário não informado')+(x.canal?' · '+x.canal:'');
  if(d.tipo==='gasto') sub=[x.creditos!=null?x.creditos+' créditos':'',x.teto!=null?'teto de '+x.teto:'',x.saldo!=null?'saldo de '+x.saldo:''].filter(Boolean).join(' · ');
  return `<article class="dc"><div class="dc-cab"><span>${esc(TIPOS_DECISAO[d.tipo]||d.tipo)}${d.exemplo?' · exemplo':''}</span><b>${d.prazo?'até '+esc(quandoTxt(i.t)):''}</b></div>
    <h3>${esc(d.titulo)}</h3>
    <p class="dc-sub">${[sub,d.criado_por?'pedido por '+(AUTORES[d.criado_por]||d.criado_por):''].filter(Boolean).map(esc).join(' · ')}</p>
    ${d.texto?`<div class="dc-texto">${esc(d.texto)}</div>`:''}
    ${/^https?:/.test(x.url||'')?`<div class="dc-mais"><a class="pv-link" href="${esc(x.url)}" target="_blank" rel="noopener">Abrir o arquivo</a></div>`:''}
    ${botoesDecisao(i,d.titulo)}</article>`;
}
function renderDecidir(){
  const box=document.getElementById('decidirView'), f=filaDecidir();
  const recusados=cards.filter(c=>!c.archived&&faseDe(c)==='recusado'&&noMetricool(c)&&(momentoPub(c)||0)>Date.now());
  const html=i=>i.tipo==='post'?itemPostHtml(i):i.tipo==='pauta'?itemPautaHtml(i):i.tipo==='cap'?itemCapHtml(i.x):itemOutroHtml(i);
  const perto=f.filter(i=>i.t-Date.now()<2*DAY), depois=f.filter(i=>i.t-Date.now()>=2*DAY);
  box.innerHTML=`<div class="dc-topo"><h2>Para você decidir</h2>
      <p>${f.length?`${f.length} ${f.length===1?'item espera':'itens esperam'} o seu OK, do mais urgente para o mais distante.`:'Nada esperando você.'}</p>${esperandoHtml()}</div>
    ${recusados.length?`<div class="mbox erro"><div class="cab">Recusado, mas ainda no Metricool</div>${recusados.map(c=>
      `<div class="linha"><span><b>${esc(c.title)}</b>, ${esc(quandoTxt(momentoPub(c)))}. Precisa sair de lá.</span>${linkMetricool(c)}</div>`).join('')}</div>`:''}
    ${perto.length?`<h4 class="dc-grupo">Mais urgentes</h4><div class="dc-lista">${perto.map(html).join('')}</div>`:''}
    ${depois.length?`<h4 class="dc-grupo">Mais para a frente</h4><div class="dc-lista">${depois.map(html).join('')}</div>`:''}`;
}

/* ---------- PRODUCOES ---------- */
function prodCardHtml(c){
  const ms=midiasDe(c), foto=ms.find(m=>!ehVideo(m)), st=estadoOk(c), img=(ms[0]&&ehVideo(ms[0])&&ms[0].capa)||(foto&&foto.url), t=momentoPub(c), f=faseDe(c);
  const notas=[];
  if(st==='ajuste') notas.push(['nao','Ajuste pedido']);
  if(st==='mudou') notas.push(['nao','Mudou depois do OK']);
  if(f==='aguardando'&&noMetricool(c)) notas.push(['nao','No Metricool sem o seu OK']);
  if(f==='agendado'&&!noMetricool(c)) notas.push(['duv','Liberado, falta agendar']);
  if(f==='publicado'&&st==='pendente') notas.push(['duv','Saiu sem OK registrado']);
  if(f==='entrada'&&c.stage<S_GRAV) notas.push(['duv',c.dataGravacao?'Grava em '+fmtISO(c.dataGravacao):'Ainda não gravado']);
  if((f==='entrada'||f==='producao')&&isOverdue(c,c.stage)) notas.push(['nao','Entrega atrasada']);
  const rec=recadosAbertos(c).length; if(rec) notas.push(['duv',rec===1?'1 pedido de mudança':rec+' pedidos de mudança']);
  if(f==='publicado'&&c.resultado&&c.resultado.nota) notas.push([c.resultado.nota==='abaixo'?'nao':'duv',rotuloResultado(c.resultado.nota)]);
  const ruins=f!=='aguardando'&&f!=='agendado'?0:confereRegras(c).filter(r=>r.ok===false).length;
  if(ruins) notas.push(['nao',ruins+(ruins===1?' regra para ver':' regras para ver')]);
  return `<button class="pr" draggable="true" data-arrasta="${esc(c.id)}" data-ficha="${esc(c.id)}">
    ${img?`<img loading="lazy" src="${esc(img)}" alt="">`:''}
    <span class="pr-c"><b>${esc(c.title)}</b><span>${esc([quandoTxt(t),c.corretor].filter(Boolean).join(' · '))}</span>
    ${notas.map(n=>`<em class="${n[0]}">${esc(n[1])}</em>`).join('')}</span></button>`;
}
function renderProducoes(){
  const box=document.getElementById('prodView'), lim=Date.now()-30*DAY, por={recusado:[]};
  FASES.forEach(f=>por[f.key]=[]);
  const cl=currentFilterClass(), q=currentSearch();
  cards.forEach(c=>{
    if(cl&&!(c.classificacoes||[]).includes(cl)) return;
    if(q&&!(c.title+' '+(c.corretor||'')).toLowerCase().includes(q)) return;
    const f=faseDe(c), t=momentoPub(c)||c.postadoAt||c.createdAt;
    /* O quadro arquiva cinco dias depois do ar; aqui o publicado fica o mes. */
    if(c.archived ? (f==='publicado'&&t>=lim) : (f!=='publicado'||t>=lim)) por[f].push(c);
  });
  const ord=(a,b)=>(momentoPub(a)||Infinity)-(momentoPub(b)||Infinity)||a.createdAt-b.createdAt;
  Object.keys(por).forEach(k=>por[k].sort(ord)); por.publicado.reverse();
  box.innerHTML=`<div class="pr-abas" role="group" aria-label="Fase">${FASES.map(f=>
      `<button data-fase="${f.key}" aria-pressed="${faseAberta===f.key}">${f.label} <span>${por[f.key].length}</span></button>`).join('')}</div>
    <div class="pr-fases">${FASES.map(f=>`<section data-solta="${f.key}" class="${faseAberta===f.key?'on':''}"><h3>${f.label} <span>${por[f.key].length}</span></h3>
      <p>${f.dica}</p><div>${por[f.key].map(prodCardHtml).join('')||'<i>Nada nesta fase.</i>'}</div></section>`).join('')}</div>
    ${por.recusado.length?`<details class="pr-rec"><summary>Recusados (${por.recusado.length})</summary><div>${por.recusado.map(prodCardHtml).join('')}</div></details>`:''}`;
}

/* ---------- FICHA ---------- */
let fichaId=null;
function abreFicha(id){
  const c=cards.find(x=>x.id===id); if(!c) return;
  fichaId=id;
  const f=faseDe(c), av=avisoCorretor(c), ok=c.aprov&&c.aprov.pub||{}, t=momentoPub(c);
  const fase=f==='recusado'?'Recusado':FASES.find(x=>x.key===f).label;
  let okTxt='Ainda não';
  if(okCentral(c)) okTxt='Sim, em '+fmtQuando(ok.breno.at);
  else if(ok.recusa) okTxt='Recusado em '+fmtQuando(ok.recusa.at)+(ok.recusa.motivo?': '+ok.recusa.motivo:'');
  else if(ok.breno&&ok.breno.at) okTxt=mudouDepoisDoOk(c)?'O conteúdo mudou depois do OK':'Registrado em '+fmtQuando(ok.breno.at)+', fora desta tela';
  const ped=(c.ajustes||[]).filter(x=>x.gate==='pub'&&!x.resolvidoEm).pop();
  const linhas=[['Fase',fase],['Quando',quandoTxt(t)],['Redes',redesTxt(c)],['Quem fez',autorDe(c)||'Não informado'],
    ['Corretor',c.corretor||'Nenhum'],...(c.corretor?[['Aviso ao corretor',av.txt]]:[]),
    ['Créditos gastos',c.creditos==null?'Não informado':String(c.creditos).replace('.',',')],['OK do Breno',okTxt]];
  document.getElementById('fichaTitulo').textContent=c.title;
  document.getElementById('fichaCorpo').innerHTML=`${ped?`<p class="dc-aviso">Ajuste pedido: ${esc(ped.texto)}</p>`:''}
    ${midiasHtml(c)}
    <dl class="fi">${linhas.map(l=>`<div><dt>${l[0]}</dt><dd>${esc(l[1])}</dd></div>`).join('')}</dl>
    <h4>Legenda e hashtags</h4>${legendaHtml(c,true)}
    <h4>Conferência das regras</h4>${regrasHtml(c,true)}
    ${c.obs?`<details class="pv-leg"><summary>Observações do card<span>histórico em texto</span></summary><div>${esc(c.obs)}</div></details>`:''}
    <div class="dc-mais">${linkMetricool(c)}</div>
    ${f==='aguardando'?botoesDecisao({tipo:'post',id:c.id},c.title):''}
    ${f==='entrada'&&c.stage<S_GRAV&&!gateCompleto(c,'pauta')?`<h4>Pauta, antes de gravar</h4>${botoesDecisao({tipo:'pauta',id:c.id},c.title)}`:''}
    ${f==='recusado'?`<div class="dc-acoes"><button class="dc-aj" data-dc="reabrir|post|${esc(c.id)}">Voltar para a fila</button></div>`:''}`;
  document.getElementById('fichaMover').innerHTML='<option value="">Mover para…</option>'+
    FASES.filter(x=>x.key!==f).map(x=>`<option value="${x.key}">${x.label}</option>`).join('');
  document.getElementById('fichaArquivar').textContent=c.archived?'Tirar do arquivo':'Arquivar';
  document.getElementById('overlayFicha').classList.add('open');
}
function fechaFicha(){
  fichaId=null;
  document.getElementById('overlayFicha').classList.remove('open');
  document.getElementById('fichaCorpo').innerHTML='';   // para o video parar
}

/* ---------- MOVER DE FASE ----------
   Arrastando a coluna ou pelo "Mover para" da ficha. Onde a fase depende do OK
   do Breno, mover abre a decisao em vez de pular por cima dela. */
const CAMPOS_MOV=['fase','stage','agendadoAt','gravadoAt','dataEntrega','entregueAt','postadoAt','deliveryStatus','deliveryDays','aprov','ajustes'];
const fotoMov=c=>JSON.parse(JSON.stringify(Object.fromEntries(CAMPOS_MOV.map(k=>[k,c[k]===undefined?null:c[k]]))));
async function gravaMov(c,antes){
  if(!cloud){ persistLocal(); return true; }
  const r=cardToRow(c), v={fase:c.fase||null};
  ['stage','agendado_at','gravado_at','data_entrega','entregue_at','postado_at','delivery_status','delivery_days','aprov','ajustes'].forEach(k=>v[k]=r[k]);
  const {data,error}=await sb.from('cards').update(v).eq('id',c.id).select('id');
  if(!error&&data&&data.length){ flashSaving(); return true; }
  console.error('mover card',error); Object.assign(c,antes); return false;
}
async function moveFase(id,alvo){
  const c=cards.find(x=>x.id===id); if(!c) return;
  const f=faseDe(c), ok=estadoOk(c);
  if(f===alvo) return;
  if(f==='publicado') return toast('Este post já foi ao ar.');
  if(f==='recusado') return alvo==='aguardando'?decide('reabrir','post',id):toast('Post recusado. Volte ele para Aguardando aprovação primeiro.');
  if((alvo==='agendado'||alvo==='publicado')&&ok!=='aprovado'){ toast('Precisa do seu OK. Confira e aprove aqui.'); return abreFicha(id); }
  if((f==='aguardando'||f==='agendado')&&(alvo==='entrada'||alvo==='producao')){ fechaFicha(); return abreDecisao('ajuste','post',id); }
  if(f==='agendado'&&alvo==='aguardando') return toast('Este post já tem o seu OK.');
  if(alvo==='entrada'&&ok==='ajuste') return toast('Há um ajuste pedido, então ele fica em produção.');
  if(alvo!=='entrada'&&c.stage<S_GRAV&&!gateCompleto(c,'pauta')){ toast('Falta aprovar a pauta antes de gravar.'); return abreFicha(id); }
  const antes=fotoMov(c);
  if(alvo==='entrada'&&c.stage>S_GRAV) enterStage(c,S_GRAV);
  if(alvo==='producao'&&c.stage<S_GRAV) enterStage(c,S_GRAV);
  if(alvo==='aguardando'){
    if(c.stage<S_ENTR) enterStage(c,S_ENTR);
    (c.ajustes||[]).forEach(a=>{ if(a.gate==='pub'&&!a.resolvidoEm) a.resolvidoEm=Date.now(); });
  }
  if(alvo==='publicado') enterStage(c,S_POST);
  c.fase=alvo; faseAberta=alvo; fechaFicha(); render();
  if(!await gravaMov(c,antes)){ render(); return toast('Não salvou. Confira a internet e tente de novo.'); }
  mostraDesfazer(FASES.find(x=>x.key===alvo).label+': '+c.title,async()=>{
    const atual=cards.find(x=>x.id===id)||c, depois=fotoMov(atual);
    Object.assign(atual,antes); render();
    if(!await gravaMov(atual,depois)){ render(); toast('Não consegui desfazer. Tente de novo.'); }
  });
}

/* ---------- DECIDIR ---------- */
let decCtx=null, desfazCtx=null, desfazTimer=null;
/* Grava so a decisao, nunca a linha inteira, para nao passar por cima do que o
   Mac Mini escreveu no meio tempo. Se o banco recusar, a tela volta atras. */
async function gravaCard(c,antes){
  if(!cloud){ persistLocal(); return true; }
  const {data,error}=await sb.from('cards').update({aprov:c.aprov,ajustes:c.ajustes}).eq('id',c.id).select('id');
  if(!error&&data&&data.length){ flashSaving(); return true; }
  console.error('gravar decisão',error);
  Object.assign(c,antes); return false;
}
async function gravaDecisao(d,antes){
  if(!cloud) return true;
  const {data,error}=await sb.from('decisoes').update({status:d.status,resposta:d.resposta,decidido_em:d.decidido_em,decidido_por:d.decidido_por})
    .eq('id',d.id).select('id');
  if(!error&&data&&data.length){ flashSaving(); return true; }
  console.error('gravar decisão',error);
  Object.assign(d,antes); return false;
}
async function decide(acao,tipo,id,texto){
  if(!aprovacoesPersistem()){ toast('O banco ainda não guarda aprovações.'); return; }
  let alvo,antes,grava,nome;
  if(tipo==='d'){
    alvo=decisoes.find(x=>x.id===id); if(!alvo) return;
    antes={status:alvo.status,resposta:alvo.resposta,decidido_em:alvo.decidido_em,decidido_por:alvo.decidido_por};
    Object.assign(alvo,{status:{aprovar:'aprovado',ajuste:'ajuste',recusar:'recusado'}[acao],resposta:texto||'',
      decidido_em:new Date().toISOString(),decidido_por:'breno'});
    grava=gravaDecisao; nome=alvo.titulo;
  }else{
    alvo=cards.find(x=>x.id===id); if(!alvo) return;
    antes=JSON.parse(JSON.stringify({aprov:alvo.aprov||{},ajustes:alvo.ajustes||[]}));
    const gk=tipo==='pauta'?'pauta':'pub', a=aprovDe(alvo,gk);
    if(acao==='aprovar'){
      carimbaOk(alvo,gk,'breno');
      if(gateCompleto(alvo,gk)) (alvo.ajustes||[]).forEach(x=>{ if(x.gate===gk&&!x.resolvidoEm) x.resolvidoEm=Date.now(); });
    }else if(acao==='ajuste') pedeAjuste(alvo,gk,'breno',texto);
    else if(acao==='recusar'){ delete a.breno; a.recusa={at:Date.now(),por:'breno',motivo:texto||''}; }
    else if(acao==='reabrir') delete a.recusa;
    grava=gravaCard; nome=alvo.title;
  }
  fechaFicha(); render();
  if(!await grava(alvo,antes)){ render(); toast('Não salvou. Confira a internet e tente de novo.'); return; }
  mostraDesfazer({aprovar:'Aprovado',ajuste:'Ajuste pedido',recusar:'Recusado',reabrir:'De volta à fila'}[acao]+': '+nome,async()=>{
    const depois=JSON.parse(JSON.stringify(Object.fromEntries(Object.keys(antes).map(k=>[k,alvo[k]]))));
    /* O realtime pode ter trocado o objeto; desfaz no que esta na tela agora. */
    const atual=(tipo==='d'?decisoes:cards).find(x=>x.id===id)||alvo;
    Object.assign(atual,JSON.parse(JSON.stringify(antes))); render();
    if(!await grava(atual,depois)){ render(); toast('Não consegui desfazer. Tente de novo.'); }
  });
}
/* Carimbo unico do OK, usado tambem pela janela do card. */
function carimbaOk(c,gk,pessoa){
  const a=aprovDe(c,gk);
  delete a.recusa;
  a[pessoa]={at:Date.now()};
  if(gk==='pub'&&pessoa==='breno') Object.assign(a.breno,{via:'central',visto:conteudoVisto(c)});
}
function mostraDesfazer(txt,fn){
  desfazCtx=fn;
  const b=document.getElementById('desfazer');
  b.querySelector('span').textContent=txt; b.classList.add('on');
  clearTimeout(desfazTimer); desfazTimer=setTimeout(()=>{b.classList.remove('on');desfazCtx=null;},9000);
}
function abreDecisao(acao,tipo,id){
  const x=tipo==='d'?decisoes.find(d=>d.id===id):cards.find(c=>c.id===id); if(!x) return;
  decCtx={acao,tipo,id};
  const rec=acao==='recusar', t=document.getElementById('dcTexto');
  document.getElementById('dcTitulo').textContent=rec?'Recusar':'Pedir ajuste';
  document.getElementById('dcLabel').textContent=(rec?'Por quê? (opcional)':'O que precisa mudar')+' · '+(x.title||x.titulo);
  t.value=''; t.style.borderColor='';
  t.placeholder=rec?'Ajuda a não repetir o erro no próximo.':'Ex.: trocar a foto da capa pela da piscina.';
  document.getElementById('dcNota').textContent=tipo!=='d'&&noMetricool(x)
    ?'Este post já está no Metricool. Sua resposta fica no card, mas não tira o post de lá: isso é feito pelo Claude, pelo Mac Mini ou por você.':'';
  const b=document.getElementById('dcSalvar'); b.textContent=rec?'Recusar':'Enviar pedido'; b.classList.toggle('perigo',rec);
  document.getElementById('overlayDecide').classList.add('open'); t.focus();
}
function fechaDecisao(){ decCtx=null; document.getElementById('overlayDecide').classList.remove('open'); }

/* ---------- NUVEM ---------- */
async function carregaSistema(){
  if(PREVIA){ temSistema=true; return; }
  if(!cloud){ temSistema=true; return; }
  const r1=await sb.from('cards').select('fase,autor,creditos,previa,regras,aviso_corretor').limit(1);
  const r2=await sb.from('decisoes').select('*').order('criado_em',{ascending:false}).limit(300);
  const r3=await sb.from('cap_itens').select('*').order('data',{ascending:false}).limit(1000);
  temSistema=!r1.error&&!r2.error&&!r3.error;
  capItens=r3.data||[];
  if(!r3.error) ouveTabela('cap_itens',()=>capItens,l=>{capItens=l;});
  decisoes=r2.data||[];
  if(r2.error) return;
  ouveTabela('decisoes',()=>decisoes,l=>{decisoes=l;});
}
function ouveTabela(tabela,le,poe){
  sb.channel(tabela+'-sync').on('postgres_changes',{event:'*',schema:'public',table:tabela},p=>{
    const id=(p.new&&p.new.id)||(p.old&&p.old.id), l=le().filter(d=>d.id!==id);
    if(p.eventType!=='DELETE') l.unshift(p.new);
    poe(l); render();
  }).subscribe();
}
/* Completa a previa com o arquivo local previa-dados.json, que fica fora do
   git: midias, legendas e redes lidas do Metricool. Sem ele, segue sem. */
async function enriquecePrevia(){
  try{
    const r=await fetch('previa-dados.json',{cache:'no-store'}); if(!r.ok) return;
    const x=await r.json();
    cards.forEach(c=>{ if(x.cards&&x.cards[c.id]) Object.assign(c,x.cards[c.id]); });
    decisoes=x.decisoes||[]; capItens=x.cap||[]; previaPlano(x.plano);
  }catch(e){ console.warn('prévia sem dados extras',e); }
}

/* ---------- EVENTOS ---------- */
function ligaSistema(){
  document.addEventListener('click',e=>{
    const el=e.target.closest&&e.target.closest('[data-dc],[data-ficha],[data-fase]'); if(!el) return;
    if(el.dataset.ficha) return abreFicha(el.dataset.ficha);
    if(el.dataset.fase){ faseAberta=el.dataset.fase; return render(); }
    const [acao,tipo,id]=el.dataset.dc.split('|');
    if(acao==='ajuste'||acao==='recusar') abreDecisao(acao,tipo,id); else decide(acao,tipo,id);
  });
  const $=id=>document.getElementById(id);
  document.addEventListener('dragstart',e=>{
    const el=e.target.closest&&e.target.closest('[data-arrasta]'); if(!el) return;
    e.dataTransfer.setData('text/plain',el.dataset.arrasta); e.dataTransfer.effectAllowed='move'; el.classList.add('vai');
  });
  const limpa=()=>document.querySelectorAll('.solta,.vai').forEach(x=>x.classList.remove('solta','vai'));
  document.addEventListener('dragend',limpa);
  document.addEventListener('dragover',e=>{
    const s=e.target.closest&&e.target.closest('[data-solta]'); if(!s) return;
    e.preventDefault(); document.querySelectorAll('.solta').forEach(x=>{if(x!==s)x.classList.remove('solta');}); s.classList.add('solta');
  });
  document.addEventListener('drop',e=>{
    const s=e.target.closest&&e.target.closest('[data-solta]'); if(!s) return;
    e.preventDefault(); limpa(); moveFase(e.dataTransfer.getData('text/plain'),s.dataset.solta);
  });
  $('fichaMover').addEventListener('change',e=>{ const v=e.target.value; if(v) moveFase(fichaId,v); e.target.value=''; });
  $('fichaArquivar').addEventListener('click',()=>{
    const c=cards.find(x=>x.id===fichaId); if(!c) return;
    c.archived=!c.archived; c.autoArchiveOptOut=!c.archived; fechaFicha(); syncCard(c); render();
    toast(c.archived?'Arquivado. Está em Arquivados.':'De volta a Produções.');
  });
  ligaCap();
  $('fichaFecha').addEventListener('click',fechaFicha);
  $('fichaEditar').addEventListener('click',()=>{ const c=cards.find(x=>x.id===fichaId); fechaFicha(); if(c) openCardModal(c); });
  $('dcFecha').addEventListener('click',fechaDecisao);
  $('dcCancela').addEventListener('click',fechaDecisao);
  $('dcSalvar').addEventListener('click',()=>{
    const t=$('dcTexto'); if(!decCtx) return;
    if(decCtx.acao==='ajuste'&&!t.value.trim()){ t.focus(); t.style.borderColor='var(--vermelho)'; return; }
    const x=decCtx; fechaDecisao(); decide(x.acao,x.tipo,x.id,t.value.trim());
  });
  $('desfazer').querySelector('button').addEventListener('click',()=>{
    const f=desfazCtx; desfazCtx=null; $('desfazer').classList.remove('on'); if(f) f();
  });
  ['overlayFicha','overlayDecide'].forEach(id=>$(id).addEventListener('click',e=>{
    if(e.target.id===id) (id==='overlayFicha'?fechaFicha:fechaDecisao)(); }));
  $('previaNota').style.display=PREVIA?'block':'none';
}
