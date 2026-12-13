import { FONTES } from './estilos.mjs';
import { createHash } from 'node:crypto';
import { resolvePieces } from './catalog.mjs';
import { buildIdentity } from './identity.mjs';
import { resolvePhoto } from './photos.mjs';
import { renderPieceSVG, renderLandingHTML } from './render.mjs';
import { renderLinktreeHTML, renderHotsiteHTML, renderEmailKitHTML, renderAgencyTemplateHTML } from './webTemplates.mjs';
import { renderPrintPieces } from './print.mjs';
import { renderSvgPngs, RETINA } from './raster.mjs';
import { TEASER_FORMATS, renderTeaser } from './teaser.mjs';
import { createZip } from './zip.mjs';
import { sessaoGeometria, avaliarGeometria, avaliarImpresso, parecer, NAO_FEITO_SEM_IA } from './qa.mjs';
import { NAO_FEITO_ARTE } from './qaArte.mjs';

const FOLDER = { web: 'site', social: 'social', projecao: 'projecao', impressos: 'impressos' };
const sha = (d) => createHash('sha256').update(d).digest('hex');

/** Etapa 2: gera o lote selecionado e empacota em ZIP organizado por pastas. */
/**
 * `qa` (opcional): liga o ciclo gerar → avaliar → corrigir → reavaliar nas peças (geometria real no Chromium).
 * { tentativas = 3, sessao } — peças que seguem com BLOCKER saem marcadas "reprovada_qa" (nunca liberadas pelo QA).
 * `input.ajustes[id].escala`: correção manual de tipografia pedida na revisão humana.
 */
export async function buildKit(input = {}, { photoResolver = resolvePhoto, now = () => new Date(), rasterizer = renderSvgPngs, teaserRenderer = renderTeaser, qa = null } = {}) {
  const pieces = resolvePieces(input);
  const identity = buildIdentity(input.identidade ?? input);
  if (input.logoOficial?.uri) identity.logo_oficial = input.logoOficial; // logo enviada pelo cliente, nunca gerada
  if (input.estiloArte && FONTES[input.estiloArte.fonte]) identity.estilo_arte = input.estiloArte; // disposição e letra das artes
  // Textos por peça (Slides PRO → Kit): cada peça pode ter título, subtítulo e chamada próprios.
  const idPara = (p) => {
    const t = input.textos?.[p.id];
    // Texto vazio vindo do kit é decisão da direção (ex.: telão sem subtítulo): não cai no texto genérico da identidade.
    return t ? { ...identity, headlines: { ...identity.headlines, ...Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v === 'string')) } } : identity;
  };
  const photo = await photoResolver({ nicho: identity.nicho });
  const printed = await renderPrintPieces(pieces.filter((p) => p.format === 'print'), idPara, { foto: photo });
  const qaPecas = {};
  const svgs = new Map();
  // Fiscal sem navegador não derruba o kit: as peças saem marcadas "fiscal não executado" (nunca como aprovadas).
  let fiscalErro = null;
  const sessao = qa && pieces.some((p) => p.format === 'svg')
    ? await (qa.sessao || sessaoGeometria)().catch((e) => { fiscalErro = String(e?.message || e).split('\n')[0].slice(0, 160); return null; })
    : null;
  try {
    for (const p of pieces.filter((x) => x.format === 'svg')) {
      const ident = idPara(p);
      const foto = p.id === 'slide-fundo' || p.id === 'screen' || p.transparent ? null : photo;
      const base = Number(input.ajustes?.[p.id]?.escala) || 1;
      const tentativas = [];
      let escala = 1, svg;
      for (let t = 0; ; t++) {
        svg = renderPieceSVG(p, ident, foto, { escala: base * escala });
        if (!sessao) break;
        const issues = avaliarGeometria(p, await sessao.medir(svg, p.width, p.height), ident);
        // Fiscal da arte pronta (qaArte) na mesma página: harmonia, respiro, fontes e texto cortado. Margens já vêm da geometria.
        if (sessao.arte) {
          const arte = await sessao.arte(p);
          for (const a of arte.achados) if (a.criterio !== 'margens') issues.push({ ...a, acao: /ocupa \d+% da largura|encosta em/.test(a.observado) ? 'reduzir' : null, fiscal: 'arte' });
        }
        tentativas.push({ tentativa: t + 1, escala: Math.round(base * escala * 100) / 100, bloqueios: issues.filter((i) => i.severidade === 'BLOCKER').length, avisos: issues.filter((i) => i.severidade === 'WARNING').length });
        const corrigivel = issues.some((i) => i.severidade === 'BLOCKER' && i.acao === 'reduzir');
        if (!corrigivel || t >= (qa.tentativas ?? 3)) { qaPecas[p.id] = parecer(issues, { checksNotPerformed: sessao.arte ? [...NAO_FEITO_SEM_IA, ...NAO_FEITO_ARTE.filter((c) => !/humana/i.test(c))] : NAO_FEITO_SEM_IA, tentativas }); break; }
        escala *= 0.88; // correção automática: tipografia 12% menor e nova avaliação
      }
      if (qa && !sessao) qaPecas[p.id] = { status: 'fiscal_nao_executado', issues: [], erro: fiscalErro, requiresHumanReview: true };
      svgs.set(p.id, svg);
    }
  } finally { await sessao?.fechar(); }
  if (qa) for (const p of pieces.filter((x) => x.format === 'print')) qaPecas[p.id] = parecer(avaliarImpresso(p, printed.get(p.id)), { checksNotPerformed: NAO_FEITO_SEM_IA, tentativas: [{ tentativa: 1, bloqueios: 0 }] });
  const pngs = await rasterizer(pieces.filter((p) => svgs.has(p.id))
    .map((p) => ({ id: p.id, width: p.width, height: p.height, svg: svgs.get(p.id), transparent: Boolean(p.transparent) })));
  const entries = [];
  const items = [];
  const webPriority = { landing: 1, hotsite: 2, linktree: 3, 'agencia-vitrine': 4, 'agencia-portfolio': 5, 'agencia-manifesto': 6 };
  let publishedSite = null;
  for (const p of pieces) {
    const dir = FOLDER[p.category];
    if (p.format === 'print') {
      const arquivos = printed.get(p.id).flatMap(({ side, png, pdf }) => (
        [['png', png], ['pdf', pdf]].map(([format, data]) => {
          const arquivo = `${dir}/${p.id}-${side}.${format}`;
          entries.push({ name: arquivo, data });
          return { arquivo, lado: side, formato: format, sha256: sha(data) };
        })
      ));
      const { pixelWidth, pixelHeight } = printed.get(p.id)[0].geometry;
      items.push({
        id: p.id, arquivo: arquivos[0].arquivo, sha256: arquivos[0].sha256, arquivos,
        corte_final_mm: { largura: p.width, altura: p.height },
        sangria_final_mm: p.print.bleedMm, escala: `1:${p.print.scale}`, dpi: p.print.dpi,
        png_px: { largura: pixelWidth, altura: pixelHeight }, gabarito_provisorio: p.print.provisional,
      });
    } else if (p.id === 'landing' || p.id === 'linktree' || p.id === 'hotsite' || p.id.startsWith('agencia-')) {
      const photoFile = photo ? `foto-base.${photo.mime === 'image/png' ? 'png' : 'jpg'}` : null;
      const html = p.id === 'landing'
        ? renderLandingHTML(identity, { photo, photoFile, whatsapp: input.whatsapp })
        : p.id.startsWith('agencia-')
          ? renderAgencyTemplateHTML(identity, { template: p.id, whatsapp: input.whatsapp })
          : p.id === 'linktree'
            ? renderLinktreeHTML(identity, { photo, photoFile, whatsapp: input.whatsapp })
            : renderHotsiteHTML(identity, { photo, photoFile, whatsapp: input.whatsapp, programacao: input.programacao });
      entries.push({ name: `${dir}/${p.id}/index.html`, data: html });
      if (photo) entries.push({ name: `${dir}/${p.id}/${photoFile}`, data: photo.bytes });
      items.push({ id: p.id, arquivo: `${dir}/${p.id}/index.html`, sha256: sha(html) });
      if (!publishedSite || webPriority[p.id] < webPriority[publishedSite.kind]) {
        publishedSite = { kind: p.id, html, photoFile, photoBytes: photo?.bytes ?? null };
      }
    } else if (p.id === 'email-kit') {
      const { previewHtml, signatureHtml, newsletterHeaderHtml } = renderEmailKitHTML(identity);
      entries.push(
        { name: `${dir}/email-kit/index.html`, data: previewHtml },
        { name: `${dir}/email-kit/assinatura-email.html`, data: signatureHtml },
        { name: `${dir}/email-kit/cabecalho-newsletter.html`, data: newsletterHeaderHtml },
      );
      items.push({
        id: p.id,
        arquivo: `${dir}/email-kit/index.html`,
        arquivos: [`${dir}/email-kit/index.html`, `${dir}/email-kit/assinatura-email.html`, `${dir}/email-kit/cabecalho-newsletter.html`],
        sha256: sha(previewHtml),
      });
    } else {
      const svg = svgs.get(p.id);
      const base = `${dir}/${p.id}-${p.width}x${p.height}`;
      const png = pngs.get(p.id);
      entries.push({ name: `${base}.png`, data: png }, { name: `${base}.svg`, data: svg });
      items.push({ id: p.id, arquivo: `${base}.png`, vetor: `${base}.svg`, largura: p.width, altura: p.height,
        png_px: { largura: p.width * RETINA, altura: p.height * RETINA }, retina: RETINA, sha256: sha(png) });
    }
  }
  entries.push({ name: 'brand/logo.svg', data: identity.logo_svg },
    { name: 'brand/brand-tokens.json', data: JSON.stringify({ marca: identity.marca, ...identity.kit }, null, 2) });
  if (photo) entries.push({ name: `brand/foto-base.${photo.mime === 'image/png' ? 'png' : 'jpg'}`, data: photo.bytes });
  let video = null;
  if (input.teaser) {
    if (!TEASER_FORMATS[input.teaser]) throw new Error('Formato de teaser inválido.');
    const mp4 = await teaserRenderer(input.identidade ?? input, input.teaser);
    const arquivo = `video/teaser-60s-${input.teaser.replace(':', 'x')}.mp4`;
    entries.push({ name: arquivo, data: mp4 });
    video = { arquivo, formato: input.teaser, duracao_s: 60, sha256: sha(mp4) };
  }
  const manifest = {
    gerado_em: now().toISOString(),
    marca: identity.marca,
    pecas: items,
    video,
    pastas: ['site', 'social', 'projecao', 'impressos', 'video', 'brand'],
    foto: photo ? { fonte: photo.source, credito: photo.credit } : { fonte: 'nenhuma (fundo gráfico)' },
    contraste: identity.contraste,
    ...(qa ? { qa: qaPecas } : {}),
    avisos: identity.avisos,
    observacoes: [
      'Peças digitais em PNG Retina (2×, renderizado via Playwright) com SVG vetorial ao lado; homologação visual humana pendente.',
      'Todo texto vem do briefing informado; nenhum nome, data ou QR Code é gerado por IA.',
      'Impressos em RGB: PNG com sangria e PDF com sangria e marcas de corte. Confirme gabarito, perfil ICC e prova visual com a gráfica.',
    ],
  };
  for (const e of input.extras || []) entries.push(e); // ex.: apresentação, especificações e guia de identidade
  entries.push({ name: 'manifesto.json', data: JSON.stringify(manifest, null, 2) });
  return { zip: createZip(entries), manifest, identity, publishedSite, entries };
}
