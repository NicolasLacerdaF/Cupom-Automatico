import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { setImmediate as tick } from 'node:timers/promises';
import { makeWASocket, useSqliteAuthState } from 'baileys';
import { createWhatsApp } from '../whatsapp.js';

const user = { id: '5511999991234:42@s.whatsapp.net' };
const close = (socket, code, initiatedBy = 'server') => socket.ev.emit('connection.update', {
  connection: 'close', lastDisconnect: { initiatedBy, error: { output: { statusCode: code } } }
});
const open = socket => socket.ev.emit('connection.update', { connection: 'open' });
const notify = (socket, messages, props = {}) => socket.ev.emit('messages.upsert', { messages, type: 'notify', ...props });
const current = () => ({ key: { id: 'm1', fromMe: false }, messageTimestamp: Math.floor(Date.now() / 1000) });

// Sistema de arquivos e transporte simulados. Nenhum teste abre a sessão pessoal ou a rede.
function fixture({ legacy = false, onMessage = () => {}, ...overrides } = {}) {
  const base = path.resolve('sessao-em-memoria');
  const old = path.join(base, 'auth');
  const creds = path.join(old, 'creds.json');
  const entries = new Set(legacy ? [old, creds] : []);
  const sockets = [], archives = [], stores = [];
  const files = {
    existsSync: name => entries.has(name),
    lstatSync: () => ({ isSymbolicLink: () => false }),
    readFileSync: () => JSON.stringify({ me: user }),
    mkdirSync: name => entries.add(name),
    renameSync(from, to) {
      archives.push([from, to]);
      for (const entry of entries) if (entry === from || entry.startsWith(from + path.sep)) entries.delete(entry);
      entries.add(to);
    }
  };
  function store(source) {
    const result = {
      source, state: { creds: typeof source === 'string' ? { me: user } : {} },
      saved: 0, closed: 0,
      async saveCreds() { result.saved++; },
      close() { result.closed++; }
    };
    stores.push(result);
    return result;
  }
  const wa = createWhatsApp(base, onMessage, {
    files, legacyAuth: store, sqliteAuth: store, renderQR: async () => 'data:image/png;base64,qr',
    makeSocket(config) {
      const login = Promise.withResolvers();
      const socket = {
        config, user, ev: new EventEmitter(), attempts: 0, destroyed: 0, login,
        connect() { this.attempts++; return login.promise; },
        async destroy() { this.destroyed++; login.reject(new Error('conexão encerrada')); }
      };
      sockets.push(socket);
      return socket;
    },
    ...overrides
  });
  return { wa, archives, sockets, stores, base, old };
}

test('WhatsApp abre sob demanda, sem bloquear pelo QR, e preserva a sessão no encerramento', { timeout: 2000 }, async () => {
  const { wa, sockets, stores, archives, base } = fixture();
  assert.equal(wa.paired(), false);
  assert.equal(wa.status().status, 'desconectado');
  await Promise.all([wa.start(), wa.start()]);
  assert.equal(wa.status().status, 'conectando');
  assert.equal(sockets.length, 1);
  const [socket] = sockets;
  assert.equal(socket.attempts, 1);
  assert.equal(socket.config.autoConnect, false);
  assert.equal(socket.config.logger.level, 'silent');
  assert.equal(socket.config.syncFullHistory, false);
  assert.deepEqual(stores[0].source, { dbPath: path.join(base, 'auth-sqlite', 'session.db'), driver: 'node:sqlite' });
  socket.ev.emit('connection.update', { qr: 'não exibir em texto' });
  await tick();
  assert.equal(wa.status().status, 'qr');
  assert.match(wa.status().qr, /^data:image\/png/);
  stores[0].state.creds.me = user;
  socket.ev.emit('creds.update', {});
  socket.ev.emit('connection.update', { isNewLogin: true });
  assert.equal(wa.status().qr, null);
  close(socket, 515);
  assert.equal(wa.status().status, 'conectando');
  open(socket);
  assert.equal(wa.paired(), true);
  assert.equal(wa.status().status, 'conectado');
  assert.equal(wa.status().number, '•••• 1234');
  await wa.stop();
  assert.equal(stores[0].saved, 1);
  assert.equal(stores[0].closed, 1);
  assert.equal(socket.destroyed, 1);
  assert.equal(wa.status().status, 'desconectado');
  assert.deepEqual(archives, []);
});

test('WhatsApp só entrega novas notificações e invalida respostas pendentes ao reconectar', async () => {
  const received = [];
  const { wa, sockets } = fixture({ legacy: true, onMessage: (...args) => received.push(args) });
  await wa.start();
  const [socket] = sockets;
  notify(socket, [current()]);
  open(socket);
  notify(socket, [current()], { type: 'append' });
  notify(socket, [current()], { requestId: 'histórico' });
  const msg = current();
  notify(socket, [null, { ...msg, messageTimestamp: 1 }, { ...msg, key: { fromMe: true } }, msg]);
  await tick();
  assert.equal(received.length, 1);
  const [source, delivered, isCurrent] = received[0];
  assert.equal(source, socket);
  assert.equal(delivered, msg);
  assert.equal(isCurrent(), true);
  close(socket, 408, 'transport');
  assert.equal(wa.status().status, 'conectando');
  assert.equal(isCurrent(), false);
  open(socket);
  assert.equal(isCurrent(), false);
  notify(socket, [current()]);
  await tick();
  assert.equal(received[1][2](), true);
  await wa.stop();
  assert.equal(received[1][2](), false);
  open(socket);
  assert.equal(wa.status().status, 'desconectado');
});

test('WhatsApp arquiva somente a sessão revogada e aceita outro pareamento após logout', async () => {
  for (const legacy of [true, false]) {
    const { wa, sockets, stores, archives, old, base } = fixture({ legacy });
    assert.equal(wa.paired(), legacy);
    await wa.start();
    if (legacy) assert.equal(stores[0].source, old);
    open(sockets[0]);
    close(sockets[0], 401);
    assert.equal(wa.paired(), false);
    await wa.start();
    assert.equal(archives.length, 1);
    const dir = legacy ? old : path.join(base, 'auth-sqlite');
    assert.equal(archives[0][0], dir);
    assert.ok(archives[0][1].startsWith(dir + '-revogado-'));
    assert.equal(stores[0].closed, 1);
    assert.equal(stores[1].source.driver, 'node:sqlite');
    sockets[1].ev.emit('connection.update', { qr: 'nova sessão' });
    await tick();
    assert.equal(wa.status().status, 'qr');
    await wa.stop();
  }
});

test('WhatsApp preserva os dados após conflito de sessão e ignora QR atrasado', async () => {
  const delayed = Promise.withResolvers();
  const { wa, sockets, archives } = fixture({ legacy: true, renderQR: () => delayed.promise });
  await wa.start();
  sockets[0].ev.emit('connection.update', { qr: 'teste' });
  open(sockets[0]);
  delayed.resolve('imagem antiga');
  await tick();
  assert.equal(wa.status().qr, null);
  close(sockets[0], 440);
  await wa.stop();
  assert.deepEqual(archives, []);
  assert.ok(wa.paired());
});

test('WhatsApp trata falhas assíncronas sem expor conteúdo de mensagens ou credenciais', async () => {
  const fail = async () => { throw new Error('não divulgar'); };
  const { wa, sockets, stores } = fixture({ onMessage: fail });
  await wa.start();
  sockets[0].login.reject(new Error('não divulgar'));
  await tick();
  assert.equal(wa.status().status, 'erro');
  assert.doesNotMatch(wa.status().detail, /não divulgar/);
  await wa.start();
  open(sockets[1]);
  notify(sockets[1], [current()]);
  await tick();
  assert.match(wa.status().detail, /processar/);
  stores[1].saveCreds = fail;
  sockets[1].ev.emit('creds.update', {});
  await tick();
  assert.equal(wa.status().status, 'erro');
  assert.doesNotMatch(wa.status().detail, /não divulgar/);
  assert.equal(stores[1].closed, 1);
  await wa.stop();
});

test('WhatsApp cria e encerra o socket instalado com SQLite em memória e transporte desativado', async () => {
  let socket;
  const { wa } = fixture({
    sqliteAuth: opts => useSqliteAuthState({ ...opts, dbPath: ':memory:' }),
    makeSocket(config) {
      if (config.autoConnect !== false) throw new Error('Teste sem rede');
      socket = makeWASocket(config);
      return { ...socket, connect: async () => {} };
    }
  });
  await wa.start();
  assert.equal(socket?.status, 'idle');
  await wa.stop();
  assert.equal(socket.status, 'destroyed');
});
