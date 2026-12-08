// Motor do SVP empacotado para o navegador: o MESMO código de src/slides-pro (roteiro, presets, cenas,
// PowerPoint animado e web animada). Só o preparo de mídia muda: aqui ele é feito no aparelho (canvas).
import REGRAS from '../../../docs/REGRAS-SLIDES-PRO.md';
export { escreverPptx, iconeData, ASSETS_PADRAO } from '../../../src/slides-pro/pptx.mjs';
export { planejarCenas, necessidades, montar } from '../../../src/slides-pro/layout.mjs';
export { escreverWeb, marcacaoWeb, player, CSS, fontesDe } from '../../../src/slides-pro/web.mjs';
export { planejar, roteiroLocal, midiasDe } from '../../../src/slides-pro/planner.mjs';
export { PRESETS } from '../../../src/slides-pro/presets.mjs';
export { BriefingSchema, RoteiroSchema, ICONES } from '../../../src/slides-pro/schema.mjs';
globalThis.__REGRAS = REGRAS;
export const arquivos = (globalThis.__ARQ ||= {});
