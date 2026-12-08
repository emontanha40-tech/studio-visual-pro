// Motor do SVP empacotado para o navegador: mesmo código de src/slides-pro (roteiro, paleta, PPTX, animações).
import REGRAS from '../../../docs/REGRAS-SLIDES-PRO.md';
export { renderizarPptx } from '../../../src/slides-pro/pptx.mjs';
export { planejar, roteiroLocal } from '../../../src/slides-pro/planner.mjs';
export { BriefingSchema, RoteiroSchema, ICONES } from '../../../src/slides-pro/schema.mjs';
globalThis.__REGRAS = REGRAS;
export const arquivos = (globalThis.__ARQ ||= {});
