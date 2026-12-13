#!/usr/bin/env node
// Lançador dos MCPs de interface (shadcn, Magic UI, Aceternity UI) para o projeto inteiro.
// Abre cada servidor dentro de blocos/web, onde estão components.json e os registros; nada é instalado na raiz.
// Uso: node scripts/mcp-ui.mjs <shadcn|magicui|aceternity>
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SERVIDORES = {
  shadcn: ['shadcn@4.24.1', 'mcp'],
  magicui: ['@magicuidesign/mcp@2.1.1'],
  aceternity: ['aceternityui-mcp@1.0.2'],
};
const nome = process.argv[2];
if (!SERVIDORES[nome]) {
  process.stderr.write(`Uso: node scripts/mcp-ui.mjs <${Object.keys(SERVIDORES).join('|')}>\n`);
  process.exit(2);
}
const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'blocos', 'web');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const filho = spawn(npx, ['-y', ...SERVIDORES[nome]], { cwd: web, stdio: 'inherit', shell: process.platform === 'win32' });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => filho.kill(s));
filho.on('exit', (codigo, sinal) => process.exit(sinal ? 1 : (codigo ?? 0)));
