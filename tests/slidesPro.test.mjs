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
const { renderizarPptx, ASSETS_PADRAO } = await import('../src/slides-pro/pptx.mjs');
const { caber, medir, quebrarLinhas } = await import('../src/slides-pro/texto.mjs');
const { planejarCenas, montar } = await import('../src/slides-pro/layout.mjs');
const { escreverWeb } = await import('../src/slides-pro/web.mjs');
const { PRESETS } = await import('../src/slides-pro/presets.mjs');
const { clienteMcp, transcreverAudio, gerarImagem, limiteImagens } = await import('../src/slides-pro/ia.mjs');
const { numerosInventados } = await import('../src/slides-pro/planner.mjs');
const { gerarApresentacao } = await import('../src/slides-pro/index.mjs');
const { salvarAnexo } = await import('../src/slides-pro/media.mjs');
const { createServer } = await import('../server.mjs');

const ROTEIRO = {
  titulo: 'Teste', marca: 'TESTE',
  slides: [
    { tipo: 'capa', boasVindas: 'Sejam bem-vindos', titulo: 'Ayon', subtitulo: 'Tudo em um só lugar.' },
    { tipo: 'iphone', midia: 0, eyebrow: 'Visão', titulo: 'Uma comunidade. Um app.', itens: [{ icone: 'casa', texto: 'Centralizada' }], etiquetas: [{ icone: 'check', texto: 'Ativo' }] },
    { tipo: 'iphone', midia: 0, eyebrow: 'Silos', titulo: 'Todos os sistemas. Um toque.', itens: [{ icone: 'email', texto: 'E-mail' }] },
    { tipo: 'divisoria', rotulo: 'Bloco 02', titulo: 'Governança', frase: 'O gestor decide.' },
    { tipo: 'cartoes', eyebrow: 'Perfis', titulo: 'Cada pessoa vê o que precisa.', cartoes: [{ icone: 'usuarios', nome: 'Diretoria' }, { icone: 'usuarios', nome: 'Membro', destaque: true }] },
    { tipo: 'fluxo', eyebrow: 'Acesso', titulo: 'Entrou. Pronto.', etapas: [{ icone: 'usuarios', texto: 'Cadastra' }, { icone: 'chave', texto: 'Entra' }, { icone: 'raio', texto: 'Ajusta' }], frase: 'Sem senha.' },
    { tipo: 'duo', eyebrow: 'Parceria', titulo: 'Nós criamos.', lados: [{ icone: 'lampada', nome: 'Nós', palavras: ['Ideia'] }, { icone: 'cadeado', nome: 'Parceiro', palavras: ['Escala'] }] },
    { tipo: 'destaque', frase: 'Tudo em um só lugar.' },
    { tipo: 'chips', eyebrow: 'Mercados', titulo: 'Uma base.', itens: [{ icone: 'coracao', texto: 'Igrejas' }, { icone: 'ícone-inexistente', texto: 'Vendas' }] },
    { tipo: 'cta', chamada: 'Venham', titulo: 'All in.', frase: 'Juntos.' },
  ],
};

// Uma "tela" de celular de teste: metadados + variante pronta (no servidor vem do FFmpeg).
const TELA = [{ nome: 'tela.png', tipo: 'imagem', w: 900, h: 1600 }];
const telaPronta = () => ({ tipo: 'imagem', path: ASSETS_PADRAO.bloom, w: 516, h: 1164 });

const PROMPT_BASE = `Atue como especialista em eventos para jovens. Com base no texto enviado, desenvolva um roteiro executivo completo para uma apresentação de alto impacto.
O objetivo é encher o retiro para jovens da igreja.
Estruture a apresentação em 2 blocos estratégicos, detalhando slide a slide:
Bloco 1: Programação. Louvor, palavra e comunhão.
Bloco 2: Inscrição. Como garantir a vaga.
Finalize com um call to action forte, convidando os jovens a se inscrever.`;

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
    gemini: async () => PROMPT_BASE,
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
  const clientes = { anthropic: async ({ etapa }) => (etapa === 'refino' ? PROMPT_BASE : JSON.stringify(++n === 1 ? ROTEIRO : NEUTRO)) };
  const { roteiro, rastro } = await planejar(BriefingSchema.parse({ tema: 'Retiro de jovens' }), [], { clientes, env: {} });
  assert.equal(n, 2);
  assert.equal(rastro.roteiro, 'anthropic');
  assert.equal(roteiro.slides[0].titulo, 'Retiro 27');
});

test('composição varia com a semente (mesmo roteiro, móveis diferentes)', async () => {
  const roteiro = RoteiroSchema.parse(NEUTRO);
  const xmls = new Set();
  for (const semente of [1, 2, 3, 4, 5, 6]) {
    const zip = await JSZip.loadAsync(await renderizarPptx(roteiro, { cor: '#C2410C', semente }));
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
  const buf = await renderizarPptx(roteiro, { cor: '#2F6FE4', semente: 3, midias: TELA, midia: telaPronta });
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
  assert.equal(a.uso, 'midia');
  assert.equal(a.tipo, 'video');
  const r = await gerarApresentacao({ tema: 'Teste vídeo', anexos: [a.id], semente: 1 }, {
    roteiro: { titulo: 'Vídeo', slides: [{ tipo: 'capa', titulo: 'Oi' }, { tipo: 'iphone', eyebrow: 'App', titulo: 'Veja', itens: [], midia: 0 }, { tipo: 'cta', chamada: 'Fim', titulo: 'Tchau' }] },
  });
  const zip = await JSZip.loadAsync(readFileSync(r.caminho));
  assert.ok(Object.keys(zip.files).some((n) => /\.mp4$/.test(n)));
  const s2 = await zip.file('ppt/slides/slide2.xml').async('string');
  assert.match(s2, /playFrom\(0\.0\)/);
  assert.match(s2, /repeatCount="indefinite"/);
  assert.match(s2, /roundRect/);
  const html = readFileSync(r.caminhoWeb, 'utf8');
  assert.match(html, /<video[^>]+data:video\/mp4;base64,/);
  assert.match(html, /muted/);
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

// ---------------- v2: habilidades, presets, web animada, porta de IA ----------------

test('texto: caber reduz o corpo até o título caber na caixa, sem estourar', () => {
  const t = 'Uma comunidade inteira conectada em um único aplicativo simples';
  const r = caber(t, { w: 5, h: 1.6, max: 60, bold: true });
  assert.ok(r.pt < 60 && r.pt >= 10);
  assert.ok(r.linhas * r.pt * 1.2 / 72 <= 1.6 + 1e-6);
  for (const l of quebrarLinhas(t, r.pt, true, 5 * 0.97)) assert.ok(medir(l, r.pt, true) <= 5 * 1.001);
  assert.equal(caber('Oi', { w: 5, h: 2, max: 60 }).pt, 60);
});

test('presets: cada preset gera cenas e transições do próprio repertório; semente muda o plano', () => {
  const roteiro = RoteiroSchema.parse(ROTEIRO);
  for (const [id, P] of Object.entries(PRESETS)) {
    const plano = planejarCenas(roteiro, { preset: id, semente: 9, midias: TELA });
    plano.forEach((p, i) => {
      assert.ok(p.cena, `${id} slide ${i + 1} sem cena`);
      if (p.transicao !== 'morph' && i > 0 && !roteiro.slides[i].transicao) assert.ok(P.transicoes.includes(p.transicao), `${id}: ${p.transicao}`);
    });
  }
  const a = JSON.stringify(planejarCenas(roteiro, { preset: 'surpresa', semente: 1, midias: TELA }));
  const b = JSON.stringify(planejarCenas(roteiro, { preset: 'surpresa', semente: 2, midias: TELA }));
  assert.notEqual(a, b);
});

test('PPTX e web saem das mesmas cenas: mesmos slides, mesmos grupos de clique e transições', async () => {
  const roteiro = RoteiroSchema.parse(ROTEIRO);
  const plano = planejarCenas(roteiro, { preset: 'cinematico', semente: 4, midias: TELA });
  const cena = montar(roteiro, { cor: '#2F6FE4', semente: 4, plano, midia: telaPronta, icone: (n) => 'image/png;base64,' + n, assets: ASSETS_PADRAO });
  const html = escreverWeb(cena, (p) => 'data:image/png;base64,AAAA' + (p ? '' : ''));
  assert.match(html, /^<!doctype html>/i);
  assert.equal((html.match(/class="sl[ "]/g) || []).length, cena.slides.length);
  for (const [i, sl] of cena.slides.entries()) {
    const cliques = sl.spec.groups.filter((g) => g.click).length;
    const m = html.match(new RegExp(`data-i="${i}"[^>]*data-p="(\\d+)"`)) || html.match(new RegExp(`data-p="(\\d+)"[^>]*data-i="${i}"`));
    assert.ok(m, `slide ${i + 1} sem passos`);
    assert.equal(Number(m[1]), cliques, `slide ${i + 1}: passos web ≠ cliques PPTX`);
  }
  assert.doesNotMatch(html, /<script[^>]+src=/, 'web animada autocontida');
  assert.doesNotMatch(html, /https?:\/\//, 'sem chamadas de rede');
  assert.match(html, /prefers-reduced-motion/);
});

test('honestidade: número que o cliente não deu é apontado', () => {
  const r = { slides: [{ tipo: 'numero', numero: '320', legenda: 'membros' }, { tipo: 'numero', numero: '95%', legenda: 'satisfação' }] };
  assert.deepEqual(numerosInventados(r, 'Já temos 320 membros no teste.'), ['95%']);
});

function fetchFalso(respostas) {
  const chamadas = [];
  const f = async (url, init) => {
    const body = init.body instanceof FormData ? null : JSON.parse(init.body || 'null');
    chamadas.push({ url, headers: init.headers, body });
    const r = respostas(body, url);
    return new Response(r.corpo ?? '', { status: r.status ?? 200, headers: r.headers ?? { 'content-type': 'application/json' } });
  };
  f.chamadas = chamadas;
  return f;
}

test('porta MCP: initialize → initialized → tools/call (SSE), com sessão e token', async () => {
  const env = { SVP_IA_MCP_URL: 'http://hub.local/mcp', SVP_IA_MCP_TOKEN: 'tk' };
  const f = fetchFalso((b) => {
    if (b.method === 'initialize') return { corpo: JSON.stringify({ jsonrpc: '2.0', id: b.id, result: { protocolVersion: '2025-06-18' } }), headers: { 'content-type': 'application/json', 'mcp-session-id': 'S1' } };
    if (b.method === 'notifications/initialized') return { status: 202 };
    return { corpo: `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: b.id, result: { content: [{ type: 'text', text: 'olá' }] } })}\n\n`, headers: { 'content-type': 'text/event-stream' } };
  });
  const c = await clienteMcp({ env, fetchImpl: f }).chamar('gerar_texto', { prompt: 'x' });
  assert.deepEqual(c, [{ type: 'text', text: 'olá' }]);
  assert.deepEqual(f.chamadas.map((x) => x.body.method), ['initialize', 'notifications/initialized', 'tools/call']);
  assert.equal(f.chamadas[2].headers['mcp-session-id'], 'S1');
  assert.equal(f.chamadas[0].headers.authorization, 'Bearer tk');
});

test('áudio: transcrição pelo hub MCP e reserva no Gemini quando o hub falha', async () => {
  const env = { SVP_IA_MCP_URL: 'http://hub.local/mcp', GEMINI_API_KEY: 'g' };
  const f = fetchFalso((b, url) => {
    if (url.includes('generativelanguage')) return { corpo: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'texto do gemini' }] } }] }) };
    return { status: 500 };
  });
  const r = await transcreverAudio(Buffer.from('abc'), 'audio/mpeg', { env, fetchImpl: f });
  assert.deepEqual(r, { texto: 'texto do gemini', provedor: 'gemini' });
  await assert.rejects(transcreverAudio(Buffer.from('a'), 'audio/mpeg', { env: {}, fetchImpl: f }), /nenhum provedor/);
});

test('imagens por IA: desligadas sem orçamento; prompt sempre leva a guarda (sem rostos, texto ou logos)', async () => {
  assert.equal(limiteImagens({}), 0);
  assert.equal(limiteImagens({ SLIDES_PRO_IMAGENS_MAX: '2' }), 2);
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  const f = fetchFalso(() => ({ corpo: JSON.stringify({ predictions: [{ bytesBase64Encoded: png, mimeType: 'image/png' }] }) }));
  const im = await gerarImagem('pôr do sol sobre a cidade', { env: { GEMINI_API_KEY: 'g', SLIDES_PRO_IMAGEN_MODEL: 'imagen-x' }, fetchImpl: f });
  assert.equal(im.provedor, 'gemini');
  assert.match(JSON.stringify(f.chamadas[0].body), /rosto|face/i);
  const g = fetchFalso(() => ({ corpo: JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: png, mimeType: 'image/png' } }] } }] }) }));
  assert.equal((await gerarImagem('campo ao amanhecer', { env: { GEMINI_API_KEY: 'g' }, fetchImpl: g })).provedor, 'gemini');
  assert.match(JSON.stringify(g.chamadas[0].body), /responseModalities/);
});

test('modelo base 1: refino fora do formato é recusado; sem IA o prompt base é montado no mesmo formato', async () => {
  const { validarPromptBase, promptBaseLocal } = await import('../src/slides-pro/planner.mjs');
  assert.throws(() => validarPromptBase('Briefing refinado curto e sem blocos, só um resumo qualquer do que o cliente pediu para a apresentação de domingo à noite.'), /modelo base 1/);
  assert.equal(validarPromptBase(PROMPT_BASE), PROMPT_BASE.trim());
  const b = BriefingSchema.parse({ tema: 'Retiro de jovens', publico: 'jovens' });
  const p = promptBaseLocal(b, RoteiroSchema.parse(ROTEIRO));
  assert.doesNotThrow(() => validarPromptBase(p));
  assert.match(p, /Bloco 2: Governança/);
});
