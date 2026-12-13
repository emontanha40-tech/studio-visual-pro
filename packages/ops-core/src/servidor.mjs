// Servidor do painel operacional (leitura aberta ao tailnet/loopback; DECISÕES e backup exigem senha do operador).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { montarEstado } from './estado.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const CAB = { 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const ESTATICOS = { '/': ['index.html', 'text/html'], '/painel.mjs': ['painel.mjs', 'text/javascript'], '/painel.css': ['painel.css', 'text/css'] };
const json = (res, s, o) => { res.writeHead(s, { ...CAB, 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
const corpo = (req, max = 16 * 1024) => new Promise((ok, no) => { let r = '', n = 0, x = false; req.on('data', (c) => { if (x) return; n += c.length; if (n > max) { x = true; no(Object.assign(new Error('Conteúdo grande demais.'), { status: 413 })); return; } r += c; }); req.on('end', () => { if (x) return; try { ok(JSON.parse(r || '{}')); } catch { no(Object.assign(new Error('Conteúdo inválido.'), { status: 400 })); } }); });

/** @param {{cfg:object, raiz:string, fila:any, aprovacoes:any, auth:any, recuperacao?:{gerar:(senha:string)=>object, arquivo:()=>Buffer|null}}} d */
export function criarServidor({ cfg, raiz, fila, aprovacoes, auth, recuperacao, hostsPermitidos = [] }) {
  // Defesa contra DNS rebinding: só aceita Host conhecido (loopback + os informados em OPS_HOSTS).
  const hostOk = (req) => { const h = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '').replace(/^\[|\]$/g, ''); return ['localhost', '127.0.0.1', '::1', ...hostsPermitidos.map((x) => String(x).toLowerCase())].includes(h); };
  const bearer = (req) => String(req.headers.authorization || '').replace(/^Bearer /, '');
  const exigirLogin = (req) => { if (!auth.valida(bearer(req))) throw Object.assign(new Error('Faça login no painel.'), { status: 401 }); };
  const mesmaOrigem = (req) => { const o = req.headers.origin; if (o && o !== `http://${req.headers.host}` && o !== `https://${req.headers.host}`) throw Object.assign(new Error('Origem não permitida.'), { status: 403 }); };
  return http.createServer(async (req, res) => {
    try {
      if (!hostOk(req)) { res.writeHead(421, { ...CAB, 'content-type': 'application/json; charset=utf-8' }); return res.end('{"erro":"Host não permitido."}'); }
      const { pathname } = new URL(req.url || '/', 'http://x'); let m;
      if (req.method === 'GET' && ESTATICOS[pathname]) { const [a, t] = ESTATICOS[pathname]; res.writeHead(200, { ...CAB, 'content-type': `${t}; charset=utf-8` }); return res.end(fs.readFileSync(path.join(WEB, a))); }
      if (req.method === 'GET' && pathname === '/setup') { res.writeHead(200, { ...CAB, 'content-type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(WEB, 'index.html'))); }
      if (req.method === 'GET' && pathname === '/api/estado') { if (!auth.valida(bearer(req))) return json(res, 200, { restrito: true, auth: { senhaDefinida: auth.configurada() } }); } if (req.method === 'GET' && pathname === '/api/estado') return json(res, 200, { ...(await montarEstado({ cfg, fila, aprovacoes, raiz })), auth: { senhaDefinida: auth.configurada() } });
      if (req.method !== 'GET') mesmaOrigem(req);
      if (req.method === 'POST' && pathname === '/api/login') return json(res, 200, auth.login((await corpo(req)).senha));
      if (req.method === 'POST' && (m = pathname.match(/^\/api\/setup\/([A-Za-z0-9_-]{20,60})$/))) { auth.definirSenha(m[1], (await corpo(req)).senha); return json(res, 200, { ok: true }); }
      if (req.method === 'POST' && (m = pathname.match(/^\/api\/aprovacoes\/([A-Za-z0-9-]{2,40})\/decidir$/))) { exigirLogin(req); const b = await corpo(req); return json(res, 200, { ok: true, aprovacao: aprovacoes.decidir(m[1], { decisao: b.decisao, nota: b.nota }) }); }
      if (req.method === 'POST' && pathname === '/api/backup/recuperacao') {
        exigirLogin(req); if (!recuperacao) return json(res, 501, { erro: 'Recuperação de backup não configurada neste servidor.' });
        const b = await corpo(req); if (b.senha !== b.confirmacao) return json(res, 400, { erro: 'A confirmação não confere.' });
        recuperacao.gerar(String(b.senha ?? '')); // a senha nunca é gravada nem registrada
        try { fila.concluir('BKP-2', 'operador', { humano: true, evidencia: `Cópia de recuperação da chave de backup gerada pelo operador em ${new Date().toISOString()} (senha não armazenada).` }); } catch { /* tarefa já concluída ou ausente */ }
        return json(res, 200, { ok: true, mensagem: 'Cópia de recuperação cifrada criada. Baixe e guarde FORA do servidor.' });
      }
      if (req.method === 'GET' && pathname === '/api/backup/recuperacao.enc') {
        exigirLogin(req); const b = recuperacao?.arquivo(); if (!b) return json(res, 404, { erro: 'Ainda não há cópia de recuperação.' });
        res.writeHead(200, { ...CAB, 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="chave-backup-recuperacao.enc"' }); return res.end(b);
      }
      json(res, 404, { erro: 'Não encontrado.' });
    } catch (e) { if (e?.status === 413) { res.setHeader('connection', 'close'); res.once('finish', () => req.socket.destroy()); } json(res, e?.status && e.status < 600 ? e.status : 400, { erro: String(e?.message || 'Erro').slice(0, 200) }); }
  });
}
