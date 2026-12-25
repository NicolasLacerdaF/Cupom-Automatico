import express from 'express';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createWhatsApp } from './whatsapp.js';
import { createBot } from './bot.js';
import { loadVault, saveVault } from './vault.js';
import { convert, validateManual, shopeeReady } from './link.js';
import { tiktokReady } from './tiktok.js';
import { resolveMagaluStore } from './magalu.js';
import { readData, updateConfig, writeData, InputError } from './settings.js';
import { prepareBatch, mergeBatch } from './lotes.js';

const root = import.meta.dirname;
const credentials = {
  shopee:['SHOPEE_APP_ID','SHOPEE_SECRET'],
  tiktok:['TIKTOK_APP_KEY','TIKTOK_APP_SECRET','TIKTOK_ACCESS_TOKEN','TIKTOK_CAMPAIGN_ID']
};

export function createApp({dir=path.join(root,'data'), request=fetch, connect=createWhatsApp,
  onExit=()=>{}, environment=process.env}={}) {
  const files = readData(dir);
  let {config, saved} = files;
  let vault = {}, warning = '', history = [], running = 0;
  let powered=true, changing=false;
  let cycle=new AbortController();
  const inactive=()=>({ok:true,powered:false});
  const paused=res=>res.status(503).json({ok:false,powered:false,detail:'O aplicativo está desligado.'});
  // Cada sessão ligada tem um sinal próprio. Um pedido antigo nunca atravessa um desligamento.
  function sessionRequest() {
    const current=cycle.signal;
    return (url,options={})=>{
      current.throwIfAborted();
      const signal=options.signal?AbortSignal.any([current,options.signal]):current;
      return request(url,{...options,signal});
    };
  }
  try { vault = loadVault(dir); } catch (error) { warning = error.message; }
  function keys() {
    const env = {...vault};
    for (const list of Object.values(credentials)) {
      for (const name of list) if (environment[name]) env[name] = environment[name];
    }
    return env;
  }

  // Histórico limitado à memória do processo, sem identificar contatos.
  function record(type, result, channel='WhatsApp') {
    if (!powered) return;
    history.unshift({ at:Date.now(), type, channel, store:result.store, detail:result.detail,
      product:result.product, url:result.ok ? result.url : undefined, source:result.source });
    if (history.length>40) history.length=40;
  }
  async function generate(input,whatsapp=false,mode='auto') {
    if (running>=8) return {ok:false,code:'busy',detail:'Há várias consultas em andamento. Tente novamente em alguns segundos.'};
    running++;
    try { return await convert(input,config,{env:keys(),request:sessionRequest(),saved,whatsapp,mode}); }
    finally { running--; }
  }
  const bot = createBot({getConfig:()=>config,generate:text=>generate(text,true),record});
  const wa = connect(dir,bot);
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.use((req,res,next)=>{
    res.set({
      'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
      'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY'
    });
    const host = req.get('host'), origin = req.get('origin');
    const privateRoute = req.path.startsWith('/api/') || req.method!=='GET';
    if (!['localhost:'+req.socket.localPort,'127.0.0.1:'+req.socket.localPort].includes(host)
        || (privateRoute && ((origin && origin!=='http://'+host) || ['cross-site','same-site'].includes(req.get('sec-fetch-site')))))
      return res.status(403).json({ok:false,detail:'Acesse diretamente pelo endereço local.'});
    if (req.method==='POST' && !req.is('application/json'))
      return res.status(415).json({ok:false,detail:'Envie o corpo da requisição em JSON.'});
    next();
  });
  app.use(express.json({limit:'32kb'}));
  app.use(express.static(path.join(root,'public'),{etag:false,lastModified:false}));
  app.get('/licenca.txt', (_req, res) => {
    res.type('text/plain').sendFile(path.join(root, 'LICENSE.txt'), { lastModified: false });
  });
  const instance = /^[a-f0-9]{32}$/.test(environment.CUPOM_INSTANCE || '') ? environment.CUPOM_INSTANCE : undefined;
  app.get('/api/health',(_req,res)=>res.json({app:'cupom-automatico',version:2,instance}));
  function status() {
    if (!powered) return inactive();
    const env = keys();
    return {ok:true,powered:true,config,state:wa.status(),events:history,saved,warning,
      access:{shopee:shopeeReady(env),tiktok:tiktokReady(env)}};
  }
  app.get('/api/state', (req,res)=>{
    if (req.get('x-cupom')!=='2') return res.status(400).json({ok:false,detail:'Atualize a aba com Ctrl+F5.'});
    res.json(status());
  });
  function post(route, handler) {
    app.post('/api/'+route,async(req,res,next)=>{
      const control=route==='power' || route==='shutdown';
      const session=cycle;
      if (!control && (!powered || changing)) return paused(res);
      try {
        const body = req.body;
        if (!body || typeof body!=='object' || Array.isArray(body)) throw new InputError('Envie um objeto JSON.');
        const result = await handler(body);
        if (!control && (!powered || session!==cycle)) return paused(res);
        res.status(result?.ok===false?422:200).json(result || {ok:true});
      } catch (error) {
        if (!control && (!powered || session!==cycle)) return paused(res);
        next(error);
      }
    });
  }
  function saveConfig(patch) {
    const next = updateConfig(config,patch);
    writeData(files.configFile,next);
    config = next;
  }
  post('power',async body=>{
    if (typeof body.enabled!=='boolean') throw new InputError('Escolha ligar ou desligar.');
    if (changing) throw new InputError('Aguarde a mudança de estado.');
    if (powered===body.enabled) return status();
    changing=true;
    try {
      if (!body.enabled) {
        saveConfig({enabled:false,autoConnect:false});
        powered=false;
        cycle.abort();
        await wa.stop();
      } else {
        cycle=new AbortController();
        powered=true;
      }
      return status();
    } finally {changing=false;}
  });
  post('convert',async body=>{
    const before = config;
    const result = await generate(body.url ?? body.text,false,body.mode);
    if (before!==config) throw new InputError('A configuração mudou durante a conversão. Tente novamente.');
    if (result.store) record(result.ok?'gerado':result.code==='provider'?'erro':'pendente',result,'PC');
    return result;
  });
  post('config',patch=>{
    if (patch.enabled===true && wa.status().status!=='conectado')
      throw new InputError('Vincule seu WhatsApp antes de ativar o envio.');
    saveConfig(patch);
    return status();
  });
  post('validate-magalu',async body=>{
    try {
      const store = await resolveMagaluStore(body.store,sessionRequest());
      return {ok:true,store,detail:'Loja identificada pela API do Magalu.'};
    } catch (e) { throw new InputError(e.message); }
  });
  post('credentials',body=>{
    if (warning) throw new InputError(warning);
    if (!Object.hasOwn(credentials,body.store)) throw new InputError('Plataforma inválida.');
    const next = {...vault};
    for (const key of credentials[body.store]) {
      if (body.remove===true || (key==='TIKTOK_CAMPAIGN_ID' && !Object.hasOwn(body,key))) delete next[key];
      else {
        if (typeof body[key]!=='string' || body[key].length>8192) throw new InputError('Confira os campos de acesso.');
        next[key]=body[key].trim();
      }
    }
    if (body.remove!==true && !(body.store==='shopee'?shopeeReady(next):tiktokReady(next)))
      throw new InputError('Confira os campos exigidos pela API.');
    saveVault(dir,next);
    vault=next;
    config={...config};
    return status();
  });
  function saveList(next) {
    writeData(files.savedFile,next);
    saved=next;
    config={...config};
    return status();
  }
  post('batch/prepare',body=>({ok:true,...prepareBatch(body.text,saved)}));
  post('batch/save',body=>{
    if (body.confirmed!==true) throw new InputError('Confira a ordem e confirme as indicações antes de salvar.');
    const next=mergeBatch(body.rows,saved);
    const added=next.filter(item=>!saved.some(row=>row.key===item.key));
    saveList(next);
    for (const entry of added) record('gerado',{ok:true,...entry,source:'saved'},'PC');
    return status();
  });
  post('links',body=>{
    const item = validateManual(body.product,body.url);
    if (!item || body.confirmed!==true)
      throw new InputError('Confirme o produto e use um link de afiliado oficial da mesma loja.');
    if (saved.some(e=>e.url===item.url && e.key!==item.key))
      throw new InputError('Esse link já foi associado a outro produto.');
    const next = [item,...saved.filter(e=>e.key!==item.key)];
    if (next.length>500) throw new InputError('Você atingiu 500 links salvos. Remova um antes de prosseguir.');
    return saveList(next);
  });
  post('links/remove',body=>saveList(saved.filter(row=>row.key!==body.key)));
  post('whatsapp/start',async()=>{
    saveConfig({autoConnect:true});
    await wa.start();
    return status();
  });
  post('whatsapp/stop',async()=>{
    saveConfig({enabled:false,autoConnect:false});
    await wa.stop();
    return status();
  });
  post('clear-log',()=>{ history=[];return status(); });
  post('shutdown',()=>{setTimeout(onExit,150).unref();});
  app.use('/api',(_req,res)=>res.status(404).json({ok:false,detail:'Rota não encontrada.'}));
  app.use((err,_req,res,_next)=>{
    if (err instanceof InputError) return res.status(400).json({ok:false,detail:err.message});
    if (err.type==='entity.parse.failed' || err.type==='entity.too.large')
      return res.status(400).json({ok:false,detail:'JSON inválido ou grande demais.'});
    res.status(500).json({ok:false,detail:'Não foi possível concluir a operação local. Verifique a pasta de dados.'});
  });
  return {app,wa,init:async()=>{
    if (config.autoConnect && wa.paired()) await wa.start();
  }};
}

function launch() {
  const port = Number(process.env.PORTA || 3333);
  if (!Number.isInteger(port) || port<1 || port>65535) throw new Error('Porta inválida.');
  const address = 'http://127.0.0.1:'+port;
  let stopping=false;
  const dir = process.env.CUPOM_DATA_DIR;
  if (dir && !path.isAbsolute(dir)) throw new Error('Diretório de dados inválido.');
  const {app,wa,init}=createApp({onExit:shutdown,dir:dir || undefined});
  const server=app.listen(port,'127.0.0.1',async()=>{
    console.log('Cupom Automático • '+address+'\nO gerador funciona sem o WhatsApp.');
    await init();
    openPanel();
  });
  function openPanel() {
    if (process.env.ABRIR_NAVEGADOR!=='1' || process.platform!=='win32') return;
    const child=spawn('explorer.exe',[address],{detached:true,stdio:'ignore',windowsHide:true});
    child.on('error',()=>console.log('Abra o endereço no navegador.'));
    child.unref();
  }
  server.on('error',async err=>{
    if (err.code==='EADDRINUSE' && !process.env.CUPOM_INSTANCE) {
      try {
        const check = await fetch(address+'/api/health',{redirect:'error',signal:AbortSignal.timeout(1500)});
        const existing = await check.json();
        if (existing.app==='cupom-automatico' && existing.version===2) {
          console.log('O programa já está em execução. '+address);openPanel();return;
        }
      } catch {}
      console.error('A porta '+port+' já está ocupada. Feche a versão anterior ou altere PORTA.');
    } else console.error('Não foi possível iniciar o servidor local.');
    process.exitCode=1;
  });
  async function shutdown() {
    if (stopping) return;
    stopping=true;
    server.close();
    setTimeout(()=>process.exit(0),5000).unref();
    await wa.stop();
    process.exit(0);
  }
  process.once('SIGINT',shutdown);
  process.once('SIGTERM',shutdown);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url) {
  try { launch(); } catch {
    console.error('Não foi possível iniciar. Confira PORTA e os arquivos locais na pasta data. Os dados foram preservados.');
    process.exitCode=1;
  }
}
