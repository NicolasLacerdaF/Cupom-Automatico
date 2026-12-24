// Todas as ações ocorrem no painel local. A loja é aberta com um link comum em outra aba.
window.couponBatch = (() => {
  const field=$('batch-input'), target=$('batch-result');
  let revision=0, returnTask=null;

  function select(batch){
    $('generate').hidden=$('result').hidden=batch;
    $('assisted').hidden=!batch;
    $('individual').setAttribute('aria-pressed',String(!batch));
    $('with-browser').setAttribute('aria-pressed',String(batch));
    returnTask=null;
    const hash=batch?'#sem-api':'#gerador';
    if(location.hash!==hash) location.hash=hash;
    if(batch)field.focus();else $('url').focus();
  }
  function error(message=''){
    $('batch-error').hidden=!message;
    $('batch-error').textContent=message;
  }
  function reset(){
    revision++;
    returnTask=null;
    field.value='';
    target.replaceChildren();
    $('prepare-button').disabled=false;
    error();
  }
  function queue(){
    const menu=$('queue');
    menu.replaceChildren();
    if(!data?.events)return;
    for(const store of ['shopee','ml']){
      const seen=new Set(data.saved.map(entry=>entry.product));
      const products=[];
      for(const row of data.events){
        if(row.store!==store || !row.product || row.type!=='pendente' || seen.has(row.product))continue;
        seen.add(row.product);
        products.push(row.product);
        if(products.length===5)break;
      }
      if(products.length){
        menu.append(action('Pendentes · '+stores[store][0]+' ('+products.length+')',()=>prepare(products.join('\n')),'sub'));
      }
    }
    menu.hidden=!menu.childElementCount;
  }

  // Uma leitura opcional por clique, apenas ao voltar a este formulário. Sem monitoramento contínuo.
  function returned(){
    const task=returnTask;
    if(!task || document.hidden || !document.hasFocus())return;
    returnTask=null;
    if(Date.now()<task.until && task.valid())task.run();
  }
  window.addEventListener('focus',returned);
  document.addEventListener('visibilitychange',returned);
  window.addEventListener('hashchange',()=>{returnTask=null;});

  function panel(parent,store,items,afterSave){
    const missing=items.filter(row=>!row.url);
    const existing=items.filter(row=>row.url);
    if(existing.length){
      const saved=el('div','','existing');
      saved.append(el('strong',existing.length===1?'Uma indicação já disponível':existing.length+' indicações disponíveis'));
      for(const item of existing){
        const line=el('div','','ready-row');
        const info=el('div');
        info.append(el('small',item.product),el('p',item.url));
        line.append(info,action('Copiar',()=>copy(item.url),'sub'));
        saved.append(line);
      }
      if(!missing.length && existing.length>1)
        saved.append(action('Copiar todos na ordem',()=>copy(items.map(i=>i.url).join('\n')),'primary'));
      parent.append(saved);
    }
    if(!missing.length)return;
    const single=missing.length===1;
    const productList=missing.map(row=>row.product).join('\n');
    const form=el('form','','manual browser-form');
    const intro=el('p',single?'Copie o produto e abra o gerador usando o perfil em que você já está conectado.':
      'Só os '+missing.length+' produtos sem indicação vão para a área de transferência.');
    const originals=el('div',productList,'originals');
    const actions=el('div','','inline');
    const go=anchor('Copiar e abrir '+stores[store][0]+' ↗',portal(store),'primary open-portal');
    actions.append(go,action('Só copiar',()=>copy(productList),'plain'));
    const explain=el('small','Na outra aba, cole com Ctrl+V, gere '+(single?'a indicação e copie o resultado.':'as indicações e copie os resultados na ordem acima.'));
    const option=el('label','','check read-once');
    const autor=el('input');
    autor.type='checkbox';
    option.append(autor,document.createTextNode('Ao voltar, ler a área de transferência uma vez para importar os links (até 3 min).'));
    const note=el('p','','transfer-note');
    note.setAttribute('role','status');
    function say(message){note.textContent=message;}
    const boxes=[];
    const confirm=el('input');
    confirm.type='checkbox';confirm.required=true;
    const changed=()=>{confirm.checked=false;};
    function fill(raw){
      const lines=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      const valid=store==='shopee' ? /^https:\/\/(?:s\.shopee\.com\.br|br\.shp\.ee|shope\.ee)\/[\w-]+\/?(?:[?#]\S*)?$/i :
        /^https:\/\/(?:meli\.la\/|(?:www\.)?mercadolivre\.com(?:\.br)?\/sec\/)[\w-]+\/?(?:[?#]\S*)?$/i;
      if(lines.length!==boxes.length || lines.some(url=>url.length>4096 || !valid.test(url)) || new Set(lines).size!==lines.length){
        say('Copie '+boxes.length+(single?' link curto oficial da loja.':' links curtos diferentes da loja, um por linha. Confira a ordem.'));
        return;
      }
      boxes.forEach((box,i)=>box.value=lines[i]);
      changed();
      say('Confira se cada indicação corresponde ao produto exibido antes de salvar.');
    }
    async function readOnce(){
      const previous=boxes.map(box=>box.value);
      try {
        const text=await navigator.clipboard.readText();
        if(form.isConnected && boxes.every((box,i)=>box.value===previous[i]))fill(text);
      } catch { say('O navegador não liberou a leitura. Cole manualmente com Ctrl+V.'); }
    }
    go.addEventListener('click',()=>{
      returnTask=null;
      if(autor.checked && boxes.every(box=>!box.value)) {
        returnTask={until:Date.now()+180000,valid:()=>form.isConnected && autor.checked &&
          !$('gerador').hidden && !form.closest('[hidden]') && boxes.every(box=>!box.value),run:readOnce};
      }
      try {
        navigator.clipboard.writeText(productList).then(()=>say('Produto'+(single?' copiado.':'s copiados.')+' Cole no gerador da loja com Ctrl+V.'),
          ()=>say('Não foi possível copiar. Selecione o endereço acima ou clique em Só copiar.'));
      }catch{say('Use Só copiar antes de colar na loja.');}
    });
    form.append(intro,originals,actions,explain,option);
    const returnRow=el('div','','row return-row');
    returnRow.append(el('strong',single?'Link de afiliado':'Links de afiliado'),
      action(single?'Importar link':'Importar todos',()=>{returnTask=null;readOnce();},'sub'));
    form.append(returnRow,note);
    missing.forEach((row,index)=>{
      const label=el('label',single?'Link curto emitido pela loja':(index+1)+'. '+row.product,'pair');
      const input=el('input');
      input.type='url';input.placeholder='https://…';input.maxLength=4096;
      input.required=true;input.autocomplete='off';input.spellcheck=false;
      input.addEventListener('input',()=>{returnTask=null;changed();say('');});
      input.addEventListener('paste',e=>{
        const text=e.clipboardData?.getData('text/plain')?.trim();
        if(text?.includes('\n')){e.preventDefault();fill(text);}
      });
      boxes.push(input);
      label.append(input);
      form.append(label);
    });
    const agreement=el('label','','check');
    agreement.append(confirm,document.createTextNode(single?'Conferi que o link é da minha conta e deste produto.':'Conferi a conta, os produtos e a ordem de todas as indicações.'));
    const button=el('button',single?'Salvar para este produto':'Salvar indicações','primary');
    form.append(agreement,button);
    if(store==='ml')form.append(el('small','Mercado Livre · copie a indicação no PC para compartilhar manualmente.'));
    form.onsubmit=async e=>{
      e.preventDefault();
      if(button.disabled || !confirm.checked)return;
      const rows=missing.map((item,i)=>({product:item.product,url:boxes[i].value.trim()}));
      button.disabled=true;
      returnTask=null;
      try{
        const state=await api('batch/save',{rows,confirmed:true});
        paint(state);
        if(form.isConnected)afterSave();
        toast(single?'Indicação salva.':'Indicações salvas.');
      }catch(err){say(err.message);}
      finally{button.disabled=false;}
    };
    parent.append(form);
  }

  async function submit(){
    if(!data?.powered)return;
    const ticket=++revision;
    target.replaceChildren();
    error();
    $('prepare-button').disabled=true;
    try{
      const result=await api('batch/prepare',{text:field.value});
      if(ticket!==revision)return;
      target.append(accountName(result.store));
      panel(target,result.store,result.items,submit);
    }catch(err){if(ticket===revision)error(err.message);}
    finally{if(ticket===revision)$('prepare-button').disabled=false;}
  }
  function prepare(text){
    if(field.value.trim() && field.value.trim()!==text && !confirm('Trocar a lista atual de produtos?'))return;
    select(true);
    field.value=text;
    submit();
  }
  $('individual').onclick=()=>select(false);
  $('with-browser').onclick=$('browser-shortcut').onclick=()=>select(true);
  $('erase-batch').onclick=()=>{reset();field.focus();};
  $('prepare').onsubmit=e=>{e.preventDefault();submit();};
  field.oninput=()=>{
    revision++;
    target.replaceChildren();
    returnTask=null;
    $('prepare-button').disabled=false;
    error();
  };
  const single=(parent,result)=>panel(parent,result.store,[result],()=>$('generate').requestSubmit());
  if(data?.events)queue();
  function syncMode() {
    if(location.hash==='#sem-api' && $('assisted').hidden)select(true);
    else if(location.hash==='#gerador' && $('generate').hidden)select(false);
  }
  window.addEventListener('hashchange',syncMode);
  syncMode();
  return {select,reset,prepare,single,queue};
})();
