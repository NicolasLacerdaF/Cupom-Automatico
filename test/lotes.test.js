import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareBatch, mergeBatch } from '../lotes.js';
import { InputError } from '../settings.js';
import { validateManual } from '../link.js';

const row = n => ({
  product: 'https://shopee.com.br/product/123/' + n,
  url: 'https://s.shopee.com.br/Ficticio' + n
});
const savedRow = n => validateManual(row(n).product, row(n).url);
const ml = { product: 'https://www.mercadolivre.com.br/p/MLB123456', url: 'https://meli.la/Ficticio' };
const alternate = 'https://www.shopee.com.br/Caneta-i.123.1';
const rows = Array.from({ length: 6 }, (_, i) => row(i + 1));
const text = list => list.map(item => item.product).join('\r\n');
function invalid(action, line, expected = /./) {
  assert.throws(action, error => {
    assert.ok(error instanceof InputError);
    assert.match(error.message, new RegExp('linha ' + line + '\\b', 'i'));
    assert.match(error.message, expected);
    return true;
  });
}

test('Lote prepara cinco produtos sem rede e identifica indicações salvas pelo produto', t => {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Não deve haver acesso à rede.'));
  const saved = Object.freeze([Object.freeze(savedRow(1))]);
  const source = '  ' + alternate + '?origem=teste  \r\n\r\n' + text(rows.slice(1, 5)) + '\r\n';
  const result = prepareBatch(source, saved);
  assert.equal(result.store, 'shopee');
  assert.deepEqual(result.items, rows.slice(0, 5).map(({ product, url }, i) => ({
    store: 'shopee', id: '123/' + (i + 1), key: 'shopee:123/' + (i + 1), product, url: i ? '' : url
  })));
  const next = mergeBatch(rows.slice(0, 5), saved);
  assert.deepEqual(next, [2, 3, 4, 5, 1].map(savedRow));
  assert.equal(network.mock.callCount(), 0);
});

test('Lote do Mercado Livre distingue catálogo e anúncio e mantém links de outras lojas', () => {
  const listing = {
    product: 'https://produto.mercadolivre.com.br/MLB-123456-produto-de-teste-_JM',
    url: 'https://www.mercadolivre.com.br/sec/Ficticio2'
  };
  const saved = [savedRow(1)];
  const batch = prepareBatch(text([ml, listing]), saved);
  assert.equal(batch.store, 'ml');
  assert.notEqual(batch.items[0].key, batch.items[1].key);
  const next = mergeBatch([ml, listing], saved);
  assert.deepEqual(next.map(e => e.url), [ml.url, listing.url, saved[0].url]);
  assert.equal(prepareBatch(ml.product, next).items[0].url, ml.url);
});

test('Lotes vazios, entradas malformadas e mais de cinco produtos resultam em InputError', () => {
  for (const value of [null, undefined, 1, {}, [], '', ' \n\t ']) {
    assert.throws(() => prepareBatch(value), InputError);
    assert.throws(() => mergeBatch(value), InputError);
  }
  invalid(() => prepareBatch(text(rows)), 6, /5/);
  invalid(() => mergeBatch(rows), 6, /5/);
  for (const value of [null, {}, [], { product: 123 }, { product: row(1).product, url: [] }]) {
    invalid(() => mergeBatch([value]), 1);
  }
});

test('Lote exige endereço completo por linha e indica a posição original do erro', () => {
  for (const product of [
    'https://affiliate.shopee.com.br/offer/custom_link', row(1).url, ml.url,
    'https://shopee.com.br.exemplo.invalid/product/123/1', 'https://www.amazon.com.br/dp/B123456789',
    'https://www.magazineluiza.com.br/p/abcd1234', row(1).product + '?affiliate_id=teste',
    row(1).product + ' ' + row(2).product, 'Produto ' + row(1).product
  ]) {
    invalid(() => prepareBatch('\n' + row(2).product + '\n\n' + product), 4);
    invalid(() => mergeBatch([row(2), { product, url: row(1).url }]), 2);
  }
});

test('Preparação e gravação rejeitam mistura de lojas ou repetição do mesmo produto', () => {
  for (const other of [ml, { ...row(2), product: alternate }, row(1)]) {
    const input = [row(1), other];
    invalid(() => prepareBatch(text(input)), 2, /loja|já aparece/);
    invalid(() => mergeBatch(input), 2, /loja|já aparece/);
  }
});

test('Gravação valida as indicações novamente e não aceita metadados de produto fornecidos pelo cliente', () => {
  for (const url of [ml.url, '', '  ', row(1).product, 'http://s.shopee.com.br/Ficticio', 'https://exemplo.invalid/xyz']) {
    invalid(() => mergeBatch([{ ...row(1), url }]), 1, /afiliado/);
  }
  const forged = Object.freeze({ ...row(1), product: alternate, key: 'ml:outro', store: 'ml', id: 'inventado' });
  assert.deepEqual(mergeBatch([forged]), [savedRow(1)]);
});

test('Lote impede reutilização de um código curto para outro produto no lote ou na lista salva', () => {
  for (const suffix of ['', '/', '?origem=teste', '#trecho']) {
    const conflict = { ...row(2), url: row(1).url + suffix };
    invalid(() => mergeBatch([row(1), conflict]), 2, /outro produto/);
    invalid(() => mergeBatch([conflict], [savedRow(1)]), 1, /outro produto/);
  }
});

test('Gravação idempotente preserva a lista original e rejeita troca de indicação sem salvamento parcial', () => {
  const saved = Object.freeze([Object.freeze(savedRow(1))]);
  const next = mergeBatch([{ ...row(1), product: alternate }], saved);
  assert.notEqual(next, saved);
  assert.deepEqual(next, saved);
  invalid(() => mergeBatch([row(2), { ...row(1), url: row(3).url }], saved), 2, /outra indicação/);
  assert.deepEqual(saved, [savedRow(1)]);
});

test('Lote respeita 500 cadastros e conta apenas as novas indicações', () => {
  const saved = Array.from({ length: 499 }, (_, i) => savedRow(i + 1));
  invalid(() => mergeBatch([row(500), row(501)], saved), 2, /500/);
  assert.equal(saved.length, 499);
  const full = mergeBatch([row(1), row(500)], saved);
  assert.equal(full.length, 500);
  assert.deepEqual(mergeBatch([row(500)], full), full);
  invalid(() => mergeBatch([row(501)], full), 1, /500/);
  assert.throws(() => mergeBatch([row(500)], [...full, savedRow(501)]), InputError);
});
