import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const { REGRAS, IAS, ordemDaRegra, statusTime, ceoLocal, conversarCeo, hubAssessor, limparCacheHub } = await import('../src/time/time.mjs');
const { ordem } = await import('../src/slides-pro/planner.mjs');
const { cenaAnimadaHtml, renderTelaoAnimado, renderTemporizador } = await import('../src/kit/motion.mjs');
const { gerarApresentacao } = await import('../src/slides-pro/index.mjs');
const { RoteiroSchema } = await import('../src/slides-pro/schema.mjs');
const { createServer } = await import('../server.mjs');

const ROTEIRO = RoteiroSchema.parse({
  titulo: 'Recomeço', marca: 'VIDA',
  slides: [{ tipo: 'capa', titulo: 'Recomeço', subtitulo: 'Série de janeiro' }, { tipo: 'destaque', frase: 'Um novo começo.' }, { tipo: 'cta', chamada: 'Venha', titulo: 'Domingo', frase: 'Te esperamos.' }],
});

test('regra do time: ordem por atividade, só IAs ativas, com troca por variável', () => {
  assert.ok(REGRAS.every((r) => r.ordem.every((id) => IAS.some((i) => i.id === id))), 'toda regra usa IAs cadastradas');
  assert.deepEqual(ordemDaRegra('refino', { gemini: true, anthropic: true }, {}), ['gemini', 'anthropic']);
  assert.deepEqual(ordemDaRegra('roteiro', { gemini: true, anthropic: true }, {}), ['anthropic', 'gemini']);
  assert.deepEqual(ordemDaRegra('roteiro', { gemini: true, anthropic: true }, { SVP_REGRA_ROTEIRO: 'gemini,anthropic' }), ['gemini', 'anthropic']);
  assert.deepEqual(ordem({}, 'kit', { openai: true, anthropic: true }), ['anthropic', 'openai'], 'o planner segue a regra');
  assert.deepEqual(ordem({ SLIDES_PRO_ROTEIRO: 'openai' }, 'roteiro', { openai: true, anthropic: true }), ['openai'], 'variável antiga continua valendo');
});

test('status do time: mostra IAs ativas sem expor chaves; hub desconectado é honesto', async () => {
  const env = { ANTHROPIC_API_KEY: 'segredo-de-teste-123', FAL_KEY: 'outro-segredo-456' };
  const s = await statusTime({ env });
  const json = JSON.stringify(s);
  assert.ok(!json.includes('segredo-de-teste-123') && !json.includes('outro-segredo-456'), 'nenhuma chave no status');
  assert.ok(!json.includes('ANTHROPIC_API_KEY'), 'nem o nome da variável de cada IA');
  assert.equal(s.ias.find((i) => i.id === 'anthropic').ativa, true);
  assert.equal(s.ias.find((i) => i.id === 'gemini').ativa, false);
  assert.equal(s.regras.find((r) => r.atividade === 'roteiro').trabalhando, 'anthropic');
  assert.equal(s.hub.conectado, false);
  assert.match(s.hub.motivo, /SVP_IA_MCP_URL/);
});

test('hub do Assessor Studio: lista CEO e agentes pela ferramenta listar_agentes (MCP simulado)', async () => {
  limparCacheHub();
  const chamadas = [];
  const fetchImpl = async (_url, init) => {
    const msg = JSON.parse(init.body); chamadas.push(msg.method);
    const r = (result) => new Response(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }), { headers: { 'content-type': 'application/json', 'mcp-session-id': 's1' } });
    if (msg.method === 'initialize') return r({ protocolVersion: '2025-06-18', capabilities: {} });
    if (msg.method === 'notifications/initialized') return new Response(null, { status: 202 });
    if (msg.method === 'tools/list') return r({ tools: [{ name: 'gerar_texto' }, { name: 'listar_agentes', description: 'time' }] });
    if (msg.method === 'tools/call') return r({ content: [{ type: 'text', text: JSON.stringify({ agentes: [{ nome: 'CEO', papel: 'Coordena', status: 'online' }, { nome: 'Redator', papel: 'Textos' }, { semNome: true }] }) }] });
    throw new Error('inesperado');
  };
  const h = await hubAssessor({ env: { SVP_IA_MCP_URL: 'https://hub.exemplo/mcp' }, fetchImpl, agora: 1 });
  assert.equal(h.conectado, true);
  assert.deepEqual(h.agentes.map((a) => a.nome), ['CEO', 'Redator']);
  assert.ok(chamadas.includes('tools/list'));
  limparCacheHub();
  const fora = await hubAssessor({ env: { SVP_IA_MCP_URL: 'https://hub.exemplo/mcp' }, fetchImpl: async () => { throw new Error('ECONNREFUSED'); }, agora: 2 });
  assert.equal(fora.conectado, false);
  assert.match(fora.motivo, /não respondeu/);
  limparCacheHub();
});

test('CEO local: entende incluir/tirar peças e campos simples; sem pedido, explica o limite', () => {
  const r = ceoLocal('Inclua o temporizador e tire o convite', { pecas: ['feed', 'invitation'] });
  assert.deepEqual(r.alteracoes.pecas.sort(), ['feed', 'timer']);
  const d = ceoLocal('data: Domingo, 14/12 às 19h', {});
  assert.equal(d.alteracoes.data, 'Domingo, 14/12 às 19h');
  assert.equal(ceoLocal('kit completo', {}).alteracoes.pecas.length, 12);
  const nada = ceoLocal('como vocês trabalham?', {});
  assert.equal(nada.alteracoes, null);
  assert.match(nada.resposta, /não está conectado/);
});

test('chat do CEO com IA: valida JSON, filtra peças inválidas e cai no modo local se a IA falhar', async () => {
  const msgs = [{ de: 'voce', texto: 'Põe o telão animado e um outdoor' }];
  const ok = await conversarCeo({ mensagens: msgs, briefing: { pecas: ['feed'] } }, {
    env: {}, clientes: { anthropic: async ({ system, user }) => {
      assert.match(system, /CEO do Studio Visual Pro/); assert.match(user, /<briefing_atual>/);
      return '```json\n' + JSON.stringify({ resposta: 'Feito.', alteracoes: { pecas: ['feed', 'telao-animado', 'outdoor'] } }) + '\n```';
    } },
  });
  assert.equal(ok.provedor, 'anthropic');
  assert.deepEqual(ok.alteracoes.pecas, ['feed', 'telao-animado']);
  const ruim = await conversarCeo({ mensagens: [{ de: 'voce', texto: 'inclua o teaser' }] }, { env: {}, clientes: { anthropic: async () => 'não sei' } });
  assert.equal(ruim.provedor, 'local');
  assert.ok(ruim.aviso);
  assert.deepEqual(ruim.alteracoes.pecas, ['teaser']);
  await assert.rejects(conversarCeo({ mensagens: [] }, { env: {}, clientes: {} }), /Escreva/);
});

test('cena animada: escapa textos, loop sem salto, camadas, temporizador que conta e respeito a reduced-motion', async () => {
  const h = await cenaAnimadaHtml({ titulo: '<script>x</script>', marca: 'Vida', subtitulo: 'Série' });
  assert.ok(!h.includes('<script>x</script>'));
  assert.match(h, /prefers-reduced-motion:reduce/);
  assert.match(h, /cubic-bezier\(\.16,1,\.3,1\)/);
  assert.ok(!/alternate/.test(h), 'animações fecham o ciclo no mesmo período (sem alternate)');
  const t = await cenaAnimadaHtml({ modo: 'timer', titulo: 'Começamos em', segundos: 120, timerJs: true });
  assert.match(t, /2:00/); assert.match(t, /setInterval/);
  assert.match(await cenaAnimadaHtml({ camada: 'fundo' }), /class="so-fundo"/);
  assert.match(await cenaAnimadaHtml({ camada: 'frente' }), /class="so-frente"/);
});

const temVideo = (() => {
  try { execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { stdio: 'pipe' }); return Boolean(process.env.SVP_CHROMIUM_PATH || process.env.PLAYWRIGHT_BROWSERS_PATH); } catch { return false; }
})();
test('render real (pequeno): telão animado em loop e temporizador que termina em 0:00', { skip: !temVideo && 'sem FFmpeg/Chromium', timeout: 240000 }, async () => {
  const dur = (buf) => {
    const f = path.join(process.env.TMPDIR || '/tmp', `svp-${process.pid}-${Math.random().toString(36).slice(2)}.mp4`);
    require('node:fs').writeFileSync(f, buf);
    return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
  };
  const tel = await renderTelaoAnimado({ w: 320, h: 180, titulo: 'Recomeço', marca: 'Vida', vezes: 1 });
  assert.ok(tel.mp4.length > 1000); assert.ok(Math.abs(dur(tel.mp4) - 8) < 0.5);
  const tim = await renderTemporizador({ w: 320, h: 180, titulo: 'Começamos em', segundos: 3 });
  assert.ok(Math.abs(dur(tim.mp4) - 4) < 0.5); assert.match(tim.html, /0:03|3/);
});
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

test('kit com peças em movimento: entram no ZIP; só vídeo também gera ZIP; falha vira aviso', async () => {
  const motion = {
    renderTelaoAnimado: async (o) => ({ html: `<html>${o.titulo}</html>`, mp4: Buffer.from('mp4-telao') }),
    renderTemporizador: async () => ({ html: '<html>timer</html>', mp4: Buffer.from('mp4-timer') }),
    renderTeaser: async () => { throw new Error('ffmpeg ausente'); },
  };
  const r = await gerarApresentacao({ tema: 'Recomeço', conteudo: 'Série.', semente: 2, kit: { pecas: ['telao-animado', 'timer', 'teaser'] } }, { roteiro: ROTEIRO, motion });
  const { default: JSZip } = await import('jszip');
  const { readFile } = await import('node:fs/promises');
  const z = await JSZip.loadAsync(await readFile(path.join(path.dirname(r.caminho), r.arquivoKit)));
  const nomes = Object.keys(z.files);
  for (const n of ['projecao/telao-animado-1920x1080.html', 'projecao/telao-animado-1920x1080.mp4', 'video/temporizador-2min-1920x1080.mp4', 'kit/ESPECIFICACOES.md', 'manifesto.json']) assert.ok(nomes.includes(n), `faltou ${n}`);
  assert.ok(!nomes.some((n) => n.includes('teaser')));
  assert.ok(r.avisos.some((a) => /Teaser não gerado/.test(a)));
  const espec = await z.file('kit/ESPECIFICACOES.md').async('string');
  assert.match(espec, /Temporizador de 2 min/); assert.match(espec, /Telão animado/);
});

test('API: /time, /api/time e /api/ceo/chat (modo local)', async (t) => {
  const server = createServer({ env: { ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '', SVP_IA_MCP_URL: '' } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + '/time')).status, 200);
  assert.equal((await fetch(base + '/ceo-chat.mjs')).status, 200);
  const s = await (await fetch(base + '/api/time')).json();
  assert.ok(s.ias.length >= 5 && s.regras.length >= 5 && s.agentes.length >= 5);
  const c = await fetch(base + '/api/ceo/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mensagens: [{ de: 'voce', texto: 'inclua o telão animado' }], briefing: { pecas: [] } }) });
  const j = await c.json();
  assert.equal(c.status, 200); assert.deepEqual(j.alteracoes.pecas, ['telao-animado']);
  assert.equal((await fetch(base + '/api/ceo/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
});

test('hub só é anunciado para imagem/áudio quando a regra da atividade não existe ou cita ceo', async () => {
  const { provedoresImagem, provedoresAudio, limiteImagens } = await import('../src/slides-pro/ia.mjs');
  const base = { SVP_IA_MCP_URL: 'http://hub.local/mcp', SVP_IA_MCP_TOKEN: 'tk', GEMINI_API_KEY: 'g' };
  assert.ok(provedoresImagem(base).includes('ceo'));
  assert.ok(provedoresAudio(base).includes('ceo'));
  const direto = { ...base, SVP_REGRA_IMAGEM: 'gemini', SVP_REGRA_AUDIO: 'gemini' };
  assert.ok(!provedoresImagem(direto).includes('ceo'));
  assert.ok(!provedoresAudio(direto).includes('ceo'));
  assert.equal(limiteImagens(direto), 0);
  assert.ok(provedoresImagem({ ...base, SVP_REGRA_IMAGEM: 'ceo,gemini' }).includes('ceo'));
});
