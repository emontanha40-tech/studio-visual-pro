#!/usr/bin/env node
// Uso: backup <destino> | cifrado <destino> (usa SVP_BACKUP_SENHA ou SVP_BACKUP_SENHA_ARQ; SVP_BACKUP_RETENCAO=14) | verificar <pasta> | restaurar <arquivo.svpbk> <pasta>
// Variáveis: SVP_CLIENTES_DB (padrão data/clientes.db), SVP_ANEXOS_DIR (padrão <pasta do banco>/anexos-clientes).
import path from 'node:path';
import fs from 'node:fs';
import { fazerBackup, verificarBackup, backupCifrado, decifrarBackup } from '../src/clientes/backup.mjs';
const senha = () => process.env.SVP_BACKUP_SENHA || (process.env.SVP_BACKUP_SENHA_ARQ ? fs.readFileSync(process.env.SVP_BACKUP_SENHA_ARQ, 'utf8').trim() : '');

const [cmd, alvo] = process.argv.slice(2);
const dbPath = path.resolve(process.env.SVP_CLIENTES_DB || 'data/clientes.db');
try {
  if (cmd === 'cifrado' && alvo) {
    const r = await backupCifrado({ dbPath, dirAnexos: process.env.SVP_ANEXOS_DIR || path.join(path.dirname(dbPath), 'anexos-clientes'), destino: path.resolve(alvo), senha: senha(), manter: Number(process.env.SVP_BACKUP_RETENCAO) || 14 });
    console.log(`OK backup cifrado ${r.arquivo} · ${JSON.stringify(r.contagens)} · restauração testada a partir do arquivo cifrado: sim · antigos removidos: ${r.removidos}`);
  } else if (cmd === 'restaurar' && alvo && process.argv[4]) {
    await decifrarBackup(path.resolve(alvo), path.resolve(process.argv[4]), senha());
    console.log(`OK restaurado em ${path.resolve(process.argv[4])} (confira com: verificar <pasta>/<svp-backup-...>)`);
  } else if (cmd === 'backup' && alvo) {
    const { dir, manifesto } = fazerBackup({ dbPath, dirAnexos: process.env.SVP_ANEXOS_DIR || path.join(path.dirname(dbPath), 'anexos-clientes'), destino: path.resolve(alvo) });
    const v = verificarBackup(dir);
    console.log(`${v.ok ? 'OK' : 'FALHOU'} backup em ${dir} · ${JSON.stringify(manifesto.contagens)} · restauração testada: ${v.ok ? 'sim' : v.falhas.join('; ')}`);
    process.exit(v.ok ? 0 : 1);
  } else if (cmd === 'verificar' && alvo) {
    const v = verificarBackup(path.resolve(alvo));
    console.log(`${v.ok ? 'OK' : 'FALHOU'} ${JSON.stringify(v.contagens)} ${v.falhas.join('; ')}`);
    process.exit(v.ok ? 0 : 1);
  } else { console.error('Uso: svp-backup.mjs backup|cifrado <destino> | verificar <pasta> | restaurar <arquivo.svpbk> <pasta>'); process.exit(2); }
} catch (e) { console.error(`FALHOU: ${e.message}`); process.exit(1); }
