// Desenhista de cenas do Gerador de Slides PRO. Cada slide vira uma lista de elementos + movimentos (cena),
// e a MESMA cena é escrita em PPTX (pptx.mjs) e em web animada (web.mjs): o que a web faz, o PowerPoint faz.
// "A casa, não os móveis": as habilidades (cenas, luz, câmera lenta, painéis, transições) são fixas;
// o que aparece, em que ordem e com que composição nasce do conteúdo do cliente, do preset e da semente.
import { buildPalette } from './palette.mjs';
import { presetDe, CENAS } from './presets.mjs';
import { medir, caber, alturaTexto, ALTURA_LINHA } from './texto.mjs';

export const W = 13.333, H = 7.5;
export const px = (v) => v / 144;

export function rng(seed) { // mulberry32: sementes vizinhas dão composições bem diferentes
  let t = (seed >>> 0) + 0x9e3779b9;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const CAPAS = ['capa', 'divisoria', 'cta'];
const midiaDoSlide = (s) => (s.tipo === 'iphone' ? s.midia ?? s.video : s.midia);

/**
 * Plano de direção: cena, tom, mídia, transição e composição de cada slide (determinístico pela semente).
 * @param {object} roteiro
 * @param {{preset?: string, semente?: number, midias?: Array<{tipo:'video'|'imagem', w:number, h:number, nome?:string}>}} o
 */
export function planejarCenas(roteiro, { preset, semente = 1, midias = [] } = {}) {
  const P = presetDe(preset || roteiro.preset);
  const rand = rng((semente ^ 0x5bd1e995) >>> 0);
  const pick = (l) => l[Math.floor(rand() * l.length)];
  const valida = (i) => Number.isInteger(i) && i >= 0 && i < midias.length;
  const conteudo = new Set();
  for (const s of roteiro.slides) {
    if (['iphone', 'painel', 'split'].includes(s.tipo) && valida(midiaDoSlide(s))) conteudo.add(midiaDoSlide(s));
    if (s.tipo === 'mosaico') s.midias.filter(valida).forEach((i) => conteudo.add(i));
  }
  const livres = midias.map((_, i) => i).filter((i) => !conteudo.has(i));
  let prox = Math.floor(rand() * Math.max(1, livres.length));
  const fundoAuto = () => (livres.length ? livres[prox++ % livres.length] : null);
  const procedural = P.escuras.filter((c) => c !== 'foto' && c !== 'video');
  const querMidia = P.escuras.some((c) => c === 'foto' || c === 'video');

  let ultima = null, antPhone = false;
  return roteiro.slides.map((s, i) => {
    const capa = CAPAS.includes(s.tipo);
    let cena = s.cena, midia = null, uso = null, fundo = null;
    const m = midiaDoSlide(s);
    if (s.tipo === 'iphone' && valida(m)) { midia = m; uso = 'tela'; }
    if (s.tipo === 'painel' && valida(m)) { midia = m; uso = 'painel'; }
    if (s.tipo === 'split' && valida(m)) { midia = m; uso = 'meia'; }

    let escuro;
    if (capa) escuro = true;
    else if (cena) escuro = CENAS[cena].escuro;
    else if (!P.claras.length) escuro = true;
    else escuro = rand() < (['iphone', 'split', 'mosaico', 'painel'].includes(s.tipo) ? P.escuro * 0.7 : P.escuro);
    if (cena && CENAS[cena].escuro !== escuro) cena = undefined;

    if (escuro && !uso) {
      const pedida = valida(m) ? m : null;
      const auto = cena === 'foto' || cena === 'video' || (!cena && querMidia && rand() < (capa ? 0.85 : 0.45));
      const f = pedida ?? (auto ? fundoAuto() : null);
      if (f !== null) { fundo = f; cena = midias[f].tipo === 'video' ? 'video' : 'foto'; }
      else if (!cena || cena === 'foto' || cena === 'video') cena = procedural.length ? pick(procedural) : 'luz';
    }
    if (escuro && uso && (!cena || cena === 'foto' || cena === 'video')) cena = procedural.length ? pick(procedural) : 'luz';
    if (!escuro && !cena) cena = pick(P.claras.length ? P.claras : ['papel']);

    const phone = s.tipo === 'iphone' && uso === 'tela';
    let transicao = s.transicao;
    if (phone && antPhone) transicao = 'morph';
    else if (!transicao || transicao === 'morph') {
      transicao = i === 0 ? 'fade' : pick(P.transicoes);
      if (transicao === ultima && rand() < 0.6) transicao = pick(P.transicoes);
    }
    antPhone = phone; ultima = transicao;
    const mosaico = s.tipo === 'mosaico' ? s.midias.filter(valida).slice(0, 4) : [];
    return { escuro, cena, fundo, midia, uso, mosaico, transicao, composicao: pick(P.capa), lado: rand() < 0.5 ? 'r' : 'l', luz: pick([-2.2, 0, 2.2]), v: rand() };
  });
}

/** Variantes de mídia que o plano precisa (o adaptador de cada ambiente as prepara antes de montar). */
export function necessidades(plano) {
  const out = new Map();
  for (const p of plano) {
    if (p.fundo !== null) out.set(`${p.fundo}:fundo`, { i: p.fundo, uso: 'fundo' });
    if (p.midia !== null) out.set(`${p.midia}:${p.uso}`, { i: p.midia, uso: p.uso });
    for (const i of p.mosaico) out.set(`${i}:quadro`, { i, uso: 'quadro' });
  }
  return [...out.values()];
}

/**
 * Monta as cenas.
 * @param {object} roteiro
 * @param {object} o { cor, semente, preset, plano, midia(i, uso) → {tipo, path, capa?, duracao?, w, h} | null, logo {path,w,h} | null, icone(nome) → dataUri, assets {iphone, bloom} }
 */
export function montar(roteiro, { cor, semente = 1, plano, midia = () => null, logo = null, icone, assets, paletaRef = null, tipo = null }) {
  const P = buildPalette(cor, paletaRef || {});
  const rand = rng(semente);
  const out = [];
  let cur, n, ladoPhone = 'r';

  // ---------- elementos ----------
  const nm = (p) => `${p}_${++n}`;
  const push = (el) => { cur.els.push(el); return el.nome; };
  const fx = (names, kind, delay = 0, dur = 1200, click = false) => {
    if (click) cur.spec.groups.push({ click: true, fx: [] });
    cur.spec.groups.at(-1).fx.push({ names: [].concat(names), kind, delay, dur });
  };
  const loop = (names, kind, dur, delay = 0, extra = {}) => cur.spec.groups.at(-1).fx.push({ names: [].concat(names), kind, delay, dur, loop: true, ...extra });
  const loop0 = (names, kind, dur, delay = 0, extra = {}) => cur.spec.groups[0].fx.push({ names: [].concat(names), kind, delay, dur, loop: true, ...extra });
  const fx0 = (names, kind, delay, dur) => cur.spec.groups[0].fx.push({ names: [].concat(names), kind, delay, dur });

  // Letra e margens do modelo de referência (opcional): título grande usa a família do título; o resto, a do corpo.
  const ehTitulo = (o) => o.fontSize >= 28 && !o.charSpacing && !!o.bold; // título = grande e em negrito no desenho original; subtítulo e corpo não
  function txt(texto, o) {
    o = { ...o };
    const tit = ehTitulo(o); // decidido antes de mexer no peso
    const fam = (tit ? tipo?.titulo : tipo?.corpo) || null;
    const fator = (fam?.fator || 1) * (tipo?.caixaAlta && tit ? 1.12 : 1);
    if (tipo) {
      if (fam) o.fontFace = fam.face;
      if (tit && tipo.regular) o.bold = false;
      if (tipo.margem != null) { // a margem do modelo é um MÍNIMO lateral: só recua caixas que invadem; nunca alarga
        const m = tipo.margem;
        if (o.x < m && o.x + o.w > m * 2) { o.w -= m - o.x; o.x = m; }
        const dir = o.x + o.w;
        if (dir > W - m && o.x < W - m * 2) o.w -= dir - (W - m);
      }
    }
    const t = tipo?.caixaAlta && tit && !/^\d+$/.test(String(texto).trim()) ? String(texto).toUpperCase() : String(texto);
    const ls = o.lineSpacingMultiple || 1;
    const f = caber(t, { w: o.w / fator, h: o.h, max: o.fontSize, min: o.minPt ?? Math.max(10, Math.round(o.fontSize * 0.55)), bold: !!o.bold, ls, charSpacing: o.charSpacing || 0 });
    const { minPt, ...resto } = o;
    return push({ nome: nm('txt'), tipo: 'texto', texto: t, o: { valign: 'top', ...resto, fontSize: f.pt } });
  }
  const forma = (tipo, o, prefixo = 'shp') => push({ nome: o.objectName || nm(prefixo), tipo: 'forma', forma: tipo, o });
  const img = (o, prefixo = 'img') => push({ nome: o.objectName || nm(prefixo), tipo: 'imagem', o });
  function media(res, geo, { arred = false, nome } = {}) {
    if (!res) return null;
    const objectName = nome || (arred ? nm('rr') : nm(res.tipo === 'video' ? 'vid' : 'img'));
    if (res.tipo === 'video') {
      push({ nome: objectName, tipo: 'video', o: { ...geo, path: res.path, capa: res.capa } });
      cur.spec.videos.push({ name: objectName, dur: Math.round((res.duracao || 15) * 1000) });
      return objectName;
    }
    return img({ path: res.path, ...geo, objectName });
  }
  const sombra = (op = 0.12, blur = 12, off = 4) => ({ type: 'outer', color: P.marinho, opacity: op, blur, offset: off, angle: 90 });
  const T = (escuro) => (escuro
    ? { tit: 'FFFFFF', sub: P.textoClaro, eb: P.destaqueClaro, card: P.marinho, cardTx: 'FFFFFF', cardLn: P.destaque, chipTx: P.marinho, chipLn: 'FFFFFF', marca: P.cinzaClaro }
    : { tit: P.tinta, sub: P.ardosia, eb: P.destaque, card: 'FFFFFF', cardTx: P.tinta, cardLn: P.linha, chipTx: P.marinho, chipLn: P.linha, marca: P.ardosia });

  function novo(s, p) {
    n = 0;
    cur = { escuro: p.escuro, fundo: p.escuro ? P.tinta : P.papel, transicao: p.transicao, notas: s.notas || '', els: [], spec: { transition: p.transicao, groups: [{ click: false, fx: [] }], videos: [] } };
    out.push(cur);
    cena(p);
    return T(p.escuro);
  }

  // ---------- cenas (habilidades de fundo) ----------
  function glow(x, y, d, color, transparency, dur, kind = 'drift') {
    const g = forma('oval', { x, y, w: d, h: d, fill: { color, transparency }, line: null }, 'glow');
    loop0(g, kind, dur);
    return g;
  }
  function veu(transparency) { forma('rect', { x: 0, y: 0, w: W, h: H, fill: { color: P.tinta, transparency }, line: null }); }
  function bloom(cx, cy = H / 2) {
    const b = img({ path: assets.bloom, x: cx - 4.6, y: cy - 4.6, w: 9.2, h: 9.2 });
    fx0(b, 'zoom', 0, 2600);
    loop0(b, 'breathe', 4000, 2600);
  }
  function cena(p) {
    const r = () => rand();
    switch (p.cena) {
      case 'papel': glow(p.lado === 'r' ? 7.2 : -1.2, -1.6, 7.2, P.destaque, 84, 9000); break;
      case 'nevoa':
        [[P.destaqueClaro, 62], [P.suave, 40], [P.destaque, 86]].forEach(([c, t], k) => glow(r() * 9 - 1, r() * 4 - 2, 5.5 + r() * 3, c, t, 9000 + k * 2500));
        break;
      case 'luz':
        glow(-2, -2, 7.5, P.destaque, 70, 8000); glow(8, 3.5, 7.5, P.destaque, 72, 10000);
        bloom(p.composicao === 'centro' ? W / 2 + p.luz : p.composicao === 'baixo' ? 4.2 : 4.4, p.composicao === 'baixo' ? 4.6 : H / 2);
        break;
      case 'foto': {
        const bg = media(midia(p.fundo, 'fundo'), { x: 0, y: 0, w: W, h: H });
        if (bg) loop0(bg, 'kb', 20000);
        veu(p.composicao === 'baixo' ? 30 : 36);
        if (p.v < 0.45) bloom(p.composicao === 'centro' ? W / 2 + p.luz : 4.2, p.composicao === 'baixo' ? 4.8 : H / 2);
        break;
      }
      case 'video':
        media(midia(p.fundo, 'fundo'), { x: 0, y: 0, w: W, h: H });
        veu(38);
        break;
      case 'aurora':
        [[P.destaque, 48], [P.destaqueClaro, 70], [P.marinho, 30], [P.destaque, 62]].forEach(([c, t], k) =>
          glow(-2 + r() * 11, -2.5 + r() * 6, 6 + r() * 3.5, c, t, 9000 + k * 1700 + r() * 3000));
        break;
      case 'bokeh': {
        glow(W / 2 - 4 + (r() - 0.5) * 4, -1, 8, P.destaque, 78, 11000);
        for (let k = 0; k < 16; k++) {
          const d = 0.25 + r() ** 2 * 1.4;
          const c = [P.destaqueClaro, 'FFFFFF', P.destaque][k % 3];
          const b = forma('oval', { x: r() * (W - d), y: r() * (H - d), w: d, h: d, fill: { color: c, transparency: 55 + Math.round(r() * 32) }, line: null }, d > 0.9 ? 'blur' : 'bk');
          loop0(b, k % 2 ? 'float' : 'drift', 3000 + Math.round(r() * 6000), Math.round(r() * 1500));
        }
        break;
      }
      case 'raios': {
        const ox = p.lado === 'r' ? W - 1.5 : 1.5;
        glow(ox - 3, -3, 6, P.destaqueClaro, 70, 7000, 'breathe');
        for (let k = 0; k < 5; k++) {
          const w = 0.5 + r() * 0.9, ang = (p.lado === 'r' ? 1 : -1) * (18 + k * 9 + r() * 5);
          const b = forma('rect', { x: ox - w / 2, y: -6, w, h: 12, rotate: ang, fill: { color: k % 2 ? 'FFFFFF' : P.destaqueClaro, transparency: 80 + Math.round(r() * 8) }, line: null }, 'blur');
          loop0(b, 'sway', 6000 + Math.round(r() * 5000), Math.round(r() * 1200));
        }
        break;
      }
      default: break;
    }
  }

  // ---------- peças ----------
  function canto(escuro) {
    if (escuro) {
      if (logo) { const larga = logo.w / logo.h > 2.2, k = (larga ? 0.5 : 0.34) / logo.h, lw = Math.min(larga ? 2.6 : 1.6, logo.w * k); img({ path: logo.path, x: W - 0.7 - lw, y: larga ? 6.68 : 6.8, w: lw, h: logo.h * (lw / logo.w) }); }
      else { const m = txt(roteiro.marca, { x: W - 4.7, y: 6.82, w: 4, h: 0.3, fontSize: 12, bold: true, color: P.cinzaClaro, charSpacing: 4, align: 'right' }); fx0(m, 'fade', 1500, 1500); }
      return;
    }
    const d = forma('oval', { x: 11.05, y: 6.86, w: 0.16, h: 0.16, fill: { color: P.destaque }, line: null });
    txt(roteiro.marca, { x: 11.3, y: 6.78, w: 1.9, h: 0.32, fontSize: 12, bold: true, color: P.ardosia, charSpacing: 2, valign: 'middle', minPt: 8 });
    loop0(d, 'pulse', 1500);
  }
  const fitTitulo = (t, w, maxPt, maxLinhas = 3) => {
    const k = (tipo?.titulo?.fator || 1) * (tipo?.caixaAlta ? 1.12 : 1), b = !(tipo?.regular);
    const tt = tipo?.caixaAlta ? String(t).toUpperCase() : t;
    const f = caber(tt, { w: w / k, h: 9, max: maxPt, min: 28, bold: b, ls: 0.95, maxLinhas });
    return { pt: f.pt, h: alturaTexto(tt, f.pt, b, w / k, 0.95) + 0.08 };
  };
  const alturaCab = (s, w, maxPt) => (s.eyebrow ? 0.42 : 0) + fitTitulo(s.titulo, w, maxPt).h;
  function cabecalho(s, x, w, y0, align, maxPt, C) {
    let y = y0;
    if (s.eyebrow) { fx(txt(String(s.eyebrow).toUpperCase(), { x, y, w, h: 0.35, fontSize: 14, bold: true, color: C.eb, charSpacing: 3, align }), 'rise', 300, 1300); y += 0.42; }
    const f = fitTitulo(s.titulo, w, maxPt);
    fx(txt(s.titulo, { x, y, w, h: f.h, fontSize: f.pt, bold: true, color: C.tit, align, lineSpacingMultiple: 0.95 }), 'rise', 700, 1500);
    return y + f.h;
  }
  const larguraChip = (t, maxW = 6) => Math.min(maxW, 0.9 + medir(t, 18, true));
  function chip(item, x, y, click, maxW, delay = 0) {
    const w = larguraChip(item.texto, maxW);
    const bg = forma('roundRect', { x, y, w, h: 0.62, rectRadius: 0.31, fill: { color: 'FFFFFF' }, line: { color: P.linha, width: 1 }, shadow: sombra() });
    const c = forma('oval', { x: x + 0.13, y: y + 0.13, w: 0.36, h: 0.36, fill: { color: P.destaque }, line: null });
    const i = img({ data: icone(item.icone), x: x + 0.2, y: y + 0.2, w: 0.22, h: 0.22 });
    const t = txt(item.texto, { x: x + 0.62, y, w: w - 0.72, h: 0.62, fontSize: 18, color: P.marinho, valign: 'middle', bold: true, minPt: 12 });
    fx([bg, c, i, t], 'rise', delay, 1300, click);
    return w;
  }
  function linhasPilulas(itens, maxW) {
    const linhas = [[]];
    let lw = 0;
    for (const it of itens) {
      const w = larguraChip(it.texto, maxW);
      if (lw + w > maxW && linhas.at(-1).length) { linhas.push([]); lw = 0; }
      linhas.at(-1).push(it); lw += w + 0.22;
    }
    return linhas;
  }
  function pilulas(itens, x, y, maxW, centro = false) {
    const linhas = linhasPilulas(itens, maxW);
    linhas.forEach((ln, r) => {
      const total = ln.reduce((a, it) => a + larguraChip(it.texto, maxW) + 0.22, -0.22);
      let cx = centro ? x + (maxW - total) / 2 : x;
      ln.forEach((it) => { cx += chip(it, cx, y + r * 0.82, true, maxW) + 0.22; });
    });
    return linhas.length * 0.82;
  }
  function listaItens(itens, x, y, w, C) { // linhas com ícone (painel/split)
    itens.forEach((it, k) => {
      const yy = y + k * 0.72;
      const c = forma('oval', { x, y: yy + 0.04, w: 0.46, h: 0.46, fill: { color: P.destaque }, line: null });
      const i = img({ data: icone(it.icone), x: x + 0.12, y: yy + 0.16, w: 0.22, h: 0.22 });
      const t = txt(it.texto, { x: x + 0.66, y: yy, w: w - 0.66, h: 0.54, fontSize: 20, bold: true, color: C.tit, valign: 'middle', minPt: 13 });
      fx([c, i, t], 'rise', 0, 1100, true);
    });
    return itens.length * 0.72;
  }
  function etiqueta(item, x, y, delay) {
    const w = Math.min(3.2, 0.85 + medir(item.texto, 15, true));
    const bg = forma('roundRect', { x, y, w, h: 0.52, rectRadius: 0.26, fill: { color: 'FFFFFF' }, line: { color: P.linha, width: 0.75 }, shadow: sombra(0.18, 14, 4) });
    const c = forma('oval', { x: x + 0.11, y: y + 0.1, w: 0.32, h: 0.32, fill: { color: P.destaque }, line: null });
    const i = img({ data: icone(item.icone), x: x + 0.17, y: y + 0.16, w: 0.2, h: 0.2 });
    const t = txt(item.texto, { x: x + 0.52, y, w: w - 0.6, h: 0.52, fontSize: 15, bold: true, color: P.marinho, valign: 'middle', minPt: 11 });
    fx0([bg, c, i, t], 'pop', delay, 900);
    loop0([bg, c, i, t], 'float', 2600 + (delay % 700), delay + 900);
  }
  function celular(res, lado, morph, etiquetas) {
    const left = lado === 'r' ? 1412 : 128;
    const frame = img({ path: assets.iphone, x: px(left - 45), y: px(134 - 45), w: px(470), h: px(902), objectName: '!!phone' });
    const tela = media(res, { x: px(left + 18), y: px(152), w: px(344), h: px(776) }, { nome: '!!screen' });
    if (!morph) fx0([frame, tela].filter(Boolean), 'rise', 0, 1600);
    const pos = [[-150, 230], [300, 610]];
    etiquetas.slice(0, 2).forEach((e, k) => etiqueta(e, px(Math.min(Math.max(left + pos[k][0], 48), 1590)), px(pos[k][1]), 1400 + k * 500));
  }

  // Bloco de texto de capa/divisória/CTA: empilha e centraliza pela altura real do texto.
  function blocoCapa(p, partes, { logoNaCapa = false } = {}) {
    const comp = p.composicao;
    const larg = comp === 'centro' ? W - 1.4 : 9.6;
    const x = comp === 'centro' ? 0.7 : 0.95;
    const align = comp === 'centro' ? 'center' : 'left';
    const itens = partes.filter((q) => q.t).map((q) => {
      if (q.k === 'titulo') {
        const max = comp === 'centro' ? 118 : comp === 'baixo' ? 92 : 100;
        const f = caber(q.t, { w: larg, h: 4, max, min: 40, bold: true, maxLinhas: 2 });
        return { ...q, pt: f.pt, h: f.linhas * f.pt * ALTURA_LINHA / 72 + 0.1 };
      }
      const pt = q.k === 'sub' ? 28 : q.k === 'linha' ? 30 : 18;
      return { ...q, pt, h: alturaTexto(q.t, pt, q.k === 'kicker', larg) + 0.12 };
    });
    let total = itens.reduce((a, q) => a + q.h, 0);
    const lh = logoNaCapa && logo ? Math.min(logo.h, 1.1) : 0;
    if (lh) total += lh + 0.35;
    let y = comp === 'baixo' ? Math.max(0.5, 6.35 - total) : Math.max(0.45, (H - total) / 2 - 0.1);
    if (lh) {
      const lw = logo.w * (lh / logo.h);
      const lg = img({ path: logo.path, x: comp === 'centro' ? W / 2 - lw / 2 : x, y, w: lw, h: lh });
      fx(lg, 'zoom', 300, 2200); loop(lg, 'breathe', 5000, 2500);
      y += lh + 0.35;
    }
    let atraso = 400;
    for (const q of itens) {
      const o = { x, y, w: larg, h: q.h, align, fontSize: q.pt };
      if (q.k === 'titulo') {
        fx(txt(q.t, { ...o, bold: true, color: 'FFFFFF', valign: 'middle', minPt: 36 }), comp === 'centro' ? 'zoom' : 'left', atraso + 400, 2800);
        atraso += 1600;
      } else if (q.k === 'kicker') {
        fx(txt(String(q.t).toUpperCase(), { ...o, bold: true, color: P.destaqueClaro, charSpacing: 6 }), 'rise', atraso, 1600); atraso += 500;
      } else {
        fx(txt(q.t, { ...o, color: q.k === 'linha' ? 'FFFFFF' : P.textoClaro }), 'rise', q.clique ? 0 : atraso, 1600, !!q.clique); atraso += 500;
      }
      y += q.h;
    }
    const m = txt(roteiro.marca, { x: 0.7, y: 6.82, w: 5, h: 0.3, fontSize: 12, bold: true, color: P.cinzaClaro, charSpacing: 6 });
    fx0(m, 'fade', 2800, 1500);
  }

  // ---------- tipos de slide ----------
  const R = {
    capa(s, p) {
      novo(s, p);
      blocoCapa(p, [{ k: 'kicker', t: s.boasVindas }, { k: 'linha', t: s.linha }, { k: 'titulo', t: s.titulo }, { k: 'sub', t: s.subtitulo }], { logoNaCapa: true });
    },
    divisoria(s, p) {
      novo(s, p);
      blocoCapa(p, [{ k: 'kicker', t: s.rotulo }, { k: 'titulo', t: s.titulo }, { k: 'sub', t: s.frase }]);
      if (logo) canto(true);
    },
    cta(s, p) {
      novo(s, p);
      blocoCapa(p, [{ k: 'kicker', t: s.chamada }, { k: 'titulo', t: s.titulo }, { k: 'sub', t: s.frase, clique: true }]);
      if (logo) canto(true);
    },
    iphone(s, p, morph) {
      ladoPhone = morph ? (ladoPhone === 'r' ? 'l' : 'r') : p.lado;
      const C = novo(s, p);
      celular(midia(p.midia, 'tela'), ladoPhone, morph, s.etiquetas || []);
      const x = ladoPhone === 'r' ? 1.05 : 4.95, w = ladoPhone === 'r' ? 7.7 : 7.5;
      const coluna = p.v < 0.5 && s.itens.length <= 4;
      const altura = alturaCab(s, w, 52) + (s.itens.length ? 0.35 + (coluna ? s.itens.length : linhasPilulas(s.itens, w).length) * 0.82 : 0);
      const yy = cabecalho(s, x, w, Math.max(0.6, (H - altura) / 2 - 0.1), 'left', 52, C);
      if (coluna) s.itens.forEach((it, k) => chip(it, x, yy + 0.35 + k * 0.82, true, w));
      else if (s.itens.length) pilulas(s.itens, x, yy + 0.35, w);
      canto(p.escuro);
    },
    chips(s, p) {
      const C = novo(s, p);
      const alt = alturaCab(s, W - 2, 50) + 0.6 + linhasPilulas(s.itens, W - 2).length * 0.82;
      const yy = cabecalho(s, 1, W - 2, Math.max(0.6, (H - alt) / 2 - 0.15), 'center', 50, C);
      pilulas(s.itens, 1, yy + 0.6, W - 2, true);
      canto(p.escuro);
    },
    cartoes(s, p) {
      const C = novo(s, p);
      const yc = cabecalho(s, 0.8, W - 1.6, 0.7, 'center', 46, C);
      const nC = s.cartoes.length, gap = 0.45, total = Math.min(10.8, nC * 3.1 + (nC - 1) * gap);
      const cw = (total - (nC - 1) * gap) / nC, x0 = (W - total) / 2, h = 3.3;
      const y = Math.min(H - h - 0.7, Math.max(2.6, yc + 0.4));
      const algum = s.cartoes.some((q) => q.destaque);
      s.cartoes.forEach((c, k) => {
        const x = x0 + k * (cw + gap), forte = algum ? c.destaque : p.v < 0.5 && k % 2 === 1, ids = [];
        const bg = forte ? P.destaque : C.card, tx = forte || p.escuro ? 'FFFFFF' : P.tinta;
        ids.push(forma('roundRect', { x, y, w: cw, h, rectRadius: 0.3, fill: { color: bg, transparency: p.escuro && !forte ? 15 : 0 }, line: { color: forte ? bg : C.cardLn, width: 1 }, shadow: sombra(0.13, 18, 6) }));
        ids.push(forma('oval', { x: x + cw / 2 - 0.65, y: y + 0.4, w: 1.3, h: 1.3, fill: { color: forte ? P.marinho : P.destaque }, line: null }));
        ids.push(img({ data: icone(c.icone), x: x + cw / 2 - 0.3, y: y + 0.75, w: 0.6, h: 0.6 }));
        ids.push(txt(c.nome, { x: x + 0.15, y: y + 1.85, w: cw - 0.3, h: 0.75, fontSize: 26, bold: true, color: tx, align: 'center', valign: 'middle', minPt: 15 }));
        if (c.etiqueta) {
          const tw = Math.min(cw - 0.3, 0.5 + medir(c.etiqueta, 14, true));
          ids.push(forma('roundRect', { x: x + cw / 2 - tw / 2, y: y + 2.7, w: tw, h: 0.42, rectRadius: 0.21, fill: { color: forte ? P.marinho : P.suave }, line: null }));
          ids.push(txt(c.etiqueta, { x: x + cw / 2 - tw / 2 + 0.08, y: y + 2.7, w: tw - 0.16, h: 0.42, fontSize: 14, bold: true, color: forte ? 'FFFFFF' : P.ardosia, align: 'center', valign: 'middle', minPt: 10 }));
        }
        fx(ids, 'rise', 0, 1400, true);
        loop(ids, 'float', 2800 + k * 300, 1400);
      });
      if (s.nota) fx(txt(s.nota, { x: 1, y: y + h + 0.25, w: W - 2, h: 0.4, fontSize: 15, italic: true, color: C.sub, align: 'center' }), 'fade', 0, 1000, true);
      canto(p.escuro);
    },
    fluxo(s, p) {
      const C = novo(s, p);
      const yc = cabecalho(s, 0.8, W - 1.6, 0.7, 'center', 46, C);
      const xs = [2.0, 5.67, 9.33], y = Math.min(3.4, Math.max(2.8, yc + 0.45));
      s.etapas.forEach((e, k) => {
        const ids = [];
        let dot = null, dist = 0;
        if (k > 0) {
          const ax = xs[k - 1] + 1.8, aw = xs[k] - 0.2 - ax;
          ids.push(forma('line', { x: ax, y: y + 0.8, w: aw - 0.25, h: 0, line: { color: P.destaqueClaro, width: 2.5, dashType: 'dash' } }));
          ids.push(forma('triangle', { x: ax + aw - 0.3, y: y + 0.66, w: 0.28, h: 0.28, rotate: 90, fill: { color: P.destaque }, line: null }));
          dot = forma('oval', { x: ax - 0.08, y: y + 0.72, w: 0.16, h: 0.16, fill: { color: P.destaque }, line: null });
          ids.push(dot); dist = (aw - 0.3) / W;
        }
        const cheio = p.v < 0.5;
        ids.push(forma('oval', { x: xs[k], y, w: 1.6, h: 1.6, fill: { color: cheio ? P.destaque : P.marinho }, line: { color: cheio ? P.destaqueClaro : P.destaque, width: cheio ? 4 : 6 }, shadow: sombra(0.18, 16, 5) }));
        ids.push(img({ data: icone(e.icone), x: xs[k] + 0.5, y: y + 0.5, w: 0.6, h: 0.6 }));
        ids.push(txt(e.texto, { x: xs[k] - 0.75, y: y + 1.85, w: 3.1, h: 0.85, fontSize: 22, bold: true, color: C.tit, align: 'center', minPt: 14 }));
        fx(ids, 'rise', 0, 1300, true);
        if (dot) loop(dot, 'run', 2200, 1300, { dist });
      });
      if (s.frase) fx(txt(s.frase, { x: 1, y: y + 2.85, w: W - 2, h: 0.6, fontSize: 26, color: p.escuro ? P.destaqueClaro : P.destaque, bold: true, align: 'center' }), 'rise', 0, 1300, true);
      canto(p.escuro);
    },
    duo(s, p) {
      const C = novo(s, p);
      const yc = cabecalho(s, 0.8, W - 1.6, 0.7, 'center', 46, C);
      s.lados.forEach((l, k) => {
        const x = k ? 6.92 : 1.6, y = Math.max(2.6, Math.min(3.4, yc + 0.4)), w = 4.8, h = 3.6, dk = k === 1, ids = [];
        ids.push(forma('roundRect', { x, y, w, h, rectRadius: 0.32, fill: { color: dk ? P.marinho : C.card, transparency: p.escuro && !dk ? 15 : 0 }, line: { color: dk ? P.marinho : C.cardLn, width: 1 }, shadow: sombra(0.16, 20, 6) }));
        ids.push(forma('oval', { x: x + 0.5, y: y + 0.5, w: 1.0, h: 1.0, fill: { color: P.destaque }, line: null }));
        ids.push(img({ data: icone(l.icone), x: x + 0.75, y: y + 0.75, w: 0.5, h: 0.5 }));
        const claro = dk || p.escuro;
        ids.push(txt(l.nome, { x: x + 1.75, y: y + 0.5, w: 2.85, h: 1.0, fontSize: 34, bold: true, color: claro ? 'FFFFFF' : P.tinta, valign: 'middle', minPt: 18 }));
        l.palavras.forEach((pl, j) => {
          ids.push(forma('oval', { x: x + 0.62, y: y + 1.97 + j * 0.5, w: 0.16, h: 0.16, fill: { color: claro ? P.destaqueClaro : P.destaque }, line: null }));
          ids.push(txt(pl, { x: x + 0.95, y: y + 1.85 + j * 0.5, w: 3.6, h: 0.42, fontSize: 20, color: claro ? P.textoClaro : P.marinho, valign: 'middle', minPt: 13 }));
        });
        fx(ids, k ? 'right' : 'left', 0, 1500, true);
        loop(ids, 'float', 3000 + k * 400, 1500);
      });
      canto(p.escuro);
    },
    destaque(s, p) {
      const C = novo(s, p);
      const aspas = txt('“', { x: W / 2 - 0.8, y: 0.8, w: 1.6, h: 1.4, fontSize: 140, bold: true, color: p.escuro ? P.destaque : P.destaqueClaro, align: 'center' });
      fx0(aspas, 'zoom', 0, 1800);
      if (s.eyebrow) fx(txt(String(s.eyebrow).toUpperCase(), { x: 1, y: 2.2, w: W - 2, h: 0.35, fontSize: 14, bold: true, color: C.eb, charSpacing: 3, align: 'center' }), 'rise', 300, 1300);
      fx(txt(s.frase, { x: 1.2, y: 2.65, w: W - 2.4, h: 2.6, fontSize: 48, bold: true, color: C.tit, align: 'center', valign: 'middle', minPt: 26 }), 'zoom', 800, 2600);
      if (s.autor) fx(txt(s.autor, { x: 1, y: 5.45, w: W - 2, h: 0.45, fontSize: 20, color: C.sub, align: 'center' }), 'rise', 0, 1300, true);
      canto(p.escuro);
    },
    numero(s, p) {
      const C = novo(s, p);
      if (s.eyebrow) fx(txt(String(s.eyebrow).toUpperCase(), { x: 1, y: 1.3, w: W - 2, h: 0.4, fontSize: 16, bold: true, color: C.eb, charSpacing: 4, align: 'center' }), 'rise', 300, 1300);
      fx(txt(s.numero, { x: 0.8, y: 1.8, w: W - 1.6, h: 3.1, fontSize: 210, bold: true, color: p.escuro ? 'FFFFFF' : P.destaque, align: 'center', valign: 'middle', minPt: 60 }), 'zoom', 600, 2600);
      fx(txt(s.legenda, { x: 1.4, y: 5.0, w: W - 2.8, h: 1.1, fontSize: 30, color: C.sub, align: 'center' }), 'rise', 2400, 1500);
      canto(p.escuro);
    },
    painel(s, p) {
      const C = novo(s, p);
      const res = midia(p.midia, 'painel');
      const direita = p.lado === 'r';
      const asp = res ? res.w / res.h : 1.5;
      let pw = Math.min(6.2, 5.6 * asp), ph = pw / asp;
      if (ph > 5.6) { ph = 5.6; pw = ph * asp; }
      const px0 = direita ? W - 0.8 - pw : 0.8, py0 = (H - ph) / 2;
      glow(px0 + pw / 2 - 3, py0 + ph / 2 - 3, 6, P.destaque, p.escuro ? 60 : 78, 9000, 'breathe');
      const sh = forma('roundRect', { x: px0, y: py0, w: pw, h: ph, rectRadius: 0.28, fill: { color: P.marinho }, line: null, shadow: sombra(0.3, 30, 10) });
      const pn = media(res, { x: px0, y: py0, w: pw, h: ph }, { arred: true });
      fx0([sh, pn].filter(Boolean), direita ? 'right' : 'left', 200, 1800);
      loop0([sh, pn].filter(Boolean), 'float', 4200, 2000);
      const tx = direita ? 0.9 : px0 + pw + 0.7, tw = (direita ? px0 - 0.6 : W - 0.8) - tx;
      const ht = s.texto ? alturaTexto(s.texto, 22, false, tw) + 0.3 : 0;
      const alt = alturaCab(s, tw, 46) + ht + (s.itens.length ? 0.3 + s.itens.length * 0.72 : 0);
      let y = cabecalho(s, tx, tw, Math.max(0.6, (H - alt) / 2), 'left', 46, C) + 0.2;
      if (s.texto) { fx(txt(s.texto, { x: tx, y, w: tw, h: ht, fontSize: 22, color: C.sub }), 'rise', 1500, 1400); y += ht; }
      if (s.itens.length) listaItens(s.itens, tx, y + 0.1, tw, C);
      canto(p.escuro);
    },
    split(s, p) {
      const C = novo(s, p);
      const direita = p.lado === 'r';
      const mx = direita ? W / 2 : 0;
      const m = media(midia(p.midia, 'meia'), { x: mx, y: 0, w: W / 2, h: H });
      if (m) { fx0(m, direita ? 'right' : 'left', 0, 1800); if (!m.startsWith('vid')) loop0(m, 'kb', 20000, 1800); }
      const tx = direita ? 0.85 : W / 2 + 0.75, tw = W / 2 - 1.6;
      const ht = s.texto ? alturaTexto(s.texto, 22, false, tw) + 0.3 : 0;
      const alt = alturaCab(s, tw, 46) + ht + (s.itens.length ? 0.3 + s.itens.length * 0.72 : 0);
      let y = cabecalho(s, tx, tw, Math.max(0.6, (H - alt) / 2), 'left', 46, C) + 0.2;
      if (s.texto) { fx(txt(s.texto, { x: tx, y, w: tw, h: ht, fontSize: 22, color: C.sub }), 'rise', 1500, 1400); y += ht; }
      if (s.itens.length) listaItens(s.itens, tx, y + 0.1, tw, C);
      if (!direita || p.escuro) canto(true); else canto(false);
    },
    mosaico(s, p) {
      const C = novo(s, p);
      const yc = cabecalho(s, 0.8, W - 1.6, 0.6, 'center', 44, C);
      const ids = p.mosaico, nT = Math.max(1, ids.length), gap = 0.3;
      let tw = (W - 1.6 - (nT - 1) * gap) / nT, th = tw * 0.75;
      const maxH = H - (yc + 0.45) - (s.legenda ? 1.15 : 0.75);
      if (th > maxH) { th = maxH; tw = th / 0.75; }
      const x0 = (W - (nT * tw + (nT - 1) * gap)) / 2, y = yc + 0.45 + Math.max(0, (maxH - th) / 2);
      ids.forEach((i, k) => {
        const t = media(midia(i, 'quadro'), { x: x0 + k * (tw + gap), y: y + (k % 2 ? 0.18 : -0.18), w: tw, h: th }, { arred: true });
        if (!t) return;
        fx0(t, 'rise', 1300 + k * 350, 1500);
        loop0(t, 'float', 3400 + k * 500, 2800 + k * 350);
      });
      if (s.legenda) fx(txt(s.legenda, { x: 1, y: H - 1.05, w: W - 2, h: 0.5, fontSize: 22, color: C.sub, align: 'center' }), 'rise', 0, 1300, true);
      canto(p.escuro);
    },
    linha(s, p) {
      const C = novo(s, p);
      const yc = cabecalho(s, 0.8, W - 1.6, 0.7, 'center', 46, C);
      const nM = s.marcos.length, x0 = 1.2, x1 = W - 1.2, yl = Math.min(4.5, Math.max(3.6, yc + 1.4));
      forma('line', { x: x0, y: yl, w: x1 - x0, h: 0, line: { color: p.escuro ? P.destaqueClaro : P.linha, width: 2.5 } });
      const passo = (x1 - x0) / nM;
      const run = forma('oval', { x: x0 - 0.1, y: yl - 0.1, w: 0.2, h: 0.2, fill: { color: P.destaqueClaro }, line: null }, 'bk');
      loop0(run, 'run', 6000, 1500, { dist: (x1 - x0) / W });
      s.marcos.forEach((m, k) => {
        const cx = x0 + passo * (k + 0.5), ids = [];
        ids.push(forma('oval', { x: cx - 0.24, y: yl - 0.24, w: 0.48, h: 0.48, fill: { color: P.destaque }, line: { color: p.escuro ? P.tinta : 'FFFFFF', width: 4 }, shadow: sombra(0.2, 10, 3) }));
        ids.push(txt(m.rotulo, { x: cx - passo / 2 + 0.1, y: yl - 1.05, w: passo - 0.2, h: 0.6, fontSize: 22, bold: true, color: C.eb, align: 'center', valign: 'bottom', minPt: 13 }));
        ids.push(txt(m.texto, { x: cx - passo / 2 + 0.1, y: yl + 0.45, w: passo - 0.2, h: 1.3, fontSize: 20, color: C.tit, align: 'center', minPt: 13 }));
        fx(ids, 'rise', 0, 1200, true);
      });
      canto(p.escuro);
    },
  };

  let antPhone = false;
  roteiro.slides.forEach((s, i) => {
    const p = plano[i];
    let tipo = s.tipo;
    if (['iphone', 'painel', 'split'].includes(tipo) && p.midia === null) tipo = 'chips';
    if (tipo === 'mosaico' && p.mosaico.length < 2) tipo = 'chips';
    const s2 = tipo === s.tipo ? s : { ...s, tipo, itens: s.itens?.length ? s.itens : [{ icone: 'estrela', texto: s.eyebrow || s.titulo }] };
    R[tipo](s2, p, tipo === 'iphone' && antPhone);
    antPhone = tipo === 'iphone';
  });
  return { slides: out, paleta: P, titulo: roteiro.titulo };
}
