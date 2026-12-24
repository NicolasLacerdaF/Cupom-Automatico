import { productForBatch, validateManual } from './link.js';
import { InputError } from './settings.js';

function invalid(line, reason) {
  throw new InputError(`Na linha ${line}, ${reason}`);
}

function products(lines) {
  if (!lines.length) throw new InputError('Informe de 1 a 5 produtos da Shopee ou do Mercado Livre.');
  if (lines.length > 5) invalid(lines[5].line, 'o lote ultrapassou o limite de 5 produtos.');
  const seen = new Set();
  let store;
  return lines.map(({ raw, line }) => {
    const item = typeof raw === 'string' && productForBatch(raw.trim());
    if (!item) invalid(line, 'use somente o link completo do produto da Shopee ou do Mercado Livre, sem indicação.');
    if (store && store !== item.store) invalid(line, 'o produto é de outra loja. Prepare um lote separado.');
    if (seen.has(item.key)) invalid(line, 'o produto já aparece neste lote.');
    seen.add(item.key);
    store = item.store;
    return item;
  });
}

export function prepareBatch(text, saved = []) {
  const lines = typeof text === 'string' ? text.split(/\r\n?|\n/)
    .map((raw, index) => ({ raw, line: index + 1 })).filter(row => row.raw.trim()) : [];
  const items = products(lines).map(item => {
    const entry = saved.find(row => row.key === item.key);
    return { ...item, url: entry?.url || '' };
  });
  return { store: items[0].store, items };
}

// A referência de um link curto é o código no caminho. Mantemos a URL original ao salvar.
function shortCode(url) {
  const u = URL.parse(url);
  return u ? u.origin + u.pathname.replace(/\/$/, '') : url;
}

export function mergeBatch(rows, saved = []) {
  if (!Array.isArray(rows)) throw new InputError('Envie a lista de produtos e indicações confirmadas.');
  if (saved.length > 500) throw new InputError('A lista já ultrapassa o limite de 500 links salvos.');
  const items = products(Array.from(rows, (row, index) => ({ raw: row?.product, line: index + 1 })));
  const added = [];
  const owners = new Map(saved.map(row => [shortCode(row.url), row.key]));
  for (const [index, item] of items.entries()) {
    const line = index + 1;
    const url = rows[index].url;
    const entry = typeof url === 'string' && validateManual(item.product, url.trim());
    if (!entry) invalid(line, 'confira o link de afiliado gerado pela mesma loja.');
    const code = shortCode(entry.url);
    if (owners.has(code) && owners.get(code) !== entry.key) {
      invalid(line, 'o link de afiliado já está associado a outro produto.');
    }
    const previous = saved.find(row => row.key === entry.key);
    if (previous && previous.url !== entry.url) {
      invalid(line, 'já existe outra indicação salva para este produto. Confira o cadastro antes de alterar.');
    }
    if (!previous) {
      owners.set(code, entry.key);
      added.push(entry);
      if (saved.length + added.length > 500) invalid(line, 'o total ultrapassaria o limite de 500 links salvos.');
    }
  }
  return [...added, ...saved];
}
