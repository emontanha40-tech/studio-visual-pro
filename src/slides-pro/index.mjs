// Orquestrador do Gerador de Slides PRO: briefing + anexos (texto, áudio, mídia) → refino em blocos → direção de arte
// → cenas → PowerPoint animado + web animada (as duas a partir das MESMAS cenas).
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { BriefingSchema, RoteiroSchema } from './schema.mjs';
import { carregarAnexo, SLIDES_DIR, variante, salvarImagemIa } from './media.mjs';
import { planejar, midiasDe } from './planner.mjs';
import { planejarCenas, necessidades, montar } from './layout.mjs';
import { escreverPptx, iconeData, ASSETS_PADRAO } from './pptx.mjs';
import { escreverWeb, fontesDe } from './web.mjs';
import { transcreverAudio, gerarImagem, limiteImagens } from './ia.mjs';

const run = promisify(execFile);
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'apresentacao';

async function medidaLogo(file) {
  const ffprobe = (process.env.FFMPEG_PATH || 'ffmpeg').replace(/ffmpeg$/, 'ffprobe');
  const { stdout } = await run(ffprobe, ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file]);
  const [w, h] = stdout.trim().split(',').map(Number);
  const k = Math.min(2.8 / w, 1.1 / h);
  return { path: file, w: w * k, h: h * k };
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp4': 'video/mp4' };
async function dataUri(p) {
  if (p.startsWith('data:')) return p;
  return `data:${MIME[path.extname(p).toLowerCase()] || 'application/octet-stream'};base64,` + (await readFile(p)).toString('base64');
}

/** Áudios viram texto (transcrição pela porta de IA), guardada junto do anexo para não pagar duas vezes. */
async function transcrever(a, deps, avisos) {
  if (a.uso !== 'audio') return a;
  const cache = path.join(a.dir, 'texto.txt');
  if (a.texto) return { ...a, uso: 'texto', audio: true };
  try {
    const t = await transcreverAudio(await readFile(a.audio), 'audio/mpeg', { env: deps.env || process.env, fetchImpl: deps.fetchImpl });
    await writeFile(cache, t.texto);
    return { ...a, uso: 'texto', audio: true, texto: t.texto };
  } catch (e) {
    avisos.push(`Áudio "${a.nome}" não transcrito: ${String(e.message || e).slice(0, 160)}`);
    return { ...a, uso: 'ignorado' };
  }
}

/**
 * @param {object} entrada briefing bruto (validado aqui)
 * @param {object} [deps] { env, fetchImpl, clientes, roteiro } — `roteiro` pronto pula as IAs (uso pelo MCP/testes)
 */
export async function gerarApresentacao(entrada, deps = {}) {
  const b = BriefingSchema.parse(entrada);
  const env = deps.env || process.env;
  const semente = b.semente ?? Number.parseInt(randomBytes(4).toString('hex'), 16) % 1e9;
  const avisos = [];
  const brutos = await Promise.all(b.anexos.map(carregarAnexo));
  const anexos = [];
  for (const a of brutos) anexos.push(await transcrever(a, deps, avisos));
  const logoAnexo = b.logo ? await carregarAnexo(b.logo) : null;

  let roteiro, rastro, refinado = '';
  if (deps.roteiro) {
    roteiro = RoteiroSchema.parse(deps.roteiro);
    rastro = { refino: null, roteiro: 'fornecido', avisos: [] };
  } else {
    ({ roteiro, rastro, refinado } = await planejar(b, anexos, { ...deps, env, preset: b.preset }));
  }
  rastro.avisos.unshift(...avisos);

  const id = randomBytes(12).toString('hex');
  const dir = path.join(SLIDES_DIR, id);
  await mkdir(dir, { recursive: true });
  const midias = midiasDe(anexos);

  // Fundos por IA (hub de IAs ou chave direta), só onde a direção de arte pediu e não há mídia do cliente.
  let restantes = limiteImagens(env);
  for (const s of roteiro.slides) {
    if (!restantes || !s.imagemIa || s.midia !== undefined) continue;
    try {
      const im = await gerarImagem(s.imagemIa, { env, fetchImpl: deps.fetchImpl });
      midias.push(await salvarImagemIa(im.bytes, dir, `ia-${midias.length}`));
      s.midia = midias.length - 1; s.cena = 'foto'; restantes--;
      rastro.imagens = (rastro.imagens || 0) + 1;
    } catch (e) { rastro.avisos.push('Imagem por IA: ' + String(e.message || e).slice(0, 160)); restantes = 0; }
  }

  const preset = b.preset || roteiro.preset;
  const plano = planejarCenas(roteiro, { preset, semente, midias });
  const prontas = new Map();
  for (const { i, uso } of necessidades(plano)) {
    try { prontas.set(`${i}:${uso}`, await variante({ ...midias[i], dir: midias[i].dir || path.join(dir, `m${i}`) }, uso, path.join(dir, 'midia'))); }
    catch (e) { rastro.avisos.push(`Mídia "${midias[i].nome}" não preparada: ${String(e.message || e).slice(0, 120)}`); }
  }
  const logo = logoAnexo?.logo ? await medidaLogo(logoAnexo.logo) : null;
  const cor = b.cor.startsWith('#') ? b.cor : '#' + b.cor;
  const cena = montar(roteiro, { cor, semente, plano, midia: (i, uso) => prontas.get(`${i}:${uso}`) || null, logo, icone: iconeData, assets: ASSETS_PADRAO });

  const pptx = await escreverPptx(cena);
  const fontes = new Map();
  for (const p of fontesDe(cena)) fontes.set(p, await dataUri(p));
  for (const sl of cena.slides) for (const el of sl.els) if (el.o.capa && !fontes.has(el.o.capa)) fontes.set(el.o.capa, await dataUri(el.o.capa));
  const html = escreverWeb(cena, (p) => fontes.get(p) || p);

  const nome = slug(roteiro.titulo);
  const arquivo = `${nome}.pptx`, arquivoWeb = `${nome}.html`;
  await writeFile(path.join(dir, arquivo), pptx);
  await writeFile(path.join(dir, arquivoWeb), html);
  const resumo = {
    id, arquivo, arquivoWeb, semente, preset: preset || 'cinematico', bytes: pptx.length, criadoEm: new Date().toISOString(),
    provedores: { refino: rastro.refino, roteiro: rastro.roteiro }, imagensIa: rastro.imagens || 0, avisos: rastro.avisos,
    slides: roteiro.slides.map((s, k) => ({ tipo: s.tipo, titulo: s.titulo || s.frase || s.chamada || s.numero, cena: plano[k].cena, transicao: plano[k].transicao })),
  };
  await writeFile(path.join(dir, 'roteiro.json'), JSON.stringify({ briefing: { ...b, conteudo: b.conteudo.slice(0, 2000) }, refinado, roteiro, plano, resumo }, null, 1));
  return { ...resumo, caminho: path.join(dir, arquivo), caminhoWeb: path.join(dir, arquivoWeb) };
}

export function caminhoLote(id, arquivo) {
  if (!/^[a-f0-9]{24}$/.test(id) || !/^[A-Za-z0-9-]+\.(pptx|html)$/.test(arquivo)) return null;
  return path.join(SLIDES_DIR, id, arquivo);
}
