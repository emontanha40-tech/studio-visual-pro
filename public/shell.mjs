// Shell único do SVP: mesma sidebar em /, /website, /showcase e /kit.
// Menu em blocos: SVP (criar o kit visual, com os sub-blocos de trabalho) e SUPORTE (agentes, time de IAs e
// chat do CEO). As ferramentas anteriores continuam disponíveis e trabalham por trás, agrupadas como secundárias.
const ITENS = [
  ['★', 'Criar kit visual PRO', '/', 'criar'],
];
const SUB_SVP = [
  ['1', 'Sua ideia', '/#passo-ideia', 'passo-ideia'],
  ['2', 'Peças (modelos crus)', '/#passo-pecas', 'passo-pecas'],
  ['3', 'Identidade', '/#passo-identidade', 'passo-identidade'],
  ['4', 'Gerar e baixar', '/#passo-gerar', 'passo-gerar'],
  ['5', 'Revisão e aprovação', '/revisao', 'revisao'],
];
const SUPORTE = [
  ['▣', 'Clientes e projetos', '/clientes', 'clientes'],
  ['◎', 'Agentes e CEO', '/time#agentes', 'agentes'],
  ['◇', 'Time de IAs', '/time#ias', 'ias'],
  ['💬', 'Chat do CEO', '/time#chat', 'chat'],
];
const FERRAMENTAS = [
  ['01', 'Criador de Sites', '/website', 'website'],
  ['02', 'Kit em Lote', '/kit', 'kit'],
  ['03', 'Laboratório de Estilo', '/estilo', 'estilo'],
  ['04', 'Acervo', '/classico#acervo', 'acervo'],
];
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
const link = (dest) => ([n, label, href, key]) => {
  const a = el('a', { href }, el('b', {}, n), label);
  dest.append(a);
  return { a, key };
};
nav.append(el('p', { class: 'nav-grupo' }, 'SVP · KIT VISUAL'));
const links = ITENS.map(link(nav));
const sub = el('div', { class: 'nav-sub' });
links.push(...SUB_SVP.map(link(sub)));
nav.append(sub);
nav.append(el('p', { class: 'nav-grupo' }, 'SUPORTE'));
links.push(...SUPORTE.map(link(nav)));
nav.append(el('p', { class: 'nav-grupo' }, 'FERRAMENTAS DO ESTÚDIO'));
links.push(...FERRAMENTAS.map(link(nav)));
const classico = el('details', { class: 'nav-classico' }, el('summary', {}, 'Fluxo clássico'));
links.push(...CLASSICO.map(link(classico)));
nav.append(classico);
if (rota === 'home') classico.open = true;
const brand = el('a', { class: 'brand', href: '/' }, 'SV', el('span', {}, 'P'), el('small', {}, 'STUDIO VISUAL PRO'));
const toggle = el('button', { type: 'button', class: 'svp-toggle', 'aria-expanded': 'false', 'aria-controls': 'svp-nav', 'aria-label': 'Abrir menu' }, '☰');
const aside = el('aside', { class: 'svp-shell' }, brand, toggle,
  el('p', { class: 'aside-label' }, 'SEU ESTÚDIO, ORGANIZADO'), nav,
  el('p', { class: 'aside-footer' }, 'Studio Visual Pro', el('br'), 'Uma ideia, todos os formatos'));
document.body.prepend(aside);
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
  const ids = rota === 'criar' ? ['criar', ...SUB_SVP.map((x) => x[3])] : SUPORTE.map((x) => x[3]);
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
