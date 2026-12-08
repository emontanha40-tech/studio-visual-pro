// Página do Gerador de Slides PRO no navegador: formulário → IA (sample) → mesmas cenas → PPTX + web animada.
import {
  escreverPptx, iconeData, ASSETS_PADRAO, planejarCenas, necessidades, montar, escreverWeb, marcacaoWeb, player, CSS,
  fontesDe, planejar, roteiroLocal, PRESETS, BriefingSchema, ICONES, arquivos as ARQ,
} from './motor.js';

const $ = (id) => document.getElementById(id);
const MAX = 12, MAX_MB = 200;
let itens = [], logoArq = null, sample = null, downloads = null, ditado = null, ultimo = null, ocupado = false;
let preset = 'cinematico';

// ---------- prévia viva ----------
const prev = () => {
  $('pvTit').textContent = $('marca').value.trim() || $('tema').value.trim().split(/\s+/).slice(0, 4).join(' ') || 'Seu tema aqui';
  $('pvSub').textContent = $('tema').value.trim() || 'A capa nasce do seu conteúdo';
  $('pvBoas').textContent = $('boas').value.trim() || 'Sejam bem-vindos';
  $('pvMk').textContent = ($('marca').value.trim() || 'Sua marca').toUpperCase();
  document.documentElement.style.setProperty('--ac', $('cor').value);
};
['tema', 'marca', 'boas', 'cor'].forEach((k) => $(k).addEventListener('input', prev));

// ---------- rascunho ----------
const CAMPOS = ['tema', 'conteudo', 'publico', 'marca', 'boas', 'cor', 'dur', 'direcao'];
try {
  const d = JSON.parse(localStorage.getItem('svp-slides-pro') || '{}');
  CAMPOS.forEach((k) => { if (d[k]) $(k).value = d[k]; });
  if (PRESETS[d.preset]) preset = d.preset;
} catch { /* sem rascunho */ }
const salvar = () => { try { localStorage.setItem('svp-slides-pro', JSON.stringify({ ...Object.fromEntries(CAMPOS.map((k) => [k, $(k).value])), preset })); } catch { /* cheio */ } };
CAMPOS.forEach((k) => $(k).addEventListener('input', salvar));
prev();

// ---------- presets ----------
const box = $('presets');
box.replaceChildren(...Object.entries(PRESETS).map(([id, p]) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'preset'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === preset));
  const t = document.createElement('b'); t.textContent = p.nome;
  const d = document.createElement('span'); d.textContent = p.desc;
  b.append(t, d);
  b.onclick = () => { preset = id; box.querySelectorAll('.preset').forEach((x) => x.setAttribute('aria-checked', String(x === b))); salvar(); };
  return b;
}));

// ---------- arquivos ----------
const tipo = (f) => /^video\/|\.(mov|mp4|m4v|webm|avi|mkv|3gp)$/i.test(f.type + ' ' + f.name) ? 'video'
  : /^image\//.test(f.type) || /\.(heic|heif|png|jpe?g|webp|gif)$/i.test(f.name) ? 'imagem'
  : /^audio\//.test(f.type) || /\.(mp3|m4a|wav|ogg|opus|aac)$/i.test(f.name) ? 'audio'
  : /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name) ? 'pdf' : 'texto';
const ROTULO = { video: 'Vídeo', imagem: 'Imagem', pdf: 'PDF → conteúdo', texto: 'Texto → conteúdo' };
function listar() {
  $('lista').replaceChildren(...itens.map((it, i) => {
    const li = document.createElement('li');
    const n = document.createElement('span'); n.className = 'n'; n.textContent = it.file.name;
    const t = document.createElement('span'); t.className = 'tag' + (it.erro ? ' err' : ''); t.textContent = it.erro || ROTULO[it.tipo];
    const x = document.createElement('button'); x.className = 'x'; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remover ' + it.file.name);
    x.onclick = () => { itens.splice(i, 1); listar(); };
    li.append(n, t, x); return li;
  }));
}
function adicionar(lista) {
  for (const file of lista) {
    if (itens.length >= MAX) break;
    const it = { file, tipo: tipo(file) };
    if (file.size > MAX_MB * 1048576) it.erro = `Maior que ${MAX_MB} MB`;
    if (it.tipo === 'audio') it.erro = 'Áudio: use o botão Ditar (aqui não há transcrição de arquivo)';
    itens.push(it);
  }
  listar();
}
$('files').onchange = (e) => { adicionar(e.target.files); e.target.value = ''; };
$('files2').onchange = (e) => { adicionar(e.target.files); e.target.value = ''; };
const drop = $('drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => adicionar(e.dataTransfer.files));
$('logo').onchange = (e) => { logoArq = e.target.files[0] || null; };

// ---------- ditado ----------
const btnDit = $('ditar');
let falando = false;
btnDit.onclick = () => {
  if (!ditado) return;
  if (falando) { ditado.stop().catch(() => {}); return; }
  ditado.start().catch((e) => {
    $('ditStatus').textContent = String(e?.code || e?.message || e) === 'not_granted' ? 'Microfone não liberado: siga escrevendo.' : 'Não foi possível ditar agora.';
  });
};

// ---------- preparo da mídia (no aparelho) ----------
const url = (blob, ext) => URL.createObjectURL(blob) + '#arquivo.' + ext; // pptxgenjs lê a extensão do caminho
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function cobrir(src, sw, sh, w, h, c = canvas(w, h)) { const k = Math.max(w / sw, h / sh); c.getContext('2d').drawImage(src, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k); return c; }
const blobDe = (c, t, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('falha ao converter imagem'))), t, q));
const dataDe = (blob) => new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
function imagem(file) {
  return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('Este navegador não abre esta imagem (HEIC: exporte como JPG)')); im.src = URL.createObjectURL(file); });
}
function abrirVideo(file) {
  return new Promise((ok, no) => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const t = setTimeout(() => no(new Error('Vídeo não abriu neste navegador')), 20000);
    v.onloadedmetadata = () => { v.currentTime = Math.min(0.5, (v.duration || 2) / 3); };
    v.onseeked = () => { clearTimeout(t); v.onseeked = null; ok(v); };
    v.onerror = () => { clearTimeout(t); no(new Error('Formato de vídeo não suportado aqui: envie MP4 ou MOV (H.264)')); };
    v.src = URL.createObjectURL(file);
  });
}
// Mesmas variantes do servidor (media.mjs): fundo em câmera lenta, tela do iPhone, meia tela, quadro e painel.
const USOS = { fundo: { w: 1920, h: 1080, lento: true, max: 6 }, tela: { w: 516, h: 1164, max: 15 }, meia: { w: 960, h: 1080, max: 12 }, quadro: { w: 960, h: 720, max: 10 }, painel: null };
const MP4 = typeof MediaRecorder !== 'undefined' && ['video/mp4;codecs=avc1', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported?.(t));

// Regrava o vídeo recortado (e em câmera lenta no fundo) com canvas + MediaRecorder. Leva o tempo do próprio vídeo.
async function regravar(v, w, h, lento, max) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const fonte = Math.min(v.duration || max, max);
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: MP4, videoBitsPerSecond: 6e6 });
  const partes = [];
  rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
  const fim = new Promise((ok) => { rec.onstop = ok; });
  v.currentTime = 0; v.playbackRate = lento ? 0.5 : 1;
  await new Promise((ok) => { v.onseeked = ok; });
  let rodando = true;
  const desenha = () => { if (!rodando) return; cobrir(v, v.videoWidth, v.videoHeight, w, h, c); requestAnimationFrame(desenha); };
  desenha(); rec.start(500); await v.play();
  await new Promise((ok) => { const t = setInterval(() => { if (v.ended || v.currentTime >= fonte) { clearInterval(t); ok(); } }, 100); });
  v.pause(); rodando = false; rec.stop(); await fim;
  return { blob: new Blob(partes, { type: 'video/mp4' }), dur: fonte * (lento ? 2 : 1) };
}

async function variante(m, uso) {
  const u = USOS[uso];
  if (m.tipo === 'imagem') {
    const im = m.el;
    if (!u) {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = canvas(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return { tipo: 'imagem', path: url(await blobDe(c, 'image/jpeg', 0.88), 'jpg'), w: c.width, h: c.height };
    }
    return { tipo: 'imagem', path: url(await blobDe(cobrir(im, im.naturalWidth, im.naturalHeight, u.w, u.h), 'image/jpeg', 0.88), 'jpg'), w: u.w, h: u.h };
  }
  const v = m.el, vw = v.videoWidth, vh = v.videoHeight;
  const w = u?.w || vw, h = u?.h || vh;
  v.currentTime = Math.min(0.5, (v.duration || 2) / 3); await new Promise((ok) => { v.onseeked = ok; });
  const capa = cobrir(v, vw, vh, Math.min(w, 960), Math.round(Math.min(w, 960) * h / w)).toDataURL('image/png');
  const proporcaoOk = !u || Math.abs(vw / vh - w / h) / (w / h) < 0.12;
  if (MP4 && u && (u.lento || !proporcaoOk)) {
    const r = await regravar(v, w, h, u.lento, u.max);
    return { tipo: 'video', path: url(r.blob, 'mp4'), capa, duracao: r.dur, w, h };
  }
  if (proporcaoOk) {
    const ext = (m.file.name.match(/\.(mp4|mov|m4v)$/i)?.[1] || (/quicktime/.test(m.file.type) ? 'mov' : 'mp4')).toLowerCase();
    return { tipo: 'video', path: url(m.file, ext), capa, duracao: Math.min(v.duration || 15, 60), w: vw, h: vh };
  }
  // Sem como recortar vídeo neste navegador: entra um quadro do vídeo (com movimento lento de câmera).
  return { tipo: 'imagem', path: url(await blobDe(cobrir(v, vw, vh, w, h), 'image/jpeg', 0.88), 'jpg'), w, h };
}

async function lerArquivos() {
  const anexos = [], midias = [];
  for (const it of itens) {
    if (it.erro) continue;
    const f = it.file;
    try {
      if (it.tipo === 'texto') anexos.push({ nome: f.name, uso: 'texto', texto: (await f.text()).slice(0, 20000) });
      else if (it.tipo === 'pdf') {
        const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
        let t = '';
        for (let p = 1; p <= Math.min(pdf.numPages, 40); p++) t += (await (await pdf.getPage(p)).getTextContent()).items.map((x) => x.str).join(' ') + '\n';
        anexos.push({ nome: f.name, uso: 'texto', texto: t.slice(0, 20000) });
      } else if (it.tipo === 'imagem') {
        const im = await imagem(f);
        const m = { nome: f.name, uso: 'midia', tipo: 'imagem', w: im.naturalWidth, h: im.naturalHeight };
        anexos.push(m); midias.push({ ...m, el: im, file: f });
      } else {
        const v = await abrirVideo(f);
        const m = { nome: f.name, uso: 'midia', tipo: 'video', w: v.videoWidth, h: v.videoHeight, duracao: Math.min(v.duration || 0, 30) };
        anexos.push(m); midias.push({ ...m, el: v, file: f });
      }
    } catch (e) { it.erro = String(e.message || e).slice(0, 80); listar(); }
  }
  let logo = null;
  if (logoArq) {
    const im = await imagem(logoArq);
    const c = canvas(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0);
    const k = Math.min(2.8 / im.naturalWidth, 1.1 / im.naturalHeight);
    logo = { path: url(await blobDe(c, 'image/png'), 'png'), w: im.naturalWidth * k, h: im.naturalHeight * k };
  }
  return { anexos, midias, logo };
}

// ---------- recursos do motor ----------
const ICONES_OK = Promise.all(ICONES.map(async (nome) => {
  const r = await fetch(`assets/icones/${nome}-branco.png`);
  const d = await dataDe(r.ok ? await r.blob() : new Blob([]));
  ARQ[`assets/icones/${nome}-branco.png`] = d.slice(d.indexOf(',') + 1);
}));
if (globalThis.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';

(async () => {
  const use = globalThis.claude?.use ? (n) => globalThis.claude.use(n) : null;
  [sample, downloads, ditado] = use ? await Promise.all([use('sample'), use('downloads'), use('dictation')]) : [null, null, null];
  $('modo').textContent = sample ? 'IA ligada: o Claude refina a ideia em blocos, dirige a arte e escreve o roteiro. Na primeira vez ele pede sua permissão.'
    : 'IA indisponível aqui: o roteirizador local monta a estrutura com o seu texto (cenas e animações completas).';
  if (ditado) {
    btnDit.hidden = false;
    ditado.onPartial(({ text }) => { $('ditStatus').textContent = text; });
    ditado.onFinal(({ text }) => {
      const t = $('conteudo');
      t.value = (t.value && !/\s$/.test(t.value) ? t.value + ' ' : t.value) + text;
      $('ditStatus').textContent = ''; salvar();
    });
    ditado.onState(({ state }) => {
      falando = state === 'listening';
      btnDit.setAttribute('aria-pressed', String(falando));
      btnDit.textContent = falando ? '⏹ Parar' : '🎙️ Ditar';
      if (!falando) $('ditStatus').textContent = '';
    });
  }
})();

// ---------- geração ----------
const N_PASSOS = 5;
function passo(i, txt) {
  [...$('passos').children].forEach((li, k) => { li.className = k < i ? 'ok' : k === i ? 'on' : ''; });
  $('barra').style.width = `${((i + 0.5) / N_PASSOS) * 100}%`;
  if (txt) $('msg').textContent = txt;
}
const clientes = () => sample && {
  anthropic: async ({ system, user }) => {
    const r = await sample(`${system}\n\n---\n\n${user}`, { modelTier: 'default', cache: false });
    if (r.truncated) throw new Error('resposta cortada');
    return r.text;
  },
};
const fontesWeb = async (cena) => {
  const mapa = new Map();
  for (const p of fontesDe(cena)) {
    if (p.startsWith('data:')) continue;
    try { mapa.set(p, await dataDe(await (await fetch(p.split('#')[0])).blob())); } catch { /* fica o caminho */ }
  }
  return (p) => mapa.get(p) || p;
};

async function gerar(novaSemente) {
  if (ocupado) return;
  const tema = $('tema').value.trim();
  if (tema.length < 3) { $('msg').className = 'msg err'; $('msg').textContent = 'Informe o tema da palestra ou projeto.'; $('tema').focus(); return; }
  if (falando) await ditado.stop().catch(() => {});
  ocupado = true; $('gerar').disabled = $('outra').disabled = true; $('res').hidden = true; $('andamento').hidden = false; $('msg').className = 'msg'; $('msg').textContent = '';
  try {
    passo(0);
    await ICONES_OK;
    const cor = $('cor').value;
    const b = BriefingSchema.parse({
      tema, conteudo: $('conteudo').value, publico: $('publico').value, marca: $('marca').value, boasVindas: $('boas').value, cor,
      duracaoMin: Math.min(90, Math.max(5, Number($('dur').value) || 20)), preset, direcao: $('direcao').value,
    });
    const m = await lerArquivos();
    passo(1);
    let roteiro, origem = 'roteirizador local', avisos = [];
    const cl = clientes();
    if (cl) {
      const t = setTimeout(() => passo(2), 9000);
      try {
        const r = await planejar(b, m.anexos, { env: {}, clientes: cl, preset });
        roteiro = r.roteiro; avisos = r.rastro.avisos;
        origem = r.rastro.roteiro === 'local' ? 'roteirizador local (a IA não respondeu)' : 'Claude (refino em blocos, direção de arte e roteiro)';
      } catch (e) { avisos.push(String(e.message || e)); } finally { clearTimeout(t); }
    }
    roteiro ||= roteiroLocal(b, m.anexos);
    const semente = novaSemente ?? Math.floor(Math.random() * 1e9);
    const plano = planejarCenas(roteiro, { preset, semente, midias: m.midias });
    const prontas = new Map();
    const pedidas = necessidades(plano);
    for (const [k, { i, uso }] of pedidas.entries()) {
      passo(3, `Preparando mídia ${k + 1} de ${pedidas.length}${m.midias[i].tipo === 'video' ? ' (vídeos levam o tempo do próprio vídeo)' : ''}…`);
      try { prontas.set(`${i}:${uso}`, await variante(m.midias[i], uso)); } catch (e) { avisos.push(`Mídia "${m.midias[i].nome}": ${String(e.message || e).slice(0, 80)}`); }
    }
    passo(4, '');
    const cena = montar(roteiro, { cor, semente, plano, midia: (i, uso) => prontas.get(`${i}:${uso}`) || null, logo: m.logo, icone: iconeData, assets: ASSETS_PADRAO });
    const bytes = await escreverPptx(cena);
    const fonte = await fontesWeb(cena);
    const base = roteiro.titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'apresentacao';
    ultimo = { base, bytes, cena, fonte };
    $('barra').style.width = '100%'; [...$('passos').children].forEach((li) => { li.className = 'ok'; });
    $('slides').replaceChildren(...roteiro.slides.map((s, i) => { const li = document.createElement('li'); li.textContent = `${i + 1}. ${s.titulo || s.frase || s.chamada || s.numero}`; return li; }));
    $('msg').textContent = `Pronto: ${roteiro.slides.length} slides, estilo ${PRESETS[preset].nome}, ${(bytes.length / 1048576).toFixed(1)} MB. Roteiro: ${origem}.`
      + (avisos.length ? ' Avisos: ' + avisos.join(' | ').slice(0, 220) : '');
    $('res').hidden = false; $('outra').hidden = false;
    if (!downloads) $('msg').textContent += ' Este visualizador não permite baixar arquivos: abra a página no claude.ai.';
  } catch (e) {
    $('msg').className = 'msg err'; $('msg').textContent = 'Não foi possível gerar: ' + String(e.message || e).slice(0, 200);
  } finally {
    ocupado = false; $('gerar').disabled = $('outra').disabled = false; setTimeout(() => { $('andamento').hidden = true; }, 1200);
  }
}
$('gerar').onclick = () => gerar();
$('outra').onclick = () => gerar(Math.floor(Math.random() * 1e9));

// ---------- web animada (mesmas cenas) ----------
let tocando = null;
$('web').onclick = () => {
  if (!ultimo) return;
  const palco = $('palco');
  palco.innerHTML = `<style>${CSS}</style>` + marcacaoWeb(ultimo.cena, ultimo.fonte, { fechar: true });
  const fechar = () => { tocando?.destruir(); tocando = null; palco.replaceChildren(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); $('web').focus(); };
  tocando = player(palco.querySelector('.svpw'), { fechar });
  palco.querySelector('.svpw').focus();
};
async function baixar(nome, blob) {
  if (!downloads) { $('msg').textContent = 'Download indisponível neste visualizador.'; return; }
  try { await downloads.save({ filename: nome, data: blob }); } catch (e) { $('msg').textContent = 'Download não concluído: ' + String(e.message || e.code || e).slice(0, 120); }
}
$('baixar').onclick = () => ultimo && baixar(ultimo.base + '.pptx', new Blob([ultimo.bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
$('baixarWeb').onclick = () => ultimo && baixar(ultimo.base + '.html', new Blob([escreverWeb(ultimo.cena, ultimo.fonte)], { type: 'text/html' }));
