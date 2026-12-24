import { generateMagalu } from './magalu.js';
import { generateShopee } from './shopee.js';
import { generateTikTok, tiktokReady } from './tiktok.js';

export const stores = {
  amazon: 'Amazon', magalu: 'Magalu', shopee: 'Shopee', tiktok: 'TikTok Shop', ml: 'Mercado Livre'
};
const hosts = {
  amazon: ['amazon.com.br','www.amazon.com.br','m.amazon.com.br','amzn.to','a.co','link.amazon'],
  magalu: ['magazineluiza.com.br','www.magazineluiza.com.br','m.magazineluiza.com.br',
    'magazinevoce.com.br','www.magazinevoce.com.br','www.parceiromagalu.com.br','parceiromagalu.com.br','magalu.to','divulgador.magalu.com','magazineluiza.onelink.me'],
  shopee: ['shopee.com.br','www.shopee.com.br','m.shopee.com.br','s.shopee.com.br','shope.ee','br.shp.ee'],
  tiktok: ['tiktok.com','www.tiktok.com','shop.tiktok.com','vt.tiktok.com','vm.tiktok.com'],
  ml: ['mercadolivre.com.br','www.mercadolivre.com.br','produto.mercadolivre.com.br','mercadolivre.com','www.mercadolivre.com','meli.la']
};
const domains = new Map(Object.entries(hosts).flatMap(([k, list]) => list.map(h=>[h,k])));
const redirects = new Map([
  ['amzn.to', /^\/[\w-]+\/?$/], ['a.co', /^\/(?:d\/)?[\w-]+\/?$/], ['link.amazon', /^\/[\w-]+\/?$/],
  ['magalu.to', /^\/[\w-]+\/?$/], ['divulgador.magalu.com', /^\/[\w-]+\/?$/],
  ['s.shopee.com.br', /^\/[\w-]+\/?$/], ['shope.ee', /^\/[\w-]+\/?$/], ['br.shp.ee', /^\/[\w-]+\/?$/],
  ['vm.tiktok.com', /^\/[\w-]+\/?$/], ['vt.tiktok.com', /^\/[\w-]+\/?$/],
  ['www.tiktok.com', /^\/t\/[\w-]+\/?$/], ['meli.la', /^\/[\w-]+\/?$/],
  ['mercadolivre.com', /^\/sec\/[\w-]+\/?$/], ['www.mercadolivre.com', /^\/sec\/[\w-]+\/?$/],
  ['mercadolivre.com.br', /^\/sec\/[\w-]+\/?$/], ['www.mercadolivre.com.br', /^\/sec\/[\w-]+\/?$/]
]);
const short = u => redirects.get(u.hostname)?.test(u.pathname);
const failure = (code,detail,store,product) => ({ok:false,code,detail,store,product});
const invalid = () => failure('invalid','Cole o endereço de um produto de uma das cinco lojas.');
export const validTag = tag => typeof tag === 'string' && /^[\da-z][\da-z-]{0,60}-20$/i.test(tag);
export const shopeeReady = env => /^\d{1,32}$/.test(env.SHOPEE_APP_ID || '') && Boolean(env.SHOPEE_SECRET?.trim());

function parseUrl(text) {
  if (typeof text !== 'string' || text.length > 4096 || /[\s\\<>"\x00-\x1F]/.test(text)) return null;
  const u = URL.parse(text);
  if (!u || !['https:','http:'].includes(u.protocol) || u.port || u.username || u.password || !domains.has(u.hostname)) return null;
  u.protocol = 'https:';
  u.hash = '';
  return u;
}

export function extractLinks(text) {
  const links = [];
  for (const match of String(text || '').slice(0,16000).matchAll(/https?:\/\/[^\s<>"'\x60]+/gi)) {
    const u = parseUrl(match[0].replace(/[.,;:!?)\]}*]+$/, ''));
    if (u) links.push(u);
    if (links.length === 8) break;
  }
  return links;
}

function productOf(u) {
  const store = domains.get(u.hostname);
  if ((redirects.has(u.hostname) && !['www.tiktok.com','mercadolivre.com.br','www.mercadolivre.com.br'].includes(u.hostname)) ||
      u.hostname==='magazineluiza.onelink.me') return;
  const p = u.pathname;
  let m, id, product;
  if (store === 'amazon') {
    m = p.match(/^\/(?:[^/]+\/)?(?:dp|gp\/product|gp\/aw\/d|gp\/offer-listing|exec\/obidos\/ASIN)\/([a-z0-9]{10})(?:\/|$)/i);
    if (m) {
      id = m[1].toUpperCase();
      product = 'https://www.amazon.com.br/dp/'+id;
    }
  } else if (store === 'shopee') {
    m = p.match(/^\/product\/([1-9]\d{0,19})\/([1-9]\d{0,19})\/?$/i)
      || p.match(/^\/[^/]*-i\.([1-9]\d{0,19})\.([1-9]\d{0,19})\/?$/i);
    if (m) {
      id = m[1]+'/'+m[2];
      product = 'https://shopee.com.br/product/'+id;
    }
  } else if (store === 'magalu') {
    m = p.match(/^\/(?:[a-z0-9_%.-]+\/)?p\/([a-z0-9]{4,24})(?:\/[a-z0-9_-]+){0,3}\/?$/i);
    if (m) {
      id = m[1].toLowerCase();
      product = u.origin + p;
    }
  } else if (store === 'tiktok') {
    m = p.match(/^\/(?:view\/product|shop\/pdp(?:\/[^/]+)?|shop\/product)\/([1-9]\d{5,19})\/?$/i);
    if (m) {
      id = m[1];
      product = 'https://www.tiktok.com/view/product/'+id;
    }
  } else if (store === 'ml') {
    m = p.match(/^\/(?:[^/]+\/)?p\/MLB(\d{5,20})(?:\/|$)/i) || p.match(/^\/MLB-(\d{5,20})(?:-|\/|$)/i);
    if (m) {
      id = (p.toLowerCase().startsWith('/mlb-') ? 'item-' : 'catalogo-')+m[1];
      product = u.origin + p;
    }
  }
  return id && {store, id, product, key:store+':'+id};
}

export function productForBatch(raw) {
  const u = parseUrl(raw);
  if (!u || short(u) || attributed(u)) return null;
  const item = productOf(u);
  return item && ['shopee','ml'].includes(item.store) ? item : null;
}

function attributed(u) {
  const tagKeys = ['tag','associateid','ascsubtag','linkcode','promoter_id','affiliate_id','af_siteid',
    'af_sub_siteid','aff_id','chain_key','matt_tool','matt_word','matt_source','uls_trackid'];
  return [...u.searchParams.keys()].some(k=>tagKeys.includes(k.toLowerCase()))
    || /\/tag=[^/]+/i.test(u.pathname) || /^(?:www\.)?magazinevoce\.com\.br$/.test(u.hostname);
}

// Lê somente cabeçalhos de redirecionadores conhecidos. Nunca requisita o produto final.
async function expand(u, store, request) {
  const signal = AbortSignal.timeout(6000);
  for (let i = 0; i < 3 && short(u); i++) {
    const r = await request(u.href, {method:'HEAD', redirect:'manual',signal});
    const loc = r.headers.get('location');
    if (![301,302,303,307,308].includes(r.status) || !loc) return null;
    const next = parseUrl(new URL(loc,u).href);
    if (!next || domains.get(next.hostname)!==store || attributed(next)) return null;
    u = next;
  }
  return short(u) ? null : u;
}

export function validateManual(product, link) {
  const original = parseUrl(product);
  const info = original && productOf(original);
  const u = parseUrl(link);
  if (!info || attributed(original) || !['magalu','shopee','ml','tiktok'].includes(info.store)
      || !u || domains.get(u.hostname)!==info.store || !link.startsWith('https://') || link===product) return null;
  const sameItem = productOf(u)?.key === info.key;
  const oneLink = u.hostname==='magazineluiza.onelink.me' && /^\/589508454\/[\w-]+\/?$/.test(u.pathname);
  const marked = info.store==='tiktok' ? Boolean(u.searchParams.get('chain_key')) :
    info.store==='magalu' && /^[1-9]\d*$/.test(u.searchParams.get('promoter_id') || '');
  if (!short(u) && !oneLink && !(sameItem && marked)) return null;
  return { ...info, url:link };
}

export function buildMessage(store, url, cfg) {
  const body = (cfg.messageTemplate || 'Aqui está o produto na {loja}!\n{link}')
    .replaceAll('{loja}',stores[store]).replaceAll('{link}',()=>url);
  return body + (body.includes(url) ? '' : '\n'+url) + '\n\n#publi · ' +
    (store==='amazon' ? 'Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas.'
      : 'Posso receber comissão por compras feitas por este link.');
}

export async function convert(input, cfg, options = {}) {
  const {env = {}, request = fetch, saved = [], whatsapp = false, mode = 'auto'} = options;
  if (typeof input !== 'string') return invalid();
  let candidates;
  if (mode==='magalu' && /^[a-z0-9]{4,24}$/i.test(input.trim())) {
    candidates = [new URL('https://www.magazineluiza.com.br/p/'+input.trim())];
  } else if (mode==='amazon' && /^[a-z0-9]{10}$/i.test(input.trim())) {
    candidates = [new URL('https://www.amazon.com.br/dp/'+input.trim())];
  } else {
    const bare = !whatsapp && /^[\w.-]+\.[a-z]{2,}\/\S+$/i.test(input.trim());
    candidates = extractLinks(bare ? 'https://'+input.trim() : input);
  }
  let problem = invalid(), attempts = 0;
  for (let u of candidates) {
    const store = domains.get(u.hostname);
    if (mode !== 'auto' && mode !== store) {
      problem = failure('mismatch','Esse endereço não corresponde à loja escolhida.',store);
      continue;
    }
    if (attributed(u) || u.hostname==='magazineluiza.onelink.me' || saved.some(e=>e.url===u.href)) {
      problem = failure('attributed','Este link já contém uma indicação. Use o endereço direto do produto.',store);
      continue;
    }
    if (short(u)) {
      if (attempts++ >= 1 || store==='ml') {
        problem = failure('short','Use a URL completa do produto, sem encurtador.',store);
        continue;
      }
      u = await expand(u,store,request).catch(()=>null);
      if (!u) {
        problem = failure('short','Não foi possível confirmar o destino. Cole o link completo do produto, sem indicação prévia.',store);
        continue;
      }
    }
    const item = productOf(u);
    if (!item) {
      problem = failure('product','Use a página de um produto da '+stores[store]+', em vez de um painel, busca ou perfil.',store);
      continue;
    }
    const {id, product, key} = item;
    const manual = saved.find(entry=>entry.key===key);
    let url, source;
    try {
      if (store==='amazon') {
        if (!validTag(cfg.amazonTag)) return failure('setup','Configure seu ID de rastreamento Amazon Brasil.',store,product);
        url = product+'?tag='+cfg.amazonTag;
        source = 'tag';
      } else if (manual && validateManual(product,manual.url) && !(whatsapp && store==='ml')) {
        url = manual.url;
        source = 'saved';
      } else if (store==='magalu') {
        if (!cfg.magaluStore) return failure('setup','Informe sua loja no painel de contas.',store,product);
        url = await generateMagalu(id,cfg.magaluStore,request,whatsapp?'whatsapp':'pc');
        source = 'api';
      } else if (store==='shopee' && shopeeReady(env)) {
        url = await generateShopee(product,env.SHOPEE_APP_ID,env.SHOPEE_SECRET,request,whatsapp?'whatsapp':'pc');
        source = 'api';
      } else if (store==='tiktok' && tiktokReady(env)) {
        url = await generateTikTok(id,env,request);
        source = 'api';
      } else {
        const detail = store==='ml' ? 'Gere a indicação na sua conta do Mercado Livre. O envio é manual.'
          : store==='shopee' ? 'Use o gerador da sua conta Shopee para a primeira indicação deste produto.'
          : 'Gere o link no app TikTok Shop para criadores ou configure uma API autorizada.';
        return failure('manual',detail,store,product);
      }
      return {ok:true,store,product,url,source,message:buildMessage(store,url,cfg)};
    } catch (error) {
      const result = failure('provider',error.message,store,product);
      // Sugestão só no PC. Nunca considerar este endereço um retorno da API.
      if (!whatsapp && store==='magalu' && /^[a-z0-9_-]{1,100}$/.test(cfg.magaluStore)) {
        result.storefront = 'https://www.magazinevoce.com.br/magazine'+cfg.magaluStore+'/';
      }
      return result;
    }
  }
  return problem;
}
