// Kits prontos das campanhas: uma arte-mãe por campanha (oficial ou gerada) e três composições, sem custo por proposta.
// Título, datas, local e logo são compostos pelo motor; a IA só gera o fundo, sem texto e sem rosto identificável.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CAMPANHAS, campanhaPorId, ESTILOS, FORMATOS } from './catalogo.mjs';
import { gerarImagem, criarMedidor } from '../slides-pro/ia.mjs';
import { createZip } from '../kit/zip.mjs';
import { quemE } from '../clientes/iasd.mjs';
import { assinaturaOficial, temLogoOficial, temLogoDepartamento } from '../cerebro/logo-oficial.mjs';
import { listarBase } from './base.mjs';

export const dirCampanhas = (env = process.env) => env.SVP_CAMPANHAS_DIR || fileURLToPath(new URL('../../data/campanhas', import.meta.url));
const erro = (m, status = 400) => Object.assign(new Error(m), { status });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mimeDe = (b) => (b?.[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b?.[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : '');
const uri = (b) => `data:${mimeDe(b)};base64,${b.toString('base64')}`;
const ler = (p) => readFile(p).catch(() => null);
const campanha = (id) => { const c = campanhaPorId(id); if (!c) throw erro('Campanha não encontrada.', 404); return c; };

async function versoes(dir, id) {
  const nomes = await readdir(path.join(dir, id)).catch(() => []);
  return nomes.map((n) => /^v(\d+)-alta$/.exec(n)).filter(Boolean).map((m) => Number(m[1])).sort((a, b) => a - b);
}

/** Arte em uso: a oficial enviada vale mais que a gerada. */
async function arte(dir, id, versao) {
  const base = path.join(dir, id);
  const [oa, ol, titulo] = await Promise.all(['oficial-alta', 'oficial-larga', 'oficial-titulo'].map((n) => ler(path.join(base, n))));
  const v = await versoes(dir, id);
  const n = v.includes(Number(versao)) ? Number(versao) : v.at(-1);
  const [ga, gl] = n ? await Promise.all(['alta', 'larga'].map((t) => ler(path.join(base, `v${n}-${t}`)))) : [null, null];
  const alta = oa || ol || ga, larga = ol || oa || gl || ga;
  return alta ? { alta, larga, titulo, oficial: Boolean(oa || ol), versao: n || 0 } : null;
}

// Trava de qualidade: arte feita pelo motor é RASCUNHO até o dono aprovar; só arte oficial ou aprovada sai como kit.
const aprovada = async (dir, id) => Number(await readFile(path.join(dir, id, 'aprovado'), 'utf8').catch(() => 0));

export async function aprovar(id, versao, { dir }) {
  campanha(id);
  const a = await arte(dir, id, versao);
  if (!a || a.oficial || !a.versao || Number(versao) !== a.versao) throw erro('Não há rascunho para aprovar.', 409);
  await writeFile(path.join(dir, id, 'aprovado'), String(a.versao));
}

export async function listarCampanhas({ dir, cerebroDir = '' }) {
  return Promise.all(CAMPANHAS.map(async (c) => {
    const a = await arte(dir, c.id);
    return { id: c.id, nome: c.nome, departamento: c.departamento, programa: c.programa, antes: c.antes, titulo: c.titulo, data: c.data, confirmada: c.confirmada, versiculo: c.versiculo,
      pronta: Boolean(a), oficial: Boolean(a?.oficial), tituloOficial: Boolean(a?.titulo), versoes: await versoes(dir, c.id),
      base: await listarBase(c.id, { dir }), aprovada: await aprovada(dir, c.id),
      logos: cerebroDir ? { iasd: await temLogoOficial({ dir: cerebroDir }), departamento: await temLogoDepartamento(c.departamento, { dir: cerebroDir }), campanha: Boolean(a?.titulo) } : null };
  }));
}

export const existe = (id) => Boolean(campanhaPorId(id));

export async function guardarOficial(id, tipo, buf, { dir }) {
  campanha(id);
  if (!['alta', 'larga', 'titulo'].includes(tipo)) throw erro('Tipo de arte desconhecido.');
  if (!mimeDe(buf)) throw erro('Envie PNG ou JPG.');
  if (buf.length > 25 * 1024 * 1024) throw erro('Arquivo acima de 25 MB.', 413);
  await mkdir(path.join(dir, id), { recursive: true });
  await writeFile(path.join(dir, id, `oficial-${tipo}`), buf);
}

/** Gera uma nova arte-mãe (alta e larga). É a única parte paga: duas imagens. */
export async function gerarArte(id, { dir, env = process.env, gerar = gerarImagem }) {
  const c = campanha(id);
  const limite = Number(env.SVP_CAMPANHAS_ARTES_MAX || 30);
  const total = (await Promise.all(CAMPANHAS.map((x) => versoes(dir, x.id)))).reduce((s, v) => s + v.length, 0);
  if (total >= limite) throw erro(`Limite de ${limite} artes geradas atingido (controle de custo).`, 429);
  const n = (await versoes(dir, id)).at(-1) + 1 || 1;
  // Arte-mãe é a peça mais vista: vai primeiro ao Nano Banana Pro / GPT Image (qualidade 'pro'), sempre pelo orçamento.
  const medidor = criarMedidor(env);
  const alta = await gerar(`${c.cena}; acabamento pictórico de cartaz; metade de cima calma e ampla para o título`, { env, proporcao: '9:16', qualidade: 'pro', medidor, etapa: 'campanha-alta' });
  const larga = await gerar(`${c.cena}; acabamento pictórico de cartaz; assunto à esquerda, direita calma para o título`, { env, proporcao: '16:9', qualidade: 'pro', medidor, etapa: 'campanha-larga' });
  await mkdir(path.join(dir, id), { recursive: true });
  await writeFile(path.join(dir, id, `v${n}-larga`), larga.bytes);
  await writeFile(path.join(dir, id, `v${n}-alta`), alta.bytes); // por último: só aparece quando o par está completo
  return { versao: n };
}

let fontesCss = null;
async function fontes() {
  fontesCss ??= (await Promise.all([['M', 'Montserrat'], ['P', 'PlayfairDisplay'], ['O', 'Poppins']].map(async ([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${(await readFile(new URL(`../../assets/fonts/${f}-Variable.woff2`, import.meta.url))).toString('base64')}) format('woff2');font-weight:100 900}`))).join('');
  return fontesCss;
}

export function htmlPeca(c, a, { estilo, formato, local = '', quando = '', assinatura = null, css = '', rascunho = false }) {
  const [W, H] = FORMATOS[formato];
  const larga = W > H, u = Math.min(W, H) / 100, cartaz = formato === 'cartaz';
  const data = quando || c.data;
  const v = (d) => `linear-gradient(${d})`;
  const veu = {
    epico: larga ? v('90deg,rgba(7,12,32,0) 30%,rgba(7,12,32,.74) 62%,rgba(7,12,32,.84)') : v('180deg,rgba(7,12,32,.88),rgba(7,12,32,.66) 36%,rgba(7,12,32,0) 57%,rgba(7,12,32,0) 70%,rgba(7,12,32,.92)'),
    editorial: larga ? v('90deg,rgba(10,10,14,.9),rgba(10,10,14,.6) 45%,rgba(10,10,14,0) 70%') : v('180deg,rgba(10,10,14,.35),rgba(10,10,14,0) 30%,rgba(10,10,14,.78) 62%,rgb(10,10,14) 84%'),
    impacto: v('180deg,rgba(0,0,0,.35),rgba(0,0,0,0) 30%'),
  }[estilo];
  const caixa = {
    epico: larga ? 'left:46%;right:4%;top:8%;bottom:8%;justify-content:center;align-items:center;text-align:center' : 'left:7%;right:7%;top:6%;align-items:center;text-align:center',
    editorial: larga ? 'left:6%;width:48%;top:8%;bottom:8%;justify-content:center' : `left:8%;right:8%;bottom:${cartaz ? 21 : 13}%`,
    impacto: larga ? `right:0;width:46%;top:0;bottom:0;justify-content:center;padding:0 ${u * 5}px;background:${c.cor}` : `left:0;right:0;top:${cartaz ? 43 : 64}%;bottom:0;padding:${u * 4}px ${u * 7}px 0;background:${c.cor}`,
  }[estilo];
  const tinta = estilo === 'impacto' ? '#12131a' : '#fff';
  const palavra = {
    epico: `font:900 ${u * 17}px/.88 M;letter-spacing:-.035em;background:linear-gradient(180deg,#fff 35%,${c.cor});-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 ${u * 2.4}px ${c.cor}88)`,
    editorial: `font:700 ${u * 13.5}px/.95 P;letter-spacing:-.01em`,
    impacto: `font:900 ${u * 15}px/.9 O;letter-spacing:-.04em;color:${tinta}`,
  }[estilo];
  const titulo = a.titulo ? `<img class="lockup" src="${uri(a.titulo)}" alt="">`
    : `<div class="antes">${esc(c.antes)}</div><div class="palavra">${c.titulo.split(' ').map((p) => `<span>${esc(p)}</span>`).join('<br>')}</div>`;
  const rodape = cartaz ? `<div class="onde"><p><b>ONDE:</b> ${esc(local)}</p><p><b>QUANDO:</b> ${esc(data)}</p></div>` : '';
  return `<!doctype html><meta charset="utf-8"><style>${css}
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${estilo === 'editorial' ? '#0a0a0e' : '#0b1020'}}
  .f{position:absolute;inset:0;${estilo === 'impacto' ? (larga ? 'right:46%;' : `bottom:${cartaz ? 57 : 36}%;`) : estilo === 'editorial' && !larga ? 'top:-15%;bottom:15%;' : ''}background:url(${uri(larga ? a.larga : a.alta)}) center ${estilo === 'impacto' ? '84%' : 'center'}/cover}
  .v{position:absolute;inset:0;background:${veu}}
  .t{position:absolute;display:flex;flex-direction:column;box-sizing:border-box;color:${tinta};font-family:M;gap:${u * 1.8}px;${caixa}}
  .selo{align-self:${estilo === 'epico' ? 'center' : 'flex-start'};border:${u * .18}px solid ${estilo === 'impacto' ? tinta : c.cor};border-radius:99px;padding:${u * .8}px ${u * 2.4}px;font-weight:700;font-size:${u * 2.1}px;letter-spacing:.32em;text-transform:uppercase}
  .antes{font:italic 500 ${u * 7.4}px/1.05 P}.palavra{${palavra};max-width:100%}.palavra span{display:inline-block;white-space:nowrap}
  .lockup{max-width:100%;max-height:${H * .32}px;object-fit:contain;align-self:${estilo === 'epico' ? 'center' : 'flex-start'}}
  ${estilo === 'epico' ? '.data,.verso,.local,.antes{text-shadow:0 0 .35em rgba(7,12,32,.95),0 0 1.1em rgba(7,12,32,.9)}' : ''}
  .data{font-weight:800;font-size:${u * 3.5}px;letter-spacing:.05em;text-transform:uppercase}.verso{font:italic 400 ${u * 2.5}px/1.35 P;opacity:.92;text-wrap:balance}
  .local{font-weight:500;font-size:${u * 2.4}px;letter-spacing:.08em}
  .onde{position:absolute;left:7%;right:7%;bottom:9%;background:rgba(255,255,255,.94);color:#151821;border-radius:${u * 2}px;padding:${u * 2.4}px ${u * 3.4}px;font:500 ${u * 2.8}px M}.onde p{margin:${u}px 0}
  .ass{position:absolute;left:50%;transform:translateX(-50%);bottom:${u * 3}px;height:${u * 7}px;max-width:80%;object-fit:contain;${estilo === 'impacto' && !larga ? 'filter:brightness(0);' : ''}}
  .ia{position:absolute;right:${u * 1.2}px;top:${u * 2}px;writing-mode:vertical-rl;font:400 ${u * 1.1}px M;color:rgba(255,255,255,.6)}
  </style><div class="f"></div><div class="v"></div>
  <div class="t"><span class="selo">${esc(c.nome)}</span>${titulo}${cartaz ? '' : `<div class="data">${esc(data)}</div>`}${local && !cartaz ? `<div class="local">${esc(local)}</div>` : ''}<div class="verso">${esc(c.versiculo)}</div></div>
  ${rodape}${assinatura ? `<img class="ass" src="${uri(assinatura)}" alt="">` : ''}${a.oficial ? '' : '<div class="ia">Imagem generativa</div>'}${rascunho ? `<div style="position:absolute;left:0;top:46%;width:100%;text-align:center;transform:rotate(-18deg);font:900 ${u * 11}px M;letter-spacing:.2em;color:rgba(255,255,255,.34);text-shadow:0 0 6px rgba(0,0,0,.35)">RASCUNHO</div>` : ''}`;
}

let fila = Promise.resolve();
/** Renderiza peças em um só navegador, uma tarefa por vez (o servidor é pequeno). */
function renderizar(pecas) {
  const tarefa = fila.then(async () => {
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ timeout: 20000, ...(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {}) });
    try {
      const page = await browser.newPage();
      const saida = [];
      for (const { html, formato } of pecas) {
        await page.setViewportSize({ width: FORMATOS[formato][0], height: FORMATOS[formato][1] });
        await page.setContent(html);
        // Palavra longa encolhe até caber: nunca cortar nem quebrar o título.
        await page.evaluate(async () => {
          await document.fonts.ready;
          const p = document.querySelector('.palavra'), caixa = document.querySelector('.t');
          if (!p) return;
          const larguraUtil = caixa.clientWidth - parseFloat(getComputedStyle(caixa).paddingLeft) * 2;
          for (let i = 0; i < 60 && [...p.querySelectorAll('span')].some((s) => s.offsetWidth > larguraUtil); i += 1) p.style.fontSize = `${parseFloat(getComputedStyle(p).fontSize) * 0.95}px`;
        });
        saida.push(await page.screenshot({ type: 'jpeg', quality: 92 }));
      }
      return saida;
    } finally { await browser.close(); }
  });
  fila = tarefa.catch(() => {});
  return tarefa;
}

function limpar(o = {}) {
  const t = (v, n) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
  return { nivel: t(o.nivel, 20), sede: t(o.sede, 40), igreja: t(o.igreja, 40), local: t(o.local, 70), quando: t(o.quando, 50), versao: t(o.versao, 4) };
}

async function preparar(id, dados, { dir, cerebroDir }) {
  const c = campanha(id), o = limpar(dados), a = await arte(dir, id, o.versao);
  if (!a) throw erro('Esta campanha ainda não tem arte.', 409);
  const quem = quemE(o);
  const assinatura = quem.nivel ? await assinaturaOficial(quem.assinatura, { dir: cerebroDir }) : null;
  // Sem a logo oficial cadastrada, o nome de quem convida entra como texto junto do local.
  const local = !assinatura && quem.assinatura ? [quem.assinatura, o.local].filter(Boolean).join(' · ') : o.local;
  return { c, a, o, assinatura, local, css: await fontes() };
}

/** Uma peça pronta (com cache em disco). */
export async function peca(id, estilo, formato, dados, ctx) {
  if (!ESTILOS.some(([e]) => e === estilo) || !Object.hasOwn(FORMATOS, formato)) throw erro('Proposta ou formato desconhecido.', 404);
  const p = await preparar(id, dados, ctx);
  const rascunho = !p.a.oficial && (await aprovada(ctx.dir, id)) !== p.a.versao;
  const html = htmlPeca(p.c, p.a, { estilo, formato, local: p.local, quando: p.o.quando, assinatura: p.assinatura, css: p.css, rascunho });
  const cache = path.join(ctx.dir, id, 'cache', `${createHash('sha1').update(html).digest('hex')}.jpg`);
  const pronto = await ler(cache);
  if (pronto) return pronto;
  const [jpg] = await renderizar([{ html, formato }]);
  await mkdir(path.dirname(cache), { recursive: true });
  await writeFile(cache, jpg);
  return jpg;
}

/** Kit completo de uma proposta: todos os formatos em um ZIP. */
export async function kitZip(id, estilo, dados, ctx) {
  if (!ESTILOS.some(([e]) => e === estilo)) throw erro('Proposta desconhecida.', 404);
  const p = await preparar(id, dados, ctx);
  if (!p.a.oficial && (await aprovada(ctx.dir, id)) !== p.a.versao) throw erro('Esta arte é rascunho: aprove a versão antes de baixar o kit.', 409);
  const formatos = Object.keys(FORMATOS);
  const imagens = await renderizar(formatos.map((formato) => ({ formato, html: htmlPeca(p.c, p.a, { estilo, formato, local: p.local, quando: p.o.quando, assinatura: p.assinatura, css: p.css }) })));
  const leia = `${p.c.nome} · proposta ${estilo}\n${p.a.oficial ? 'Fundo: arte oficial enviada.' : 'Fundo: imagem generativa do SVP. Não é a arte oficial da Divisão ou União.'}\n${p.c.confirmada ? '' : 'ATENÇÃO: data a confirmar.\n'}Arquivos em JPG (RGB). Para gráfica, conferir tamanho, sangria e cor.\n`;
  return createZip([...formatos.map((f, i) => ({ name: `${id}_${estilo}_${f}.jpg`, data: imagens[i] })), { name: 'LEIA.txt', data: Buffer.from(leia, 'utf8') }]);
}
