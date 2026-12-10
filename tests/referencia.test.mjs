import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

process.env.SLIDES_PRO_DIR = mkdtempSync(path.join(tmpdir(), 'svp-ref-'));
const require = createRequire(import.meta.url);
const PptxGenJS = require('pptxgenjs');
const { lerZip, perfilDoPptx, perfilPorVisao, blocoReferencia, extrairJson, unirPerfis, analisarModelo, PERFIL } = await import('../src/slides-pro/referencia.mjs');
const { salvarAnexo } = await import('../src/slides-pro/media.mjs');
const { dadosCliente } = await import('../src/slides-pro/planner.mjs');

async function pptxModelo() {
  const p = new PptxGenJS(); p.layout = 'LAYOUT_16x9'; p.theme = { headFontFace: 'Georgia', bodyFontFace: 'Arial' };
  const s = p.addSlide(); s.background = { color: '0B1B3A' };
  s.addText('Título do modelo', { x: 0.8, y: 0.6, w: 8, h: 1, fontSize: 44, color: 'FFFFFF', bold: true });
  s.addText('Texto de apoio', { x: 0.8, y: 2.2, w: 6, h: 1, fontSize: 18, color: 'CCCCCC' });
  s.addShape(p.ShapeType.rect, { x: 0.8, y: 4, w: 2, h: 0.4, fill: { color: 'F5A623' } });
  return Buffer.from(await p.write({ outputType: 'nodebuffer' }));
}
// PNG 1×1 válido
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const JSON_IA = JSON.stringify({ identidade: { estilo: 'editorial escuro', personalidade: 'sóbrio', tom: 'acolhedor' }, composicao: { estrutura: 'título à esquerda', hierarquia: ['título', 'apoio', 'CTA'], grade: '12 colunas', pontoFocal: 'título' }, tipografia: { titulo: 'serifada, peso 700, caixa alta', corpo: 'sem serifa', pareamento: 'serif + sans', caixa: 'alta', escala: '2.5×' }, paleta: [{ hex: '#0B1B3A', papel: 'fundo' }, { hex: 'azul', papel: 'inválida' }, { hex: '#F5A623', papel: 'destaque' }], espacamentos: { margens: '8%', respiro: 'generoso', proporcoes: '16:9' }, elementos: ['faixa de cor'], acabamento: ['gradiente suave'], regras: ['use destaque âmbar só no CTA'] });

test('lerZip recusa arquivo que não é ZIP e lê o PPTX', async () => {
  assert.throws(() => lerZip(Buffer.from('isto não é um zip')), /ZIP/);
  const z = lerZip(await pptxModelo());
  assert.ok(z.nomes.some((n) => /^ppt\/slides\/slide1\.xml$/.test(n)));
  assert.match(z.ler('ppt/presentation.xml').toString('utf8'), /sldSz/);
});

test('PPTX: engenharia visual medida no arquivo, sem IA', async () => {
  const p = perfilDoPptx(await pptxModelo());
  assert.equal(p.origem, 'pptx');
  assert.equal(p.tipografia.titulo, 'Georgia'); assert.equal(p.tipografia.corpo, 'Arial');
  assert.ok(p.paleta.length >= 4 && p.paleta.every((c) => /^#[0-9A-F]{6}$/.test(c.hex)));
  assert.ok(p.medido.some((m) => /maior 44 pt/.test(m)), `tamanhos medidos: ${p.medido.join(' | ')}`);
  assert.match(p.espacamentos.proporcoes, /1\.78/);
  assert.ok(p.regras.length >= 2);
});

test('visão: valida o JSON, descarta cor inválida, aceita cerca de código e recusa sem IA', async () => {
  assert.deepEqual(extrairJson('```json\n{"a":1}\n```'), { a: 1 });
  const chamadas = [];
  const visao = { anthropic: async (a) => { chamadas.push(a); return '```json\n' + JSON_IA + '\n```'; } };
  const { perfil, provedor } = await perfilPorVisao([{ mime: 'image/jpeg', base64: 'AAAA' }], visao);
  assert.equal(provedor, 'anthropic'); assert.equal(perfil.paleta.length, 2, 'hex inválido descartado');
  assert.match(chamadas[0].system, /NÃO transcreva textos/); assert.equal(chamadas[0].etapa, 'referencia');
  await assert.rejects(perfilPorVisao([{ mime: 'image/jpeg', base64: 'AAAA' }], {}), /Nenhuma IA com visão/);
  await assert.rejects(perfilPorVisao([], visao), /Sem imagem/);
});

test('modelo de imagem: salva, interpreta uma vez (cache) e entra no prompt com a trava anticópia', async () => {
  const meta = await salvarAnexo(PNG, { nome: 'modelo.png', mime: 'image/png', papel: 'referencia' });
  assert.equal(meta.uso, 'referencia'); assert.equal(meta.formato, 'imagem');
  let n = 0; const visao = { anthropic: async () => { n++; return JSON_IA; } };
  const a = await analisarModelo(meta.id, { visao }); const b = await analisarModelo(meta.id, { visao });
  assert.equal(n, 1, 'o segundo pedido vem do cache e não paga IA de novo'); assert.equal(b.cache, true);
  const bloco = blocoReferencia(a.perfil);
  assert.match(bloco, /<referencia_visual>/); assert.match(bloco, /Não copie textos, nomes, logos, rostos nem o layout idêntico/); assert.match(bloco, /#F5A623/);
  assert.match(dadosCliente({ tema: 'T', duracaoMin: 5, perfilVisual: bloco }, []), /referencia_visual/);
});

test('PPTX como modelo: lido sem IA mesmo sem visão; PPTX fora do papel de referência é recusado', async () => {
  const buf = await pptxModelo();
  await assert.rejects(salvarAnexo(buf, { nome: 'x.pptx' }), /só é aceito como modelo de referência/);
  const meta = await salvarAnexo(buf, { nome: 'modelo.pptx', papel: 'referencia' });
  assert.equal(meta.formato, 'pptx');
  const r = await analisarModelo(meta.id, { visao: {} });
  assert.equal(r.perfil.tipografia.titulo, 'Georgia'); assert.ok(r.perfil.medido.length >= 3);
  assert.equal(PERFIL.safeParse(r.perfil).success, true);
  const { perfil: ia } = await perfilPorVisao([{ mime: 'image/jpeg', base64: 'AAAA' }], { anthropic: async () => JSON_IA });
  const u = unirPerfis(r.perfil, ia);
  assert.equal(u.tipografia.titulo, 'Georgia', 'o medido no arquivo prevalece sobre a estimativa da IA');
});

test('referência só aceita imagem, PDF e PPTX', async () => {
  await assert.rejects(salvarAnexo(Buffer.from('texto'), { nome: 'a.txt', mime: 'text/plain', papel: 'referencia' }), /PNG, JPG, WebP, PDF ou PPTX/);
});

test('PDF sem pdftoppm: vai inteiro à IA como documento (até 3 MB) e é recusado acima disso', async () => {
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
  process.env.SVP_PDFTOPPM = '0';
  const meta = await salvarAnexo(pdf, { nome: 'modelo.pdf', mime: 'application/pdf', papel: 'referencia' });
  delete process.env.SVP_PDFTOPPM;
  assert.equal(meta.formato, 'pdf');
  let mime = ''; const visao = { anthropic: async (a) => { mime = a.imagens[0].mime; return JSON_IA; } };
  const r = await analisarModelo(meta.id, { visao });
  assert.ok(r.perfil.paleta.length >= 1);
  assert.equal(mime, 'application/pdf'); assert.ok(r.avisos.some((x) => /sem pdftoppm/.test(x)));
});

test('perfil tolera excesso e tipos errados da IA sem perder a leitura paga', async () => {
  const longo = 'x'.repeat(900);
  const j = { identidade: { estilo: longo, personalidade: { a: 'sóbrio', b: 'quente' }, tom: null }, composicao: { hierarquia: Array.from({ length: 20 }, (_, i) => `n${i}`), estrutura: ['a', 'b'] }, elementos: 'só um texto', regras: Array.from({ length: 30 }, () => longo), paleta: [{ hex: '#112233', papel: longo }] };
  const { perfil } = await perfilPorVisao([{ mime: 'image/jpeg', base64: 'AAAA' }], { anthropic: async () => JSON.stringify(j) });
  assert.equal(perfil.identidade.estilo.length, 200); assert.equal(perfil.identidade.personalidade, 'sóbrio; quente'); assert.equal(perfil.identidade.tom, '');
  assert.equal(perfil.composicao.hierarquia.length, 8); assert.deepEqual(perfil.elementos, ['só um texto']); assert.equal(perfil.regras.length, 8);
  assert.equal(perfil.paleta[0].papel.length, 60);
});

test('paleta do modelo: fundo escuro vira tinta; fundo claro é ignorado; destaque sem contraste só dá o matiz', async () => {
  const { buildPalette } = await import('../src/slides-pro/palette.mjs');
  const a = buildPalette('#2F6FE4', { fundo: '#0A0F1E', destaque: '#C2410C' });
  assert.equal(a.tinta, '0A0F1E'); assert.equal(a.destaque, 'C2410C'); assert.notEqual(a.marinho, a.tinta);
  const claro = buildPalette('#2F6FE4', { fundo: '#F5F5F0' });
  assert.equal(claro.tinta, buildPalette('#2F6FE4').tinta, 'fundo claro não vira tinta (o motor desenha texto claro sobre tinta)');
  const fraco = buildPalette('#2F6FE4', { destaque: '#FFF1A8' });
  assert.notEqual(fraco.destaque, 'FFF1A8', 'amarelo claro sem contraste sobre branco não é usado direto');
});

test('geração de ponta a ponta usa a paleta do modelo no PPTX e avisa', async () => {
  const { gerarApresentacao } = await import('../src/slides-pro/index.mjs');
  const JSZip = require('jszip'); const { readFileSync } = await import('node:fs');
  const meta = await salvarAnexo(PNG, { nome: 'modelo2.png', mime: 'image/png', papel: 'referencia' });
  const ia = JSON.stringify({ paleta: [{ hex: '#0A0F1E', papel: 'fundo' }, { hex: '#C2410C', papel: 'destaque' }], tipografia: { titulo: 'serifada' }, regras: ['use destaque só no CTA'] });
  const r = await gerarApresentacao({ tema: 'Teste modelo', anexos: [meta.id], semente: 1 }, {
    visao: { anthropic: async () => ia },
    roteiro: { titulo: 'Teste', marca: 'TESTE', slides: [{ tipo: 'capa', titulo: 'Oi' }, { tipo: 'divisoria', rotulo: 'Bloco 01', titulo: 'Meio', frase: 'Uma frase.' }, { tipo: 'cta', chamada: 'Fim', titulo: 'Tchau' }] },
  });
  const zip = await JSZip.loadAsync(readFileSync(r.caminho));
  const xml = (await Promise.all(Object.keys(zip.files).filter((n) => /ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => zip.file(n).async('string')))).join('');
  assert.match(xml, /0A0F1E/i, 'o fundo do modelo aparece nos slides');
  assert.match(xml, /C2410C/i, 'o destaque do modelo aparece nos slides');
});

test('tipografia do modelo: família, caixa alta, peso leve e margem lateral (lista fechada de fontes)', async () => {
  const { tipografiaDoModelo } = await import('../src/slides-pro/tipografia.mjs');
  assert.equal(tipografiaDoModelo(null), null);
  assert.equal(tipografiaDoModelo({ tipografia: { titulo: '', corpo: '' }, espacamentos: {} }), null);
  const t = tipografiaDoModelo({ tipografia: { titulo: 'Serifada elegante (tipo Playfair), caixa alta, regular', corpo: 'sans-serif limpa' }, espacamentos: { margens: 'lateral ≈ 8%, topo ≈ 6%' } });
  assert.equal(t.titulo.face, 'Georgia');
  assert.equal(t.corpo.face, 'Arial');
  assert.equal(t.caixaAlta, true);
  assert.equal(t.regular, true);
  assert.ok(Math.abs(t.margem - 1.0666) < 0.01);
  assert.equal(tipografiaDoModelo({ tipografia: { titulo: 'Montserrat bold' } }).titulo.face, 'Arial'); // fonte fora da lista cai na mais próxima instalada
  assert.equal(tipografiaDoModelo({ tipografia: { titulo: 'Calibri' } }).titulo.face, 'Calibri');
  assert.equal(tipografiaDoModelo({ espacamentos: { margens: 'lateral ≈ 70%' } }), null); // valor absurdo é ignorado
});

test('PPTX: letra do título, caixa alta e margem do modelo chegam aos slides; sem modelo nada muda', async () => {
  const { montar, planejarCenas } = await import('../src/slides-pro/layout.mjs');
  const { iconeData, ASSETS_PADRAO } = await import('../src/slides-pro/pptx.mjs');
  const { RoteiroSchema } = await import('../src/slides-pro/schema.mjs');
  const { tipografiaDoModelo } = await import('../src/slides-pro/tipografia.mjs');
  const roteiro = RoteiroSchema.parse({ titulo: 'Retiro', marca: 'RETIRO', slides: [
    { tipo: 'capa', titulo: 'Retiro de jovens', subtitulo: 'Três dias para recomeçar.' },
    { tipo: 'chips', eyebrow: 'Programação', titulo: 'Louvor. Palavra. Comunhão.', itens: [{ icone: 'musica', texto: 'Louvor' }, { icone: 'livro', texto: 'Palavra' }] },
    { tipo: 'cta', chamada: 'Inscrições abertas', titulo: 'Vem com tudo', frase: 'Garanta sua vaga.' },
  ] });
  const gerar = (tipo) => montar(roteiro, { cor: '2F6FE4', semente: 3, plano: planejarCenas(roteiro, { semente: 3 }), icone: iconeData, assets: ASSETS_PADRAO, tipo });
  const textos = (c) => c.slides.flatMap((s) => s.els.filter((e) => e.tipo === 'texto'));
  const base = textos(gerar(null));
  assert.ok(base.every((e) => !e.o.fontFace), 'sem modelo: nada de fontFace (Arial padrão)');
  const tipo = tipografiaDoModelo({ tipografia: { titulo: 'Serifada, caixa alta', corpo: 'sans-serif' }, espacamentos: { margens: 'lateral ≈ 9%' } });
  const com = textos(gerar(tipo));
  const grandes = com.filter((e) => e.o.fontSize >= 28 && !e.o.charSpacing && e.o.bold);
  assert.ok(grandes.length >= 2);
  assert.ok(grandes.every((e) => e.o.fontFace === 'Georgia' && e.texto === e.texto.toUpperCase()), 'títulos em Georgia e caixa alta');
  const m = tipo.margem;
  const largas = com.filter((e) => e.o.w > 2 * m);
  assert.ok(largas.length > 0);
  assert.ok(largas.every((e) => e.o.x >= m - 1e-6 && e.o.x + e.o.w <= 13.333 - m + 1e-6), 'caixas largas respeitam a margem mínima do modelo');
  assert.ok(com.every((e) => e.o.w > 0 && e.o.fontSize >= 8), 'nenhuma caixa colapsada');
});
