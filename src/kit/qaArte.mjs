// Fiscal da arte pronta (regra §7.2 de docs/REGRAS-SLIDES-PRO.md). Roda SEMPRE antes de exportar uma arte HTML/PNG/MP4.
// Mesmo contrato do QA do kit: achados BLOCKER / WARNING, checksNotPerformed explícito, revisão humana obrigatória.
// Dois passos: coletarArte(page) mede tudo no Chromium (textos, imagens, fontes, pessoa e ordem de camadas);
// avaliarArte(medida, formato) decide, sem navegador (testável). BLOCKER impede a exportação.
import { fotoDePessoaValida } from './photos.mjs';

const achado = (severidade, criterio, observado, correcao) => ({ severidade, criterio, observado, correcao });
export const NAO_FEITO_ARTE = ['Contraste medido pixel a pixel', 'Ortografia por dicionário', 'Leitura humana no celular (obrigatória)'];

/**
 * Mede a arte aberta na página. Marcação esperada:
 *  - a foto da pessoa: <img data-pessoa data-recorte-qa='{json do recortar-pessoa.py}'>
 *  - elementos só decorativos que podem sair da área segura: data-qa="decor"
 */
export async function coletarArte(page, { raiz = 'body' } = {}) {
  return page.evaluate((raiz) => {
    const root = document.querySelector(raiz);
    const R = root.getBoundingClientRect();
    const rel = (r) => ({ x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height });
    const visivel = (el) => { const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
    const pessoas = [...root.querySelectorAll('img[data-pessoa]')].map((img) => {
      let qa = null; try { qa = JSON.parse(img.dataset.recorteQa || 'null'); } catch { qa = null; }
      return { el: img, box: rel(img.getBoundingClientRect()), src: img.currentSrc || img.src, qa };
    });
    // textos: um bloco por elemento com texto próprio; caixa = união dos retângulos do texto (Range)
    const textos = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const porEl = new Map();
    const ctx = document.createElement('canvas').getContext('2d');
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!visivel(el)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      // caixa do DESENHO das letras (tinta), não da linha: mede ascendente/descendente reais com canvas
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const mt = ctx.measureText(n.textContent.trim());
      for (const r of rg.getClientRects()) {
        if (r.width < 1) continue;
        const area = mt.fontBoundingBoxAscent + mt.fontBoundingBoxDescent;
        const base = r.top + (r.height - area) / 2 + mt.fontBoundingBoxAscent;
        const top = Number.isFinite(base) ? base - mt.actualBoundingBoxAscent : r.top;
        const bot = Number.isFinite(base) ? base + mt.actualBoundingBoxDescent : r.bottom;
        const cur = porEl.get(el) || { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity, txt: '' };
        cur.l = Math.min(cur.l, r.left); cur.t = Math.min(cur.t, top); cur.r = Math.max(cur.r, r.right); cur.b = Math.max(cur.b, bot);
        porEl.set(el, cur);
      }
      porEl.get(el) && (porEl.get(el).txt += n.textContent.trim() + ' ');
    }
    // SVG (peças do kit): cada linha é um <text>; linhas seguidas com mesmo x, alinhamento, corpo, peso e cor = um parágrafo só
    const linhaSvg = new Map();
    let ant = null;
    for (const tx of root.querySelectorAll('text')) {
      const fs = parseFloat(tx.getAttribute('font-size') || getComputedStyle(tx).fontSize);
      const chave = ['x', 'text-anchor', 'font-size', 'font-weight', 'fill', 'font-family'].map((a) => tx.getAttribute(a) || '').join('|');
      const y = parseFloat(tx.getAttribute('y'));
      const mesmo = ant && ant.chave === chave && y > ant.y && y - ant.y <= 1.6 * fs;
      linhaSvg.set(tx, mesmo ? ant.cabeca : tx);
      ant = { chave, y, cabeca: linhaSvg.get(tx) };
    }
    // bloco = ancestral mais próximo com posição absoluta (agrupa "Pr. Eduardo <em>&</em> Tainá" num bloco só)
    const bloco = (el) => {
      const tx = el.closest && el.closest('text'); if (tx && linhaSvg.has(tx)) return linhaSvg.get(tx);
      let e = el; while (e && e !== root) { const p = getComputedStyle(e).position; if (p === 'absolute' || p === 'fixed') return e; e = e.parentElement; } return el;
    };
    const ids = new Map(); let seq = 0;
    for (const [el, c] of porEl) {
      const b = bloco(el); if (!ids.has(b)) ids.set(b, seq++);
      // texto cortado: algum ancestral recorta (overflow/clip-path) e o texto passa da borda dele
      let cortado = false;
      for (let e = el; e && e !== root; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.overflow !== 'visible' || cs.textOverflow === 'ellipsis') {
          const r = e.getBoundingClientRect();
          if (c.r > r.right + 1 || c.l < r.left - 1 || c.b > r.bottom + 2) { cortado = true; break; }
        }
      }
      // camadas: em pontos do texto que caem sobre a pessoa, quem está por cima?
      const pts = [];
      for (let i = 1; i <= 16; i++) for (let j = 1; j <= 5; j++) pts.push([c.l + (c.r - c.l) * i / 17, c.t + (c.b - c.t) * j / 6]);
      const sobre = pessoas.map((p) => {
        const pr = p.el.getBoundingClientRect(); let atras = 0, frente = 0, rosto = 0, total = 0;
        const g = p.qa?.grade;
        for (const [x, y] of pts) {
          if (x < pr.left || x > pr.right || y < pr.top || y > pr.bottom) continue;
          if (g) {
            const cx = Math.min(g.colunas - 1, Math.floor((x - pr.left) / pr.width * g.colunas));
            const cy = Math.min(g.linhas - 1, Math.floor((y - pr.top) / pr.height * g.linhas));
            if (g.mapa[cy][cx] !== '1') continue; // ponto transparente do recorte
          }
          total++;
          const pilha = document.elementsFromPoint(x, y);
          const iP = pilha.indexOf(p.el), iT = pilha.findIndex((e) => e === el || el.contains(e));
          const acima = iT !== -1 && (iP === -1 || iT < iP);
          if (acima) { frente++; if ((y - pr.top) / pr.height < (p.qa?.rosto_fracao ?? 0.24)) rosto++; } else atras++;
        }
        return { total, atras, frente, rosto, pontos: pts.length };
      });
      // texto coberto por outro elemento (cartão, selo, faixa): no ponto, quem está no topo não é o texto nem a pessoa
      let coberto = 0, cobertoPor = '';
      const ptsBorda = [];
      for (let i = 0; i <= 24; i++) for (let j = 1; j <= 3; j++) ptsBorda.push([c.l + 1 + (c.r - c.l - 2) * i / 24, c.t + (c.b - c.t) * j / 4]);
      for (const [x, y] of ptsBorda) {
        if (x < R.left || x >= R.right || y < R.top || y >= R.bottom) continue;
        const topo = document.elementFromPoint(x, y);
        if (!topo || topo === el || el.contains(topo) || topo.contains(el) || topo.hasAttribute('data-pessoa')) continue;
        if (bloco(topo) === b) continue; // outra linha do mesmo parágrafo (SVG: entrelinha justa) não cobre o texto
        coberto++; cobertoPor = cobertoPor || (topo.getAttribute('class') || topo.tagName).toString().slice(0, 30);
      }
      // caixa/moldura atrás do texto (fundo, borda ou sombra no próprio elemento ou até o bloco): regra do visual limpo
      let caixa = '';
      for (let e = el; e && e !== root; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (e.closest('[data-qa="caixa-permitida"]')) break;
        const clipTexto = /\btext\b/.test(cs.webkitBackgroundClip || '') || /\btext\b/.test(cs.backgroundClip || '');
        const fundo = (!clipTexto && cs.backgroundImage !== 'none') || (() => { const m = cs.backgroundColor.match(/[\d.]+/g); return m && (m.length < 4 || +m[3] > 0.05) && cs.backgroundColor !== 'transparent'; })();
        const borda = ['Top', 'Right', 'Bottom', 'Left'].some((l) => parseFloat(cs['border' + l + 'Width']) > 0 && cs['border' + l + 'Style'] !== 'none');
        if (fundo || borda || cs.boxShadow !== 'none') { caixa = (e.getAttribute('class') || e.tagName).toString().slice(0, 30); break; }
        if (e === b) break;
      }
      // letra com degradê (background-clip:text) só é pintada dentro da caixa do elemento: o que passa dela some (ponto do i, til, topo do d)
      const csEl = getComputedStyle(el);
      let clipada = false;
      if (/\btext\b/.test(csEl.webkitBackgroundClip || '') || /\btext\b/.test(csEl.backgroundClip || '')) {
        const rb = el.getBoundingClientRect();
        clipada = c.t < rb.top - 1 || c.b > rb.bottom + 1;
      }
      textos.push({ clipada, caixa, coberto, cobertoPor, bloco: ids.get(b), t: c.txt.trim(), x: c.l - R.left, y: c.t - R.top, w: c.r - c.l, h: c.b - c.t,
        decor: !!el.closest('[data-qa="decor"]'), cortado, sobre, fs: parseFloat(getComputedStyle(el).fontSize) });
    }
    const imagens = [...root.querySelectorAll('img')].map((i) => ({ src: (i.getAttribute('src') || '').slice(0, 80), ok: i.complete && i.naturalWidth > 0 }));
    const fontes = [...document.fonts].map((f) => ({ familia: f.family, peso: f.weight, status: f.status }));
    const usadas = [...new Set([...root.querySelectorAll('*')].map((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim()))];
    const base = pessoas.map((p) => {
      const pr = p.el.getBoundingClientRect(); const g = p.qa?.grade;
      const cortadaEmbaixo = g ? g.mapa[g.linhas - 1].includes('1') : true;
      let coberta = 0, n = 0;
      for (let i = 1; i < 10; i++) {
        const x = pr.left + pr.width * i / 10, y = pr.bottom - 3;
        if (g && g.mapa[g.linhas - 1][Math.min(g.colunas - 1, Math.floor(g.colunas * i / 10))] !== '1') continue;
        n++; const topo = document.elementFromPoint(x, Math.min(y, R.bottom - 1)); if (topo && topo !== p.el) coberta++;
      }
      const mk = getComputedStyle(p.el).webkitMaskImage || getComputedStyle(p.el).maskImage || '';
      const esmaecida = /gradient/.test(mk) || p.el.hasAttribute('data-esmaecida');
      return { esmaecida, box: rel(pr), src: p.src.slice(-60), qa: p.qa ? { aprovado: p.qa.aprovado, recortada: p.qa.recortada } : null,
        cortadaEmbaixo, bordaCoberta: n ? coberta / n : 1, encostaNaBase: pr.bottom >= R.bottom - 2 };
    });
    return { W: R.width, H: R.height, textos, imagens, fontes, usadas, pessoas: base };
  }, raiz);
}

/** Decide a partir da medida. formato = item do catálogo ({width,height,safe}) ou {W,H,safe}. */
export function avaliarArte(m, formato = {}) {
  const W = m.W, H = m.H; const s = formato.safe || { t: 0.05, r: 0.05, b: 0.05, l: 0.05 };
  const sx0 = W * s.l - 2, sx1 = W * (1 - s.r) + 2, sy0 = H * s.t - 2, sy1 = H * (1 - s.b) + 2;
  const out = [];
  const curto = (t) => `"${t.t.slice(0, 38)}${t.t.length > 38 ? '…' : ''}"`;
  for (const i of m.imagens) if (!i.ok) out.push(achado('BLOCKER', 'midia', `Imagem não carregou (${i.src}).`, 'Conferir o caminho do arquivo.'));
  const falhou = m.fontes.filter((f) => f.status === 'error');
  for (const f of falhou) out.push(achado('BLOCKER', 'tipografia', `Fonte ${f.familia} ${f.peso} não carregou.`, 'Embutir a fonte ou trocar por uma instalada.'));
  const carregadas = new Set(m.fontes.filter((f) => f.status === 'loaded').map((f) => f.familia.replace(/["']/g, '')));
  const genericas = new Set(['Arial', 'Helvetica', 'sans-serif', 'serif', 'system-ui', 'monospace', 'cursive', 'Times New Roman']);
  for (const u of m.usadas) if (u && !genericas.has(u) && !carregadas.has(u)) out.push(achado('BLOCKER', 'tipografia', `A fonte ${u} está no estilo mas não foi carregada (a arte sairia com fonte substituta).`, 'Aguardar document.fonts.ready e conferir o link da fonte.'));
  const vis = m.textos.filter((t) => t.w > 0 && t.h > 0);
  for (const t of vis) {
    if (t.cortado) out.push(achado('BLOCKER', 'texto', `${curto(t)} está cortado pela caixa.`, 'Reduzir o corpo ou deixar a caixa crescer com o texto.'));
    if (t.x < -1 || t.y < -1 || t.x + t.w > W + 1 || t.y + t.h > H + 1) out.push(achado('BLOCKER', 'margens', `${curto(t)} sai da arte.`, 'Reposicionar ou reduzir.'));
    else if (!t.decor && (t.x < sx0 || t.x + t.w > sx1 || t.y < sy0 || t.y + t.h > sy1)) out.push(achado('BLOCKER', 'margens', `${curto(t)} fora da área segura do formato.`, 'Trazer para dentro da margem segura.'));
    if (t.clipada) out.push(achado('BLOCKER', 'tipografia', `${curto(t)} tem parte das letras cortada (degradê só pinta dentro da caixa: ponto do i, acento, topo das letras).`, 'Dar respiro em cima e embaixo (padding) e compensar a posição.'));
    if (!t.decor && t.caixa) out.push(achado('BLOCKER', 'harmonia', `${curto(t)} está dentro de caixa ou moldura (${t.caixa}).`, 'Visual limpo: tirar fundo, borda e sombra; letra solta sobre a arte.'));
    if (!t.decor && (t.coberto || 0) >= 2) out.push(achado('BLOCKER', 'harmonia', `${curto(t)} está coberto por outro elemento (${t.cobertoPor}).`, 'Afastar o cartão ou selo do texto.'));
    if (!t.decor && t.fs < 14) out.push(achado('WARNING', 'tipografia', `${curto(t)} com ${t.fs}px: pequeno para celular.`, 'Usar no mínimo 14 px na arte de 1080 px.'));
    t.sobre.forEach((p, k) => {
      if (!p.total) return;
      if (p.rosto) out.push(achado('BLOCKER', 'pessoa', `${curto(t)} cobre o rosto da pessoa ${k + 1}.`, 'Tirar o texto de cima do rosto.'));
      else if (p.frente > 0) out.push(achado('WARNING', 'pessoa', `${curto(t)} passa por cima do corpo da pessoa ${k + 1}.`, 'Conferir se é intencional (faixa de nome pode).'));
      const escondido = p.atras / p.pontos;
      // harmonia: título (corpo grande) nunca pode ser cortado pela pessoa (erro real de 11/12/2026: cabeças cortando "Gratidão")
      if (t.fs >= 72 && p.atras >= 2) { out.push(achado('BLOCKER', 'harmonia', `Título ${curto(t)} cortado pela pessoa (${p.atras} ponto(s) atrás dela).`, 'Reduzir o título ou descer a pessoa: o título fica inteiro e legível.')); return; }
      if (escondido > 0.35) out.push(achado('BLOCKER', 'texto', `${curto(t)} fica ${Math.round(escondido * 100)}% escondido atrás da pessoa.`, 'Subir o texto ou descer a pessoa.'));
      else if (escondido > 0.1) out.push(achado('WARNING', 'texto', `${curto(t)} fica ${Math.round(escondido * 100)}% atrás da pessoa (sobreposição de estilo).`, 'Conferir se a palavra continua legível.'));
    });
  }
  // harmonia: título grande demais (ocupa a largura toda e esmaga a composição)
  for (const t of vis) if (t.fs >= 72 && t.w > 0.8 * W) out.push(achado('BLOCKER', 'harmonia', `Título ${curto(t)} ocupa ${Math.round(t.w / W * 100)}% da largura (máximo 80%).`, 'Reduzir o título para respirar dentro da arte.'));
  // harmonia: blocos de texto colados (respiro mínimo entre blocos diferentes que se alinham na vertical)
  const respiro = (formato.respiro ?? 24) * W / 1080;
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
    const a = vis[i], b = vis[j]; if (a.bloco === b.bloco || a.decor || b.decor) continue;
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    if (ix <= 0) continue;
    const [c, d] = a.y <= b.y ? [a, b] : [b, a];
    const gap = d.y - (c.y + c.h);
    if (gap >= 0 && gap < respiro) out.push(achado('BLOCKER', 'harmonia', `${curto(c)} e ${curto(d)} estão colados (${Math.round(gap)} px; mínimo ${Math.round(respiro)} px).`, 'Abrir espaço entre os blocos.'));
  }
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
    const a = vis[i], b = vis[j]; if (a.bloco === b.bloco) continue;
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > 2 && iy > 2 && ix * iy > 0.06 * Math.min(a.w * a.h, b.w * b.h)) out.push(achado('BLOCKER', 'composicao', `${curto(a)} encosta em ${curto(b)}.`, 'Separar os dois blocos.'));
  }
  m.pessoas.forEach((p, k) => {
    if (!fotoDePessoaValida({ temPessoa: true, recortada: p.qa?.recortada === true })) out.push(achado('BLOCKER', 'pessoa', `Pessoa ${k + 1} sem recorte fiscalizado (regra: pessoa sempre sem fundo).`, 'Rodar scripts/recortar-pessoa.py e ligar o relatório em data-recorte-qa.'));
    else if (!p.qa.aprovado) out.push(achado('BLOCKER', 'pessoa', `O recorte da pessoa ${k + 1} foi reprovado pelo fiscal.`, 'Corrigir o recorte antes de montar a arte.'));
    if (p.box.y < 0) out.push(achado('BLOCKER', 'pessoa', `A cabeça da pessoa ${k + 1} sai pelo topo da arte.`, 'Descer ou reduzir a pessoa.'));
    if (p.box.x < -2 || p.box.x + p.box.w > W + 2) out.push(achado('WARNING', 'pessoa', `A pessoa ${k + 1} sai pela lateral da arte.`, 'Conferir se o corte é intencional.'));
    if (p.cortadaEmbaixo && !p.encostaNaBase && !p.esmaecida && p.bordaCoberta < 0.8) out.push(achado('BLOCKER', 'pessoa', `O corpo da pessoa ${k + 1} termina cortado no ar.`, 'Cobrir a base com a faixa de nome ou levar até a borda da arte.'));
  });
  const bloqueios = out.filter((a) => a.severidade === 'BLOCKER').length;
  return { aprovado: bloqueios === 0, bloqueios, avisos: out.length - bloqueios, achados: out, checksNotPerformed: NAO_FEITO_ARTE, revisaoHumana: 'obrigatória' };
}
