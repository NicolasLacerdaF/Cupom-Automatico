import { createHash } from 'node:crypto';

const ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql';
const SHORT_HOSTS = new Set(['s.shopee.com.br', 'shope.ee', 'br.shp.ee']);

function requestError(code) {
  switch (typeof code === 'number' ? String(code) : code) {
    case '401':
    case '403':
    case '10020':
    case '10035':
      return new Error('A Shopee recusou o acesso. Confira a liberação da Open API, o App ID, o Secret e o relógio do computador.');
    case '429':
    case '10030':
      return new Error('Limite de consultas da Shopee atingido. Tente novamente mais tarde.');
    default:
      return new Error('A Shopee não gerou o link. Confira o produto ou tente novamente mais tarde.');
  }
}

export async function generateShopee(url, appId, secret, request = fetch, channel='whatsapp') {
  if (typeof url !== 'string' || !/^https:\/\/shopee\.com\.br\/product\/\d+\/\d+$/.test(url)) {
    throw new Error('Informe um link de produto da Shopee Brasil.');
  }
  const id = typeof appId === 'string' ? appId.trim() : Number.isSafeInteger(appId) ? String(appId) : '';
  if (!/^\d+$/.test(id) || typeof secret !== 'string' || !secret.trim()) {
    throw new Error('Configure o App ID numérico e o Secret da Open API de afiliados da Shopee.');
  }

  // O Explorer da Shopee assina o JSON exato que segue no POST.
  // https://open-api.affiliate.shopee.com.br/explorer/v2
  const query = `mutation { generateShortLink(input: {originUrl: ${JSON.stringify(url)}, subIds: ["${channel==='pc'?'pc':'whatsapp'}"]}) { shortLink } }`;
  const body = JSON.stringify({ query });
  const timestamp = Math.ceil(Date.now() / 1000);
  const signature = createHash('sha256').update(id + timestamp + body + secret.trim()).digest('hex');
  const signal = AbortSignal.timeout(10_000);
  let response, result;
  try {
    response = await request(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SHA256 Credential=${id}, Timestamp=${timestamp}, Signature=${signature}`
      },
      body, signal, redirect: 'error'
    });
    if (response.ok) result = await response.json();
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError') {
      throw new Error('A Shopee demorou para responder. Tente novamente.');
    }
    throw new Error('Falha ao consultar a Shopee. Confira a conexão e tente novamente.');
  }
  if (!response.ok) throw requestError(response.status);
  if (result?.errors && (!Array.isArray(result.errors) || result.errors.length)) {
    throw requestError(result.errors[0]?.extensions?.code);
  }

  const link = result?.data?.generateShortLink?.shortLink;
  const target = typeof link === 'string' && URL.parse(link);
  if (!target || target.href !== link || target.protocol !== 'https:' || !SHORT_HOSTS.has(target.hostname) ||
      target.username || target.password || target.port || /[\s\\]/.test(link) ||
      !/^\/[a-zA-Z0-9_-]+\/?$/.test(target.pathname)) {
    throw new Error('A Shopee não retornou um link de afiliado válido.');
  }
  return link;
}
