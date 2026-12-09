// Criador de sites. Tudo que vem do servidor entra como texto, nunca como HTML.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos.filter(Boolean)); return e; };
let siteId = '';
let verComputador = false;

async function api(url, opcoes) {
  const r = await fetch(url, opcoes);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}
const linhas = (txt) => txt.split('\n').map((l) => l.trim()).filter(Boolean);
const partes = (l) => l.split('|').map((x) => x.trim());

function brief() {
  return {
    igreja: $('st-igreja').value, tema: $('st-tema').value, subtitulo: $('st-sub').value, texto: $('st-texto').value, versiculo: $('st-versiculo').value,
    data: $('st-data').value, horario: $('st-horario').value, local: $('st-local').value, endereco: $('st-endereco').value, whatsapp: $('st-whatsapp').value,
    cor: $('st-cor').value, campanha: $('st-campanha').value, catalogo: $('st-catalogo').checked,
    programacao: linhas($('st-prog').value).map(partes).map(([quando = '', titulo = '', detalhe = '']) => (titulo ? { quando, titulo, detalhe } : { quando: '', titulo: quando, detalhe: '' })),
    perguntas: linhas($('st-perg').value).map(partes).filter((p) => p[0] && p[1]).map(([p, r]) => ({ p, r })),
  };
}

const NIVEL = { ok: 'Aprovado', atencao: 'Atenção', reprovado: 'Reprovado' };

function escalar() {
  for (const t of document.querySelectorAll('.st-tela')) {
    const f = t.querySelector('iframe');
    t.classList.toggle('desk', verComputador);
    f.style.transform = verComputador ? `scale(${t.clientWidth / 1440})` : '';
    if (verComputador) t.style.height = `${900 * t.clientWidth / 1440}px`; else t.style.height = '';
  }
}

function desenhar(r) {
  siteId = r.id;
  $('st-grade').replaceChildren(...r.propostas.map((p) => {
    const f = p.fiscal;
    const falhas = f.itens.filter((i) => !i.ok);
    const baixar = f.situacao === 'reprovado'
      ? el('span', { className: 'st-nota', textContent: 'Reprovada pelo fiscal: corrija antes de baixar.' })
      : el('a', { className: 'btn btn-primary', href: p.zip, textContent: 'Baixar site (ZIP)' });
    return el('article', { className: 'st-prop' },
      el('h3', { textContent: p.nome }),
      el('span', { className: `st-selo ${f.situacao}`, textContent: `Fiscal: ${NIVEL[f.situacao]}` }),
      el('div', { className: 'st-tela' }, el('iframe', { src: p.url, title: `Prévia ${p.nome}`, loading: 'lazy', sandbox: 'allow-scripts allow-popups' })),
      falhas.length ? el('ul', {}, ...falhas.map((i) => el('li', { textContent: `${i.nome}${i.detalhe ? `: ${i.detalhe}` : ''}` }))) : el('p', { className: 'st-nota', textContent: `${f.itens.length} verificações feitas, nenhuma falhou.` }),
      el('div', { className: 'st-acoes' }, baixar, el('a', { className: 'btn btn-secondary', href: p.url, target: '_blank', rel: 'noopener', textContent: 'Abrir em tela cheia' })),
      el('p', { className: 'st-nota', textContent: `Não verificado: ${f.naoVerificado.join('; ')}.` }));
  }));
  $('st-resultado').hidden = false;
  $('st-gerar').textContent = 'Atualizar as propostas';
  requestAnimationFrame(escalar);
}

$('st-celular').addEventListener('click', () => {
  verComputador = !verComputador;
  $('st-celular').setAttribute('aria-pressed', String(verComputador));
  $('st-celular').textContent = verComputador ? 'Ver no celular' : 'Ver no computador';
  escalar();
});
addEventListener('resize', escalar);

$('st-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('st-gerar'), st = $('st-status'); b.disabled = true;
  st.textContent = 'Montando e testando as propostas. Leva cerca de 30 segundos.';
  try {
    const corpo = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(brief()) };
    let r = await api(siteId ? `/api/sites/${siteId}` : '/api/sites', corpo);
    const arq = $('st-imagem').files[0];
    if (arq) {
      r = await api(`/api/sites/${r.id}/imagem`, { method: 'POST', headers: { 'content-type': arq.type || 'application/octet-stream' }, body: arq });
      $('st-imagem').value = '';
    }
    desenhar(r);
    st.textContent = 'Prontas. Veja abaixo.';
    $('st-resultado').scrollIntoView({ block: 'start' });
  } catch (x) { st.textContent = x.message; }
  b.disabled = false;
});

// ---- Prévia ao vivo: salva um rascunho (sem fiscal) e recarrega o quadro; leva menos de um segundo ----
let temporizador = 0, seq = 0, escolhida = '';
const vivo = { frame: $('st-vivo-frame'), st: $('st-vivo-status'), sel: $('st-vivo-var') };
async function atualizarAoVivo() {
  const minha = ++seq, b = brief();
  if (b.igreja.trim().length < 2 || b.tema.trim().length < 2) { vivo.st.textContent = 'Preencha a igreja e o título.'; return; }
  vivo.st.textContent = 'Atualizando...';
  try {
    const r = await api('/api/sites/rascunho', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...b, id: siteId || undefined }) });
    if (minha !== seq) return;
    siteId = r.id;
    const atual = r.variantes.some((v) => v.variante === escolhida) ? escolhida : r.variantes[0].variante;
    vivo.sel.replaceChildren(...r.variantes.map((v) => el('option', { value: v.variante, textContent: v.nome, selected: v.variante === atual })));
    escolhida = atual;
    vivo.frame.src = `/api/sites/${r.id}/${atual}/index.html?v=${r.versao}`;
    vivo.st.textContent = 'Atualizado.';
  } catch (x) { if (minha === seq) vivo.st.textContent = x.message; }
}
const agendar = () => { clearTimeout(temporizador); temporizador = setTimeout(atualizarAoVivo, 700); };
$('st-form').addEventListener('input', agendar);
$('st-form').addEventListener('change', agendar);
vivo.sel.addEventListener('change', () => { escolhida = vivo.sel.value; atualizarAoVivo(); });
$('st-vivo-tela').addEventListener('click', () => {
  const cel = $('st-vivo').classList.toggle('cel');
  $('st-vivo-tela').setAttribute('aria-pressed', String(cel));
  $('st-vivo-tela').textContent = cel ? 'Ver no computador' : 'Ver no celular';
});

// ---- Briefing dirigido ----
const base64 = (arq) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = no; f.readAsDataURL(arq); });
$('st-organizar').addEventListener('click', async () => {
  const b = $('st-organizar'), st = $('st-org-status'); b.disabled = true; st.textContent = 'Lendo o pedido...';
  try {
    const txt = $('st-arqtxt').files[0];
    const texto = [$('st-bruto').value, txt ? await txt.text() : ''].filter(Boolean).join('\n\n');
    const au = $('st-audio').files[0];
    const j = await api('/api/sites/briefing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto, audio: au ? await base64(au) : '', mime: au?.type || '' }) });
    const c = j.campos, set = (id, v) => { if (v) $(id).value = v; };
    set('st-igreja', c.igreja); set('st-tema', c.tema); set('st-sub', c.subtitulo); set('st-texto', c.texto); set('st-versiculo', c.versiculo);
    set('st-data', c.data); set('st-horario', c.horario); set('st-local', c.local); set('st-endereco', c.endereco); set('st-whatsapp', c.whatsapp);
    set('st-prog', c.programacao.map((p) => [p.quando, p.titulo, p.detalhe].join(' | ')).join('\n'));
    set('st-perg', c.perguntas.map((q) => `${q.p} | ${q.r}`).join('\n'));
    st.textContent = `Formulário preenchido (${j.provedor}). Revise: o que não foi dito ficou em branco.`;
  } catch (x) { st.textContent = x.message; }
  b.disabled = false;
});

// ---- Preenchimento vindo de uma campanha (?campanha=) ou de um pedido (?projeto=) ----
(async () => {
  const q = new URLSearchParams(location.search);
  const { campanhas } = await api('/api/campanhas').catch(() => ({ campanhas: [] }));
  for (const c of campanhas.filter((x) => x.base.some((i) => (i.tipo === 'jpg' || i.tipo === 'png') && ['Arte quadrada', 'Feed', 'Story'].includes(i.funcao)))) $('st-campanha').append(el('option', { value: c.id, textContent: c.nome }));
  const camp = campanhas.find((c) => c.id === q.get('campanha'));
  if (camp) {
    $('st-campanha').value = [...$('st-campanha').options].some((o) => o.value === camp.id) ? camp.id : '';
    $('st-tema').value = camp.nome; $('st-data').value = camp.data || ''; $('st-versiculo').value = camp.versiculo || '';
    if (/^#[0-9a-f]{6}$/i.test(camp.cor || '')) $('st-cor').value = camp.cor;
  }
  if (/^\d{1,9}$/.test(q.get('projeto') || '')) {
    try {
      const j = await api(`/api/projetos/${q.get('projeto')}/prefill`), c = j.campos;
      $('st-igreja').value = c.marca || ''; $('st-tema').value = c.tema || ''; $('st-texto').value = (c.conteudo || '').slice(0, 1500);
      $('st-data').value = c.data || ''; $('st-local').value = c.local || '';
      if (/^#[0-9a-f]{6}$/i.test(c.cor || '')) $('st-cor').value = c.cor;
      $('st-status').textContent = 'Preenchido a partir do briefing do cliente. São respostas dele: revise tudo antes de gerar.';
    } catch (x) { $('st-status').textContent = x.message; }
  }
})();
