// Clientes e projetos (interno). Toda saída usa textContent: nunca HTML vindo do cadastro.
const $ = (id) => document.getElementById(id);
const STATUS = { novo: 'Novo', em_analise: 'Em análise', em_producao: 'Em produção', entregue: 'Entregue', arquivado: 'Arquivado' };
let atual = null;
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v); }
  n.append(...kids.flat().filter((k) => k != null && k !== false));
  return n;
}
const aviso = (t) => { $('cl-msg').textContent = t; $('cl-msg').hidden = !t; };
async function api(url, corpo) {
  const r = await fetch(url, corpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}
async function lista() {
  const { clientes } = await api(`/api/clientes?q=${encodeURIComponent($('cl-busca').value.trim())}`);
  const ul = $('cl-lista'); ul.replaceChildren();
  if (!clientes.length) ul.append(el('li', { class: 'muted' }, 'Nenhum cliente cadastrado.'));
  for (const c of clientes) ul.append(el('li', {}, el('button', { type: 'button', 'aria-current': atual === c.id, onclick: () => abrir(c.id) },
    el('b', {}, c.nome), el('br'), el('span', { class: 'muted' }, `${c.tipo} · ${c.projetos} projeto(s)${c.cidade ? ` · ${c.cidade}` : ''}`))));
}
async function abrir(id) {
  atual = id; aviso('');
  const { cliente: c } = await api(`/api/clientes/${id}`);
  const det = $('cl-det'); det.replaceChildren(
    el('h2', {}, c.nome),
    el('p', { class: 'muted' }, [c.responsavel, c.whatsapp, c.email, c.documento, c.cidade].filter(Boolean).join(' · ') || 'Sem dados de contato'),
    c.observacoes ? el('p', {}, c.observacoes) : null,
    el('h3', {}, 'Projetos'),
    ...(c.projetos.length ? c.projetos.map((p) => el('div', { class: 'cl-proj' }, el('b', {}, p.titulo),
      el('select', { 'aria-label': `Status de ${p.titulo}`, onchange: async (e) => { try { await api(`/api/projetos/${p.id}/status`, { status: e.target.value }); } catch (x) { aviso(x.message); } } },
        Object.entries(STATUS).map(([v, t]) => el('option', { value: v, selected: v === p.status }, t))))) : [el('p', { class: 'muted' }, 'Sem projetos.')]),
    el('form', { class: 'cl-form', onsubmit: async (e) => { e.preventDefault(); const t = e.target.titulo.value; try { await api(`/api/clientes/${id}/projetos`, { titulo: t }); await abrir(id); await lista(); } catch (x) { aviso(x.message); } } },
      el('label', {}, 'Novo projeto', el('input', { name: 'titulo', required: true, maxlength: 140, placeholder: 'Ex.: Série Esperança Viva' })), el('button', { class: 'btn', type: 'submit' }, 'Criar projeto')));
  await lista();
}
$('cl-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { const { cliente } = await api('/api/clientes', Object.fromEntries(new FormData(e.target))); e.target.reset(); await abrir(cliente.id); }
  catch (x) { aviso(x.message); }
});
let tm; $('cl-busca').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => lista().catch((x) => aviso(x.message)), 250); });
lista().catch((x) => aviso(x.message));
