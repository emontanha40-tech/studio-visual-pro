// Base oficial de cada evento: arquivos que o dono (ou a Divisão/União) forneceu. O motor usa como estão, sem redesenhar.
// Só preenche os campos "Local" e "Data" que a própria arte oficial deixa em branco.
import { readFile, writeFile, mkdir, readdir, rm, mkdtemp } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createZip } from '../kit/zip.mjs';

const run = promisify(execFile);
const erro = (m, status = 400) => Object.assign(new Error(m), { status });
const tipoDe = (b, nome = '') => (b?.subarray(4, 8).toString('latin1') === 'ftyp' ? 'mp4' : b?.[0] === 0x50 && b[1] === 0x4b && /\.pptx$/i.test(nome) ? 'pptx' : b?.[0] === 0x89 && b[1] === 0x50 ? 'png' : b?.[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b?.subarray(0, 5).toString('latin1') === '%PDF-' ? 'pdf' : '');
const MIME = { png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf', mp4: 'video/mp4', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
export const MAX_BASE = 200 * 1024 * 1024;
const MAX_NO_ZIP = 30 * 1024 * 1024; // arquivo maior baixa sozinho: o ZIP é montado na memória do servidor
const nomeLimpo = (n) => String(n || 'arquivo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[^A-Za-z0-9._ -]+/g, ' ').replace(/\s+/g, '_').replace(/^[._-]+/, '').slice(0, 60) || 'arquivo';

// Campos em branco das artes oficiais, em proporção da página: [x, y, largura, altura].
const CAMPOS = {
  'semana-santa': [
    { se: /cartaz/i, pagina: 1, cor: '#2b1606', local: [0.262, 0.829, 0.56, 0.045], data: [0.262, 0.877, 0.56, 0.046] },
    { se: /convite/i, pagina: 2, cor: '#1c1c1c', local: [0.35, 0.685, 0.43, 0.053], data: [0.35, 0.762, 0.43, 0.052] },
  ],
};

export function funcaoDe(nome, w, h, tipo) {
  const n = nome.toLowerCase();
  if (tipo === 'pptx') return 'Apresentação de sermão';
  if (tipo === 'mp4') return (/count|contagem|temporizador/.test(n) ? 'Vídeo: contagem regressiva' : /loop/.test(n) ? 'Vídeo: telão em loop' : /vinheta|teaser|abertura/.test(n) ? 'Vídeo: vinheta de abertura' : 'Vídeo');
  const porNome = [[/cartaz/, 'Cartaz'], [/decis/, 'Cartão de decisão'], [/convite/, 'Convite'], [/sermon/, 'Sermonário'], [/estudo/, 'Estudo para pequeno grupo'],
    [/story|stories/, 'Story'], [/feed/, 'Feed'], [/backdrop|fundo_de_palco/, 'Backdrop'], [/wind/, 'Wind banner'], [/fundo|telao|slide|^0\d\d/, 'Telão e fundo de slides']].find(([re]) => re.test(n));
  if (porNome) return porNome[1];
  if (tipo === 'pdf' || !w) return 'Material';
  const r = w / h;
  return Math.abs(r - 1) < 0.03 ? 'Arte quadrada' : Math.abs(r - 0.8) < 0.03 ? 'Feed' : Math.abs(r - 9 / 16) < 0.03 ? 'Story' : Math.abs(r - 16 / 9) < 0.05 ? 'Telão e fundo de slides' : 'Peça';
}

function medidas(b, tipo) {
  if (tipo === 'png') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (tipo !== 'jpg') return [0, 0];
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i += 1; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return [0, 0];
}

// As artes aparecem primeiro; documentos e sermões por último.
const ORDEM = ['Arte quadrada', 'Feed', 'Story', 'Cartaz', 'Convite', 'Cartão de decisão', 'Vídeo: vinheta de abertura', 'Vídeo: telão em loop', 'Vídeo: contagem regressiva', 'Vídeo', 'Telão e fundo de slides', 'Backdrop', 'Wind banner', 'Peça', 'Sermonário', 'Estudo para pequeno grupo', 'Material', 'Apresentação de sermão'];
const pasta = (dir, id) => path.join(dir, id, 'base');

export async function listarBase(id, { dir }) {
  const d = pasta(dir, id);
  const nomes = (await readdir(d).catch(() => [])).filter((n) => n.endsWith('.json'));
  const itens = await Promise.all(nomes.map((n) => readFile(path.join(d, n), 'utf8').then(JSON.parse).catch(() => null)));
  const posicao = (x) => { const i = ORDEM.indexOf(x.funcao); return i < 0 ? ORDEM.length : i; };
  return itens.filter(Boolean).sort((a, b) => posicao(a) - posicao(b) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true, sensitivity: 'base' }));
}

async function paginaPng(buf, pagina, dpi) {
  const t = await mkdtemp(path.join(tmpdir(), 'base-'));
  try {
    await writeFile(path.join(t, 'a.pdf'), buf);
    await run('pdftoppm', ['-r', String(dpi), '-f', String(pagina), '-l', String(pagina), '-png', '-singlefile', path.join(t, 'a.pdf'), path.join(t, 'p')], { timeout: 90000 });
    return await readFile(path.join(t, 'p.png'));
  } finally { await rm(t, { recursive: true, force: true }); }
}

async function miniatura(buf, tipo, destino) {
  if (tipo === 'pptx') return;
  const t = await mkdtemp(path.join(tmpdir(), 'mini-'));
  try {
    const origem = path.join(t, tipo === 'pdf' ? 'o.png' : `o.${tipo}`);
    await writeFile(origem, tipo === 'pdf' ? await paginaPng(buf, 1, 60) : buf);
    await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...(tipo === 'mp4' ? ['-ss', '3'] : []), '-i', origem, '-vf', 'scale=560:560:force_original_aspect_ratio=decrease', '-frames:v', '1', '-q:v', '4', destino], { timeout: 90000 });
  } finally { await rm(t, { recursive: true, force: true }); }
}

export async function guardarBase(id, nome, buf, { dir, fonte = 'Enviado pelo proprietário' }) {
  const tipo = tipoDe(buf, String(nome || ''));
  if (!tipo) throw erro('Envie PNG, JPG, PDF, MP4 ou PowerPoint.');
  if (buf.length > MAX_BASE) throw erro('Arquivo acima de 200 MB.', 413);
  const d = pasta(dir, id);
  await mkdir(d, { recursive: true });
  const base = nomeLimpo(nome);
  const chave = createHash('sha1').update(base.toLowerCase()).digest('hex').slice(0, 16);
  const [w, h] = medidas(buf, tipo);
  const item = { chave, nome: `${base}.${tipo}`, tipo, w, h, bytes: buf.length, funcao: funcaoDe(base, w, h, tipo), fonte: String(fonte).slice(0, 200), em: new Date().toISOString(),
    alerta: w && Math.min(w, h) < 1000 ? 'baixa resolução' : '' };
  await writeFile(path.join(d, `${chave}.bin`), buf);
  await miniatura(buf, tipo, path.join(d, `${chave}.jpg`)).catch(() => {});
  await writeFile(path.join(d, `${chave}.json`), JSON.stringify(item));
  return item;
}

export async function miniDe(id, chave, { dir }) {
  if (!/^[a-f0-9]{16}$/.test(chave)) throw erro('Arquivo não encontrado.', 404);
  return readFile(path.join(pasta(dir, id), `${chave}.jpg`)).catch(() => { throw erro('Prévia indisponível.', 404); });
}

export async function arquivoDe(id, chave, { dir }) {
  const item = (await listarBase(id, { dir })).find((x) => x.chave === chave);
  if (!item) throw erro('Arquivo não encontrado.', 404);
  return { item, mime: MIME[item.tipo], data: await readFile(path.join(pasta(dir, id), `${item.chave}.bin`)) };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Escreve Local e Data dentro dos campos em branco da arte oficial. O resto da página não muda. */
async function preencher(paginas) {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ timeout: 20000, ...(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage();
    const saida = [];
    for (const { png, regra, local, data } of paginas) {
      const W = png.readUInt32BE(16), H = png.readUInt32BE(20);
      await page.setViewportSize({ width: W, height: H });
      const caixa = ([x, y, w, h], texto) => `<div style="position:absolute;left:${x * W}px;top:${y * H}px;width:${w * W}px;height:${h * H}px;display:flex;align-items:center;font:600 ${h * H * 0.44}px Arial,sans-serif;color:${regra.cor};white-space:nowrap;overflow:hidden"><span>${esc(texto)}</span></div>`;
      await page.setContent(`<meta charset="utf-8"><body style="margin:0"><img src="data:image/png;base64,${png.toString('base64')}" style="display:block;width:${W}px;height:${H}px">${caixa(regra.local, local)}${caixa(regra.data, data)}`);
      // Texto longo encolhe até caber no campo oficial.
      await page.evaluate(() => { for (const s of document.querySelectorAll('span')) for (let i = 0; i < 30 && s.offsetWidth > s.parentElement.clientWidth; i += 1) s.parentElement.style.fontSize = `${parseFloat(s.parentElement.style.fontSize) * 0.94}px`; });
      saida.push(await page.screenshot({ type: 'jpeg', quality: 94 }));
    }
    return saida;
  } finally { await browser.close(); }
}

/** Pack completo: os arquivos oficiais como vieram e, se houver local ou data, as peças com os campos preenchidos. */
export async function packBase(id, { local = '', quando = '' }, { dir, nome = id }) {
  const itens = await listarBase(id, { dir });
  if (!itens.length) throw erro('Este evento ainda não tem base.', 409);
  const arquivos = [], paraPreencher = [], grandes = [];
  for (const i of itens) {
    if (i.bytes > MAX_NO_ZIP) { grandes.push(i); continue; }
    const data = (await arquivoDe(id, i.chave, { dir })).data;
    arquivos.push({ name: `${/^Adaptado/.test(i.fonte) ? 'adaptado' : 'oficial'}/${i.nome}`, data });
    const regra = (CAMPOS[id] || []).find((r) => r.se.test(i.nome));
    if (regra && i.tipo === 'pdf' && (local || quando)) paraPreencher.push({ nome: i.nome.replace(/\.pdf$/, ''), regra, local, data: quando, png: await paginaPng(data, regra.pagina, 300) });
  }
  if (paraPreencher.length) (await preencher(paraPreencher)).forEach((jpg, k) => arquivos.push({ name: `preenchido/${paraPreencher[k].nome}_preenchido.jpg`, data: jpg }));
  const leia = [`${nome}`, 'Pasta "oficial": arquivos da base, sem alteração. Pasta "adaptado": formatos que o SVP recortou da arte oficial.', grandes.length ? `Arquivos grandes, baixe um a um na tela: ${grandes.map((i) => i.nome).join(', ')}.` : '', paraPreencher.length ? 'Pasta "preenchido": campos Local e Data completados pelo SVP em JPG (conferir antes de imprimir; o convite preenchido é só o verso).' : 'Informe local e data na tela para receber as peças preenchidas.',
    '', ...itens.map((i) => `- ${i.nome} (${i.funcao}${i.w ? `, ${i.w}x${i.h}` : ''}) · ${i.fonte}${i.alerta ? ` · ATENÇÃO: ${i.alerta}` : ''}`)].join('\n');
  return createZip([...arquivos, { name: 'LEIA.txt', data: Buffer.from(leia, 'utf8') }]);
}
