// Base oficial de cada evento: arquivos que o dono (ou a Divisão/União) forneceu. O motor usa como estão, sem redesenhar.
// Só preenche os campos "Local" e "Data" que a própria arte oficial deixa em branco.
import { readFile, writeFile, mkdir, readdir, rm, mkdtemp, rename } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createZip } from '../kit/zip.mjs';
import { campanhaPorId } from './catalogo.mjs';

const run = promisify(execFile);
const erro = (m, status = 400) => Object.assign(new Error(m), { status });
const tipoDe = (b, nome = '') => (b?.subarray(4, 8).toString('latin1') === 'ftyp' ? 'mp4' : b?.[0] === 0x50 && b[1] === 0x4b && /\.pptx$/i.test(nome) ? 'pptx' : b?.[0] === 0x89 && b[1] === 0x50 ? 'png' : b?.[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b?.subarray(0, 5).toString('latin1') === '%PDF-' ? 'pdf' : '');
const MIME = { png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf', mp4: 'video/mp4', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
export const MAX_BASE = 200 * 1024 * 1024;
const MAX_NO_ZIP = 30 * 1024 * 1024; // arquivo maior baixa sozinho: o ZIP é montado na memória do servidor
const nomeLimpo = (n) => String(n || 'arquivo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[^A-Za-z0-9._ -]+/g, ' ').replace(/\s+/g, '_').replace(/^[._-]+/, '').slice(0, 60) || 'arquivo';

// Regra do dono: só entra material do ano da campanha (2027). "2048x2048" é medida, não ano.
export function anoErrado(nome, ano) {
  const achados = [...String(nome).matchAll(/(?<!\d|\dx)20[2-4]\d(?!\d|x\d)/gi)].map((x) => x[0]);
  return ano && achados.length && !achados.includes(ano) ? achados[0] : '';
}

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
  const especial = tipo === 'mp4' || tipo === 'pdf' ? null : [[/logo/, 'Logo'], [/moldura/, 'Moldura de story'], [/capa/, 'Capa de rede social'], [/banner/, 'Banner']].find(([re]) => re.test(n));
  if (especial) return especial[1];
  if (tipo === 'mp4') return (/count|contagem|temporizador/.test(n) ? 'Vídeo: contagem regressiva' : /loop/.test(n) ? 'Vídeo: telão em loop' : /vinheta|teaser|abertura/.test(n) ? 'Vídeo: vinheta de abertura' : 'Vídeo');
  const porNome = [[/cartaz/, 'Cartaz'], [/decis/, 'Cartão de decisão'], [/convite/, 'Convite'], [/sermon/, 'Sermonário'], [/estudo/, 'Estudo para pequeno grupo'], [/guia|orientac|manual/, 'Material'],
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
const ORDEM = ['Arte quadrada', 'Feed', 'Story', 'Moldura de story', 'Capa de rede social', 'Banner', 'Cartaz', 'Convite', 'Cartão de decisão', 'Vídeo: vinheta de abertura', 'Vídeo: telão em loop', 'Vídeo: contagem regressiva', 'Vídeo', 'Telão e fundo de slides', 'Backdrop', 'Wind banner', 'Peça', 'Logo', 'Sermonário', 'Estudo para pequeno grupo', 'Material', 'Apresentação de sermão'];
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
  const ano = campanhaPorId(id)?.iso?.[0].slice(0, 4);
  const outro = anoErrado(nome, ano);
  if (outro) throw erro(`Recusado: "${String(nome).slice(0, 80)}" é de ${outro}. Esta campanha só aceita material de ${ano}.`, 409);
  const d = pasta(dir, id);
  await mkdir(d, { recursive: true });
  const base = nomeLimpo(nome);
  const chave = createHash('sha1').update(base.toLowerCase()).digest('hex').slice(0, 16);
  const [w, h] = medidas(buf, tipo);
  const item = { chave, nome: `${base}.${tipo}`, tipo, w, h, bytes: buf.length, funcao: funcaoDe(base, w, h, tipo), fonte: String(fonte).slice(0, 200), em: new Date().toISOString(),
    alerta: w && ['Arte quadrada', 'Feed', 'Story', 'Telão e fundo de slides'].includes(funcaoDe(base, w, h, tipo)) && Math.min(w, h) < 1000 ? 'baixa resolução' : '' };
  await writeFile(path.join(d, `${chave}.bin`), buf);
  await rm(path.join(d, `${chave}.fiscal`), { force: true });
  await miniatura(buf, tipo, path.join(d, `${chave}.jpg`)).catch(() => {});
  await writeFile(path.join(d, `${chave}.json`), JSON.stringify(item));
  return item;
}

/** Tira da base sem apagar: vai para "retirados", com o motivo. */
export async function retirarBase(id, chave, motivo, { dir }) {
  const { item } = await arquivoDe(id, chave, { dir });
  const de = pasta(dir, id), para = path.join(dir, id, 'retirados');
  await mkdir(para, { recursive: true });
  for (const ext of ['bin', 'jpg', 'json']) await rename(path.join(de, `${chave}.${ext}`), path.join(para, `${chave}.${ext}`)).catch(() => {});
  await rm(path.join(de, `${chave}.fiscal`), { force: true });
  await writeFile(path.join(para, `${chave}.motivo.txt`), `${new Date().toISOString()} ${String(motivo || 'Retirado na tela').slice(0, 300)}\n`);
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
      // Texto longo encolhe até caber no campo oficial. "escala" diz quanto encolheu; o fiscal reprova o que ficaria ilegível ou cortado.
      const medida = await page.evaluate(() => {
        let escala = 1, cabe = true;
        for (const s of document.querySelectorAll('span')) {
          const original = parseFloat(s.parentElement.style.fontSize);
          for (let i = 0; i < 30 && s.offsetWidth > s.parentElement.clientWidth; i += 1) s.parentElement.style.fontSize = `${parseFloat(s.parentElement.style.fontSize) * 0.94}px`;
          escala = Math.min(escala, parseFloat(s.parentElement.style.fontSize) / original);
          cabe = cabe && s.offsetWidth <= s.parentElement.clientWidth + 1;
        }
        return { escala, cabe };
      });
      saida.push({ jpg: await page.screenshot({ type: 'jpeg', quality: 95 }), ...medida });
    }
    return saida;
  } finally { await browser.close(); }
}

/** Geometria da página em pontos: tamanho e área final de corte (TrimBox). */
export async function caixasPdf(buf, pagina = 1) {
  const t = await mkdtemp(path.join(tmpdir(), 'box-'));
  try {
    await writeFile(path.join(t, 'a.pdf'), buf);
    const { stdout } = await run('pdfinfo', ['-box', '-f', String(pagina), '-l', String(pagina), path.join(t, 'a.pdf')], { timeout: 60000 });
    const tam = stdout.match(/Page\s+\d+ size:\s+([\d.]+) x ([\d.]+)/);
    const caixa = (nome) => stdout.match(new RegExp(`${nome}:\\s+([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)`))?.slice(1).map(Number);
    const total = Number(stdout.match(/^Pages:\s+(\d+)/m)?.[1] || 1);
    const [w, h] = [Number(tam?.[1] || 0), Number(tam?.[2] || 0)];
    return { w, h, paginas: total, trim: caixa('TrimBox') || [0, 0, w, h], bleed: caixa('BleedBox') || [0, 0, w, h] };
  } finally { await rm(t, { recursive: true, force: true }); }
}

/** Recorta as marcas de corte e a sangria: é a versão para ver e compartilhar no celular. */
async function aparar(imagem, ext, { w, h, trim: [x0, y0, x1, y1] }) {
  const t = await mkdtemp(path.join(tmpdir(), 'ap-'));
  try {
    const origem = path.join(t, `o.${ext}`), destino = path.join(t, 's.jpg');
    await writeFile(origem, imagem);
    await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', origem, '-vf', `crop=iw*${(x1 - x0) / w}:ih*${(y1 - y0) / h}:iw*${x0 / w}:ih*${(h - y1) / h}`, '-frames:v', '1', '-q:v', '2', destino], { timeout: 90000 });
    return await readFile(destino);
  } finally { await rm(t, { recursive: true, force: true }); }
}

/** Arquivo editável (abre no Canva, PowerPoint e Google Apresentações): arte oficial ao fundo, Local e Data como texto. */
async function editavel(fundo, caixas, regra, { local, data }) {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const { w, h, trim: [x0, y0, x1, y1] } = caixas;
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'PECA', width: (x1 - x0) / 72, height: (y1 - y0) / 72 });
  pptx.layout = 'PECA';
  const slide = pptx.addSlide();
  slide.addImage({ data: `image/jpeg;base64,${fundo.toString('base64')}`, x: 0, y: 0, w: (x1 - x0) / 72, h: (y1 - y0) / 72 });
  for (const [campo, texto] of [[regra.local, local || 'Local'], [regra.data, data || 'Data']]) {
    const [cx, cy, cw, ch] = campo;
    slide.addText(texto, { x: (cx * w - x0) / 72, y: (cy * h - (h - y1)) / 72, w: (cw * w) / 72, h: (ch * h) / 72, fontFace: 'Arial', bold: true, fontSize: Math.round(ch * h * 0.44), color: regra.cor.slice(1), margin: 0, valign: 'middle', fit: 'shrink' });
  }
  return Buffer.from(await pptx.write({ outputType: 'nodebuffer' }));
}

/** Peças com campos oficiais preenchidos (usado pelo pacote, pelo fiscal e pelo parecer visual). */
export async function camposPreenchidos(id, { local = '', quando = '' }, { dir }) {
  if (!local && !quando) return [];
  const alvos = [];
  for (const i of await listarBase(id, { dir })) {
    const regra = (CAMPOS[id] || []).find((r) => r.se.test(i.nome));
    if (!regra || i.tipo !== 'pdf') continue;
    const { data } = await arquivoDe(id, i.chave, { dir });
    alvos.push({ nome: i.nome.replace(/\.pdf$/, ''), regra, local, data: quando, pdf: data, caixas: await caixasPdf(data, regra.pagina), png: await paginaPng(data, regra.pagina, 300) });
  }
  const feitos = alvos.length ? await preencher(alvos) : [];
  return alvos.map((a, k) => ({ ...a, ...feitos[k] }));
}

const PASTAS = { postar: '1_Para_postar', imprimir: '2_Para_imprimir', editar: '3_Para_editar', telao: '4_Telao_e_videos', estudo: '5_Pregacao_e_estudo' };
const pastaDe = (i) => (i.tipo === 'pptx' || ['Sermonário', 'Estudo para pequeno grupo', 'Material'].includes(i.funcao) ? 'estudo'
  : i.tipo === 'mp4' || i.funcao === 'Telão e fundo de slides' ? 'telao' : i.funcao === 'Logo' ? 'editar' : i.tipo === 'pdf' || ['Backdrop', 'Wind banner'].includes(i.funcao) ? 'imprimir' : 'postar');

/** Kit em pastas simples. Arquivos oficiais entram como vieram; o SVP só acrescenta versões para celular e editáveis. */
export async function packBase(id, { local = '', quando = '' }, { dir, nome = id }) {
  const itens = await listarBase(id, { dir });
  if (!itens.length) throw erro('Este evento ainda não tem base.', 409);
  const arquivos = [], grandes = [];
  const feitos = await camposPreenchidos(id, { local, quando }, { dir });
  for (const i of itens) {
    if (i.bytes > MAX_NO_ZIP) { grandes.push(i); continue; }
    const { data } = await arquivoDe(id, i.chave, { dir });
    arquivos.push({ name: `${PASTAS[pastaDe(i)]}/${i.nome}`, data });
    if (i.tipo !== 'pdf' || !['Cartaz', 'Convite', 'Cartão de decisão'].includes(i.funcao)) continue;
    const regra = (CAMPOS[id] || []).find((r) => r.se.test(i.nome));
    const caixas = await caixasPdf(data, 1);
    for (let n = 1; n <= Math.min(caixas.paginas, 4); n += 1) {
      if (regra?.pagina === n) continue; // a página com campos sai preenchida abaixo
      arquivos.push({ name: `${PASTAS.postar}/${i.nome.replace(/\.pdf$/, '')}${caixas.paginas > 1 ? `_pagina${n}` : ''}.jpg`, data: await aparar(await paginaPng(data, n, 220), 'png', await caixasPdf(data, n)) });
    }
  }
  for (const f of feitos) {
    arquivos.push({ name: `${PASTAS.postar}/${f.nome}_preenchido.jpg`, data: await aparar(f.jpg, 'jpg', f.caixas) });
    arquivos.push({ name: `${PASTAS.imprimir}/${f.nome}_preenchido_com_sangria.jpg`, data: f.jpg });
  }
  // Editável: sai sempre para as peças com campos oficiais, preenchido ou não.
  for (const i of itens) {
    const regra = (CAMPOS[id] || []).find((r) => r.se.test(i.nome));
    if (!regra || i.tipo !== 'pdf') continue;
    const { data } = await arquivoDe(id, i.chave, { dir });
    const caixas = await caixasPdf(data, regra.pagina);
    arquivos.push({ name: `${PASTAS.editar}/${i.nome.replace(/\.pdf$/, '')}_editavel.pptx`, data: await editavel(await aparar(await paginaPng(data, regra.pagina, 220), 'png', caixas), caixas, regra, { local, data: quando }) });
  }
  const leia = [nome, '',
    '1_Para_postar: imagens prontas para WhatsApp e redes. Abrem com um toque.',
    '2_Para_imprimir: leve estes arquivos para a gráfica.',
    '3_Para_editar: abra no Canva, PowerPoint ou Google Apresentações para trocar os textos.',
    '4_Telao_e_videos: projetor e painel de LED.',
    '5_Pregacao_e_estudo: sermões, estudos e guias.',
    grandes.length ? `\nArquivos grandes (peça o link de cada um): ${grandes.map((i) => i.nome).join(', ')}.` : '',
    '', 'Origem dos arquivos:', ...itens.map((i) => `- ${i.nome} (${i.funcao}${i.w ? `, ${i.w}x${i.h}` : ''}) · ${i.fonte}`)].join('\n');
  return createZip([{ name: 'COMECE_AQUI.txt', data: Buffer.from(leia, 'utf8') }, ...arquivos.sort((a, b) => a.name.localeCompare(b.name))]);
}
