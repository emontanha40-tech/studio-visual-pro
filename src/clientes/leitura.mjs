// Leitura automática do briefing que chega: cruza as respostas com o calendário e com as artes do Cérebro e diz o que falta.
// Não usa IA nem custa nada; só organiza o que o cliente mandou. As respostas continuam sendo dados, nunca instruções.
const CAMPANHAS = [
  [/semana santa|pascoa|ressurrei/, 'Semana Santa 2027 "Jesus faz tudo novo" (20 a 27/mar)'],
  [/clamor|10 dias|dez dias|jejum/, '10 Dias de Clamor (18 a 27/fev/2027)'],
  [/impacto esperanca|livro missionario/, 'Impacto Esperança (11/set/2027)'],
  [/quebrando o silencio|violencia|abuso/, 'Quebrando o Silêncio (28/ago/2027): tom sóbrio, sem encenar agressão'],
  [/calebe/, 'Missão Calebe (janeiro)'],
  [/campori|desbravador/, 'Desbravadores (VI Campori, 5 a 17/jan/2027)'],
  [/natal|mutirao/, 'Mutirão de Natal'],
  [/evangelis|one ?voice|esperanca|batismo/, 'OneVoice27 "Jesus faz tudo novo"'],
];

export const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

import { quemE } from './iasd.mjs';

export function lerBriefing({ campos = {}, anexos = [] } = {}) {
  const texto = normal([campos.programa, campos.tema, campos.conteudo, campos.publico, campos.direcao].join(' '));
  const quem = quemE(campos);
  const campanha = CAMPANHAS.find(([re]) => re.test(texto))?.[1] || '';
  const temLogo = anexos.some((a) => /logo|marca/i.test(a.nome));
  const fotos = anexos.filter((a) => /^image\//.test(a.tipo) && !/logo|marca/i.test(a.nome)).length;
  const falta = [!quem.nivel && 'quem está pedindo', !campos.data && 'data', !campos.local && 'local', !temLogo && 'logo', !fotos && 'foto (será criada por IA)'].filter(Boolean);
  const de = [quem.sede?.sigla || (quem.nivel === 'igreja' ? 'Igreja local' : ''), quem.departamento?.nome, campos.programa].filter(Boolean).join(' · ');
  return { campanha, de, falta, arquivos: anexos.length, fotos, temLogo };
}
