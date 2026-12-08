// Motor PPTX do Gerador de Slides PRO: mesmo código e refinamento da apresentação "Ayon · All in",
// generalizado por tipo de slide (docs/REGRAS-SLIDES-PRO.md §9) e com animações nativas (§8).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildPalette } from './palette.mjs';
import { injetarAnimacoes } from './timing.mjs';

const require = createRequire(import.meta.url);
const PptxGenJS = require('pptxgenjs');
const ASSETS = fileURLToPath(new URL('../../assets/slides-pro/', import.meta.url));
const W = 13.333, H = 7.5;
const px = (v) => v / 144;

const b64 = (file) => readFileSync(file).toString('base64');
const iconeData = (nome) => 'image/png;base64,' + b64(`${ASSETS}icones/${nome}-branco.png`);

// Gerador pseudoaleatório com semente: mesma semente → mesma apresentação; semente nova → variação.
function rng(seed) { // mulberry32: sementes vizinhas dão composições bem diferentes
  let t = (seed >>> 0) + 0x9e3779b9;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// Largura aproximada de texto Arial (polegadas) para dimensionar pílulas e títulos.
const larg = (t, pt, bold = false) => String(t).length * pt * (bold ? 0.52 : 0.47) / 72;

function ajustarTitulo(texto, w, maxPt = 52, minPt = 34) {
  for (let pt = maxPt; pt >= minPt; pt -= 2) {
    const linhas = String(texto).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(larg(l, pt, true) / (w * 0.94))), 0);
    if (linhas <= 3) return { pt, h: linhas * pt * 1.05 / 72 + 0.15, linhas };
  }
  return { pt: minPt, h: 3 * minPt * 1.05 / 72 + 0.15, linhas: 3 };
}

// Quebra títulos de frases curtas em linhas ("Liga. Desliga. Sem suporte." → 2 linhas), como na web.
function quebrar(t) {
  const partes = String(t).split(/(?<=[.!?])\s+/);
  if (partes.length < 2 || t.length < 22) return t;
  if (partes.length === 2) return partes.join('\n');
  return partes.length === 3 && t.length < 30 ? partes.join('\n') : [partes.slice(0, -1).join(' '), partes.at(-1)].join('\n');
}

export async function renderizarPptx(roteiro, { cor, semente = Date.now() % 1e9, midia = {}, logo = null } = {}) {
  const P = buildPalette(cor);
  const rand = rng(semente);
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = roteiro.titulo;
  pres.author = 'Studio Visual Pro';
  pres.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };

  // "A casa, não os móveis": o método é fixo; a composição de cada apresentação é sorteada pela semente.
  const pick = (lista) => lista[Math.floor(rand() * lista.length)];
  const estilo = {
    capa: pick(['centro', 'esquerda']),
    listaIphone: pick(['linha', 'coluna']),
    noFluxo: pick(['cheio', 'contorno']),
    cartao: pick(['claro', 'contraste']),
    luz: pick([-2.2, 0, 2.2]),
  };
  const fotos = [...(midia.fotos || [])];
  let fotoIdx = Math.floor(rand() * Math.max(1, fotos.length));
  const proxFoto = () => (fotos.length ? fotos[fotoIdx++ % fotos.length] : null);
  const telas = midia.telas || [];

  const SPEC = [];
  let cur, spec, n;
  let ladoPhone = rand() < 0.5 ? 'r' : 'l';
  let anteriorPhone = false;

  const nm = (p) => `${p}_${++n}`;
  function novo(s, { escuro = false, transicao = 'fade' } = {}) {
    cur = pres.addSlide();
    cur.background = { color: escuro ? P.tinta : P.papel };
    n = 0;
    spec = { transition: transicao, groups: [{ click: false, fx: [] }], videos: [] };
    SPEC.push(spec);
    if (s.notas) cur.addNotes(s.notas);
  }
  const fx = (names, kind, delay = 0, dur = 1200, click = false) => {
    if (click) spec.groups.push({ click: true, fx: [] });
    spec.groups.at(-1).fx.push({ names: [].concat(names), kind, delay, dur });
  };
  const loop = (names, kind, dur, delay = 0, extra = {}) => spec.groups.at(-1).fx.push({ names: [].concat(names), kind, delay, dur, loop: true, ...extra });
  const loop0 = (names, kind, dur, delay = 0) => spec.groups[0].fx.push({ names: [].concat(names), kind, delay, dur, loop: true });
  const fx0 = (names, kind, delay, dur) => spec.groups[0].fx.push({ names: [].concat(names), kind, delay, dur });
  const txt = (text, o) => { const name = nm('txt'); cur.addText(text, { isTextBox: true, margin: 0, fontFace: 'Arial', valign: 'top', ...o, objectName: name }); return name; };
  const img = (o) => { const name = o.objectName || nm('img'); cur.addImage({ ...o, objectName: name }); return name; };
  const forma = (tipo, o) => { const name = o.objectName || nm('shp'); cur.addShape(tipo, { ...o, objectName: name }); return name; };
  const sombra = (op = 0.12, blur = 12, off = 4) => ({ type: 'outer', color: P.marinho, opacity: op, blur, offset: off, angle: 90 });

  // ---------- peças comuns ----------
  function brilho(lado) {
    const g = forma(pres.shapes.OVAL, { x: lado === 'r' ? 7.2 : -1.2, y: -1.6, w: 7.2, h: 7.2, fill: { color: P.destaque, transparency: 84 }, line: { type: 'none' }, objectName: nm('glow') });
    loop0(g, 'drift', 9000);
  }
  function canto(escuro) {
    if (escuro) {
      if (!logo) return;
      const k = 0.34 / logo.h, lw = Math.min(1.6, logo.w * k);
      img({ path: logo.path, x: W - 0.7 - lw, y: 6.8, w: lw, h: logo.h * (lw / logo.w) });
      return;
    }
    const d = forma(pres.shapes.OVAL, { x: 11.05, y: 6.86, w: 0.16, h: 0.16, fill: { color: P.destaque }, line: { type: 'none' } });
    txt(roteiro.marca, { x: 11.3, y: 6.78, w: 1.8, h: 0.32, fontSize: 12, bold: true, color: escuro ? P.textoClaro : P.ardosia, charSpacing: 2, valign: 'middle' });
    loop0(d, 'pulse', 1500);
  }
  function eyebrow(t, x, y, w, align = 'left', escuro = false) {
    return txt(String(t).toUpperCase(), { x, y, w, h: 0.35, fontSize: 14, bold: true, color: escuro ? P.destaqueClaro : P.destaque, charSpacing: 3, align });
  }
  function cabecalho(s, x, w, y0, align = 'left', maxPt = 52) {
    const t = align === 'left' || larg(s.titulo, maxPt, true) > w * 0.94 ? quebrar(s.titulo) : s.titulo;
    const f = ajustarTitulo(t, w, maxPt);
    if (s.eyebrow) fx(eyebrow(s.eyebrow, x, y0, w, align), 'rise', 300, 1300);
    fx(txt(t, { x, y: y0 + 0.42, w, h: f.h, fontSize: f.pt, bold: true, color: P.tinta, align, lineSpacingMultiple: 0.95 }), 'rise', 700, 1500);
    return y0 + 0.42 + f.h;
  }
  const larguraChip = (t) => 1.0 + larg(t, 18, true);
  function chip(item, x, y, click, delay = 0) {
    const w = larguraChip(item.texto);
    const bg = forma(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.62, rectRadius: 0.31, fill: { color: 'FFFFFF' }, line: { color: P.linha, width: 1 }, shadow: sombra() });
    const c = forma(pres.shapes.OVAL, { x: x + 0.13, y: y + 0.13, w: 0.36, h: 0.36, fill: { color: P.destaque }, line: { type: 'none' } });
    const i = img({ data: iconeData(item.icone), x: x + 0.2, y: y + 0.2, w: 0.22, h: 0.22 });
    const t = txt(item.texto, { x: x + 0.62, y, w: w - 0.66, h: 0.62, fontSize: 18, color: P.marinho, valign: 'middle', bold: true });
    fx([bg, c, i, t], 'rise', delay, 1300, click);
    return w;
  }
  // Pílulas em linhas; cada linha entra num clique, itens da linha em cascata (como os fragmentos da web).
  function linhasPilulas(itens, maxW) {
    const linhas = [[]];
    let lw = 0;
    for (const it of itens) {
      const w = larguraChip(it.texto);
      if (lw + w > maxW && linhas.at(-1).length) { linhas.push([]); lw = 0; }
      linhas.at(-1).push(it); lw += w + 0.22;
    }
    return linhas;
  }
  function pilulas(itens, x, y, maxW, centro = false) {
    const linhas = linhasPilulas(itens, maxW);
    linhas.forEach((ln, r) => {
      const total = ln.reduce((a, it) => a + larguraChip(it.texto) + 0.22, -0.22);
      let cx = centro ? x + (maxW - total) / 2 : x;
      ln.forEach((it, k) => { cx += chip(it, cx, y + r * 0.82, true, 0) + 0.22; });
    });
    return linhas.length * 0.82;
  }
  function etiqueta(item, x, y, delay) {
    const w = 0.85 + larg(item.texto, 15, true);
    const bg = forma(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.52, rectRadius: 0.26, fill: { color: 'FFFFFF' }, line: { color: P.linha, width: 0.75 }, shadow: sombra(0.18, 14, 4) });
    const c = forma(pres.shapes.OVAL, { x: x + 0.11, y: y + 0.1, w: 0.32, h: 0.32, fill: { color: P.destaque }, line: { type: 'none' } });
    const i = img({ data: iconeData(item.icone), x: x + 0.17, y: y + 0.16, w: 0.2, h: 0.2 });
    const t = txt(item.texto, { x: x + 0.52, y, w: w - 0.56, h: 0.52, fontSize: 15, bold: true, color: P.marinho, valign: 'middle' });
    fx0([bg, c, i, t], 'pop', delay, 900);
    loop0([bg, c, i, t], 'float', 2600 + (delay % 700), delay + 900);
  }
  function celular(tela, lado, morph, etiquetas) {
    const left = lado === 'r' ? 1412 : 128;
    const frame = img({ path: ASSETS + 'iphone.png', x: px(left - 45), y: px(134 - 45), w: px(470), h: px(902), objectName: '!!phone' });
    const geo = { x: px(left + 18), y: px(152), w: px(344), h: px(776) };
    if (tela?.video) {
      cur.addMedia({ type: 'video', path: tela.video, ...geo, cover: 'data:image/png;base64,' + b64(tela.capa), objectName: '!!screen' });
      spec.videos.push({ name: '!!screen', dur: Math.round((tela.duracao || 15) * 1000) });
    } else if (tela?.capa) {
      img({ path: tela.capa, ...geo, objectName: '!!screen' });
    }
    if (!morph) fx0([frame, '!!screen'].filter((x) => tela || x !== '!!screen'), 'rise', 0, 1600);
    const pos = [[-150, 230], [300, 610]];
    etiquetas.slice(0, 2).forEach((e, k) => {
      const bx = Math.min(Math.max(left + pos[k][0], 48), 1590);
      etiqueta(e, px(bx), px(pos[k][1]), 1400 + k * 500);
    });
  }

  // ---------- capas escuras ----------
  function fundoEscuro(forte = false) {
    const foto = proxFoto();
    if (foto) {
      const bg = img({ path: foto, x: 0, y: 0, w: W, h: H });
      loop0(bg, 'kb', 20000);
    } else {
      [[-2, -2], [8, 3.5]].forEach(([x, y], k) => {
        const g = forma(pres.shapes.OVAL, { x, y, w: 7.5, h: 7.5, fill: { color: P.destaque, transparency: 70 }, line: { type: 'none' }, objectName: nm('glow') });
        loop0(g, 'drift', 8000 + k * 2000);
      });
    }
    forma(pres.shapes.RECTANGLE, { x: 0, y: 0, w: W, h: H, fill: { color: P.tinta, transparency: forte ? 22 : 35 }, line: { type: 'none' } });
    const cx = estilo.capa === 'esquerda' ? 4.2 : W / 2 + estilo.luz;
    const bl = img({ path: ASSETS + 'bloom.png', x: cx - 4.6, y: H / 2 - 4.6, w: 9.2, h: 9.2 });
    fx0(bl, 'zoom', 0, 2600);
    loop0(bl, 'breathe', 4000, 2600);
  }
  function marca() {
    const m = txt(roteiro.marca, { x: 0.7, y: 6.82, w: 5, h: 0.3, fontSize: 12, bold: true, color: P.cinzaClaro, charSpacing: 6 });
    fx0(m, 'fade', 2800, 1500);
  }
  const capaEsq = () => estilo.capa === 'esquerda';
  const capaX = (w) => (capaEsq() ? { x: 1.0, w: Math.min(w, 9.5), align: 'left' } : { x: (W - w) / 2, w, align: 'center' });
  function textoCapa(kicker, titulo, sub, y0, subClique = false) {
    const k = txt(String(kicker).toUpperCase(), { ...capaX(W - 2), y: y0, h: 0.45, fontSize: 18, bold: true, color: P.destaqueClaro, charSpacing: 8 });
    fx(k, 'rise', 400, 1600);
    const pt = titulo.length > 16 ? 84 : 110;
    fx(txt(titulo, { ...capaX(W - 1), y: y0 + 0.5, h: 1.9, fontSize: capaEsq() ? Math.min(pt, 96) : pt, bold: true, color: 'FFFFFF', valign: 'middle', fit: 'shrink' }), capaEsq() ? 'left' : 'zoom', 900, 2800);
    if (sub) fx(txt(sub, { ...capaX(W - 2), y: y0 + 2.45, h: 0.6, fontSize: 28, color: P.textoClaro }), 'rise', subClique ? 0 : 2400, 1600, subClique);
  }

  // ---------- slides ----------
  const R = {
    capa(s) {
      novo(s, { escuro: true });
      fundoEscuro(true);
      let y = 2.15;
      if (logo) {
        const lg = img({ path: logo.path, x: capaEsq() ? 1.0 : W / 2 - logo.w / 2, y: 0.7, w: logo.w, h: logo.h });
        fx(lg, 'zoom', 300, 2200);
        loop(lg, 'breathe', 5000, 2500);
      } else y = 1.6;
      if (s.boasVindas) { fx(txt(s.boasVindas.toUpperCase(), { ...capaX(W - 2), y, h: 0.45, fontSize: 18, bold: true, color: P.destaqueClaro, charSpacing: 8 }), 'rise', 1400, 1600); y += 0.45; }
      if (s.linha) { fx(txt(s.linha, { ...capaX(W - 2), y, h: 0.6, fontSize: 30, color: 'FFFFFF' }), 'rise', 1900, 1600); y += 0.65; }
      const pt = s.titulo.length > 14 ? 88 : capaEsq() ? 104 : 120;
      fx(txt(s.titulo, { ...capaX(W - 1), y, h: 2.0, fontSize: pt, bold: true, color: 'FFFFFF', valign: 'middle', fit: 'shrink' }), capaEsq() ? 'left' : 'zoom', 2500, 2800);
      if (s.subtitulo) fx(txt(s.subtitulo, { ...capaX(W - 2), y: y + 2.0, h: 0.6, fontSize: 28, color: P.textoClaro }), 'rise', 4000, 1600);
      marca();
    },
    divisoria(s) {
      novo(s, { escuro: true });
      fundoEscuro();
      textoCapa(s.rotulo, s.titulo, s.frase, 2.35);
      marca(); canto(true);
    },
    cta(s) {
      novo(s, { escuro: true });
      fundoEscuro(true);
      textoCapa(s.chamada, s.titulo, s.frase, 2.35, true);
      marca(); canto(true);
    },
    iphone(s) {
      const morph = anteriorPhone;
      ladoPhone = morph ? (ladoPhone === 'r' ? 'l' : 'r') : ladoPhone;
      novo(s, { transicao: morph ? 'morph' : 'fade' });
      brilho(ladoPhone);
      celular(telas[s.video], ladoPhone, morph, s.etiquetas || []);
      const x = ladoPhone === 'r' ? 1.05 : 4.95, w = ladoPhone === 'r' ? 7.7 : 7.5;
      const f = ajustarTitulo(quebrar(s.titulo), w);
      const coluna = estilo.listaIphone === 'coluna' && s.itens.length <= 4;
      const altura = 0.42 + f.h + (s.itens.length ? 0.35 + (coluna ? s.itens.length : linhasPilulas(s.itens, w).length) * 0.82 : 0);
      const y0 = Math.max(0.8, (H - altura) / 2 - 0.1);
      const yy = cabecalho(s, x, w, y0);
      if (coluna) s.itens.forEach((it, k) => chip(it, x, yy + 0.35 + k * 0.82, true));
      else if (s.itens.length) pilulas(s.itens, x, yy + 0.35, w);
      canto(false);
    },
    chips(s) {
      novo(s);
      brilho(rand() < 0.5 ? 'r' : 'l');
      const tt = larg(s.titulo, 50, true) > (W - 2) * 0.94 ? quebrar(s.titulo) : s.titulo;
      const alt = 0.42 + ajustarTitulo(tt, W - 2, 50).h + 0.6 + linhasPilulas(s.itens, W - 2).length * 0.82;
      const yy = cabecalho(s, 1, W - 2, Math.max(0.8, (H - alt) / 2 - 0.15), 'center', 50);
      pilulas(s.itens, 1, yy + 0.6, W - 2, true);
      canto(false);
    },
    cartoes(s) {
      novo(s);
      brilho(rand() < 0.5 ? 'r' : 'l');
      const yc = cabecalho(s, 0.8, W - 1.6, 0.75, 'center', 46);
      const nC = s.cartoes.length, gap = 0.45, total = Math.min(10.8, nC * 3.1 + (nC - 1) * gap);
      const cw = (total - (nC - 1) * gap) / nC, x0 = (W - total) / 2, y = Math.max(2.85, yc + 0.4), h = 3.3;
      s.cartoes.forEach((c, k) => {
        const algum = s.cartoes.some((q) => q.destaque);
        const x = x0 + k * (cw + gap), escuro = algum ? c.destaque : estilo.cartao === 'contraste' && k % 2 === 1, ids = [];
        ids.push(forma(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: cw, h, rectRadius: 0.3, fill: { color: escuro ? P.marinho : 'FFFFFF' }, line: { color: escuro ? P.marinho : P.linha, width: 1 }, shadow: sombra(0.13, 18, 6) }));
        ids.push(forma(pres.shapes.OVAL, { x: x + cw / 2 - 0.65, y: y + 0.4, w: 1.3, h: 1.3, fill: { color: P.destaque }, line: { type: 'none' } }));
        ids.push(img({ data: iconeData(c.icone), x: x + cw / 2 - 0.3, y: y + 0.75, w: 0.6, h: 0.6 }));
        ids.push(txt(c.nome, { x: x + 0.15, y: y + 1.9, w: cw - 0.3, h: 0.6, fontSize: c.nome.length > 14 ? 22 : 26, bold: true, color: escuro ? 'FFFFFF' : P.tinta, align: 'center', valign: 'middle' }));
        if (c.etiqueta) {
          const tw = Math.min(cw - 0.3, 0.5 + larg(c.etiqueta, 14, true));
          ids.push(forma(pres.shapes.ROUNDED_RECTANGLE, { x: x + cw / 2 - tw / 2, y: y + 2.65, w: tw, h: 0.42, rectRadius: 0.21, fill: { color: escuro ? P.destaque : P.suave }, line: { type: 'none' } }));
          ids.push(txt(c.etiqueta, { x: x + cw / 2 - tw / 2, y: y + 2.65, w: tw, h: 0.42, fontSize: 14, bold: true, color: escuro ? 'FFFFFF' : P.ardosia, align: 'center', valign: 'middle' }));
        }
        fx(ids, 'rise', 0, 1400, true);
        loop(ids, 'float', 2800 + k * 300, 1400);
      });
      if (s.nota) fx(txt(s.nota, { x: 1, y: 6.35, w: W - 2, h: 0.35, fontSize: 14, italic: true, color: P.ardosia, align: 'center' }), 'fade', 0, 1000, true);
      canto(false);
    },
    fluxo(s) {
      novo(s);
      brilho(rand() < 0.5 ? 'r' : 'l');
      const yc = cabecalho(s, 0.8, W - 1.6, 0.75, 'center', 46);
      const xs = [2.0, 5.67, 9.33], y = Math.max(2.95, yc + 0.45);
      s.etapas.forEach((e, k) => {
        const ids = [];
        let dot = null, dist = 0;
        if (k > 0) {
          const ax = xs[k - 1] + 1.8, aw = xs[k] - 0.2 - ax;
          ids.push(forma(pres.shapes.LINE, { x: ax, y: y + 0.8, w: aw - 0.25, h: 0, line: { color: P.destaqueClaro, width: 2.5, dashType: 'dash' } }));
          ids.push(forma(pres.shapes.ISOSCELES_TRIANGLE, { x: ax + aw - 0.3, y: y + 0.66, w: 0.28, h: 0.28, rotate: 90, fill: { color: P.destaque }, line: { type: 'none' } }));
          dot = forma(pres.shapes.OVAL, { x: ax - 0.08, y: y + 0.72, w: 0.16, h: 0.16, fill: { color: P.destaque }, line: { type: 'none' } });
          ids.push(dot); dist = (aw - 0.3) / W;
        }
        const cheio = estilo.noFluxo === 'cheio';
        ids.push(forma(pres.shapes.OVAL, { x: xs[k], y, w: 1.6, h: 1.6, fill: { color: cheio ? P.destaque : P.marinho }, line: { color: cheio ? P.destaqueClaro : P.destaque, width: cheio ? 4 : 6 }, shadow: sombra(0.18, 16, 5) }));
        ids.push(img({ data: iconeData(e.icone), x: xs[k] + 0.5, y: y + 0.5, w: 0.6, h: 0.6 }));
        ids.push(txt(e.texto, { x: xs[k] - 0.7, y: y + 1.85, w: 3.0, h: 0.5, fontSize: 22, bold: true, color: P.tinta, align: 'center' }));
        fx(ids, 'rise', 0, 1300, true);
        if (dot) loop(dot, 'run', 2200, 1300, { dist });
      });
      if (s.frase) fx(txt(s.frase, { x: 1, y: y + 2.75, w: W - 2, h: 0.6, fontSize: 26, color: P.destaque, bold: true, align: 'center' }), 'rise', 0, 1300, true);
      canto(false);
    },
    duo(s) {
      novo(s);
      brilho(rand() < 0.5 ? 'r' : 'l');
      const yc = cabecalho(s, 0.8, W - 1.6, 0.75, 'center', 46);
      s.lados.forEach((l, k) => {
        const x = k ? 6.92 : 1.6, y = Math.max(2.7, Math.min(3.5, yc + 0.4)), w = 4.8, h = 3.6, dk = k === 1, ids = [];
        ids.push(forma(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.32, fill: { color: dk ? P.marinho : 'FFFFFF' }, line: { color: dk ? P.marinho : P.linha, width: 1 }, shadow: sombra(0.16, 20, 6) }));
        ids.push(forma(pres.shapes.OVAL, { x: x + 0.5, y: y + 0.5, w: 1.0, h: 1.0, fill: { color: P.destaque }, line: { type: 'none' } }));
        ids.push(img({ data: iconeData(l.icone), x: x + 0.75, y: y + 0.75, w: 0.5, h: 0.5 }));
        ids.push(txt(l.nome, { x: x + 1.75, y: y + 0.5, w: 2.85, h: 1.0, fontSize: l.nome.length > 12 ? 26 : 34, bold: true, color: dk ? 'FFFFFF' : P.tinta, valign: 'middle' }));
        l.palavras.forEach((p, j) => {
          ids.push(forma(pres.shapes.OVAL, { x: x + 0.62, y: y + 1.97 + j * 0.5, w: 0.16, h: 0.16, fill: { color: dk ? P.destaqueClaro : P.destaque }, line: { type: 'none' } }));
          ids.push(txt(p, { x: x + 0.95, y: y + 1.85 + j * 0.5, w: 3.6, h: 0.4, fontSize: 20, color: dk ? P.textoClaro : P.marinho, valign: 'middle' }));
        });
        fx(ids, k ? 'right' : 'left', 0, 1500, true);
        loop(ids, 'float', 3000 + k * 400, 1500);
      });
      canto(false);
    },
    destaque(s) {
      novo(s);
      brilho(rand() < 0.5 ? 'r' : 'l');
      const aspas = txt('“', { x: W / 2 - 0.8, y: 0.9, w: 1.6, h: 1.4, fontSize: 140, bold: true, color: P.destaqueClaro, align: 'center' });
      fx0(aspas, 'zoom', 0, 1800);
      if (s.eyebrow) fx(eyebrow(s.eyebrow, 1, 2.2, W - 2, 'center'), 'rise', 300, 1300);
      const pt = s.frase.length > 80 ? 34 : s.frase.length > 45 ? 40 : 48;
      fx(txt(s.frase, { x: 1.2, y: 2.65, w: W - 2.4, h: 2.6, fontSize: pt, bold: true, color: P.tinta, align: 'center', valign: 'middle' }), 'zoom', 800, 2600);
      if (s.autor) fx(txt(s.autor, { x: 1, y: 5.45, w: W - 2, h: 0.45, fontSize: 20, color: P.ardosia, align: 'center' }), 'rise', 0, 1300, true);
      canto(false);
    },
  };

  for (const s of roteiro.slides) {
    R[s.tipo](s);
    anteriorPhone = s.tipo === 'iphone';
  }

  const bruto = await pres.write({ outputType: 'nodebuffer' });
  return injetarAnimacoes(bruto, SPEC);
}
