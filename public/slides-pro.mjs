// Tela 09 · Gerador de Slides PRO
const $ = (id) => document.getElementById(id);
const anexos = []; // {id, nome, uso, tipo} | {nome, erro}
let logoId = null;
let ultimaSemente = null;

const USO = { tela: 'iPhone', foto: 'capa', texto: 'conteúdo', logo: 'logo' };

async function enviar(file, papel = '') {
  const q = new URLSearchParams({ nome: file.name });
  if (papel) q.set('papel', papel);
  const r = await fetch('/api/slides-pro/anexos?' + q, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || 'Falha no envio.');
  return j.anexo;
}

function desenhar() {
  const ul = $('sp-list');
  ul.replaceChildren(...anexos.map((a, i) => {
    const li = document.createElement('li');
    const nome = document.createElement('span');
    nome.textContent = a.nome;
    const tag = document.createElement('span');
    tag.className = 'sp-tag' + (a.erro ? ' erro' : '');
    tag.textContent = a.erro ? a.erro : a.pendente ? 'convertendo…' : USO[a.uso] || a.tipo;
    const x = document.createElement('button');
    x.className = 'sp-x'; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', `Remover ${a.nome}`);
    x.onclick = () => { anexos.splice(i, 1); desenhar(); };
    li.append(nome, tag, x);
    return li;
  }));
}

async function adicionar(files) {
  for (const f of files) {
    if (anexos.length >= 12) break;
    const item = { nome: f.name, pendente: true };
    anexos.push(item); desenhar();
    try { Object.assign(item, await enviar(f), { pendente: false }); } catch (e) { Object.assign(item, { erro: e.message, pendente: false }); }
    desenhar();
  }
}

$('sp-files').addEventListener('change', (e) => { adicionar([...e.target.files]); e.target.value = ''; });
const drop = $('sp-drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => adicionar([...e.dataTransfer.files]));

$('sp-logo').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  logoId = null;
  if (!f) return;
  $('sp-logo-status').textContent = 'Enviando…';
  try { logoId = (await enviar(f, 'logo')).id; $('sp-logo-status').textContent = 'Logo pronta.'; } catch (err) { $('sp-logo-status').textContent = err.message; }
});

async function gerar(novaVersao = false) {
  const tema = $('sp-tema').value.trim();
  if (tema.length < 3) { $('sp-status').textContent = 'Informe o tema.'; $('sp-tema').focus(); return; }
  if (anexos.some((a) => a.pendente)) { $('sp-status').textContent = 'Aguarde os arquivos terminarem de converter.'; return; }
  const corpo = {
    tema, conteudo: $('sp-conteudo').value, publico: $('sp-publico').value, marca: $('sp-marca').value,
    boasVindas: $('sp-boas').value, cor: $('sp-cor').value, duracaoMin: Number($('sp-duracao').value) || 20,
    anexos: anexos.filter((a) => a.id).map((a) => a.id),
  };
  if (logoId) corpo.logo = logoId;
  if (novaVersao && ultimaSemente != null) corpo.semente = (ultimaSemente + 7919) % 1e9;
  $('sp-gerar').disabled = true; $('sp-outra').disabled = true;
  $('sp-prog').hidden = false; $('sp-result').hidden = true;
  $('sp-status').textContent = 'Refinando a ideia e montando os slides… pode levar 1 a 2 minutos.';
  try {
    const r = await fetch('/api/slides-pro/gerar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Falha ao gerar.');
    ultimaSemente = j.semente;
    $('sp-baixar').href = j.downloadUrl;
    $('sp-baixar').setAttribute('download', j.arquivo);
    const ia = j.provedores?.roteiro === 'local' ? 'roteirizador local (sem IA configurada)' : `refino: ${j.provedores?.refino || '—'} · roteiro: ${j.provedores?.roteiro}`;
    $('sp-info').textContent = `${j.slides.length} slides · ${(j.bytes / 1048576).toFixed(1)} MB · ${ia}` + (j.avisos?.length ? ' · avisos: ' + j.avisos.join(' ') : '');
    $('sp-slides').replaceChildren(...j.slides.map((s, i) => { const li = document.createElement('li'); li.textContent = `${i + 1}. ${s.titulo || s.tipo}`; return li; }));
    $('sp-result').hidden = false;
    $('sp-status').textContent = 'Pronto!';
  } catch (e) {
    $('sp-status').textContent = e.message;
  } finally {
    $('sp-gerar').disabled = false; $('sp-outra').disabled = false; $('sp-prog').hidden = true;
  }
}
$('sp-gerar').addEventListener('click', () => gerar(false));
$('sp-outra').addEventListener('click', () => gerar(true));

fetch('/api/slides-pro/status').then((r) => r.json()).then((j) => {
  const nomes = { anthropic: 'Claude', gemini: 'Gemini', openai: 'ChatGPT' };
  const ativos = Object.keys(j.provedores || {}).map((k) => nomes[k] || k);
  $('sp-modo').textContent = ativos.length
    ? `IAs ativas no servidor: ${ativos.join(', ')}. O resultado é sempre validado pelas regras do SVP.`
    : 'Nenhuma chave de IA configurada no servidor: será usado o roteirizador local (estrutura e animações completas, texto menos refinado).';
}).catch(() => { $('sp-modo').textContent = ''; });
