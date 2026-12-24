import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMagalu, resolveMagaluStore } from '../magalu.js';

const base = 'https://ia.magalu.com.br/api/v1/links/';
const store = { status: 'success', store_name: 'minha_loja', promoter_id: 987654 };
const affiliate = 'https://www.magazineluiza.com.br/item/p/bb7bb367bf/te/s245/?partner_id=3440&promoter_id=987654';

test('OneLink só é aceito com a mesma loja, produto e promotor na URL web e resposta da API', async () => {
  const url='https://magazineluiza.onelink.me/589508454/abc01234';
  const ok={...store, status:'success', web_affiliate_url:affiliate, shortlink_url:url,
    affiliate_url:url, navigation_id:'bb7bb367bf',sku:'bb7bb367bf'};
  const request=patch=>async (_,options)=>Response.json(options.method==='GET'?store:{...ok,...patch});
  assert.equal(await generateMagalu('bb7bb367bf','minha_loja',request({})),url);
  for (const patch of [{shortlink_url:'https://exemplo.test'},{web_affiliate_url:undefined},
      {web_affiliate_url:affiliate.replace('987654','456')},{navigation_id:'987654'},
      {store_name:'outra_loja'},{promoter_id:7},{status:'error'},
      {affiliate_url:'https://exemplo.test',shortlink_url:'https://exemplo.test'}]) {
    await assert.rejects(generateMagalu('bb7bb367bf','minha_loja',request(patch)),/link válido/);
  }
});

test('Magalu consulta a loja e gera o link do mesmo produto e promotor', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, ...options });
    return Response.json(calls.length === 1 ? store : { affiliate_url: affiliate });
  };
  assert.equal(await generateMagalu('bb7bb367bf', ' MINHA_loja ', request), affiliate);
  assert.equal(calls.length, 2);
  const [get, post] = calls;
  assert.equal(get.url, base + 'resolve-store?store_name=minha_loja');
  assert.equal(get.method, 'GET');
  assert.equal(post.url, base + 'generate');
  assert.equal(post.method, 'POST');
  assert.equal(post.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(post.body), {
    store_name: 'minha_loja', promoter_id: '987654', navigation_id: 'bb7bb367bf',
    utm_campaign: 'divulgacao_influencer', utm_source: 'whatsapp', utm_medium: 'mensagem'
  });
  assert.equal(get.redirect, 'error');
  assert.equal(post.redirect, 'error');
  assert.ok(get.signal instanceof AbortSignal);
  assert.equal(post.signal, get.signal);
});

test('Magalu devolve o nome canônico confirmado e aceita códigos numéricos', async () => {
  const lookup = async () => Response.json({ ...store, promoter_id: '987654' });
  assert.equal(await resolveMagaluStore('magazineminha_loja', lookup), 'minha_loja');
  const link = affiliate.replace('bb7bb367bf', '238478200');
  const request = async (url, { method }) =>
    method === 'GET' ? lookup() : Response.json({ affiliate_url: link });
  assert.equal(await generateMagalu('238478200', 'minha_loja', request), link);
});

test('Magalu rejeita dados inválidos antes de consultar o serviço', async () => {
  let calls = 0;
  const request = async () => { calls++; };
  for (const name of [null, '', 'a?b', 'https://site.example/loja', 'loja xyz']) {
    await assert.rejects(resolveMagaluStore(name, request), /nome da sua loja/);
  }
  for (const product of ['', null, '123', '/p/item/', 'abc&123', 'x'.repeat(25)]) {
    await assert.rejects(generateMagalu(product, 'loja', request), /código válido/);
  }
  assert.equal(calls, 0);
});

test('Magalu interrompe o processo se não conseguir confirmar a loja', async () => {
  for (const data of [null, {}, { ...store, status: 'error' }, { ...store, promoter_id: null },
    { ...store, promoter_id: 0 }, { ...store, promoter_id: [987654] },
    { ...store, store_name: 'outra_loja' }, { ...store, store_name: 'https://example.org' }]) {
    let calls = 0;
    const request = async () => { calls++; return Response.json(data); };
    await assert.rejects(generateMagalu('238478200', 'minha_loja', request), /não confirmou a loja/);
    assert.equal(calls, 1);
  }
});

test('Magalu não repassa links sem atribuição, alterados ou de outro produto', async () => {
  for (const invalid of [
    '', null, 'não é uma URL', affiliate.replace('https:', 'http:'),
    affiliate.replace('www.', 'usuario@www.'), affiliate.replace('.br/', '.br:8080/'),
    affiliate.replace('.br/', '.br.exemplo.org/'), affiliate.replace('bb7bb367bf', '238478200'),
    affiliate.split('?')[0], affiliate.replace('987654', '1234'), affiliate + '&promoter_id=1234'
  ]) {
    const request = async (url, { method }) =>
      Response.json(method === 'GET' ? store : { affiliate_url: invalid });
    await assert.rejects(generateMagalu('bb7bb367bf', 'minha_loja', request), /link válido/);
  }
});

test('Magalu explica as falhas sem expor respostas nem erros internos', async () => {
  for (const [failure, reason] of [
    [() => new Response('restrito', { status: 404 }), /não encontrou a loja/],
    [() => new Response('restrito', { status: 429 }), /Limite/],
    [() => new Response('restrito', { status: 503 }), /indisponível/],
    [() => new Response('restrito'), /Falha ao consultar/],
    [() => { throw new Error('restrito'); }, /Falha ao consultar/],
    [() => { throw new DOMException('restrito', 'TimeoutError'); }, /demorou/]
  ]) {
    await assert.rejects(resolveMagaluStore('minha_loja', failure), error =>
      reason.test(error.message) && !error.message.includes('restrito'));
  }
  const request = async (url, { method }) =>
    method === 'GET' ? Response.json(store) : new Response('restrito', { status: 422 });
  await assert.rejects(generateMagalu('238478200', 'minha_loja', request), /produto está disponível/);
});
