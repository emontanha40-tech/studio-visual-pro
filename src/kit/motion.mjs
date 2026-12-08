// Peças em movimento do Kit (Slides PRO → Kit visual PRO): a MESMA cena animada (cores, logo oficial, foto do cliente,
// título da série) vira três entregas:
//  - Telão animado: HTML em loop infinito (abrir em tela cheia no telão) + MP4 de loop perfeito (ProPresenter, Holyrics…).
//  - Temporizador de 2 min: o fundo animado em loop + contagem regressiva sobreposta (MP4 1920×1080).
//  - (o teaser de 60 s continua em ./teaser.mjs)
// Movimento seguindo a Constituição de Design & Motion: tudo flutua devagar, curva cubic-bezier(0.16,1,0.3,1), nada pisca.
// Nada aqui é gerado por IA: textos vêm do roteiro aprovado; logo só a oficial (ou o nome em texto).
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { FONT_CATALOG } from '../brand/fontCatalog.mjs';

const run = promisify(execFile);
export const LOOP_S = 8; // todas as animações têm período 8 s (ou divisor): o loop fecha sem salto
const FPS = 24;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dataUrl = (mime, bytes) => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

export class MotionError extends Error { constructor(code, message) { super(message); this.code = code; } }

async function fontes() {
  const meta = FONT_CATALOG.Inter;
  const bytes = await readFile(new URL(`../../assets/fonts/${meta.file}`, import.meta.url));
  return `@font-face{font-family:'Inter';src:url(${dataUrl('font/woff2', bytes)}) format('woff2');font-weight:${meta.weights}}`;
}

// Pseudoaleatório estável (mesma cena sempre igual para a mesma semente).
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

/**
 * HTML da cena animada. modo 'telao' (marca, título, subtítulo) ou 'timer' (rótulo + espaço da contagem).
 * cores: { bg, surface, primary, accent, text, muted } em #hex. foto: { mime, bytes } opcional (só do cliente).
 * timerJs: no HTML entregue, o temporizador conta sozinho no navegador (clique reinicia).
 */
export async function cenaAnimadaHtml({ modo = 'telao', w = 1920, h = 1080, cores, marca = '', titulo = '', subtitulo = '', logoUri = null, foto = null, semente = 7, segundos = 120, timerJs = false, camada = 'tudo' } = {}) {
  const c = { bg: '#0f1b33', surface: '#1b2a4a', primary: '#3b82f6', accent: '#93c5fd', text: '#ffffff', muted: '#cbd5e1', ...(cores || {}) };
  const r = rng(semente);
  const fotoCss = foto?.bytes && ['image/jpeg', 'image/png'].includes(foto.mime) ? `url(${dataUrl(foto.mime, foto.bytes)})` : null;
  const orbs = [c.primary, c.surface, c.accent, c.surface].map((cor, i) => {
    const s = Math.round((0.22 + r() * 0.22) * w);
    return `<i class="orb" style="--x:${Math.round(r() * 80)}%;--y:${Math.round(r() * 70)}%;--dx:${Math.round((r() - 0.5) * 16)}vw;--dy:${Math.round((r() - 0.5) * 14)}vh;width:${s}px;height:${s}px;background:${cor};animation-delay:-${(i * LOOP_S / 4).toFixed(2)}s"></i>`;
  }).join('');
  const particulas = Array.from({ length: 26 }, () => {
    const d = 2 + Math.round(r() * 5);
    return `<i class="p" style="left:${(r() * 100).toFixed(1)}%;top:${(60 + r() * 45).toFixed(1)}%;width:${d}px;height:${d}px;animation-delay:-${(r() * LOOP_S).toFixed(2)}s"></i>`;
  }).join('');
  const s = Math.min(w, h * 1.6) / 1920; // escala tipográfica
  const marcaHtml = logoUri ? `<img class="logo" src="${logoUri}" alt="${esc(marca)}">` : (marca ? `<p class="marca">${esc(marca)}</p>` : '');
  const mm = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const centro = modo === 'timer'
    ? `${marcaHtml}<p class="rotulo">${esc(titulo || 'Começamos em')}</p><div class="relogio" id="relogio" aria-live="off">${timerJs ? mm(segundos) : ''}</div>${subtitulo ? `<p class="sub">${esc(subtitulo)}</p>` : ''}`
    : `${marcaHtml}<h1>${esc(titulo)}</h1><i class="linha"></i>${subtitulo ? `<p class="sub">${esc(subtitulo)}</p>` : ''}`;
  const js = modo === 'timer' && timerJs ? `<script>(()=>{const el=document.getElementById('relogio');let fim;const f=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
function ini(){fim=Date.now()+${segundos}*1000}ini();addEventListener('click',ini);addEventListener('keydown',e=>{if(e.key==='f'||e.key==='F')document.documentElement.requestFullscreen?.();else ini()});
setInterval(()=>{el.textContent=f(Math.max(0,Math.ceil((fim-Date.now())/1000)))},200)})()</script>` : '';
  const classe = camada === 'fundo' ? 'so-fundo' : camada === 'frente' ? 'so-frente' : '';
  return `<!doctype html><html lang="pt-BR" class="${classe}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo || marca || 'Telão')}</title><style>
${await fontes()}
*{box-sizing:border-box;margin:0}
html,body{width:100%;height:100%;overflow:hidden;background:${c.bg};color:${c.text};font-family:Inter,system-ui,sans-serif}
.palco{position:fixed;inset:0;overflow:hidden;background:radial-gradient(ellipse at 50% 40%,${c.surface},${c.bg} 70%)}
.foto{position:absolute;inset:-4%;background:${fotoCss || 'none'} center/cover no-repeat;opacity:${fotoCss ? 0.42 : 0};animation:ken ${LOOP_S}s cubic-bezier(.45,0,.55,1) infinite}
.veu{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,${c.bg}55,${c.bg}d9 75%)}
.orb{position:absolute;left:var(--x);top:var(--y);border-radius:50%;filter:blur(${Math.round(110 * s)}px);opacity:.24;transform:translate(-50%,-50%);animation:flutua ${LOOP_S}s cubic-bezier(.45,0,.55,1) infinite}
.feixe{position:absolute;top:-30%;left:-40%;width:38%;height:160%;background:linear-gradient(90deg,transparent,${c.accent}22,transparent);transform:rotate(18deg);animation:feixe ${LOOP_S}s cubic-bezier(.16,1,.3,1) infinite}
.p{position:absolute;border-radius:50%;background:${c.accent};opacity:0;animation:sobe ${LOOP_S}s linear infinite}
.centro{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;text-align:center;padding:10%;gap:${Math.round(22 * s)}px}
.logo{max-width:${Math.round(320 * s)}px;max-height:${Math.round(140 * s)}px;object-fit:contain;margin-bottom:${Math.round(10 * s)}px}
.marca{font-weight:700;letter-spacing:.32em;text-transform:uppercase;font-size:${Math.round(26 * s)}px;color:${c.accent}}
h1{font-weight:800;font-size:${Math.round(150 * s)}px;line-height:1.02;letter-spacing:-.02em;max-width:14ch;text-wrap:balance;animation:respira ${LOOP_S}s cubic-bezier(.45,0,.55,1) infinite;text-shadow:0 0 ${Math.round(60 * s)}px ${c.primary}55}
.linha{display:block;width:${Math.round(120 * s)}px;height:${Math.max(3, Math.round(6 * s))}px;border-radius:9px;background:${c.primary};animation:linha ${LOOP_S}s cubic-bezier(.16,1,.3,1) infinite}
.sub{font-size:${Math.round(40 * s)}px;color:${c.muted};max-width:30ch;text-wrap:balance}
.rotulo{font-size:${Math.round(44 * s)}px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:${c.accent}}
.relogio{font-weight:800;font-size:${Math.round(300 * s)}px;line-height:1;font-variant-numeric:tabular-nums;min-height:${Math.round(300 * s)}px;min-width:${Math.round(760 * s)}px}
@keyframes flutua{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(1.12)}}
@keyframes ken{0%,100%{transform:scale(1)}50%{transform:scale(1.06) translate(-1%,-1%)}}
@keyframes feixe{0%{left:-45%}60%,100%{left:120%}}
@keyframes sobe{0%{transform:translateY(0);opacity:0}15%{opacity:.7}85%{opacity:.5}100%{transform:translateY(-${Math.round(h * 0.7)}px);opacity:0}}
@keyframes respira{0%,100%{transform:translateY(0)}50%{transform:translateY(-${Math.round(8 * s)}px)}}
@keyframes linha{0%,100%{transform:scaleX(.6);opacity:.7}50%{transform:scaleX(1);opacity:1}}
html.captura *{animation-play-state:paused!important}
html.so-fundo .centro{display:none}
html.so-frente,html.so-frente body{background:transparent}html.so-frente .palco{display:none}html.so-frente *{animation:none!important}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body><div class="palco" role="img" aria-label="${esc(titulo || marca)}"><div class="foto"></div><div class="veu"></div>${orbs}<i class="feixe"></i>${particulas}</div>
<main class="centro">${centro}</main>${js}</body></html>`;
}

async function chromium() {
  try {
    const { chromium: c } = await import('playwright-core');
    return await c.launch({ timeout: 15000, ...(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {}) });
  } catch {
    throw new MotionError('chromium_unavailable', 'O host precisa do Chromium do Playwright para renderizar vídeos do kit.');
  }
}
async function ffmpegOk() {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  try {
    const { stdout } = await run(ffmpeg, ['-hide_banner', '-encoders'], { timeout: 5000 });
    if (!/\blibx264\b/.test(stdout)) throw new Error('libx264');
  } catch { throw new MotionError('ffmpeg_unavailable', 'O host precisa de FFmpeg com libx264 para gerar MP4.'); }
  return ffmpeg;
}

/** Captura o loop da cena (LOOP_S segundos) quadro a quadro e grava loop.mp4 em `dir`. */
async function gravarLoop(browser, html, { w, h, dir, fps = FPS, ffmpeg, escala = 0.5 }) {
  // O fundo é todo desfocado: gravado em meia resolução e ampliado pelo FFmpeg (4× mais rápido, sem perda visível).
  const page = await browser.newPage({ viewport: { width: Math.round(w * escala), height: Math.round(h * escala) } });
  await page.route('**/*', (route) => (route.request().url().startsWith('data:') ? route.continue() : route.abort()));
  await page.setContent(html, { timeout: 15000 });
  await page.evaluate(async () => { document.documentElement.classList.add('captura'); await document.fonts.ready; });
  const total = LOOP_S * fps;
  for (let f = 0; f < total; f++) {
    await page.evaluate((ms) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; } /* atraso negativo já está no efeito */ }, (f / fps) * 1000);
    await page.screenshot({ type: 'jpeg', quality: 88, path: path.join(dir, `f${String(f).padStart(4, '0')}.jpg`), timeout: 15000 });
  }
  await page.close();
  await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-framerate', String(fps), '-i', 'f%04d.jpg',
    '-vf', `scale=${w}:${h}:flags=bicubic`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'loop.mp4'], { cwd: dir, timeout: 180000 });
  return path.join(dir, 'loop.mp4');
}

/** Camada da frente (logo, título, textos) em resolução cheia, fundo transparente. */
async function gravarFrente(browser, html, { w, h, dir, nome = 'frente.png' }) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(html, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(dir, nome), omitBackground: true });
  await page.close();
  return nome;
}
// Flutuação suave da frente (período LOOP_S, fecha o loop): ±amp px na vertical.
const flutuaY = (amp) => `${amp}*sin(2*PI*t/${LOOP_S})`;

/** Telão animado: HTML (loop infinito) + MP4 de loop perfeito (LOOP_S s, repetido `vezes`). */
export async function renderTelaoAnimado(opts) {
  const w = opts.w || 1920, h = opts.h || 1080;
  const base = { ...opts, modo: 'telao', w, h };
  const html = await cenaAnimadaHtml(base);
  const ffmpeg = await ffmpegOk();
  const dir = await mkdtemp(path.join(tmpdir(), 'svp-telao-'));
  const browser = await chromium();
  try {
    await gravarLoop(browser, await cenaAnimadaHtml({ ...base, camada: 'fundo' }), { w, h, dir, ffmpeg });
    await gravarFrente(browser, await cenaAnimadaHtml({ ...base, camada: 'frente' }), { w, h, dir });
    const vezes = opts.vezes || 3;
    await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-stream_loop', String(vezes - 1), '-i', 'loop.mp4', '-loop', '1', '-i', 'frente.png',
      '-filter_complex', `[0:v][1:v]overlay=0:'${flutuaY(Math.round(h / 135))}':shortest=1,format=yuv420p[v]`, '-map', '[v]', '-t', String(LOOP_S * vezes),
      '-r', String(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-movflags', '+faststart', 'telao.mp4'], { cwd: dir, timeout: 180000 });
    return { html, mp4: await readFile(path.join(dir, 'telao.mp4')), segundos: LOOP_S * (opts.vezes || 3) };
  } finally { await browser.close(); await rm(dir, { recursive: true, force: true }); }
}

/** Temporizador: fundo animado em loop + contagem regressiva (PNG por segundo, sobreposta pelo FFmpeg). */
export async function renderTemporizador(opts) {
  const w = opts.w || 1920, h = opts.h || 1080, segundos = opts.segundos || 120;
  const base = { ...opts, modo: 'timer', w, h, segundos };
  const html = await cenaAnimadaHtml({ ...base, timerJs: true });
  const fundo = await cenaAnimadaHtml(base);
  const ffmpeg = await ffmpegOk();
  const dir = await mkdtemp(path.join(tmpdir(), 'svp-timer-'));
  const browser = await chromium();
  try {
    await gravarLoop(browser, await cenaAnimadaHtml({ ...base, camada: 'fundo' }), { w, h, dir, ffmpeg });
    await gravarFrente(browser, await cenaAnimadaHtml({ ...base, camada: 'frente' }), { w, h, dir });
    // Posição do relógio na cena, para os dígitos caírem no lugar certo.
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(fundo);
    await page.evaluate(() => document.fonts.ready);
    const box = await page.evaluate(() => { const r = document.getElementById('relogio').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    // Página só com os dígitos, fundo transparente, mesma fonte e corpo.
    await page.evaluate(({ box }) => {
      document.documentElement.classList.add('captura');
      document.body.style.background = 'transparent'; document.documentElement.style.background = 'transparent';
      document.querySelector('.palco').remove();
      for (const el of document.querySelectorAll('.centro > :not(#relogio)')) el.style.visibility = 'hidden';
      window.__box = box;
    }, { box });
    for (let i = 0; i <= segundos; i++) {
      const n = segundos - i;
      await page.evaluate((t) => { document.getElementById('relogio').textContent = t; }, `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`);
      await page.screenshot({ path: path.join(dir, `d${String(i).padStart(4, '0')}.png`), omitBackground: true, clip: { x: Math.max(0, box.x - 40), y: Math.max(0, box.y - 20), width: Math.min(w, box.w + 80), height: Math.min(h, box.h + 40) } });
    }
    await page.close();
    const x = Math.max(0, Math.round(box.x - 40)), y = Math.max(0, Math.round(box.y - 20));
    await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-stream_loop', '-1', '-i', 'loop.mp4', '-loop', '1', '-i', 'frente.png', '-framerate', '1', '-i', 'd%04d.png',
      '-filter_complex', `[0:v][1:v]overlay=0:0:shortest=0[a];[a][2:v]overlay=${x}:${y}:eof_action=repeat,format=yuv420p[v]`, '-map', '[v]', '-t', String(segundos + 1),
      '-r', String(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-movflags', '+faststart', 'timer.mp4'], { cwd: dir, timeout: 300000 });
    return { html, mp4: await readFile(path.join(dir, 'timer.mp4')), segundos };
  } finally { await browser.close(); await rm(dir, { recursive: true, force: true }); }
}
