// Monta o PROTÓTIPO da vitrine com imagens reais, sem custo: usa as artes oficiais da base e as artes-mãe já geradas.
// Uso: node scripts/vitrine-prototipo.mjs [pasta-das-campanhas]. Cria data/sites/<id fixo>: imagens/*.jpg, brief.json, catalogo.json.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, rm, access } from 'node:fs/promises';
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
// Recorte 4:5. cx,cy = centro (fração), z = altura do recorte (fração da altura da imagem), t = tratamento.
async function capa(nome, src, cx, cy, z, t = 'nat') {
  const vf = `crop='min(iw,ih*${z}*0.8)':'min(ih,ih*${z})':'max(0,min(iw-min(iw,ih*${z}*0.8),iw*${cx}-min(iw,ih*${z}*0.8)/2))':'max(0,min(ih-min(ih,ih*${z}),ih*${cy}-min(ih,ih*${z})/2))',scale=520:650:flags=lanczos${TRAT[t]}`;
  await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', src, '-vf', vf, '-frames:v', '1', '-q:v', '4', path.join(img, `${nome}.jpg`)]);
  return `${nome}.jpg`;
}
async function largo(nome, src, { w = 1600, h = 900, cx = 0.5, cy = 0.5, z = 1, t = 'nat' } = {}) {
  const vf = `crop='min(iw,ih*${z}*${w / h})':'min(ih,ih*${z})':'max(0,min(iw-min(iw,ih*${z}*${w / h}),iw*${cx}-min(iw,ih*${z}*${w / h})/2))':'max(0,min(ih-min(ih,ih*${z}),ih*${cy}-min(ih,ih*${z})/2))',scale=${w}:${h}:flags=lanczos${TRAT[t]}`;
  await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', src, '-vf', vf, '-frames:v', '1', '-q:v', '5', path.join(img, `${nome}.jpg`)]);
  return `${nome}.jpg`;
}
async function retrato(nome, src, h = 900) {
  await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', src, '-vf', `scale=-2:${h}:flags=lanczos`, '-frames:v', '1', '-q:v', '4', path.join(img, `${nome}.jpg`)]);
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

await rm(img, { recursive: true, force: true }); await mkdir(img, { recursive: true });
for (const f of [...SS.map((c) => mae(c, 'alta'))]) await access(f);   // falha cedo se a origem estiver errada

const blocos = [];
let n = 0;
for (const [titulo, hue, itens] of SERIES) {
  const lista = [];
  for (const [nome, fonte, cx, cy, z, t] of itens) {
    const src = Array.isArray(fonte) ? base(...fonte) : fonte;
    lista.push({ titulo: nome, subtitulo: `Série fictícia · ${6 + (n % 6)} peças`, hue: (hue + lista.length * 11) % 360, pecas: pecas.slice(0, 3 + (n % 5)), imagem: await capa(`c${String(++n).padStart(2, '0')}`, src, cx, cy, z, t) });
  }
  blocos.push({ titulo, itens: lista });
}

// Destaques: material REAL da base (artes oficiais 2027) e uma proposta do SVP.
const destaques = [
  { titulo: 'Jesus faz tudo novo', chamada: 'Semana Santa 2027', subtitulo: 'Arte oficial da Divisão: feed, story, telão e vídeo de abertura prontos para a sua igreja.', bloco: 'Evangelismo', oficial: true, selo: 'Arte oficial 2027',
    fundo: await largo('d1-fundo', base('semana-santa', 'e6532db088a8463f'), { z: 1 }), imagem: await retrato('d1-arte', base('semana-santa', 'dda6e48b458690b8')), pecas: ['feed', 'story', 'telão', 'vídeo em loop', 'sermões em PPTX'] },
  { titulo: 'Nossa identidade em Jesus', chamada: '10 Dias de Clamor 2027', subtitulo: 'Arte oficial para a semana de oração: fundos de telão e arte quadrada para as redes.', bloco: 'Geral', oficial: true, selo: 'Arte oficial 2027',
    lado: 'direita', fundo: await largo('d2-fundo', base('dez-dias', '3858ea6852b37bc6'), { z: 1 }), imagem: await retrato('d2-arte', base('dez-dias', '543c0b64b6a1cfa2')), pecas: ['arte quadrada', 'fundos de telão'] },
  { titulo: 'Missão para todos', chamada: 'OneVoice27', subtitulo: 'Identidade oficial da comunicação mundial: banner, story e molduras para a sua igreja.', bloco: 'Comunicação', oficial: true, selo: 'Arte oficial 2027',
    fundo: await largo('d3-fundo', base('onevoice27', '31ce39bf73bd6210'), { cy: .22, z: .45 }), imagem: await retrato('d3-arte', base('onevoice27', '31ce39bf73bd6210')), pecas: ['banner', 'story', 'molduras', 'logos'] },
  { titulo: 'Batismo da Primavera', chamada: 'Proposta do SVP · rascunho', subtitulo: 'Arte criada pelo motor, ainda sem aprovação: serve para ver como uma campanha sem material oficial aparece na vitrine.', bloco: 'Evangelismo', oficial: false, selo: 'Rascunho do SVP',
    fundo: await largo('d4-fundo', L('primavera'), { z: 1 }), imagem: await retrato('d4-arte', A('primavera')), pecas: ['feed', 'story', 'cartaz', 'telão'] },
];
await writeFile(path.join(dir, 'catalogo.json'), JSON.stringify({ blocos, destaques }));
await writeFile(path.join(dir, 'brief.json'), JSON.stringify(BriefSchema.parse({ igreja: 'Studio Visual Pro', tema: 'Vitrine de kits', subtitulo: 'Kits prontos para cada departamento da igreja.', cor: '#F2B94A', catalogo: true })));
console.log('ok', ID, `${blocos.reduce((s, b) => s + b.itens.length, 0)} capas, ${destaques.length} destaques`);
