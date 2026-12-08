// Backup e teste de restauração do cadastro de clientes (banco + anexos). Sem dependências; não envia nada para fora.
// O backup contém dados pessoais de clientes: guardar só em destino privado e cifrado, nunca no repositório.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const arquivos = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name)) : []);
const contagens = (db) => Object.fromEntries(['clientes', 'projetos', 'briefings', 'anexos'].map((t) => [t, db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n]));

export function fazerBackup({ dbPath, dirAnexos, destino, agora = new Date() }) {
  if (!fs.existsSync(dbPath)) throw new Error('Banco não encontrado.');
  const nome = `svp-backup-${agora.toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-')}`;
  const dir = path.join(destino, nome);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const copia = path.join(dir, 'studio.db');
  const db = new DatabaseSync(dbPath);
  try { db.exec(`VACUUM INTO '${copia.replace(/'/g, "''")}'`); } finally { db.close(); } // cópia consistente, mesmo com o SVP em uso
  const origem = dirAnexos && fs.existsSync(dirAnexos) ? dirAnexos : null;
  if (origem) fs.cpSync(origem, path.join(dir, 'anexos-clientes'), { recursive: true });
  const dbc = new DatabaseSync(copia, { readOnly: true });
  const manifesto = { criadoEm: agora.toISOString(), contagens: contagens(dbc), arquivos: {} };
  dbc.close();
  for (const f of [copia, ...arquivos(path.join(dir, 'anexos-clientes'))]) manifesto.arquivos[path.relative(dir, f)] = sha(f);
  fs.writeFileSync(path.join(dir, 'MANIFESTO.json'), JSON.stringify(manifesto, null, 2), { mode: 0o600 });
  return { dir, manifesto };
}

/** Restaura em pasta temporária e confere: hashes, integridade do SQLite, contagens e todo anexo do banco presente com o mesmo SHA-256. */
export function verificarBackup(dir) {
  const falhas = [];
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'MANIFESTO.json'), 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'svp-restore-'));
  try {
    fs.cpSync(dir, tmp, { recursive: true });
    for (const [rel, h] of Object.entries(man.arquivos)) {
      const f = path.join(tmp, rel);
      if (!fs.existsSync(f)) falhas.push(`faltando: ${rel}`); else if (sha(f) !== h) falhas.push(`hash diferente: ${rel}`);
    }
    const db = new DatabaseSync(path.join(tmp, 'studio.db'), { readOnly: true });
    try {
      const ic = db.prepare('PRAGMA integrity_check').get();
      if (Object.values(ic)[0] !== 'ok') falhas.push('integrity_check do SQLite falhou');
      const c = contagens(db);
      for (const k of Object.keys(c)) if (c[k] !== man.contagens[k]) falhas.push(`contagem de ${k}: ${c[k]} ≠ ${man.contagens[k]}`);
      for (const a of db.prepare('SELECT projeto_id, arquivo, sha256, varredura FROM anexos').all()) {
        if (a.varredura === 'infectado') continue; // apagado de propósito
        const f = path.join(tmp, 'anexos-clientes', String(a.projeto_id), a.arquivo);
        if (!fs.existsSync(f)) falhas.push(`anexo ausente no backup: projeto ${a.projeto_id}`); else if (sha(f) !== a.sha256) falhas.push(`anexo corrompido: projeto ${a.projeto_id}`);
      }
      return { ok: !falhas.length, falhas, contagens: c, criadoEm: man.criadoEm };
    } finally { db.close(); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ---------- Backup CIFRADO (AES-256-GCM, chave derivada por scrypt da senha) ----------
// Formato: "SVPBK1" | salt(16) | iv(12) | dados(tar.gz cifrado) | tag(16). A senha vem de variável ou arquivo (600), nunca do repositório.
import { spawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { createReadStream, createWriteStream, statSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';

const MAGIC = Buffer.from('SVPBK1');
const chave = (senha, salt) => scryptSync(String(senha), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
const exige = (senha) => { if (!senha || String(senha).length < 16) throw new Error('Senha de backup ausente ou curta (mínimo 16 caracteres).'); };
const tarProc = (args) => { const p = spawn('tar', args, { stdio: ['pipe', 'pipe', 'inherit'] }); p.done = new Promise((ok, no) => { p.on('error', no); p.on('close', (c) => (c === 0 ? ok() : no(new Error(`tar saiu com ${c}`)))); }); return p; };

export async function cifrarBackup(dir, saida, senha) {
  exige(senha);
  const salt = randomBytes(16), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave(senha, salt), iv);
  const out = createWriteStream(saida, { mode: 0o600 });
  out.write(Buffer.concat([MAGIC, salt, iv]));
  const tar = tarProc(['-czf', '-', '-C', path.dirname(dir), path.basename(dir)]);
  tar.stdin.end();
  await Promise.all([pipeline(tar.stdout, c, out, { end: false }), tar.done]);
  out.end(c.getAuthTag());
  await new Promise((ok, no) => { out.on('finish', ok); out.on('error', no); });
  return saida;
}

/** Decifra e extrai em `destino`. Se a senha ou o arquivo estiverem errados/adulterados, falha e apaga o que extraiu. */
export async function decifrarBackup(arquivo, destino, senha) {
  exige(senha);
  const tam = statSync(arquivo).size;
  if (tam < MAGIC.length + 16 + 12 + 16) throw new Error('Arquivo de backup inválido.');
  const fd = fs.openSync(arquivo, 'r');
  const cab = Buffer.alloc(MAGIC.length + 28), tag = Buffer.alloc(16);
  fs.readSync(fd, cab, 0, cab.length, 0); fs.readSync(fd, tag, 0, 16, tam - 16); fs.closeSync(fd);
  if (!cab.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Arquivo de backup inválido.');
  const d = createDecipheriv('aes-256-gcm', chave(senha, cab.subarray(MAGIC.length, MAGIC.length + 16)), cab.subarray(MAGIC.length + 16));
  d.setAuthTag(tag);
  fs.mkdirSync(destino, { recursive: true });
  const tar = tarProc(['-xzf', '-', '-C', destino]);
  tar.stdin.on('error', () => {});
  try {
    await Promise.all([pipeline(createReadStream(arquivo, { start: cab.length, end: tam - 17 }), d, tar.stdin), tar.done]);
  } catch (e) { fs.rmSync(destino, { recursive: true, force: true }); throw new Error(`Falha ao decifrar (senha errada ou arquivo adulterado): ${e.message}`); }
  return destino;
}

/** Fluxo completo: backup → verificação → cifra → remove o claro → prova de restauração a partir do cifrado → retenção. */
export async function backupCifrado({ dbPath, dirAnexos, destino, senha, manter = 14 }) {
  exige(senha); // antes de gravar qualquer coisa
  fs.mkdirSync(destino, { recursive: true, mode: 0o700 });
  const tmp = fs.mkdtempSync(path.join(destino, '.tmp-'));
  try {
    const { dir } = fazerBackup({ dbPath, dirAnexos, destino: tmp });
    const v0 = verificarBackup(dir);
    if (!v0.ok) throw new Error(`Backup inconsistente: ${v0.falhas.join('; ')}`);
    const final = path.join(destino, `${path.basename(dir)}.svpbk`);
    await cifrarBackup(dir, final, senha);
    const prova = fs.mkdtempSync(path.join(os.tmpdir(), 'svp-prova-'));
    try {
      await decifrarBackup(final, prova, senha);
      const v = verificarBackup(path.join(prova, path.basename(dir)));
      if (!v.ok) throw new Error(`Restauração do cifrado falhou: ${v.falhas.join('; ')}`);
      const antigos = fs.readdirSync(destino).filter((f) => f.endsWith('.svpbk')).sort().slice(0, -Math.max(1, manter));
      for (const f of antigos) fs.rmSync(path.join(destino, f));
      return { arquivo: final, contagens: v.contagens, removidos: antigos.length };
    } finally { fs.rmSync(prova, { recursive: true, force: true }); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
