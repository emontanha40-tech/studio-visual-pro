// Rodada diária do radar (timer svp-radar). A leitura de capas usa o mesmo medidor e o mesmo teto de gasto do SVP.
import { rodarRadar } from '../src/radar/radar.mjs';
import { criarMedidor, criarClientesVisao, provedoresVisao } from '../src/slides-pro/ia.mjs';

const env = process.env;
const visao = provedoresVisao(env).gemini ? criarClientesVisao({ env, medidor: criarMedidor(env) }) : null;
const r = await rodarRadar({ env, visao });
console.log(`radar: ${r.novos} novos, ${r.total} acompanhados, ${r.analises} capas lidas`);
for (const a of r.avisos) console.log('aviso:', a);
