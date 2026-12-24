// Executado por testar-instalacao.ps1, dentro de uma extração inédita do ZIP.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

assert.notEqual(process.cwd(), resolve(import.meta.dirname, '..'));
assert.equal(existsSync('data'), false, 'O teste requer uma instalação vazia');
const { createApp } = await import(pathToFileURL(resolve('server.js')).href);
const { app, wa, init } = createApp({
  environment: {},
  request: () => { throw Error('Chamada de plataforma inesperada'); }
});
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, body) => {
    const headers = { 'X-Cupom': '2', 'Content-Type': 'application/json', Origin: base };
    const res = await fetch(base + '/api/' + path, { headers, redirect: 'error',
      signal: AbortSignal.timeout(5000), method: body ? 'POST' : 'GET', body: JSON.stringify(body) });
    assert.equal(res.status, 200, path);
    return res.json();
  };
  assert.equal(wa.paired(), false);
  await init();
  const first = await call('state');
  for (const key of ['amazonTag', 'magaluStore']) assert.equal(first.config[key], '');
  for (const key of ['autoConnect', 'enabled', 'groupsEnabled']) assert.equal(first.config[key], false);
  assert.equal(first.state.status, 'desconectado');
  assert.deepEqual(first.access, { shopee: false, tiktok: false });
  assert.deepEqual(first.saved, []);
  assert.deepEqual(first.events, []);
  for (const url of ['/', '/style.css', '/mark.svg', '/app.js', '/navegador.js']) {
    const res = await fetch(base + url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200, url);
    assert.ok((await res.text()).length);
  }
  await call('config', { amazonTag: 'exemplo-20' });
  const url = 'https://www.amazon.com.br/dp/B012345678';
  assert.equal((await call('convert', { url })).url, url + '?tag=exemplo-20');
  const result = await call('batch/prepare', { text: 'https://shopee.com.br/product/123/456' });
  assert.equal(result.store, 'shopee');
  assert.equal((await call('power', { enabled: false })).powered, false);
  assert.equal((await call('power', { enabled: true })).config.enabled, false);
  console.log('OK - primeira execução limpa, painel, Amazon, fila Shopee e controles locais.');
} finally {
  await wa.stop();
  await new Promise(resolve => server.close(resolve));
}
