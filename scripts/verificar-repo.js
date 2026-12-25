// Confere o índice do Git, inclusive antes do primeiro commit. Não percorre pastas pessoais.
import { execFileSync } from 'node:child_process';
import { posix, resolve } from 'node:path';
import assert from 'node:assert/strict';

const cwd = resolve(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const files = new Map();
const allowed = /^(?:\.gitattributes|\.gitignore|\.github\/workflows\/[\w-]+\.yml|[\w-]+\.(?:js|md)|COMO USAR\.txt|LICENSE\.txt|Iniciar\.bat|package(?:-lock)?\.json|docs\/[\w-]+\.md|test\/[\w-]+\.test\.js|installer\/(?:Launcher\.cs|icone\.ps1|setup\.nsi)|scripts\/[\w-]+\.(?:ps1|js)|public\/[\w-]+\.(?:js|html|svg|css))$/;
const sensitive = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[\w]{40,}|npm_[\w]{30,})|https:\/\/[^/\s]+:[^/\s]+@github\.com|[A-Za-z]:\\Users\\/i;

for (const entry of git('ls-files', '-s', '-z').split('\0').filter(Boolean)) {
  const [metadata, file] = entry.split('\t', 2);
  const [mode, hash, stage] = metadata.split(' ');
  if (!allowed.test(file) || !['100644','100755'].includes(mode) || stage !== '0') {
    throw Error('Arquivo ou tipo fora da lista de publicação. Revise o índice do Git.');
  }
  const text = git('cat-file', 'blob', hash);
  if (sensitive.test(text) || text.includes('\0')) throw Error('Revise dados sensíveis em ' + file);
  files.set(file, text);
}
const pkg = JSON.parse(files.get('package.json'));
const lock = JSON.parse(files.get('package-lock.json'));
assert.equal(pkg.private, true);
assert.equal(pkg.license, 'SEE LICENSE IN LICENSE.txt');
assert.equal(lock.packages[''].license, pkg.license);
const license = files.get('LICENSE.txt');
assert.ok(license?.includes('© 2026 Nicolas Lacerda (@NicolasLacerdaF)'));
assert.ok(license.includes('contrato individual escrito'));
assert.ok(files.get('README.md')?.includes('](LICENSE.txt)'));
assert.equal(pkg.version, lock.version);
assert.equal(pkg.version, lock.packages[''].version);
for (const dep of Object.values(lock.packages)) {
  if (dep.resolved) {
    assert.ok(dep.resolved.startsWith('https://registry.npmjs.org/'));
    assert.ok(dep.integrity?.startsWith('sha512-'));
  }
}
let links = 0;
for (const [path, text] of files) {
  if (!path.endsWith('.md')) continue;
  for (const [, href] of text.matchAll(/\]\(([^)\n]+)\)/g)) {
    if (/^(?:https?:|#)/.test(href)) continue;
    const target = posix.join(posix.dirname(path), decodeURIComponent(href.split('#')[0]));
    assert.ok(files.has(target) || (target.endsWith('/') && [...files.keys()].some(p => p.startsWith(target))),
      'Referência ausente em ' + path + ' para ' + target);
    links++;
  }
}
console.log('OK -', files.size, 'arquivos do índice e', links, 'referências locais conferidos.');
