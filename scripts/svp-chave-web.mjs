// Formulário web de USO ÚNICO para inserir a chave da Anthropic da homologação, sem terminal e sem passar pelo chat.
// - Escuta só no IP do Tailscale (nunca 0.0.0.0), com token aleatório na URL; expira em 15 min ou após 1 chave válida.
// - A chave não é exibida, não vai para log nem para argumento de processo; é validada (só o código HTTP aparece)
//   e gravada em ~/.config/svp/anthropic.key (permissão 600, fora do repositório).
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const FORM = (msg = '') => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Chave da homologação do SVP</title><body style="font:16px system-ui;max-width:32rem;margin:2rem auto;padding:0 1rem">
<h1>Chave Anthropic — homologação do SVP</h1>
<p>Cole a chave <b>nova</b>, criada no workspace SVP-Homologacao. Ela não é exibida nem registrada; é validada e gravada só no servidor (permissão 600).</p>
${msg ? `<p style="padding:.6rem;background:#eee">${msg}</p>` : ''}
<form method="post" autocomplete="off"><input name="chave" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required style="width:100%;font-size:16px;padding:.6rem">
<p><button style="font-size:16px;padding:.6rem 1rem">Validar e guardar</button></p></form></body></html>`;

/** Valida a chave sem custo (listagem de modelos), sem expor a chave em argumentos de processo. Devolve só o status HTTP. */
export function validarAnthropic(chave) {
  return new Promise((resolve) => {
    const req = https.request('https://api.anthropic.com/v1/models', { method: 'GET', headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01' }, timeout: 15000 }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on('timeout', () => { req.destroy(); resolve(0); }); req.on('error', () => resolve(0)); req.end();
  });
}

export function criarServidorChave({ arquivo, token = randomBytes(16).toString('hex'), validar = validarAnthropic, expiraMs = 15 * 60 * 1000, tentativas = 5 } = {}) {
  let restantes = tentativas, gravada = false;
  const server = http.createServer((req, res) => {
    const html = (code, msg) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(FORM(msg)); };
    if (req.url !== `/${token}`) { res.writeHead(404).end(); return; }
    if (gravada) { html(200, 'Chave já gravada. Pode fechar esta página.'); return; }
    if (req.method === 'GET') { html(200); return; }
    if (req.method !== 'POST') { res.writeHead(405).end(); return; }
    let corpo = '';
    req.on('data', (d) => { corpo += d; if (corpo.length > 4096) req.destroy(); });
    req.on('end', async () => {
      const chave = (new URLSearchParams(corpo).get('chave') || '').replace(/[\s"']/g, '');
      corpo = '';
      if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(chave)) { html(400, 'Formato inesperado (esperado sk-ant-...). Nada foi gravado.'); return; }
      if (--restantes < 0) { html(429, 'Tentativas esgotadas. Reinicie o formulário.'); server.close(); return; }
      const cod = await validar(chave);
      if (cod !== 200) { html(422, `A Anthropic recusou a chave (HTTP ${cod || 'sem resposta'}). Nada foi gravado.`); return; }
      fs.mkdirSync(path.dirname(arquivo), { recursive: true, mode: 0o700 });
      fs.writeFileSync(arquivo, chave, { mode: 0o600 }); fs.chmodSync(arquivo, 0o600);
      gravada = true;
      html(200, 'Chave válida (HTTP 200) e gravada no servidor. Pode fechar esta página.');
      setTimeout(() => server.close(), 500);
    });
  });
  const timer = setTimeout(() => server.close(), expiraMs); timer.unref();
  server.on('close', () => clearTimeout(timer));
  return { server, token };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const porta = Number(process.argv[process.argv.indexOf('--port') + 1]) || 4184;
  let ip = '';
  try { ip = execFileSync('tailscale', ['ip', '-4'], { encoding: 'utf8' }).split('\n')[0].trim(); } catch {}
  if (!ip) { console.error('Sem IP do Tailscale: o formulário só sobe em rede privada.'); process.exit(2); }
  const arquivo = process.env.SVP_KEY_FILE || path.join(os.homedir(), '.config/svp/anthropic.key');
  const { server, token } = criarServidorChave({ arquivo });
  server.on('close', () => { console.log('Formulário encerrado.'); process.exit(0); });
  server.listen(porta, ip, () => console.log(`Abra no Dell ou no iPhone (Tailscale): http://${ip}:${porta}/${token}  (uso único, expira em 15 min)`));
}
