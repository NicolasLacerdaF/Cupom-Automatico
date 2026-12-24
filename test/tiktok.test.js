import assert from 'node:assert/strict';
import test from 'node:test';
import { generateTikTok, tiktokReady } from '../tiktok.js';

const id = '7362840009596339971';
const env = { TIKTOK_APP_KEY: 'chave-teste', TIKTOK_APP_SECRET: 'segredo-local', TIKTOK_ACCESS_TOKEN: 'token-teste' };
const link = 'https://www.tiktok.com/view/product/' + id + '?chain_key=%7B%22k%22%3A%22abc%22%7D&scene=pdp';
const success = item => Response.json({ code: 0, data: { sharing_links: [{ material_id: id, ...item }] } });

test('TikTok exige credenciais e IDs textuais antes de acessar a rede', async () => {
  let requests = 0;
  const request = () => { requests++; };
  assert.equal(tiktokReady(env), true);
  for (const cfg of [{}, { ...env, TIKTOK_ACCESS_TOKEN: ' ' }, { ...env, TIKTOK_CAMPAIGN_ID: 'abc' }]) {
    assert.equal(tiktokReady(cfg), false);
    await assert.rejects(generateTikTok(id, cfg, request), /credenciais/);
  }
  for (const value of [Number(id), '-1', 'a', '0', '../', '1'.repeat(21)]) {
    await assert.rejects(generateTikTok(value, env, request), /ID/);
  }
  assert.equal(requests, 0);
});

test('TikTok assina o POST de criador com campanha e preserva o link retornado', async t => {
  t.mock.method(Date, 'now', () => 1760000000123);
  const config = { ...env, TIKTOK_CAMPAIGN_ID: '7332840009596339923' };
  let call;
  const result = await generateTikTok(id, config, (url, options) => {
    call = { url: new URL(url), options };
    return success({ sharing_link: link });
  });
  assert.equal(result, link);
  assert.equal(call.url.origin, 'https://open-api.tiktokglobalshop.com');
  assert.equal(call.url.pathname, '/affiliate_creator/202505/affiliate_sharing_links/general_publishers/generate_batch');
  assert.deepEqual(Object.fromEntries(call.url.searchParams), {
    app_key: 'chave-teste', timestamp: '1760000000',
    sign: '6507585ad2a0aa902b1cd783a0f38dabcd4c85a4b221eb6b668d53c0dc78d451',
  });
  assert.equal(call.options.method, 'POST');
  assert.equal(call.options.redirect, 'error');
  assert.ok(call.options.signal instanceof AbortSignal);
  assert.deepEqual(call.options.headers, { 'content-type': 'application/json', 'x-tts-access-token': 'token-teste' });
  assert.deepEqual(JSON.parse(call.options.body), {
    material: { type: 'PRODUCT', ids: [id] }, campaign_id: config.TIKTOK_CAMPAIGN_ID,
  });
});

test('TikTok aceita link curto oficial e omite campanha e plataforma alternativa quando não configuradas', async () => {
  let body;
  const short = 'https://www.tiktok.com/t/ZSxRC4FEL/';
  assert.equal(await generateTikTok(id, env, (_, options) => {
    body = JSON.parse(options.body);
    return success({ short_link: short });
  }), short);
  assert.deepEqual(body, { material: { ids: [id], type: 'PRODUCT' } });
});

test('TikTok rejeita destino incorreto, material sem correspondência e falha parcial da plataforma', async () => {
  for (const url of [link.replace(id, '999'), link.replace('https:', 'http:'),
    link.replace('tiktok.com', 'tiktok.com.exemplo.com'), link.replace('www.', 'usuario@www.'),
    link.split('?')[0], 'https://www.tiktok.com/login', 'https://vm.tiktok.com:4000/a']) {
    await assert.rejects(generateTikTok(id, env, () => success({ sharing_link: url })), /validar/);
  }
  await assert.rejects(generateTikTok(id, env, () => success({ material_id: '999', sharing_link: link })), /elegível/);
  await assert.rejects(generateTikTok(id, env, () => Response.json({
    code: 0, data: { failed_materials: [{ material_id: id, fail_reason: 'privado' }] },
  })), /elegível/);
});

test('TikTok protege credenciais e mensagens remotas nas falhas de rede e da API', async () => {
  for (const [request, pattern] of [
    [() => { throw new Error(env.TIKTOK_APP_SECRET); }, /Falha/],
    [() => { throw new DOMException('privado', 'TimeoutError'); }, /demorou/],
    [() => new Response('privado', { status: 429 }), /Limite/],
    [() => new Response('privado', { status: 503 }), /indisponível/],
    [() => new Response('privado', { status: 401 }), /permissões/],
    [() => new Response('privado'), /Falha/],
    [() => Response.json({ code: 22, message: env.TIKTOK_ACCESS_TOKEN }), /recusou/],
  ]) {
    await assert.rejects(generateTikTok(id, env, request), error => {
      assert.match(error.message, pattern);
      assert.doesNotMatch(error.message, /privado|segredo-local|token-teste/);
      return true;
    });
  }
});
