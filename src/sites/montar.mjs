// Monta as páginas: o MESMO conteúdo vira (1) texto simples dentro do HTML, visível sem JavaScript, e (2) o site animado.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createZip } from '../kit/zip.mjs';

export const VARIANTES = [['vitrine', 'Vitrine (estilo Netflix)'], ['cinematico', 'Cinematográfico'], ['luz', 'Luz'], ['impacto', 'Impacto']];
export const dirMolde = () => fileURLToPath(new URL('../../blocos/web/molde', import.meta.url));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const VARIANTE_CATALOGO = ['catalogo', 'Catálogo (estilo Netflix)'];
export const variantesDe = (brief) => (brief?.catalogo ? [VARIANTE_CATALOGO] : VARIANTES);
const FUNDOS = { catalogo: ['#0a0b0f', '#f5f3ee'], vitrine: ['#0a0b0f', '#f5f3ee'], cinematico: ['#0a0a0a', '#fafafa'], luz: ['#faf6ef', '#171717'], impacto: ['#0b0b10', '#ffffff'] };

function semJs(c) {
  const zap = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Olá! Quero saber mais sobre ${c.tema}.`)}` : '';
  const mapa = c.local || c.endereco ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.local, c.endereco].filter(Boolean).join(', '))}` : '';
  return [
    `<header><strong>${esc(c.igreja)}</strong></header><main id="conteudo"><h1>${esc(c.tema)}</h1>`,
    c.subtitulo && `<p>${esc(c.subtitulo)}</p>`,
    [c.data, c.horario].filter(Boolean).length && `<p><strong>${esc([c.data, c.horario].filter(Boolean).join(' · '))}</strong></p>`,
    c.imagem && `<p><img src="imagens/${esc(c.imagem)}" alt="Arte de ${esc(c.tema)}"></p>`,
    ...(c.texto ? c.texto.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`) : []),
    c.versiculo && `<blockquote>${esc(c.versiculo)}</blockquote>`,
    (c.local || c.endereco) && `<h2>Onde</h2><p>${esc(c.local)}${c.endereco ? `<br>${esc(c.endereco)}` : ''}</p>`,
    c.destaques?.length && `<h2>Em destaque</h2><ul>${c.destaques.map((d) => `<li>${esc(d.chamada)} · ${esc(d.titulo)}</li>`).join('')}</ul>`,
    c.blocos?.length && `<h2>Kits por departamento (protótipo)</h2>${c.blocos.map((b) => `<h3>${esc(b.titulo)}</h3><ul>${b.itens.map((i) => `<li>${esc(i.titulo)} · ${esc(i.subtitulo)}</li>`).join('')}</ul>`).join('')}`,
    c.programacao.length && `<h2>Programação</h2><ol>${c.programacao.map((p) => `<li><strong>${esc(p.quando)}</strong> ${esc(p.titulo)}${p.detalhe ? ` · ${esc(p.detalhe)}` : ''}</li>`).join('')}</ol>`,
    c.perguntas.length && `<h2>Perguntas frequentes</h2>${c.perguntas.map((q) => `<details><summary>${esc(q.p)}</summary><p>${esc(q.r)}</p></details>`).join('')}`,
    zap && `<p><a href="${esc(zap)}">Falar no WhatsApp</a></p>`,
    mapa && `<p><a href="${esc(mapa)}">Abrir no mapa</a></p>`,
    `</main><footer>${esc(c.igreja)}</footer>`,
  ].filter(Boolean).join('\n');
}

export function montarHtml(c, variante) {
  const [fundo, texto] = FUNDOS[variante] || FUNDOS.cinematico;
  const json = JSON.stringify(c).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ');
  return `<!doctype html>
<html lang="pt-BR" data-variante="${esc(variante)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(c.tema)} · ${esc(c.igreja)}</title>
<meta name="description" content="${esc((c.subtitulo || c.texto || c.tema).slice(0, 150))}">
<link rel="stylesheet" href="molde.css">
<style>html{background:${fundo}}body{margin:0;background:${fundo};color:${texto};font:18px/1.6 system-ui,sans-serif}html:not(.js) #root>*{max-width:46rem;margin-inline:auto;padding:1rem 1.25rem}html:not(.js) #root img{max-width:100%;height:auto}html:not(.js) #root a{color:${c.cor}}</style>
</head>
<body>
<div id="root">
${semJs(c)}
</div>
<script id="conteudo-site" type="application/json">${json}</script>
<script src="molde.js" defer></script>
</body>
</html>
`;
}

/** Arquivos do site, na mesma estrutura do preview e do ZIP. */
export async function arquivosDoSite(c, variante, { imagem = null, extras = [], comLeia = false } = {}) {
  const molde = dirMolde();
  const [js, css] = await Promise.all([readFile(path.join(molde, 'molde.js')), readFile(path.join(molde, 'molde.css'))]).catch(() => {
    throw Object.assign(new Error('O molde de sites ainda não foi compilado (blocos/web).'), { status: 503 });
  });
  const arquivos = [{ name: 'index.html', data: Buffer.from(montarHtml(c, variante), 'utf8') }, { name: 'molde.css', data: css }, { name: 'molde.js', data: js }];
  if (imagem) arquivos.push({ name: `imagens/${c.imagem}`, data: imagem });
  arquivos.push(...extras);
  if (comLeia) arquivos.push({ name: 'LEIA-ME.txt', data: Buffer.from([
    c.tema, '',
    'Como abrir: dê dois cliques em index.html. Funciona no computador, no tablet e no celular, sem internet.',
    'Como publicar: envie a pasta inteira para qualquer hospedagem de sites.',
    'Como mudar os textos: gere de novo na tela Sites do SVP (é o jeito seguro).',
    'Os textos também estão no bloco "conteudo-site" do index.html. Mudar ali altera o site animado, mas não a versão sem JavaScript.',
    'Este site não recebe formulários: o contato é pelo WhatsApp.',
  ].join('\n'), 'utf8') });
  return arquivos;
}

export const zipDoSite = async (c, variante, imagem) => createZip(await arquivosDoSite(c, variante, { imagem, comLeia: true }));
