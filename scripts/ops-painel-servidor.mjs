#!/usr/bin/env node
// Lança o painel operacional (@connect/ops-core) para o projeto em ops/config.json. Reutilizável: aponte --config para outro projeto.
// Uso: node scripts/ops-painel-servidor.mjs [--config ops/config.json] [--setup]   (--setup imprime o link de configuração da senha, UMA vez)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarFila } from '../packages/ops-core/src/fila.mjs';
import { criarAprovacoes } from '../packages/ops-core/src/aprovacoes.mjs';
import { criarAuth } from '../packages/ops-core/src/auth.mjs';
import { criarServidor } from '../packages/ops-core/src/servidor.mjs';
import { cifrarChave } from './svp-backup-chave.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const a = process.argv.slice(2);
const cfgPath = path.resolve(RAIZ, a.includes('--config') ? a[a.indexOf('--config') + 1] : 'ops/config.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const dir = path.resolve(RAIZ, cfg.dir);
const fila = criarFila({ dir });
const aprovacoes = criarAprovacoes({ dir, fila });
fs.mkdirSync(path.dirname(cfg.senhaPainel), { recursive: true, mode: 0o700 });
const auth = criarAuth({ arquivo: cfg.senhaPainel });
const rec = cfg.backups?.recuperacao;
const recuperacao = cfg.backups?.chave && rec ? {
  gerar: (senha) => { fs.rmSync(rec, { force: true }); cifrarChave(cfg.backups.chave, rec, senha); },
  arquivo: () => (fs.existsSync(rec) ? fs.readFileSync(rec) : null),
} : undefined;
const host = process.env.OPS_HOST || '127.0.0.1', porta = Number(process.env.OPS_PORT) || cfg.portaPainel || 4197;
criarServidor({ cfg, raiz: RAIZ, fila, aprovacoes, auth, recuperacao, hostsPermitidos: [host, ...(process.env.OPS_HOSTS || '').split(',').map((x) => x.trim()).filter(Boolean)] }).listen(porta, host, () => {
  console.log(`Painel operacional em http://${host}:${porta} (${cfg.nome})`);
  if (!auth.configurada() || a.includes('--setup')) {
    if (auth.configurada()) console.log('Senha já definida; --setup ignorado.');
    else { const s = auth.iniciarSetup(); console.log(`Link de configuração da senha (uso único, 15 min): http://${host}:${porta}/setup?t=${s.token}`); }
  }
});
