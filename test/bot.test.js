import test from 'node:test';
import assert from 'node:assert/strict';
import { createBot, messageText } from '../bot.js';
import { convert, validateManual } from '../link.js';
import { defaults } from '../settings.js';

const amazon = 'https://www.amazon.com.br/dp/B012345678';
const ml = 'https://www.mercadolivre.com.br/p/MLB123456';
const direct = '111@s.whatsapp.net';
const device = '222@lid';
const group = '333@g.us';
const ok = { ok: true, store: 'amazon', message: 'Mensagem de teste' };

function fixture(options = {}) {
  let config = { ...defaults, amazonTag: 'teste-20', enabled: true, delaySeconds: 0, ...options.config };
  let time = 0, nextId = 0;
  const events = [], sent = [], inputs = [], delays = [];
  const network = [];
  const request = async url => { network.push(url); throw new Error('Rede desativada'); };
  const generate = options.generate ?? (text => convert(text, config, {
    whatsapp: true, saved: options.saved, request
  }));
  const socket = {
    async sendMessage(jid, payload) {
      await options.send?.(jid, payload);
      sent.push({ jid, payload });
    }
  };
  const handle = createBot({
    getConfig: () => config, now: () => time,
    generate(text) { inputs.push(text); return generate(text); },
    sleep(ms) { delays.push(ms); return options.sleep?.(ms); },
    record(type, result) { events.push({ type, result }); }
  });
  function receive({ jid = direct, id = String(++nextId), fromMe = false, text = amazon,
    message = { conversation: text }, current = () => true } = {}) {
    return handle(socket, { key: { remoteJid: jid, id, fromMe }, message }, current);
  }
  return {
    receive, inputs, sent, events, network, delays,
    edit(patch) { config = { ...config, ...patch }; },
    advance(ms) { time += ms; },
    history: () => events.map(event => event.type)
  };
}

test('Bot lê texto e legendas, incluindo mensagens temporárias, sem reutilizar citações', () => {
  for (const message of [
    { conversation: amazon }, { extendedTextMessage: { text: amazon } },
    { imageMessage: { caption: amazon } }, { videoMessage: { caption: amazon } },
    { documentMessage: { caption: amazon } },
    { ephemeralMessage: { message: { extendedTextMessage: { text: amazon } } } },
    { documentWithCaptionMessage: { message: { documentMessage: { caption: amazon } } } }
  ]) assert.equal(messageText({ message }), amazon);
  assert.equal(messageText({ message: { extendedTextMessage: {
    text: 'Obrigado', contextInfo: { quotedMessage: { conversation: amazon } }
  } } }), 'Obrigado');
  assert.equal(messageText({ message: { audioMessage: {} } }), '');
  assert.equal(messageText(null), '');
});

test('Bot descarta mensagens próprias, incompletas, de canais, sem produto ou de sessão encerrada', async () => {
  const f = fixture();
  for (const input of [
    { fromMe: true }, { id: '' }, { jid: '' }, { jid: 'status@broadcast' }, { jid: '123@broadcast' },
    { jid: '123@newsletter' }, { jid: '123@dominio.invalid' }, { current: () => false },
    { text: 'Olá' }, { text: 'https://amazon.com.br.exemplo.invalid/dp/B012345678' },
    { message: { reactionMessage: { text: amazon } } }
  ]) await f.receive(input);
  f.edit({ enabled: false });
  await f.receive();
  assert.deepEqual([f.inputs, f.sent, f.events], [[], [], []]);
});

test('Bot exige /link em grupos habilitados e respeita a opção de comando no privado', async () => {
  const f = fixture();
  const command = '  /LINK\n' + amazon;
  await f.receive({ jid: group, text: command });
  f.edit({ groupsEnabled: true });
  await f.receive({ jid: group });
  await f.receive({ jid: group, text: 'oi /link ' + amazon });
  await f.receive({ jid: group, text: '/linkar ' + amazon });
  await f.receive({ jid: group, message: { imageMessage: { caption: command } } });
  f.edit({ requireCommand: true });
  await f.receive();
  await f.receive({ text: command });
  assert.deepEqual(f.inputs, [command, command]);
  assert.deepEqual(f.sent.map(s => s.jid), [group, direct]);
});

test('Bot envia a indicação Amazon sem prévia e deduplica pelo par conversa e mensagem', async () => {
  const f = fixture({ config: { cooldownSeconds: 0 } });
  for (const jid of [direct, direct, device, device]) await f.receive({ jid, id: 'mesmo-id' });
  assert.deepEqual(f.history(), ['enviado', 'enviado']);
  assert.deepEqual(f.sent.map(s => s.jid), [direct, device]);
  for (const { payload } of f.sent) {
    assert.equal(payload.linkPreview, null);
    assert.ok(payload.text.includes(amazon + '?tag=teste-20'));
    assert.match(payload.text, /#publi/);
  }
  assert.deepEqual(f.network, []);
});

test('Bot cancela uma conversão anterior à pausa mesmo se reativado antes da conclusão', async () => {
  const gate = Promise.withResolvers();
  const f = fixture({ generate: () => gate.promise, config: { maxPerHour: 1 } });
  const first = f.receive();
  f.edit({ enabled: false });
  await f.receive();
  f.edit({ enabled: true });
  gate.resolve(ok);
  await first;
  assert.equal(f.sent.length, 0);
  await f.receive();
  assert.equal(f.inputs.length, 2);
  assert.deepEqual(f.history(), ['enviado']);
});

test('Bot revalida as regras e a conexão depois do atraso de envio', async () => {
  for (const reason of ['pause', 'edit', 'disconnect']) {
    let active = true;
    const f = fixture({
      config: { delaySeconds: 2, groupsEnabled: true },
      sleep() {
        if (reason === 'pause') f.edit({ enabled: false });
        if (reason === 'edit') f.edit({ groupsEnabled: false });
        if (reason === 'disconnect') active = false;
      }
    });
    await f.receive({ jid: group, text: '/link ' + amazon, current: () => active });
    assert.deepEqual(f.delays, [2000]);
    assert.deepEqual(f.sent, []);
    assert.deepEqual(f.history(), []);
  }
});

test('Bot reserva uma conversão por conversa e no máximo cinco ao mesmo tempo', async () => {
  const gate = Promise.withResolvers();
  const f = fixture({ generate: () => gate.promise });
  const runs = [f.receive({ id: 'a' }), f.receive({ id: 'a' }), f.receive({ id: 'b' })];
  for (let i = 1; i <= 5; i++) runs.push(f.receive({ jid: i + '@lid' }));
  assert.equal(f.inputs.length, 5);
  assert.deepEqual(f.history(), ['ignorado', 'ignorado']);
  assert.match(f.events[0].result.detail, /Intervalo/);
  assert.match(f.events[1].result.detail, /Limite/);
  gate.resolve(ok);
  await Promise.all(runs);
  assert.equal(f.sent.length, 5);
  await f.receive({ jid: '5@lid' });
  assert.equal(f.sent.length, 6);
});

test('Bot conta envios pendentes no limite global e libera cada vaga após uma hora', async () => {
  const gate = Promise.withResolvers();
  const f = fixture({ config: { maxPerHour: 1 }, send: () => gate.promise });
  const first = f.receive();
  const second = f.receive({ jid: device });
  gate.resolve();
  await Promise.all([first, second]);
  f.advance(3_599_999);
  await f.receive({ jid: device });
  f.advance(1);
  await f.receive({ jid: device });
  assert.deepEqual(f.history(), ['ignorado', 'enviado', 'ignorado', 'enviado']);
  assert.deepEqual(f.sent.map(s => s.jid), [direct, device]);
});

test('Bot limita o intervalo por conversa a partir do envio bem-sucedido', async () => {
  const f = fixture({ config: { cooldownSeconds: 30, delaySeconds: 2 }, sleep: ms => f.advance(ms) });
  await f.receive();
  f.advance(29_999);
  await f.receive();
  f.advance(1);
  await f.receive();
  assert.deepEqual(f.history(), ['enviado', 'ignorado', 'enviado']);
});

test('Bot não envia Mercado Livre, inclusive quando existe indicação manual salva', async () => {
  const entry = validateManual(ml, 'https://meli.la/Exemplo');
  assert.ok(entry);
  const f = fixture({ saved: [entry] });
  await f.receive({ text: ml });
  assert.deepEqual(f.history(), ['pendente']);
  assert.equal(f.events[0].result.code, 'manual');
  assert.deepEqual([f.sent, f.network], [[], []]);
  const fallback = fixture({ generate: () => ({ ...ok, store: 'ml', source: 'saved' }) });
  await fallback.receive({ text: ml });
  assert.deepEqual(fallback.sent, []);
  assert.ok(!fallback.history().includes('enviado'));
});

test('Bot registra pendências e erros sem consumir a cota nem devolver links sem indicação', async () => {
  const jobs = [
    () => ({ ok: false, code: 'setup' }), () => ({ ok: false, code: 'provider' }),
    () => { throw new Error('dado privado'); }, () => ok
  ];
  const f = fixture({ config: { maxPerHour: 1 }, generate: () => jobs.shift()() });
  for (let i = 0; i < 4; i++) await f.receive();
  assert.deepEqual(f.history(), ['pendente', 'erro', 'erro', 'enviado']);
  assert.equal(f.sent.length, 1);
  assert.doesNotMatch(JSON.stringify(f.events), /dado privado/);
});

test('Bot libera a reserva após falha de envio e não repete a mensagem que falhou', async () => {
  let attempts = 0;
  const f = fixture({ config: { maxPerHour: 1 }, send() {
    if (!attempts++) throw new Error('detalhe privado');
  } });
  for (const id of ['a', 'a', 'b']) await f.receive({ id });
  assert.equal(attempts, 2);
  assert.deepEqual(f.history(), ['erro', 'enviado']);
  assert.doesNotMatch(JSON.stringify(f.events), /detalhe privado/);
});
