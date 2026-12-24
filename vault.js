import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const fields = new Set([
  'SHOPEE_APP_ID', 'SHOPEE_SECRET', 'TIKTOK_APP_KEY',
  'TIKTOK_APP_SECRET', 'TIKTOK_ACCESS_TOKEN', 'TIKTOK_CAMPAIGN_ID',
]);
const filename = 'credentials.dpapi';

function checked(values) {
  if (!values || ![Object.prototype, null].includes(Object.getPrototypeOf(values))) {
    throw new Error('Formato de credenciais inválido.');
  }
  const result = {};
  for (const key of Reflect.ownKeys(values)) {
    const value = Object.getOwnPropertyDescriptor(values, key).value;
    if (!fields.has(key) || typeof value !== 'string') throw new Error('Campo de credencial inválido.');
    result[key] = value;
  }
  return result;
}

// O comando é fixo. Somente os pipes de entrada e saída transportam os bytes.
function dpapi(operation, bytes) {
  if (process.platform !== 'win32') throw new Error('O cofre exige o Windows.');
  const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$buffer = [System.IO.MemoryStream]::new()',
    '[Console]::OpenStandardInput().CopyTo($buffer)',
    '$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser',
    '$data = [System.Security.Cryptography.ProtectedData]::' + operation + '($buffer.ToArray(), $null, $scope)',
    '[Console]::OpenStandardOutput().Write($data, 0, $data.Length)',
  ].join('; ');
  const result = spawnSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
    input: bytes, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, timeout: 10_000,
  });
  if (result.error || result.status !== 0 || !result.stdout?.length) {
    throw new Error('Falha na proteção de dados do Windows.');
  }
  return result.stdout;
}

export function loadVault(dataDir) {
  let encrypted;
  try {
    encrypted = readFileSync(join(dataDir, filename));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new Error('Não foi possível ler o cofre de credenciais.');
  }
  try {
    const bytes = dpapi('Unprotect', encrypted);
    try {
      return checked(JSON.parse(bytes.toString('utf8')));
    } finally {
      bytes.fill(0);
    }
  } catch {
    throw new Error('Não foi possível abrir o cofre. Verifique o arquivo e o usuário do Windows.');
  }
}

export function saveVault(dataDir, values) {
  let temporary;
  let created = false;
  try {
    const bytes = Buffer.from(JSON.stringify(checked(values)), 'utf8');
    let encrypted;
    try {
      encrypted = dpapi('Protect', bytes);
    } finally {
      bytes.fill(0);
    }
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    const target = join(dataDir, filename);
    temporary = target + '.' + randomUUID() + '.tmp';
    const fd = openSync(temporary, 'wx', 0o600);
    created = true;
    try {
      writeFileSync(fd, encrypted);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temporary, target);
  } catch {
    if (created) {
      try { unlinkSync(temporary); } catch {}
    }
    throw new Error('Não foi possível salvar as credenciais no cofre do Windows.');
  }
}
