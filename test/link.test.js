import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMessage, convert, extractLinks, validTag, validateManual } from '../link.js';

const config = { amazonTag: 'lojaficticia-20' };
const amazon = 'https://www.amazon.com.br/dp/B012345678';
const magalu = 'https://www.magazineluiza.com.br/teclado/p/abc123/in/tecl/';
const shopee = 'https://shopee.com.br/product/123/456';
const tiktok = 'https://www.tiktok.com/view/product/7362840009596339971';
const ml = 'https://www.mercadolivre.com.br/teclado/p/MLB1234567';
const shortAmazon = 'https://link.amazon/exemplo01';
const redirect = location => new Response(null, { status: 302, headers: { location } });

// Nunca usa a rede. Verificar as chamadas fora de convert evita mascarar falhas em seus catch.
async function offline(input, options = {}, cfg = config) {
  const calls = [];
  const request = url => { calls.push(url); throw new Error('Requisição inesperada'); };
  const result = await convert(input, cfg, { ...options, request });
  assert.deepEqual(calls, []);
  return result;
}

test('Extrai apenas URLs permitidas em mensagens, remove pontuação e limita a quantidade', () => {
  const text = 'Veja (' + amazon + '#secao), https://site.invalid/ e *' + shopee + '*!';
  assert.deepEqual(extractLinks(text).map(u => u.href), [amazon, shopee]);
  assert.equal(extractLinks((amazon + ' ').repeat(50)).length, 8);
  assert.deepEqual(extractLinks('x'.repeat(16_000) + ' ' + amazon), []);
});

test('Amazon Brasil reconhece ASIN e formatos de produto, sem propagar parâmetros do remetente', async () => {
  for (const url of [amazon, 'http://amazon.com.br/teclado/dp/b012345678/ref=abc?origem=teste',
    'https://m.amazon.com.br/gp/aw/d/B012345678', 'https://www.amazon.com.br/gp/product/B012345678',
    'https://www.amazon.com.br/gp/offer-listing/B012345678']) {
    const result = await offline(url);
    assert.equal(result.source, 'tag');
    assert.equal(result.product, amazon);
    assert.equal(result.url, amazon + '?tag=lojaficticia-20');
    assert.ok(result.message.includes(result.url));
    assert.match(result.message, /#publi.*Programa de Associados da Amazon.*compras qualificadas/);
  }
  assert.equal((await offline('B012345678', { mode: 'amazon' })).product, amazon);
  assert.equal((await offline('B012345678')).ok, false);
  assert.equal((await offline(amazon, {}, {})).code, 'setup');
  for (const invalid of [null, '', 'B000TESTE', 'loja-20&tag=x', 'loja-21', amazon]) {
    assert.equal(validTag(invalid), false);
  }
});

test('Painéis, páginas que não são produtos e entradas malformadas não viram indicações', async () => {
  for (const input of [null, {}, '', 'B000TESTE', 'https://ia.magalu.com.br/static/link.html',
    'https://affiliate.shopee.com.br/dashboard', 'https://seller-br.tiktok.com/homepage?shop_region=BR',
    'https://www.tiktok.com/@criador/video/12345678', 'https://amazon.com.br/s?k=fone',
    'https://www.amazon.com.br/dp/B000TESTE', 'https://www.amazon.com.br/dp/B0123456789',
    'https://shopee.com.br/product/0/123', 'https://www.amazon.com.br.exemplo.invalid/dp/B012345678',
    'https://nome:senha@amazon.com.br/dp/B012345678', 'https://amazon.com.br:8080/dp/B012345678',
    'https://amazon.com.br@exemplo.invalid/dp/B012345678', amazon + '?x=' + 'a'.repeat(4096)]) {
    const result = await offline(input);
    assert.equal(result.ok, false);
    assert.equal(result.url, undefined);
  }
  assert.equal((await offline(amazon, { mode: 'shopee' })).code, 'mismatch');
  assert.equal((await offline(amazon + ' ' + shopee, { mode: 'shopee' })).product, shopee);
});

test('Links com atribuição existente não são substituídos nem consultados', async () => {
  for (const input of [amazon + '?TAG=outra-20', amazon + '?%74ag=outra-20', amazon + '/tag=outra-20',
    magalu + '?promoter_id=123', shopee + '?affiliate_id=123', tiktok + '?chain_key=abc',
    ml + '?matt_tool=123', shortAmazon + '?ascsubtag=123', 'https://www.magazinevoce.com.br/magazineloja/']) {
    assert.equal((await offline(input)).code, 'attributed', input);
  }
});

test('link.amazon é um redirecionador opaco. HEAD consulta apenas encurtadores autorizados', async () => {
  const calls = [];
  const destinations = ['https://amzn.to/xyz', 'https://a.co/d/def', amazon + '?ref=abc'];
  const result = await convert(shortAmazon, config, { request: (url, options) => {
    calls.push({ url, options });
    return redirect(destinations.shift());
  } });
  assert.equal(result.url, amazon + '?tag=lojaficticia-20');
  assert.deepEqual(calls.map(c => c.url), [shortAmazon, 'https://amzn.to/xyz', 'https://a.co/d/def']);
  for (const { options } of calls) {
    assert.equal(options.method, 'HEAD');
    assert.equal(options.redirect, 'manual');
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('Encurtadores não seguem destinos externos, de outra loja, atribuídos ou com credenciais', async () => {
  for (const target of ['https://exemplo.invalid/a', 'https://127.0.0.1/a', 'https://vm.tiktok.com/a',
    'https://usuario@amzn.to/x', 'https://amzn.to:8443/x', 'file:///produto', shopee, amazon + '?tag=alguem-20']) {
    const calls = [];
    const result = await convert(shortAmazon, config, { request: url => {
      calls.push(url);
      return redirect(target);
    } });
    assert.equal(result.ok, false, target);
    assert.deepEqual(calls, [shortAmazon]);
  }
});

test('Após HEAD, um domínio de encurtador não pode se passar pela página de produto', async () => {
  const result = await convert(shortAmazon, config, { request: () => redirect('https://link.amazon/dp/B012345678') });
  assert.equal(result.ok, false);
  assert.equal(result.url, undefined);
});

test('Ciclos, falhas e respostas sem redirecionamento pedem o endereço completo sem novas tentativas', async () => {
  let calls = 0;
  const cycle = () => { calls++; return redirect(shortAmazon); };
  assert.equal((await convert(shortAmazon + ' https://amzn.to/xyz', config, { request: cycle })).ok, false);
  assert.ok(calls > 0 && calls <= 3);
  for (const request of [() => new Response(null), () => new Response(null, { status: 301 }),
    () => { throw new Error('conteúdo remoto'); }]) {
    const result = await convert(shortAmazon, config, { request });
    assert.equal(result.code, 'short');
    assert.doesNotMatch(result.detail, /conteúdo remoto/);
  }
});

test('Cadastro manual é específico ao produto e compatível com URLs alternativas da mesma loja', async () => {
  for (const [input, alternate, url, key] of [
    [shopee, 'https://shopee.com.br/teclado-i.123.456?origem=teste', 'https://s.shopee.com.br/abc', 'shopee:123/456'],
    [magalu, 'https://m.magazineluiza.com.br/p/ABC123', 'https://magazineluiza.onelink.me/589508454/xyz', 'magalu:abc123'],
    [tiktok, 'https://www.tiktok.com/shop/pdp/teclado/7362840009596339971', 'https://vt.tiktok.com/abc/', 'tiktok:7362840009596339971'],
    [ml, 'https://www.mercadolivre.com.br/p/MLB1234567', 'https://meli.la/abc', 'ml:catalogo-1234567'],
  ]) {
    const entry = validateManual(input, url);
    assert.equal(entry?.key, key);
    const result = await offline(alternate, { saved: [entry] });
    assert.equal(result.source, 'saved');
    assert.equal(result.url, url);
    assert.match(result.message, /#publi.*comissão/);
    assert.equal((await offline(url, { saved: [entry] })).code, 'attributed');
  }
  const saved = [validateManual(shopee, 'https://shope.ee/xyz')];
  assert.equal((await offline('https://shopee.com.br/product/123/789', { saved })).code, 'manual');
  assert.equal((await offline('https://shopee.com.br/product/456/456', { saved })).code, 'manual');
});

test('Cadastro manual rejeita origem e destino incompatíveis e parâmetros de indicação de outra loja', () => {
  for (const [input, url] of [[amazon, shortAmazon], [shopee, shopee], [shopee, 'http://shope.ee/teste'],
    [shopee, 'https://meli.la/xyz'], [ml, 'https://www.mercadolivre.com.br/'],
    [tiktok, 'https://www.tiktok.com/view/product/7362840009596339972?chain_key=abc'],
    [shopee, shopee + '?tag=qualquer'], [magalu, magalu + '?chain_key=qualquer'],
    [tiktok, tiktok + '?promoter_id=123']]) {
    assert.equal(validateManual(input, url), null, url);
  }
});

test('Mercado Livre separa anúncio de catálogo e não envia indicação automática no WhatsApp', async () => {
  const item = 'https://produto.mercadolivre.com.br/MLB-1234567-teclado-_JM';
  const saved = [validateManual(ml, 'https://meli.la/abc')];
  assert.equal((await offline(item, { saved })).code, 'manual');
  assert.equal((await offline(ml, { saved, whatsapp: true })).code, 'manual');
  assert.equal((await offline('https://mercadolivre.com/sec/xyz')).ok, false);
  assert.equal((await offline('https://meli.la/xyz')).ok, false);
});

test('Sem integração ou link cadastrado, não inventa indicação para o produto', async () => {
  for (const [url, store, code] of [[shopee, 'shopee', 'manual'], [tiktok, 'tiktok', 'manual'],
    [magalu, 'magalu', 'setup'], [ml, 'ml', 'manual']]) {
    const result = await offline(url, { whatsapp: true });
    assert.equal(result.store, store);
    assert.equal(result.code, code);
    assert.equal(result.url, undefined);
    assert.equal(result.message, undefined);
  }
  assert.equal((await offline('ABC123', { mode: 'magalu' })).store, 'magalu');
});

test('Shopee converte a URL canônica pela API autorizada e não substitui falhas por um link comum', async () => {
  const env = { SHOPEE_APP_ID: '321', SHOPEE_SECRET: 'teste' };
  let sent;
  const shortLink = 'https://s.shopee.com.br/teste';
  const result = await convert('https://shopee.com.br/teclado-i.123.456?origem=x', config, { env, request: (_, opts) => {
    sent = JSON.parse(opts.body).query;
    return Response.json({ data: { generateShortLink: { shortLink } } });
  } });
  assert.ok(sent.includes(shopee));
  assert.ok(!sent.includes('origem='));
  assert.equal(result.source, 'api');
  assert.equal(result.url, shortLink);
  const failure = await convert(shopee, config, { env, request: () => new Response(null, { status: 503 }) });
  assert.equal(failure.code, 'provider');
  assert.equal(failure.url, undefined);
});

test('Magalu só sugere uma vitrine no painel local quando a API falha', async () => {
  for (const whatsapp of [true, false]) {
    const result = await convert(magalu, { magaluStore: 'ficticia' }, {
      whatsapp, request: () => new Response(null, { status: 503 }),
    });
    assert.equal(result.code, 'provider');
    assert.equal(result.url, undefined);
    assert.equal(result.message, undefined);
    assert.equal(Boolean(result.storefront), !whatsapp);
  }
});

test('O aviso de comissão é obrigatório mesmo com modelo personalizado sem o link', () => {
  const url = shopee + '?a=$&';
  for (const messageTemplate of ['Veja na {loja}', 'Oferta da {loja} {link}']) {
    const message = buildMessage('shopee', url, { messageTemplate });
    assert.match(message, /Shopee/);
    assert.match(message, /#publi.*comissão/);
    assert.ok(message.includes(url));
  }
});
