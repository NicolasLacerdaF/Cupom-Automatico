import { normalizeMessageContent } from 'baileys';
import { extractLinks } from './link.js';

export function messageText(msg) {
  const m = normalizeMessageContent(msg?.message) || {};
  return m.conversation || m.extendedTextMessage?.text ||
    m.imageMessage?.caption || m.videoMessage?.caption || m.documentMessage?.caption || '';
}

// As reservas são feitas antes do primeiro await. Uma pausa ou edição invalida o envio pendente.
export function createBot({ getConfig, generate, record, now=Date.now,
  sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)) }) {
  const seen = new Set(), active = new Set(), lastSent = new Map();
  let sent = [];
  return async function handle(socket, msg, isCurrent) {
    const {remoteJid:jid,fromMe,id} = msg?.key || {};
    const cfg = getConfig();
    if (!cfg.enabled || !isCurrent() || fromMe || !id || !jid) return;
    const group = jid.endsWith('@g.us');
    if (group ? !cfg.groupsEnabled : !/@(s\.whatsapp\.net|lid)$/.test(jid)) return;
    const text = messageText(msg);
    if ((group || cfg.requireCommand) && !/^\s*\/link\s+/i.test(text)) return;
    if (!extractLinks(text).length) return;
    const key = jid+'|'+id;
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size>3000) seen.delete(seen.values().next().value);
    const time = now();
    sent = sent.filter(t=>time-t<3600000);
    for (const [chat,at] of lastSent) if (time-at>600000) lastSent.delete(chat);
    if (active.has(jid) || time-(lastSent.get(jid)??-Infinity)<cfg.cooldownSeconds*1000)
      return record('ignorado',{detail:'Intervalo entre pedidos na mesma conversa.'});
    if (active.size>=5 || sent.length+active.size>=cfg.maxPerHour)
      return record('ignorado',{detail:'Limite de respostas atingido.'});
    active.add(jid);
    const current = () => isCurrent() && cfg===getConfig() && cfg.enabled;
    try {
      const result = await generate(text);
      if (!current()) return;
      if (!result.ok) return record(result.code==='provider'?'erro':'pendente', result);
      if (result.store==='ml') return;
      if (cfg.delaySeconds) await sleep(cfg.delaySeconds*1000);
      if (!current()) return;
      // Sem prévia automática, evitando uma requisição ao link comissionado.
      await socket.sendMessage(jid, { text:result.message, linkPreview:null });
      lastSent.set(jid, now());
      sent.push(now());
      record('enviado',result);
    } catch {
      record('erro',{detail:'Falha ao processar ou enviar uma resposta.'});
    } finally {
      active.delete(jid);
    }
  };
}
