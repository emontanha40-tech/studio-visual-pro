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
