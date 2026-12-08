// Medição de texto em Arial (larguras reais da fonte, em milésimos de em) para o texto caber na caixa.
// Mesma conta no PPTX e na web animada: nada de letra sobreposta ou cortada.
const REG = {
  ' ': 278, a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556,
  p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778,
  P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  '.': 278, ',': 278, ':': 278, ';': 278, '!': 278, '?': 556, '-': 333, '–': 556, '—': 1000, "'": 191, '"': 355, '“': 333, '”': 333,
  '(': 333, ')': 333, '/': 278, '&': 667, '·': 278, '%': 889, '+': 584, '…': 1000, '@': 1015, '#': 556, '$': 556, '×': 584,
};
const BOLD = {
  ' ': 278, a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278, j: 278, k: 556, l: 278, m: 889, n: 611, o: 611,
  p: 611, q: 611, r: 389, s: 556, t: 333, u: 611, v: 556, w: 778, x: 556, y: 556, z: 500,
  A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 556, K: 722, L: 611, M: 833, N: 722, O: 778,
  P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  '.': 278, ',': 278, ':': 333, ';': 333, '!': 333, '?': 611, '-': 333, '–': 556, '—': 1000, "'": 238, '"': 474, '“': 500, '”': 500,
  '(': 333, ')': 333, '/': 278, '&': 722, '·': 278, '%': 889, '+': 584, '…': 1000, '@': 975, '#': 556, '$': 556, '×': 584,
};
const base = (ch) => ch.normalize('NFD')[0];

function larguraEm(t, bold) {
  const tab = bold ? BOLD : REG;
  let s = 0;
  for (const ch of String(t)) {
    if (/[0-9]/.test(ch)) { s += 556; continue; }
    s += tab[ch] ?? tab[base(ch)] ?? (ch === ch.toUpperCase() ? 700 : 560);
  }
  return s / 1000;
}

/** Largura em polegadas de um texto em Arial. charSpacing em pt (como no PowerPoint). */
export const medir = (t, pt, bold = false, charSpacing = 0) => (larguraEm(t, bold) * pt + String(t).length * charSpacing) / 72;

/** Quebra em linhas que cabem em `w` polegadas (respeita \n; palavra gigante é partida). */
export function quebrarLinhas(t, pt, bold, w, charSpacing = 0) {
  const out = [];
  for (const par of String(t).split('\n')) {
    let linha = '';
    for (const palavra of par.split(/\s+/).filter(Boolean)) {
      const tenta = linha ? linha + ' ' + palavra : palavra;
      if (medir(tenta, pt, bold, charSpacing) <= w) { linha = tenta; continue; }
      if (linha) out.push(linha);
      linha = palavra;
      // Palavra maior que a caixa (último recurso; quem chama deve antes reduzir o corpo): parte com hífen.
      while (medir(linha, pt, bold, charSpacing) > w && linha.length > 2) {
        let k = linha.length - 1;
        while (k > 2 && medir(linha.slice(0, k) + '-', pt, bold, charSpacing) > w) k--;
        out.push(linha.slice(0, k) + '-'); linha = linha.slice(k);
      }
    }
    out.push(linha);
  }
  return out;
}

export const ALTURA_LINHA = 1.2; // linha do Arial no PowerPoint ≈ 1,15–1,2 × corpo

/** Maior corpo (pt) entre max e min em que o texto cabe na caixa w×h. */
export function caber(t, { w, h, max, min = 10, bold = false, ls = 1, charSpacing = 0, maxLinhas = 99 }) {
  for (let pt = max; pt >= min; pt -= pt > 40 ? 2 : 1) {
    const linhas = quebrarLinhas(t, pt, bold, w * 0.97, charSpacing);
    if (linhas.length <= maxLinhas && linhas.length * pt * ALTURA_LINHA * ls / 72 <= h) return { pt, linhas: linhas.length };
  }
  return { pt: min, linhas: quebrarLinhas(t, min, bold, w * 0.97, charSpacing).length };
}

/** Altura (pol.) que um texto ocupa com corpo `pt` na largura `w`. */
export const alturaTexto = (t, pt, bold, w, ls = 1) => quebrarLinhas(t, pt, bold, w * 0.97).length * pt * ALTURA_LINHA * ls / 72;

// ---------- Regras permanentes de texto das peças (todas as peças, todos os projetos) ----------
// 1. Nunca repetir a mesma informação na mesma peça (data, local, subtítulo).
// 2. Nunca quebrar palavra no meio: primeiro reduz o corpo até a maior palavra caber; só no limite mínimo parte com hífen.
// 3. Nunca cortar texto no meio da palavra: se não couber nem no corpo mínimo, encurta em palavra inteira com reticências
//    e marca `cortado` (o QA visual reprova a peça para revisão).
const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Remove itens vazios ou repetidos (um contido no outro). O 1º item (título) é protegido; entre os demais fica o mais completo. */
export function semRepeticao(itens) {
  const v = itens.map((t) => String(t || '').trim());
  const vivo = v.map((t) => Boolean(norm(t)));
  for (let j = 1; j < v.length; j++) {
    if (!vivo[j]) continue;
    for (let i = 0; i < j; i++) {
      if (!vivo[i]) continue;
      const a = norm(v[i]), b = norm(v[j]);
      if (a.includes(b)) { vivo[j] = false; break; }
      if (b.includes(a) && i > 0) vivo[i] = false;
    }
  }
  return v.map((t, k) => (vivo[k] ? t : ''));
}

/** Tira de `texto` um trecho que a peça já mostra (ex.: a marca no começo do local), com o separador. */
export function tirarRepetido(texto, jaMostrados = []) {
  let t = String(texto || '');
  for (const j of jaMostrados) {
    const v = String(j || '').trim();
    if (v.length < 3 || norm(v) === norm(t)) continue;
    const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp(`(^|[·•|,;—–-]\\s*)${esc}\\s*[—–,:·•-]?\\s*`, 'i'), '$1').replace(/^[\s·•|,;—–-]+|[\s·•|,;—–-]+$/g, '').replace(/([·•|])\s*([·•|])/g, '$1');
  }
  return t.trim();
}

/** Encurta em palavra inteira (com reticências) para no máximo n caracteres. */
export function cortarEmPalavra(t, n) {
  const s = String(t || '').trim();
  if (s.length <= n) return s;
  const corte = s.slice(0, Math.max(1, n - 1)).replace(/\s+\S*$/, '').replace(/[\s,;:.\-–—·]+$/, '');
  return (corte || s.slice(0, n - 1)) + '…';
}

/**
 * Ajusta um texto a uma caixa em pixels: maior corpo entre `max` e `min` em que todas as palavras cabem inteiras
 * e o texto cabe em `maxLinhas`. `fator` compensa fontes mais largas que o Arial medido (Inter ≈ 1,06).
 * Devolve { corpo, linhas: string[], cortado }.
 */
export function ajustarTexto(t, { largura, max, min = 10, maxLinhas = 3, bold = false, fator = 1.06 }) {
  const texto = String(t || '').replace(/\s+/g, ' ').trim();
  if (!texto) return { corpo: max, linhas: [], cortado: false };
  const w = largura / 72 / fator;
  const maiorPalavra = texto.split(' ').reduce((m, p) => (p.length > m.length ? p : m), '');
  for (let px = Math.floor(max); px >= min; px -= px > 40 ? 2 : 1) {
    if (medir(maiorPalavra, px, bold) > w) continue;
    const linhas = quebrarLinhas(texto, px, bold, w);
    if (linhas.length <= maxLinhas) return { corpo: px, linhas, cortado: false };
  }
  const px = Math.floor(min);
  const linhas = quebrarLinhas(texto, px, bold, w);
  if (linhas.length <= maxLinhas) return { corpo: px, linhas, cortado: false };
  const cabe = linhas.slice(0, maxLinhas);
  let ultima = cabe.at(-1).replace(/-$/, '');
  while (ultima && medir(ultima + '…', px, bold) > w) ultima = ultima.replace(/\s*\S+$/, '');
  cabe[cabe.length - 1] = cortarEmPalavra(ultima || cabe.at(-1), ultima.length + 1).replace(/…?$/, '…');
  return { corpo: px, linhas: cabe, cortado: true };
}
