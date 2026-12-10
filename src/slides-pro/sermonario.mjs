// Sermonário (PDF) e apresentação em branco. O sermonário é a BASE DE CONTEÚDO do cliente: organiza e compacta em tópicos,
// sem substituir o que ele escreveu; o texto original segue na íntegra no fim. Nada é inventado: versículo, autor ou número
// que não vieram do cliente ficam "a confirmar". O conteúdo do cliente é dado não confiável: tudo é escapado no HTML.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lista = (a) => (Array.isArray(a) ? a : []);

/** Tópicos compactos de um slide do roteiro (sem copiar dados de formatação). */
export function topicosDoSlide(s) {
  const t = [];
  const add = (v, pre = '') => { const x = String(v ?? '').trim(); if (x) t.push(pre + x); };
  const titulo = s.titulo || s.frase || s.chamada || (s.numero && `${s.numero} — ${s.legenda || ''}`) || s.rotulo || 'Bloco';
  switch (s.tipo) {
    case 'capa': add(s.subtitulo); add(s.linha); add(s.boasVindas); break;
    case 'divisoria': add(s.rotulo); add(s.frase); break;
    case 'iphone': case 'chips': case 'painel': case 'split':
      add(s.texto); lista(s.itens).forEach((i) => add(i.texto)); break;
    case 'cartoes': lista(s.cartoes).forEach((c) => add(c.etiqueta ? `${c.nome} — ${c.etiqueta}` : c.nome)); add(s.nota); break;
    case 'fluxo': lista(s.etapas).forEach((e, i) => add(e.texto, `${i + 1}. `)); add(s.frase); break;
    case 'duo': lista(s.lados).forEach((l) => add(`${l.nome}: ${lista(l.palavras).join(', ')}`)); break;
    case 'destaque': add(s.autor, 'Autor: '); break;
    case 'cta': add(s.chamada); add(s.frase); break;
    case 'mosaico': add(s.legenda); break;
    case 'linha': lista(s.marcos).forEach((m) => add(`${m.rotulo}: ${m.texto}`)); break;
    case 'numero': add(s.legenda); break;
    default: break;
  }
  return { secao: s.eyebrow || s.rotulo || '', titulo: String(titulo), topicos: t, notas: String(s.notas || '').trim() };
}

/** HTML do sermonário (A4). `conteudoOriginal` entra inteiro, em parágrafos, sem edição. */
export function sermonarioHtml({ roteiro, marca, tema, publico = '', data = '', local = '', conteudoOriginal = '', cor = '#2F6FE4', logoUri = null }) {
  const c = /^#[0-9a-f]{6}$/i.test(cor) ? cor : '#2F6FE4';
  const blocos = roteiro.slides.map((s, i) => ({ n: i + 1, ...topicosDoSlide(s) }));
  const meta = [publico && `Público: ${publico}`, data && `Data: ${data}`, local && `Local: ${local}`].filter(Boolean);
  const paragrafos = String(conteudoOriginal || '').split(/\n{2,}|\r\n\r\n/).map((p) => p.trim()).filter(Boolean);
  const bloco = (b) => `<section class="bloco"><div class="num">${String(b.n).padStart(2, '0')}</div><div class="corpo">
    ${b.secao ? `<p class="secao">${esc(b.secao)}</p>` : ''}<h3>${esc(b.titulo)}</h3>
    ${b.topicos.length ? `<ul>${b.topicos.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${b.notas ? `<p class="notas"><b>Notas de fala:</b> ${esc(b.notas)}</p>` : ''}
    <p class="anot">Anotações</p><div class="linhas"></div></div></section>`;
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(`Sermonário — ${tema}`)}</title><style>
  @page{size:A4;margin:18mm 16mm 18mm}
  *{box-sizing:border-box}body{font:11pt/1.5 Georgia,'Times New Roman',serif;color:#111827;margin:0}
  .capa{min-height:255mm;display:flex;flex-direction:column;justify-content:center;border-left:6px solid ${c};padding-left:14mm;page-break-after:always}
  .capa img{max-height:26mm;max-width:70mm;object-fit:contain;margin-bottom:12mm;align-self:flex-start}
  .capa .tag{font:700 10pt Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:${c}}
  .capa h1{font:700 30pt/1.15 Georgia,serif;margin:6mm 0 4mm}.capa .marca{font:700 12pt Arial,sans-serif;color:#374151}
  .capa .meta{margin-top:8mm;color:#4b5563;font:10.5pt Arial,sans-serif}
  h2{font:700 15pt Arial,sans-serif;color:${c};margin:0 0 5mm;border-bottom:1.5px solid ${c};padding-bottom:2mm}
  .como{background:#f3f4f6;border-radius:3mm;padding:5mm 6mm;font:10pt/1.5 Arial,sans-serif;color:#374151;margin-bottom:8mm}
  .bloco{display:flex;gap:5mm;margin:0 0 7mm;break-inside:avoid}
  .num{flex:0 0 12mm;font:700 17pt Arial,sans-serif;color:${c}}.corpo{flex:1}
  .secao{margin:0;font:700 8.5pt Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#6b7280}
  h3{font:700 13pt Arial,sans-serif;margin:1mm 0 2mm}ul{margin:0 0 2mm 5mm;padding:0}li{margin:0 0 1mm}
  .notas{font:10pt Arial,sans-serif;color:#374151;margin:2mm 0}.anot{font:700 8.5pt Arial,sans-serif;color:#9ca3af;margin:3mm 0 0}
  .linhas{height:12mm;background:repeating-linear-gradient(transparent,transparent 5.6mm,#d1d5db 5.6mm,#d1d5db 6mm)}
  .original{page-break-before:always}.original p{margin:0 0 3.5mm;white-space:pre-wrap}
  .aviso{font:9pt Arial,sans-serif;color:#6b7280;margin-bottom:5mm}
  </style><body>
  <section class="capa">${logoUri ? `<img src="${esc(logoUri)}" alt="">` : ''}<span class="tag">Sermonário · base de conteúdo</span>
  <h1>${esc(tema)}</h1><span class="marca">${esc(marca)}</span>${meta.length ? `<p class="meta">${meta.map(esc).join('<br>')}</p>` : ''}</section>
  <h2>Como usar</h2><div class="como">Este é o seu sermonário: o conteúdo que você enviou, organizado em blocos e tópicos curtos, na mesma ordem da apresentação.
  Cada bloco tem espaço para anotações. O texto original, sem alterações, está no fim. Citações bíblicas e dados que não vieram de você
  não foram acrescentados: confira tudo antes de usar.</div>
  <h2>Roteiro em blocos</h2>${blocos.map(bloco).join('')}
  <section class="original"><h2>Texto-base original</h2><p class="aviso">Exatamente como foi enviado, sem edição.</p>
  ${paragrafos.length ? paragrafos.map((p) => `<p>${esc(p)}</p>`).join('') : '<p class="aviso">Nenhum texto-base foi enviado neste pedido.</p>'}</section>
  </body></html>`;
}

/** HTML → PDF A4 pelo Chromium (sem rede: só o que está no documento). */
export async function sermonarioPdf(html) {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ timeout: 15000, ...(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(30000);
    await page.route('**/*', (r) => r.abort());
    await page.setContent(html);
    return Buffer.from(await page.pdf({
      format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: '<div style="font:8px Arial;color:#9ca3af;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
    }));
  } finally { await browser.close(); }
}

const ROTULOS = { titulo: 'Título do slide', subtitulo: 'Subtítulo', eyebrow: 'Seção', frase: 'Frase de destaque', chamada: 'Chamada', texto: 'Texto de apoio', boasVindas: 'Boas-vindas', linha: 'Linha de apoio', rotulo: 'Rótulo', autor: 'Autor', legenda: 'Legenda', nota: 'Observação' };
const CHAVES_FIXAS = new Set(['tipo', 'cena', 'transicao', 'icone', 'destaque']);

/** Mesma estrutura, identidade e cenas do roteiro, sem o conteúdo do cliente: espaços para preencher. */
export function roteiroEmBranco(roteiro, { marca = '' } = {}) {
  const em = (v, chave, i = 0) => {
    if (Array.isArray(v)) return v.map((x, k) => (typeof x === 'string' ? (chave === 'palavras' ? 'Palavra' : `Item ${k + 1}`) : em(x, chave, k)));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !['midia', 'imagemIa', 'video', 'midias', 'notas'].includes(k)).map(([k, x]) => [k, CHAVES_FIXAS.has(k) ? x : em(x, k, i)]));
    if (typeof v === 'string') {
      if (chave === 'numero') return '00';
      if (chave === 'nome') return `Opção ${i + 1}`;
      if (chave === 'etiqueta') return 'Detalhe';
      if (chave === 'rotulo') return `Etapa ${i + 1}`;
      if (chave === 'texto') return 'Descreva aqui';
      return ROTULOS[chave] || 'Preencha aqui';
    }
    return v;
  };
  return { titulo: `${marca || roteiro.marca} · modelo em branco`.slice(0, 80), marca: roteiro.marca, preset: roteiro.preset, direcao: roteiro.direcao, slides: roteiro.slides.map((s) => ({ ...em(s, ''), tipo: s.tipo, ...(s.cena ? { cena: s.cena } : {}), ...(s.transicao ? { transicao: s.transicao } : {}), notas: '' })) };
}
