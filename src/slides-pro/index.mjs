// Orquestrador do Gerador de Slides PRO: briefing + anexos → refino → roteiro → PPTX animado.
import { mkdir, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { BriefingSchema, RoteiroSchema } from './schema.mjs';
import { carregarAnexo, prepararFoto, SLIDES_DIR } from './media.mjs';
import { planejar } from './planner.mjs';
import { renderizarPptx } from './pptx.mjs';
import { resolvePhoto } from '../kit/photos.mjs';

const run = promisify(execFile);
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'apresentacao';

async function medidaLogo(file) {
  const ffprobe = (process.env.FFMPEG_PATH || 'ffmpeg').replace(/ffmpeg$/, 'ffprobe');
  const { stdout } = await run(ffprobe, ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file]);
  const [w, h] = stdout.trim().split(',').map(Number);
  const k = Math.min(2.8 / w, 1.1 / h);
  return { path: file, w: w * k, h: h * k };
}

/**
 * @param {object} entrada briefing bruto (validado aqui)
 * @param {object} [deps] { env, fetchImpl, clientes, roteiro } — `roteiro` pronto pula as IAs (uso pelo MCP/testes)
 */
export async function gerarApresentacao(entrada, deps = {}) {
  const b = BriefingSchema.parse(entrada);
  const semente = b.semente ?? Number.parseInt(randomBytes(4).toString('hex'), 16) % 1e9;
  const anexos = await Promise.all(b.anexos.map(carregarAnexo));
  const logoAnexo = b.logo ? await carregarAnexo(b.logo) : null;

  let roteiro, rastro, refinado = '';
  if (deps.roteiro) {
    roteiro = RoteiroSchema.parse(deps.roteiro);
    rastro = { refino: null, roteiro: 'fornecido', avisos: [] };
  } else {
    ({ roteiro, rastro, refinado } = await planejar(b, anexos, deps));
  }

  const id = randomBytes(12).toString('hex');
  const dir = path.join(SLIDES_DIR, id);
  await mkdir(dir, { recursive: true });

  // Fotos das capas: as do cliente primeiro; depois o acervo local do nicho (nunca rostos gerados por IA).
  const fotos = anexos.filter((a) => a.foto).map((a) => a.foto);
  if (fotos.length < 2) {
    for (const [k, nicho] of [b.tema, 'geral'].entries()) {
      const f = await resolvePhoto({ nicho, env: deps.env || process.env, fetchImpl: deps.fetchImpl }).catch(() => null);
      if (f) fotos.push(await prepararFoto(f.bytes, path.join(dir, `foto-${k}.jpg`)));
    }
  }
  const telas = anexos.filter((a) => a.uso === 'tela').map((a) => ({ video: a.video, capa: a.capa, duracao: a.duracao, nome: a.nome }));
  const logo = logoAnexo?.logo ? await medidaLogo(logoAnexo.logo) : null;

  const pptx = await renderizarPptx(roteiro, { cor: b.cor.startsWith('#') ? b.cor : '#' + b.cor, semente, midia: { fotos: [...new Set(fotos)], telas }, logo });
  const arquivo = `${slug(roteiro.titulo)}.pptx`;
  await writeFile(path.join(dir, arquivo), pptx);
  const resumo = {
    id, arquivo, semente, bytes: pptx.length, criadoEm: new Date().toISOString(),
    provedores: { refino: rastro.refino, roteiro: rastro.roteiro }, avisos: rastro.avisos,
    slides: roteiro.slides.map((s) => ({ tipo: s.tipo, titulo: s.titulo || s.frase || s.chamada })),
  };
  await writeFile(path.join(dir, 'roteiro.json'), JSON.stringify({ briefing: { ...b, conteudo: b.conteudo.slice(0, 2000) }, refinado, roteiro, resumo }, null, 1));
  return { ...resumo, caminho: path.join(dir, arquivo) };
}

export function caminhoLote(id, arquivo) {
  if (!/^[a-f0-9]{24}$/.test(id) || !/^[A-Za-z0-9-]+\.pptx$/.test(arquivo)) return null;
  return path.join(SLIDES_DIR, id, arquivo);
}
