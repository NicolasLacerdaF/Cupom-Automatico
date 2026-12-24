import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { validTag, validateManual } from './link.js';

export const defaults = Object.freeze({
  version:2, amazonTag:'', magaluStore:'', enabled:false, groupsEnabled:false, requireCommand:false,
  autoConnect:false, delaySeconds:2, cooldownSeconds:30, maxPerHour:40,
  messageTemplate:'Aqui está o produto na {loja}!\n{link}'
});

export class InputError extends Error {}

export function updateConfig(current, patch) {
  const next = { ...current };
  for (const name of ['enabled','groupsEnabled','requireCommand','autoConnect']) {
    if (!Object.hasOwn(patch,name)) continue;
    if (typeof patch[name]!=='boolean') throw new InputError('Opção inválida.');
    next[name] = patch[name];
  }
  for (const [name,min,max] of [['delaySeconds',0,15],['cooldownSeconds',0,600],['maxPerHour',1,200]]) {
    if (!Object.hasOwn(patch,name)) continue;
    const value = patch[name];
    if (!Number.isInteger(value) || value<min || value>max) throw new InputError('Confira os limites e use números inteiros.');
    next[name] = value;
  }
  for (const name of ['amazonTag','magaluStore','messageTemplate']) {
    if (!Object.hasOwn(patch,name)) continue;
    if (typeof patch[name]!=='string') throw new InputError('Valor de configuração inválido.');
    next[name] = patch[name].trim();
  }
  next.magaluStore = next.magaluStore.toLowerCase();
  if (next.amazonTag && !validTag(next.amazonTag)) throw new InputError('Use o ID de rastreamento da Amazon Brasil terminado em -20.');
  if (next.magaluStore && !/^[a-z0-9_-]{1,100}$/.test(next.magaluStore))
    throw new InputError('Use apenas o nome da loja Magalu, sem o endereço.');
  if (!next.messageTemplate.includes('{link}') || next.messageTemplate.length>500 || /https?:\/\//i.test(next.messageTemplate))
    throw new InputError('Mantenha {link} na mensagem e remova URLs fixas. Limite de 500 caracteres.');
  return next;
}

export function writeData(file, value) {
  const temp = file+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(temp, JSON.stringify(value,null,2)+'\n', { mode:0o600, flag:'wx', flush:true });
  fs.renameSync(temp,file);
}

export function readData(dir) {
  fs.mkdirSync(dir,{recursive:true});
  const configFile = path.join(dir,'config.json'), savedFile = path.join(dir,'links.json');
  let config = {...defaults}, saved = [];
  if (fs.existsSync(configFile)) {
    const raw = JSON.parse(fs.readFileSync(configFile,'utf8').replace(/^\uFEFF/,''));
    if (raw.version===2) config = updateConfig(defaults,raw);
    else {
      const copy = path.join(dir,'config-v1.json');
      if (!fs.existsSync(copy)) fs.copyFileSync(configFile,copy,fs.constants.COPYFILE_EXCL);
      for (const key of ['delaySeconds','cooldownSeconds','maxPerHour']) {
        if (Number.isInteger(raw[key])) config = updateConfig(config,{[key]:raw[key]});
      }
      if (validTag(raw.couponCode) && raw.paramName==='tag') config.amazonTag=raw.couponCode;
      writeData(configFile,config);
    }
  }
  if (fs.existsSync(savedFile)) {
    const rows = JSON.parse(fs.readFileSync(savedFile,'utf8'));
    saved = rows.map(row=>validateManual(row?.product,row?.url)).filter(Boolean);
  }
  return { configFile,savedFile,config,saved };
}
