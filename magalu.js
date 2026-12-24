// Contrato e exemplos em https://ia.magalu.com.br/static/link.html → API Parceiros.
const API = 'https://ia.magalu.com.br/api/v1/links/';
const STORE = /^[a-z0-9_-]{1,100}$/i;
const PRODUCT_HOST = /^(?:www\.|m\.)?(?:magazineluiza|magazinevoce|parceiromagalu)\.com\.br$/;

async function callMagalu(request, path, signal, body) {
  let response;
  try {
    const options = { method: 'GET', signal, redirect: 'error' };
    if (body) {
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(body);
    }
    response = await request(API + path, options);
    if (response.ok) return await response.json();
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError') {
      throw new Error('A Magalu demorou para responder. Tente novamente.');
    }
    throw new Error('Falha ao consultar a Magalu. Confira a conexão e tente novamente.');
  }
  if (response.status === 429) {
    throw new Error('Limite de consultas da Magalu atingido. Tente mais tarde.');
  }
  if ([400, 404, 422].includes(response.status)) {
    throw new Error(body
      ? 'A Magalu não gerou o link. Confira se o produto está disponível.'
      : 'A Magalu não encontrou a loja. Confira o nome no painel de afiliados.');
  }
  throw new Error('A API da Magalu está indisponível. Tente novamente mais tarde.');
}

async function lookupStore(storeName, request, signal) {
  const name = typeof storeName === 'string' && storeName.trim().toLowerCase();
  if (!name || !STORE.test(name)) {
    throw new Error('Informe apenas o nome da sua loja Magalu, sem o endereço do site.');
  }
  const result = await callMagalu(request, 'resolve-store?store_name=' + encodeURIComponent(name), signal);
  const store = result?.store_name ?? result?.input_name;
  const id = result?.promoter_id;
  const promoter = typeof id === 'string' || Number.isSafeInteger(id) ? String(id) : '';
  // O gerador aceita o nome com ou sem o prefixo "magazine" da vitrine.
  if (result?.status !== 'success' || typeof store !== 'string' || !STORE.test(store) ||
      store.toLowerCase().replace(/^magazine(?=.)/, '') !== name.replace(/^magazine(?=.)/, '') ||
      !/^[1-9]\d*$/.test(promoter)) {
    throw new Error('A Magalu não confirmou a loja. Confira o nome no painel de afiliados.');
  }
  return { store, promoter };
}

export async function resolveMagaluStore(storeName, request = fetch) {
  const { store } = await lookupStore(storeName, request, AbortSignal.timeout(10_000));
  return store;
}

export async function generateMagalu(productId, storeName, request = fetch, channel='whatsapp') {
  if (typeof productId !== 'string' || !/^[0-9a-z]{4,24}$/i.test(productId)) {
    throw new Error('Informe um link de produto da Magalu com código válido.');
  }
  // A consulta da loja e a geração compartilham o mesmo prazo.
  const signal = AbortSignal.timeout(15_000);
  const { store, promoter } = await lookupStore(storeName, request, signal);
  const data = await callMagalu(request, 'generate', signal, {
    store_name: store,
    promoter_id: promoter,
    navigation_id: productId,
    utm_campaign: 'divulgacao_influencer',
    utm_source: channel==='pc' ? 'pc' : 'whatsapp',
    utm_medium: channel==='pc' ? 'link_direto' : 'mensagem'
  });
  // A API atual entrega o OneLink e a URL web correspondente no mesmo JSON.
  // Não abrir o OneLink para verificar a indicação, pois isso registraria um acesso.
  const link = data?.affiliate_url;
  const long = data?.web_affiliate_url ?? link;
  const target = typeof long === 'string' && URL.parse(long);
  const sku = target && target.pathname.match(/\/p\/([a-z0-9]{4,24})(?:\/|$)/i)?.[1];
  const validShort = typeof link==='string' && /^https:\/\/magazineluiza\.onelink\.me\/589508454\/[\w-]+$/.test(link)
    && data.status==='success' && data.shortlink_url===link
    && String(data.promoter_id)===promoter && data.store_name===store
    && String(data.navigation_id).toLowerCase()===productId.toLowerCase();
  if (!target || target.protocol !== 'https:' || !PRODUCT_HOST.test(target.hostname) ||
      (data.status!==undefined && data.status!=='success') || (long!==link && !validShort) ||
      (data.promoter_id!==undefined && String(data.promoter_id)!==promoter) ||
      (data.navigation_id!==undefined && String(data.navigation_id).toLowerCase()!==productId.toLowerCase()) ||
      target.username || target.password || target.port || /[\s\\]/.test(long) ||
      sku?.toLowerCase() !== productId.toLowerCase() ||
      target.searchParams.getAll('promoter_id').length !== 1 ||
      target.searchParams.get('promoter_id') !== promoter) {
    throw new Error('A Magalu não retornou um link válido para este produto e esta loja.');
  }
  return link;
}
