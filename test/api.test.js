import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../server.js';

const amazon = 'https://www.amazon.com.br/dp/B012345678';
const amazonTag = 'ficticio-20';
const shopee = 'https://shopee.com.br/product/123/456';
const affiliate = 'https://s.shopee.com.br/exemplo';

// Servidor real em porta local efêmera. Contas, transporte de mensagens e APIs externas simulados.
function fixture(t, provider) {
  const dir = mkdtempSync(join(tmpdir(), 'cupom-api-'));
  const servers = [], unexpected = [];
  t.after(async () => {
    for (const server of servers) await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
    assert.deepEqual(unexpected, []);
  });
  const file = name => join(dir, name);
  const read = name => JSON.parse(readFileSync(file(name), 'utf8').replace(/^\uFEFF/, ''));
  const write = (name, data) => writeFileSync(file(name), data);
  async function start({ paired = false } = {}) {
    const wa = {
      starts: 0, stops: 0, online: false,
      paired: () => paired,
      status: () => ({ status: wa.online ? 'conectado' : 'desconectado' }),
      async start() { wa.starts++; wa.online = true; },
      async stop() { wa.stops++; wa.online = false; },
    };
    const { app, init } = createApp({
      dir, environment: {},
      connect: (root, onMessage) => {
        assert.equal(root, dir);
        wa.onMessage = onMessage;
        return wa;
      },
      request: provider ?? (url => { unexpected.push(url); throw new Error('Requisição não prevista'); }),
    });
    const server = app.listen(0, '127.0.0.1');
    servers.push(server);
    await once(server, 'listening');
    await init();
    const base = 'http://127.0.0.1:' + server.address().port;
    const get = (path, options = {}) => fetch(base + path, {
      signal: AbortSignal.timeout(15_000), redirect: 'error', ...options,
    });
    async function post(route, input, status = 200) {
      const res = await get('/api/' + route, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base },
        body: JSON.stringify(input),
      });
      assert.equal(res.status, status, route);
      const data = await res.json();
      assert.equal(data.ok, status === 200, route);
      return data;
    }
    async function state() {
      const res = await get('/api/state', { headers: { 'x-cupom': '2' } });
      assert.equal(res.status, 200);
      return res.json();
    }
    return { get, post, state, wa };
  }
  return { start, read, write, dir };
}

test('O painel abre a licença integral sem expor outros arquivos do projeto', async t => {
  const { get } = await fixture(t).start();
  assert.match(await (await get('/')).text(), /href="\/licenca\.txt"/);
  const res = await get('/licenca.txt');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/plain; charset=utf-8/i);
  assert.equal(await res.text(), readFileSync(new URL('../LICENSE.txt', import.meta.url), 'utf8'));
  for (const path of ['/package.json', '/LICENSE.txt', '/data/config.json']) {
    assert.equal((await get(path)).status, 404);
  }
});

test('HTTP local serve painel, recursos e versão, sem publicar dados do usuário', async t => {
  const { get, post } = await fixture(t).start();
  const page = await get('/');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(page.headers.get('x-powered-by'), null);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const html = await page.text();
  for (const id of ['gerador', 'contas', 'whatsapp', 'historico']) {
    assert.ok(html.includes('id="' + id + '"'));
  }
  for (const [resource, type] of [['app.js', /javascript/], ['style.css', /css/], ['mark.svg', /svg/]]) {
    const response = await get('/' + resource);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), type);
    const content = await response.text();
    assert.ok(content.length > 0);
    if (resource === 'app.js') assert.match(content, /X-Cupom/i);
  }
  assert.deepEqual(await (await get('/api/health')).json(), { app: 'cupom-automatico', version: 2 });
  await post('config', { amazonTag });
  for (const path of ['/data/config.json', '/credentials.dpapi', '/server.js', '/api/inexistente']) {
    assert.equal((await get(path)).status, 404);
  }
});

test('API recusa origem externa, cliente antigo e corpos inválidos sem alterar a configuração', async t => {
  const { get, state } = await fixture(t).start();
  assert.equal((await get('/api/state')).status, 400);
  const valid = JSON.stringify({ amazonTag });
  for (const [headers, body, status] of [
    [{ Origin: 'https://exemplo.invalid' }, valid, 403],
    [{ 'Sec-Fetch-Site': 'cross-site' }, valid, 403],
    [{ 'Content-Type': 'text/plain' }, valid, 415],
    [{}, '[]', 400], [{}, '{', 400], [{}, JSON.stringify({ x: 'x'.repeat(34_000) }), 400],
  ]) {
    const res = await get('/api/config', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body,
    });
    assert.equal(res.status, status);
    assert.equal((await res.json()).ok, false);
  }
  assert.equal((await state()).config.amazonTag, '');
});

test('PC gera sem iniciar WhatsApp, salva configuração e mantém histórico apenas em memória', async t => {
  const { start, read } = fixture(t);
  const { post, state, wa } = await start();
  const initial = await state();
  assert.equal(initial.config.enabled, false);
  assert.equal(initial.config.groupsEnabled, false);
  assert.deepEqual(initial.access, { shopee: false, tiktok: false });
  assert.equal((await post('convert', { url: amazon }, 422)).code, 'setup');
  assert.equal((await post('convert', { url: 'https://exemplo.invalid' }, 422)).code, 'invalid');
  await post('config', { enabled: true }, 400);
  await post('config', { amazonTag, magaluStore: ' MinhaLoja ', messageTemplate: 'Confira na {loja} {link}' });
  const result = await post('convert', { text: 'mensagem-privada ' + amazon + '?remetente=dado-privado' });
  assert.equal(result.url, amazon + '?tag=' + amazonTag);
  assert.match(result.message, /^Confira na Amazon .*[\s\S]*#publi/);
  const { events } = await state();
  assert.deepEqual(events.map(e => [e.type, e.channel]), [['gerado', 'PC'], ['pendente', 'PC']]);
  assert.doesNotMatch(JSON.stringify(events), /mensagem-privada|dado-privado/);
  assert.equal(wa.starts, 0);
  assert.equal(read('config.json').magaluStore, 'minhaloja');
  const again = await start({ paired: true });
  assert.equal(again.wa.starts, 0);
  assert.equal((await again.state()).config.amazonTag, amazonTag);
  assert.deepEqual((await again.state()).events, []);
  assert.deepEqual((await post('clear-log', {})).events, []);
});

test('Configuração inválida não modifica o estado nem grava valores parciais', async t => {
  const { start, read } = fixture(t);
  const { post, state } = await start();
  const { config } = await post('config', { amazonTag });
  for (const patch of [
    { amazonTag: 'outro-20', maxPerHour: 0 }, { delaySeconds: 16 }, { cooldownSeconds: -1 },
    { enabled: 'false' }, { amazonTag: 'url-invalida' }, { magaluStore: 'https://exemplo.invalid' },
    { messageTemplate: 'sem marcador' }, { messageTemplate: 'https://exemplo.invalid {link}' },
  ]) await post('config', patch, 400);
  assert.deepEqual((await state()).config, config);
  assert.deepEqual(read('config.json'), config);
});

test('Histórico de conversões descarta as mais antigas ao atingir 40 registros', async t => {
  const { post, state } = await fixture(t).start();
  await post('config', { amazonTag });
  for (let i = 1; i <= 41; i++) {
    await post('convert', { url: 'B' + String(i).padStart(9, '0'), mode: 'amazon' });
  }
  const { events } = await state();
  assert.equal(events.length, 40);
  assert.equal(events[0].product, 'https://www.amazon.com.br/dp/B000000041');
  assert.equal(events.at(-1).product, 'https://www.amazon.com.br/dp/B000000002');
});

test('Uma troca de conta cancela o resultado de uma conversão em andamento', { timeout: 5000 }, async t => {
  const pending = Promise.withResolvers(), started = Promise.withResolvers();
  const { post, state } = await fixture(t, () => {
    started.resolve();
    return pending.promise;
  }).start();
  await post('config', { amazonTag });
  const task = post('convert', { url: 'https://link.amazon/exemplo' }, 400);
  try {
    await Promise.race([started.promise, task]);
    await post('config', { amazonTag: 'outra-20' });
  } finally {
    pending.resolve(new Response(null, { status: 302, headers: { location: amazon } }));
  }
  const result = await task;
  assert.equal(result.url, undefined);
  assert.deepEqual((await state()).events, []);
});

test('Vínculo manual exige confirmação, impede reutilização em outro produto e pode ser removido', async t => {
  const { start } = fixture(t);
  const { post } = await start();
  const input = { product: shopee, url: affiliate };
  await post('links', input, 400);
  await post('links', { ...input, url: 'https://meli.la/abc', confirmed: true }, 400);
  const first = await post('links', { ...input, confirmed: true });
  assert.equal(first.saved.length, 1);
  await post('links', { ...input, product: 'https://shopee.com.br/product/123/999', confirmed: true }, 400);
  const newUrl = 'https://s.shopee.com.br/outro';
  const updated = await post('links', { ...input, url: newUrl, confirmed: true });
  assert.equal(updated.saved.length, 1);
  const again = await start();
  const result = await again.post('convert', { url: 'https://shopee.com.br/teclado-i.123.456' });
  assert.equal(result.source, 'saved');
  assert.equal(result.url, newUrl);
  assert.deepEqual((await again.post('links/remove', { key: first.saved[0].key })).saved, []);
  assert.equal((await again.post('convert', { url: shopee }, 422)).code, 'manual');
  assert.deepEqual((await (await start()).state()).saved, []);
});

test('Migração preserva uma cópia da versão antiga e traz a tag e os limites com automação pausada', async t => {
  const { start, write, read } = fixture(t);
  const legacy = {
    couponCode: amazonTag, paramName: 'tag', enabled: true, groupsEnabled: true,
    messageTemplate: 'texto antigo', delaySeconds: 4, maxPerHour: 120, cooldownSeconds: 31,
  };
  write('config.json', '\uFEFF' + JSON.stringify(legacy));
  const { state, wa } = await start({ paired: true });
  const { config } = await state();
  assert.equal(config.version, 2);
  assert.equal(config.amazonTag, amazonTag);
  assert.equal(config.enabled, false);
  assert.equal(config.groupsEnabled, false);
  assert.equal(wa.starts, 0);
  assert.equal(config.delaySeconds, 4);
  assert.equal(config.maxPerHour, 120);
  assert.equal(config.cooldownSeconds, 31);
  assert.deepEqual(read('config.json'), config);
  await start();
  assert.deepEqual(read('config-v1.json'), legacy);
});

test('WhatsApp simulado só responde após ativação e não registra remetente ou o texto da conversa', async t => {
  const { start } = fixture(t);
  const { post, state, wa } = await start();
  const sends = [];
  const message = { key: { id: 'm1', remoteJid: '5511999991234@s.whatsapp.net' },
    message: { conversation: 'mensagem-privada ' + amazon } };
  const notify = () => wa.onMessage({ sendMessage: (...args) => sends.push(args) }, message, () => wa.online);
  await post('whatsapp/start', {});
  assert.equal(wa.starts, 1);
  await notify();
  assert.deepEqual(sends, []);
  await post('config', { enabled: true, amazonTag, delaySeconds: 0 });
  await notify();
  assert.equal(sends.length, 1);
  assert.ok(sends[0][1].text.includes(amazon + '?tag=' + amazonTag));
  const { events } = await state();
  assert.equal(events[0].channel, 'WhatsApp');
  assert.equal(events[0].type, 'enviado');
  assert.doesNotMatch(JSON.stringify(events), /5511999991234|mensagem-privada/);
  assert.equal((await start({ paired: true })).wa.starts, 1);
  const stopped = await post('whatsapp/stop', {});
  assert.equal(stopped.config.enabled, false);
  assert.equal(stopped.config.autoConnect, false);
  assert.equal(wa.stops, 1);
});

test('Validação da Magalu usa resposta simulada e não aceita loja diferente', async t => {
  const calls = [];
  const { post } = await fixture(t, url => {
    calls.push(url);
    return Response.json({ status: 'success', store_name: 'teste', promoter_id: 123 });
  }).start();
  assert.equal((await post('validate-magalu', { store: 'TESTE' })).store, 'teste');
  await post('validate-magalu', { store: 'outraloja' }, 400);
  await post('validate-magalu', { store: 'loja/invalida' }, 400);
  assert.equal(calls.length, 2);
});

test('Credenciais fictícias ficam no cofre e não aparecem nas respostas da API', { skip: process.platform !== 'win32' }, async t => {
  const { start, dir } = fixture(t);
  const { post } = await start();
  const shopeeKeys = { store: 'shopee', SHOPEE_APP_ID: '123', SHOPEE_SECRET: 'segredo-simulado' };
  const tiktokKeys = { store: 'tiktok', TIKTOK_APP_KEY: 'chave-simulada',
    TIKTOK_APP_SECRET: 'segredo-simulado', TIKTOK_ACCESS_TOKEN: 'token-simulado' };
  await post('credentials', { store: 'amazon' }, 400);
  await post('credentials', { ...shopeeKeys, SHOPEE_APP_ID: 'xyz' }, 400);
  const one = await post('credentials', shopeeKeys);
  const both = await post('credentials', tiktokKeys);
  assert.deepEqual(readdirSync(dir), ['credentials.dpapi']);
  assert.deepEqual(one.access, { shopee: true, tiktok: false });
  assert.deepEqual(both.access, { shopee: true, tiktok: true });
  const again = await start();
  const loaded = await again.state();
  assert.deepEqual(loaded.access, both.access);
  const removed = await again.post('credentials', { store: 'shopee', remove: true });
  assert.deepEqual(removed.access, { shopee: false, tiktok: true });
  assert.doesNotMatch(JSON.stringify([one, both, loaded, removed]), /segredo-simulado|chave-simulada|token-simulado/);
});

test('Desligar oculta os dados, bloqueia operações e interrompe o WhatsApp sem apagar contas ou vínculos', async t => {
  const { start, read } = fixture(t);
  const { post, state, wa } = await start();
  assert.equal((await state()).powered, true);
  await post('whatsapp/start', {});
  await post('config', { enabled: true, amazonTag, magaluStore: 'lojateste' });
  const link = { product: shopee, url: affiliate, confirmed: true };
  const { saved } = await post('links', link);
  await post('convert', { url: shopee });
  const off = { ok: true, powered: false };
  assert.deepEqual(await post('power', { enabled: false }), off);
  assert.deepEqual(await state(), off);
  assert.equal(wa.online, false);
  assert.equal(wa.stops, 1);
  for (const [route, input] of [
    ['convert', { url: amazon }], ['config', { amazonTag: 'outra-20' }], ['whatsapp/start', {}],
    ['links', { ...link, url: 'https://shope.ee/novo' }], ['batch/prepare', { text: shopee }],
    ['batch/save', { confirmed: true, rows: [link] }],
  ]) {
    const result = await post(route, input, 503);
    assert.doesNotMatch(JSON.stringify(result), /ficticio-20|lojateste|shopee\.com\.br/);
  }
  assert.deepEqual(await state(), off);
  const on = await post('power', { enabled: true });
  assert.equal(on.powered, true);
  assert.equal(on.config.enabled, false);
  assert.equal(on.config.autoConnect, false);
  assert.equal(on.state.status, 'desconectado');
  assert.equal(wa.starts, 1);
  assert.equal(on.config.amazonTag, amazonTag);
  assert.equal(on.config.magaluStore, 'lojateste');
  assert.deepEqual(on.saved, saved);
  assert.deepEqual(read('links.json'), saved);
  assert.equal(read('config.json').autoConnect, false);
  assert.equal((await post('convert', { url: shopee })).url, affiliate);
});

test('Pausar as respostas no WhatsApp mantém o gerador do PC disponível', async t => {
  const { post, state, wa } = await fixture(t).start();
  await post('whatsapp/start', {});
  const sent = [];
  const message = id => wa.onMessage({ sendMessage: (_, body) => sent.push(body.text) },
    { key: { id, remoteJid: '5511999991234@s.whatsapp.net' }, message: { conversation: amazon } }, () => wa.online);
  await post('config', { enabled: true, delaySeconds: 0, cooldownSeconds: 0, amazonTag });
  await message('um');
  await post('config', { enabled: false });
  await message('dois');
  assert.equal(sent.length, 1);
  assert.equal(wa.online, true);
  assert.equal((await state()).powered, true);
  assert.equal((await post('convert', { url: amazon })).url, amazon + '?tag=' + amazonTag);
});

test('Desligamento descarta a resposta pendente de uma API e não grava indicação no histórico', { timeout: 5000 }, async t => {
  const started = Promise.withResolvers(), response = Promise.withResolvers();
  let signal;
  const { get, post } = await fixture(t, (url, options) => {
    if (options.method === 'GET') return Response.json({ status: 'success', store_name: 'teste', promoter_id: 123 });
    signal = options.signal;
    started.resolve();
    return response.promise;
  }).start();
  await post('config', { magaluStore: 'teste' });
  const product = 'https://www.magazineluiza.com.br/teclado/p/abc123/in/tecl/';
  const pending = get('/api/convert', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: product }),
  });
  try {
    assert.equal(await Promise.race([started.promise, pending]), undefined);
    await post('power', { enabled: false });
    assert.equal(signal.aborted, true);
  } finally {
    response.resolve(Response.json({ affiliate_url: product + '?promoter_id=123' }));
  }
  const result = await pending;
  assert.equal(result.status, 503);
  const data = await result.json();
  assert.equal(data.ok, false);
  assert.equal(data.url, undefined);
  assert.equal(data.message, undefined);
  assert.doesNotMatch(JSON.stringify(data), /promoter_id/);
  assert.deepEqual((await post('power', { enabled: true })).events, []);
});

test('Religar não libera a segunda chamada de uma operação iniciada na sessão anterior', { timeout: 5000 }, async t => {
  const lookup = Promise.withResolvers(), started = Promise.withResolvers();
  const methods = [];
  const { post, state } = await fixture(t, (_, options) => {
    methods.push(options.method);
    started.resolve();
    return options.method === 'GET' ? lookup.promise : new Response(null, { status: 500 });
  }).start();
  await post('config', { magaluStore: 'teste' });
  const pending = post('convert', { url: 'abc123', mode: 'magalu' }, 503);
  try {
    await Promise.race([started.promise, pending]);
    await post('power', { enabled: false });
    await post('power', { enabled: true });
  } finally {
    lookup.resolve(Response.json({ status: 'success', store_name: 'teste', promoter_id: 123 }));
  }
  assert.equal((await pending).url, undefined);
  assert.deepEqual(methods, ['GET']);
  assert.deepEqual((await state()).events, []);
});

const mlProduct = 'https://www.mercadolivre.com.br/p/MLB1234567';
const mlItem = 'https://produto.mercadolivre.com.br/MLB-1234567-teclado-_JM';
const shopeeRows = Array.from({ length: 6 }, (_, i) => ({
  product: 'https://shopee.com.br/product/123/' + (456 + i),
  url: 'https://s.shopee.com.br/item' + i,
}));

test('Lote Shopee prepara de um a cinco itens em ordem e recupera os vínculos existentes', async t => {
  const { start } = fixture(t);
  const { post, state } = await start();
  const single = await post('batch/prepare', { text: 'https://shopee.com.br/teclado-i.123.456' });
  assert.equal(single.store, 'shopee');
  assert.equal(single.items.length, 1);
  assert.deepEqual(single.items[0], { store: 'shopee', key: 'shopee:123/456', id: '123/456', product: shopee, url: '' });
  assert.deepEqual((await state()).saved, []);
  await post('links', { ...shopeeRows[0], confirmed: true });
  const rows = shopeeRows.slice(0, 5);
  const text = rows.map(row => row.product).join('\r\n');
  const prepared = await post('batch/prepare', { text });
  assert.deepEqual(prepared.items.map(i => i.product), rows.map(r => r.product));
  assert.deepEqual(prepared.items.map(i => i.url), [rows[0].url, '', '', '', '']);
  const { saved } = await post('batch/save', { confirmed: true, rows });
  assert.equal(saved.length, 5);
  const again = await start();
  const restored = await again.post('batch/prepare', { text });
  assert.deepEqual(restored.items.map(i => i.url), rows.map(r => r.url));
  assert.equal((await again.post('convert', { url: rows[4].product })).url, rows[4].url);
});

test('Lote Mercado Livre distingue catálogo e anúncio mesmo com IDs numéricos iguais', async t => {
  const { post } = await fixture(t).start();
  const text = mlProduct + '\n' + mlItem;
  const batch = await post('batch/prepare', { text });
  assert.equal(batch.store, 'ml');
  assert.deepEqual(batch.items.map(i => i.key), ['ml:catalogo-1234567', 'ml:item-1234567']);
  const rows = batch.items.map(({ product }, i) => ({ product, url: 'https://meli.la/produto' + i }));
  assert.equal((await post('batch/save', { confirmed: true, rows })).saved.length, 2);
  for (const row of rows) {
    const result = await post('convert', { url: row.product });
    assert.equal(result.source, 'saved');
    assert.equal(result.url, row.url);
  }
});

test('Preparação de lote recusa texto inválido, mais de cinco itens, lojas diferentes e indicação prévia', async t => {
  const { post, state } = await fixture(t).start();
  for (const text of ['', ' \n ', null, 'sem endereço', amazon, shopee + '\n' + mlProduct,
    shopee + ' ' + shopeeRows[1].product, shopeeRows.map(row => row.product).join('\n'),
    shopee + '\nhttps://shopee.com.br/teclado-i.123.456',
    shopee + '?affiliate_id=123', 'https://affiliate.shopee.com.br/dashboard']) {
    await post('batch/prepare', { text }, 400);
  }
  assert.deepEqual((await state()).saved, []);
});

test('Salvar lote é uma operação única. Nenhuma linha é gravada se outra falhar', async t => {
  const { start, read } = fixture(t);
  const { post, state } = await start();
  const existing = { product: 'https://shopee.com.br/product/123/999', url: affiliate };
  const { saved } = await post('links', { confirmed: true, ...existing });
  const [first, second] = shopeeRows;
  const badRows = [
    [], shopeeRows, [first, null], [first, { ...second, url: '' }],
    [first, { ...second, url: 'https://meli.la/nao-shopee' }],
    [first, { ...second, url: first.url }],
    [first, { ...second, url: first.url + '/?ref=xyz' }],
    [first, { ...second, url: affiliate }],
    [first, { ...existing, url: second.url }],
    [first, { product: mlProduct, url: 'https://meli.la/produto' }],
    [{ product: amazon, url: amazon + '?tag=' + amazonTag }],
  ];
  await post('batch/save', { rows: [first] }, 400);
  for (const rows of badRows) {
    await post('batch/save', { confirmed: true, rows }, 400);
    const current = await state();
    assert.deepEqual(current.saved, saved);
    assert.deepEqual(current.events, []);
    assert.deepEqual(read('links.json'), saved);
  }
});
