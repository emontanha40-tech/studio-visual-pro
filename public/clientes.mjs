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
    el('p', { hidden: !c.observacoes }, c.observacoes || ''),
    el('button', { class: 'btn', type: 'button', onclick: async () => { if (!confirm(`Excluir o cliente "${c.nome}" com TODOS os projetos, briefings e arquivos? Não tem volta.`)) return; try { await api(`/api/clientes/${c.id}/excluir`, {}); atual = null; $('cl-det').replaceChildren(el('p', { class: 'muted' }, 'Cliente excluído.')); await lista(); } catch (x) { aviso(x.message); } } }, 'Excluir cliente (pedido de exclusão de dados)'),
    el('h3', {}, 'Projetos'),
    ...(c.projetos.length ? c.projetos.map((p) => el('div', { class: 'cl-proj' }, el('b', {}, p.titulo),
      el('select', { 'aria-label': `Status de ${p.titulo}`, onchange: async (e) => { try { await api(`/api/projetos/${p.id}/status`, { status: e.target.value }); } catch (x) { aviso(x.message); } } },
        Object.entries(STATUS).map(([v, t]) => el('option', { value: v, selected: v === p.status }, t))),
      el('div', { class: 'cl-acoes' },
        el('button', { class: 'btn', type: 'button', onclick: () => gerarLink(c, p) }, p.linkAtivo ? 'Novo link (invalida o anterior)' : 'Gerar link de briefing'),
        p.linkAtivo ? el('button', { class: 'btn btn-primary', type: 'button', onclick: () => verLink(c, p) }, 'Ver e enviar o link') : null,
        el('a', { class: 'btn', target: '_blank', rel: 'noopener', href: previa(c.nome, p.titulo) }, 'Ver o que o cliente vê'),
        p.linkAtivo ? el('button', { class: 'btn', type: 'button', onclick: async () => { await api(`/api/projetos/${p.id}/link/revogar`, {}); await abrir(c.id); } }, 'Revogar link') : null,
        el('button', { class: 'btn', type: 'button', onclick: () => briefings(p) }, 'Ver briefing'),
        el('a', { class: 'btn btn-primary', href: `/?projeto=${p.id}` }, 'Gerar a partir do briefing'),
        el('button', { class: 'btn', type: 'button', onclick: () => entregar(c, p) }, 'Entregar o kit'),
        el('button', { class: 'btn', type: 'button', onclick: async () => { if (!confirm(`Excluir o projeto "${p.titulo}" com briefings e arquivos? Não tem volta.`)) return; try { await api(`/api/projetos/${p.id}/excluir`, {}); await abrir(c.id); } catch (x) { aviso(x.message); } } }, 'Excluir projeto')),
      el('div', { id: `cl-x-${p.id}` }))) : [el('p', { class: 'muted' }, 'Sem projetos.')]),
    el('form', { class: 'cl-form', onsubmit: async (e) => { e.preventDefault(); const t = e.target.titulo.value; try { await api(`/api/clientes/${id}/projetos`, { titulo: t }); await abrir(id); await lista(); } catch (x) { aviso(x.message); } } },
      el('label', {}, 'Novo projeto', el('input', { name: 'titulo', required: true, maxlength: 140, placeholder: 'Ex.: Série Esperança Viva' })), el('button', { class: 'btn', type: 'submit' }, 'Criar projeto')));
  await lista();
}
const previa = (cliente, projeto) => `/previa-briefing?${new URLSearchParams({ cliente: cliente || '', projeto: projeto || '' })}`;
// wa.me exige o código do país: número brasileiro digitado só com DDD ganha o 55.
const fone = (n) => { const d = String(n || '').replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? `55${d}` : d; };
// O SVP abre por http na rede privada, onde a área de transferência moderna não existe: seleciona e copia.
function copiar(campo) {
  campo.focus(); campo.select();
  aviso(document.execCommand('copy') ? 'Mensagem copiada.' : 'Texto selecionado: copie pelo menu do aparelho.');
}
function cartaoLink(x, c, p, l) {
  const msg = `Olá${c.responsavel ? `, ${c.responsavel}` : ''}! Para começarmos "${p.titulo}", preencha o briefing neste link: ${l.url}`;
  x.replaceChildren(el('div', { class: 'cl-link' },
    el('p', { class: 'muted' }, `Mensagem que o cliente recebe. Link válido até ${new Date(l.expiraEm).toLocaleDateString('pt-BR')}.${l.portalPublico ? '' : ' ATENÇÃO: sem endereço público, este link só abre na rede interna.'}`),
    el('textarea', { readonly: true, rows: 4 }, msg),
    el('div', { class: 'cl-acoes' },
      el('a', { class: 'btn btn-primary', target: '_blank', rel: 'noopener', href: `https://wa.me/${fone(c.whatsapp)}?text=${encodeURIComponent(msg)}` }, 'Enviar pelo WhatsApp'),
      el('button', { class: 'btn', type: 'button', onclick: () => copiar(x.querySelector('textarea')) }, 'Copiar mensagem'),
      el('a', { class: 'btn', target: '_blank', rel: 'noopener', href: l.url }, 'Abrir como o cliente'))));
}
// Entrega manual: o link da pasta (Drive ou outro) vai por WhatsApp e, se houver e-mail no cadastro, também por e-mail.
function entregar(c, p) {
  const x = $(`cl-x-${p.id}`);
  const campo = el('input', { type: 'url', placeholder: 'Cole aqui o link da pasta do kit (https://...)', 'aria-label': 'Link da pasta do kit' });
  const saida = el('div', { class: 'cl-acoes' });
  const montar = () => {
    const url = campo.value.trim();
    saida.replaceChildren();
    if (!/^https:\/\/[^\s]+\.[^\s]+$/.test(url)) { saida.append(el('p', { class: 'muted' }, url ? 'O link precisa começar com https://' : 'Os botões aparecem quando o link for colado.')); return; }
    const msg = `Olá${c.responsavel ? `, ${c.responsavel}` : ''}! O kit de "${p.titulo}" está pronto. Abra o link e comece pelo arquivo COMECE_AQUI: ${url}`;
    saida.append(
      el('a', { class: 'btn btn-primary', target: '_blank', rel: 'noopener', href: `https://wa.me/${fone(c.whatsapp)}?text=${encodeURIComponent(msg)}` }, 'Enviar pelo WhatsApp'),
      c.email ? el('a', { class: 'btn', href: `mailto:${encodeURIComponent(c.email).replace('%40', '@')}?subject=${encodeURIComponent(`Kit pronto: ${p.titulo}`)}&body=${encodeURIComponent(msg)}` }, 'Enviar por e-mail')
        : el('p', { class: 'muted' }, 'Sem e-mail no cadastro: o envio é só pelo WhatsApp.'));
  };
  campo.addEventListener('input', montar);
  x.replaceChildren(el('div', { class: 'cl-link' }, campo, saida));
  montar();
}
async function gerarLink(c, p) {
  try {
    const l = await api(`/api/projetos/${p.id}/link`, {});
    await abrir(c.id);
    cartaoLink($(`cl-x-${p.id}`), c, p, l);
  } catch (x) { aviso(x.message); }
}
async function verLink(c, p) {
  try {
    const l = await api(`/api/projetos/${p.id}/link`);
    if (!l.url) return $(`cl-x-${p.id}`).replaceChildren(el('p', { class: 'muted' }, 'Este link foi criado antes e não pode ser mostrado de novo. Toque em "Novo link".'));
    cartaoLink($(`cl-x-${p.id}`), c, p, l);
  } catch (x) { aviso(x.message); }
}
$('cl-novo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button[type=submit]'); b.disabled = true; aviso('');
  try {
    const d = Object.fromEntries(new FormData(f));
    // Mesma igreja já cadastrada ganha só um projeto novo.
    const nome = d.nome.trim().toLocaleLowerCase('pt-BR');
    const achado = (await api(`/api/clientes?q=${encodeURIComponent(d.nome.trim())}`)).clientes.find((c) => c.nome.toLocaleLowerCase('pt-BR') === nome);
    const cliente = achado
      ? { ...achado, responsavel: d.responsavel || achado.responsavel, whatsapp: d.whatsapp || achado.whatsapp }
      : (await api('/api/clientes', { nome: d.nome, tipo: 'igreja', responsavel: d.responsavel, whatsapp: d.whatsapp })).cliente;
    const { projeto } = await api(`/api/clientes/${cliente.id}/projetos`, { titulo: d.titulo });
    f.reset();
    await gerarLink(cliente, projeto);
    $(`cl-x-${projeto.id}`).scrollIntoView({ block: 'center' });
  } catch (x) { aviso(x.message); }
  b.disabled = false;
});
$('cl-previa').addEventListener('click', () => { const f = $('cl-novo'); window.open(previa(f.nome.value, f.titulo.value), '_blank', 'noopener'); });
async function briefings(p) {
  try {
    const { briefings: bs } = await api(`/api/projetos/${p.id}/briefings`);
    const x = $(`cl-x-${p.id}`);
    if (!bs.length) return x.replaceChildren(el('p', { class: 'muted' }, 'O cliente ainda não enviou o briefing.'));
    const b = bs[0];
    const { anexos } = await api(`/api/projetos/${p.id}/anexos`);
    x.replaceChildren(el('p', { class: 'muted' }, `Versão ${b.versao} · enviado em ${new Date(b.enviadoEm).toLocaleString('pt-BR')} (${bs.length} envio(s))`),
      anexos.length ? el('div', {}, el('b', {}, 'Arquivos do cliente (baixe e confira antes de usar)'), el('ul', {}, anexos.map((a) => el('li', {}, el('a', { href: `/api/projetos/${p.id}/anexos/${a.id}`, download: a.nome }, `${a.nome} · ${(a.tamanho / 1048576).toFixed(1)} MB`), el('span', { class: 'muted' }, a.varredura === 'limpo' ? ' · verificado' : a.varredura === 'infectado' ? ' · BLOQUEADO (vírus)' : ' · NÃO verificado por antivírus: tenha cuidado')))))  : null,
      el('dl', {}, Object.entries(b.dados).filter(([, v]) => v).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])));
  } catch (e) { aviso(e.message); }
}
// Pedidos respondidos aparecem sozinhos no alto da tela, já lidos.
async function chegaram() {
  const { pedidos } = await api('/api/projetos/chegaram');
  const caixa = $('cl-chegaram'); caixa.hidden = !pedidos.length;
  caixa.querySelector('.cl-chegou-lista').replaceChildren(...pedidos.map((p) => el('article', { class: 'cl-chegou' },
    el('p', { class: 'muted' }, `${p.cliente} · ${p.projeto} · ${new Date(p.enviadoEm).toLocaleDateString('pt-BR')}`),
    el('b', {}, p.tema),
    el('p', {}, [p.data, p.local].filter(Boolean).join(' · ') || 'Sem data e local'),
    p.leitura.de ? el('p', {}, `De: ${p.leitura.de}`) : null,
      p.leitura.campanha ? el('p', {}, `Combina com: ${p.leitura.campanha}`) : null,
    el('p', {}, `${p.leitura.arquivos} arquivo(s) do cliente${p.leitura.falta.length ? ` · falta: ${p.leitura.falta.join(', ')}` : ' · completo'}`),
    el('div', { class: 'cl-acoes' }, el('a', { class: 'btn btn-primary', href: `/?projeto=${p.projetoId}` }, 'Criar arte e kit')))));
}
chegaram().catch((x) => aviso(x.message));
setInterval(() => { if (!document.hidden) chegaram().catch(() => {}); }, 60_000);
$('cl-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { const { cliente } = await api('/api/clientes', Object.fromEntries(new FormData(e.target))); e.target.reset(); await abrir(cliente.id); }
  catch (x) { aviso(x.message); }
});
let tm; $('cl-busca').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => lista().catch((x) => aviso(x.message)), 250); });
lista().catch((x) => aviso(x.message));
