import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { generateShopee } from '../shopee.js';

const product = 'https://shopee.com.br/product/123/456';
const appId = '123456789';
const secret = 'segredo-ficticio';
const shortLink = 'https://s.shopee.com.br/TesTe123';
const success = (link = shortLink) => ({ data: { generateShortLink: { shortLink: link } } });
const convert = (request) => generateShopee(product, appId, secret, request);

test('Shopee assina o corpo exato, identifica o canal e usa o endpoint brasileiro', async () => {
  let endpoint, options;
  const link = await convert(async (url, config) => {
    endpoint = url;
    options = config;
    return Response.json(success());
  });
  assert.equal(link, shortLink);
  assert.equal(endpoint, 'https://open-api.affiliate.shopee.com.br/graphql');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.equal(options.redirect, 'error');
  assert.ok(options.signal instanceof AbortSignal);
  const { query } = JSON.parse(options.body);
  assert.match(query, /mutation\s*\{\s*generateShortLink\(input:/);
  assert.ok(query.includes('originUrl: ' + JSON.stringify(product)));
  assert.match(query, /subIds:\s*\["whatsapp"\]/);
  assert.match(query, /\{\s*shortLink\s*\}/);
  assert.ok(!options.body.includes(secret));
  const auth = options.headers.Authorization;
  const [, id, seconds, signature] = /^SHA256 Credential=(\d+), Timestamp=(\d+), Signature=([a-f0-9]{64})$/.exec(auth);
  assert.equal(id, appId);
  assert.ok(Math.abs(Date.now() / 1000 - Number(seconds)) < 5);
  assert.equal(signature, createHash('sha256').update(appId + seconds + options.body + secret).digest('hex'));
});

test('Shopee rejeita entrada e credenciais inválidas antes de qualquer consulta', async () => {
  let calls = 0;
  const request = async () => { calls++; return Response.json(success()); };
  for (const url of ['https://affiliate.shopee.com.br/dashboard', product + '?x=1', product.replace('.br/', '.br.invalido/')]) {
    await assert.rejects(generateShopee(url, appId, secret, request), /produto/);
  }
  for (const [id, key] of [['', secret], ['abc', secret], [[123], secret], [appId, '  '], [appId, null]]) {
    await assert.rejects(generateShopee(product, id, key, request), /App ID/);
  }
  assert.equal(calls, 0);
});

test('Shopee trata erros GraphQL mesmo com status 200 e dados parciais, sem divulgar a resposta', async () => {
  for (const [code, expected] of [[10020, /acesso/], ['10035', /acesso/], [10030, /Limite/], [999, /produto/]]) {
    const payload = { ...success(), errors: [{ message: secret, extensions: { code } }] };
    await assert.rejects(convert(async () => Response.json(payload)), error =>
      expected.test(error.message) && !error.message.includes(secret));
  }
  await assert.rejects(convert(async () => Response.json({ ...success(), errors: { message: secret } })), /produto/);
});

test('Shopee trata erros HTTP, falhas de rede, JSON inválido e tempo esgotado sem divulgar detalhes', async () => {
  for (const [status, expected] of [[403, /acesso/], [429, /Limite/], [503, /mais tarde/]]) {
    await assert.rejects(convert(async () => new Response(secret, { status })), error =>
      expected.test(error.message) && !error.message.includes(secret));
  }
  await assert.rejects(convert(async () => { throw new Error(secret); }), /conexão/);
  await assert.rejects(convert(async () => new Response(secret)), /conexão/);
  await assert.rejects(convert(async () => { throw new DOMException(secret, 'TimeoutError'); }), /demorou/);
});

test('Shopee só retorna links curtos HTTPS de domínios conhecidos', async () => {
  for (const bad of [
    '', null, 42, 'javascript:alert(1)', 'http://s.shopee.com.br/abc', 'https:s.shopee.com.br/abc',
    'https://s.shopee.com.br/', 'https://s.shopee.com.br.invalido/abc', 'https://user@s.shopee.com.br/abc',
    'https://s.shopee.com.br:444/abc', shortLink + '\nhttps://example.org/', product
  ]) {
    await assert.rejects(convert(async () => Response.json(success(bad))), /link de afiliado válido/);
  }
  await assert.rejects(convert(async () => Response.json({ data: null })), /link de afiliado válido/);
  for (const link of ['https://shope.ee/Exemplo', 'https://br.shp.ee/Exemplo']) {
    assert.equal(await convert(async () => Response.json(success(link))), link);
  }
});
