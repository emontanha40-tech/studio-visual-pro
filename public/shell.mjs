// Shell único do SVP: um link só e tudo a um toque. Menu em blocos visíveis: Criar (ação principal), Meu trabalho,
// Equipe de IA e Ferramentas. O fluxo clássico continua disponível, recolhido.
// Cada item: [ícone, nome, endereço, chave, descrição curta].
const BLOCOS = [
  ['Meu trabalho', [
    ['✅', 'Revisar e aprovar', '/revisao', 'revisao', 'Conferir as peças geradas'],
    ['👥', 'Clientes e projetos', '/clientes', 'clientes', 'Cadastros e briefings'],
  ]],
  ['Equipe de IA', [
    ['💬', 'Chat do CEO', '/time#chat', 'chat', 'Pedir conversando'],
    ['🤖', 'Agentes e CEO', '/time#agentes', 'agentes', 'Quem está trabalhando'],
    ['✨', 'Time de IAs', '/time#ias', 'ias', 'Qual IA faz o quê'],
  ]],
  ['Ferramentas', [
    ['🗂️', 'Kit em Lote', '/kit', 'kit', 'Várias peças de uma vez'],
    ['🌐', 'Criador de Sites', '/website', 'website', 'Páginas e hotsites'],
    ['🎨', 'Laboratório de Estilo', '/estilo', 'estilo', 'Testar visuais'],
    ['📚', 'Acervo', '/classico#acervo', 'acervo', 'Referências internas'],
    ['⚙️', 'Painel do servidor', `${location.protocol}//${location.hostname}:4197/`, 'painel', 'Situação dos serviços'],
  ]],
];
const CRIAR = ['＋', 'Criar arte e kit', '/', 'criar', 'Escreva a ideia e gere tudo'];
const CLASSICO = [
  ['A', 'Briefing', '/classico#brief', 'brief'],
  ['B', 'Direção criativa', '/classico#directions', 'directions'],
  ['C', 'Aprovações', '/classico#approval', 'approval'],
  ['D', 'Produção', '/classico#delivery', 'delivery'],
];
const path = location.pathname.replace(/\/$/, '') || '/';
const rota = { '/': 'criar', '/slides-pro': 'criar', '/revisao': 'revisao', '/clientes': 'clientes', '/time': 'time', '/website': 'website', '/kit': 'kit', '/showcase': 'showcase', '/estilo': 'estilo' }[path] || 'home';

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
for (const [titulo, itens] of BLOCOS) {
  const bloco = el('section', { class: 'nav-bloco' }, el('p', { class: 'nav-grupo' }, titulo));
  links.push(...itens.map(link(bloco)));
  nav.append(bloco);
}
const classico = el('details', { class: 'nav-classico' }, el('summary', {}, 'Fluxo clássico'));
links.push(...CLASSICO.map(link(classico)));
nav.append(classico);
if (rota === 'home') classico.open = true;
const brand = el('a', { class: 'brand', href: '/' }, 'SV', el('span', {}, 'P'), el('small', {}, 'STUDIO VISUAL PRO'));
const toggle = el('button', { type: 'button', class: 'svp-toggle', 'aria-expanded': 'false', 'aria-controls': 'svp-nav', 'aria-label': 'Abrir menu' }, '☰');
const aside = el('aside', { class: 'svp-shell' }, brand, toggle, nav,
  el('p', { class: 'aside-footer' }, 'Studio Visual Pro', el('br'), 'Uma ideia, todos os formatos'));
// Celular: barra inferior ao alcance do polegar (o mesmo endereço se adapta; não há outro link).
const barra = el('nav', { class: 'svp-barra', 'aria-label': 'Atalhos' });
const BARRA = [['✅', 'Revisar', '/revisao', 'revisao'], ['👥', 'Clientes', '/clientes', 'clientes'], ['＋', 'Criar', '/', 'criar'], ['💬', 'Chat', '/time#chat', 'chat']];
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
