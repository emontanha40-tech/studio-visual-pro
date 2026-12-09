// Tela do Cérebro. Tudo que vem do servidor entra como texto (textContent), nunca como HTML.
const $ = (id) => document.getElementById(id);
const NOMES = { tudo: 'Tudo', artes: 'Artes', slides: 'Slides', site: 'Sites' };

async function api(url, opcoes) {
  const r = await fetch(url, opcoes);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Falha (${r.status})`);
  return j;
}

function cartao(i) {
  const li = document.createElement('li');
  li.className = ['DNA da igreja', 'Radar oficial'].includes(i.titulo) ? 'cb-item cb-dna' : 'cb-item';
  if (i.previa) { const img = document.createElement('img'); img.src = `/api/cerebro/${i.id}/previa`; img.alt = i.titulo; img.loading = 'lazy'; li.append(img); }
  const corpo = document.createElement('div');
  const t = document.createElement('strong'); t.textContent = i.titulo;
  const d = document.createElement('p');
  d.textContent = i.tipo === 'texto' ? i.texto.slice(0, ['DNA da igreja', 'Radar oficial'].includes(i.titulo) ? 2400 : 180) : [i.perfil?.identidade?.estilo, i.perfil?.identidade?.tom].filter(Boolean).join(' · ') || 'Estilo lido do arquivo';
  const e = document.createElement('p'); e.textContent = `${i.tipo === 'texto' ? 'Regra' : 'Referência'} · vale para ${NOMES[i.escopo] || 'Tudo'}`;
  const x = document.createElement('button'); x.type = 'button'; x.className = 'btn btn-secondary'; x.textContent = 'Esquecer';
  x.onclick = async () => {
    if (!confirm(`O motor deixa de usar "${i.titulo}". Confirma?`)) return;
    await api(`/api/cerebro/${i.id}`, { method: 'DELETE' });
    await carregar();
  };
  corpo.append(t, d, e, x);
  li.append(corpo);
  return li;
}

async function carregar() {
  const { itens } = await api('/api/cerebro');
  $('cb-lista').replaceChildren(...itens.map(cartao));
  $('cb-vazio').hidden = itens.length > 0;
  $('cb-total').textContent = itens.length ? `(${itens.length})` : '';
}

$('cb-arquivos').addEventListener('change', async (ev) => {
  const arquivos = [...ev.target.files];
  const escopo = $('cb-escopo-ref').value;
  const falhas = [];
  let n = 0;
  ev.target.disabled = true;
  for (const f of arquivos) {
    $('cb-status-ref').textContent = `Lendo ${++n} de ${arquivos.length}: ${f.name}…`;
    try {
      await api(`/api/cerebro/referencia?nome=${encodeURIComponent(f.name)}&escopo=${escopo}`, { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f });
      await carregar();
    } catch (e) { falhas.push(`${f.name}: ${e.message}`); }
  }
  $('cb-status-ref').textContent = falhas.length ? `Não guardei: ${falhas.join(' | ')}` : 'Aprendido. Já vale na próxima criação.';
  ev.target.value = '';
  ev.target.disabled = false;
});

$('cb-guardar').addEventListener('click', async () => {
  try {
    await api('/api/cerebro/texto', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ titulo: $('cb-titulo').value, texto: $('cb-texto').value, escopo: $('cb-escopo-txt').value }) });
    $('cb-titulo').value = ''; $('cb-texto').value = '';
    $('cb-status-txt').textContent = 'Guardado. Já vale na próxima criação.';
    await carregar();
  } catch (e) { $('cb-status-txt').textContent = e.message; }
});

$('cb-investigar').addEventListener('click', async (ev) => {
  ev.target.disabled = true;
  $('cb-status-dna').textContent = 'Investigando o que está guardado…';
  try {
    const r = await api('/api/cerebro/dna', { method: 'POST' });
    $('cb-status-dna').textContent = `DNA escrito a partir de ${r.evidencias} evidências. Leia abaixo e apague se algo não for verdade.`;
    await carregar();
  } catch (e) { $('cb-status-dna').textContent = e.message; }
  ev.target.disabled = false;
});

carregar().catch((e) => { $('cb-status-ref').textContent = e.message; });

// ---- Logo oficial ----
function mostrarLogo() {
  const img = $('cb-logo-previa');
  img.onload = () => { img.hidden = false; $('cb-status-logo').textContent = 'Logo oficial cadastrada.'; };
  img.onerror = () => { img.hidden = true; $('cb-status-logo').textContent = 'Nenhuma logo cadastrada ainda.'; };
  fetch('/api/iasd').then((r) => r.json()).then((o) => { if (o.temLogoOficial) img.src = `/api/cerebro/logo?${Date.now()}`; else img.onerror(); });
}
$('cb-logo').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { await api('/api/cerebro/logo', { method: 'POST', headers: { 'content-type': 'image/png' }, body: f }); mostrarLogo(); }
  catch (err) { $('cb-status-logo').textContent = err.message; }
  e.target.value = '';
});
mostrarLogo();
