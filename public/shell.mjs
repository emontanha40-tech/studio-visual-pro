// Shell único do SVP: o mínimo de blocos na frente (Criar, Pedidos, Entregas, Cérebro). Configuração e ferramentas
// trabalham nos bastidores e ficam recolhidas em "Mais". Cada item: [ícone, nome, endereço, chave, descrição curta].
const PRINCIPAIS = [
  ['campanhas', 'Campanhas', '/campanhas', 'campanhas', 'Kits prontos para baixar'],
  ['pedidos', 'Pedidos', '/clientes', 'clientes', 'Link de briefing e respostas'],
  ['entregas', 'Entregas', '/revisao', 'revisao', 'Revisar, aprovar e baixar'],
  ['cerebro', 'Cérebro', '/cerebro', 'cerebro', 'Estilo e regras da casa'],
];
const MAIS = [
  ['chat', 'Chat do CEO', '/time#chat', 'chat'],
  ['agentes', 'Agentes e CEO', '/time#agentes', 'agentes'],
  ['ias', 'Time de IAs', '/time#ias', 'ias'],
  ['lote', 'Kit em Lote', '/kit', 'kit'],
  ['site', 'Criar site', '/sites', 'sites'],
  ['estilo', 'Laboratório de Estilo', '/estilo', 'estilo'],
  ['acervo', 'Acervo', '/classico#acervo', 'acervo'],
  ['painel', 'Painel do servidor', `${location.protocol}//${location.hostname}:4197/`, 'painel'],
];
const CRIAR = ['criar', 'Criar arte e kit', '/', 'criar', 'Escreva a ideia e gere tudo'];
const CLASSICO = [
  ['regra', 'Briefing', '/classico#brief', 'brief'],
  ['regra', 'Direção criativa', '/classico#directions', 'directions'],
  ['regra', 'Aprovações', '/classico#approval', 'approval'],
  ['regra', 'Produção', '/classico#delivery', 'delivery'],
];
import { aplicarIcones, svgIcone } from '/icones.mjs';

// ---- Abertura animada (uma vez por sessão): kits desfocados passando ao fundo, marca SVP em destaque, entrada elegante no painel ----
const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
const querIntro = !reduzir && !sessionStorage.getItem('svp-intro') && !new URLSearchParams(location.search).has('static');
let intro = null;
if (querIntro) {
  try { sessionStorage.setItem('svp-intro', '1'); } catch { /* sem sessionStorage: tudo bem */ }
  intro = document.createElement('div');
  intro.id = 'svp-intro'; intro.setAttribute('role', 'presentation');
  const fundo = document.createElement('div'); fundo.className = 'svp-i-fundo'; fundo.setAttribute('aria-hidden', 'true');
  const tiles = [];
  for (let f = 0; f < 4; f++) {
    const fila = document.createElement('div'); fila.className = 'svp-i-fila';
    for (let t = 0; t < 24; t++) { const i = document.createElement('i'); i.style.setProperty('--h', String(((t % 12) * 29 + f * 47) % 360)); fila.append(i); tiles.push(i); }
    fundo.append(fila);
  }
  const veu = document.createElement('div'); veu.className = 'svp-i-veu';
  const marca = document.createElement('div'); marca.className = 'svp-i-marca';
  const logo = document.createElement('div'); logo.className = 'svp-i-logo'; logo.append('SV'); const pp = document.createElement('span'); pp.textContent = 'P'; logo.append(pp);
  const linha = document.createElement('div'); linha.className = 'svp-i-linha';
  const nome = document.createElement('div'); nome.className = 'svp-i-nome'; nome.textContent = 'Studio Visual Pro';
  marca.append(logo, linha, nome);
  intro.append(fundo, veu, marca);
  document.body.append(intro);
  document.body.classList.add('svp-pronto');
  // Capas reais dos kits no fundo, quando chegam a tempo; antes disso, blocos de cor da marca.
  fetch('/api/campanhas').then((r) => r.json()).then(({ campanhas }) => {
    const urls = [];
    for (const c of campanhas || []) for (const b of c.base || []) if (['jpg', 'png'].includes(b.tipo) && ['Arte quadrada', 'Feed', 'Story', 'Banner'].includes(b.funcao)) urls.push(`/api/campanhas/${c.id}/base/${b.chave}/mini`);
    urls.slice(0, 14).forEach((u, k) => { const im = new Image(); im.onload = () => tiles.forEach((t, j) => { if (j % 14 === k) t.style.backgroundImage = `url("${u}")`; }); im.src = u; });
  }).catch(() => {});
  const sair = () => {
    if (!intro) return;
    const el = intro; intro = null;
    el.classList.add('saindo'); document.body.classList.add('svp-entra');
    setTimeout(() => { el.remove(); document.body.classList.remove('svp-entra'); }, 1300);
  };
  intro.addEventListener('click', sair);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Enter') sair(); }, { once: true });
  setTimeout(sair, 3600);
}

const path = location.pathname.replace(/\/$/, '') || '/';
const rota = { '/': 'criar', '/slides-pro': 'criar', '/revisao': 'revisao', '/clientes': 'clientes', '/cerebro': 'cerebro', '/campanhas': 'campanhas', '/time': 'time', '/sites': 'sites', '/kit': 'kit', '/showcase': 'showcase', '/estilo': 'estilo' }[path] || 'home';

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

document.querySelectorAll('body > aside').forEach((a) => a.remove());
const nav = el('nav', { 'aria-label': 'Menu principal', id: 'svp-nav' });
const link = (dest, classe = '') => ([icone, nome, href, key, desc]) => {
  const texto = el('span', { class: 'nav-texto' }, el('strong', {}, nome));
  if (desc) texto.append(el('small', {}, desc));
  const a = el('a', { href, ...(classe ? { class: classe } : {}) }, el('b', { 'data-icone': icone }), texto);
  dest.append(a);
  return { a, key };
};
const links = [link(nav, 'nav-criar')(CRIAR)];
const principais = el('section', { class: 'nav-bloco' });
links.push(...PRINCIPAIS.map(link(principais)));
nav.append(principais);
const mais2 = el('details', { class: 'nav-classico nav-mais' }, el('summary', {}, 'Mais ferramentas'));
links.push(...MAIS.map(link(mais2)));
nav.append(mais2);
const classico = el('details', { class: 'nav-classico' }, el('summary', {}, 'Fluxo clássico'));
links.push(...CLASSICO.map(link(classico)));
nav.append(classico);
if (['kit', 'sites', 'estilo', 'time'].includes(rota)) mais2.open = true;
if (rota === 'home') classico.open = true;
const brand = el('a', { class: 'brand', href: '/' }, 'SV', el('span', {}, 'P'), el('small', {}, 'STUDIO VISUAL PRO'));
const toggle = el('button', { type: 'button', class: 'svp-toggle', 'aria-expanded': 'false', 'aria-controls': 'svp-nav', 'aria-label': 'Abrir menu' });
toggle.innerHTML = svgIcone('menu', 24);
const aside = el('aside', { class: 'svp-shell' }, brand, toggle, nav,
  el('p', { class: 'aside-footer' }, 'Studio Visual Pro', el('br'), 'Uma ideia, todos os formatos'));
// Celular: barra inferior ao alcance do polegar (o mesmo endereço se adapta; não há outro link).
const barra = el('nav', { class: 'svp-barra', 'aria-label': 'Atalhos' });
const BARRA = [['pedidos', 'Pedidos', '/clientes', 'clientes'], ['entregas', 'Entregas', '/revisao', 'revisao'], ['criar', 'Criar', '/', 'criar'], ['cerebro', 'Cérebro', '/cerebro', 'cerebro']];
for (const [icone, nome, href, key] of BARRA) {
  const a = el('a', { href, ...(key === 'criar' ? { class: 'barra-criar' } : {}) }, el('b', { 'data-icone': icone, 'data-tamanho': '22' }), el('span', {}, nome));
  barra.append(a);
  links.push({ a, key });
}
const mais = el('button', { type: 'button', 'aria-controls': 'svp-nav' }, el('b', { 'data-icone': 'menu', 'data-tamanho': '22' }), el('span', {}, 'Menu'));
mais.addEventListener('click', (e) => { e.stopPropagation(); toggle.click(); });
barra.append(mais);
document.body.prepend(aside);
document.body.append(barra);
aplicarIcones();
document.body.classList.add('has-shell');
requestAnimationFrame(() => document.body.classList.add('svp-pronto'));

function ativar(key) {
  for (const l of links) {
    const on = l.key === key;
    l.a.classList.toggle('active', on);
    if (on) l.a.setAttribute('aria-current', 'page'); else l.a.removeAttribute('aria-current');
  }
}
if (rota === 'home') {
  const ids = ['brief', 'directions', 'approval', 'delivery', 'acervo'];
  const doHash = () => ativar(ids.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'brief');
  doHash();
  addEventListener('hashchange', doHash);
  const obs = new IntersectionObserver((es) => {
    const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (v) ativar(v.target.id);
  }, { rootMargin: '-10% 0px -70% 0px' });
  ids.forEach((id) => { const s = document.getElementById(id); if (s) obs.observe(s); });
} else if (rota === 'criar' || rota === 'time') {
  const ids = rota === 'criar' ? ['criar'] : ['agentes', 'ias', 'chat'];
  const doHash = () => ativar(ids.includes(location.hash.slice(1)) ? location.hash.slice(1) : ids[0]);
  doHash();
  addEventListener('hashchange', doHash);
} else {
  ativar(rota);
}

function fechar() { aside.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Abrir menu'); }
toggle.addEventListener('click', () => {
  const open = aside.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
});
nav.addEventListener('click', (e) => { if (e.target.closest('a')) fechar(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
