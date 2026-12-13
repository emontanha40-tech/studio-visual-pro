import { crc32 } from 'node:zlib';
import { escapeXML } from '../engine.mjs';
import { semRepeticao, tirarRepetido } from '../slides-pro/texto.mjs';
import { FONTES } from './estilos.mjs';
import { fontCss } from './raster.mjs';

export function printGeometry(piece) {
  const { scale, dpi, bleedMm } = piece.print;
  const width = piece.width / scale;
  const height = piece.height / scale;
  const bleed = bleedMm / scale;
  const artWidth = width + 2 * bleed;
  const artHeight = height + 2 * bleed;
  const pixels = (mm) => Math.round(mm * dpi / 25.4);
  return { width, height, bleed, artWidth, artHeight, pixelWidth: pixels(artWidth), pixelHeight: pixels(artHeight) };
}

function withPngDensity(png, dpi) {
  const chunks = [png.subarray(0, 8)];
  const density = Buffer.alloc(21);
  density.writeUInt32BE(9);
  density.write('pHYs', 4);
  const ppm = Math.round(dpi / 0.0254);
  density.writeUInt32BE(ppm, 8);
  density.writeUInt32BE(ppm, 12);
  density[16] = 1;
  density.writeUInt32BE(crc32(density.subarray(4, 17)), 17);
  for (let offset = 8; offset < png.length;) {
    const end = offset + png.readUInt32BE(offset) + 12;
    const type = png.toString('ascii', offset + 4, offset + 8);
    if (type !== 'pHYs') chunks.push(png.subarray(offset, end));
    if (type === 'IHDR') chunks.push(density);
    offset = end;
  }
  return Buffer.concat(chunks);
}

const FRASE_FORM = { prayer: 'Escreva o seu pedido. Vamos orar por você.', decision: 'Marque o que fala com você hoje.' };
const DECISOES = ['Quero entregar minha vida a Jesus', 'Quero estudar a Bíblia', 'Quero ser batizado(a)', 'Quero receber uma visita'];

// Mesma identidade das artes de rede social: foto, letra e cores do kit. A foto sangra; o texto fica dentro do corte.
function layout(piece, identity, side, g, foto, fontes) {
  const form = piece.id === 'prayer' || piece.id === 'decision';
  const back = side === 'verso';
  const { width, height, bleed, artWidth, artHeight } = g;
  const margin = Math.min(width, height) * 0.09;
  const unit = Math.min(width, height);
  const { colors: c, typography: t } = identity.kit;
  const estilo = identity.estilo_arte;
  const familia = (estilo && FONTES[estilo.fonte]?.familia) || t.display;
  const peso = estilo?.peso || t.weightDisplay;
  const caixa = estilo?.caixaAlta ? 'uppercase' : 'none';
  const deitada = width > height * 1.25;
  const title0 = form ? piece.name : back ? identity.marca : identity.headlines.hero;
  const detail0 = !form && (back || !piece.print.provisional) ? identity.headlines.subtitulo : '';
  // O local não repete a marca que já aparece na peça ("Igreja X — Rua Y" → "Rua Y").
  const event0 = piece.id === 'invitation' ? [identity.evento.data, tirarRepetido(identity.evento.local, [identity.marca])].filter(Boolean).join(' · ') : '';
  // Regra permanente: a mesma informação (data, local, subtítulo) nunca aparece duas vezes na peça.
  const [title, detail, event] = semRepeticao([title0, detail0, event0]);
  const logo = identity.logo_oficial;
  const marca = !back || form ? (logo ? `<img class="brand" src="${logo.uri}" alt="${escapeXML(identity.marca)}" style="height:${unit * .1}px;width:auto;align-self:flex-start">` : `<p class="brand">${escapeXML(identity.marca)}</p>`) : '';
  const imagem = (x, y, w, h) => (foto ? `<image href="data:${foto.mime};base64,${foto.bytes.toString('base64')}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>` : '');
  const veu = (id, x1, y1, x2, y2, paradas) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${paradas.map(([o, op]) => `<stop offset="${o}" stop-color="${c.bg}" stop-opacity="${op}"/>`).join('')}</linearGradient>`;

  const faixa = height * (deitada ? .27 : .3); // faixa de identidade dos formulários
  const topo = bleed + faixa;
  const base = `<style>${fontes}
    * { box-sizing:border-box } html,body { margin:0; overflow:hidden }
    svg { display:block } .art { position:relative; width:100%; height:100%; padding:${margin}px; display:flex;
    flex-direction:column; gap:${unit * .035}px; font-family:'Inter',Arial,sans-serif; overflow-wrap:normal; word-break:normal; hyphens:manual; }
    h1,p { max-width:100% } p,h1 { margin:0 }
    h1 { font-family:${familia}; font-weight:${peso}; text-transform:${caixa}; line-height:1.06; text-wrap:balance }
    .brand { font-weight:700; letter-spacing:.16em; text-transform:uppercase } p,.line,.item { font-size:${unit * .042}px; line-height:1.3 }`;

  if (form) {
    const fields = piece.id === 'decision' ? ['Nome', 'Endereço', 'Telefone', 'E-mail', 'Fui convidado(a) por'] : ['Nome (opcional)', 'Pedido de oração', '', '', '', ''];
    const itens = piece.id === 'decision' ? `<div class="itens">${DECISOES.map((d) => `<div class="item"><i></i>${escapeXML(d)}</div>`).join('')}</div>` : '';
    const body = `${base}
    .art { color:#1b1f24; padding-top:${faixa + margin * (deitada ? .4 : .8)}px; ${deitada ? `padding-bottom:${margin * .4}px; gap:${unit * .016}px;` : ''} }
    .topo { position:absolute; left:${margin}px; right:${margin}px; top:0; height:${faixa}px; display:flex; flex-direction:column; justify-content:flex-end; gap:${unit * .02}px; padding-bottom:${margin * (deitada ? .4 : .8)}px; color:#fff }
    h1 { font-size:${Math.min(unit * .095, height * .09)}px } .brand { font-size:${unit * .032}px }
    .intro { font-weight:600 }
    .line { border-bottom:0.25px solid #8a8f96; flex:1; max-height:${unit * (deitada ? .1 : .14)}px; min-height:${unit * (deitada ? .07 : .09)}px; display:flex; align-items:flex-end; padding-bottom:${unit * .012}px; color:#4a5058 }
    .campos { display:grid; grid-template-columns:1fr 1fr; column-gap:${unit * .04}px; flex:1; align-content:end }
    .campos .line { flex:none; height:${unit * (deitada ? .075 : .1)}px; min-height:0 }
    .campos .line:nth-child(1), .campos .line:nth-child(2), .campos .line:nth-child(5) { grid-column:1 / -1 }
    .itens { display:grid; grid-template-columns:${deitada ? '1fr 1fr' : '1fr'}; gap:${unit * .025}px ${unit * .04}px; padding-top:${unit * .015}px }
    .item { display:flex; align-items:center; gap:${unit * .025}px; font-size:${unit * (deitada ? .038 : .042)}px }
    .item i { flex:none; width:${unit * .045}px; height:${unit * .045}px; border:0.35px solid #55606b; border-radius:${unit * .008}px }
    </style>`;
    const art = `<defs>${veu(`v-${piece.id}`, 0, 0, 0, 1, [[0, .45], [1, .96]])}</defs>
    <rect width="${artWidth}" height="${artHeight}" fill="#fff"/>
    <rect width="${artWidth}" height="${topo}" fill="${c.bg}"/>${imagem(0, 0, artWidth, topo)}
    <rect width="${artWidth}" height="${topo}" fill="url(#v-${piece.id})"/>
    <rect x="0" y="${topo}" width="${artWidth}" height="${unit * .016}" fill="${c.primary}"/>
    <foreignObject x="${bleed}" y="${bleed}" width="${width}" height="${height}">
      <div xmlns="http://www.w3.org/1999/xhtml" class="art"><div class="topo">${marca}<h1>${escapeXML(title)}</h1></div>
        <p class="intro">${escapeXML(FRASE_FORM[piece.id])}</p>${piece.id === 'decision'
          // Cartão de apelo: primeiro a decisão, depois os dados para o acompanhamento (modelo base de evangelismo).
          ? `${itens}<div class="campos">${fields.map((label) => `<div class="line">${escapeXML(label)}</div>`).join('')}</div>`
          : fields.map((label) => `<div class="line">${escapeXML(label)}</div>`).join('')}
      </div>
    </foreignObject>`;
    return { body, art };
  }

  const corpoTitulo = Math.min(unit * (deitada ? .14 : .13), height * (deitada ? .15 : .11));
  const body = `${base}
    .art { color:${c.text}; justify-content:${back ? 'center' : deitada ? 'center' : 'flex-end'}; ${back ? 'align-items:center; text-align:center;' : ''} }
    ${deitada && !back ? `.art > * { max-width:${width * .56}px }` : ''}
    h1 { font-size:${corpoTitulo}px } .brand { font-size:${unit * .038}px }
    .traco { flex:none; width:${unit * .16}px; height:${unit * .014}px; background:${c.primary}; border-radius:${unit * .01}px }
    .evento { font-weight:700; border-top:0.35px solid ${c.primary}; padding-top:${unit * .03}px }
    </style>`;
  // Foto: deitada ocupa a direita e esmaece para o texto; em pé ocupa o alto. No verso vira textura discreta.
  const fundoFoto = back ? `<g opacity=".16">${imagem(0, 0, artWidth, artHeight)}</g>`
    : deitada ? `${imagem(artWidth * .35, 0, artWidth * .65, artHeight)}<rect x="${artWidth * .35 - .5}" width="${artWidth * .65 + .5}" height="${artHeight}" fill="url(#v-${piece.id})"/>`
      : `${imagem(0, 0, artWidth, artHeight * .66)}<rect width="${artWidth}" height="${artHeight * .66 + .5}" fill="url(#v-${piece.id})"/>`;
  const art = `<defs>${deitada ? veu(`v-${piece.id}`, 0, 0, 1, 0, [[0, 1], [.55, .35], [1, .05]]) : veu(`v-${piece.id}`, 0, 0, 0, 1, [[0, .05], [.55, .2], [1, 1]])}</defs>
    <rect width="${artWidth}" height="${artHeight}" fill="${c.bg}"/>${foto ? fundoFoto : ''}
    <foreignObject x="${bleed}" y="${bleed}" width="${width}" height="${height}">
      <div xmlns="http://www.w3.org/1999/xhtml" class="art">${marca}
        <div class="traco"></div>
        <h1>${escapeXML(title)}</h1>
        ${detail ? `<p>${escapeXML(detail)}</p>` : ''}
        ${event ? `<p class="evento">${escapeXML(event)}</p>` : ''}
      </div>
    </foreignObject>`;
  return { body, art };
}

function cropMarks(g, gutter) {
  const { bleed, width, height, artWidth, artHeight } = g;
  const left = gutter + bleed;
  const top = gutter + bleed;
  const right = gutter + artWidth;
  const bottom = gutter + artHeight;
  const gap = 1;
  const length = 3;
  const strokes = [];
  for (const x of [left, left + width]) {
    strokes.push(`M ${x} ${gutter - gap - length} v ${length}`, `M ${x} ${bottom + gap} v ${length}`);
  }
  for (const y of [top, top + height]) {
    strokes.push(`M ${gutter - gap - length} ${y} h ${length}`, `M ${right + gap} ${y} h ${length}`);
  }
  return `<path d="${strokes.join(' ')}" fill="none" stroke="#000" stroke-width=".2"/>`;
}

export async function renderPrintPieces(pieces, identity, { foto = null } = {}) {
  if (!pieces.length) return new Map();
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ timeout: 15000, ...(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.route('**/*', route => route.abort());
    const output = new Map();
    const fontes = await fontCss();
    for (const piece of pieces) {
      const g = printGeometry(piece);
      const ident = typeof identity === 'function' ? identity(piece) : identity;
      const sides = [];
      for (const side of piece.print.sides) {
        const { body, art } = layout(piece, ident, side, g, foto, fontes);
        const document = (svg) => `<!doctype html><meta charset="utf-8">${body}${svg}`;
        await page.setViewportSize({ width: g.pixelWidth, height: g.pixelHeight });
        await page.setContent(document(`<svg width="${g.pixelWidth}" height="${g.pixelHeight}"
          viewBox="0 0 ${g.artWidth} ${g.artHeight}" preserveAspectRatio="none">${art}</svg>`));
        // Regra permanente: reduz o corpo até caber na altura E até nenhuma palavra estourar a largura (sem partir palavra).
        await page.evaluate(() => document.fonts.ready);
        const metricas = await page.evaluate(() => {
          const box = document.querySelector('.art');
          const largo = () => [...box.children].some((el) => el.scrollWidth > box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) * 2 + 1);
          const estoura = () => box.scrollHeight > box.clientHeight + 1 || largo();
          let tentativas = 0;
          for (; estoura() && tentativas < 24; tentativas++) {
            for (const element of box.children) {
              element.style.fontSize = `${parseFloat(getComputedStyle(element).fontSize) * 0.92}px`;
            }
          }
          const h1 = box.querySelector('h1');
          const textos = [...box.querySelectorAll('h1,p')].map((el) => el.textContent.trim()).filter(Boolean);
          return {
            estouroVertical: box.scrollHeight > box.clientHeight + 1, estouroLateral: largo(), reducoes: tentativas,
            corpoTitulo: h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0,
            corpoMinimo: Math.min(...[...box.children].map((el) => parseFloat(getComputedStyle(el).fontSize))),
            textos,
          };
        });
        const artwork = await page.locator('svg').innerHTML();
        const png = withPngDensity(await page.screenshot({ type: 'png' }), piece.print.dpi);
        const gutter = 5;
        const sheetWidth = g.artWidth + 2 * gutter;
        const sheetHeight = g.artHeight + 2 * gutter;
        await page.setContent(document(`<style>@page { size:${sheetWidth}mm ${sheetHeight}mm; margin:0 }</style>
          <svg width="${sheetWidth}mm" height="${sheetHeight}mm" viewBox="0 0 ${sheetWidth} ${sheetHeight}">
            <g transform="translate(${gutter} ${gutter})">${artwork}</g>${cropMarks(g, gutter)}
          </svg>`));
        const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
        sides.push({ side, png, pdf, geometry: g, metricas });
      }
      output.set(piece.id, sides);
    }
    return output;
  } finally {
    await browser.close();
  }
}
