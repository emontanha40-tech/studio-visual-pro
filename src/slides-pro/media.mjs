// Anexos do Gerador de Slides PRO: aceita vídeo (qualquer formato que o FFmpeg leia), imagem, áudio, PDF e texto.
// Tudo é convertido para formatos seguros do PowerPoint e do navegador. Anexos são dados não confiáveis: nunca viram instrução.
// Cada mídia guarda o original normalizado; as variantes (fundo em câmera lenta, tela do celular, painel, meia tela,
// mosaico) são recortadas só quando a direção de arte pede (variante()).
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
  if (head.startsWith('PK') && /\.pptx$/.test(e)) return 'pptx';
  if (/^image\//.test(mime) || /\.(png|jpe?g|webp|heic|heif|gif|bmp|tiff?)$/.test(e)) return 'imagem';
  if (/^video\//.test(mime) || /\.(mp4|mov|m4v|webm|mkv|avi|3gp|wmv|flv|mpe?g|ts)$/.test(e)) return 'video';
  if (/^audio\//.test(mime) || /\.(mp3|m4a|wav|ogg|oga|opus|aac|amr|flac|weba)$/.test(e)) return 'audio';
  if (/^text\//.test(mime) || /\.(txt|md|csv)$/.test(e)) return 'texto';
  if (head.includes('ftyp')) return 'video';
  return 'desconhecido';
}

async function probe(file) {
  const ffprobe = FFMPEG().replace(/ffmpeg$/, 'ffprobe');
  try {
    const { stdout } = await run(ffprobe, ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation:format=duration', '-of', 'json', file], { timeout: 30000 });
    const j = JSON.parse(stdout);
    const v = (j.streams || []).find((x) => x.codec_type === 'video');
    const rot = Math.abs(Number(v?.tags?.rotate ?? v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
    return { w: (rot ? v?.height : v?.width) || 0, h: (rot ? v?.width : v?.height) || 0, dur: Number(j.format?.duration) || 0, audio: (j.streams || []).some((x) => x.codec_type === 'audio') };
  } catch { return { w: 0, h: 0, dur: 0, audio: false }; }
}

const VIDEO_NORMAL = "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))',setsar=1,fps=30";
const H264 = ['-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart'];

export async function salvarAnexo(buf, { nome = 'anexo', mime = '', papel = '' } = {}) {
  if (!buf?.length) throw new Error('Arquivo vazio.');
  if (buf.length > MAX_UPLOAD_BYTES) throw new Error('Arquivo acima de 300 MB.');
  const id = randomBytes(12).toString('hex');
  const dir = path.join(UPLOADS(), id);
  await mkdir(dir, { recursive: true });
  const tipo = detectar(buf, nome, mime);
  if (tipo === 'desconhecido') throw new Error('Formato não reconhecido. Envie vídeo, imagem, PDF ou texto.');
  if (tipo === 'pptx' && papel !== 'referencia') throw new Error('PPTX só é aceito como modelo de referência.');
  if (papel === 'referencia' && !['imagem', 'pdf', 'pptx'].includes(tipo)) throw new Error('Modelo de referência: envie PNG, JPG, WebP, PDF ou PPTX.');
  const original = path.join(dir, 'original' + ext(nome));
  await writeFile(original, buf);
  const meta = { id, nome: String(nome).slice(0, 120), tipo, criadoEm: new Date().toISOString() };

  if (papel === 'referencia') {
    meta.uso = 'referencia'; meta.formato = tipo;
    const prev = [];
    try {
      let pdf = original;
      if (tipo === 'pptx') { // pré-visualização via LibreOffice (opcional): sem ele, só a leitura medida do arquivo
        await run('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', dir, original], { timeout: 120000, env: { ...process.env, HOME: dir } });
        pdf = path.join(dir, 'original.pdf');
      }
      if (tipo === 'imagem') {
        await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-frames:v', '1', '-vf', "scale='min(1280,iw)':-2", '-q:v', '4', path.join(dir, 'ref-1.jpg')], { timeout: 60000 });
        prev.push('ref-1.jpg');
      } else if (existsSync(pdf) && process.env.SVP_PDFTOPPM !== '0') { // SVP_PDFTOPPM=0: força o caminho sem poppler (testes)
        await run('pdftoppm', ['-jpeg', '-r', '60', '-f', '1', '-l', '3', pdf, path.join(dir, 'ref')], { timeout: 120000 });
        for (const f of ['ref-1.jpg', 'ref-2.jpg', 'ref-3.jpg', 'ref-01.jpg', 'ref-02.jpg', 'ref-03.jpg']) if (existsSync(path.join(dir, f))) prev.push(f);
      }
    } catch { meta.aviso = 'Não consegui gerar a pré-visualização do modelo; a análise usará só o que for possível ler do arquivo.'; }
    meta.previas = prev;
    if (tipo === 'imagem' && !prev.length) throw new Error('Não consegui ler essa imagem.');
  } else if (papel === 'logo') {
    if (tipo !== 'imagem') throw new Error('A logo precisa ser uma imagem (PNG com fundo transparente é o ideal).');
    await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-frames:v', '1', '-vf', "scale='min(900,iw)':-2", path.join(dir, 'logo.png')], { timeout: 60000 });
    meta.uso = 'logo';
  } else if (tipo === 'video' || tipo === 'audio') {
    const p = await probe(original);
    if (!p.w && p.audio) { // áudio (ou vídeo sem imagem): vira texto na hora de gerar (transcrição pela porta de IA)
      await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', '-t', '1800', path.join(dir, 'audio.mp3')], { timeout: 300000 });
      meta.tipo = 'audio'; meta.uso = 'audio'; meta.duracao = p.dur;
    } else {
      if (!p.w) throw new Error('Não consegui ler esse vídeo. Tente outro formato.');
      await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-t', String(VIDEO_MAX_S), '-vf', VIDEO_NORMAL, ...H264, path.join(dir, 'video.mp4')], { timeout: 300000 });
      const n = await probe(path.join(dir, 'video.mp4'));
      await run(FFMPEG(), ['-y', '-v', 'error', '-ss', String(Math.min(1, n.dur / 3)), '-i', path.join(dir, 'video.mp4'), '-frames:v', '1', path.join(dir, 'capa.png')], { timeout: 60000 });
      Object.assign(meta, { tipo: 'video', uso: 'midia', w: n.w, h: n.h, duracao: Math.min(n.dur, VIDEO_MAX_S) });
    }
  } else if (tipo === 'imagem') {
    const p = await probe(original);
    if (!p.w) throw new Error('Não consegui ler essa imagem.');
    await run(FFMPEG(), ['-y', '-v', 'error', '-i', original, '-frames:v', '1', '-vf', "scale='if(gt(iw,ih),min(2400,iw),-2)':'if(gt(iw,ih),-2,min(2400,ih))'", '-q:v', '3', path.join(dir, 'imagem.jpg')], { timeout: 60000 });
    const n = await probe(path.join(dir, 'imagem.jpg'));
    Object.assign(meta, { uso: 'midia', w: n.w, h: n.h });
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
  return {
    ...meta, dir, original: f(`original${ext(meta.nome)}`), previas: (meta.previas || []).map(f).filter(Boolean), logo: f('logo.png'), video: f('video.mp4'), capa: f('capa.png'), imagem: f('imagem.jpg'), audio: f('audio.mp3'),
    texto: f('texto.txt') ? await readFile(f('texto.txt'), 'utf8') : '',
  };
}

// Guarda a imagem gerada por IA como mídia do lote (mesmo formato de um anexo de imagem).
export async function salvarImagemIa(bytes, dir, nome) {
  await mkdir(dir, { recursive: true });
  const src = path.join(dir, nome + '.src'), dst = path.join(dir, nome + '.jpg');
  await writeFile(src, bytes);
  await run(FFMPEG(), ['-y', '-v', 'error', '-i', src, '-frames:v', '1', '-q:v', '3', dst], { timeout: 60000 });
  const n = await probe(dst);
  return { nome: nome + '.jpg', tipo: 'imagem', uso: 'midia', w: n.w, h: n.h, imagem: dst, ia: true };
}

// Variantes por uso (mesmas proporções do layout.mjs). Vídeo de fundo: câmera lenta 0,5×, até 10 s de origem.
const USOS = {
  fundo: { w: 1920, h: 1080, lento: true }, tela: { w: 516, h: 1164 }, meia: { w: 960, h: 1080 }, quadro: { w: 960, h: 720 }, painel: null,
};
const cobre = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;

/** Prepara a variante `uso` de uma mídia. Devolve { tipo, path, capa (data URI), duracao, w, h }. */
export async function variante(m, uso, destDir) {
  await mkdir(destDir, { recursive: true });
  const u = USOS[uso];
  const base = path.join(destDir, `${path.basename(m.dir || destDir)}-${uso}`);
  if (m.tipo === 'imagem') {
    if (!u) return { tipo: 'imagem', path: m.imagem, w: m.w, h: m.h };
    await run(FFMPEG(), ['-y', '-v', 'error', '-i', m.imagem, '-frames:v', '1', '-vf', cobre(u.w, u.h), '-q:v', '3', base + '.jpg'], { timeout: 60000 });
    return { tipo: 'imagem', path: base + '.jpg', w: u.w, h: u.h };
  }
  let vf = u ? cobre(u.w, u.h) : 'setsar=1';
  const args = ['-y', '-v', 'error', '-i', m.video];
  if (u?.lento) { args.push('-t', '10'); vf += ',setpts=2.0*PTS'; }
  await run(FFMPEG(), [...args, '-vf', vf + ',fps=30', ...H264, base + '.mp4'], { timeout: 300000 });
  await run(FFMPEG(), ['-y', '-v', 'error', '-ss', '0.5', '-i', base + '.mp4', '-frames:v', '1', base + '.png'], { timeout: 60000 });
  const n = await probe(base + '.mp4');
  return { tipo: 'video', path: base + '.mp4', capa: 'data:image/png;base64,' + (await readFile(base + '.png')).toString('base64'), duracao: n.dur, w: n.w, h: n.h };
}
