// Painel operacional. Todo texto vindo da API entra por textContent (nunca como HTML).
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem('ops:token') || '';
const setupToken = location.pathname === '/setup' ? new URLSearchParams(location.search).get('t') : null;
function el(tag, a = {}, ...kids) { const n = document.createElement(tag); for (const [k, v] of Object.entries(a)) { if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style') { for (const d of String(v).split(';')) { const [p, ...r] = d.split(':'); if (r.length) n.style.setProperty(p.trim(), r.join(':').trim()); } } else if (v != null && v !== false) n.setAttribute(k, v === true ? '' : v); } n.append(...kids.flat().filter((x) => x != null && x !== false)); return n; }
const aviso = (t) => { $('aviso').textContent = t; $('aviso').hidden = !t; };
async function api(url, corpo, auth) {
  const r = await fetch(url, corpo !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json', ...(auth && token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(corpo) } : { headers: auth && token ? { authorization: `Bearer ${token}` } : {} });
  const j = await r.json().catch(() => ({})); if (!r.ok) { if (r.status === 401) { token = ''; sessionStorage.removeItem('ops:token'); } throw new Error(j.erro || `Erro ${r.status}`); } return j;
}
const tag = (t, cls) => el('span', { class: `tag ${cls || ''}` }, t);
const cls = (e) => (e === 'concluido' || e === 'ativo' || e === 'aprovado' ? 'ok' : e === 'bloqueado' || e === 'sem resposta' || e === 'rejeitado' ? 'bad' : 'warn');
function cartaoAprovacao(a) {
  const info = `${a.tipo}${a.custo ? ` · custo: ${a.custo}` : ''}${a.tarefa ? ` · tarefa ${a.tarefa}` : ''}`;
  const acoes = a.estado === 'pendente'
    ? el('div', {}, el('label', { for: `n-${a.id}` }, 'Nota (opcional)'), el('input', { id: `n-${a.id}`, maxlength: 200 }),
      el('p', {}, el('button', { onclick: () => decidir(a.id, 'aprovado') }, 'Aprovar'), ' ', el('button', { class: 'sec', onclick: () => decidir(a.id, 'rejeitado') }, 'Rejeitar')),
      el('p', { class: 'sub' }, 'Aprovar aqui registra a sua decisão. A sessão do servidor ainda pode pedir a confirmação própria da ferramenta.'))
    : el('div', { class: 'sub' }, `Decidido em ${new Date(a.decididoEm).toLocaleString('pt-BR')}${a.nota ? ` · ${a.nota}` : ''}`);
  return el('div', { class: 'card cardm' }, el('b', {}, a.titulo), ' ', tag(a.estado, cls(a.estado)), el('div', { class: 'sub' }, info),
    a.detalhe ? el('p', {}, a.detalhe) : null, a.link ? el('p', {}, el('a', { href: a.link, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir link direto')) : null, acoes);
}
function render(s) {
  if (s.restrito) { $('titulo').textContent = 'Painel operacional'; $('atualizado').textContent = ''; $('login-box').hidden = !(s.auth.senhaDefinida); $('setup-box').hidden = !(setupToken && !s.auth.senhaDefinida); for (const id of ['progresso', 'servicos', 'tarefas']) if ($(id)) $(id).replaceChildren(); aviso(s.auth.senhaDefinida ? 'Entre com a senha para ver o painel.' : 'Senha do painel ainda não definida: peça à sessão do servidor o link de configuração (uso único).'); return; }
  $('titulo').textContent = `Painel operacional · ${s.produto}`; $('atualizado').textContent = `Atualizado ${new Date(s.geradoEm).toLocaleString('pt-BR')} · atualiza sozinho a cada 10 s · ${s.progresso.concluidas}/${s.progresso.total} tarefas concluídas`;
  $('login-box').hidden = !(s.auth.senhaDefinida && !token) ; $('setup-box').hidden = !(setupToken && !s.auth.senhaDefinida);
  if (!s.auth.senhaDefinida && !setupToken) aviso('Senha do painel ainda não definida: peça à sessão do servidor o link de configuração (uso único).'); else if (!token && s.auth.senhaDefinida) aviso('Modo leitura. Entre para decidir aprovações e gerar a cópia de recuperação.'); else aviso('');
  $('progresso').replaceChildren(...s.progresso.etapas.map((e) => el('div', { class: 'card' }, el('b', {}, e.nome), ` · ${e.ok}/${e.total} (${e.pct}%)`, el('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': e.pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('i', { style: `width:${e.pct}%` })))));
  $('aprovacoes').replaceChildren(...(s.aprovacoes.length ? s.aprovacoes.map(cartaoAprovacao) : [el('p', { class: 'sub' }, 'Nenhuma aprovação pedida.')]));
  const r = s.recursos;
  $('servicos').replaceChildren(...s.servicos.map((v) => el('div', { class: 'card' }, el('b', {}, v.nome), el('div', {}, tag(v.estado, cls(v.estado)), ` porta ${v.porta}${v.gerenciado ? '' : ' · só observado'}`))),
    el('div', { class: 'card' }, el('b', {}, 'Host'), el('div', { class: 'sub' }, `Memória livre ${r.memoriaLivreGB}/${r.memoriaTotalGB} GB · carga ${r.carga1m} (${r.cpus} CPUs)${r.disco ? ` · disco livre ${r.disco.livreGB}/${r.disco.totalGB} GB` : ''}`)));
  const d = s.diagnostico, b = s.backups;
  $('seguranca').replaceChildren(
    el('div', { class: 'card' }, el('b', {}, 'Backups cifrados'), el('div', { class: 'sub' }, b.indisponivel ? 'Sem dados neste servidor (nenhum backup configurado).' : `${b.total} arquivo(s) · último há ${b.horasDesdeUltimo ?? '—'} h`)),
    el('div', { class: 'card' }, el('b', {}, 'Último diagnóstico'), el('div', { class: 'sub' }, d ? `${new Date(d.em).toLocaleString('pt-BR')} · ${d.alertas ? 'COM ALERTAS' : 'sem alertas'}` : 'Ainda não executado.'), ...(d?.itens || []).filter((i) => i.startsWith('ALERTA')).map((i) => el('div', { class: 'sub' }, i))));
  const c = s.custos;
  $('custos').replaceChildren(el('div', { class: 'card' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Item', 'Tipo', 'Valor', 'Situação'].map((h) => el('th', {}, h)))), el('tbody', {}, ...c.itens.map((i) => el('tr', {}, el('td', {}, i.item), el('td', {}, i.tipo), el('td', {}, i.valor ?? 'a definir'), el('td', {}, i.situacao)))))),
    el('p', { class: 'sub' }, c.ia.disponivel ? `Gasto real com IA (razão local): US$ ${c.ia.acumuladoUSD}` : 'Gasto com IA: razão indisponível neste servidor.'),
    el('details', {}, el('summary', {}, 'Opções de armazenamento externo (estimativas de preço público; confirmar antes de contratar)'), el('table', {}, el('thead', {}, el('tr', {}, ...['Opção', 'Custo estimado', 'Observação'].map((h) => el('th', {}, h)))), el('tbody', {}, ...c.opcoesBackup.map((o) => el('tr', {}, el('td', {}, o.nome), el('td', {}, o.custo), el('td', {}, o.obs)))))));
  $('tarefas').replaceChildren(...s.tarefas.map((t) => el('tr', {}, el('td', {}, t.id), el('td', {}, t.titulo, t.depende.length ? el('div', { class: 'sub' }, `depende de ${t.depende.join(', ')}`) : null, t.erro ? el('div', { class: 'sub' }, `erro: ${t.erro}`) : null), el('td', {}, t.dono), el('td', {}, tag(t.estado, cls(t.estado)), t.lease ? el('div', { class: 'sub' }, `com ${t.lease.agente}`) : null), el('td', {}, String(t.evidencias)))));
}
async function decidir(id, decisao) { try { await api(`/api/aprovacoes/${id}/decidir`, { decisao, nota: $(`n-${id}`)?.value || '' }, true); await atualizar(); } catch (e) { aviso(e.message); } }
async function atualizar() { try { render(await api('/api/estado', undefined, true)); } catch (e) { aviso(`Sem resposta do painel: ${e.message}`); } }
$('entrar').addEventListener('click', async () => { try { token = (await api('/api/login', { senha: $('senha').value })).token; sessionStorage.setItem('ops:token', token); $('senha').value = ''; await atualizar(); } catch (e) { aviso(e.message); } });
$('definir').addEventListener('click', async () => { try { await api(`/api/setup/${encodeURIComponent(setupToken)}`, { senha: $('nova').value }); $('nova').value = ''; history.replaceState(null, '', '/'); aviso('Senha definida. Entre para continuar.'); await atualizar(); } catch (e) { aviso(e.message); } });
$('rgerar').addEventListener('click', async () => { try { const j = await api('/api/backup/recuperacao', { senha: $('rs').value, confirmacao: $('rc').value }, true); $('rs').value = ''; $('rc').value = ''; await atualizar(); aviso(j.mensagem); } catch (e) { aviso(e.message); } });
$('rbaixar').addEventListener('click', async () => { try { const r = await fetch('/api/backup/recuperacao.enc', { headers: { authorization: `Bearer ${token}` } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Indisponível.'); const u = URL.createObjectURL(await r.blob()); el('a', { href: u, download: 'chave-backup-recuperacao.enc' }).click(); setTimeout(() => URL.revokeObjectURL(u), 2000); } catch (e) { aviso(e.message); } });
atualizar(); setInterval(atualizar, 10_000);
