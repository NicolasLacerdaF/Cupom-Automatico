// node scripts/avisos.js <pasta com npm ci --omit=dev> <arquivo de saída>
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [, , base, output] = process.argv;
if (!base || !output) throw Error('Informe a pasta do aplicativo e o destino do arquivo de avisos.');
const root = resolve(base);
const read = file => readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
const lock = JSON.parse(read(join(root, 'package-lock.json')));
const notices = [];

// Cada dependência aninhada tem sua própria entrada no lockfile.
function documents(dir, prefix = '') {
  const result = [];
  for (const file of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, file.name);
    if (file.isDirectory() && file.name !== 'node_modules') {
      result.push(...documents(path, prefix + file.name + '/'));
    } else if (file.isFile() && /^(?:licen[cs]e|notice|copying|copyright(?:notice)?|third[_-]party[_-]licen[cs]es?)(?:[-.][\w.-]+)?$/i.test(file.name)) {
      result.push(prefix + file.name);
    }
  }
  return result;
}

for (const path of Object.keys(lock.packages).sort()) {
  const dep = lock.packages[path];
  if (!path || dep.dev) continue;
  if (!path.startsWith('node_modules/') || path.split('/').some(p => !/^@?[\w.-]+$/.test(p) || p === '.' || p === '..'))
    throw Error('Caminho de dependência inesperado no lockfile.');
  const dir = join(root, path);
  if (dep.optional && !existsSync(dir)) continue;
  const pkg = JSON.parse(read(join(dir, 'package.json')));
  const id = pkg.name + '@' + pkg.version;
  if (dep.version !== pkg.version || !dep.license || dep.license !== pkg.license)
    throw Error('Versão ou licença diferente do lockfile em ' + path);
  const files = documents(dir).sort();
  const parts = [id + '  ·  ' + dep.license + '\n' + path];
  // Esses dois pacotes não trazem um arquivo LICENSE na raiz do tarball.
  if (id === 'cookie-signature@1.0.7') {
    const text = read(join(dir, 'Readme.md')).split(/^## License\s*$/im)[1];
    if (!text?.includes('Copyright (c) 2012 LearnBoost')) throw Error('Revise a licença de ' + id);
    parts.push('Readme.md · License\n' + text.trim().replaceAll('&lt;', '<').replaceAll('&gt;', '>'));
  } else if (id === 'baileys-core@0.6.1') {
    const main = join(root, 'node_modules', 'baileys');
    const parent = JSON.parse(read(join(main, 'package.json')));
    if (pkg.repository.url !== parent.repository.url?.replace(/^git\+/, '') ||
        pkg.repository.directory !== 'packages/core' || pkg.license !== parent.license ||
        !files.includes('THIRD_PARTY_LICENSES.md')) throw Error('Revise as licenças de ' + id);
    parts.push('Autor do módulo · ' + pkg.author +
      '\nLicença do projeto · https://github.com/WhiskeySockets/Baileys/blob/master/LICENSE' +
      '\nCópia local · baileys@' + parent.version + '/LICENSE\n\n' + read(join(main, 'LICENSE')).trim());
  } else if (!files.some(name => /^(?:licen[cs]e|copying)(?:[-.]|$)/i.test(name))) {
    throw Error('Sem licença na raiz. Revise os avisos de ' + id);
  }
  for (const file of files) {
    const text = read(join(dir, file)).trim();
    if (!text) throw Error('Aviso vazio em ' + path + '/' + file);
    parts.push(file + '\n\n' + text);
  }
  notices.push(parts.join('\n\n'));
}

if (!notices.length) throw Error('Nenhuma dependência instalada.');
const heading = 'Cupom Automático · Avisos de terceiros\n' + notices.length +
  ' dependências npm de produção, incluindo instalações aninhadas.\n' +
  'As licenças e os avisos do Node.js são distribuídos em arquivo separado.';
const contents = [heading, ...notices].join('\n\n' + '='.repeat(74) + '\n\n') + '\n';
writeFileSync(output, contents.replace(/\r?\n/g, '\r\n'), 'utf8');
console.log('OK - avisos gerados para', notices.length, 'dependências npm.');
