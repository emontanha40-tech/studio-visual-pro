// Monta o PROTÓTIPO da vitrine com imagens reais, sem custo: usa as artes oficiais da base e as artes-mãe já geradas.
// Uso: node scripts/vitrine-prototipo.mjs [pasta-das-campanhas]. Cria data/sites/<id fixo>: imagens/*.jpg, brief.json, catalogo.json.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, rm, access } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BriefSchema } from '../src/sites/schema.mjs';
import { dirSites } from '../src/sites/sites.mjs';

const run = promisify(execFile);
const ORIGEM = process.argv[2] || process.env.SVP_CAMPANHAS_ORIGEM || fileURLToPath(new URL('../../studio-visual-pro/data/campanhas', import.meta.url));
const ID = '7a5e00000001';
const dir = path.join(dirSites(), ID), img = path.join(dir, 'imagens');
const mae = (c, v) => path.join(ORIGEM, c, `v1-${v}`);
const base = (c, k) => path.join(ORIGEM, c, 'base', `${k}.bin`);

// Tratamentos de cor: mantêm a imagem realista, só mudam a atmosfera para as capas não parecerem repetidas.
const TRAT = {
  nat: '',
  quente: ',eq=saturation=1.15:contrast=1.04,colorbalance=rs=.07:gs=.02:bs=-.09:rm=.05:bm=-.06',
  frio: ',eq=saturation=1.05:contrast=1.06,colorbalance=rs=-.07:bs=.10:rm=-.04:bm=.06',
  suave: ',eq=saturation=.85:contrast=.96:brightness=.03',
  vivo: ',eq=saturation=1.3:contrast=1.08',
};
const NITIDEZ = ',unsharp=5:5:0.7:5:5:0';
const TMP = path.join(dir, '.tmp');
const AUTOR = fileURLToPath(new URL('../assets/fonts/', import.meta.url));
// Recorte 4:5 de uma arte (z = altura do recorte). Limita o zoom: abaixo disso a imagem de origem (768 px) fica mole.
async function recorte(dest, src, cx, cy, z, t = 'nat', [W, H] = [1040, 1300]) {
  const Wc = `min(iw,ih*${z}*0.8)`, Hc = `(${Wc}/0.8)`;
  const vf = `crop='${Wc}':'${Hc}':'max(0,min(iw-${Wc},iw*${cx}-${Wc}/2))':'max(0,min(ih-${Hc},ih*${cy}-${Hc}/2))',scale=${W}:${H}:flags=lanczos${TRAT[t]}${NITIDEZ}`;
  await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', src, '-vf', vf, '-frames:v', '1', '-q:v', '2', dest]);
}
async function largo(nome, src, { w = 1920, h = 1080, cx = 0.5, cy = 0.5, z = 1 } = {}) {
  const vf = `crop='min(iw,ih*${z}*${w / h})':'min(ih,ih*${z})':'max(0,min(iw-min(iw,ih*${z}*${w / h}),iw*${cx}-min(iw,ih*${z}*${w / h})/2))':'max(0,min(ih-min(ih,ih*${z}),ih*${cy}-min(ih,ih*${z})/2))',scale=${w}:${h}:flags=lanczos`;
  await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', src, '-vf', vf, '-frames:v', '1', '-q:v', '2', path.join(img, `${nome}.jpg`)]);
  return `${nome}.jpg`;
}
async function ajustar(nome, src, vf, q = 3) {   // reduz/recorta uma arte oficial SEM mexer na cor nem desenhar nada por cima
  await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', src, '-vf', vf, '-frames:v', '1', '-q:v', String(q), path.join(img, `${nome}.jpg`)]);
  return `${nome}.jpg`;
}
// Capa com o NOME escrito na própria arte (como a Netflix): tipografia do SVP sobre a imagem, em Chromium.
let navegador = null;
async function capaComTitulo(nome, fundoJpg, titulo, { escala = 0.75, rodape = '' } = {}) {
  navegador ||= await chromium.launch(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {});
  const letras = titulo.length;
  const tam = letras <= 10 ? 156 : letras <= 18 ? 132 : 112;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Playfair;src:url("file://${AUTOR}PlayfairDisplay-Variable.woff2");font-weight:400 900}
@font-face{font-family:Mont;src:url("file://${AUTOR}Montserrat-Variable.woff2");font-weight:100 900}
html,body{margin:0;width:1040px;height:1300px;background:#000;overflow:hidden}
.f{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.s{position:absolute;inset:0;background:linear-gradient(0deg,rgba(6,6,10,.94) 0%,rgba(6,6,10,.72) 24%,rgba(6,6,10,.18) 52%,transparent 66%),linear-gradient(180deg,rgba(6,6,10,.35),transparent 18%)}
.t{position:absolute;left:78px;right:78px;bottom:96px;text-align:center;color:#fff3d4}
h1{font:800 ${tam}px/1.02 Playfair,serif;margin:0;text-wrap:balance;text-shadow:0 8px 46px rgba(0,0,0,.75);letter-spacing:-.01em}
.o{width:150px;height:4px;margin:36px auto 0;background:linear-gradient(90deg,transparent,#e9c46a,transparent)}
p{font:600 34px/1 Mont,sans-serif;letter-spacing:.34em;margin:28px 0 0;color:#e9c46a;text-transform:uppercase}
</style><img class="f" src="file://${fundoJpg}"><div class="s"></div><div class="t"><h1>${esc(titulo)}</h1><div class="o"></div>${rodape ? `<p>${esc(rodape)}</p>` : ''}</div>`;
  await mkdir(TMP, { recursive: true });
  const arq = path.join(TMP, `${nome}.html`);
  await writeFile(arq, html);
  const pg = await navegador.newPage({ viewport: { width: 1040, height: 1300 }, deviceScaleFactor: escala });
  await pg.goto(`file://${arq}`); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(150);
  await pg.screenshot({ path: path.join(img, `${nome}.jpg`), type: 'jpeg', quality: 88 });
  await pg.close();
  return `${nome}.jpg`;
}

// [título, subtítulo, fonte, cx, cy, z, tratamento]  — séries FICTÍCIAS; as imagens são recortes das artes-mãe já geradas pelo SVP.
const SS = ['semana-santa', 'dez-dias', 'calebe', 'quebrando-silencio', 'impacto-esperanca', 'primavera', 'mutirao-natal'];
const A = (c) => mae(c, 'alta'), L = (c) => mae(c, 'larga');
const SERIES = [
  ['Evangelismo', 205, [
    ['O Caminho da Cruz', A('semana-santa'), .56, .52, .5, 'nat'], ['Luz sobre o Túmulo', L('semana-santa'), .24, .55, .95, 'quente'],
    ['Colheita no Bairro', L('impacto-esperanca'), .72, .5, .9, 'nat'], ['Palavra na Praça', A('impacto-esperanca'), .5, .32, .5, 'suave'],
    ['Águas Novas', A('primavera'), .55, .72, .5, 'nat'], ['Primavera da Fé', L('primavera'), .18, .38, .9, 'vivo'],
    ['Noite de Esperança', L('dez-dias'), .4, .3, .85, 'frio'], ['Vizinhos e Amigos', L('impacto-esperanca'), .3, .5, .95, 'quente'],
    ['Amanhecer em Jerusalém', L('semana-santa'), .8, .42, .75, 'vivo'], ['Estudo em Casa', A('impacto-esperanca'), .4, .68, .42, 'nat']]],
  ['Jovens', 25, [
    ['Rota 27', A('calebe'), .5, .64, .55, 'nat'], ['Missão no Campus', L('calebe'), .45, .55, .9, 'quente'],
    ['Fogueira de Propósito', L('dez-dias'), .22, .62, .8, 'frio'], ['Geração Sem Medo', A('dez-dias'), .5, .7, .5, 'nat'],
    ['Voz da Geração', A('calebe'), .62, .42, .5, 'vivo'], ['Acampamento Aurora', L('calebe'), .55, .3, .8, 'suave'],
    ['Maratona de Serviço', A('calebe'), .5, .55, .8, 'quente'], ['Retiro de Verão', L('calebe'), .82, .62, .8, 'vivo'],
    ['Encontro de Líderes', L('dez-dias'), .5, .45, 1, 'quente'], ['Sábado Jovem', A('semana-santa'), .5, .2, .55, 'vivo']]],
  ['Crianças', 38, [
    ['Pequenos Pastores', ['dez-dias', '3858ea6852b37bc6'], .35, .65, .75, 'nat'], ['Ovelhinhas na Escola', ['dez-dias', '7a64330345bec4ce'], .82, .62, .5, 'nat'],
    ['Natal das Crianças', L('mutirao-natal'), .62, .45, .85, 'quente'], ['Cesta da Alegria', A('mutirao-natal'), .55, .78, .45, 'nat'],
    ['Jardim da Fé', A('primavera'), .22, .22, .45, 'vivo'], ['Aventura no Rio', L('primavera'), .45, .55, .7, 'nat'],
    ['Histórias do Céu', A('dez-dias'), .5, .15, .5, 'frio'], ['Gincana da Bíblia', L('mutirao-natal'), .3, .6, .75, 'vivo'],
    ['Manhã Criativa', A('calebe'), .6, .3, .4, 'quente'], ['Clube da Colheita', L('impacto-esperanca'), .5, .28, .7, 'suave']]],
  ['Mulheres', 305, [
    ['Quebrando o Silêncio em Casa', A('quebrando-silencio'), .7, .55, .6, 'nat'], ['Café com Propósito', L('quebrando-silencio'), .22, .55, .9, 'suave'],
    ['Rede de Apoio', L('mutirao-natal'), .35, .75, .6, 'quente'], ['Manhã de Graça', A('primavera'), .55, .74, .42, 'quente'],
    ['Janela de Esperança', A('quebrando-silencio'), .5, .45, .75, 'frio'], ['Encontro de Mães', L('primavera'), .3, .55, .55, 'suave'],
    ['Retiro da Alma', L('quebrando-silencio'), .5, .5, 1, 'frio'], ['Palavra e Arte', A('mutirao-natal'), .5, .3, .5, 'vivo'],
    ['Voluntárias em Ação', L('mutirao-natal'), .35, .5, .95, 'nat'], ['Semana de Oração', A('quebrando-silencio'), .55, .85, .4, 'quente']]],
  ['Comunicação', 175, [
    ['Kit Redes Sociais', L('mutirao-natal'), .8, .45, .8, 'frio'], ['Telão do Culto', A('calebe'), .35, .2, .45, 'suave'],
    ['Cartaz do Mês', L('semana-santa'), .55, .6, .6, 'vivo'], ['Contagem Regressiva', L('dez-dias'), .5, .25, .6, 'frio'],
    ['Cartão de Decisão', A('impacto-esperanca'), .35, .62, .55, 'quente'], ['Backdrop de Palco', L('calebe'), .5, .35, .7, 'suave'],
    ['Story do Sábado', A('semana-santa'), .35, .6, .5, 'frio'], ['Teaser de Série', A('dez-dias'), .5, .7, .75, 'vivo'],
    ['Convite Digital', L('semana-santa'), .5, .2, .6, 'frio'], ['Wind Banner', A('semana-santa'), .5, .62, .38, 'quente']]],
];
const pecas = ['feed', 'story', 'WhatsApp', 'cartaz', 'telão', 'convite', 'backdrop'];

await rm(dir, { recursive: true, force: true }); await mkdir(img, { recursive: true });
await access(mae('semana-santa', 'alta'));   // falha cedo se a origem estiver errada
const camp = async (nome, c, titulo, rodape = '2027') => {   // campanha do catálogo com a arte-mãe do SVP + nome escrito
  await recorte(path.join(TMP, `${nome}.jpg`), A(c), 0.5, 0.5, 1); // arte-mãe inteira em 4:5
  return capaComTitulo(nome, path.join(TMP, `${nome}.jpg`), titulo, { rodape });
};
await mkdir(TMP, { recursive: true });

// ---- Fileira 1: as campanhas reais do catálogo (arte OFICIAL onde existe; arte-mãe do SVP nas demais) ----
const campanhas = [
  { titulo: 'Semana Santa 2027', imagem: await ajustar('k1', base('semana-santa', 'dda6e48b458690b8'), 'scale=780:975:flags=lanczos', 2) },
  { titulo: '10 Dias de Clamor 2027', imagem: await ajustar('k2', base('dez-dias', '543c0b64b6a1cfa2'), 'crop=2800:3500:350:0,scale=780:975:flags=lanczos', 2) },
  { titulo: 'OneVoice27', imagem: await ajustar('k3', base('onevoice27', '31ce39bf73bd6210'), 'scale=780:975:flags=lanczos', 2) },
  { titulo: 'Batismo da Primavera 2027', imagem: await camp('k4', 'primavera', 'Batismo da Primavera') },
  { titulo: 'Missão Calebe 2027', imagem: await camp('k5', 'calebe', 'Missão Calebe') },
  { titulo: 'Quebrando o Silêncio 2027', imagem: await camp('k6', 'quebrando-silencio', 'Quebrando o Silêncio') },
  { titulo: 'Impacto Esperança 2027', imagem: await camp('k7', 'impacto-esperanca', 'Impacto Esperança') },
  { titulo: 'Mutirão de Natal 2027', imagem: await camp('k8', 'mutirao-natal', 'Mutirão de Natal') },
];
const blocos = [{ titulo: 'Campanhas 2027', itens: campanhas }];

// ---- Fileiras por departamento: séries FICTÍCIAS, recortes das artes-mãe, com o nome escrito na arte ----
let n = 0;
for (const [titulo, hue, itens] of SERIES) {
  const lista = [];
  for (const [nome, fonte, cx, cy, z0, t] of itens) {
    const src = Array.isArray(fonte) ? base(...fonte) : fonte;
    const larga = String(src).endsWith('v1-larga');
    const z = Math.max(z0, larga ? 0.88 : 0.55);
    const id = `c${String(++n).padStart(2, '0')}`;
    await recorte(path.join(TMP, `${id}.jpg`), src, cx, cy, z, t);
    lista.push({ titulo: nome, hue: (hue + lista.length * 11) % 360, imagem: await capaComTitulo(id, path.join(TMP, `${id}.jpg`), nome) });
  }
  blocos.push({ titulo, itens: lista });
}

// ---- Destaques: arte em TELA CHEIA no maior tamanho disponível. Computador: arte larga; celular: a arte vertical inteira. ----
const vertical = (nome, src, w) => ajustar(nome, src, `scale=${w}:-2:flags=lanczos`, 2);
const destaques = [
  { titulo: 'Jesus faz tudo novo', etiqueta: 'Semana Santa 2027 · Evangelismo', descricao: 'Uma semana para olhar de perto a cruz, o túmulo vazio e a esperança de quem faz novas todas as coisas.', tituloNaArte: true, capa: 'k1.jpg',
    fundo: await ajustar('d1-fundo', base('semana-santa', 'e6532db088a8463f'), 'scale=1920:1080:flags=lanczos', 2), fundoVertical: await vertical('d1-vert', base('semana-santa', 'e08f6c72fb5659c5'), 1440) },
  { titulo: 'Nossa identidade em Jesus', etiqueta: 'Campanha 2027 · 10 Dias de Clamor', descricao: 'Dez dias de oração e jejum para lembrar quem somos e a quem pertencemos.', tituloNaArte: true, lado: 'direita', capa: 'k2.jpg',
    fundo: await ajustar('d2-fundo', base('dez-dias', '3858ea6852b37bc6'), 'scale=1920:1080:flags=lanczos', 2), fundoVertical: await vertical('d2-vert', base('dez-dias', '543c0b64b6a1cfa2'), 2000) },
  { titulo: 'OneVoice27', etiqueta: 'Campanha 2027 · Comunicação', descricao: 'A identidade oficial da comunicação mundial, com banner, story e molduras prontos para a sua igreja.', tituloNaArte: true, capa: 'k3.jpg',
    fundo: await largo('d3-fundo', base('onevoice27', '31ce39bf73bd6210'), { cy: 0.2, z: 0.45 }), fundoVertical: await vertical('d3-vert', base('onevoice27', '31ce39bf73bd6210'), 1080) },
  { titulo: 'Batismo da Primavera', etiqueta: 'Campanha 2027 · Evangelismo', descricao: 'Águas tranquilas, flores novas e a decisão de começar uma vida nova em Cristo.', capa: 'k4.jpg', cobreVertical: true,
    fundo: await largo('d4-fundo', L('primavera')), fundoVertical: await vertical('d4-vert', A('primavera'), 768) },
];
await navegador?.close();
await rm(TMP, { recursive: true, force: true });
await writeFile(path.join(dir, 'catalogo.json'), JSON.stringify({ blocos, destaques }));
await writeFile(path.join(dir, 'brief.json'), JSON.stringify(BriefSchema.parse({ igreja: 'Studio Visual Pro', tema: 'Vitrine de kits', cor: '#F2B94A', catalogo: true })));
console.log('ok', ID, `${blocos.reduce((s2, b) => s2 + b.itens.length, 0)} capas, ${destaques.length} destaques`);
