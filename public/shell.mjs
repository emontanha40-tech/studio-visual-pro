// Shell único do SVP: o mínimo de blocos na frente (Criar, Pedidos, Entregas, Cérebro). Configuração e ferramentas
// trabalham nos bastidores e ficam recolhidas em "Mais". Cada item: [ícone, nome, endereço, chave, descrição curta].
const PRINCIPAIS = [
  ['📥', 'Pedidos', '/clientes', 'clientes', 'Link de briefing e respostas'],
  ['✅', 'Entregas', '/revisao', 'revisao', 'Revisar, aprovar e baixar'],
  ['🧠', 'Cérebro', '/cerebro', 'cerebro', 'Estilo e regras da casa'],
];
const MAIS = [
  ['💬', 'Chat do CEO', '/time#chat', 'chat'],
  ['🤖', 'Agentes e CEO', '/time#agentes', 'agentes'],
  ['✨', 'Time de IAs', '/time#ias', 'ias'],
  ['🗂️', 'Kit em Lote', '/kit', 'kit'],
  ['🌐', 'Criador de Sites', '/website', 'website'],
  ['🎨', 'Laboratório de Estilo', '/estilo', 'estilo'],
  ['📚', 'Acervo', '/classico#acervo', 'acervo'],
  ['⚙️', 'Painel do servidor', `${location.protocol}//${location.hostname}:4197/`, 'painel'],
];
const CRIAR = ['＋', 'Criar arte e kit', '/', 'criar', 'Escreva a ideia e gere tudo'];
const CLASSICO = [
  ['A', 'Briefing', '/classico#brief', 'brief'],
  ['B', 'Direção criativa', '/classico#directions', 'directions'],
  ['C', 'Aprovações', '/classico#approval', 'approval'],
  ['D', 'Produção', '/classico#delivery', 'delivery'],
];
const path = location.pathname.replace(/\/$/, '') || '/';
const rota = { '/': 'criar', '/slides-pro': 'criar', '/revisao': 'revisao', '/clientes': 'clientes', '/cerebro': 'cerebro', '/time': 'time', '/website': 'website', '/kit': 'kit', '/showcase': 'showcase', '/estilo': 'estilo' }[path] || 'home';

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
  const a = el('a', { href, ...(classe ? { class: classe } : {}) }, el('b', { 'aria-hidden': 'true' }, icone), texto);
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
if (['kit', 'website', 'estilo', 'time'].includes(rota)) mais2.open = true;
if (rota === 'home') classico.open = true;
const brand = el('a', { class: 'brand', href: '/' }, 'SV', el('span', {}, 'P'), el('small', {}, 'STUDIO VISUAL PRO'));
const toggle = el('button', { type: 'button', class: 'svp-toggle', 'aria-expanded': 'false', 'aria-controls': 'svp-nav', 'aria-label': 'Abrir menu' }, '☰');
const aside = el('aside', { class: 'svp-shell' }, brand, toggle, nav,
  el('p', { class: 'aside-footer' }, 'Studio Visual Pro', el('br'), 'Uma ideia, todos os formatos'));
// Celular: barra inferior ao alcance do polegar (o mesmo endereço se adapta; não há outro link).
const barra = el('nav', { class: 'svp-barra', 'aria-label': 'Atalhos' });
const BARRA = [['📥', 'Pedidos', '/clientes', 'clientes'], ['✅', 'Entregas', '/revisao', 'revisao'], ['＋', 'Criar', '/', 'criar'], ['🧠', 'Cérebro', '/cerebro', 'cerebro']];
for (const [icone, nome, href, key] of BARRA) {
  const a = el('a', { href, ...(key === 'criar' ? { class: 'barra-criar' } : {}) }, el('b', { 'aria-hidden': 'true' }, icone), el('span', {}, nome));
  barra.append(a);
  links.push({ a, key });
}
const mais = el('button', { type: 'button', 'aria-controls': 'svp-nav' }, el('b', { 'aria-hidden': 'true' }, '☰'), el('span', {}, 'Menu'));
mais.addEventListener('click', (e) => { e.stopPropagation(); toggle.click(); });
barra.append(mais);
document.body.prepend(aside);
document.body.append(barra);
document.body.classList.add('has-shell');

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
