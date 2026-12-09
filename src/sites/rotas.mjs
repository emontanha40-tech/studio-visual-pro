// Rotas do criador de sites (/api/sites). Interno, como o resto do SVP.
import { enviarEstatico } from '../http-comprimir.mjs';
import { createZip } from '../kit/zip.mjs';
import { variantesDe } from './montar.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { organizarBriefing } from './briefing.mjs';
import { salvarSite, lerSite, guardarImagem, proposta, fiscalSite, listarSites, dirSites } from './sites.mjs';

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
let ocupado = false;

async function propostas(id, { dir, env }) {
  const s = await lerSite(id, { dir, extras: true });
  const lista = [];
  for (const [variante, nome] of variantesDe(s.brief)) {
    const fiscal = await fiscalSite(s.conteudo, variante, s.imagem, { env, extras: s.extras });
    await writeFile(path.join(dir, id, `fiscal-${variante}.json`), JSON.stringify({ situacao: fiscal.situacao }));
    lista.push({ variante, nome, url: `/api/sites/${id}/${variante}/index.html`, zip: `/api/sites/${id}/${variante}/zip`, fiscal });
  }
  return { id, brief: s.brief, temImagem: Boolean(s.imagem), propostas: lista };
}

/** Devolve true se tratou a requisição. */
export async function tratarSites(req, res, { pathname, env, sendJson, readJsonBody, readRawBody, campanhasDir, urlObj }) {
  if (pathname !== '/api/sites' && !pathname.startsWith('/api/sites/')) return false;
  const dir = dirSites(env);
  try {
    const org = req.headers.origin;
    if (req.method !== 'GET' && org && org !== `http://${req.headers.host}` && org !== `https://${req.headers.host}`) { sendJson(res, 403, { erro: 'Origem não permitida.' }); return true; }
    let m;
    if (pathname === '/api/sites' && req.method === 'GET') { sendJson(res, 200, { ok: true, sites: await listarSites({ dir }) }); return true; }
    const gera = async (fn) => {
      if (ocupado) { sendJson(res, 429, { erro: 'Já existe um site sendo testado. Aguarde alguns segundos.' }); return; }
      ocupado = true;
      try { sendJson(res, 200, { ok: true, ...(await fn()) }); } finally { ocupado = false; }
    };
    if (pathname === '/api/sites/briefing' && req.method === 'POST') {
      const b = await readJsonBody(req, 21 * 1024 * 1024);
      const audio = b.audio ? Buffer.from(String(b.audio), 'base64') : null;
      sendJson(res, 200, { ok: true, ...(await organizarBriefing({ texto: String(b.texto || ''), audio, mime: String(b.mime || 'audio/mpeg') }, { env })) });
      return true;
    }
    if (pathname === '/api/sites/rascunho' && req.method === 'POST') {
      // Prévia ao vivo: salva e devolve os endereços, sem fiscal. Barato e rápido.
      const brutos = await readJsonBody(req, 64 * 1024);
      const id = /^[a-f0-9]{12}$/.test(String(brutos.id || '')) ? brutos.id : '';
      const s = await salvarSite(brutos, { dir, id, campanhasDir });
      sendJson(res, 200, { ok: true, id: s.id, versao: Date.now(), variantes: variantesDe(s.brief).map(([variante, nome]) => ({ variante, nome, url: `/api/sites/${s.id}/${variante}/index.html` })) });
      return true;
    }
    if (pathname === '/api/sites' && req.method === 'POST') {
      const brutos = await readJsonBody(req, 64 * 1024);
      await gera(async () => { const { id } = await salvarSite(brutos, { dir, campanhasDir }); return propostas(id, { dir, env }); });
      return true;
    }
    if ((m = pathname.match(/^\/api\/sites\/([a-f0-9]{12})$/))) {
      if (req.method === 'GET') { sendJson(res, 200, { ok: true, ...(await propostas(m[1], { dir, env })) }); return true; }
      if (req.method === 'POST') { const brutos = await readJsonBody(req, 64 * 1024); await gera(async () => { await salvarSite(brutos, { dir, id: m[1], campanhasDir }); return propostas(m[1], { dir, env }); }); return true; }
    }
    if (req.method === 'POST' && (m = pathname.match(/^\/api\/sites\/([a-f0-9]{12})\/imagem$/))) {
      const buf = await readRawBody(req, 41 * 1024 * 1024);
      await gera(async () => { await guardarImagem(m[1], buf, { dir }); return propostas(m[1], { dir, env }); });
      return true;
    }
    if (req.method === 'GET' && (m = pathname.match(/^\/api\/sites\/([a-f0-9]{12})\/([a-z]{1,12})\/zip$/))) {
      const laudo = await readFile(path.join(dir, m[1], `fiscal-${m[2]}.json`), 'utf8').then(JSON.parse).catch(() => null);
      if (!laudo || laudo.situacao === 'reprovado') { sendJson(res, 409, { erro: laudo ? 'O fiscal reprovou esta proposta. Corrija antes de baixar.' : 'Esta proposta ainda não passou pelo fiscal.' }); return true; }
      const s = await proposta(m[1], m[2], { dir, comLeia: true, extras: true });
      const slug = s.conteudo.tema.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40) || 'site';
      res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="site-${slug}-${m[2]}.zip"`, 'x-content-type-options': 'nosniff' });
      res.end(createZip(s.arquivos)); return true;
    }
    if (req.method === 'GET' && (m = pathname.match(/^\/api\/sites\/([a-f0-9]{12})\/([a-z]{1,12})\/((?:imagens\/)?[a-z0-9._-]{1,40})$/))) {
      const s = await proposta(m[1], m[2], { dir });
      let a = s.arquivos.find((x) => x.name === m[3]);
      if (!a && /^imagens\/[a-z0-9._-]{1,40}$/.test(m[3])) { const dados = await readFile(path.join(dir, m[1], m[3])).catch(() => null); if (dados) a = { name: m[3], data: dados }; }
      if (!a) { sendJson(res, 404, { erro: 'Arquivo não encontrado.' }); return true; }
      enviarEstatico(req, res, 200, { 'content-type': MIME[m[3].slice(m[3].lastIndexOf('.'))] || 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' }, a.data); return true;
    }
    sendJson(res, 404, { erro: 'Rota não encontrada.' }); return true;
  } catch (e) {
    sendJson(res, e.status || 400, { erro: String(e.message || e).slice(0, 300) }); return true;
  }
}
