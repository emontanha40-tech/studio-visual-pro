#!/usr/bin/env node
// Uso: node scripts/svp-backup.mjs backup <pasta-destino>   |   node scripts/svp-backup.mjs verificar <pasta-do-backup>
// Variáveis: STUDIO_DB_PATH (padrão data/studio.db), SVP_ANEXOS_DIR (padrão <pasta do banco>/anexos-clientes).
import path from 'node:path';
import { fazerBackup, verificarBackup } from '../src/clientes/backup.mjs';

const [cmd, alvo] = process.argv.slice(2);
const dbPath = path.resolve(process.env.STUDIO_DB_PATH || 'data/studio.db');
try {
  if (cmd === 'backup' && alvo) {
    const { dir, manifesto } = fazerBackup({ dbPath, dirAnexos: process.env.SVP_ANEXOS_DIR || path.join(path.dirname(dbPath), 'anexos-clientes'), destino: path.resolve(alvo) });
    const v = verificarBackup(dir);
    console.log(`${v.ok ? 'OK' : 'FALHOU'} backup em ${dir} · ${JSON.stringify(manifesto.contagens)} · restauração testada: ${v.ok ? 'sim' : v.falhas.join('; ')}`);
    process.exit(v.ok ? 0 : 1);
  } else if (cmd === 'verificar' && alvo) {
    const v = verificarBackup(path.resolve(alvo));
    console.log(`${v.ok ? 'OK' : 'FALHOU'} ${JSON.stringify(v.contagens)} ${v.falhas.join('; ')}`);
    process.exit(v.ok ? 0 : 1);
  } else { console.error('Uso: svp-backup.mjs backup <destino> | verificar <pasta-do-backup>'); process.exit(2); }
} catch (e) { console.error(`FALHOU: ${e.message}`); process.exit(1); }
