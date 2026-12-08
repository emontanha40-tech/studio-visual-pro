// Paleta limpa derivada da cor da marca (docs/REGRAS-SLIDES-PRO.md §6). Hex sem '#', como o PowerPoint espera.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function hexToHsl(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const HEXV = /^#?[0-9a-fA-F]{6}$/;
const lumRel = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };

/**
 * Paleta da marca. `ref` (opcional) vem de um modelo de referência: { fundo, destaque }.
 *  - fundo escuro do modelo → vira a "tinta" dos slides (e a "marinho" é um tom um pouco mais claro dele); fundo claro é ignorado
 *    porque o motor desenha texto claro sobre tinta escura (legibilidade primeiro).
 *  - destaque do modelo → cor de destaque, se tiver contraste ≥ 3:1 sobre branco; senão só dá o matiz.
 */
export function buildPalette(cor = '#2F6FE4', ref = {}) {
  const fundo = HEXV.test(ref?.fundo || '') && lumRel(ref.fundo) < 0.12 ? ref.fundo : null;
  const dest = HEXV.test(ref?.destaque || '') ? ref.destaque : null;
  const P = paletaBase(dest || cor);
  if (dest && (1.05 / (lumRel(dest) + 0.05)) >= 3) P.destaque = dest.replace('#', '').toUpperCase();
  if (fundo) { const [fh, fs, fl] = hexToHsl(fundo); P.tinta = fundo.replace('#', '').toUpperCase(); P.marinho = hslToHex(fh, Math.min(1, fs), clamp(fl + 0.10, 0, 0.4)); }
  return P;
}

function paletaBase(cor = '#2F6FE4') {
  const [h, s0, l0] = hexToHsl(cor);
  // Destaque legível sobre branco: saturação moderada, luminosidade 42–52%. Roxo pesado é suavizado para azul-violeta claro.
  const s = clamp(s0, 0.45, 0.78);
  const roxo = h >= 255 && h <= 300;
  const destaque = hslToHex(roxo ? 245 : h, roxo ? 0.6 : s, clamp(l0, 0.42, 0.52));
  return {
    tinta: hslToHex(h, 0.55, 0.13),
    marinho: hslToHex(h, 0.48, 0.23),
    destaque,
    destaqueClaro: hslToHex(roxo ? 245 : h, 0.75, 0.81),
    suave: hslToHex(h, 0.8, 0.95),
    ardosia: hslToHex(h, 0.16, 0.41),
    linha: hslToHex(h, 0.28, 0.89),
    papel: hslToHex(h, 0.4, 0.97),
    textoClaro: hslToHex(h, 0.45, 0.91),
    cinzaClaro: hslToHex(h, 0.2, 0.77),
  };
}
