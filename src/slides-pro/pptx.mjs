// Escritor PPTX do Gerador de Slides PRO: recebe as cenas do layout.mjs e escreve o PowerPoint com
// animações nativas (timing.mjs). A web animada (web.mjs) lê as MESMAS cenas.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { montar, planejarCenas } from './layout.mjs';
import { injetarAnimacoes } from './timing.mjs';

const require = createRequire(import.meta.url);
const PptxGenJS = require('pptxgenjs');
const ASSETS = fileURLToPath(new URL('../../assets/slides-pro/', import.meta.url));
export const ASSETS_PADRAO = { iphone: ASSETS + 'iphone.png', bloom: ASSETS + 'bloom.png' };
export const iconeData = (nome) => 'image/png;base64,' + readFileSync(`${ASSETS}icones/${nome}-branco.png`).toString('base64');

const FORMAS = { rect: 'RECTANGLE', roundRect: 'ROUNDED_RECTANGLE', oval: 'OVAL', line: 'LINE', triangle: 'ISOSCELES_TRIANGLE' };

/** Escreve as cenas montadas em um PPTX (Buffer/Uint8Array). */
export async function escreverPptx(cena, { autor = 'Studio Visual Pro' } = {}) {
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = cena.titulo;
  pres.author = autor;
  pres.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };
  for (const sl of cena.slides) {
    const s = pres.addSlide();
    s.background = { color: sl.fundo };
    if (sl.notas) s.addNotes(sl.notas);
    for (const el of sl.els) {
      const o = structuredClone(el.o); // pptxgenjs altera as opções: nunca compartilhar objetos
      if (el.tipo === 'texto') s.addText(el.texto, { isTextBox: true, margin: 0, fontFace: 'Arial', ...o, objectName: el.nome });
      else if (el.tipo === 'forma') s.addShape(pres.shapes[FORMAS[el.forma]], { ...o, line: o.line || { type: 'none' }, objectName: el.nome });
      else if (el.tipo === 'imagem') s.addImage({ altText: 'imagem', ...o, objectName: el.nome });
      else if (el.tipo === 'video') s.addMedia({ type: 'video', path: o.path, x: o.x, y: o.y, w: o.w, h: o.h, cover: o.capa, objectName: el.nome });
    }
  }
  const bruto = await pres.write({ outputType: 'nodebuffer' });
  return injetarAnimacoes(bruto, cena.slides.map((s) => s.spec));
}

/**
 * Roteiro → PPTX.
 * @param {object} roteiro
 * @param {object} o { cor, semente, preset, midias (metadados), midia(i, uso) → variante pronta, logo, plano, icone, assets }
 */
export async function renderizarPptx(roteiro, { cor, semente = 1, preset, midias = [], midia, logo = null, plano, icone = iconeData, assets = ASSETS_PADRAO } = {}) {
  plano ||= planejarCenas(roteiro, { preset, semente, midias });
  return escreverPptx(montar(roteiro, { cor, semente, plano, midia, logo, icone, assets }));
}
