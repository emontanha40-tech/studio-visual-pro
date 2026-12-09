// Armazenamento, imagem e fiscal dos sites. Cada site = pasta com brief, conteúdo e a arte já reduzida.
import { readFile, writeFile, mkdir, mkdtemp, rm, readdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BriefSchema, conteudoDe } from './schema.mjs';
import { variantesDe, arquivosDoSite } from './montar.mjs';
import { listarBase, arquivoDe } from '../campanhas/base.mjs';

const run = promisify(execFile);
const erro = (m, status = 400) => Object.assign(new Error(m), { status });
export const dirSites = (env = process.env) => env.SVP_SITES_DIR || fileURLToPath(new URL('../../data/sites', import.meta.url));
const idOk = (id) => /^[a-f0-9]{12}$/.test(String(id));
const pasta = (dir, id) => { if (!idOk(id)) throw erro('Site não encontrado.', 404); return path.join(dir, id); };

const tipoImagem = (b) => (b?.[0] === 0x89 && b[1] === 0x50 ? 'png' : b?.[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b?.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'webp' : '');

/** Reduz a arte para 1600 px de lado maior, em JPG: o site abre rápido no celular. */
export async function prepararImagem(buf) {
  const tipo = tipoImagem(buf);
  if (!tipo) throw erro('Envie PNG, JPG ou WebP.');
  if (buf.length > 40 * 1024 * 1024) throw erro('Imagem acima de 40 MB.', 413);
  const t = await mkdtemp(path.join(tmpdir(), 'site-img-'));
  try {
    await writeFile(path.join(t, `o.${tipo}`), buf);
    await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', path.join(t, `o.${tipo}`), '-vf', "scale='min(1600,iw)':'min(1600,ih)':force_original_aspect_ratio=decrease", '-frames:v', '1', '-q:v', '3', path.join(t, 's.jpg')], { timeout: 90000 });
    return await readFile(path.join(t, 's.jpg'));
  } catch (e) { throw erro('Não consegui abrir essa imagem. Ela pode estar corrompida.'); }
  finally { await rm(t, { recursive: true, force: true }); }
}

async function artedaCampanha(id, campanhasDir) {
  if (!id || !campanhasDir) return null;
  const base = await listarBase(id, { dir: campanhasDir });
  const item = ['Arte quadrada', 'Feed', 'Story'].map((f) => base.find((i) => i.funcao === f && (i.tipo === 'jpg' || i.tipo === 'png'))).find(Boolean);
  return item ? (await arquivoDe(id, item.chave, { dir: campanhasDir })).data : null;
}

export async function salvarSite(brutos, { dir, id = '', campanhasDir = '' }) {
  const p = BriefSchema.safeParse(brutos);
  if (!p.success) throw erro(p.error.issues.map((i) => i.message).join(' '));
  const brief = p.data;
  const novo = !id;
  id = id || randomBytes(6).toString('hex');
  const d = pasta(dir, id);
  await mkdir(path.join(d), { recursive: true });
  if (!novo) await readFile(path.join(d, 'brief.json')).catch(() => { throw erro('Site não encontrado.', 404); });
  const existente = await readFile(path.join(d, 'arte.jpg')).catch(() => null);
  const daCampanha = !existente || brutos.trocarArte ? await artedaCampanha(brief.campanha, campanhasDir) : null;
  if (daCampanha) await writeFile(path.join(d, 'arte.jpg'), await prepararImagem(daCampanha));
  await writeFile(path.join(d, 'brief.json'), JSON.stringify(brief));
  return { id, ...(await lerSite(id, { dir })) };
}

export async function guardarImagem(id, buf, { dir }) {
  const d = pasta(dir, id);
  await readFile(path.join(d, 'brief.json')).catch(() => { throw erro('Site não encontrado.', 404); });
  await writeFile(path.join(d, 'arte.jpg'), await prepararImagem(buf));
}

export async function lerSite(id, { dir, extras = false }) {
  const d = pasta(dir, id);
  const brief = JSON.parse(await readFile(path.join(d, 'brief.json'), 'utf8').catch(() => { throw erro('Site não encontrado.', 404); }));
  const imagem = await readFile(path.join(d, 'arte.jpg')).catch(() => null);
  const catalogo = brief.catalogo ? await readFile(path.join(d, 'catalogo.json'), 'utf8').then(JSON.parse).catch(() => null) : null;
  const lista = extras && catalogo ? await readdir(path.join(d, 'imagens')).catch(() => []) : [];
  const ex = await Promise.all(lista.filter((n) => /^[a-z0-9._-]{1,40}$/.test(n)).map(async (n) => ({ name: `imagens/${n}`, data: await readFile(path.join(d, 'imagens', n)) })));
  return { brief, imagem, extras: ex, conteudo: conteudoDe(brief, { imagem: imagem ? 'arte.jpg' : '', catalogo }) };
}

export const proposta = async (id, variante, { dir, comLeia = false, extras = false }) => {
  const s = await lerSite(id, { dir, extras });
  if (!variantesDe(s.brief).some(([v]) => v === variante)) throw erro('Proposta não encontrada.', 404);
  return { ...s, arquivos: await arquivosDoSite(s.conteudo, variante, { imagem: s.imagem, extras: s.extras, comLeia }) };
};

export async function listarSites({ dir }) {
  const nomes = (await readdir(dir).catch(() => [])).filter(idOk);
  const lista = await Promise.all(nomes.map(async (id) => { const b = await readFile(path.join(dir, id, 'brief.json'), 'utf8').then(JSON.parse).catch(() => null); return b && { id, igreja: b.igreja, tema: b.tema }; }));
  return lista.filter(Boolean);
}

// ---------- fiscal: abre o site como o cliente abriria (duplo clique, file://) ----------
const NAO_VERIFICADO = ['Contraste medido na tela (as cores são ajustadas por cálculo)', 'Leitura em celular de verdade', 'Revisão ortográfica por pessoa'];

export async function fiscalSite(conteudo, variante, imagem, { env = process.env, extras = [] } = {}) {
  const arquivos = await arquivosDoSite(conteudo, variante, { imagem, extras });
  const t = await mkdtemp(path.join(tmpdir(), 'site-fiscal-'));
  const itens = [];
  const marca = (nome, ok, detalhe = '', grave = true) => itens.push({ nome, ok, detalhe, grave });
  try {
    for (const a of arquivos) { await mkdir(path.dirname(path.join(t, a.name)), { recursive: true }); await writeFile(path.join(t, a.name), a.data); }
    const peso = arquivos.reduce((s, a) => s + a.data.length, 0);
    marca('Peso total do site', peso <= (extras.length ? 20 : 3) * 1024 * 1024, `${(peso / 1048576).toFixed(1)} MB`, false);
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ timeout: 30000, ...(env.SVP_CHROMIUM_PATH ? { executablePath: env.SVP_CHROMIUM_PATH } : {}) });
    const url = `file://${path.join(t, 'index.html')}`;
    try {
      const falhas = [];
      const pagina = async (opcoes, sufixo = '') => {
        const ctx = await browser.newContext(opcoes), p = await ctx.newPage();
        p.on('pageerror', (e) => falhas.push(e.message.slice(0, 120)));
        p.on('console', (m) => m.type() === 'error' && falhas.push(m.text().slice(0, 120)));
        p.on('requestfailed', (r) => falhas.push(`arquivo não carregou: ${r.url().split('/').pop()}`));
        await p.goto(url + sufixo, { waitUntil: 'load' });
        await p.waitForTimeout(opcoes.javaScriptEnabled === false ? 100 : 1600);
        return { p, ctx };
      };
      const desk = await pagina({ viewport: { width: 1440, height: 900 } });
      marca('Título aparece no site animado', await desk.p.locator('h1').first().textContent().then((x) => x.trim() === (conteudo.destaques?.[0]?.titulo || conteudo.blocos?.[0]?.itens?.[0]?.titulo || conteudo.tema)).catch(() => false));
      marca('Sem estouro lateral no computador', await desk.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (conteudo.imagem) marca('Imagem carregou', await desk.p.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)));
      await desk.ctx.close();
      const cel = await pagina({ viewport: { width: 390, height: 844 }, isMobile: true });
      marca('Sem estouro lateral no celular (390 px)', await cel.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await cel.ctx.close();
      const parado = await pagina({ viewport: { width: 1440, height: 900 } }, '?static=true');
      await parado.p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } });
      marca('Modo parado (?static=true) mostra tudo', await parado.p.evaluate(() => [...document.querySelectorAll('main h1, main h2, main p')].every((e) => { let o = 1; for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o > 0.98; })));
      await parado.ctx.close();
      const semjs = await pagina({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
      const texto = await semjs.p.evaluate(() => document.body.innerText);
      marca('Sem JavaScript o conteúdo continua visível', texto.includes(conteudo.tema) && (!conteudo.whatsapp || await semjs.p.locator('a[href^="https://wa.me/"]').count() > 0));
      await semjs.ctx.close();
      marca('Console sem erros', falhas.length === 0, falhas.slice(0, 2).join(' | '));
    } finally { await browser.close(); }
  } catch (e) { marca('Fiscal executou', false, String(e.message || e).slice(0, 160)); }
  finally { await rm(t, { recursive: true, force: true }); }
  const reprovado = itens.some((i) => !i.ok && i.grave);
  return { situacao: reprovado ? 'reprovado' : itens.some((i) => !i.ok) ? 'atencao' : 'ok', itens, naoVerificado: NAO_VERIFICADO };
}
