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
      while (medir(linha, pt, bold, charSpacing) > w && linha.length > 1) {
        let k = linha.length - 1;
        while (k > 1 && medir(linha.slice(0, k), pt, bold, charSpacing) > w) k--;
        out.push(linha.slice(0, k)); linha = linha.slice(k);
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
