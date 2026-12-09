// Portal de briefing do cliente — serviço SEPARADO do SVP. Serve só /b/<token> e /api/b/<token>.
// Não importa o motor, o acervo nem as chaves de IA; só o armazenamento de clientes. Não tem login: quem tem o link vê e edita
// o briefing do projeto E o cadastro do cliente (responsável, WhatsApp, e-mail, cidade; o documento nunca é devolvido), que é
// compartilhado entre os projetos dele. Por isso o link é pessoal, expira e pode ser revogado. Inválido/expirado/revogado = 404 igual.
import { opcoesIASD } from './src/clientes/iasd.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirClientes, MAX_ANEXO_BYTES } from './src/clientes/store.mjs';
import { varrer } from './src/clientes/varredura.mjs';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const ESTATICOS = { '/privacidade': ['portal/privacidade.html', 'text/html'], '/portal.mjs': ['portal/b.mjs', 'text/javascript'], '/quem.mjs': ['portal/quem.mjs', 'text/javascript'], '/portal.css': ['portal/b.css', 'text/css'] };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const HSTS = String(process.env.SVP_PORTAL_URL || '').startsWith('https://') ? { 'strict-transport-security': 'max-age=31536000' } : {};
const CAB = { ...HSTS, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };

function limitador(max, janelaMs) {
  const m = new Map();
  return (chave, agora = Date.now()) => {
    const r = m.get(chave);
    if (!r || r.ate < agora) { m.set(chave, { n: 1, ate: agora + janelaMs }); if (m.size > 5000) for (const [k, v] of m) if (v.ate < agora) m.delete(k); return true; }
    return ++r.n <= max;
  };
}
const json = (res, status, obj) => { res.writeHead(status, { ...CAB, 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
function corpoBinario(req, max) {
  return new Promise((ok, falha) => {
    const grande = () => Object.assign(new Error('Arquivo grande demais.'), { status: 413 });
    if (Number(req.headers['content-length']) > max) { falha(grande()); return; }
    let partes = [], n = 0, estourou = false;
    req.on('data', (c) => { if (estourou) return; n += c.length; if (n > max) { estourou = true; partes = []; falha(grande()); return; } partes.push(c); });
    req.on('end', () => { if (!estourou) ok(Buffer.concat(partes)); });
    req.on('error', falha);
  });
}
function corpo(req, max = 32 * 1024) {
  return new Promise((ok, falha) => {
    let raw = '', n = 0, estourou = false;
    req.on('data', (c) => { if (estourou) return; n += c.length; if (n > max) { estourou = true; falha(Object.assign(new Error('Conteúdo grande demais.'), { status: 413 })); return; } raw += c; });
    req.on('end', () => { if (estourou) return; try { ok(JSON.parse(raw || '{}')); } catch { falha(Object.assign(new Error('Conteúdo inválido.'), { status: 400 })); } });
    req.on('error', falha);
  });
}

export function criarPortal({ store, env = process.env } = {}) {
  const st = store ?? abrirClientes(env.SVP_CLIENTES_DB || undefined);
  const porIp = limitador(Number(env.SVP_PORTAL_REQ_MIN) || 90, 60_000);
  const invalidos = limitador(15, 60_000); // tentativas com token inexistente, por IP
  const gravacoes = limitador(10, 60_000); // gravações por token
  const envios = limitador(30, 60_000); // arquivos por token
  let enviosAtivos = 0; // até 3 uploads em memória ao mesmo tempo (40 MB cada)
  const srv = http.createServer(async (req, res) => {
    try {
      const ip = (env.SVP_PORTAL_TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '?'; // atrás de proxy próprio: último salto do X-Forwarded-For
      if (!porIp(ip)) return json(res, 429, { erro: 'Muitas requisições. Aguarde um minuto.' });
      const { pathname } = new URL(req.url || '/', 'http://x');
      if (req.method === 'GET' && ESTATICOS[pathname]) {
        const [arq, tipo] = ESTATICOS[pathname];
        res.writeHead(200, { ...CAB, 'content-type': `${tipo}; charset=utf-8` }); return res.end(fs.readFileSync(path.join(RAIZ, arq)));
      }
      if (req.method === 'GET' && pathname === '/favicon.ico') { res.writeHead(204, { 'cache-control': 'public, max-age=86400' }); return res.end(); }
      if (req.method === 'GET' && pathname === '/saude') return json(res, 200, { ok: true });
      let m;
      if (req.method === 'GET' && (m = pathname.match(/^\/b\/([A-Za-z0-9_-]{1,80})$/))) {
        res.writeHead(200, { ...CAB, 'content-type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(RAIZ, 'portal/b.html')));
      }
      if ((m = pathname.match(/^\/api\/b\/([A-Za-z0-9_-]{1,80})\/anexos(?:\/(\d{1,9})\/remover)?$/)) && req.method === 'POST') {
        const token = m[1];
        if (!st.porToken(token)) { if (!invalidos(ip)) return json(res, 429, { erro: 'Muitas tentativas. Aguarde um minuto.' }); req.resume(); return json(res, 404, { erro: 'Link inválido ou expirado. Peça um novo link à equipe.' }); }
        if (!envios(token)) { req.resume(); return json(res, 429, { erro: 'Muitos envios. Aguarde um minuto.' }); }
        if (m[2]) { st.removerAnexoDoCliente(token, m[2]); return json(res, 200, { ok: true }); }
        if (enviosAtivos >= 3) { req.resume(); return json(res, 429, { erro: 'Muitos envios ao mesmo tempo. Tente em alguns segundos.' }); }
        enviosAtivos++;
        try {
          const nome = decodeURIComponent(String(req.headers['x-nome-arquivo'] || 'arquivo')).slice(0, 200);
          const dados = await corpoBinario(req, MAX_ANEXO_BYTES);
          if (env.SVP_ANTIVIRUS_OBRIGATORIO === '1' && !env.SVP_ANTIVIRUS && !env.SVP_ANTIVIRUS_CMD) return json(res, 503, { erro: 'Envio de arquivos indisponível no momento. Fale com a equipe.' });
          const a = st.adicionarAnexo(token, { nome, dados });
          const v = await varrer(a.caminho, env);
          st.marcarVarredura(a.id, v);
          if (v.status === 'infectado') return json(res, 422, { erro: 'Este arquivo foi recusado pela verificação de segurança e não foi enviado.' });
          if (v.status === 'nao_verificado' && env.SVP_ANTIVIRUS_OBRIGATORIO === '1') { st.removerAnexoDoCliente(token, a.id); return json(res, 503, { erro: 'Não foi possível verificar o arquivo agora. Tente de novo em instantes.' }); }
          return json(res, 200, { ok: true, anexo: { id: a.id, nome: a.nome, tipo: a.tipo, tamanho: a.tamanho } });
        } finally { enviosAtivos--; }
      }
      if ((m = pathname.match(/^\/api\/b\/([A-Za-z0-9_-]{1,80})$/))) {
        const token = m[1];
        const v = st.porToken(token);
        if (!v) { if (!invalidos(ip)) return json(res, 429, { erro: 'Muitas tentativas. Aguarde um minuto.' }); return json(res, 404, { erro: 'Link inválido ou expirado. Peça um novo link à equipe.' }); }
        if (req.method === 'GET') return json(res, 200, { ok: true, projeto: v.titulo, editavel: v.editavel, cadastro: v.cadastro, anexos: v.anexos, briefing: v.briefing, opcoes: opcoesIASD() });
        if (req.method === 'POST') {
          if (!gravacoes(token)) return json(res, 429, { erro: 'Muitos envios. Aguarde um minuto.' });
          const r = st.salvarBriefingDoCliente(token, await corpo(req));
          return json(res, 200, { ok: true, versao: r.versao, mensagem: 'Briefing recebido pela equipe. Você pode reabrir este link para ajustar enquanto o projeto não entrar em produção.' });
        }
      }
      json(res, 404, { erro: 'Não encontrado.' });
    } catch (e) {
      // 413: responde primeiro e só então fecha a conexão (o cliente recebe a mensagem; o resto do envio é descartado).
      if (e?.status === 413) { res.setHeader('connection', 'close'); res.once('finish', () => req.socket.destroy()); }
      json(res, e?.status && e.status < 500 ? e.status : 400, { erro: String(e?.message || 'Erro').slice(0, 200) });
    }
  });
  srv.requestTimeout = 15 * 60 * 1000; // uploads de 40 MB em rede móvel lenta
  srv.on('close', () => { if (!store) st.close(); });
  return srv;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const porta = Number(process.env.SVP_PORTAL_PORT) || 4195;
  const host = process.env.SVP_PORTAL_HOST || '127.0.0.1';
  criarPortal().listen(porta, host, () => console.log(`Portal de briefing em http://${host}:${porta} (serviço separado do SVP)`));
}
