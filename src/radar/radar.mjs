// Radar diário da comunicação oficial (docs/DOSSIE-IASD-BRASIL.md). Educado por desenho: uma rodada por dia, pedidos
// em série com pausa, para em 403/429, guarda só título, data, endereço, departamento e capa. NUNCA baixa os arquivos
// dos kits (o servidor deles proíbe robôs), não coleta autor nem nada sobre pessoas e não lê redes sociais.
// O que aprende vira UM item curto no Cérebro ("Radar oficial"), que nunca passa na frente do material da igreja.
import { SEDES } from '../clientes/iasd.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listar, guardarTexto, remover, dirCerebro } from '../cerebro/cerebro.mjs';
import { perfilPorVisao } from '../slides-pro/referencia.mjs';

export const TITULO_RADAR = 'Radar oficial';
const BASES = { materiais: 'https://downloads.adventistas.org/pt/wp-json/wp/v2', noticias: 'https://noticias.adventistas.org/pt/wp-json/wp/v2' };
const CAPAS = /^https:\/\/files\.adventistas\.org\/[\w./%-]+\.(jpe?g|png|webp)$/i;
const AGENTE = 'SVP-radar/1.0 (leitura diaria de titulos publicos)';

// Datas de 2027 verificadas em fonte oficial (ver dossiê). Confirmar a data local antes de imprimir.
export const CALENDARIO = [
  ['2027-01-05', 'VI Campori Sul-Americano (Desbravadores)'], ['2027-01-15', 'Missão Calebe (Jovens)'],
  ['2027-02-18', '10 Dias de Clamor'], ['2027-03-20', 'Semana Santa "Jesus faz tudo novo" e Dia Mundial do Jovem'],
  ['2027-07-23', '40 dias de oração'], ['2027-08-28', 'Quebrando o Silêncio'], ['2027-09-11', 'Impacto Esperança'],
];

// A API devolve um objeto com os tamanhos; o médio basta para ler o estilo. Só o domínio oficial de arquivos.
const capaDe = (v) => [v?.medium, v?.full, v].find((u) => typeof u === 'string' && CAPAS.test(u)) || '';

export const dirRadar = (env = process.env) => env.SVP_RADAR_DIR || fileURLToPath(new URL('../../data/radar', import.meta.url));
const pausa = (ms) => new Promise((r) => { setTimeout(r, ms); });
const limpo = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&#8211;|&#8212;/g, '-').replace(/&#8220;|&#8221;|&quot;/g, '"').replace(/&#8217;/g, "'").replace(/&amp;/g, '&').replace(/&[#a-z0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);

export function proximos(agora = new Date(), dias = 45) {
  const hoje = agora.toISOString().slice(0, 10);
  const fim = new Date(agora.getTime() + dias * 864e5).toISOString().slice(0, 10);
  return CALENDARIO.filter(([d]) => d >= hoje && d <= fim).map(([d, n]) => `${d.slice(8)}/${d.slice(5, 7)} ${n}`);
}

export function resumir(itens, analises, agora = new Date()) {
  const recentes = itens.filter((i) => i.origem === 'materiais').slice(0, 6).map((i) => i.titulo);
  const cores = {};
  for (const a of analises.slice(0, 20)) for (const c of a.cores || []) cores[c.toUpperCase()] = (cores[c.toUpperCase()] || 0) + 1;
  const top = Object.entries(cores).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c);
  const estilos = [...new Set(analises.slice(0, 6).map((a) => a.estilo).filter(Boolean))].slice(0, 2).map((e) => e.slice(0, 90));
  const prox = proximos(agora);
  return [
    'Contexto do momento na comunicação oficial. Use para escolher assunto e clima; não copie artes, títulos nem logotipos.',
    prox.length ? `Próximas datas: ${prox.join('; ')}.` : '',
    recentes.length ? `Materiais recentes: ${recentes.join('; ')}.` : '',
    estilos.length ? `Capas recentes: ${estilos.join(' | ')}.` : '',
    top.length ? `Cores frequentes: ${top.join(' ')}.` : '',
  ].filter(Boolean).join('\n').slice(0, 900);
}

async function lerEstado(dir) {
  try { return JSON.parse(await readFile(path.join(dir, 'estado.json'), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return { itens: [], analises: [] }; throw e; }
}

export async function rodarRadar({ env = process.env, fetchImpl = globalThis.fetch, dir = dirRadar(env), cerebroDir = dirCerebro(env), visao = null, intervaloMs = 3000, agora = new Date() } = {}) {
  const estado = await lerEstado(dir);
  const avisos = [];
  const novos = [];
  let bloqueado = false;
  const pedir = async (url, tipo = 'json') => {
    if (bloqueado) return null;
    await pausa(intervaloMs);
    const r = await fetchImpl(url, { headers: { 'user-agent': AGENTE }, signal: AbortSignal.timeout(20000) });
    if (r.status === 403 || r.status === 429) { bloqueado = true; avisos.push(`O site pediu para parar (HTTP ${r.status}).`); return null; }
    if (!r.ok) { avisos.push(`HTTP ${r.status} em ${new URL(url).hostname}`); return null; }
    return tipo === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
  };
  const vistos = new Set(estado.itens.map((i) => i.link));
  const capas = new Map();
  for (const [origem, base] of Object.entries(BASES)) {
    try {
      const lista = await pedir(`${base}/posts?per_page=30&_fields=date,modified,link,title,featured_media_url`);
      for (const p of Array.isArray(lista) ? lista : []) {
        if (p?.link) capas.set(String(p.link).slice(0, 300), capaDe(p.featured_media_url));
        if (!p?.link || vistos.has(p.link)) continue;
        vistos.add(p.link);
        novos.push({ origem, link: String(p.link).slice(0, 300), titulo: limpo(p.title?.rendered), data: String(p.date || p.modified || '').slice(0, 10), capa: capaDe(p.featured_media_url) });
      }
    } catch (e) { avisos.push(`${origem}: ${String(e.message).slice(0, 120)}`); }
  }
  // Mapa de sedes: avisa quando o portal mostrar uma União, Associação ou Missão que o filtro ainda não tem.
  let sedesNovas = [];
  try {
    const sedes = await pedir(`${BASES.noticias}/xtt-pa-sedes?per_page=100&_fields=slug,name`);
    const conhecidas = new Set([...SEDES.map((x) => x.id), 'associacao-espirito-santense']);
    sedesNovas = (Array.isArray(sedes) ? sedes : []).filter((x) => x?.slug && !conhecidas.has(x.slug)).map((x) => limpo(x.name)).slice(0, 10);
    if (sedesNovas.length) avisos.push(`Sedes no portal fora do filtro: ${sedesNovas.join(', ')}.`);
  } catch (e) { avisos.push(`sedes: ${String(e.message).slice(0, 120)}`); }
  // Itens já guardados sem capa ganham a capa quando ela aparece na resposta.
  const itens = [...novos, ...estado.itens.map((i) => (i.capa || !capas.get(i.link) ? i : { ...i, capa: capas.get(i.link) }))].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 400);

  // Olha poucas capas de materiais por dia (custo controlado) e guarda só a descrição, nunca a imagem.
  const max = Math.max(0, Math.min(10, Number(env.SVP_RADAR_IA_MAX ?? 3)));
  const analises = [...estado.analises];
  const jaVistas = new Set(analises.map((a) => a.link));
  if (visao && max) {
    for (const i of itens.filter((x) => x.origem === 'materiais' && x.capa && !jaVistas.has(x.link)).slice(0, max)) {
      try {
        const img = await pedir(i.capa, 'bytes');
        if (!img || img.length > 3 * 1024 * 1024) continue;
        const { perfil } = await perfilPorVisao([{ mime: /png$/i.test(i.capa) ? 'image/png' : /webp$/i.test(i.capa) ? 'image/webp' : 'image/jpeg', base64: img.toString('base64') }], visao, { ordem: ['gemini'] });
        analises.unshift({ link: i.link, data: i.data, estilo: [perfil.identidade.estilo, perfil.identidade.tom].filter(Boolean).join(', '), cores: perfil.paleta.slice(0, 3).map((c) => c.hex) });
      } catch (e) { avisos.push(`capa: ${String(e.message).slice(0, 120)}`); }
    }
  }

  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'estado.json'), JSON.stringify({ rodadaEm: agora.toISOString(), itens, analises: analises.slice(0, 60) }, null, 1));
  if (itens.length) {
    const velhos = (await listar({ dir: cerebroDir })).filter((i) => i.titulo === TITULO_RADAR);
    await guardarTexto({ titulo: TITULO_RADAR, texto: resumir(itens, analises, agora), escopo: 'tudo' }, { dir: cerebroDir });
    for (const v of velhos) await remover(v.id, { dir: cerebroDir });
  }
  return { sedesNovas, novos: novos.length, total: itens.length, analises: analises.length - estado.analises.length, avisos };
}
