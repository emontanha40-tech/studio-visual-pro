// Protótipo interno da vitrine. Só mostra o que está na base; nada de dado inventado. Saída sempre por textContent.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const parado = new URLSearchParams(location.search).get('static') === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
if (parado) document.documentElement.classList.add('parado');

const url = (c, i, mini) => `/api/campanhas/${c.id}/base/${i.chave}${mini ? '/mini' : ''}`;
const ARTES = ['Feed', 'Arte quadrada', 'Story', 'Cartaz'];
const capa = (c) => ARTES.map((f) => c.base.find((i) => i.funcao === f && i.tipo !== 'pptx')).find(Boolean) || c.base.find((i) => i.tipo === 'jpg' || i.tipo === 'png');
const loop = (c) => c.base.filter((i) => i.funcao === 'Vídeo: telão em loop').sort((a, b) => a.bytes - b.bytes)[0];

function destaque(lista, atual = 0) {
  const c = lista[atual], v = !parado && loop(c), a = capa(c);
  // A arte oficial aparece inteira: nunca cortada nem com texto por cima. O fundo é a própria arte desfocada.
  const clima = a ? el('img', { className: 'clima', src: url(c, a, true), alt: '' }) : null;
  const peca = v ? el('video', { className: 'peca', src: url(c, v), muted: true, loop: true, autoplay: true, playsInline: true, poster: url(c, v, true) })
    : a ? el('img', { className: 'peca', src: url(c, a), alt: `Arte de ${c.nome}` }) : null;
  const pontos = el('div', { className: 'pontos' }, ...lista.map((x, i) => {
    const b = el('button', { type: 'button', ariaLabel: x.nome, ariaCurrent: String(i === atual) });
    b.addEventListener('click', () => destaque(lista, i));
    return b;
  }));
  const abrir = el('button', { type: 'button', className: 'botao principal', textContent: 'Ver o kit' });
  abrir.addEventListener('click', () => detalhe(c));
  $('hero').replaceChildren(...[clima, peca, el('div', { className: 'hero-texto' }, el('p', { className: 'olho', textContent: c.data }), el('h1', { textContent: c.nome }),
    el('p', { className: 'sub', textContent: `${c.base.length} arquivos na base, prontos para virar kit.` }),
    el('div', { className: 'acoes' }, abrir, el('a', { className: 'botao', href: `/campanhas#${c.id}`, textContent: 'Gerar para uma igreja' })), lista.length > 1 ? pontos : null)].filter(Boolean));
}

function detalhe(c) {
  const fechar = el('button', { type: 'button', className: 'botao', textContent: 'Fechar' });
  fechar.addEventListener('click', () => $('det').close());
  const pecas = c.base.filter((i) => i.funcao !== 'Apresentação de sermão');
  const outros = c.base.length - pecas.length;
  $('det').replaceChildren(el('div', { className: 'det' }, el('h2', { textContent: c.nome }), el('p', { textContent: `${c.data}${outros ? ` · e mais ${outros} apresentações de sermão` : ''}` }),
    el('div', { className: 'grade' }, ...pecas.map((i) => el('figure', {}, el('a', { href: url(c, i), target: '_blank', rel: 'noopener' }, el('img', { src: url(c, i, true), alt: i.funcao, loading: 'lazy' })), el('figcaption', { textContent: i.funcao })))),
    el('div', { className: 'acoes' }, el('a', { className: 'botao principal', href: `/campanhas#${c.id}`, textContent: 'Gerar para uma igreja' }), fechar)));
  $('det').showModal();
}

function fila(titulo, explicacao, lista) {
  if (!lista.length) return null;
  return el('section', { className: 'fila' }, el('h2', { textContent: titulo }), el('p', { textContent: explicacao }), el('div', { className: 'trilho' }, ...lista.map((c) => {
    const i = capa(c);
    const b = el('button', { type: 'button', className: `cartaz${i ? '' : ' vazio'}` }, i ? el('img', { src: url(c, i, true), alt: '', loading: 'lazy' }) : null, el('span', { textContent: c.nome }, el('small', { textContent: c.data })));
    b.addEventListener('click', () => (c.base.length ? detalhe(c) : location.assign(`/campanhas#${c.id}`)));
    return b;
  })));
}

addEventListener('scroll', () => {
  $('topo').classList.toggle('rolou', scrollY > 20);
  $('progresso').style.transform = `scaleX(${scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)})`;
}, { passive: true });
$('det').addEventListener('click', (e) => { if (e.target === $('det')) $('det').close(); });

(async () => {
  const { campanhas } = await (await fetch('/api/campanhas')).json();
  const prontas = campanhas.filter((c) => c.base.length);
  if (prontas.length) destaque(prontas);
  else $('hero').replaceChildren(el('div', { className: 'hero-texto' }, el('h1', { textContent: 'Nenhum kit na base ainda.' })));
  $('filas').append(...[fila('Prontas para usar', 'Arte oficial na base.', prontas), fila('Em preparação', 'Falta a arte oficial.', campanhas.filter((c) => !c.base.length))].filter(Boolean));
  if (parado) return;
  const olho = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visivel'); olho.unobserve(e.target); } }), { threshold: 0.12 });
  for (const s of document.querySelectorAll('.fila')) { s.setAttribute('data-reveal', ''); olho.observe(s); }
})();
