import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadVault, saveVault } from '../vault.js';

const windows = { skip: process.platform !== 'win32' };
const credentials = {
  SHOPEE_APP_ID: '300000001', SHOPEE_SECRET: 'teste-ç-🔑\r\n$aspas"\'',
  TIKTOK_APP_KEY: 'chave-ficticia', TIKTOK_APP_SECRET: 'segredo-ficticio',
  TIKTOK_ACCESS_TOKEN: 'token-ficticio', TIKTOK_CAMPAIGN_ID: '7332840009596339923',
};

function directory(t) {
  const root = mkdtempSync(join(tmpdir(), 'cupom-vault-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'data');
  return { dir, file: join(dir, 'credentials.dpapi') };
}

test('Cofre ausente retorna objeto vazio sem criar arquivos', t => {
  const { dir } = directory(t);
  assert.deepEqual(loadVault(dir), {});
});

test('Cofre aceita apenas os seis campos de texto e protege o arquivo anterior', t => {
  const { dir, file } = directory(t);
  mkdirSync(dir);
  writeFileSync(file, 'anterior');
  for (const input of [null, [], 3, { EXTRA: 'token-ficticio' }, { SHOPEE_APP_ID: 42 },
    { TIKTOK_ACCESS_TOKEN: null }, JSON.parse('{"__proto__":"invalido"}')]) {
    assert.throws(() => saveVault(dir, input), { message: 'Não foi possível salvar as credenciais no cofre do Windows.' });
  }
  assert.equal(readFileSync(file, 'utf8'), 'anterior');
  assert.deepEqual(readdirSync(dir), ['credentials.dpapi']);
});

test('DPAPI preserva os seis campos, grava apenas dados protegidos e substitui sem mesclar', windows, t => {
  const { dir, file } = directory(t);
  saveVault(dir, credentials);
  const encrypted = readFileSync(file);
  for (const text of [...Object.keys(credentials), ...Object.values(credentials)]) {
    assert.equal(encrypted.includes(text), false);
  }
  assert.deepEqual(loadVault(dir), credentials);
  const next = { SHOPEE_APP_ID: 'outro-id' };
  saveVault(dir, next);
  assert.deepEqual(loadVault(dir), next);
  assert.deepEqual(readdirSync(dir), ['credentials.dpapi']);
});

test('Cofre recusa conteúdo sem proteção sem expor valores nem alterar o arquivo', t => {
  const { dir, file } = directory(t);
  mkdirSync(dir);
  const fake = JSON.stringify(credentials);
  writeFileSync(file, fake);
  assert.throws(() => loadVault(dir), { message: 'Não foi possível abrir o cofre. Verifique o arquivo e o usuário do Windows.' });
  assert.equal(readFileSync(file, 'utf8'), fake);
});

test('Cofre remove o temporário se não conseguir concluir a troca do arquivo', windows, t => {
  const { dir, file } = directory(t);
  mkdirSync(file, { recursive: true });
  assert.throws(() => saveVault(dir, credentials), /salvar as credenciais/);
  assert.deepEqual(readdirSync(dir), ['credentials.dpapi']);
  assert.deepEqual(readdirSync(file), []);
});
