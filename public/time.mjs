import { montarChat, CSS_CHAT } from '/ceo-chat.mjs';

const $ = (id) => document.getElementById(id);
document.head.append(Object.assign(document.createElement('style'), { textContent: CSS_CHAT }));
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids.filter((k) => k != null));
  return n;
}
const selo = (on, sim = 'Ativa', nao = 'Não configurada') => el('span', { class: `tm-sel ${on ? 'on' : 'off'}` }, on ? sim : nao);

async function carregar() {
  let t;
  try { const r = await fetch('/api/time'); t = await r.json(); if (!r.ok) throw new Error(t.erro); } catch (e) { $('tm-agentes').textContent = 'Não foi possível carregar o time: ' + e.message; return; }
  const nomeIa = Object.fromEntries(t.ias.map((i) => [i.id, i.nome]));

  // Hub do Assessor Studio: CEO + agentes
  const hub = t.hub;
  $('tm-hub').replaceChildren(...[el('div', { class: 'tm-grid' },
    el('div', { class: 'tm-card tm-ceo' }, el('b', {}, 'CEO · Assessor Studio'), selo(hub.conectado, 'Conectado', 'Não conectado'),
      el('p', {}, hub.conectado ? 'Conectado como consulta: lista os agentes do Studio. O chat abaixo é respondido pelas IAs do SVP, não pelo CEO do Studio.' : hub.motivo)),
    ...hub.agentes.map((a) => el('div', { class: 'tm-card' }, el('b', {}, a.nome), a.status ? el('span', { class: 'tm-sel on' }, a.status) : null, el('p', {}, a.papel))),
  ), hub.conectado && !hub.agentes.length && hub.motivo ? el('p', { class: 'tm-aviso' }, hub.motivo) : null,
  !hub.conectado ? el('p', { class: 'tm-aviso' }, 'Para trazer o CEO e os agentes do Assessor Studio, configure no servidor SVP_IA_MCP_URL (e SVP_IA_MCP_TOKEN). Enquanto isso, o chat usa as IAs do projeto pela regra "Chat do CEO".') : null].filter(Boolean));

  $('tm-agentes').replaceChildren(...t.agentes.map((a) => el('div', { class: 'tm-card' }, el('b', {}, a.nome),
    a.ia === 'motor' ? el('span', { class: 'tm-sel on' }, 'Motor do SVP (sem IA)') : selo(Boolean(a.ia), nomeIa[a.ia] || a.ia, 'Sem IA: modo local'),
    el('p', {}, a.papel), el('code', {}, a.codigo))));

  $('tm-ias').replaceChildren(...t.ias.map((i) => el('div', { class: 'tm-card' }, el('b', {}, i.nome), selo(i.ativa), el('p', {}, `${i.tipo} · ${i.papel}`))));

  $('tm-regras').replaceChildren(...t.regras.map((r) => el('tr', {},
    el('td', {}, el('b', {}, r.nome), el('small', {}, r.motivo)),
    el('td', {}, el('div', { class: 'tm-ordem' }, ...r.ordem.map((id, k) => el('span', { class: id === r.trabalhando ? 'ativa' : '' }, `${k + 1}. ${nomeIa[id] || id}`)))),
    el('td', {}, r.trabalhando ? (nomeIa[r.trabalhando] || r.trabalhando) : el('span', { class: 'muted' }, 'modo local / motor')))));
}

function pendenteInfo() {
  const p = localStorage.getItem('svp:alteracoes-pendentes');
  $('tm-pendente').replaceChildren(...(p ? ['Há alterações prontas para o kit. ', el('a', { href: '/#passo-pecas' }, 'Abrir o Criar e aplicar')] : []));
}
montarChat($('tm-chat'), {
  obterBriefing: () => { try { return JSON.parse(localStorage.getItem('svp:briefing-atual') || '{}'); } catch { return {}; } },
  aplicar: (alt) => { localStorage.setItem('svp:alteracoes-pendentes', JSON.stringify(alt)); pendenteInfo(); },
  rotuloAplicar: 'Enviar para o kit',
});
pendenteInfo();
carregar();
