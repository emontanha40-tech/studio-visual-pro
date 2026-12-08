// Revisão e aprovação humana por peça (versões, QA, comparação, refinamento, entrega só aprovada).
const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id') || '';
const API = `/api/slides-pro/${id}`;
const ROTULO = { aprovada: 'Aprovada', reprovada: 'Reprovada', bloqueada_qa: 'Reprovada no QA', aguardando: 'Aguardando aprovação' };
const ORIGEM = { geracao: 'gerada', 'qa-auto': 'correção automática do QA', 'refino-humano': 'refino pedido', 'nova-versao': 'nova versão' };
let estado = null;
const comparar = {};

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((k) => k != null && k !== false));
  return n;
}
const arq = (p, v, nome) => `${API}/pecas/${p.id}/v/${v.n}/${encodeURIComponent(nome)}`;
function midia(p, v) {
  if (!v.previa) return el('p', { class: 'muted' }, 'Sem prévia');
  if (v.previa.endsWith('.mp4')) return el('video', { src: arq(p, v, v.previa), controls: true, muted: true, loop: true, playsinline: true, preload: 'metadata', 'aria-label': `${p.nome} v${v.n}` });
  return el('img', { src: arq(p, v, v.miniatura || v.previa), alt: `${p.nome}, versão ${v.n}`, loading: 'lazy' });
}
const quem = () => $('rv-quem').value.trim();
function aviso(t, ok = false) { const m = $('rv-msg'); m.textContent = t; m.hidden = !t; m.classList.toggle('rv-ok', ok); }

async function post(url, corpo, botao) {
  if (quem().length < 3) { aviso('Informe o nome do responsável antes de decidir.'); $('rv-quem').focus(); return null; }
  localStorage.setItem('svp:responsavel', quem());
  const textoOriginal = botao?.textContent;
  if (botao) { botao.disabled = true; botao.textContent = 'Processando…'; }
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...corpo, responsavel: quem() }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || 'Falhou');
    aviso(j.aviso || '', true);
    return j;
  } catch (e) { aviso(e.message); return null; } finally { if (botao) { botao.disabled = false; botao.textContent = textoOriginal; } }
}

function cartao(p) {
  const v = p.versoes.at(-1);
  const qa = v.qa || {};
  const cmp = comparar[p.id];
  const base = cmp ? p.versoes.find((x) => x.n === cmp) : null;
  const issues = (qa.issues || []).slice(0, 8);
  const ref = el('div', { class: 'rv-ref', hidden: true },
    el('label', {}, 'Título', el('input', { name: 'titulo', value: v.textos?.titulo || '', maxlength: 70 })),
    el('label', {}, 'Subtítulo', el('input', { name: 'subtitulo', value: v.textos?.subtitulo || '', maxlength: 160 })),
    el('label', {}, 'Chamada', el('input', { name: 'cta', value: v.textos?.cta || '', maxlength: 40 })),
    el('label', {}, 'Tamanho do texto', el('select', { name: 'escala' }, ...[['', 'manter'], ['0.88', 'um pouco menor'], ['0.76', 'menor'], ['1.1', 'maior']].map(([val, t]) => el('option', { value: val }, t)))),
    el('label', {}, 'O que ajustar (a IA reescreve a copy, se estiver ligada)', el('textarea', { name: 'instrucao', rows: 2, maxlength: 800, placeholder: 'Ex.: título mais acolhedor, sem a palavra "série"' })),
    el('div', { class: 'rv-acoes' },
      el('button', { type: 'button', class: 'btn btn-primary', onclick: async (e) => {
        const f = (n) => ref.querySelector(`[name="${n}"]`).value;
        const editou = ['titulo', 'subtitulo', 'cta'].some((k) => f(k) !== (v.textos?.[k] || ''));
        const j = await post(`${API}/pecas/${p.id}/refinar`, { modo: 'refinar', instrucao: f('instrucao'), escala: f('escala') || null, textos: editou ? { titulo: f('titulo'), subtitulo: f('subtitulo'), cta: f('cta') } : null }, e.currentTarget);
        if (j) { comparar[p.id] = v.n; desenhar(j); }
      } }, 'Gerar versão refinada')));
  return el('article', { class: 'rv-card', id: `peca-${p.id}` },
    el('div', { class: 'rv-topo' }, el('h3', {}, p.nome), el('span', { class: `rv-sel ${p.status}` }, ROTULO[p.status] || p.status)),
    base ? el('div', { class: 'rv-cmp' }, el('figure', {}, el('div', { class: 'rv-prev' }, midia(p, base)), el('figcaption', {}, `v${base.n} · ${ORIGEM[base.origem] || base.origem} · QA ${base.qa?.nota ?? '–'}`)),
      el('figure', {}, el('div', { class: 'rv-prev' }, midia(p, v)), el('figcaption', {}, `v${v.n} (atual) · QA ${qa.nota ?? '–'}`)))
      : el('div', { class: 'rv-prev' }, midia(p, v)),
    el('div', { class: 'muted', style: 'font-size:12px' }, `Versão ${v.n} de ${p.versoes.length} · ${ORIGEM[v.origem] || v.origem}${v.instrucao ? ` · “${v.instrucao.slice(0, 120)}”` : ''}`),
    el('div', {}, el('b', { style: 'font-size:13px' }, `QA visual: ${qa.status === 'reprovada_qa' ? 'reprovada' : (qa.avaliadaPorIA ?? Boolean(qa.criterios)) ? 'sem bloqueios' : 'só geometria, SEM avaliação por IA'} · nota ${qa.nota ?? 'sem nota'}${qa.nota == null ? '' : '/10'}`),
      issues.length ? el('ul', { class: 'rv-qa' }, issues.map((i) => el('li', { class: i.severidade }, `${i.severidade === 'BLOCKER' ? 'Bloqueio' : i.severidade === 'WARNING' ? 'Atenção' : 'Sugestão'}: ${i.observado}${i.correcao ? ` → ${i.correcao}` : ''}`))) : el('p', { class: 'muted', style: 'font-size:12px;margin:2px 0' }, 'Nenhum defeito medido.'),
      qa.criterios ? el('div', { class: 'rv-crit' }, Object.entries(qa.criterios).map(([k, c]) => el('span', {}, `${(estado.criterios.find((x) => x.id === k) || {}).nome || k}: ${c.nota}`))) : null,
      (qa.checksNotPerformed || []).length ? el('details', {}, el('summary', { style: 'font-size:12px' }, 'O que o QA não conferiu'), el('ul', { class: 'rv-hist' }, qa.checksNotPerformed.map((c) => el('li', {}, c)))) : null),
    el('div', { class: 'rv-acoes' },
      el('button', { type: 'button', class: 'btn btn-primary', onclick: async (e) => {
        let nota = '';
        if (qa.status === 'reprovada_qa') { nota = prompt('O QA reprovou esta versão. Justifique a aprovação (mín. 10 caracteres):') || ''; if (!nota) return; }
        const j = await post(`${API}/pecas/${p.id}/decisao`, { decisao: 'aprovada', versao: v.n, nota }, e.currentTarget); if (j) desenhar(j);
      } }, 'Aprovar'),
      el('button', { type: 'button', class: 'btn btn-secondary', onclick: async (e) => {
        const nota = prompt('Motivo da reprovação (opcional):') ?? null; if (nota === null) return;
        const j = await post(`${API}/pecas/${p.id}/decisao`, { decisao: 'reprovada', versao: v.n, nota }, e.currentTarget); if (j) desenhar(j);
      } }, 'Reprovar'),
      el('button', { type: 'button', class: 'btn btn-secondary', 'aria-expanded': 'false', onclick: (e) => { ref.hidden = !ref.hidden; e.currentTarget.setAttribute('aria-expanded', String(!ref.hidden)); } }, 'Pedir refinamento'),
      el('button', { type: 'button', class: 'btn btn-secondary', onclick: async (e) => {
        const j = await post(`${API}/pecas/${p.id}/refinar`, { modo: 'nova' }, e.currentTarget); if (j) { comparar[p.id] = v.n; desenhar(j); }
      } }, 'Gerar nova versão'),
      p.versoes.length > 1 ? el('select', { 'aria-label': 'Comparar com a versão', onchange: (e) => { comparar[p.id] = Number(e.target.value) || null; desenhar(estado); } },
        el('option', { value: '' }, 'Comparar com…'), ...p.versoes.slice(0, -1).map((x) => el('option', { value: x.n, selected: comparar[p.id] === x.n }, `v${x.n}`))) : null),
    ref,
    p.decisoes.length ? el('details', {}, el('summary', { style: 'font-size:12px' }, `Histórico (${p.decisoes.length})`),
      el('ul', { class: 'rv-hist' }, [...p.decisoes].reverse().map((d) => el('li', {}, `${new Date(d.data).toLocaleString('pt-BR')} · v${d.versao} · ${d.decisao} por ${d.responsavel}${d.nota ? ` — ${d.nota}` : ''}`)))) : null);
}

function desenhar(j) {
  estado = j;
  $('rv-titulo').textContent = `Revisão do kit · ${j.marca}`;
  $('rv-pecas').replaceChildren(...j.pecas.map(cartao));
  const n = j.pendencias.length;
  $('rv-pend').textContent = n ? `${j.pecas.length - n} de ${j.pecas.length} peças aprovadas. Entrega bloqueada até aprovar todas.` : 'Todas as peças aprovadas.';
  const b = $('rv-baixar'); b.hidden = !j.entregaLiberada; b.href = `${API}/entrega`;
  const c = j.consumo;
  $('rv-consumo').textContent = c ? `Consumo de IA nesta geração: ${c.chamadas} chamada(s), ${c.tokensEntrada + c.tokensSaida} tokens de ${c.teto} permitidos${c.estimado ? ' (parte estimada)' : ''}${c.custoUSD != null ? ` · US$ ${c.custoUSD}` : ` · ${c.custoObs}`}. QA por IA: ${j.ia?.visao ? 'ligado' : 'desligado'}.` : '';
}

$('rv-quem').value = localStorage.getItem('svp:responsavel') || '';
if (!/^[a-f0-9]{24}$/.test(id)) {
  fetch('/api/slides-pro/revisoes').then((r) => r.json()).then((j) => {
    const l = j.revisoes || [];
    $('rv-pecas').replaceChildren(l.length ? el('div', { class: 'rv-card' }, el('h3', {}, 'Kits gerados'),
      el('ul', { class: 'rv-hist', style: 'font-size:14px' }, l.map((x) => el('li', {}, el('a', { href: `/revisao?id=${x.id}` }, `${x.marca} · ${x.nome}`), ` — ${new Date(x.criadoEm).toLocaleString('pt-BR')} · ${x.pecas - x.pendentes}/${x.pecas} aprovadas`))))
      : el('p', { class: 'muted' }, 'Nenhum kit gerado ainda. Crie um em "Criar kit visual PRO".'));
  }).catch(() => { $('rv-pecas').textContent = 'Não foi possível listar os kits.'; });
}
else {
  fetch(`${API}/revisao`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.erro); desenhar(j); })
    .catch((e) => { $('rv-pecas').textContent = 'Não foi possível abrir a revisão: ' + e.message; });
}
