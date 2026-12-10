import { escapeXML } from '../engine.mjs';
import { CONSTITUTION_CSS, CONSTITUTION_JS, constitutionShell } from '../engine/design-constitution.mjs';
import { ajustarTexto, semRepeticao, cortarEmPalavra, tirarRepetido } from '../slides-pro/texto.mjs';
import { FONTES, PECAS_COM_LAYOUT } from './estilos.mjs';

const px = (n) => Math.round(n * 100) / 100;

function wrap(text, maxChars, maxLines) {
  const lines = [''];
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    const i = lines.length - 1;
    if (lines[i] && (lines[i] + ' ' + w).length > maxChars) lines.push(w);
    else lines[i] = (lines[i] + ' ' + w).trim();
  }
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = cortarEmPalavra(lines[maxLines - 1] + ' …', maxChars); }
  return lines;
}
const par = (y) => (y < 0.33 ? 'xMidYMin slice' : y > 0.66 ? 'xMidYMax slice' : 'xMidYMid slice');
const photoUri = (photo) => (photo ? `data:${photo.mime};base64,${photo.bytes.toString('base64')}` : null);

/**
 * Peça estática em SVG, determinística: todo texto vem do briefing, nunca de imagem gerada.
 * `ajuste.escala` (< 1) é a correção do ciclo de QA: reduz a tipografia quando a avaliação acusa colisão ou estouro.
 */
export function renderPieceSVG(piece, identity, photo = null, ajuste = {}) {
  const { width: W, height: H } = piece;
  const c = identity.kit.colors;
  const font = identity.kit.typography.display;
  const s = piece.safe || { t: 0.05, r: 0.05, b: 0.05, l: 0.05 };
  const x0 = W * s.l, x1 = W * (1 - s.r), y0 = H * s.t, y1 = H * (1 - s.b);
  const cw = x1 - x0;
  const uri = photoUri(photo);
  // Foto visível no alto e degradê denso só onde fica o texto (feed e story); WhatsApp/demais mantêm véu uniforme.
  const ovStops = (piece.id === 'feed' || piece.id === 'story' || piece.id === 'whatsapp')
    ? `<stop offset="0" stop-color="${c.bg}" stop-opacity=".08"/><stop offset=".38" stop-color="${c.bg}" stop-opacity=".12"/><stop offset=".62" stop-color="${c.bg}" stop-opacity=".86"/><stop offset="1" stop-color="${c.bg}" stop-opacity=".97"/>`
    : `<stop offset="0" stop-color="${c.bg}" stop-opacity=".35"/><stop offset=".55" stop-color="${c.bg}" stop-opacity=".78"/><stop offset="1" stop-color="${c.bg}" stop-opacity=".94"/>`;
  const bg = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.bg}"/><stop offset="1" stop-color="${c.surface}"/></linearGradient>
<linearGradient id="ov" x1="0" y1="0" x2="0" y2="1">${ovStops}</linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle cx="${px(W * 0.85)}" cy="${px(H * 0.12)}" r="${px(Math.min(W, H) * 0.42)}" fill="${c.primary}" opacity=".16"/>
<circle cx="${px(W * 0.1)}" cy="${px(H * 0.95)}" r="${px(Math.min(W, H) * 0.3)}" fill="${c.accent}" opacity=".1"/>
${uri ? `<image href="${uri}" width="${W}" height="${H}" preserveAspectRatio="${par(identity.focal.hero.y)}"/><rect width="${W}" height="${H}" fill="url(#ov)"/>` : ''}`;
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeXML(piece.name + ' — ' + identity.marca)}">`;

  if (piece.id === 'slide-fundo') return `${head}${bg}</svg>\n`; // fundo limpo, sem texto

  if (piece.id === 'lower-third') {
    const barX = Math.round(W * s.l);
    const barW = Math.round(W * 0.48);
    const barH = 164;
    const barY = Math.round(H * (1 - s.b) - barH);
    const ev = [identity.evento.data, identity.evento.local].filter(Boolean).join('  •  ');
    const titleText = wrap(identity.headlines.hero, 32, 1)[0];
    const subText = wrap(ev || identity.headlines.subtitulo, 46, 1)[0];
    return `${head}<defs><linearGradient id="ltbg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.bg}" stop-opacity=".95"/><stop offset="1" stop-color="${c.surface}" stop-opacity=".9"/></linearGradient></defs>
<rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="18" fill="url(#ltbg)" stroke="${c.primary}" stroke-opacity=".45" stroke-width="2"/>
<rect x="${barX}" y="${barY}" width="14" height="${barH}" rx="7" fill="${c.primary}"/>
<rect x="${barX + 40}" y="${barY + 24}" width="180" height="28" rx="14" fill="${c.primary}"/>
<text x="${barX + 130}" y="${barY + 43}" text-anchor="middle" font-family="${escapeXML(font)}" font-weight="800" font-size="16" letter-spacing="2" fill="${c.onPrimary}">${escapeXML(identity.marca.toUpperCase().slice(0, 14))}</text>
<text x="${barX + 40}" y="${barY + 100}" font-family="${escapeXML(font)}" font-weight="${identity.kit.typography.weightDisplay}" font-size="40" fill="${c.text}">${escapeXML(titleText)}</text>
<text x="${barX + 40}" y="${barY + 138}" font-family="${escapeXML(font)}" font-weight="600" font-size="24" fill="${c.muted}">${escapeXML(subText)}</text>
</svg>\n`;
  }

  if (piece.id === 'welcome-countdown') {
    const cx = Math.round(W / 2);
    const ev = [identity.evento.data, identity.evento.local].filter(Boolean).join('  •  ');
    const titleLines = wrap(identity.headlines.hero, 28, 2);
    const titleSvg = titleLines.map((l, i) => `<text x="${cx}" y="${Math.round(y0 + 185 + i * 74)}" text-anchor="middle" font-family="${escapeXML(font)}" font-weight="${identity.kit.typography.weightDisplay}" font-size="64" fill="${c.text}">${escapeXML(l)}</text>`).join('');
    const boxW = 460, boxH = 190, boxX = cx - boxW / 2, boxY = Math.round(y0 + 340);
    return `${head}${bg}
<rect x="${cx - 190}" y="${Math.round(y0 + 24)}" width="380" height="44" rx="22" fill="${c.surface}" stroke="${c.primary}" stroke-width="2"/>
<text x="${cx}" y="${Math.round(y0 + 53)}" text-anchor="middle" font-family="${escapeXML(font)}" font-weight="800" font-size="22" letter-spacing="4" fill="${c.accent}">SEJA BEM-VINDO · ${escapeXML(identity.marca.toUpperCase().slice(0, 16))}</text>
${titleSvg}
<rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="28" fill="${c.surface}" fill-opacity=".92" stroke="${c.primary}" stroke-width="3"/>
<text x="${cx}" y="${boxY + 52}" text-anchor="middle" font-family="${escapeXML(font)}" font-weight="700" font-size="20" letter-spacing="4" fill="${c.accent}">COMEÇAMOS EM BREVE</text>
<text x="${cx}" y="${boxY + 148}" text-anchor="middle" font-family="${escapeXML(font)}" font-weight="800" font-size="96" letter-spacing="6" fill="${c.text}">05:00</text>
<text x="${cx}" y="${Math.round(y1 - 36)}" text-anchor="middle" font-family="${escapeXML(font)}" font-weight="600" font-size="28" fill="${c.muted}">${escapeXML(cortarEmPalavra(ev || identity.headlines.subtitulo, 64))}</text>
</svg>\n`;
  }

  // Regras permanentes: sem repetição na peça, palavras inteiras, nada cortado no meio, tudo dentro da área segura.
  const est = identity.estilo_arte || null;
  const fonteArte = est ? FONTES[est.fonte] : null;
  const fTitulo = fonteArte?.familia || font;
  const fTexto = fonteArte ? FONTES.inter.familia : font;
  const peso = est?.peso || identity.kit.typography.weightDisplay;
  let layout = est && PECAS_COM_LAYOUT.includes(piece.id) ? est.layout : 'classico';
  if (!uri && (layout === 'faixa' || layout === 'moldura')) layout = 'editorial'; // sem foto, a composição é tipográfica
  if (layout === 'vazada' && !(photo?.recorte && PECAS_COM_LAYOUT.includes(piece.id))) layout = uri ? 'moldura' : 'editorial'; // sem recorte, a foto vazada vira Moldura
  const centro = layout === 'moldura';
  const k = Math.max(0.5, Math.min(1, Number(ajuste.escala) || 1));
  const wide = W / H > 1.3;
  const baseMax = Math.round(Math.min(cw / (wide ? 14 : 9.5), H / (wide ? 9 : 14)) * k);
  const evBruto = [identity.evento.data, tirarRepetido(identity.evento.local, [identity.marca])].filter(Boolean).join('  •  ');
  const [heroBruto, subTxt, evTxt] = semRepeticao([identity.headlines.hero, piece.id === 'slide-capa' ? '' : identity.headlines.subtitulo, evBruto]);
  const heroTxt = est?.caixaAlta ? String(heroBruto || '').toLocaleUpperCase('pt-BR') : heroBruto;
  const temCta = (piece.id === 'banner' || piece.id === 'whatsapp' || piece.id === 'feed') && identity.headlines.cta_principal;

  // Onde ficam foto e texto em cada disposição (frações da altura variam com a proporção da peça).
  const razao = H / W;
  const corteFaixa = H * (razao < 1.1 ? 0.5 : razao < 1.5 ? 0.54 : 0.52);
  const fotoBaixo = layout === 'editorial' && Boolean(uri); // editorial com foto: texto no alto, foto no meio, dados embaixo

  // Monta o bloco de texto para um corpo máximo; reduz até caber na zona da disposição.
  const montar = (sizeMax) => {
    const T = ajustarTexto(heroTxt, { largura: cw, max: layout === 'editorial' && !uri ? Math.round(sizeMax * 1.3) : sizeMax, min: Math.round(sizeMax * 0.55), maxLinhas: wide ? 3 : 4, bold: true, fator: (fonteArte?.fator || 1.06) * (est?.caixaAlta ? 1.12 : 1) });
    const size = T.corpo, lh = size * (fTitulo.includes('Playfair') ? 1.1 : 1.15), blockH = T.linhas.length * lh;
    const subMax = Math.round(sizeMax * 0.38);
    const S = ajustarTexto(subTxt, { largura: cw, max: subMax, min: Math.max(14, Math.round(subMax * 0.7)), maxLinhas: 3 });
    const subH = S.linhas.length ? S.corpo * 1.4 + (S.linhas.length - 1) * S.corpo * 1.35 + S.corpo * 0.3 : 0;
    const evMax = Math.round(sizeMax * 0.34);
    const E = ajustarTexto(evTxt, { largura: cw, max: evMax, min: Math.max(14, Math.round(evMax * 0.75)), maxLinhas: 2, bold: true });
    const evTopo = E.linhas.length ? y1 - E.corpo * 0.2 - (E.linhas.length - 1) * E.corpo * 1.25 - E.corpo : y1;
    const bh = sizeMax * 0.9, bw = Math.min(cw, sizeMax * 9);
    const by = (E.linhas.length ? evTopo - E.corpo * 0.6 : y1) - bh;
    const topoMarca = y0 + sizeMax * 0.9; // abaixo da marca
    const fundoTexto = (temCta ? by : E.linhas.length ? evTopo : y1) - sizeMax * 0.4;
    const extra = layout === 'editorial' ? size * 0.55 : 0; // filete entre título e apoio
    const stack = blockH + subH + extra;
    let topo = topoMarca, base = fundoTexto;
    if (layout === 'faixa') topo = Math.max(topoMarca, corteFaixa + sizeMax * 0.55);
    if (layout === 'moldura') topo = Math.max(topoMarca, H * (razao < 1.1 ? 0.46 : 0.52));
    return { sizeMax, T, size, lh, blockH, S, subH, E, evTopo, bh, bw, by, topo, base, stack, extra };
  };
  let m = montar(baseMax);
  for (let corpo = baseMax; corpo > baseMax * 0.6 && m.stack > m.base - m.topo; corpo -= Math.max(1, Math.round(baseMax * 0.04))) m = montar(corpo);
  const { sizeMax, T, size, lh, blockH, S, E, evTopo, bh, bw, by, topo, base, stack, extra } = m;

  const ancorado = PECAS_COM_LAYOUT.includes(piece.id);
  const ty = layout === 'faixa' || layout === 'moldura' ? topo + Math.max(0, (base - topo - stack) / 2)
    : layout === 'editorial' ? (uri ? topo + size * 0.1 : topo + Math.max(0, (base - topo - stack) * 0.42))
      : ancorado ? Math.max(topo, base - stack) // texto ancorado embaixo, sobre o degradê; foto livre no alto
        : Math.max(topo, topo + (base - topo - stack) / 2);

  const tx = centro ? W / 2 : x0, anc = centro ? ' text-anchor="middle"' : '';
  const evento = E.linhas.map((l, i) => `<text x="${px(tx)}"${anc} y="${px(evTopo + E.corpo + i * E.corpo * 1.25)}" font-family="${escapeXML(fTexto)}" font-weight="700" font-size="${E.corpo}" fill="${c.text}">${escapeXML(l)}</text>`).join('');
  const bx = centro ? (W - bw) / 2 : x0;
  const C = temCta ? ajustarTexto(identity.headlines.cta_principal, { largura: bw - bh, max: Math.round(sizeMax * 0.36), min: Math.max(14, Math.round(sizeMax * 0.26)), maxLinhas: 1, bold: true }) : null;
  const cta = temCta
    ? `<rect x="${px(bx)}" y="${px(by)}" width="${px(bw)}" height="${px(bh)}" rx="${px(layout === 'editorial' ? 6 : bh / 2)}" fill="${c.primary}"/><text x="${px(bx + bw / 2)}" y="${px(by + bh / 2 + C.corpo * 0.36)}" text-anchor="middle" font-family="${escapeXML(fTexto)}" font-weight="800" font-size="${C.corpo}" fill="${c.onPrimary}">${escapeXML(C.linhas[0] || '')}</text>`
    : '';
  const sub = S.linhas.map((l, i) => `<text x="${px(tx)}"${anc} y="${px(ty + blockH + extra + S.corpo * 1.4 + i * S.corpo * 1.35)}" font-family="${escapeXML(fTexto)}" font-size="${S.corpo}" fill="${c.muted}">${escapeXML(l)}</text>`).join('');
  const title = T.linhas.map((l, i) => `<text x="${px(tx)}"${anc} y="${px(ty + size + i * lh)}" font-family="${escapeXML(fTitulo)}" font-weight="${peso}" font-size="${size}" fill="${c.text}">${escapeXML(l)}</text>`).join('');
  const filete = (x, y, w) => `<rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${Math.max(4, Math.round(size * 0.08))}" fill="${c.accent}"/>`;
  const rule = layout === 'editorial' ? filete(x0, ty + blockH + size * 0.28, size * 1.8)
    : centro ? filete(W / 2 - size * 0.8, ty - size * 0.15, size * 1.6) : filete(x0, ty - size * 0.2, size * 1.6);

  const lg = identity.logo_oficial; // logo oficial do cliente (como enviada) no lugar do nome em texto
  const deitadaLogo = lg && lg.w / lg.h > 2.2; // assinatura com o nome ao lado: precisa de mais corpo para ser lida
  const marcaH = Math.round(baseMax * (deitadaLogo ? 0.85 : 0.6));
  const marca = lg
    ? (() => { const w = Math.min(Math.round(marcaH * (lg.w / lg.h)), Math.round(cw * (deitadaLogo ? 0.75 : 0.5))); return `<image href="${lg.uri}" x="${px(centro ? (W - w) / 2 : x0)}" y="${px(y0)}" width="${w}" height="${marcaH}" preserveAspectRatio="${centro ? 'xMidYMid' : 'xMinYMid'} meet"/>`; })()
    : `<text x="${px(tx)}"${anc} y="${px(y0 + baseMax * 0.32)}" font-family="${escapeXML(fTexto)}" font-weight="800" font-size="${Math.round(baseMax * 0.32 * (identity.marca.length > 24 ? 0.82 : 1))}" letter-spacing="4" fill="${c.accent}" stroke="${c.bg}" stroke-opacity=".55" stroke-width="${Math.max(3, Math.round(baseMax * 0.05))}" paint-order="stroke" stroke-linejoin="round">${escapeXML(cortarEmPalavra(identity.marca.toUpperCase(), 34))}</text>`;

  // Fundo próprio de cada disposição ('classico' mantém o fundo comum com a foto cheia).
  const liso = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.bg}"/><stop offset="1" stop-color="${c.surface}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#bg)"/>`;
  const foto = (x, y, w, h, extraAttr = '') => `<image href="${uri}" x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" preserveAspectRatio="${par(identity.focal.hero.y)}"${extraAttr}/>`;
  let fundo = bg;
  if (layout === 'vazada') {
    // Pessoas recortadas, em relevo (brilho + sombra + borda clara) e flutuando; a palavra-título vazada fica ATRÁS delas.
    const R = photo.recorte, ratio = R.w / R.h, cheio = razao >= 1.5, visivel = cheio ? 1 : 0.6;
    const areaT = y0 + baseMax * 0.95, areaB = Math.max(areaT + H * 0.25, ty - sizeMax * 0.18), areaH = areaB - areaT;
    let fh = areaH / visivel, fw = fh * ratio;
    if (fw > cw * 1.05) { fw = cw * 1.05; fh = fw / ratio; }
    const fx = (W - fw) / 2, fy = areaB - fh * visivel;
    const palavra = String(heroBruto || '').split(/\s+/).filter((w) => w.length > 3).sort((a, b) => b.length - a.length)[0] || String(heroBruto || '').split(/\s+/)[0] || '';
    const palavraTxt = est?.caixaAlta ? palavra.toLocaleUpperCase('pt-BR') : palavra;
    const fs = Math.min(areaH * 0.5, (W * 1.0) / Math.max(3, palavraTxt.length * 0.56 * (fonteArte?.fator || 1.1)));
    const rec = `data:image/png;base64,${photo.recorte.bytes.toString('base64')}`;
    const g = Math.round(W * 0.022), sd = Math.round(W * 0.016), dy = Math.round(H * 0.012);
    fundo = `<defs><radialGradient id="vz" cx="50%" cy="46%" r="62%"><stop offset="0" stop-color="${c.primary}" stop-opacity=".5"/><stop offset="1" stop-color="${c.primary}" stop-opacity="0"/></radialGradient>
<filter id="rel" filterUnits="userSpaceOnUse" x="0" y="${px(areaT - H * 0.05)}" width="${W}" height="${px(areaH + H * 0.12)}" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="${g}" result="b1"/><feFlood flood-color="${c.primary}" flood-opacity=".28"/><feComposite in2="b1" operator="in" result="glow"/><feGaussianBlur in="SourceAlpha" stdDeviation="${sd}" result="b2"/><feOffset in="b2" dy="${dy}" result="o2"/><feFlood flood-color="#000" flood-opacity=".6"/><feComposite in2="o2" operator="in" result="sombra"/><feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="d"/><feComposite in="d" in2="SourceAlpha" operator="out" result="borda"/><feFlood flood-color="#fff" flood-opacity=".8"/><feComposite in2="borda" operator="in" result="rim"/><feMerge><feMergeNode in="glow"/><feMergeNode in="sombra"/><feMergeNode in="SourceGraphic"/><feMergeNode in="rim"/></feMerge></filter>
<linearGradient id="vzm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="${cheio ? 1 : 0.8}" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
<mask id="vzk" maskUnits="userSpaceOnUse" x="0" y="${px(areaT)}" width="${W}" height="${px(areaH)}"><rect x="0" y="${px(areaT)}" width="${W}" height="${px(areaH)}" fill="url(#vzm)"/></mask></defs>
<rect width="${W}" height="${H}" fill="${c.bg}"/><rect width="${W}" height="${H}" fill="url(#vz)"/>
<text x="${px(W / 2)}" y="${px(areaT + areaH * 0.42)}" text-anchor="middle" font-family="${escapeXML(fTitulo)}" font-weight="800" font-size="${px(fs)}" fill="${c.text}" fill-opacity=".08" stroke="${c.accent}" stroke-opacity=".55" stroke-width="${Math.max(2, Math.round(W * 0.003))}">${escapeXML(palavraTxt)}</text>
<ellipse cx="${px(W / 2)}" cy="${px(areaB)}" rx="${px(fw * 0.36)}" ry="${px(H * 0.014)}" fill="#000" opacity=".5" filter="url(#sombraChao)"/>
<g mask="url(#vzk)"><image href="${rec}" x="${px(fx)}" y="${px(fy)}" width="${px(fw)}" height="${px(fh)}" preserveAspectRatio="xMidYMid meet" filter="url(#rel)"/></g>
<defs><filter id="sombraChao" x="-30%" y="-300%" width="160%" height="700%"><feGaussianBlur stdDeviation="${Math.round(W * 0.012)}"/></filter></defs>`;
  } else if (layout === 'faixa') {
    fundo = `${liso}${foto(0, 0, W, corteFaixa)}<rect y="${px(corteFaixa)}" width="${W}" height="${px(H - corteFaixa)}" fill="${c.bg}"/><rect y="${px(corteFaixa)}" width="${W}" height="${Math.max(8, Math.round(H * 0.008))}" fill="${c.primary}"/>`;
  } else if (layout === 'moldura') {
    const fy = y0 + baseMax * 0.75, fh = Math.max(H * 0.2, ty - sizeMax * 0.55 - fy), r = Math.round(W * 0.028);
    fundo = `${liso}<defs><clipPath id="jan"><rect x="${px(x0)}" y="${px(fy)}" width="${px(cw)}" height="${px(fh)}" rx="${r}"/></clipPath></defs>${foto(x0, fy, cw, fh, ' clip-path="url(#jan)"')}<rect x="${px(x0)}" y="${px(fy)}" width="${px(cw)}" height="${px(fh)}" rx="${r}" fill="none" stroke="${c.accent}" stroke-width="${Math.max(3, Math.round(W * 0.004))}"/>`;
  } else if (fotoBaixo) {
    const fy = ty + stack + sizeMax * 0.35, fim = (temCta ? by : evTopo) - sizeMax * 0.35;
    fundo = fim - fy > H * 0.16 ? `${liso}${foto(0, fy, W, fim - fy)}` : bg; // texto longo demais para dividir: volta à foto cheia
  } else if (layout === 'editorial') {
    const r = Math.min(W, H) * 0.46;
    fundo = `${liso}<circle cx="${px(W * 0.92)}" cy="${px(H * 0.14)}" r="${px(r)}" fill="none" stroke="${c.accent}" stroke-opacity=".22" stroke-width="${Math.max(3, Math.round(W * 0.004))}"/><circle cx="${px(W * 0.92)}" cy="${px(H * 0.14)}" r="${px(r * 0.7)}" fill="${c.primary}" opacity=".12"/>`;
  }
  return `${head}${fundo}${marca}${rule}${title}${sub}${cta}${evento}</svg>\n`;
}

const ICONS = [
  '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  '<path d="M4 18V9M10 18V5M16 18v-7M21 18H3"/>',
];
const icon = (i, color) => `<svg class="ic" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[i % ICONS.length]}</svg>`;

/** Landing Page: foto no hero (se houver), ícones SVG, CTA final e animações de scroll (?static=true as desliga). */
export function renderLandingHTML(identity, { photo = null, photoFile = null, whatsapp = '' } = {}) {
  const c = identity.kit.colors, t = identity.kit.typography, e = escapeXML;
  const wa = /^\d{10,15}$/.test(String(whatsapp)) ? `https://wa.me/${whatsapp}` : '#contato';
  const heroBg = photoFile
    ? `linear-gradient(180deg,${c.bg}99,${c.bg}f2),url('${photoFile}') center ${Math.round(identity.focal.hero.y * 100)}%/cover`
    : `linear-gradient(135deg,${c.bg},${c.surface})`;
  const cards = identity.beneficios.map((b, i) => `<article class="card rv lp-card" data-reveal>${icon(i, c.accent)}<h3>${e(b)}</h3></article>`).join('');
  const credit = photo?.credit ? `<p class="credit">Foto: ${e(photo.credit)}</p>` : '';
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(identity.marca)}</title>
<style>
:root{
  --bg:${c.bg};--surface:${c.surface};--primary:${c.primary};--accent:${c.accent};--text:${c.text};--muted:${c.muted};--onp:${c.onPrimary};
  --color-primary:${c.primary};--color-background-main:${c.bg};--color-text-primary:${c.text};--color-text-muted:${c.muted};
}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:${t.body};line-height:1.55}
h1,h2,h3{font-family:${t.display};font-weight:${t.weightDisplay};letter-spacing:${t.tracking};margin:0}
.wrap{max-width:${identity.kit.spacing.containerMax};margin:0 auto;padding:0 24px}
.hero{min-height:88vh;display:flex;align-items:center;background:${heroBg}}
.hero h1{font-size:clamp(2.2rem,6vw,4.4rem);line-height:1.05;max-width:16ch}.hero p{color:var(--muted);font-size:1.2rem;max-width:44ch}
.btn{display:inline-block;background:var(--primary);color:var(--onp);padding:16px 30px;border-radius:999px;font-weight:800;text-decoration:none}
section.s{padding:${identity.kit.spacing.sectionY} 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin-top:32px}
.card{background:var(--surface);border-radius:${identity.kit.spacing.cardRadius};padding:28px}.card h3{font-size:1.1rem;margin-top:14px}
.cta{background:linear-gradient(135deg,var(--primary),var(--accent));color:var(--onp);text-align:center;padding:96px 24px}
.cta h2{font-size:clamp(1.8rem,4.5vw,3rem);max-width:20ch;margin:0 auto 28px}.cta .btn{background:var(--bg);color:var(--text)}
.credit{color:var(--muted);font-size:.75rem;text-align:center;padding:16px}
.anim .rv{opacity:0;transform:translateY(24px);transition:opacity .7s ease,transform .7s ease}.anim .rv.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){.anim .rv{opacity:1;transform:none;transition:none}}
${CONSTITUTION_CSS}
</style></head><body class="landing">
${constitutionShell({ cta: identity.headlines.cta_principal, whatsapp })}
<header class="lp-header">
  <div class="wrap" style="display:flex;justify-content:space-between;align-items:center">
    <div style="height:36px;display:flex;align-items:center">${identity.logo_svg}</div>
    <a class="btn" style="padding:10px 22px;font-size:.9rem" href="${wa}">${e(identity.headlines.cta_principal)}</a>
  </div>
</header>
<header class="hero"><div class="wrap rv lp-hero-copy"><div style="width:220px;margin-bottom:28px">${identity.logo_svg}</div>
<h1 data-reveal>${e(identity.headlines.hero)}</h1><p data-reveal>${e(identity.headlines.subtitulo)}</p><p data-reveal><a class="btn cta" href="${wa}">${e(identity.headlines.cta_principal)}</a></p></div></header>
<section class="s lp-features"><div class="wrap"><h2 class="rv" data-reveal>Por que escolher ${e(identity.marca)}</h2><div class="grid">${cards}</div></div></section>
<section class="cta lp-cta-band" id="contato"><h2 class="rv" data-reveal>Vamos conversar sobre o seu projeto?</h2><a class="btn rv cta" data-reveal href="${wa}">${e(identity.headlines.cta_principal)}</a></section>
${credit}
<script>
${CONSTITUTION_JS}
(function(){var q=new URLSearchParams(location.search);if(q.get('static')==='true')return;
var d=document.documentElement;d.classList.add('anim');
if(!('IntersectionObserver' in window)){d.classList.remove('anim');return}
var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}})},{threshold:.15});
document.querySelectorAll('.rv').forEach(function(n){io.observe(n)});})();
</script></body></html>
`;
}
