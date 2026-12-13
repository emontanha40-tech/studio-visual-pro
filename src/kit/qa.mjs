// QA visual do kit: o mesmo contrato do revisor de QA do Showcase (src/agents/qaReviewerAgent.ts):
// achados BLOCKER / WARNING / SUGGESTION, checksNotPerformed explícito e revisão humana SEMPRE obrigatória.
// Duas camadas:
//  1. Geometria real (grátis, sempre): cada texto medido no Chromium com as fontes do kit (área segura, colisão,
//     corpo mínimo, hierarquia, repetição, texto encurtado). É o que alimenta a correção automática.
//  2. Crítica visual por IA (opcional, com orçamento): a IA da regra "qa" olha a peça renderizada e dá nota por critério.
// Nenhuma peça é liberada pelo QA: ele só reprova, corrige o que sabe corrigir e entrega para aprovação humana.
import { fontCss } from './raster.mjs';

export const CRITERIOS = [
  { id: 'hierarquia', nome: 'Hierarquia visual' },
  { id: 'tipografia', nome: 'Tipografia e legibilidade' },
  { id: 'composicao', nome: 'Composição e equilíbrio' },
  { id: 'contraste', nome: 'Contraste e harmonia cromática' },
  { id: 'margens', nome: 'Margens e áreas de segurança' },
  { id: 'originalidade', nome: 'Originalidade' },
  { id: 'consistencia', nome: 'Consistência da identidade visual' },
  { id: 'formato', nome: 'Adequação ao formato e à finalidade' },
];
const IDS = CRITERIOS.map((c) => c.id);
const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const achado = (severidade, criterio, observado, correcao, acao = null) => ({ severidade, criterio, observado, correcao, acao });

/** Sessão de medição: um Chromium para várias peças. medir(svg, W, H) → textos com caixa real (getBBox). */
export async function sessaoGeometria() {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ timeout: 15000, ...(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {}) });
  const css = await fontCss();
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.route('**/*', (route) => route.abort());
  return {
    async medir(svg, W, H) {
      await page.setViewportSize({ width: Math.min(W, 4000), height: Math.min(H, 4000) });
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css} html,body{margin:0;overflow:hidden}svg{display:block}</style>${svg}`);
      await page.evaluate(() => document.fonts.ready);
      return page.evaluate(() => [...document.querySelectorAll('svg text')].map((el) => {
        const b = el.getBBox();
        const cs = getComputedStyle(el);
        return { t: el.textContent, x: b.x, y: b.y, w: b.width, h: b.height, fs: parseFloat(el.getAttribute('font-size') || cs.fontSize), peso: Number(el.getAttribute('font-weight') || 400) };
      }));
    },
    /** Fiscal da arte pronta (qaArte) na última peça medida: fontes, texto cortado, respiro, título largo, blocos encostados. */
    async arte(piece) {
      const { coletarArte, avaliarArte } = await import('./qaArte.mjs');
      // respiro mínimo de 24 px na arte de 1080 px, medido pelo menor lado (telão 16:9 e banner não exigem 43 px)
      return avaliarArte(await coletarArte(page, { raiz: 'svg' }), { ...piece, respiro: piece.respiro ?? 24 * Math.min(piece.width, piece.height) / piece.width });
    },
    fechar: () => browser.close(),
  };
}

/** Avalia a geometria medida de uma peça SVG do catálogo. */
export function avaliarGeometria(piece, textos, identity) {
  const W = piece.width, H = piece.height;
  const s = piece.safe || { t: 0.05, r: 0.05, b: 0.05, l: 0.05 };
  const sx0 = W * s.l - 2, sx1 = W * (1 - s.r) + 2, sy0 = H * s.t - 2, sy1 = H * (1 - s.b) + 2;
  const issues = [];
  const vis = textos.filter((t) => t.t.trim() && t.w > 0);
  for (const t of vis) {
    if (t.x < 0 || t.y < 0 || t.x + t.w > W || t.y + t.h > H) issues.push(achado('BLOCKER', 'margens', `"${t.t.slice(0, 40)}" sai da arte`, 'Reduzir o corpo do texto.', 'reduzir'));
    else if (t.x < sx0 || t.x + t.w > sx1 || t.y < sy0 || t.y + t.h > sy1) issues.push(achado('BLOCKER', 'margens', `"${t.t.slice(0, 40)}" fora da área segura do formato`, 'Reduzir o corpo ou encurtar o texto.', 'reduzir'));
  }
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], b = vis[j];
      const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ix > 0 && iy > 0.25 * Math.min(a.h, b.h)) issues.push(achado('BLOCKER', 'composicao', `textos sobrepostos: "${a.t.slice(0, 30)}" × "${b.t.slice(0, 30)}"`, 'Reduzir a tipografia e redistribuir os blocos.', 'reduzir'));
    }
  }
  const linhas = vis.map((t) => norm(t.t)).filter((t) => t.length > 3);
  const repetidas = linhas.filter((t, i) => linhas.indexOf(t) !== i);
  if (repetidas.length) issues.push(achado('BLOCKER', 'hierarquia', `informação repetida na peça: "${repetidas[0].slice(0, 40)}"`, 'Remover a repetição.', 'texto'));
  const minimo = Math.min(W, H) * 0.02;
  const miudo = vis.filter((t) => t.fs < minimo);
  if (miudo.length) issues.push(achado('WARNING', 'tipografia', `${miudo.length} linha(s) com corpo abaixo de ${Math.round(minimo)} px`, 'Encurtar o texto para ganhar corpo.', 'texto'));
  if (vis.some((t) => /…$/.test(t.t.trim()))) issues.push(achado('WARNING', 'tipografia', 'texto encurtado com reticências para caber', 'Escrever uma versão mais curta do texto.', 'texto'));
  const hero = norm(identity.headlines?.hero).split(' ')[0];
  const maior = vis.reduce((m, t) => (t.fs > (m?.fs || 0) ? t : m), null);
  if (maior && hero && !norm(maior.t).includes(hero)) issues.push(achado('WARNING', 'hierarquia', `o maior texto é "${maior.t.slice(0, 30)}", não o título`, 'O título deve ser o elemento dominante.', 'reduzir'));
  const ocupado = vis.reduce((a, t) => a + t.w * t.h, 0) / (W * H);
  if (ocupado < 0.03) issues.push(achado('SUGGESTION', 'composicao', 'muito espaço vazio para a mensagem', 'Ampliar o título ou acrescentar uma cena/foto.'));
  for (const c of identity.contraste || []) if (c.ratio < 4.5 && c.papel !== 'primary') issues.push(achado('WARNING', 'contraste', `contraste ${c.papel}/${c.fundo} de ${c.ratio}:1`, 'Ajustar a cor para WCAG AA (4,5:1).'));
  return issues;
}

/** Avalia as métricas que o renderizador de impressos devolve (print.mjs). */
export function avaliarImpresso(piece, lados) {
  const issues = [];
  for (const { side, metricas: m } of lados) {
    if (!m) continue;
    if (m.estouroVertical || m.estouroLateral) issues.push(achado('BLOCKER', 'margens', `${side}: texto não coube na área de corte`, 'Encurtar o texto.', 'texto'));
    const real = (m.corpoMinimo || 0) * (piece.print.scale || 1); // prova em 1:escala → medida real em mm
    if (real && real < 2.4) issues.push(achado('WARNING', 'tipografia', `${side}: corpo mínimo de ${real.toFixed(1)} mm (abaixo de ~7 pt)`, 'Encurtar o texto.', 'texto'));
    const v = (m.textos || []).map(norm).filter((t) => t.length > 3);
    const rep = v.filter((t, i) => v.indexOf(t) !== i || v.some((o, k) => k !== i && o.includes(t) && o !== t));
    if (rep.length) issues.push(achado('BLOCKER', 'hierarquia', `${side}: informação repetida ("${rep[0].slice(0, 40)}")`, 'Remover a repetição.', 'texto'));
  }
  return issues;
}

/** Consolida achados em parecer. Sem BLOCKER = "aprovada no QA" (ainda depende da aprovação humana). */
export function parecer(issues, { checksNotPerformed = [], ia = null, tentativas = [] } = {}) {
  const bloqueios = issues.filter((i) => i.severidade === 'BLOCKER').length;
  const avisos = issues.filter((i) => i.severidade === 'WARNING').length;
  const nota = ia?.nota ?? Math.max(0, 10 - bloqueios * 3 - avisos);
  return {
    status: bloqueios ? 'reprovada_qa' : (ia ? 'aprovada_qa' : 'aprovada_geometria'), avaliadaPorIA: Boolean(ia),
    nota: ia ? Math.round(nota * 10) / 10 : null, issues, criterios: ia?.criterios || null,
    checksNotPerformed, tentativas, requiresHumanReview: true, avaliadoEm: new Date().toISOString(),
  };
}

export const NAO_FEITO_SEM_IA = ['Originalidade e consistência visual por IA de visão (QA por IA desligado ou sem orçamento)', 'Conversão CMYK e gabarito da gráfica', 'Leitura humana no celular, no telão e na prova impressa'];

// ---------- Crítica visual por IA (camada 2) ----------
export const PROMPT_QA = `Você é diretor de arte sênior e revisor de QA visual de uma agência. Avalie a peça (imagem) com rigor profissional.
Critérios (nota de 0 a 10 cada): ${CRITERIOS.map((c) => `${c.id} = ${c.nome}`).join('; ')}.
Regras: aponte só o que vê na imagem; texto borrado, cortado, sobreposto ou fora da margem é BLOCKER; repetição de informação é BLOCKER;
problemas estéticos relevantes são WARNING; ideias de melhoria são SUGGESTION. Nunca aprove por gentileza: a peça ainda passa por aprovação humana.
Para cada achado diga a ação: "texto" (reescrever a copy), "reduzir" (diminuir tipografia/reorganizar) ou "humano" (só a equipe resolve).
Devolva SOMENTE JSON: {"nota": number, "criterios": {"<id>": {"nota": number, "obs": string}}, "issues": [{"severidade": "BLOCKER"|"WARNING"|"SUGGESTION", "criterio": "<id>", "observado": string, "correcao": string, "acao": "texto"|"reduzir"|"humano"}]}`;

export function lerCritica(txt) {
  const j = JSON.parse(String(txt).replace(/^```(?:json)?\s*|\s*```$/g, '').trim());
  const nota = Math.max(0, Math.min(10, Number(j.nota)));
  if (!Number.isFinite(nota)) throw new Error('crítica sem nota');
  const criterios = Object.fromEntries(IDS.map((id) => [id, { nota: Math.max(0, Math.min(10, Number(j.criterios?.[id]?.nota) || 0)), obs: String(j.criterios?.[id]?.obs || '').slice(0, 200) }]));
  const issues = (Array.isArray(j.issues) ? j.issues : []).slice(0, 12).map((i) => achado(
    ['BLOCKER', 'WARNING', 'SUGGESTION'].includes(i.severidade) ? i.severidade : 'WARNING',
    IDS.includes(i.criterio) ? i.criterio : 'composicao', String(i.observado || '').slice(0, 200), String(i.correcao || '').slice(0, 200),
    ['texto', 'reduzir', 'humano'].includes(i.acao) ? i.acao : 'humano'));
  return { nota, criterios, issues };
}
