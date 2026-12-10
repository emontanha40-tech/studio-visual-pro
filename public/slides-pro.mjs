import { montarQuem } from './quem.mjs';
// Tela 09 · Gerador de Slides PRO
import { montarChat, CSS_CHAT } from '/ceo-chat.mjs';
const $ = (id) => document.getElementById(id);
const anexos = []; // {id, nome, uso, tipo} | {nome, erro}
let logoId = null;
const refs = []; // modelos de referência enviados: { id, nome }
let ultimaSemente = null;
let preset = ''; // vazio: o motor decide o estilo; só muda se a pessoa escolher nos ajustes manuais

const USO = { midia: 'imagem/vídeo', audio: 'áudio → texto', texto: 'conteúdo', logo: 'logo' };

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
        btnRec.setAttribute('aria-pressed', 'false'); btnRec.textContent = 'Gravar áudio';
        const mime = (gravador.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(pedacos, { type: mime });
        $('sp-rec-status').textContent = '';
        const n = anexos.filter((a) => /^gravacao-/.test(a.nome)).length + 1;
        adicionar([new File([blob], `gravacao-${n}.${mime.includes('mp4') ? 'm4a' : 'webm'}`, { type: mime })]);
      };
      gravador.start();
      inicio = Date.now();
      btnRec.setAttribute('aria-pressed', 'true'); btnRec.textContent = 'Parar e enviar';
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

$('sp-ref').addEventListener('change', async (e) => {
  const st = $('sp-ref-resultado');
  for (const f of [...e.target.files].slice(0, 3)) {
    st.textContent = `Enviando ${f.name}…`;
    try { const a = await enviar(f, 'referencia'); refs.push({ id: a.id, nome: a.nome }); st.textContent = `Modelo "${a.nome}" pronto${a.aviso ? ' (' + a.aviso + ')' : ''}.`; } catch (err) { st.textContent = err.message; }
  }
  e.target.value = ''; $('sp-ref-analisar').hidden = !refs.length;
});
$('sp-ref-analisar').addEventListener('click', async () => {
  const st = $('sp-ref-resultado'); $('sp-ref-analisar').disabled = true; st.textContent = 'Interpretando…';
  try {
    const out = [];
    for (const m of refs) {
      const r = await fetch(`/api/slides-pro/referencia/${m.id}/analisar`, { method: 'POST' }); const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || 'Falha ao interpretar.');
      const p = j.perfil;
      out.push(`${m.nome} (${p.origem}${j.cache ? ', em cache' : ''}): ${[p.identidade.estilo, p.tipografia.pareamento || p.tipografia.titulo, p.paleta.map((c) => c.hex).join(' '), p.espacamentos.margens && 'margens ' + p.espacamentos.margens].filter(Boolean).join(' · ')}${j.custo?.usd != null ? ` · custo US$ ${j.custo.usd}` : ''}${(j.avisos || []).length ? ' · ' + j.avisos.join(' ') : ''}`);
    }
    st.textContent = out.join('\n');
  } catch (err) { st.textContent = err.message; } finally { $('sp-ref-analisar').disabled = false; }
});

$('sp-logo').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  logoId = null;
  if (!f) return;
  $('sp-logo-status').textContent = 'Enviando…';
  try { logoId = (await enviar(f, 'logo')).id; $('sp-logo-status').textContent = 'Logo pronta.'; } catch (err) { $('sp-logo-status').textContent = err.message; }
});

// ---- Kit de comunicação: modelos crus (o esqueleto de cada peça, na proporção real) ----
// Formas em % da peça: [tipo, x, y, w, h, rótulo]. Tipos: f=foto/cena, t=título, s=texto, b=botão, l=logo, c=círculo, x=linhas de escrita.
const MODELOS = [
  ['Apresentação', [['apresentacao', 'Slides (PowerPoint + web)', '1920×1080 · sempre incluída', 16 / 9, [['f', 0, 0, 100, 100, ''], ['l', 6, 8, 14, 8, 'logo'], ['t', 20, 40, 60, 14, 'TÍTULO'], ['s', 30, 58, 40, 6, 'subtítulo']]]]],
  ['Entrega ao cliente', [
    ['sermonario', 'Sermonário (PDF)', 'conteúdo em blocos e tópicos · texto original no fim', 2 / 3, [['l', 10, 6, 40, 5, 'logo'], ['t', 10, 14, 80, 8, 'TEMA'], ['s', 10, 26, 8, 5, '01'], ['x', 22, 26, 68, 20, ''], ['s', 10, 52, 8, 5, '02'], ['x', 22, 52, 68, 20, '']]],
    ['em-branco', 'Apresentação em branco', 'PowerPoint + web · mesma identidade, sem conteúdo', 16 / 9, [['f', 0, 0, 100, 100, ''], ['t', 20, 38, 60, 14, 'Título do slide'], ['s', 30, 58, 40, 6, 'Preencha aqui']]],
  ]],
  ['Redes sociais', [
    ['feed', 'Feed', '1080×1350 · 4:5', 4 / 5, [['f', 0, 0, 100, 55, 'cena'], ['l', 6, 5, 22, 5, 'logo'], ['t', 6, 60, 80, 12, 'TÍTULO'], ['s', 6, 75, 60, 5, 'apoio'], ['b', 6, 85, 50, 7, 'chamada']]],
    ['story', 'Story', '1080×1920 · 9:16', 9 / 16, [['f', 0, 0, 100, 50, 'cena'], ['t', 8, 54, 84, 12, 'TÍTULO'], ['s', 8, 68, 70, 5, 'apoio'], ['b', 8, 78, 60, 5, 'chamada']]],
    ['whatsapp', 'WhatsApp', '1080×1080 · 1:1', 1, [['f', 0, 0, 100, 100, ''], ['l', 8, 8, 24, 7, 'logo'], ['t', 8, 40, 84, 16, 'TÍTULO'], ['b', 8, 78, 50, 9, 'chamada']]],
  ]],
  ['Telão e vídeo', [
    ['screen', 'Telão (imagem)', '1920×1080 · overscan 10%', 16 / 9, [['f', 0, 0, 100, 100, ''], ['t', 15, 36, 70, 18, 'TÍTULO'], ['s', 30, 60, 40, 7, 'subtítulo']]],
    ['telao-animado', 'Telão animado', 'HTML em loop + MP4 · fundo flutuante', 16 / 9, [['f', 0, 0, 100, 100, ''], ['c', 12, 18, 22, 38, ''], ['c', 70, 50, 20, 36, ''], ['t', 22, 38, 56, 18, 'SÉRIE'], ['s', 34, 62, 32, 6, '∞ loop']]],
    ['teaser', 'Teaser 60 s', 'MP4 16:9 · 6 cenas de 10 s', 16 / 9, [['f', 0, 0, 100, 100, ''], ['s', 4, 6, 92, 10, '1 · 2 · 3 · 4 · 5 · 6'], ['t', 10, 36, 60, 18, 'CENA'], ['s', 10, 62, 40, 7, '0:60']]],
    ['timer', 'Temporizador 2 min', 'MP4 + HTML · 1920×1080', 16 / 9, [['f', 0, 0, 100, 100, ''], ['s', 34, 20, 32, 7, 'começamos em'], ['t', 26, 34, 48, 30, '2:00'], ['s', 36, 70, 28, 6, 'tema']]],
  ]],
  ['Impressos', [
    ['invitation', 'Convite frente e verso', 'PDF com sangria e corte', 2 / 3, [['f', 0, 0, 100, 60, 'frente'], ['t', 8, 64, 84, 12, 'TÍTULO'], ['s', 8, 80, 70, 5, 'data · local']]],
    ['prayer', 'Bloco de oração', 'PDF · área de escrita', 2 / 3, [['l', 8, 5, 30, 6, 'logo'], ['t', 8, 14, 70, 8, 'PEDIDO'], ['x', 8, 28, 84, 64, '']]],
    ['decision', 'Cartão de decisão', 'PDF · campos', 3 / 2, [['l', 5, 8, 18, 12, 'logo'], ['t', 26, 8, 50, 14, 'DECISÃO'], ['x', 5, 34, 90, 58, '']]],
  ]],
  ['Ambientação', [
    ['backdrop', 'Backdrop', 'PDF · gabarito provisório', 2, [['f', 0, 0, 100, 100, ''], ['l', 6, 8, 12, 14, 'logo'], ['l', 82, 8, 12, 14, 'logo'], ['t', 25, 38, 50, 22, 'TÍTULO']]],
    ['wind', 'Wind banner', 'PDF · vertical', 1 / 3.5, [['f', 0, 0, 100, 100, ''], ['l', 15, 4, 70, 8, 'logo'], ['t', 10, 34, 80, 16, 'TÍTULO'], ['s', 10, 78, 80, 14, 'livre']]],
  ]],
];
function wire(r, formas) {
  const W = r >= 1 ? 160 : Math.round(112 * r), H = r >= 1 ? Math.round(160 / r) : 112;
  const px = (v, t) => (v / 100) * t;
  const el = formas.map(([k, x, y, w, h, rot]) => {
    const X = px(x, W), Y = px(y, H), w2 = px(w, W), h2 = px(h, H);
    const txt = rot ? `<text x="${X + w2 / 2}" y="${Y + h2 / 2 + 3}" text-anchor="middle" font-size="${Math.max(6, Math.min(10, h2 * 0.55))}" fill="${k === 'f' ? '#6b7a86' : k === 't' ? '#fff' : '#334155'}" font-family="system-ui" font-weight="${k === 't' ? 700 : 500}">${rot}</text>` : '';
    if (k === 'f') return `<rect x="${X}" y="${Y}" width="${w2}" height="${h2}" fill="#cfd8df"/><path d="M${X} ${Y + h2}L${X + w2 * 0.35} ${Y + h2 * 0.55}L${X + w2 * 0.6} ${Y + h2 * 0.8}L${X + w2 * 0.8} ${Y + h2 * 0.62}L${X + w2} ${Y + h2}Z" fill="#b8c4cd"/>${txt}`;
    if (k === 't') return `<rect x="${X}" y="${Y}" width="${w2}" height="${h2}" rx="2" fill="#0f766e"/>${txt}`;
    if (k === 'b') return `<rect x="${X}" y="${Y}" width="${w2}" height="${h2}" rx="${h2 / 2}" fill="#fff" stroke="#0f766e"/>${txt}`;
    if (k === 'l') return `<rect x="${X}" y="${Y}" width="${w2}" height="${h2}" rx="2" fill="none" stroke="#475569" stroke-dasharray="2 2"/>${txt}`;
    if (k === 'c') return `<circle cx="${X + w2 / 2}" cy="${Y + h2 / 2}" r="${Math.min(w2, h2) / 2}" fill="#0f766e" opacity=".22"/>`;
    if (k === 'x') return Array.from({ length: 6 }, (_, i) => `<line x1="${X}" x2="${X + w2}" y1="${Y + (i + 1) * h2 / 7}" y2="${Y + (i + 1) * h2 / 7}" stroke="#94a3b8"/>`).join('');
    return `<rect x="${X}" y="${Y}" width="${w2}" height="${h2}" rx="2" fill="#e2e8f0"/>${txt}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><rect width="${W}" height="${H}" rx="3" fill="#e8edf0" stroke="#94a3b8"/>${el}</svg>`;
}
$('sp-modelos').innerHTML = MODELOS.map(([grupo, itens]) => `<p class="sp-grupo">${grupo}</p><div class="sp-linha-m">${itens.map(([id, nome, med, r, formas]) =>
  id === 'apresentacao'
    ? `<div class="sp-modelo fixo"><span class="wire">${wire(r, formas)}</span><b>${nome}</b><small>${med}</small></div>`
    : `<label class="sp-modelo"><input type="checkbox" value="${id}"${['sermonario', 'em-branco'].includes(id) ? ' data-entrega' : ''}><span class="wire">${wire(r, formas)}</span><b>${nome}</b><small>${med}</small></label>`).join('')}</div>`).join('');

// ---- Kit de comunicação ----
const kitMarcadas = () => [...document.querySelectorAll('#sp-kit input:checked:not([data-entrega])')].map((i) => i.value);
const entregaMarcada = () => ({ sermonario: Boolean(document.querySelector('#sp-kit input[value="sermonario"]:checked')), emBranco: Boolean(document.querySelector('#sp-kit input[value="em-branco"]:checked')) });
const atualizarKit = () => {
  const n = kitMarcadas().length, e = entregaMarcada(), ne = Number(e.sermonario) + Number(e.emBranco);
  $('sp-kit-campos').hidden = !(n || ne);
  $('sp-gerar').textContent = n ? `Gerar apresentação + ${n} peça${n > 1 ? 's' : ''}` : ne ? 'Gerar apresentação + entrega ao cliente' : 'Gerar apresentação';
};
document.querySelectorAll('#sp-kit input').forEach((i) => i.addEventListener('change', atualizarKit));
document.querySelectorAll('[data-pacote]').forEach((b) => b.addEventListener('click', () => {
  const ids = b.dataset.pacote.split(',').filter(Boolean);
  document.querySelectorAll('#sp-kit input:not([data-entrega])').forEach((i) => { i.checked = ids.includes(i.value); });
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
    anexos: [...anexos.filter((a) => a.id).map((a) => a.id), ...refs.map((m) => m.id)].slice(0, 12), preset: preset || undefined, direcao: $('sp-direcao').value,
  };
  Object.assign(corpo, quem?.valores());
  if (logoId) corpo.logo = logoId;
  const pecas = kitMarcadas();
  const ent = entregaMarcada();
  if (pecas.length || ent.sermonario || ent.emBranco) {
    corpo.kit = { pecas, ...ent, responsavel: $('sp-k-resp').value, prazo: $('sp-k-prazo').value, data: $('sp-k-data').value, local: $('sp-k-local').value,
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
    $('sp-revisar').hidden = !j.revisao;
    if (j.revisao) $('sp-revisar').href = `/revisao?id=${j.id}`;
    $('sp-entrega-zip').hidden = !j.entregaUrl;
    if (j.entregaUrl) { $('sp-entrega-zip').href = j.entregaUrl; $('sp-entrega-zip').setAttribute('download', j.arquivoEntrega); }
    $('sp-kit-zip').hidden = !j.kitUrl;
    if (j.kitUrl) { $('sp-kit-zip').href = j.kitUrl; $('sp-kit-zip').setAttribute('download', j.arquivoKit); }
    $('sp-prompt').textContent = j.promptBase || '';
    const ia = j.provedores?.roteiro === 'local' ? 'roteirizador local (sem IA configurada)' : `refino: ${j.provedores?.refino || '—'} · roteiro: ${j.provedores?.roteiro}`;
    const imgs = (j.imagensIa ? ` · ${j.imagensIa} fundo(s) por IA` : '') + (j.kit ? ` · kit com ${j.kit.pecas.length} peça(s)` : '');
    const qa = j.revisao ? Object.values(j.revisao) : [];
    const qaTxt = qa.length ? ` · QA: ${qa.filter((x) => x.qa === 'aprovada_qa').length}/${qa.length} avaliadas por IA sem bloqueio; ${qa.filter((x) => x.qa === 'aprovada_geometria').length} só por geometria (aguardam aprovação humana)` : '';
    const gasto = j.consumo?.chamadas ? ` · IA: ${j.consumo.tokensEntrada + j.consumo.tokensSaida} tokens${j.consumo.custoUSD != null ? ` (US$ ${j.consumo.custoUSD})` : ''}` : '';
    const tempo = j.tempos?.total ? ` · ${Math.round(j.tempos.total)} s` : '';
    $('sp-info').textContent = `${j.slides.length} slides · estilo ${j.preset} · ${(j.bytes / 1048576).toFixed(1)} MB · ${ia}${imgs}${qaTxt}${gasto}${tempo}` + (j.avisos?.length ? ' · avisos: ' + j.avisos.join(' ') : '');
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

// ---- Chat do CEO: lê o briefing atual e aplica as alterações que ele preparar ----
const CAMPOS = { tema: 'sp-tema', conteudo: 'sp-conteudo', marca: 'sp-marca', publico: 'sp-publico', direcao: 'sp-direcao', data: 'sp-k-data', local: 'sp-k-local', whatsapp: 'sp-k-whats', responsavel: 'sp-k-resp', prazo: 'sp-k-prazo', grafica: 'sp-k-grafica', refinamentos: 'sp-k-ref' };
function briefingAtual() {
  const b = Object.fromEntries(Object.entries(CAMPOS).map(([k, id]) => [k, $(id).value]));
  return { ...b, conteudo: b.conteudo.slice(0, 3000), preset, pecas: kitMarcadas(), anexos: anexos.length, logo: Boolean(logoId) };
}
function aplicarAlteracoes(alt = {}) {
  for (const [k, id] of Object.entries(CAMPOS)) if (typeof alt[k] === 'string') $(id).value = alt[k];
  if (Array.isArray(alt.pecas)) document.querySelectorAll('#sp-kit input:not([data-entrega])').forEach((i) => { i.checked = alt.pecas.includes(i.value); });
  if (alt.preset) preset = alt.preset;
  atualizarKit(); guardarBriefing();
  $('sp-status').textContent = 'Alterações do CEO aplicadas. Confira e toque em Gerar.';
}
let tGuardar;
function guardarBriefing() { clearTimeout(tGuardar); tGuardar = setTimeout(() => { try { localStorage.setItem('svp:briefing-atual', JSON.stringify(briefingAtual())); } catch { /* sem armazenamento */ } }, 300); }
document.querySelector('main').addEventListener('input', guardarBriefing);
document.querySelector('main').addEventListener('change', guardarBriefing);
document.head.append(Object.assign(document.createElement('style'), { textContent: CSS_CHAT }));
montarChat($('sp-ceo-chat'), { obterBriefing: briefingAtual, aplicar: aplicarAlteracoes });
const abrirCeo = (abrir) => { $('sp-ceo').hidden = !abrir; $('sp-ceo-abrir').setAttribute('aria-expanded', String(abrir)); if (abrir) $('sp-ceo').querySelector('textarea')?.focus(); };
$('sp-ceo-abrir').onclick = () => abrirCeo($('sp-ceo').hidden);
$('sp-ceo-fechar').onclick = () => { abrirCeo(false); $('sp-ceo-abrir').focus(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sp-ceo').hidden) { abrirCeo(false); $('sp-ceo-abrir').focus(); } });
// Alterações enviadas pelo chat da área de Suporte (/time)
try {
  const pend = localStorage.getItem('svp:alteracoes-pendentes');
  if (pend) { localStorage.removeItem('svp:alteracoes-pendentes'); aplicarAlteracoes(JSON.parse(pend)); }
} catch { /* ignora */ }
guardarBriefing();

// ---- De quem é: mesmo filtro do briefing do cliente. A logo oficial entra sozinha. ----
let quem = null, temLogoOficial = false;
const quemPronto = fetch('/api/iasd').then((r) => r.json()).then((o) => {
  temLogoOficial = o.temLogoOficial;
  quem = montarQuem($('sp-quem'), o, {
    classeCampo: 'field', classeControle: 'ctl',
    aoMudar: () => { const n = quem?.valores().nivel; $('sp-marca-campo').hidden = Boolean(n) && n !== 'igreja'; },
  });
}).catch(() => {});

// ---- "Criar personalizado" vindo das Campanhas (/?campanha=<id>) ----
const campanhaId = new URLSearchParams(location.search).get('campanha');
if (campanhaId) {
  quemPronto.then(() => fetch('/api/campanhas')).then((r) => r.json()).then(({ campanhas }) => {
    const c = campanhas.find((x) => x.id === campanhaId);
    if (!c) return;
    $('sp-tema').value = `${c.nome}: ${c.antes} ${c.titulo.toLowerCase()}`;
    $('sp-conteudo').value = c.versiculo;
    $('sp-k-data').value = c.data;
    quem?.definir({ departamento: c.departamento, programa: c.programa });
  }).catch(() => {});
}

// ---- "Criar kit" vindo de um evento da agenda (/?tema=&quando=&dep=) ----
const daAgenda = new URLSearchParams(location.search);
if (daAgenda.get('tema')) {
  quemPronto.then(() => {
    $('sp-tema').value = daAgenda.get('tema').slice(0, 120);
    $('sp-k-data').value = (daAgenda.get('quando') || '').slice(0, 40);
    quem?.definir({ departamento: daAgenda.get('dep') || '', programa: daAgenda.get('tema').slice(0, 80) });
  });
}

// ---- Preenchimento a partir do briefing do cliente (/?projeto=<id>): só preenche; quem gera é a equipe, depois de revisar ----
const projetoId = new URLSearchParams(location.search).get('projeto');
if (/^\d{1,9}$/.test(projetoId || '')) {
  quemPronto.then(() => fetch(`/api/projetos/${projetoId}/prefill`)).then((r) => r.json().then((j) => ({ r, j }))).then(({ r, j }) => {
    if (!r.ok) throw new Error(j.erro || 'Projeto não encontrado.');
    const c = j.campos, mapa = { tema: 'sp-tema', conteudo: 'sp-conteudo', publico: 'sp-publico', marca: 'sp-marca', direcao: 'sp-direcao', data: 'sp-k-data', local: 'sp-k-local' };
    for (const [k, id] of Object.entries(mapa)) if (c[k]) $(id).value = c[k];
    if (c.cor) $('sp-cor').value = c.cor;
    quem?.definir(c);
    const aviso = document.createElement('p');
    aviso.className = 'sp-nota'; aviso.setAttribute('role', 'status');
    aviso.textContent = j.temBriefing
      ? `Preenchido a partir do briefing de ${j.origem.cliente} · ${j.origem.projeto} (versão ${j.origem.versao}). São respostas do cliente: revise tudo antes de gerar. O WhatsApp do cadastro NÃO foi copiado (sai impresso nas artes): preencha só se o cliente autorizar publicar um número. Nada foi gerado nem cobrado ainda.`
      : `O cliente ${j.origem.cliente} ainda não enviou o briefing de ${j.origem.projeto}; preenchi só o tema com o título do projeto.`;
    $('sp-tema').closest('section').prepend(aviso);
    if (!j.temBriefing) return null;
    // Os arquivos que o cliente anexou entram sozinhos na criação.
    return fetch(`/api/projetos/${projetoId}/importar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then((r2) => r2.json()).then((i) => {
        anexos.push(...(i.anexos || [])); desenhar();
        if (i.logo && !(temLogoOficial && quem?.valores().nivel)) { logoId = i.logo; $('sp-logo-status').textContent = 'Logo do cliente pronta.'; }
        const n = (i.anexos?.length || 0) + (i.logo ? 1 : 0);
        if (n || i.pulados?.length) aviso.textContent += ` Arquivos do cliente incluídos: ${n}.${i.pulados?.length ? ` Não incluídos: ${i.pulados.join('; ')}.` : ''}`;
      });
  }).catch((e) => { $('sp-status').textContent = e.message; });
}

// ---- Cérebro e bases já existentes (somente leitura; o texto vai como texto, nunca como HTML) ----
(async () => {
  const corpo = $('sp-base-corpo'), resumo = $('sp-base-resumo');
  const ler = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [c, k] = await Promise.all([ler('/api/cerebro'), ler('/api/campanhas')]);
  const itens = c?.itens || [], camps = k?.campanhas || [];
  corpo.textContent = '';
  const bloco = (titulo, linhas, vazio, href) => {
    const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = titulo; d.append(b);
    const ul = document.createElement('ul'); ul.style.cssText = 'margin:4px 0 10px 18px;padding:0';
    (linhas.length ? linhas : [vazio]).slice(0, 12).forEach((t) => { const li = document.createElement('li'); li.textContent = t; ul.append(li); });
    if (linhas.length > 12) { const li = document.createElement('li'); li.textContent = `… e mais ${linhas.length - 12}`; ul.append(li); }
    d.append(ul); const a = document.createElement('a'); a.href = href; a.textContent = 'Abrir'; d.append(a); corpo.append(d);
  };
  bloco(`Cérebro (${itens.length})`, itens.map((i) => [i.tipo, i.titulo || i.nome].filter(Boolean).join(' · ')), 'Nada guardado ainda.', '/cerebro');
  bloco(`Bases de campanhas (${camps.length})`, camps.map((x) => x.nome || x.titulo || x.id), 'Nenhuma base cadastrada.', '/campanhas');
  resumo.textContent = `Cérebro e bases já existentes: ${itens.length} no Cérebro, ${camps.length} campanha(s)`;
})();
