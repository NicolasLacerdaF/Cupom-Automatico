import { createHmac } from 'node:crypto';

// TikTok Shop Partner Center, Generate General Sharing Links (202505).
// Exige autorização de criador com creator.affiliate.share_link.read.
const path = '/affiliate_creator/202505/affiliate_sharing_links/general_publishers/generate_batch';
const validId = value => typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value);

export function tiktokReady(env = process.env) {
  return [env.TIKTOK_APP_KEY, env.TIKTOK_APP_SECRET, env.TIKTOK_ACCESS_TOKEN]
    .every(value => typeof value === 'string' && /^[!-~]+$/.test(value))
    && (!env.TIKTOK_CAMPAIGN_ID || validId(env.TIKTOK_CAMPAIGN_ID));
}

function validLink(value, productId) {
  if (typeof value !== 'string' || value.length > 8192 || /[\s\\<>"\x00-\x1f]/.test(value)) return false;
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  if (['vt.tiktok.com', 'vm.tiktok.com'].includes(url.hostname)) {
    return /^\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
  }
  if (!['www.tiktok.com', 'tiktok.com', 'shop.tiktok.com'].includes(url.hostname)) return false;
  if (/^\/t\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)) return true;
  const match = url.pathname.match(/^\/(?:view\/product|shop\/pdp(?:\/[^/]+)?)\/(\d+)\/?$/);
  return match?.[1] === productId && Boolean(url.searchParams.get('chain_key'));
}

export async function generateTikTok(productId, env = process.env, request = fetch) {
  if (!validId(productId)) throw new Error('Informe o ID do produto do TikTok Shop como texto numérico.');
  if (!tiktokReady(env)) throw new Error('Confira as credenciais de criador e a campanha do TikTok Shop.');

  const payload = { material: { ids: [productId], type: 'PRODUCT' } };
  if (env.TIKTOK_CAMPAIGN_ID) payload.campaign_id = env.TIKTOK_CAMPAIGN_ID;
  const body = JSON.stringify(payload);
  const url = new URL(path, 'https://open-api.tiktokglobalshop.com');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const secret = env.TIKTOK_APP_SECRET;
  // Os dois parâmetros já estão em ordem alfabética. A assinatura usa o mesmo JSON do POST.
  const signed = secret + path + 'app_key' + env.TIKTOK_APP_KEY + 'timestamp' + timestamp + body + secret;
  const sign = createHmac('sha256', secret).update(signed).digest('hex');
  url.search = new URLSearchParams({ app_key: env.TIKTOK_APP_KEY, timestamp, sign }).toString();

  let response;
  let result;
  try {
    response = await request(url.href, {
      method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/json', 'x-tts-access-token': env.TIKTOK_ACCESS_TOKEN },
    });
    if (response.ok) result = await response.json();
    else await response.body?.cancel();
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new Error('O TikTok Shop demorou para responder. Tente novamente.');
    }
    throw new Error('Falha ao consultar a API do TikTok Shop.');
  }

  if (response.status === 429) throw new Error('Limite de consultas do TikTok Shop atingido. Tente mais tarde.');
  if (response.status >= 500) throw new Error('API do TikTok Shop indisponível. Tente novamente.');
  if (!response.ok || result?.code !== 0) {
    throw new Error('O TikTok Shop recusou a solicitação. Confira o token de criador e as permissões do aplicativo.');
  }
  const links = result.data?.sharing_links;
  const item = Array.isArray(links) && links.find(entry => entry?.material_id === productId);
  if (!item) throw new Error('O TikTok Shop não gerou um link para este produto. Confira se ele é elegível.');
  const link = item.sharing_link || item.short_link;
  if (!validLink(link, productId)) throw new Error('O TikTok Shop retornou um link que não foi possível validar.');
  return link;
}
