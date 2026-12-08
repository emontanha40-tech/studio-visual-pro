// Web animada do Gerador de Slides PRO: escreve as MESMAS cenas do layout.mjs em HTML/CSS com o mesmo
// movimento do PPTX (entradas por clique, loops contínuos, transições, vídeo em câmera lenta).
// Saída: um arquivo HTML único que abre em qualquer navegador (tela cheia, teclado, toque).
import { ALTURA_LINHA } from './texto.mjs';

const PX = 144; // 1 polegada = 144 px no palco de 1920×1080
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rgba = (hex, transp = 0) => {
  const n = parseInt(hex, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${((100 - transp) / 100).toFixed(3)})`;
};
const n2 = (v) => Math.round(v * 100) / 100;

/** Caminhos de arquivo usados pelas cenas (para o chamador converter em URLs/data URIs). */
export function fontesDe(cena) {
  const s = new Set();
  for (const sl of cena.slides) for (const el of sl.els) if (el.o.path) s.add(el.o.path);
  return [...s];
}

const SUAVE = { glow: 70, blur: 26, bk: 5 };

function elemento(el, anims, fonte) {
  const o = el.o;
  const geo = `left:${n2(o.x * PX)}px;top:${n2(o.y * PX)}px;width:${n2(o.w * PX)}px;height:${n2(Math.max(o.h, 0.01) * PX)}px` + (o.rotate ? `;transform:rotate(${o.rotate}deg)` : '');
  let corpo = '', estilo = '';
  const pref = el.nome.split('_')[0];
  if (el.tipo === 'texto') {
    const v = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[o.valign || 'top'];
    estilo = `font-size:${o.fontSize * 2}px;color:#${o.color || '000000'};font-weight:${o.bold ? 700 : 400};${o.italic ? 'font-style:italic;' : ''}` +
      `text-align:${o.align || 'left'};justify-content:${v};line-height:${n2(ALTURA_LINHA * (o.lineSpacingMultiple || 1))};` +
      (o.charSpacing ? `letter-spacing:${o.charSpacing * 2}px;` : '');
    corpo = `<div class="t" style="${estilo}">${esc(el.texto)}</div>`;
  } else if (el.tipo === 'forma') {
    const f = o.fill ? rgba(o.fill.color, o.fill.transparency || 0) : 'transparent';
    let st = `background:${f};`;
    if (el.forma === 'oval') st += 'border-radius:50%;';
    if (el.forma === 'roundRect') st += `border-radius:${n2((o.rectRadius || 0.2) * PX)}px;`;
    if (el.forma === 'triangle') st += 'clip-path:polygon(50% 0,100% 100%,0 100%);';
    if (el.forma === 'line') st = `border-top:${(o.line?.width || 1) * 2}px ${o.line?.dashType === 'dash' ? 'dashed' : 'solid'} #${o.line?.color || '000000'};`;
    else {
      const sombras = [];
      if (o.line?.color) sombras.push(`inset 0 0 0 ${(o.line.width || 1) * 2}px #${o.line.color}`);
      if (o.shadow) sombras.push(`0 ${(o.shadow.offset || 4) * 2}px ${(o.shadow.blur || 12) * 2}px ${rgba(o.shadow.color, 100 - Math.round((o.shadow.opacity || 0.2) * 100))}`);
      if (sombras.length) st += `box-shadow:${sombras.join(',')};`;
    }
    if (SUAVE[pref]) st += `filter:blur(${SUAVE[pref]}px);`;
    corpo = `<div class="f" style="${st}"></div>`;
  } else {
    const raio = el.nome === '!!screen' ? Math.min(o.w, o.h) * 0.15116 : pref === 'rr' ? Math.min(o.w, o.h) * 0.06 : 0;
    const r = raio ? `border-radius:${n2(raio * PX)}px;` : '';
    const src = o.data ? (o.data.startsWith('data:') ? o.data : 'data:' + o.data) : fonte(o.path);
    corpo = el.tipo === 'video'
      ? `<video class="m" style="${r}" muted loop playsinline preload="auto" src="${esc(src)}"${o.capa ? ` poster="${esc(fonte(o.capa))}"` : ''}></video>`
      : `<img class="m" style="${r}" alt="" src="${esc(src)}">`;
  }
  const morph = el.nome === '!!phone' ? ' data-m="phone"' : el.nome === '!!screen' ? ' data-m="screen"' : '';
  let html = corpo;
  for (const lp of anims.loops) {
    const extra = lp.kind === 'run' ? `--dx:${n2((lp.dist ?? 0.1) * 1920)}px;` : lp.kind === 'sway' ? `--rot:${lp.graus || 6}deg;` : '';
    html = `<div class="l k-${lp.kind}" data-g="${lp.g}" style="--d:${lp.dur}ms;--w:${lp.delay}ms;${extra}">${html}</div>`;
  }
  if (anims.ent) html = `<div class="a e k-${anims.ent.kind}" data-g="${anims.ent.g}" style="--d:${anims.ent.dur}ms;--w:${anims.ent.delay}ms">${html}</div>`;
  return `<div class="el"${morph} style="${geo}">${html}</div>`;
}

function slideHtml(sl, i, fonte) {
  const anims = new Map(sl.els.map((e) => [e.nome, { ent: null, loops: [] }]));
  sl.spec.groups.forEach((g, gi) => {
    for (const f of g.fx) for (const nome of f.names) {
      const a = anims.get(nome);
      if (!a) continue;
      if (f.loop) a.loops.push({ ...f, g: gi });
      else if (!a.ent) a.ent = { ...f, g: gi };
    }
  });
  const passos = sl.spec.groups.length - 1;
  const notas = sl.notas ? `<template class="nt">${esc(sl.notas)}</template>` : '';
  return `<section class="sl" data-i="${i}" data-t="${sl.transicao}" data-p="${passos}" style="background:#${sl.fundo}">${sl.els.map((e) => elemento(e, anims.get(e.nome), fonte)).join('')}${notas}</section>`;
}

export const CSS = `
.svpw{position:fixed;inset:0;background:#000;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#fff;z-index:2147483000;-webkit-user-select:none;user-select:none;touch-action:manipulation}
.svpw .stage{position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;overflow:hidden;background:#000}
.svpw .sl{position:absolute;inset:0;overflow:hidden;visibility:hidden}
.svpw .sl.cur{visibility:visible;z-index:2}.svpw .sl.prev{visibility:visible;z-index:1}
.svpw .el{position:absolute}
.svpw .a,.svpw .l,.svpw .f,.svpw .m{width:100%;height:100%;display:block}
.svpw .m{object-fit:cover}.svpw img.m{object-fit:fill}
.svpw .t{width:100%;height:100%;display:flex;flex-direction:column;white-space:pre-wrap;overflow-wrap:break-word}
.svpw .a.e{opacity:0}
.svpw .go{animation-duration:var(--d);animation-delay:var(--w);animation-timing-function:cubic-bezier(.16,1,.3,1);animation-fill-mode:both}
.svpw .a.e.inst{opacity:1;animation:none!important}
.svpw .k-fade.go{animation-name:svf}.svpw .k-rise.go{animation-name:svr}.svpw .k-left.go{animation-name:svlt}.svpw .k-right.go{animation-name:svrt}
.svpw .k-zoom.go{animation-name:svz}.svpw .k-pop.go{animation-name:svp}.svpw .k-wheel.go{animation-name:svw}
.svpw .l.go{animation-iteration-count:infinite;animation-direction:alternate;animation-timing-function:ease-in-out}
.svpw .k-float.go{animation-name:svfl}.svpw .k-drift.go{animation-name:svdr}.svpw .k-pulse.go{animation-name:svpu}.svpw .k-breathe.go{animation-name:svbr}
.svpw .k-sway.go{animation-name:svsw}.svpw .k-run.go{animation-name:svru;animation-direction:normal;animation-timing-function:linear}
.svpw .k-kb.go{animation-name:svkb;animation-iteration-count:1;animation-timing-function:linear;animation-fill-mode:forwards}
@keyframes svf{from{opacity:0;filter:blur(8px)}to{opacity:1;filter:none}}
@keyframes svr{from{opacity:0;transform:translateY(30px);filter:blur(14px)}to{opacity:1;transform:none;filter:none}}
@keyframes svlt{from{opacity:0;transform:translateX(-115px);filter:blur(8px)}to{opacity:1;transform:none;filter:none}}
@keyframes svrt{from{opacity:0;transform:translateX(115px);filter:blur(8px)}to{opacity:1;transform:none;filter:none}}
@keyframes svz{from{opacity:0;transform:scale(1.14);filter:blur(14px)}to{opacity:1;transform:none;filter:none}}
@keyframes svp{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
@keyframes svw{from{opacity:0;clip-path:circle(0% at 50% 50%)}to{opacity:1;clip-path:circle(75% at 50% 50%)}}
@keyframes svfl{to{transform:translateY(-13px)}}@keyframes svdr{to{transform:translate(77px,32px)}}
@keyframes svpu{to{transform:scale(1.5)}}@keyframes svbr{to{transform:scale(1.12)}}@keyframes svkb{to{transform:scale(1.1)}}
@keyframes svsw{to{transform:rotate(var(--rot))}}@keyframes svru{to{transform:translateX(var(--dx))}}
.svpw .sl.tr-fade{animation:svtf 1.6s ease both}.svpw .sl.tr-dissolver{animation:svtd 1.8s ease both}
.svpw .sl.tr-zoom{animation:svtz 1.4s cubic-bezier(.16,1,.3,1) both}.svpw .sl.tr-empurrar{animation:svtp 1.2s cubic-bezier(.16,1,.3,1) both}
.svpw .sl.prev.tr-empurrar-out{animation:svtpo 1.2s cubic-bezier(.16,1,.3,1) both}.svpw .sl.tr-cortina{animation:svtc 1.4s cubic-bezier(.65,0,.35,1) both}
.svpw .sl.tr-morph{animation:svtf .9s ease both}
@keyframes svtf{from{opacity:0}to{opacity:1}}@keyframes svtd{0%{opacity:0;filter:brightness(0)}100%{opacity:1;filter:none}}
@keyframes svtz{from{opacity:0;transform:scale(1.15)}to{opacity:1;transform:none}}
@keyframes svtp{from{transform:translateY(100%)}to{transform:none}}@keyframes svtpo{to{transform:translateY(-100%)}}
@keyframes svtc{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
.svpw .sl.cur [data-m=phone]{view-transition-name:svpphone}.svpw .sl.cur [data-m=screen]{view-transition-name:svpscreen}
::view-transition-group(*){animation-duration:1.6s;animation-timing-function:cubic-bezier(.16,1,.3,1)}
.svpw .ui{position:absolute;left:0;right:0;bottom:0;display:flex;gap:8px;align-items:center;justify-content:center;padding:12px;background:linear-gradient(transparent,rgba(0,0,0,.55));transition:opacity .4s;z-index:5}
.svpw .ui.off{opacity:0;pointer-events:none}
.svpw .ui button{font:600 15px Arial,sans-serif;color:#fff;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);border-radius:10px;min-width:44px;min-height:44px;padding:0 14px;cursor:pointer}
.svpw .ui span{font:600 14px Arial,sans-serif;min-width:70px;text-align:center}
.svpw .notas{position:absolute;left:16px;right:16px;bottom:76px;max-height:40%;overflow:auto;background:rgba(0,0,0,.78);border-radius:12px;padding:14px 18px;font:17px/1.5 Arial,sans-serif;white-space:pre-wrap;z-index:6}
@media (prefers-reduced-motion:reduce){.svpw .go{animation-duration:1ms!important;animation-delay:0ms!important;animation-iteration-count:1!important}.svpw .sl{animation:none!important}}
`;

/** Player: autossuficiente (vai serializado para dentro do HTML baixado). Não usa nada de fora da função. */
export function player(root, opts = {}) {
  const stage = root.querySelector('.stage');
  const slides = [...root.querySelectorAll('.sl')];
  const cont = root.querySelector('[data-c]');
  const ui = root.querySelector('.ui');
  let i = -1, passo = 0, idle;
  const ajustar = () => {
    const k = Math.min(root.clientWidth / 1920, root.clientHeight / 1080);
    stage.style.transform = `translate(${(root.clientWidth - 1920 * k) / 2}px,${(root.clientHeight - 1080 * k) / 2}px) scale(${k})`;
  };
  const camadas = (sl, g) => sl.querySelectorAll(`[data-g="${g}"]`);
  function disparar(sl, g, inst) {
    camadas(sl, g).forEach((c) => { if (inst && c.classList.contains('e')) c.classList.add('inst'); c.classList.add('go'); });
  }
  function limpar(sl) {
    sl.querySelectorAll('.go,.inst').forEach((c) => c.classList.remove('go', 'inst'));
    sl.querySelectorAll('video').forEach((v) => v.pause());
  }
  function mostrar(n, final = false) {
    if (n < 0 || n >= slides.length || n === i) return;
    const ant = slides[i], novo = slides[n], tr = novo.dataset.t, fwd = n > i;
    const troca = () => {
      slides.forEach((s) => s.classList.remove('cur', 'prev', 'tr-fade', 'tr-dissolver', 'tr-zoom', 'tr-empurrar', 'tr-cortina', 'tr-morph', 'tr-empurrar-out'));
      if (ant) { ant.classList.add('prev'); if (tr === 'empurrar' && fwd) ant.classList.add('tr-empurrar-out'); }
      novo.classList.add('cur');
      if (ant && (tr !== 'morph' || !document.startViewTransition)) novo.classList.add('tr-' + (fwd ? tr : 'fade'));
      limpar(novo); void novo.offsetWidth;
      const max = Number(novo.dataset.p) || 0;
      passo = final ? max : 0;
      for (let g = 0; g <= passo; g++) disparar(novo, g, final && g > 0);
      novo.querySelectorAll('video').forEach((v) => { try { v.currentTime = 0; v.play().catch(() => {}); } catch (e) { /* ignora */ } });
      i = n;
      if (cont) cont.textContent = `${n + 1} / ${slides.length}`;
      const nt = root.querySelector('.notas');
      if (nt) nt.textContent = novo.querySelector('.nt')?.innerHTML.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') || '';
      setTimeout(() => { if (ant && i === n) { ant.classList.remove('prev', 'tr-empurrar-out'); limpar(ant); } }, 1900);
    };
    if (ant && tr === 'morph' && fwd && document.startViewTransition) document.startViewTransition(troca); else troca();
  }
  const prox = () => { const sl = slides[i]; if (passo < (Number(sl.dataset.p) || 0)) { passo++; disparar(sl, passo); } else mostrar(i + 1); };
  const volta = () => mostrar(i - 1, true);
  const acordar = () => { if (!ui) return; ui.classList.remove('off'); clearTimeout(idle); idle = setTimeout(() => ui.classList.add('off'), 2600); };
  const tela = () => { const d = document; if (d.fullscreenElement) d.exitFullscreen?.(); else root.requestFullscreen?.().catch(() => {}); };
  const teclas = (e) => {
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); prox(); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); volta(); }
    else if (e.key === 'Home') mostrar(0); else if (e.key === 'End') mostrar(slides.length - 1, true);
    else if (e.key === 'f' || e.key === 'F') tela();
    else if (e.key === 'n' || e.key === 'N') root.querySelector('.notas')?.toggleAttribute('hidden');
    else if (e.key === 'Escape' && opts.fechar && !document.fullscreenElement) opts.fechar();
    acordar();
  };
  let x0 = null;
  stage.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  stage.addEventListener('pointerup', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) { if (dx < 0) prox(); else volta(); return; }
    if (e.clientX < root.clientWidth / 3) volta(); else prox();
    acordar();
  });
  root.addEventListener('pointermove', acordar);
  root.querySelector('[data-a=prev]')?.addEventListener('click', volta);
  root.querySelector('[data-a=next]')?.addEventListener('click', prox);
  root.querySelector('[data-a=full]')?.addEventListener('click', tela);
  root.querySelector('[data-a=notas]')?.addEventListener('click', () => root.querySelector('.notas')?.toggleAttribute('hidden'));
  root.querySelector('[data-a=fechar]')?.addEventListener('click', () => opts.fechar?.());
  document.addEventListener('keydown', teclas);
  const ro = new ResizeObserver(ajustar); ro.observe(root);
  ajustar(); mostrar(0); acordar();
  return { prox, volta, ir: mostrar, destruir() { document.removeEventListener('keydown', teclas); ro.disconnect(); slides.forEach(limpar); } };
}

/** Marcação do player (sem <html>): para embutir numa página existente. */
export function marcacaoWeb(cena, fonte = (p) => p, { fechar = false } = {}) {
  return `<div class="svpw" tabindex="-1"><div class="stage">${cena.slides.map((s, i) => slideHtml(s, i, fonte)).join('')}</div>` +
    '<div class="notas" hidden></div><div class="ui"><button type="button" data-a="prev" aria-label="Slide anterior">‹</button>' +
    '<span data-c></span><button type="button" data-a="next" aria-label="Próximo">›</button>' +
    '<button type="button" data-a="notas">Notas</button><button type="button" data-a="full">Tela cheia</button>' +
    (fechar ? '<button type="button" data-a="fechar">Fechar</button>' : '') + '</div></div>';
}

/** Arquivo HTML único (abre offline em qualquer navegador). `fonte(path)` deve devolver data URIs. */
export function escreverWeb(cena, fonte = (p) => p) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>${esc(cena.titulo)}</title><style>html,body{margin:0;background:#000;height:100%}${CSS}</style></head><body>` +
    marcacaoWeb(cena, fonte) +
    `<script>(${player.toString()})(document.querySelector('.svpw'));</script></body></html>`;
}
