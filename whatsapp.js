import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import {
  DEFAULT_CONNECTION_CONFIG, DisconnectReason, defaultReconnectPolicy, makeWASocket,
  useMultiFileAuthState, useSqliteAuthState
} from 'baileys';

const logger = DEFAULT_CONNECTION_CONFIG.logger.child({}, { level: 'silent' });

function hasSavedSession(legacy, dbPath, files) {
  // O Baileys também recupera o .bak se uma gravação anterior foi interrompida.
  for (const file of legacy) {
    try {
      return Boolean(JSON.parse(files.readFileSync(file, 'utf8'))?.me?.id);
    } catch { /* Tenta a cópia anterior. */ }
  }
  if (legacy.length || !files.existsSync(dbPath)) return false;
  // Um banco vazio pode ter sido criado sem que o QR tenha sido lido.
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return Boolean(db.prepare("SELECT json_extract(value, '$.me.id') AS id FROM creds WHERE key = '__creds__'").get()?.id);
  } finally {
    db.close();
  }
}

export function createWhatsApp(dataDir, onMessage, {
  makeSocket = makeWASocket, sqliteAuth = useSqliteAuthState, legacyAuth = useMultiFileAuthState,
  renderQR = QRCode.toDataURL, files = fs
} = {}) {
  const oldDir = path.resolve(dataDir, 'auth');
  const newDir = path.resolve(dataDir, 'auth-sqlite');
  const dbPath = path.join(newDir, 'session.db');
  const oldFiles = () => ['creds.json', 'creds.json.bak'].map(name => path.join(oldDir, name))
    .filter(file => files.existsSync(file));
  let info, active, pendingArchive;
  let tasks = Promise.resolve();
  function update(status, detail = '', number = null, qr = null) {
    info = { status, detail, number, qr };
  }
  update('desconectado');

  function paired() {
    if (pendingArchive || active?.revoked) return false;
    if (active) return Boolean(active.store.state.creds.me?.id);
    try {
      return hasSavedSession(oldFiles(), dbPath, files);
    } catch {
      update('erro', 'Não foi possível verificar a sessão salva do WhatsApp.');
      return false;
    }
  }

  // Uma única operação de abertura ou encerramento por vez, inclusive após um logout remoto.
  function enqueue(action) {
    tasks = tasks.then(action).catch(() => {
      update('erro', 'Não foi possível acessar a sessão do WhatsApp. Verifique a pasta de dados e tente novamente.');
    });
    return tasks;
  }
  function archiveRevoked() {
    if (!pendingArchive) return;
    if (files.existsSync(pendingArchive)) {
      if (files.lstatSync(pendingArchive).isSymbolicLink()) throw new Error('Pasta de sessão inválida.');
      files.renameSync(pendingArchive, pendingArchive + '-revogado-' + randomUUID());
    }
    pendingArchive = null;
  }
  async function release(session) {
    if (!session || active !== session) return;
    active = null;
    if (session.revoked) pendingArchive = session.dir;
    try {
      // destroy encerra o transporte e os timers sem desvincular a conta no celular.
      await session.socket?.destroy();
    } finally {
      await session.writes;
      session.store.close?.();
      archiveRevoked();
    }
  }

  function listen(session) {
    const { socket, store } = session;
    let revision = 0;
    let openedAt = 0;
    const live = () => active === session && !session.closing;
    function finish(status, detail) {
      if (!live()) return;
      session.closing = true;
      update(status, detail);
      void enqueue(() => release(session));
    }
    socket.ev.on('creds.update', () => {
      if (!live()) return;
      session.writes = session.writes.then(() => store.saveCreds()).catch(() => {
        finish('erro', 'Não foi possível salvar a sessão do WhatsApp. Confira o espaço em disco.');
      });
    });

    socket.ev.on('connection.update', ({ connection, lastDisconnect, qr, isNewLogin }) => {
      if (!live()) return;
      if (connection === 'close') {
        revision++;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        if (statusCode === DisconnectReason.loggedOut) {
          session.revoked = true;
          finish('desconectado', 'Sessão encerrada no celular. Conecte novamente para gerar outro QR Code.');
          return;
        }
        // O próprio Baileys reconecta após o pareamento (515) e nas quedas de rede.
        const retry = defaultReconnectPolicy({
          statusCode, initiatedBy: lastDisconnect?.initiatedBy,
          isLoggedIn: Boolean(store.state.creds.me?.id), attempt: 1
        });
        if (retry !== false) update('conectando', 'Reconectando ao WhatsApp…');
        else if (statusCode === DisconnectReason.connectionReplaced) {
          finish('desconectado', 'Outra instância está usando esta sessão. Feche-a antes de reconectar.');
        } else if (info.status === 'qr' && statusCode === DisconnectReason.timedOut) {
          finish('desconectado', 'QR Code expirado. Conecte novamente para gerar outro.');
        } else finish('erro', 'Conexão com o WhatsApp encerrada. Verifique a rede e tente novamente.');
        return;
      }
      if (connection === 'open') {
        revision++;
        openedAt = Math.floor(Date.now() / 1000);
        const number = socket.user?.id?.split(/[:@]/)[0];
        update('conectado', '', number ? '•••• ' + number.slice(-4) : null);
        return;
      }
      if (connection === 'connecting' || isNewLogin) {
        revision++;
        update('conectando');
      }
      if (qr && info.status !== 'conectado') {
        const token = ++revision;
        update('conectando');
        Promise.resolve().then(() => renderQR(qr, { width: 320, margin: 4 })).then(image => {
          if (live() && token === revision) update('qr', '', null, image);
        }).catch(() => {
          if (token === revision) finish('erro', 'Não foi possível gerar o QR Code. Tente novamente.');
        });
      }
    });

    socket.ev.on('messages.upsert', ({ messages, type, requestId }) => {
      if (type !== 'notify' || requestId || !Array.isArray(messages)) return;
      const token = revision;
      const isCurrent = () => live() && token === revision && info.status === 'conectado';
      for (const msg of messages) {
        if (!isCurrent()) break;
        if (!msg?.key || msg.key.fromMe || !(Number(msg.messageTimestamp) >= openedAt)) continue;
        Promise.resolve().then(() => isCurrent() && onMessage(socket, msg, isCurrent)).catch(() => {
          if (isCurrent()) info.detail = 'Não foi possível processar uma das mensagens recebidas.';
        });
      }
    });
    // A promessa só resolve depois do login. O painel precisa continuar livre para exibir o QR.
    Promise.resolve(socket.connect()).catch(() => finish('erro', 'Falha ao conectar ao WhatsApp. Tente novamente.'));
  }

  function start() {
    return enqueue(async () => {
      if (active && !active.closing) return;
      await release(active);
      archiveRevoked();
      update('conectando');
      const dir = oldFiles().length ? oldDir : newDir;
      files.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const store = dir === oldDir ? await legacyAuth(dir) : await sqliteAuth({ dbPath, driver: 'node:sqlite' });
      active = { store, dir, writes: Promise.resolve() };
      try {
        active.socket = makeSocket({
          autoConnect: false, auth: store.state, logger, markOnlineOnConnect: false,
          syncFullHistory: false, emitOwnEvents: false
        });
        listen(active);
      } catch {
        await release(active);
        update('erro', 'Não foi possível iniciar a conexão com o WhatsApp.');
      }
    });
  }

  function stop() {
    return enqueue(async () => {
      update('desconectado');
      await release(active);
    });
  }

  return { status: () => ({ ...info }), start, stop, paired };
}
