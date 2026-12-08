// Anexos do Gerador de Slides PRO: aceita vídeo (qualquer formato que o FFmpeg leia), imagem, PDF e texto.
// Tudo é convertido para formatos seguros do PowerPoint. Anexos são dados não confiáveis: nunca viram instrução.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
export const SLIDES_DIR = process.env.SLIDES_PRO_DIR || fileURLToPath(new URL('../../output/slides-pro', import.meta.url));
const UPLOADS = () => path.join(SLIDES_DIR, 'uploads');
const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg';
export const MAX_UPLOAD_BYTES = 300 * 1024 * 1024;
const VIDEO_MAX_S = 30;
const ID_RE = /^[a-f0-9]{24}$/;

const ext = (nome) => (path.extname(String(nome || '')).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin').slice(0, 8);

function detectar(buf, nome, mime = '') {
  const e = ext(nome);
  const head = buf.subarray(0, 16).toString('latin1');
  if (head.startsWith('%PDF')) return 'pdf';
  if (/^image\//.test(mime) || /\.(png|jpe?g|webp|heic|heif|gif|bmp|tiff?)$/.test(e)) return 'imagem';
  if (/^video\//.test(mime) || /\.(mp4|mov|m4v|webm|mkv|avi|3gp|wmv|flv|mpe?g|ts)$/.test(e)) return 'video';
  if (/^text\//.test(mime) || /\.(txt|md|csv)$/.test(e)) return 'texto';
  if (head.includes('ftyp')) return 'video';
  return 'desconhecido';
}

async function probe(file) {
  const ffprobe = FFMPEG().replace(/ffmpeg$/, 'ffprobe');
  try {
    const { stdout } = await run(ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], { timeout: 30000 });
    const j = JSON.parse(stdout);
    return { w: j.streams?.[0]?.width || 0, h: j.streams?.[0]?.height || 0, dur: Number(j.format?.duration) || 0 };
  } catch { return { w: 0, h: 0, dur: 0 }; }
}

// Tela do iPhone: 344×776 (proporção do app). Vídeo e print verticais são enquadrados nela.
const TELA = 'scale=516:1164:force_original_aspect_ratio=increase,crop=516:1164,setsar=1';

export async function salvarAnexo(buf, { nome = 'anexo', mime = '', papel = '' } = {}) {
  if (!buf?.length) throw new Error('Arquivo vazio.');
  if (buf.length > MAX_UPLOAD_BYTES) throw new Error('Arquivo acima de 300 MB.');
  const id = randomBytes(12).toString('hex');
  const dir = path.join(UPLOADS(), id);
  await mkdir(dir, { recursive: true });
  const tipo = detectar(buf, nome, mime);
  if (tipo === 'desconhecido') throw new Error('Formato não reconhecido. Envie vídeo, imagem, PDF ou texto.');
  const original = path.join(dir, 'original' + ext(nome));
  await writeFile(original, buf);
  const meta = { id, nome: String(nome).slice(0, 120), tipo, criadoEm: new Date().toISOString() };

  if (papel === 'logo') {
    if (tipo !== 'imagem') throw new Error('A logo precisa ser uma imagem (PNG com fundo transparente é o ideal).');
    await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-frames:v', '1', '-vf', "scale='min(900,iw)':-2", path.join(dir, 'logo.png')], { timeout: 60000 });
    meta.uso = 'logo';
  } else if (tipo === 'video') {
    const p = await probe(original);
    if (!p.w) throw new Error('Não consegui ler esse vídeo. Tente outro formato.');
    await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-t', String(VIDEO_MAX_S), '-an', '-vf', `${TELA},fps=30`,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '24', '-movflags', '+faststart', path.join(dir, 'tela.mp4')], { timeout: 300000 });
    await run(FFMPEG(), ['-y', '-v', 'error', '-ss', String(Math.min(1, p.dur / 2)), '-i', path.join(dir, 'tela.mp4'), '-frames:v', '1', path.join(dir, 'capa.png')], { timeout: 60000 });
    meta.duracao = Math.min(p.dur, VIDEO_MAX_S);
    meta.uso = 'tela';
  } else if (tipo === 'imagem') {
    const p = await probe(original);
    if (!p.w) throw new Error('Não consegui ler essa imagem.');
    if (p.h > p.w * 1.3) {
      meta.uso = 'tela'; // print vertical de app → vai no iPhone
      await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-frames:v', '1', '-vf', TELA, path.join(dir, 'capa.png')], { timeout: 60000 });
    } else {
      meta.uso = 'foto'; // horizontal → fundo de capa/divisória
      await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-frames:v', '1', '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080', '-q:v', '3', path.join(dir, 'foto.jpg')], { timeout: 60000 });
    }
  } else if (tipo === 'pdf') {
    meta.uso = 'texto';
    try {
      const { stdout } = await run('pdftotext', ['-layout', '-l', '40', original, '-'], { timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
      await writeFile(path.join(dir, 'texto.txt'), stdout.slice(0, 30000));
    } catch { await writeFile(path.join(dir, 'texto.txt'), ''); meta.aviso = 'PDF sem texto legível (pode ser imagem escaneada).'; }
  } else {
    meta.uso = 'texto';
    await writeFile(path.join(dir, 'texto.txt'), buf.toString('utf8').slice(0, 30000));
  }
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta));
  return meta;
}

export async function carregarAnexo(id) {
  if (!ID_RE.test(id)) throw new Error('Anexo inválido.');
  const dir = path.join(UPLOADS(), id);
  const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'));
  const f = (n) => (existsSync(path.join(dir, n)) ? path.join(dir, n) : null);
  return { ...meta, logo: f('logo.png'), video: f('tela.mp4'), capa: f('capa.png'), foto: f('foto.jpg'), texto: f('texto.txt') ? await readFile(f('texto.txt'), 'utf8') : '' };
}

// Foto de capa vinda do acervo (bytes) → 1920×1080 JPEG em arquivo temporário do lote.
export async function prepararFoto(bytes, destino) {
  const tmp = destino + '.src';
  await writeFile(tmp, bytes);
  await run(FFMPEG(), ['-y', '-v', 'error', '-i', tmp, '-frames:v', '1', '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080', '-q:v', '3', destino], { timeout: 60000 });
  return destino;
}
