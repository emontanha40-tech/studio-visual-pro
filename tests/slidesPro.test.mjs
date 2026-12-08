import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

process.env.SLIDES_PRO_DIR = mkdtempSync(path.join(tmpdir(), 'svp-slides-'));
const require = createRequire(import.meta.url);
const JSZip = require('jszip');

const { buildPalette } = await import('../src/slides-pro/palette.mjs');
const { RoteiroSchema, BriefingSchema } = await import('../src/slides-pro/schema.mjs');
const { roteiroLocal, planejar, copiasDaReferencia } = await import('../src/slides-pro/planner.mjs');
const { renderizarPptx } = await import('../src/slides-pro/pptx.mjs');
const { gerarApresentacao } = await import('../src/slides-pro/index.mjs');
const { salvarAnexo } = await import('../src/slides-pro/media.mjs');
const { createServer } = await import('../server.mjs');

const ROTEIRO = {
  titulo: 'Teste', marca: 'TESTE',
  slides: [
    { tipo: 'capa', boasVindas: 'Sejam bem-vindos', titulo: 'Ayon', subtitulo: 'Tudo em um só lugar.' },
    { tipo: 'iphone', eyebrow: 'Visão', titulo: 'Uma comunidade. Um app.', itens: [{ icone: 'casa', texto: 'Centralizada' }], etiquetas: [{ icone: 'check', texto: 'Ativo' }] },
    { tipo: 'iphone', eyebrow: 'Silos', titulo: 'Todos os sistemas. Um toque.', itens: [{ icone: 'email', texto: 'E-mail' }] },
    { tipo: 'divisoria', rotulo: 'Bloco 02', titulo: 'Governança', frase: 'O gestor decide.' },
    { tipo: 'cartoes', eyebrow: 'Perfis', titulo: 'Cada pessoa vê o que precisa.', cartoes: [{ icone: 'usuarios', nome: 'Diretoria' }, { icone: 'usuarios', nome: 'Membro', destaque: true }] },
    { tipo: 'fluxo', eyebrow: 'Acesso', titulo: 'Entrou. Pronto.', etapas: [{ icone: 'usuarios', texto: 'Cadastra' }, { icone: 'chave', texto: 'Entra' }, { icone: 'raio', texto: 'Ajusta' }], frase: 'Sem senha.' },
    { tipo: 'duo', eyebrow: 'Parceria', titulo: 'Nós criamos.', lados: [{ icone: 'lampada', nome: 'Nós', palavras: ['Ideia'] }, { icone: 'cadeado', nome: 'Parceiro', palavras: ['Escala'] }] },
    { tipo: 'destaque', frase: 'Tudo em um só lugar.' },
    { tipo: 'chips', eyebrow: 'Mercados', titulo: 'Uma base.', itens: [{ icone: 'coracao', texto: 'Igrejas' }, { icone: 'ícone-inexistente', texto: 'Vendas' }] },
    { tipo: 'cta', chamada: 'Venham', titulo: 'All in.', frase: 'Juntos.' },
  ],
};

const NEUTRO = {
  titulo: 'Retiro de jovens', marca: 'RETIRO 27',
  slides: [
    { tipo: 'capa', titulo: 'Retiro 27', subtitulo: 'Três dias para recomeçar.' },
    { tipo: 'chips', eyebrow: 'Programação', titulo: 'Louvor. Palavra. Comunhão.', itens: [{ icone: 'musica', texto: 'Louvor' }, { icone: 'livro', texto: 'Palavra' }] },
    { tipo: 'cta', chamada: 'Inscrições abertas', titulo: 'Vem com tudo', frase: 'Garanta sua vaga até março.' },
  ],
};

test('paleta: deriva tons da cor da marca e suaviza roxo pesado', () => {
  const azul = buildPalette('#2F6FE4');
  for (const v of Object.values(azul)) assert.match(v, /^[0-9A-F]{6}$/);
  const roxo = buildPalette('#5B21B6');
  assert.notEqual(roxo.destaque, '5B21B6');
});

test('esquema: corta textos longos, troca ícone desconhecido e recusa tipo inválido', () => {
  const r = RoteiroSchema.parse(ROTEIRO);
  assert.equal(r.slides[8].itens[1].icone, 'estrela');
  const longo = RoteiroSchema.parse({ ...ROTEIRO, slides: [{ tipo: 'capa', titulo: 'x'.repeat(80) }, ...ROTEIRO.slides.slice(1)] });
  assert.ok(longo.slides[0].titulo.length <= 30);
  assert.throws(() => RoteiroSchema.parse({ ...ROTEIRO, slides: [{ tipo: 'tabela' }, ...ROTEIRO.slides] }));
  assert.throws(() => BriefingSchema.parse({ tema: 'a' }));
});

test('roteiro local: sem IA ainda gera estrutura válida com capa e CTA', () => {
  const r = roteiroLocal(BriefingSchema.parse({ tema: 'Retiro de jovens', conteudo: 'Três dias. Louvor e palavra. Inscrições abertas. Traga sua família.' }));
  assert.equal(r.slides[0].tipo, 'capa');
  assert.equal(r.slides.at(-1).tipo, 'cta');
});

test('planejar: usa a IA configurada, corrige JSON inválido na 2ª tentativa e marca provedores', async () => {
  let chamadas = 0;
  const clientes = {
    gemini: async () => 'Briefing refinado: público jovem, três blocos, chamada para inscrição.',
    anthropic: async () => (++chamadas === 1 ? 'não é json' : JSON.stringify(NEUTRO)),
  };
  const b = BriefingSchema.parse({ tema: 'Teste de IA' });
  const { roteiro, rastro } = await planejar(b, [], { clientes, env: {} });
  assert.equal(rastro.refino, 'gemini');
  assert.equal(rastro.roteiro, 'anthropic');
  assert.equal(chamadas, 2);
  assert.ok(roteiro.slides.every((s) => s.tipo !== 'iphone'), 'sem telas enviadas, iPhone vira chips');
});

test('a casa, não os móveis: roteiro que copia frases da referência é recusado e a IA escreve de novo', async () => {
  const copias = copiasDaReferencia(RoteiroSchema.parse(ROTEIRO), 'Retiro de jovens');
  for (const f of ['ayon', 'all in', 'tudo em um só lugar', 'uma comunidade. um app']) assert.ok(copias.includes(f), f);
  const proprias = copiasDaReferencia(RoteiroSchema.parse(ROTEIRO), 'Projeto Ayon: tudo em um só lugar, all in');
  for (const f of ['ayon', 'all in', 'tudo em um só lugar']) assert.ok(!proprias.includes(f), 'cliente escreveu: ' + f);
  let n = 0;
  const clientes = { anthropic: async () => JSON.stringify(++n === 1 ? ROTEIRO : NEUTRO) };
  const { roteiro, rastro } = await planejar(BriefingSchema.parse({ tema: 'Retiro de jovens' }), [], { clientes, env: {} });
  assert.equal(n, 2);
  assert.equal(rastro.roteiro, 'anthropic');
  assert.equal(roteiro.slides[0].titulo, 'Retiro 27');
});

test('composição varia com a semente (mesmo roteiro, móveis diferentes)', async () => {
  const roteiro = RoteiroSchema.parse(NEUTRO);
  const xmls = new Set();
  for (const semente of [1, 2, 3, 4, 5, 6]) {
    const zip = await JSZip.loadAsync(await renderizarPptx(roteiro, { cor: '#C2410C', semente, midia: {} }));
    xmls.add((await zip.file('ppt/slides/slide1.xml').async('string')).replace(/id="\d+"/g, ''));
  }
  assert.ok(xmls.size >= 2, 'capas diferentes entre sementes');
});

test('planejar: IA fora do ar cai no roteirizador local com aviso', async () => {
  const clientes = { anthropic: async () => { throw new Error('HTTP 401'); } };
  const { rastro } = await planejar(BriefingSchema.parse({ tema: 'Queda de IA' }), [], { clientes, env: {} });
  assert.equal(rastro.roteiro, 'local');
  assert.ok(rastro.avisos.length);
});

test('PPTX: todos os tipos com animações nativas, Morph entre iPhones, notas e sem pastas no ZIP', async () => {
  const roteiro = RoteiroSchema.parse({ ...ROTEIRO, slides: ROTEIRO.slides.map((s) => ({ ...s, notas: '(1 min) fala' })) });
  const buf = await renderizarPptx(roteiro, { cor: '#2F6FE4', semente: 3, midia: {} });
  const zip = await JSZip.loadAsync(buf);
  const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  assert.equal(slides.length, ROTEIRO.slides.length);
  const s3 = await zip.file('ppt/slides/slide3.xml').async('string');
  assert.match(s3, /p159:morph/);
  const s6 = await zip.file('ppt/slides/slide6.xml').async('string');
  assert.match(s6, /<p:timing>/);
  assert.match(s6, /clickEffect/);
  assert.match(s6, /animMotion/);
  const s1 = await zip.file('ppt/slides/slide1.xml').async('string');
  assert.match(s1, /evt="onBegin"/);
  assert.doesNotMatch(s1, /<\/a:r><a:pPr/);
  assert.ok(Object.keys(zip.files).some((n) => n.startsWith('ppt/notesSlides/')));
  assert.ok(!Object.values(zip.files).some((f) => f.dir));
});

test('anexo de vídeo de qualquer formato vira MP4 da tela e toca sozinho no slide do iPhone', { timeout: 120000 }, async (t) => {
  const { execFileSync } = await import('node:child_process');
  const dir = mkdtempSync(path.join(tmpdir(), 'svp-vid-'));
  const mov = path.join(dir, 'tela.mov');
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=390x844:rate=30', '-t', '2', '-c:v', 'mpeg4', mov]);
  } catch { t.skip('ffmpeg indisponível'); return; }
  const { readFileSync } = await import('node:fs');
  const a = await salvarAnexo(readFileSync(mov), { nome: 'tela.mov' });
  assert.equal(a.uso, 'tela');
  const r = await gerarApresentacao({ tema: 'Teste vídeo', anexos: [a.id], semente: 1 }, {
    roteiro: { titulo: 'Vídeo', slides: [{ tipo: 'capa', titulo: 'Oi' }, { tipo: 'iphone', eyebrow: 'App', titulo: 'Veja', itens: [], video: 0 }, { tipo: 'cta', chamada: 'Fim', titulo: 'Tchau' }] },
  });
  const zip = await JSZip.loadAsync(readFileSync(r.caminho));
  assert.ok(Object.keys(zip.files).some((n) => /\.mp4$/.test(n)));
  const s2 = await zip.file('ppt/slides/slide2.xml').async('string');
  assert.match(s2, /playFrom\(0\.0\)/);
  assert.match(s2, /repeatCount="indefinite"/);
  assert.match(s2, /roundRect/);
});

test('API: status, anexo, geração (um lote por vez) e download', async () => {
  const server = createServer({
    env: {},
    kitDeps: {
      slidesProGerar: async (body) => {
        const r = await gerarApresentacao({ ...body, semente: 5 }, { roteiro: ROTEIRO });
        return r;
      },
    },
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const st = await (await fetch(base + '/api/slides-pro/status')).json();
    assert.equal(st.modo, 'local');
    const up = await fetch(base + '/api/slides-pro/anexos?nome=roteiro.txt', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'Conteúdo do anexo' });
    const anexo = (await up.json()).anexo;
    assert.equal(anexo.uso, 'texto');
    const ruim = await fetch(base + '/api/slides-pro/gerar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"tema":"x"}' });
    assert.equal(ruim.status, 400);
    const ok = await fetch(base + '/api/slides-pro/gerar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tema: 'Teste API', anexos: [anexo.id] }) });
    const j = await ok.json();
    assert.equal(ok.status, 200, j.erro);
    assert.equal(j.caminho, undefined, 'caminho interno não vaza');
    const dl = await fetch(base + j.downloadUrl);
    assert.equal(dl.status, 200);
    assert.match(dl.headers.get('content-type'), /presentationml/);
    assert.equal((await fetch(base + '/api/slides-pro/arquivo/' + 'a'.repeat(24) + '/x.pptx')).status, 404);
    assert.equal((await fetch(base + '/slides-pro')).status, 200);
  } finally {
    server.close();
  }
});

test('MCP: initialize, lista ferramentas e entrega as regras', async () => {
  const proc = spawn(process.execPath, [new URL('../scripts/mcp-slides-pro.mjs', import.meta.url).pathname], { env: { ...process.env, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '' } });
  const linhas = [];
  let buf = '';
  proc.stdout.on('data', (d) => { buf += d; const p = buf.split('\n'); buf = p.pop(); linhas.push(...p.filter(Boolean).map((l) => JSON.parse(l))); });
  const msgs = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'regras_slides_pro', arguments: {} } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'gerar_slides_pro', arguments: { tema: 'Fora', arquivos: ['/etc/passwd'] } } },
  ];
  for (const m of msgs) proc.stdin.write(JSON.stringify(m) + '\n');
  const ate = Date.now() + 20000;
  while (linhas.length < 4 && Date.now() < ate) await new Promise((r) => setTimeout(r, 50));
  proc.kill();
  const por = Object.fromEntries(linhas.map((l) => [l.id, l]));
  assert.equal(por[1].result.serverInfo.name, 'svp-slides-pro');
  assert.deepEqual(por[2].result.tools.map((t) => t.name), ['regras_slides_pro', 'gerar_slides_pro']);
  assert.match(por[3].result.content[0].text, /Gerador de Slides PRO/);
  assert.equal(por[4].result.isError, true, 'arquivo fora das pastas liberadas é recusado');
});
