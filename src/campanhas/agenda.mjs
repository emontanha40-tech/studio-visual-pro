// Agendas das sedes e cruzamento: o que é padrão (vale para todos), da União ou local, e de qual departamento.
// Nada é inventado: todo evento vem de uma agenda guardada, com a fonte.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { sedePorId } from '../clientes/iasd.mjs';
import { CAMPANHAS } from './catalogo.mjs';

export const dirAgendas = (env = process.env) => env.SVP_AGENDAS_DIR || fileURLToPath(new URL('../../data/agendas', import.meta.url));
const erro = (m) => Object.assign(new Error(m), { status: 400 });
const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// A primeira regra que casar define o departamento.
const DEPARTAMENTO = [
  [/aventur/, 'aventureiros'], [/campori|desbravador|lenco|dbv/, 'desbravadores'], [/calebe|\bja\b|jovem|acamps|teen|mega vigilia|universit/, 'ministerio-jovem'],
  [/semana santa|semana de evangelismo|evangelismo da primavera/, 'evangelismo'], [/mulher|feminina|quebrando o silencio/, 'ministerio-da-mulher'], [/homens/, 'ministerio-do-homem'], [/crianca|crista de ferias|\bmca\b/, 'ministerio-da-crianca'],
  [/familia|casais|noivos|13o? sabado|13º sabado/, 'ministerio-da-familia'], [/impacto esperanca|colportor|recolta|semeadura|\bmana\b/, 'ministerio-de-publicacoes'],
  [/evangelis|batismo|semana santa|one voice|reavivamento/, 'evangelismo'], [/ministerio pessoal|missionario|\bmipes\b|classes biblicas|estudos biblicos|acolhedora|plantio|\bmda\b|cozinha/, 'ministerio-pessoal'],
  [/natal|\basa\b/, 'asa'], [/mordomia|convocacao|empreendedores/, 'mordomia-crista'], [/vida e saude/, 'saude'], [/music|cantata|louvor/, 'ministerio-da-musica'],
  [/comunicador/, 'comunicacao'], [/anciona|pastor|ministerial|espirito de profecia/, 'ministerio-pastoral'], [/educacao|criacion|criacao/, 'educacao'], [/secretari/, 'secretaria'], [/surdos|\bmap\b/, 'possibilidades'],
];
const TIPO = [[/treinamento|curso|concilio|encontro|convencao|simposio/, 'Treinamento ou encontro'], [/congresso|campori|aventuri|acamps|vigilia|forja|celebra|imersao/, 'Congresso ou acampamento'],
  [/semana|dias|mutirao|batismo|impacto|calebe|quebrando|reavivamento|jornada|recolta/, 'Campanha'], [/dia |sabado/, 'Data especial']];
export const departamentoDe = (nome) => DEPARTAMENTO.find(([re]) => re.test(normal(nome)))?.[1] || 'geral';
export const tipoDe = (nome) => TIPO.find(([re]) => re.test(normal(nome)))?.[1] || 'Evento';
/** Peças que fazem sentido por tipo de evento (proposta fixa, sem IA). */
export const KIT_POR_TIPO = {
  Campanha: ['feed', 'story', 'cartaz', 'convite', 'telão', 'backdrop', 'cartão de decisão', 'vídeo de 60 s'],
  'Congresso ou acampamento': ['feed', 'story', 'telão', 'backdrop', 'crachá', 'inscrição'],
  'Treinamento ou encontro': ['feed', 'story', 'telão de abertura', 'lista de presença'],
  'Data especial': ['feed', 'story', 'telão'],
  Evento: ['feed', 'story', 'telão'],
};
export const campanhaDe = (nome) => CAMPANHAS.find((c) => c.agenda?.test(normal(nome)))?.id || '';

export async function salvarAgenda(a, { dir }) {
  const sede = sedePorId(a?.sede), ano = Number(a?.ano);
  if (!sede || !Number.isInteger(ano) || ano < 2026 || ano > 2040) throw erro('Informe a sede e o ano da agenda.');
  if (!Array.isArray(a.eventos) || !a.eventos.length || a.eventos.length > 600) throw erro('A agenda precisa ter de 1 a 600 eventos.');
  const eventos = a.eventos.map((e) => {
    const nome = String(e?.nome || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120);
    if (!nome || !DATA.test(e.inicio) || !DATA.test(e.fim) || e.fim < e.inicio) throw erro(`Evento inválido na agenda: ${nome || '(sem nome)'}.`);
    return { inicio: e.inicio, fim: e.fim, nome, origem: ['dsa', 'uniao', 'local', 'educacao'].includes(e.origem) ? e.origem : 'local' };
  });
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${sede.id}-${ano}.json`), JSON.stringify({ sede: sede.id, ano, fonte: String(a.fonte || '').slice(0, 200), eventos }));
  return { sede: sede.id, ano, eventos: eventos.length };
}

export async function lerAgendas({ dir }) {
  const nomes = (await readdir(dir).catch(() => [])).filter((n) => /^[a-z-]+-\d{4}\.json$/.test(n));
  return (await Promise.all(nomes.map((n) => readFile(path.join(dir, n), 'utf8').then(JSON.parse).catch(() => null)))).filter(Boolean);
}

/** Eventos que valem para a sede escolhida: os dela, os da União dela e os da Divisão, vindos de qualquer agenda guardada. */
export function cruzar(agendas, sedeId = '') {
  const sede = sedePorId(sedeId);
  const mapa = new Map();
  for (const a of agendas) {
    const dona = sedePorId(a.sede);
    for (const e of a.eventos) {
      const minha = !sede || a.sede === sede.id;
      const vale = minha || e.origem === 'dsa' || (e.origem === 'uniao' && sede?.uniao === dona?.uniao);
      if (!vale) continue;
      const chave = `${normal(e.nome)}|${e.inicio}`;
      const atual = mapa.get(chave) || { ...e, departamento: departamentoDe(e.nome), tipo: tipoDe(e.nome), campanha: campanhaDe(e.nome), sedes: [] };
      atual.sedes.push(dona?.sigla || a.sede);
      mapa.set(chave, atual);
    }
  }
  return [...mapa.values()].sort((x, y) => x.inicio.localeCompare(y.inicio) || x.nome.localeCompare(y.nome, 'pt-BR'));
}

/** Trava de qualidade: a agenda diz uma data e o catálogo oficial outra? Mostra as duas, não escolhe sozinho. */
export function conflitos(agendas) {
  const br = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const saida = {};
  for (const c of CAMPANHAS) {
    const doCampo = agendas.flatMap((a) => a.eventos.filter((e) => e.origem !== 'educacao' && campanhaDe(e.nome) === c.id).map((e) => ({ ...e, sede: sedePorId(a.sede)?.sigla || a.sede })));
    if (!c.iso) continue;
    if (doCampo.length && !doCampo.some((e) => e.inicio <= c.iso[1] && e.fim >= c.iso[0])) {
      saida[c.id] = `Datas diferentes: o catálogo traz ${c.data}; a agenda ${doCampo[0].sede} traz ${br(doCampo[0].inicio)}${doCampo[0].fim !== doCampo[0].inicio ? ` a ${br(doCampo[0].fim)}` : ''}. Confirme antes de publicar.`;
    }
  }
  return saida;
}
