import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { BriefingSchema, RoteiroSchema } = await import('../src/slides-pro/schema.mjs');
const { planejarKit, kitLocal, especificacoesMd, textosParaMotor, numerosForaDoBriefing, guiaIdentidadeHtml } = await import('../src/slides-pro/kit.mjs');
const { gerarApresentacao } = await import('../src/slides-pro/index.mjs');

const ROTEIRO = RoteiroSchema.parse({
  titulo: 'Retiro de jovens', marca: 'RETIRO',
  slides: [
    { tipo: 'capa', titulo: 'Retiro de jovens', subtitulo: 'Três dias para recomeçar.' },
    { tipo: 'chips', eyebrow: 'Programação', titulo: 'Louvor. Palavra. Comunhão.', itens: [{ icone: 'musica', texto: 'Louvor' }, { icone: 'livro', texto: 'Palavra' }] },
    { tipo: 'cta', chamada: 'Inscrições abertas', titulo: 'Vem com tudo', frase: 'Garanta sua vaga.' },
  ],
});
const PROMPT_BASE = 'Atue como especialista. Bloco 1: Programação. Finalize com um call to action forte.';
const briefing = (kit) => BriefingSchema.parse({ tema: 'Retiro de jovens', conteudo: 'Retiro para jovens da igreja com louvor e palavra.', kit });
const pecaIA = (titulo) => ({ titulo, subtitulo: 'Três dias para recomeçar', apoio: ['Louvor e palavra'], cta: 'Inscreva-se', composicao: 'Foto no topo, título grande.' });

test('kit: briefing sem peças não gera kit; campos do kit têm padrão', async () => {
  const b = briefing(undefined);
  assert.deepEqual(b.kit.pecas, []);
  assert.equal(b.kit.responsavel, '');
  assert.equal(await planejarKit(b, ROTEIRO, PROMPT_BASE), null);
  assert.throws(() => briefing({ pecas: ['outdoor'] }));
});

test('kit local: só as peças marcadas, mesma mensagem do roteiro, data só se informada', () => {
  const b = briefing({ pecas: ['feed', 'invitation', 'decision'], prazo: '12/12', responsavel: 'Pr. Eduardo', data: 'Sábado, 13/12 às 19h' });
  const k = kitLocal(b, ROTEIRO);
  assert.deepEqual(Object.keys(k.pecas).sort(), ['decision', 'feed', 'invitation']);
  assert.equal(k.pecas.feed.titulo, 'Retiro de jovens');
  // Regra permanente: data e local têm bloco próprio na peça; não se repetem no apoio.
  assert.ok(!k.pecas.invitation.apoio.some((a) => a.includes('13/12')));
  assert.equal(k.pecas.invitation.subtitulo, 'Três dias para recomeçar.');
  assert.equal(k.pecas.decision.titulo, 'Minha decisão');
  assert.match(k.cronograma[0].quando, /12\/12/);
  assert.match(k.cronograma[1].etapa, /Pr\. Eduardo/);
  const sem = kitLocal(briefing({ pecas: ['feed'] }), ROTEIRO);
  assert.deepEqual(numerosForaDoBriefing(sem, 'Retiro'), []);
});

test('kit com IA: recusa data inventada e peça faltando, aceita na nova tentativa', async () => {
  const b = briefing({ pecas: ['feed', 'story'], data: 'Sábado, 13/12' });
  const respostas = [
    { pecas: { feed: pecaIA('Retiro dia 20/12') , story: pecaIA('Vem') } }, // data inventada
    { pecas: { feed: pecaIA('Retiro') } }, // faltou o story
    { pecas: { feed: pecaIA('Retiro 13/12'), story: pecaIA('Vem com tudo'), outdoor: pecaIA('x') }, cronograma: [{ etapa: 'Aprovação', quando: 'a definir' }], checklist: ['Conferir data'] },
  ];
  let n = 0;
  const etapas = [];
  const ia = async ({ etapa }) => { etapas.push(etapa); return JSON.stringify(respostas[n++]); };
  const clientes = { anthropic: ia, gemini: ia }; // duas tentativas por IA; a 3ª resposta vem da próxima IA
  const { textos, rastro } = await planejarKit(b, ROTEIRO, PROMPT_BASE, [], { clientes, env: {}, disp: { anthropic: true, gemini: true } });
  assert.notEqual(rastro.provedor, 'local');
  assert.equal(n, 3);
  assert.ok(etapas.every((e) => e === 'kit'));
  assert.deepEqual(Object.keys(textos.pecas).sort(), ['feed', 'story']);
  assert.equal(textos.pecas.feed.titulo, 'Retiro 13/12');
});

test('kit com IA fora do ar: cai no kit local com aviso', async () => {
  const b = briefing({ pecas: ['feed'] });
  const clientes = { anthropic: async () => { throw new Error('fora do ar'); } };
  const { textos, rastro } = await planejarKit(b, ROTEIRO, PROMPT_BASE, [], { clientes, env: {}, disp: { anthropic: true } });
  assert.equal(rastro.provedor, 'local');
  assert.ok(textos.pecas.feed);
  assert.match(rastro.avisos.join(' '), /Kit/);
});

test('especificações: (a) técnica, (b) textos, (c) composição, cronograma e checklist', () => {
  const b = briefing({ pecas: ['feed', 'invitation', 'backdrop'], grafica: 'sangria 3 mm, CMYK', responsavel: 'Ana' });
  const k = kitLocal(b, ROTEIRO);
  const md = especificacoesMd(b, k, { marca: 'RETIRO' });
  for (const t of ['(a)', '(b)', '(c)', '1080', 'Cronograma', 'Checklist', 'CMYK', 'sangria 3 mm']) assert.ok(md.includes(t), `faltou ${t}`);
  const m = textosParaMotor(k);
  assert.equal(m.feed.hero, k.pecas.feed.titulo);
  assert.equal(m.invitation.cta_principal, k.pecas.invitation.cta);
  const html = guiaIdentidadeHtml({ marca: '<b>X</b>', paleta: { tinta: '0f1b33', destaque: '3b82f6' }, logoUri: null, direcao: '', promptBase: PROMPT_BASE });
  assert.ok(!html.includes('<b>X</b>'), 'escapa a marca');
});

test('gerarApresentacao com kit: ZIP traz apresentação, especificações, identidade e peças', { timeout: 180000 }, async () => {
  let recebido;
  const kitBuilder = async (input) => {
    recebido = input;
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (const e of input.extras) zip.file(e.name, e.data);
    for (const p of input.pieces) zip.file(`pecas/${p}.png`, 'x');
    return { zip: await zip.generateAsync({ type: 'nodebuffer' }), manifest: { pecas: input.pieces } };
  };
  const r = await gerarApresentacao({ tema: 'Retiro de jovens', conteudo: 'Retiro para jovens.', semente: 3, kit: { pecas: ['feed', 'screen'], local: 'Templo central' } }, { roteiro: ROTEIRO, kitBuilder });
  assert.ok(r.arquivoKit.endsWith('-kit.zip'));
  assert.deepEqual(r.kit.pecas, ['feed', 'screen']);
  assert.equal(r.kit.provedor, 'local');
  assert.equal(recebido.local, 'Templo central');
  assert.equal(recebido.textos.feed.hero, 'Retiro de jovens');
  assert.match(recebido.cores.primary, /^#[0-9a-f]{6}$/i);
  const { default: JSZip } = await import('jszip');
  const { readFile } = await import('node:fs/promises');
  const z = await JSZip.loadAsync(await readFile(path.join(path.dirname(r.caminho), r.arquivoKit)));
  const nomes = Object.keys(z.files);
  for (const n of ['apresentacao/prompt-base.txt', 'kit/ESPECIFICACOES.md', 'kit/kit.json', 'brand/identidade.html', 'pecas/feed.png']) assert.ok(nomes.includes(n), `faltou ${n}`);
  assert.ok(nomes.some((n) => n.startsWith('apresentacao/') && n.endsWith('.pptx')));
  assert.ok(nomes.some((n) => n.startsWith('apresentacao/') && n.endsWith('.html')));
  assert.match(r.promptBase, /Atue como/i);
});

test('regras de texto: sem repetição, palavra inteira, corte só em palavra', async () => {
  const { semRepeticao, ajustarTexto, cortarEmPalavra, quebrarLinhas } = await import('../src/slides-pro/texto.mjs');
  assert.deepEqual(semRepeticao(['Esperança Viva', '15/03 · Rua das Flores', '15/03 · Rua das Flores, 100']), ['Esperança Viva', '', '15/03 · Rua das Flores, 100']);
  assert.deepEqual(semRepeticao(['Título', 'Título']), ['Título', '']);
  const a = ajustarTexto('Série Esperança Viva — evangelismo de 4 semanas', { largura: 400, max: 90, min: 30, maxLinhas: 3, bold: true });
  assert.ok(a.linhas.every((l) => !/-$/.test(l)), 'nenhuma palavra partida');
  assert.ok(a.linhas.join(' ').includes('evangelismo'));
  assert.equal(cortarEmPalavra('Rua das Flores, 100 — Centro', 20), 'Rua das Flores…');
  assert.ok(quebrarLinhas('anticonstitucionalissimamente', 40, false, 2).every((l, i, v) => i === v.length - 1 || l.endsWith('-')), 'último recurso parte com hífen');
});

test('peças SVG: data/local uma vez só, rodapé inteiro (sem corte no meio da palavra)', async () => {
  const { renderPieceSVG } = await import('../src/kit/render.mjs');
  const { buildIdentity } = await import('../src/kit/identity.mjs');
  const { KIT_PIECES } = await import('../src/kit/catalog.mjs');
  const id = buildIdentity({ marca: 'Igreja Central', data: 'Sábado, 15/03 às 19h30', local: 'Rua das Flores, 100 — Centro' });
  id.headlines = { ...id.headlines, hero: 'Esperança Viva', subtitulo: 'Sábado, 15/03 às 19h30', cta_principal: 'Participe' };
  for (const pid of ['feed', 'whatsapp', 'story', 'screen']) {
    const svg = renderPieceSVG(KIT_PIECES.find((p) => p.id === pid), id);
    assert.equal(svg.split('15/03').length - 1, 1, `${pid}: data aparece uma vez`);
    assert.ok(svg.includes('Centro'), `${pid}: local inteiro`);
  }
});

test('kit usa foto em pé do cliente (antes era descartada) e avisa quando há mais de uma foto', { timeout: 180000 }, async () => {
  const { salvarAnexo } = await import('../src/slides-pro/media.mjs');
  const dir = mkdtempSync(path.join(tmpdir(), 'svp-foto-'));
  const mk = (nome, size) => {
    const f = path.join(dir, nome);
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=c=0x336699:s=${size}`, '-frames:v', '1', f]);
    return f;
  };
  const { readFileSync } = await import('node:fs');
  const a = await salvarAnexo(readFileSync(mk('a.jpg', '400x600')), { nome: 'a.jpg', mime: 'image/jpeg' });
  const b = await salvarAnexo(readFileSync(mk('b.jpg', '300x500')), { nome: 'b.jpg', mime: 'image/jpeg' });
  let foto;
  const kitBuilder = async (input, { photoResolver }) => {
    foto = await photoResolver();
    const { default: JSZip } = await import('jszip');
    return { zip: await new JSZip().generateAsync({ type: 'nodebuffer' }), manifest: { pecas: input.pieces } };
  };
  const r = await gerarApresentacao({ tema: 'Retiro de jovens', conteudo: 'Retiro para jovens.', semente: 3, anexos: [a.id, b.id], kit: { pecas: ['feed'] } }, { roteiro: ROTEIRO, kitBuilder });
  assert.equal(foto?.source, 'cliente', 'foto em pé deve chegar ao kit');
  assert.ok(JSON.stringify(r).includes('O kit usa 1 foto (2 enviadas)'), 'aviso de foto não usada');
});

test('entrega ao cliente: sermonário PDF + apresentação em branco + preenchida no mesmo ZIP', async () => {
  const { sermonarioHtml, roteiroEmBranco, topicosDoSlide } = await import('../src/slides-pro/sermonario.mjs');
  const roteiro = { titulo: 'Esperança', marca: 'Igreja X', slides: [
    { tipo: 'capa', titulo: 'Esperança <b>viva</b>', subtitulo: 'Série' },
    { tipo: 'fluxo', titulo: 'Passos', etapas: [{ texto: 'Ouvir' }, { texto: 'Crer' }, { texto: 'Viver' }] },
    { tipo: 'cta', chamada: 'Venha', frase: 'Domingo' },
  ] };
  assert.deepEqual(topicosDoSlide(roteiro.slides[1]).topicos, ['1. Ouvir', '2. Crer', '3. Viver']);
  const html = sermonarioHtml({ roteiro, marca: 'Igreja X', tema: 'Esperança', conteudoOriginal: 'Texto <script>x</script> original\n\nSegundo' });
  assert.ok(!html.includes('<script>x'), 'conteúdo do cliente é escapado');
  assert.ok(html.includes('Segundo') && html.includes('Texto-base original'));
  const vazio = roteiroEmBranco(roteiro, { marca: 'Igreja X' });
  assert.equal(vazio.slides.length, 3);
  assert.ok(!JSON.stringify(vazio).includes('Ouvir') && !JSON.stringify(vazio).includes('Esperança viva'));
  assert.equal(vazio.slides[1].tipo, 'fluxo');
});
