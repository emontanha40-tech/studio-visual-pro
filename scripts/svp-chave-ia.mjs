#!/usr/bin/env node
// Página de uso único para o dono colar a chave de IA (Google ou OpenAI) pelo celular, só na rede Tailscale.
// A chave é conferida no provedor (consulta gratuita), gravada em /etc/svp-ia.env (modo 600) e nunca é exibida nem registrada.
// Uso: node scripts/svp-chave-ia.mjs  (imprime o link; encerra após um envio válido ou em 60 minutos)
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const ARQ = process.env.SVP_IA_ENV || '/etc/svp-ia.env';
const PORTA = Number(process.env.SVP_CHAVE_PORT || 4196);
const IP = process.env.SVP_CHAVE_HOST || execFileSync('tailscale', ['ip', '-4']).toString().split('\n')[0].trim();
const caminho = `/chave/${randomBytes(18).toString('base64url')}`;

const PROVEDORES = {
  pexels: { nome: 'Pexels (fotos gratuitas)', variavel: 'PEXELS_API_KEY', url: 'https://api.pexels.com/v1/search?query=sky&per_page=1', cab: (k) => ({ authorization: k }) },
  gemini: { nome: 'Google (Gemini)', variavel: 'GEMINI_API_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/models', cab: (k) => ({ 'x-goog-api-key': k }) },
  openai: { nome: 'OpenAI', variavel: 'OPENAI_API_KEY', url: 'https://api.openai.com/v1/models', cab: (k) => ({ authorization: `Bearer ${k}` }) },
};

function gravar(pares) {
  const linhas = readFileSync(ARQ, 'utf8').split('\n').filter((l) => l && !Object.keys(pares).some((k) => l.startsWith(`${k}=`)));
  for (const [k, v] of Object.entries(pares)) linhas.push(`${k}=${v}`);
  writeFileSync(ARQ, linhas.join('\n') + '\n'); // mesmo arquivo: dono e modo 600 permanecem
}

const pagina = (corpo) => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chave de IA · SVP</title>
<style>body{margin:0;padding:24px;font:17px/1.5 system-ui;background:#101b26;color:#fff}main{max-width:420px;margin:auto}select,input[type=password],button{width:100%;box-sizing:border-box;padding:14px;margin:6px 0 16px;font-size:17px;border-radius:10px;border:0}button{background:#f2b94a;color:#111;font-weight:700}small{color:#b8c6d4}</style><main>${corpo}</main></html>`;
const formulario = (erro = '') => pagina(`<h1>Chave de IA</h1>${erro ? `<p><b>${erro}</b></p>` : ''}<form method="post" action="${caminho}">
<label>Provedor<select name="provedor"><option value="pexels">Pexels (fotos gratuitas)</option><option value="gemini">Google (Gemini)</option><option value="openai">OpenAI</option></select></label>
<label>Cole a chave<input type="password" name="chave" autocomplete="off" required></label>
<label><input type="checkbox" name="imagens" value="1"> Também gerar imagens (cobradas pelo provedor, <b>fora</b> do limite de US$ do SVP)</label>
<button>Conferir e salvar</button></form><small>A chave vai direto ao servidor pela rede privada. Ela não aparece em conversa nem em registro.</small>`);

const enviar = (res, status, html) => { res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'" }); res.end(html); };

const servidor = http.createServer((req, res) => {
  if (req.headers.host !== `${IP}:${PORTA}` || req.url !== caminho) { res.writeHead(404); return res.end(); }
  if (req.method !== 'POST') return enviar(res, 200, formulario());
  let corpo = '';
  req.on('data', (d) => { corpo += d; if (corpo.length > 4000) req.destroy(); });
  req.on('end', async () => {
    const f = new URLSearchParams(corpo);
    const p = PROVEDORES[f.get('provedor')];
    const chave = String(f.get('chave') || '').trim();
    if (!p || !/^[A-Za-z0-9_\-.]{20,300}$/.test(chave)) return enviar(res, 400, formulario('Chave em formato inesperado. Copie de novo.'));
    try {
      const r = await fetch(p.url, { headers: p.cab(chave), signal: AbortSignal.timeout(15000) });
      if (!r.ok) return enviar(res, 400, formulario(`${p.nome} recusou a chave (HTTP ${r.status}).`));
    } catch { return enviar(res, 502, formulario('Não consegui conferir agora. Tente de novo.')); }
    gravar({ [p.variavel]: chave, ...(f.get('imagens') ? { SLIDES_PRO_IMAGENS_MAX: '1' } : {}) });
    let aviso = 'Teste e uso diário reiniciados.';
    try {
      execFileSync('sudo', ['-n', 'systemctl', 'restart', 'svp-teste']);
      execFileSync('systemctl', ['--user', 'restart', 'studio-visual-pro']);
    } catch { aviso = 'Chave salva, mas o reinício falhou: peça para reiniciar o SVP.'; }
    enviar(res, 200, pagina(`<h1>Pronto</h1><p>Chave ${p.nome} conferida e salva. ${aviso}</p><p>Pode fechar esta página.</p>`));
    console.log(`chave ${p.variavel} salva${f.get('imagens') ? ' (imagens ligadas, 1 por geração)' : ''}. ${aviso}`);
    setTimeout(() => process.exit(0), 500);
  });
});
servidor.listen(PORTA, IP, () => console.log(`link de uso único (60 min): http://${IP}:${PORTA}${caminho}`));
setTimeout(() => { console.log('link expirado sem uso'); process.exit(0); }, 60 * 60 * 1000);
