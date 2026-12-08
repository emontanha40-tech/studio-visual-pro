// Tela 09 · Gerador de Slides PRO
const $ = (id) => document.getElementById(id);
const anexos = []; // {id, nome, uso, tipo} | {nome, erro}
let logoId = null;
let ultimaSemente = null;
let preset = 'cinematico';

const USO = { midia: 'imagem/vídeo', audio: 'áudio → texto', texto: 'conteúdo', logo: 'logo' };
const PRESETS_PADRAO = [
  { id: 'cinematico', nome: 'Cinemático', desc: 'Luz, profundidade e câmera lenta.' },
  { id: 'palco', nome: 'Palco', desc: 'Contraste forte, para telão.' },
  { id: 'editorial', nome: 'Editorial', desc: 'Claro, elegante e respirado.' },
  { id: 'documentario', nome: 'Documentário', desc: 'Fotos e vídeos reais em primeiro plano.' },
  { id: 'surpresa', nome: 'Surpresa', desc: 'O diretor de arte decide tudo.' },
];

async function enviar(file, papel = '') {
  const q = new URLSearchParams({ nome: file.name || 'arquivo' });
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
    if (anexos.length >= 12) { $('sp-status').textContent = 'Limite de 12 arquivos.'; break; }
    const item = { nome: f.name, pendente: true };
    anexos.push(item); desenhar();
    try { Object.assign(item, await enviar(f), { pendente: false }); } catch (e) { Object.assign(item, { erro: e.message, pendente: false }); }
    desenhar();
  }
}

$('sp-files').addEventListener('change', (e) => { adicionar([...e.target.files]); e.target.value = ''; });
$('sp-files-conteudo').addEventListener('change', (e) => { adicionar([...e.target.files]); e.target.value = ''; });
const drop = $('sp-drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => adicionar([...e.dataTransfer.files]));

// ---- Gravação de áudio (vira anexo, transcrito e refinado no servidor) ----
let gravador = null, pedacos = [], inicio = 0, relogio = null;
const btnRec = $('sp-gravar');
if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
  btnRec.hidden = true;
} else {
  btnRec.addEventListener('click', async () => {
    if (gravador?.state === 'recording') { gravador.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      gravador = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
      pedacos = [];
      gravador.ondataavailable = (e) => e.data.size && pedacos.push(e.data);
      gravador.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(relogio);
        btnRec.setAttribute('aria-pressed', 'false'); btnRec.textContent = '🎙️ Gravar áudio';
        const mime = (gravador.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(pedacos, { type: mime });
        $('sp-rec-status').textContent = '';
        const n = anexos.filter((a) => /^gravacao-/.test(a.nome)).length + 1;
        adicionar([new File([blob], `gravacao-${n}.${mime.includes('mp4') ? 'm4a' : 'webm'}`, { type: mime })]);
      };
      gravador.start();
      inicio = Date.now();
      btnRec.setAttribute('aria-pressed', 'true'); btnRec.textContent = '⏹ Parar e enviar';
      relogio = setInterval(() => {
        const s = Math.floor((Date.now() - inicio) / 1000);
        $('sp-rec-status').textContent = `Gravando ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        if (s >= 600) gravador.stop(); // até 10 minutos por gravação
      }, 500);
    } catch {
      $('sp-rec-status').textContent = 'Não foi possível usar o microfone. Confira a permissão do navegador.';
    }
  });
}

$('sp-logo').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  logoId = null;
  if (!f) return;
  $('sp-logo-status').textContent = 'Enviando…';
  try { logoId = (await enviar(f, 'logo')).id; $('sp-logo-status').textContent = 'Logo pronta.'; } catch (err) { $('sp-logo-status').textContent = err.message; }
});

// ---- Presets ----
function desenharPresets(lista) {
  const box = $('sp-presets');
  box.replaceChildren(...lista.map((p) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sp-preset'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(p.id === preset));
    const t = document.createElement('strong'); t.textContent = p.nome;
    const d = document.createElement('span'); d.textContent = p.desc;
    b.append(t, d);
    b.onclick = () => { preset = p.id; box.querySelectorAll('.sp-preset').forEach((x) => x.setAttribute('aria-checked', String(x === b))); };
    return b;
  }));
}
desenharPresets(PRESETS_PADRAO);

// ---- Kit de comunicação ----
const kitMarcadas = () => [...document.querySelectorAll('#sp-kit input:checked')].map((i) => i.value);
const atualizarKit = () => {
  const n = kitMarcadas().length;
  $('sp-kit-campos').hidden = !n;
  $('sp-gerar').textContent = n ? `Gerar apresentação + ${n} peça${n > 1 ? 's' : ''}` : 'Gerar apresentação';
};
document.querySelectorAll('#sp-kit input').forEach((i) => i.addEventListener('change', atualizarKit));
document.querySelectorAll('[data-pacote]').forEach((b) => b.addEventListener('click', () => {
  const ids = b.dataset.pacote.split(',').filter(Boolean);
  document.querySelectorAll('#sp-kit input').forEach((i) => { i.checked = ids.includes(i.value); });
  atualizarKit();
$('sp-tema').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !$('sp-gerar').disabled) { e.preventDefault(); $('sp-gerar').click(); } });
}));
atualizarKit();
$('sp-copiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('sp-prompt').textContent); $('sp-copiar').textContent = 'Copiado!'; } catch { $('sp-copiar').textContent = 'Selecione e copie o texto acima'; }
  setTimeout(() => { $('sp-copiar').textContent = 'Copiar prompt base'; }, 2500);
});

async function gerar(novaVersao = false) {
  const tema = $('sp-tema').value.trim();
  if (tema.length < 3) { $('sp-status').textContent = 'Informe o tema.'; $('sp-tema').focus(); return; }
  if (gravador?.state === 'recording') { $('sp-status').textContent = 'Pare a gravação antes de gerar.'; return; }
  if (anexos.some((a) => a.pendente)) { $('sp-status').textContent = 'Aguarde os arquivos terminarem de converter.'; return; }
  const corpo = {
    tema, conteudo: $('sp-conteudo').value, publico: $('sp-publico').value, marca: $('sp-marca').value,
    boasVindas: $('sp-boas').value, cor: $('sp-cor').value, duracaoMin: Number($('sp-duracao').value) || 20,
    anexos: anexos.filter((a) => a.id).map((a) => a.id), preset, direcao: $('sp-direcao').value,
  };
  if (logoId) corpo.logo = logoId;
  const pecas = kitMarcadas();
  if (pecas.length) {
    corpo.kit = { pecas, responsavel: $('sp-k-resp').value, prazo: $('sp-k-prazo').value, data: $('sp-k-data').value, local: $('sp-k-local').value,
      whatsapp: $('sp-k-whats').value, grafica: $('sp-k-grafica').value, refinamentos: $('sp-k-ref').value };
  }
  if (novaVersao && ultimaSemente != null) corpo.semente = (ultimaSemente + 7919) % 1e9;
  $('sp-gerar').disabled = true; $('sp-outra').disabled = true;
  $('sp-prog').hidden = false; $('sp-result').hidden = true;
  $('sp-status').textContent = `Transcrevendo, refinando a ideia e montando as cenas${pecas.length ? ' e o kit' : ''}… pode levar 1 a 3 minutos.`;
  try {
    const r = await fetch('/api/slides-pro/gerar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Falha ao gerar.');
    ultimaSemente = j.semente;
    $('sp-baixar').href = j.downloadUrl;
    $('sp-baixar').setAttribute('download', j.arquivo);
    $('sp-web').hidden = $('sp-web-baixar').hidden = !j.webUrl;
    if (j.webUrl) {
      $('sp-web').href = j.webUrl;
      $('sp-web-baixar').href = j.webUrl + '?baixar=1';
      $('sp-web-baixar').setAttribute('download', j.arquivoWeb);
    }
    $('sp-kit-zip').hidden = !j.kitUrl;
    if (j.kitUrl) { $('sp-kit-zip').href = j.kitUrl; $('sp-kit-zip').setAttribute('download', j.arquivoKit); }
    $('sp-prompt').textContent = j.promptBase || '';
    const ia = j.provedores?.roteiro === 'local' ? 'roteirizador local (sem IA configurada)' : `refino: ${j.provedores?.refino || '—'} · roteiro: ${j.provedores?.roteiro}`;
    const imgs = (j.imagensIa ? ` · ${j.imagensIa} fundo(s) por IA` : '') + (j.kit ? ` · kit com ${j.kit.pecas.length} peça(s)` : '');
    $('sp-info').textContent = `${j.slides.length} slides · estilo ${j.preset} · ${(j.bytes / 1048576).toFixed(1)} MB · ${ia}${imgs}` + (j.avisos?.length ? ' · avisos: ' + j.avisos.join(' ') : '');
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
  if (Array.isArray(j.presets) && j.presets.length) desenharPresets(j.presets);
  const nomes = { ceo: 'Hub de IAs (Assessor Studio)', anthropic: 'Claude', gemini: 'Gemini', openai: 'ChatGPT' };
  const ativos = Object.keys(j.provedores || {}).map((k) => nomes[k] || k);
  const extra = [
    j.audio?.provedores?.length ? 'áudio transcrito' : 'áudio indisponível (sem IA de transcrição)',
    j.imagens?.limite ? `até ${j.imagens.limite} fundos por IA` : 'fundos por IA desligados',
  ].join(' · ');
  $('sp-modo').textContent = ativos.length
    ? `IAs ativas no servidor: ${ativos.join(', ')} · ${extra}. O resultado é sempre validado pelas regras do SVP.`
    : 'Nenhuma IA configurada no servidor: será usado o roteirizador local (cenas e animações completas, texto menos refinado; áudios não são transcritos).';
}).catch(() => { $('sp-modo').textContent = ''; });
