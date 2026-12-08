#!/usr/bin/env node
// Autoauditoria técnica do portal (NÃO substitui auditoria independente). Sobe um portal temporário e ataca por HTTP.
// Uso: node scripts/auditoria-portal.mjs  → imprime a tabela e sai com 1 se algum controle falhar.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { criarPortal } from '../portal.mjs';
import { abrirClientes } from '../src/clientes/store.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svp-aud-'));
const st = abrirClientes(path.join(dir, 'c.db'));
const c = st.criarCliente({ nome: 'Auditoria Cliente' }); const p = st.criarProjeto(c.id, 'Auditoria Projeto');
const { token } = st.gerarLink(p.id);
const portal = criarPortal({ store: st, env: { SVP_PORTAL_REQ_MIN: '100000' } });
await new Promise((r) => portal.listen(0, '127.0.0.1', r));
const porta = portal.address().port, base = `http://127.0.0.1:${porta}`;
const res = [];
const t = (nome, ok, det = '') => res.push({ nome, ok: Boolean(ok), det });
const raw = (txt) => new Promise((ok) => { const s = net.connect(porta, '127.0.0.1', () => s.write(txt)); let b = ''; s.on('data', (d) => (b += d)); s.on('close', () => ok(b)); s.on('error', () => ok(b)); setTimeout(() => { s.destroy(); ok(b); }, 1500); });

for (const rota of ['/', '/clientes', '/revisao', '/time', '/api/clientes', '/api/slides-pro/status', '/.env', '/package.json', '/server.mjs', '/data/clientes.db', '/src/clientes/store.mjs', '/portal.mjs/../server.mjs']) {
  const r = await fetch(base + rota); t(`rota fora do escopo ${rota} → 404`, r.status === 404, r.status);
}
const trav = await raw('GET /b/..%2f..%2fserver.mjs HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'); t('path traversal em /b/ → não serve arquivo', !/export function|import /.test(trav), trav.split('\r\n')[0]);
const trav2 = await raw('GET /portal.mjs/../../etc/passwd HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'); t('path traversal estático → sem /etc/passwd', !/root:/.test(trav2), trav2.split('\r\n')[0]);
const h = (await fetch(`${base}/b/${token}`)).headers;
t('CSP default-src none', /default-src 'none'/.test(h.get('content-security-policy') || ''));
t('X-Content-Type-Options nosniff', h.get('x-content-type-options') === 'nosniff');
t('Referrer-Policy no-referrer (token não vaza em Referer)', h.get('referrer-policy') === 'no-referrer');
t('Cache-Control no-store', h.get('cache-control') === 'no-store');
t('X-Robots-Tag noindex', /noindex/.test(h.get('x-robots-tag') || ''));
t('frame-ancestors none (anti-clickjacking)', /frame-ancestors 'none'/.test(h.get('content-security-policy') || ''));
const inv = await fetch(`${base}/api/b/${'A'.repeat(43)}`); const inv2 = await fetch(`${base}/api/b/curto`);
t('link inexistente e malformado respondem igual', inv.status === 404 && inv2.status === 404 && (await inv.text()) === (await inv2.text()));
const xss = await fetch(`${base}/api/b/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ briefing: { tema: '<img src=x onerror=alert(1)>' }, cadastro: { email: 'a@b.com' }, aceite: true }) });
const lido = await (await fetch(`${base}/api/b/${token}`)).json();
t('XSS armazenado fica como texto (JSON), nunca como HTML', xss.status === 200 && (await fetch(`${base}/api/b/${token}`)).headers.get('content-type').startsWith('application/json') && lido.briefing.dados.tema.includes('<img'));
const json = await fetch(`${base}/api/b/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"briefing":' + 'x'.repeat(40000) });
t('JSON acima de 32 KB recusado', json.status === 413 || json.status === 400, json.status);
const mau = await fetch(`${base}/api/b/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nao é json' }); t('JSON inválido → 400', mau.status === 400);
const del = await fetch(`${base}/api/b/${token}`, { method: 'DELETE' }); t('método DELETE não executa nada', del.status === 404);
const exe = await fetch(`${base}/api/b/${token}/anexos`, { method: 'POST', headers: { 'x-nome-arquivo': 'foto.png' }, body: Buffer.from('MZ' + 'x'.repeat(100)) }); t('executável com extensão png → 415', exe.status === 415);
const svg = await fetch(`${base}/api/b/${token}/anexos`, { method: 'POST', headers: { 'x-nome-arquivo': 'a.svg' }, body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>') }); t('SVG com script → 415', svg.status === 415);
const doc = await (await fetch(`${base}/api/b/${token}`)).text(); t('resposta do portal não contém documento nem hash do token', !/documento"\s*:/.test(doc) && !doc.includes('token_hash'));
let limite = 0; for (let i = 0; i < 25; i++) { const r = await fetch(`${base}/api/b/${'B'.repeat(43)}`); if (r.status === 429) { limite = r.status; break; } } t('força bruta de links limitada (429)', limite === 429);
const ch = await raw(`GET /api/b/${token} HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\nContent-Length: 4\r\nConnection: close\r\n\r\n0\r\n\r\n`); t('request smuggling (CL+TE) rejeitado', /400|^$/.test(ch.split('\r\n')[0] || '400') || !/200 OK/.test(ch.split('\r\n')[0]), ch.split('\r\n')[0]);

portal.close(); st.close(); fs.rmSync(dir, { recursive: true, force: true });
for (const r of res) console.log(`${r.ok ? 'OK    ' : 'FALHA '} ${r.nome}${r.det !== '' && !r.ok ? ` [${r.det}]` : ''}`);
const f = res.filter((r) => !r.ok).length;
console.log(`\n${res.length - f}/${res.length} controles OK`);
process.exit(f ? 1 : 0);
