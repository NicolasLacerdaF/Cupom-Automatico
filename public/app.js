'use strict';
const $ = id=>document.getElementById(id);
const stores = {
  amazon:['Amazon','a','https://associados.amazon.com.br/home/account/tag/manage'],
  magalu:['Magalu','m','https://ia.magalu.com.br/static/link.html'],
  shopee:['Shopee','S','https://affiliate.shopee.com.br/offer/custom_link'],
  tiktok:['TikTok Shop','♪','https://seller-br.tiktok.com/university/essay?knowledge_id=3901287218562833&lang=pt-BR'],
  ml:['Mercado Livre','ml','https://www.mercadolivre.com.br/afiliados/linkbuilder']
};
const icons={
  link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19',
  chat:'M21 11.6a9 9 0 0 1-13.4 8L3 21l1.3-4.7A9 9 0 1 1 21 11.6ZM8 10h8M8 14h5',
  history:'M3 5v5h5M3.4 10a9 9 0 1 1 1.5 7M12 7v5l3 2',
  store:'M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 13v7h14v-7M9 4v6m6-6v6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 2.8q-1 .5-1 2.2m0 3v.1',
  power:'M12 2v10M6 5a9 9 0 1 0 12 0',
  chevron:'m9 6 6 6-6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  paste:'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h4',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.1',
  pc:'M2 4h20v13H2zM12 17v4m-5 0h10',
  x:'m6 6 12 12M18 6 6 18',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  check:'m4 12 5 5L20 6'
};
const svg = name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=svg(el.dataset.icon);});
function el(tag,txt='',cls='') {
  const e=document.createElement(tag);
  e.textContent=txt;
  if(cls)e.className=cls;
  return e;
}
function action(txt,fn,cls='') {
  const b=el('button',txt,cls);
  b.type='button';
  b.addEventListener('click',fn);
  return b;
}
function anchor(label,href,cls='plain'){
  const a=el('a',label,cls);
  a.href=href;
  if(href.startsWith('https://')) { a.rel='noreferrer';a.target='_blank'; }
  return a;
}
let timer, data, loading=false, initialized=false, stopped=false, pending=0, lastList='', lastSummary='';
const toast = message=>{
  clearTimeout(timer);
  $('toast').textContent=message;
  $('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,4200);
};
async function api(name,body) {
  const options={headers:{'X-Cupom':'2'},signal:AbortSignal.timeout(25000)};
  if(body!==undefined) {
    options.method='POST';
    options.headers['Content-Type']='application/json';
    options.body=JSON.stringify(body);
  }
  let result, response;
  try {
    response=await fetch('/api/'+name,options);
    result=await response.json();
  } catch {throw new Error('Servidor local sem resposta. Confirme se o aplicativo está aberto.');}
  if(response.status===503 && result.powered===false)paint(result);
  if(!response.ok && !(name==='convert' && response.status===422))
    throw new Error(result.detail||'Não foi possível concluir a operação.');
  return result;
}
async function copy(text) {
  try {await navigator.clipboard.writeText(text);toast('Copiado para a área de transferência.');}
  catch {prompt('Selecione e copie com Ctrl+C',text);}
}
function route(){
  const id=['contas','whatsapp','historico'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'gerador';
  document.querySelectorAll('main>section').forEach(section=>section.hidden=section.id!==id);
  document.querySelectorAll('nav a').forEach(a=>{
    if(a.hash==='#'+id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
route();
function logo(key){return el('span',stores[key]?.[1]||'·','logo '+key);}
function accountName(key){
  const block=el('div','','account');
  block.append(logo(key),el('strong',stores[key][0]));
  return block;
}
function portal(key){
  const {magaluStore}=data.config;
  if(key==='magalu' && magaluStore)return 'https://ia.magalu.com.br/link?store='+encodeURIComponent(magaluStore);
  return stores[key][2];
}
function accounts(){
  const {config,access}=data;
  const sig=JSON.stringify([config.amazonTag,config.magaluStore,access]);
  if(sig===lastSummary)return;
  lastSummary=sig;
  const labels={
    amazon:config.amazonTag?'ID configurado':'Configurar ID',
    magalu:config.magaluStore?'Loja configurada':'Configurar loja',
    shopee:access.shopee?'API configurada':'Navegador',
    tiktok:access.tiktok?'API configurada':'Manual',ml:'Navegador'
  };
  $('summary').replaceChildren();
  $('portals').replaceChildren();
  for(const key in stores) {
    const a=anchor('','#contas','store-line');
    const tag=el('span',labels[key],'pill');
    if(labels[key].includes('configurad'))tag.classList.add('good');
    else if(labels[key].startsWith('Configurar'))tag.classList.add('pending');
    if(labels[key]==='Navegador') {
      a.href='#sem-api';
      a.onclick=()=>window.couponBatch.select(true);
    }
    a.append(accountName(key),tag);
    $('summary').append(a);
    const p=anchor('',portal(key),'store-line');
    p.append(accountName(key),el('span',key==='tiktok'?'Guia de criadores ↗':key==='amazon'?'Meus IDs ↗':'Gerador ↗','plain'));
    $('portals').append(p);
  }
  for(const form of document.querySelectorAll('[data-store]'))form.querySelector('.remove').hidden=!access[form.dataset.store];
}
function loadFields(cfg) {
  for(const id of ['amazonTag','magaluStore','delaySeconds','cooldownSeconds','maxPerHour','messageTemplate'])$(id).value=cfg[id];
  $('groupsEnabled').checked=cfg.groupsEnabled;
  $('requireCommand').value=cfg.requireCommand?'yes':'no';
}
function displayWhatsApp() {
  const {state:s,config:cfg}=data;
  const on=s.status==='conectado';
  const active=on && cfg.enabled;
  const pairing=['conectando','qr'].includes(s.status);
  $('bot-power').disabled=false;
  $('bot-power').classList.toggle('running',cfg.enabled);
  $('bot-power').setAttribute('aria-pressed',String(cfg.enabled));
  $('bot-power').querySelector('span').textContent=cfg.enabled?'Desligar bot':'Ligar bot';
  $('bot-power').title=cfg.enabled?'Pausar somente as respostas automáticas':on?'Ativar respostas do WhatsApp':'Abrir o vínculo do WhatsApp';
  $('wa-badge').textContent=active?'WhatsApp ativo':on?'WhatsApp pausado':pairing?'Vinculando WhatsApp':'WhatsApp desconectado';
  document.querySelector('.dot').classList.toggle('green',on);
  $('wa-title').textContent=on?'Vinculado a '+(s.number||'WhatsApp') :
    ({conectando:'Conectando…',qr:'Leia o QR Code',erro:'Verifique a conexão'})[s.status]||'WhatsApp desconectado';
  $('wa-description').textContent=s.detail || (on ? 'Desconectar mantém sua sessão salva no computador.' :
    pairing?'Use a câmera de Aparelhos conectados no WhatsApp do celular.':'Vincule o aparelho para receber pedidos de indicação.');
  $('connect').textContent=on?'Desconectar':pairing?'Cancelar':'Vincular aparelho';
  $('connect').classList.toggle('primary',!on&&!pairing);
  $('enabled').disabled=!on;
  $('enabled').checked=cfg.enabled && on;
  $('auto-state').textContent=active?'Ativas para pedidos de produtos':'Pausadas';
  if(s.qr && s.status==='qr'){
    if($('qr').getAttribute('src')!==s.qr)$('qr').src=s.qr;
    $('qr').hidden=false;
  }else{
    $('qr').hidden=true;
    $('qr').removeAttribute('src');
  }
}
function reuse(product){
  window.couponBatch?.select(false);
  $('mode').value='auto';
  $('url').value=product;
  edit();
  location.hash='gerador';
  $('url').focus();
}
function showList(target,list,saved=false){
  const node=$(target);
  node.replaceChildren();
  if(!list.length){
    const empty=el('div','','empty');
    empty.innerHTML=svg(saved?'link':'history');
    empty.append(el('span',saved?'Nenhuma indicação salva.':'Os próximos links processados aparecerão aqui.'));
    node.append(empty);
  }
  const types={gerado:'Gerado',enviado:'Enviado',erro:'Erro',ignorado:'Ignorado',pendente:'Revisar'};
  for(const row of list){
    const line=el('div','','event'),desc=el('div','','event-text');
    const meta=saved?'Salvo':row.channel+' · '+new Date(row.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+types[row.type];
    desc.append(el('strong',stores[row.store]?.[0]||'WhatsApp'),el('span',meta,'meta'));
    const text=el('p',row.url||row.detail);
    text.title=row.product||row.detail||'';
    desc.append(text);
    if(saved)desc.append(el('p',row.product));
    line.append(logo(row.store),desc);
    if(row.url)line.append(action('Copiar',()=>copy(row.url),'sub'));
    else if(row.product && ['ml','shopee'].includes(row.store))
      line.append(action('Preparar',()=>window.couponBatch.prepare(row.product),'sub'));
    else if(row.product)line.append(action('Revisar',()=>reuse(row.product),'sub'));
    if(saved)line.append(action('Remover',async()=>{
      if(confirm('Remover a indicação salva para este produto?')) await change('links/remove',{key:row.key},'Indicação removida.');
    },'plain'));
    node.append(line);
  }
}
function paint(value){
  const off=value.powered===false;
  const wasOff=data?.powered===false;
  data=value;
  $('offline').hidden=true;
  document.body.classList.toggle('standby',off);
  $('standby').hidden=!off;
  $('app-power').disabled=false;
  $('resume').disabled=false;
  $('app-power').querySelector('span').textContent=off?'Ligar app':'Desligar app';
  $('app-power').setAttribute('aria-pressed',String(!off));
  if(off){
    if(!wasOff){
      initialized=false;
      lastList=lastSummary='';
      $('qr').removeAttribute('src');
      $('qr').hidden=true;
      document.querySelectorAll('form').forEach(form=>form.reset());
      if($('guide').open)$('guide').close();
      $('warning').hidden=true;
      $('url').value='';
      edit();
      for(const id of ['recent','events','saved','summary','portals'])$(id).replaceChildren();
      window.couponBatch?.reset();
    }
    return;
  }
  if(wasOff){location.hash='gerador';window.couponBatch?.select(false);}
  $('warning').hidden=!value.warning;
  $('warning').textContent=value.warning||'';
  if(!initialized){loadFields(value.config);initialized=true;}
  $('submit').disabled=loading;
  accounts();displayWhatsApp();
  const list=JSON.stringify([value.events,value.saved]);
  if(list!==lastList) {
    lastList=list;
    showList('recent',value.events.slice(0,3));
    showList('events',value.events);
    showList('saved',value.saved,true);
    window.couponBatch?.queue();
  }
}
let version=0;
async function refresh(){
  if(pending || stopped)return;
  const ticket=++version;
  try {
    const value=await api('state');
    if(ticket===version && !stopped)paint(value);
  }catch{
    if(ticket!==version)return;
    $('offline').hidden=false;$('submit').disabled=true;$('enabled').disabled=true;$('qr').hidden=true;
    for(const id of ['bot-power','app-power','resume'])$(id).disabled=true;
    $('wa-badge').textContent='Servidor indisponível';
    document.querySelector('.dot').classList.remove('green');
  }
}
async function change(path,body,success) {
  pending++;version++;
  try {
    const state=await api(path,body);
    paint(state);
    if(success)toast(success);
    return true;
  }catch(e){toast(e.message);if(data?.state)displayWhatsApp();return false;}
  finally{pending--;}
}
let editId=0;
function edit(){
  editId++;
  $('clear').hidden=!$('url').value;
  $('paste').hidden=!$('clear').hidden;
  $('result').replaceChildren();
  $('url').placeholder=({amazon:'ASIN de 10 caracteres ou link da Amazon',magalu:'SKU ou link do Magalu'})[$('mode').value]||'https://www.loja.com.br/produto';
}
$('url').oninput=edit;
$('mode').onchange=edit;
$('clear').onclick=()=>{$('url').value='';edit();$('url').focus();};
$('paste').onclick=async()=>{
  try{$('url').value=(await navigator.clipboard.readText()).trim();edit();}
  catch{toast('Clique no campo e use Ctrl+V para colar.');}
  $('url').focus();
};
$('amazon-example').onclick=()=>reuse('https://www.amazon.com.br/dp/0747591059');
$('magalu-example').onclick=()=>reuse('https://www.magazineluiza.com.br/celular-samsung-galaxy-z-flip8-256gb-12gb-ram-preto-69-cam-dupla-50mp-o-flip-mais-leve-do-mundo/p/242092800/te/gaz8/');
function renderResult(result) {
  const area=$('result');
  area.replaceChildren();
  const title=el('div','','row');
  if(result.store)title.append(accountName(result.store));
  if(result.ok) {
    title.append(el('span',result.source==='saved'?'Link salvo':result.source==='tag'?'ID aplicado':'Gerado pela API','pill good'));
    const url=el('div',result.url,'url');
    const actions=el('div','','inline');
    actions.append(action('Copiar link',()=>copy(result.url),'primary'),action('Copiar mensagem',()=>copy(result.message)));
    const preview=el('details');
    preview.append(el('summary','Prévia da mensagem'),el('p',result.message,'preview'));
    area.append(title,url,actions,preview);
    if(result.store==='ml')area.append(el('small','Para uso manual. O aplicativo não envia links do Mercado Livre no WhatsApp.'));
    return;
  }
  if(result.store)area.append(title);
  if(result.code==='manual' && ['shopee','ml'].includes(result.store)){
    window.couponBatch.single(area,result);
    return;
  }
  area.append(el('p',result.detail,'note warning'));
  if(result.code==='setup')area.append(anchor('Configurar conta →','#contas'));
  if(!result.product || !['manual','setup','provider'].includes(result.code) || result.store==='amazon')return;
  const row=el('div','','inline');
  row.append(action('Copiar produto',()=>copy(result.product)),anchor(result.store==='tiktok'?'Guia do criador ↗':'Abrir gerador oficial ↗',portal(result.store)));
  area.append(row);
  if(result.storefront) area.append(anchor('Ver a vitrine da loja ↗',result.storefront,'small-link'));
  const form=el('form','','manual');
  const label=el('label','Link de afiliado emitido pela loja');
  const input=el('input');
  input.type='url';input.placeholder='https://…';input.required=true;input.maxLength=4096;
  label.append(input);
  const check=el('input');check.type='checkbox';check.required=true;
  const confirmLabel=el('label','','check');
  confirmLabel.append(check,document.createTextNode('Confirmei que este link é da minha conta e do mesmo produto. Um link curto não comprova o destino.'));
  form.append(label,confirmLabel,el('button','Salvar para este produto','primary'));
  form.onsubmit=async e=>{
    e.preventDefault();
    if(await change('links',{product:result.product,url:input.value.trim(),confirmed:check.checked},'Indicação salva.')){
      if(form.isConnected)$('generate').requestSubmit();
    }
  };
  area.append(form);
}
$('generate').onsubmit=async e=>{
  e.preventDefault();
  if(loading||!initialized)return;
  const current=editId;
  loading=true;
  $('submit').disabled=true;
  $('submit').textContent='Verificando produto…';
  $('result').replaceChildren();
  try{
    const result=await api('convert',{url:$('url').value.trim(),mode:$('mode').value});
    if(current===editId)renderResult(result);
  }catch(e){toast(e.message);}
  finally{
    loading=false;
    $('submit').innerHTML='Gerar link de afiliado'+svg('arrow');
    $('submit').disabled=false;
    refresh();
  }
};
$('accounts').onsubmit=async e=>{
  e.preventDefault();
  if(await change('config',{amazonTag:$('amazonTag').value,magaluStore:$('magaluStore').value},'Identificadores salvos.')){
    edit();$('amazonTag').value=data.config.amazonTag;$('magaluStore').value=data.config.magaluStore;
  }
};
$('verify').onclick=async()=>{
  const store=$('magaluStore').value.trim();
  $('verify').disabled=true;
  $('verification').textContent='Consultando o Magalu…';
  try{
    const result=await api('validate-magalu',{store});
    $('verification').textContent=result.detail;
    if(store===data.config.magaluStore)document.querySelector('#summary .magalu').parentElement.nextElementSibling.textContent='Loja localizada';
  } catch(e){$('verification').textContent=e.message;}
  finally{$('verify').disabled=false;}
};
document.querySelectorAll('form[data-store]').forEach(form=>{
  const store=form.dataset.store;
  form.onsubmit=async e=>{
    e.preventDefault();
    if(await change('credentials',{store,...Object.fromEntries(new FormData(form))},'Acesso salvo. Teste com um produto.')){
      form.reset();edit();
    }
  };
  form.querySelector('.remove').onclick=async()=>{
    if(confirm('Remover as credenciais locais desta plataforma?'))await change('credentials',{store,remove:true},'Acesso local removido.');
  };
});
$('bot').onsubmit=async e=>{
  e.preventDefault();
  const patch={requireCommand:$('requireCommand').value==='yes',groupsEnabled:$('groupsEnabled').checked,messageTemplate:$('messageTemplate').value};
  for(const id of ['delaySeconds','cooldownSeconds','maxPerHour'])patch[id]=Number($(id).value);
  if(await change('config',patch,'Preferências salvas.'))edit();
};
$('connect').onclick=async()=>{
  if(!data?.state)return;
  $('connect').disabled=true;
  const stop=['conectado','qr','conectando'].includes(data.state.status);
  await change('whatsapp/'+(stop?'stop':'start'),{});
  $('connect').disabled=false;
};
$('enabled').onchange=async()=>{
  const enabled=$('enabled').checked;
  if(enabled && !confirm('Ativar respostas automáticas? Use apenas em conversas com autorização para receber suas indicações.')){
    $('enabled').checked=false;return;
  }
  $('enabled').disabled=true;
  await change('config',{enabled},enabled?'Respostas ativadas.':'Respostas pausadas.');
};
$('bot-power').onclick=async()=>{
  if(!data?.state)return;
  if(data.config.enabled){
    $('bot-power').disabled=true;
    await change('config',{enabled:false},'Bot desligado. O gerador continua disponível.');
  }else if(data.state.status!=='conectado'){
    location.hash='whatsapp';
    if(!['qr','conectando'].includes(data.state.status))await $('connect').onclick();
    toast('Após conectar o WhatsApp, clique em Ligar bot para ativar as respostas.');
  }else{
    $('enabled').checked=true;
    await $('enabled').onchange();
  }
};
async function appPower(){
  if(!data)return;
  const enabled=data.powered===false;
  if(!enabled&&!confirm('Desligar o gerador e desconectar o WhatsApp? Seus links salvos serão mantidos.'))return;
  $('app-power').disabled=$('resume').disabled=true;
  if(!await change('power',{enabled},enabled?'Aplicativo ligado. Bot desligado.':'Aplicativo desligado.'))
    $('app-power').disabled=$('resume').disabled=false;
}
$('app-power').onclick=$('resume').onclick=appPower;
$('clear-history').onclick=()=>change('clear-log',{},'Atividade limpa.');
$('help').onclick=$('help-footer').onclick=()=>$('guide').showModal();
$('close-help').onclick=()=>$('guide').close();
$('exit').onclick=async()=>{
  if(!confirm('Encerrar o aplicativo local e parar as respostas do WhatsApp?'))return;
  try{
    await api('shutdown',{});
    stopped=true;
    document.body.replaceChildren(el('h2','Programa encerrado. Você já pode fechar esta aba.','end'));
  }catch(e){toast(e.message);}
};
async function poll(){
  await refresh();
  if(!stopped)setTimeout(poll,location.hash==='#whatsapp'?1700:5000);
}
poll();
