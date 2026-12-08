// Ciclo de produção do kit: QA visual (geometria + IA simulada), correção automática, aprovação humana por peça,
// versões, refinamento e entrega bloqueada sem aprovação. Também confere o medidor de tokens.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';

const { gerarApresentacao } = await import('../src/slides-pro/index.mjs');
const { RoteiroSchema } = await import('../src/slides-pro/schema.mjs');
const { lerProducao, decidir, refinar, entrega, statusPeca } = await import('../src/slides-pro/producao.mjs');
const { criarMedidor, criarClientesTexto } = await import('../src/slides-pro/ia.mjs');
const { avaliarGeometria, lerCritica } = await import('../src/kit/qa.mjs');
const { createServer } = await import('../server.mjs');

const ROTEIRO = RoteiroSchema.parse({
  titulo: 'Série Esperança Viva — evangelismo de 4 semanas', marca: 'IGREJA CENTRAL',
  slides: [{ tipo: 'capa', titulo: 'Esperança Viva', subtitulo: 'Quatro semanas de encontros' }, { tipo: 'destaque', frase: 'Há esperança para recomeçar.' }, { tipo: 'cta', chamada: 'Venha', titulo: 'Sábado', frase: 'Traga alguém.' }],
});
const peca = (titulo) => ({ titulo, subtitulo: 'Quatro semanas de encontros', apoio: ['Traga alguém'], cta: 'Participe', composicao: 'Título no terço superior.' });

test('produção: QA por IA acha defeito → correção automática → aprovação humana → entrega', { timeout: 240000 }, async () => {
  const etapas = [];
  const clientes = {
    anthropic: async ({ etapa }) => {
      etapas.push(etapa);
      if (etapa === 'kit') return JSON.stringify({ pecas: { feed: peca('Há esperança para você'), whatsapp: peca('Recomece com a gente') } });
      if (etapa === 'kit-refino') return JSON.stringify(peca('Esperança que recomeça'));
      throw new Error('etapa inesperada ' + etapa);
    },
  };
  let visao = 0;
  const clientesVisao = {
    gemini: async ({ user, imagens }) => {
      visao++;
      assert.equal(imagens.length, 1);
      assert.match(imagens[0].mime, /jpeg/);
      const ruim = visao === 1; // a 1ª peça avaliada sai com BLOCKER de texto
      return JSON.stringify({ nota: ruim ? 4 : 8.5, criterios: { hierarquia: { nota: 8, obs: 'ok' } }, issues: ruim ? [{ severidade: 'BLOCKER', criterio: 'tipografia', observado: 'título genérico e longo', correcao: 'título mais curto', acao: 'texto' }] : [] });
    },
  };
  const env = { SVP_QA_IA: '1', SVP_QA_TENTATIVAS: '1', SVP_ORCAMENTO_TOKENS: '500000' };
  const r = await gerarApresentacao({ tema: 'Série Esperança Viva — evangelismo de 4 semanas', marca: 'Igreja Central', conteudo: 'Série de evangelismo.', semente: 5,
    kit: { pecas: ['feed', 'whatsapp'], data: 'Sábado, 15/03 às 19h30', local: 'Rua das Flores, 100 — Centro' } },
  { roteiro: ROTEIRO, clientes, clientesVisao, env });
  assert.deepEqual(Object.keys(r.revisao).sort(), ['feed', 'whatsapp']);
  assert.ok(etapas.includes('kit-refino'), 'o achado de texto foi para a IA do kit');
  assert.ok(r.tempos.total > 0 && r.tempos.pecas >= 0);
  const dir = path.dirname(r.caminho);
  let st = await lerProducao(dir);
  const corrigida = Object.values(st.pecas).find((p) => p.versoes.length === 2);
  assert.ok(corrigida, 'uma peça ganhou v2 automática');
  assert.equal(corrigida.versoes[1].origem, 'qa-auto');
  assert.equal(corrigida.versoes[1].textos.titulo, 'Esperança que recomeça');
  assert.equal(corrigida.versoes[1].qa.status, 'aprovada_qa');
  assert.ok(corrigida.versoes[1].qa.criterios, 'notas por critério da IA');
  for (const p of Object.values(st.pecas)) assert.equal(statusPeca(p), 'aguardando', 'QA nunca aprova sozinho');

  // Entrega bloqueada sem aprovação humana
  await assert.rejects(entrega(dir), /sem aprovação humana/);
  await assert.rejects(decidir(dir, 'feed', { decisao: 'aprovada', versao: st.pecas.feed.versoes.at(-1).n, responsavel: '' }), /responsável/);
  await assert.rejects(decidir(dir, 'feed', { decisao: 'aprovada', versao: 99, responsavel: 'Pr. Eduardo' }), /mais recente/);
  for (const id of ['feed', 'whatsapp']) await decidir(dir, id, { decisao: 'aprovada', versao: st.pecas[id].versoes.at(-1).n, responsavel: 'Pr. Eduardo' });
  const { zip } = await entrega(dir);
  const { default: JSZip } = await import('jszip');
  const z = await JSZip.loadAsync(zip);
  const ap = JSON.parse(await z.file('APROVACOES.json').async('string'));
  assert.equal(ap.pecas.feed.aprovacao.responsavel, 'Pr. Eduardo');
  assert.match(ap.pecas.feed.hash, /^[a-f0-9]{64}$/);
  assert.ok(Object.keys(z.files).some((n) => n.startsWith('social/feed-')));

  // Refinamento humano cria nova versão e invalida a aprovação daquela peça
  const res = await refinar(dir, 'feed', { textos: { titulo: 'Esperança para recomeçar', subtitulo: '', cta: 'Quero participar' }, responsavel: 'Ana' }, { env: {} });
  const feed = res.pecas.find((p) => p.id === 'feed');
  assert.equal(feed.status, 'aguardando');
  assert.equal(feed.versoes.at(-1).origem, 'refino-humano');
  assert.equal(feed.versoes.at(-1).textos.titulo, 'Esperança para recomeçar');
  await assert.rejects(entrega(dir), /feed|Feed/);
  // Prova (sem aprovação) avisa que não é para uso comercial
  const prova = await JSZip.loadAsync(await readFile(path.join(dir, r.arquivoKit)));
  assert.ok(prova.file('LEIA-ANTES-PROVA.txt'));
  assert.ok(prova.file('qa/parecer.json'));
});

test('QA de geometria: acusa texto fora da área segura e sobreposto; crítica da IA é validada', () => {
  const piece = { id: 'feed', width: 1080, height: 1350, safe: { t: 0.05, r: 0.05, b: 0.05, l: 0.05 } };
  const ident = { headlines: { hero: 'Esperança' }, contraste: [] };
  const issues = avaliarGeometria(piece, [
    { t: 'Esperança', x: 54, y: 300, w: 500, h: 120, fs: 100 },
    { t: 'Rodapé', x: 54, y: 1300, w: 1060, h: 40, fs: 30 },
    { t: 'Colado', x: 100, y: 330, w: 300, h: 60, fs: 40 },
  ], ident);
  assert.ok(issues.some((i) => i.criterio === 'margens' && i.severidade === 'BLOCKER'));
  assert.ok(issues.some((i) => i.criterio === 'composicao' && /sobrepostos/.test(i.observado)));
  const c = lerCritica('```json\n{"nota": 12, "issues": [{"severidade":"X","criterio":"y","observado":"a","correcao":"b","acao":"z"}]}\n```');
  assert.equal(c.nota, 10);
  assert.equal(c.issues[0].severidade, 'WARNING');
  assert.equal(c.issues[0].acao, 'humano');
});

test('medidor: teto de tokens interrompe chamadas e soma o uso real; custo só com preço configurado', async () => {
  const m = criarMedidor({ SVP_ORCAMENTO_TOKENS: '10000' });
  const fetchImpl = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'oi' }], usage: { input_tokens: 300, output_tokens: 50 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  const c = criarClientesTexto({ env: { ANTHROPIC_API_KEY: 'x' }, fetchImpl, medidor: m });
  assert.equal(await c.anthropic({ system: 's', user: 'u', etapa: 'kit' }), 'oi');
  assert.equal(m.resumo().tokensEntrada, 300);
  assert.equal(m.resumo().custoUSD, null);
  await assert.rejects(c.anthropic({ system: 'x'.repeat(9000), user: 'u', etapa: 'kit' }), /orçamento de tokens/);
  const m2 = criarMedidor({ SVP_PRECO_ANTHROPIC_IN: '3', SVP_PRECO_ANTHROPIC_OUT: '15' });
  m2.registrar({ provedor: 'anthropic', etapa: 'kit', entrada: 1e6, saida: 1e5 });
  assert.equal(m2.resumo().custoUSD, 4.5);
});

test('medidor: teto em US$ recusa provedor sem preço e para antes de passar do limite', () => {
  const m = criarMedidor({ SVP_ORCAMENTO_USD: '0.05', SVP_PRECO_ANTHROPIC_IN: '2', SVP_PRECO_ANTHROPIC_OUT: '10' });
  assert.equal(m.resumo().tetoUSD, 0.05);
  assert.throws(() => m.reservar(100, 'qa', 'gemini'), (e) => e.constructor.name === 'PrecoAusente' && !/orçamento de tokens/.test(e.message));
  const b = m.reservar(1000, 'kit', 'anthropic', { saidaMax: 4000 }); // 0,002 + 0,04 de reserva de saída = 0,042 ≤ 0,05
  m.registrar({ provedor: 'anthropic', etapa: 'kit', entrada: 1000, saida: 2000, bilhete: b }); // gasto 0,022
  assert.throws(() => m.reservar(1000, 'kit', 'anthropic', { saidaMax: 4000 }), /orçamento de tokens.*US\$/);
  assert.equal(criarMedidor({}).resumo().tetoUSD, null);
});

test('rotas de revisão: 404 sem produção, caminho de arquivo seguro', async (t) => {
  const server = createServer({ env: {} });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/api/slides-pro/${'a'.repeat(24)}/revisao`)).status, 404);
  assert.equal((await fetch(`${base}/api/slides-pro/${'a'.repeat(24)}/pecas/feed/v/1/..%2F..%2Fx`)).status, 404);
  const lista = await (await fetch(`${base}/api/slides-pro/revisoes`)).json();
  assert.ok(Array.isArray(lista.revisoes));
  const pag = await fetch(`${base}/revisao`);
  assert.equal(pag.status, 200);
  assert.match(await pag.text(), /Revisão e aprovação/);
});

test('medidor: teto TOTAL em US$ — reserva prévia, chamadas simultâneas, falhas e razão persistente (falha fechada)', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svp-razao-'));
  const env = { SVP_ORCAMENTO_USD: '1', SVP_ORCAMENTO_TOTAL_USD: '0.09', SVP_LEDGER_PATH: path.join(dir, 'r.jsonl'), SVP_PRECO_ANTHROPIC_IN: '2', SVP_PRECO_ANTHROPIC_OUT: '10' };
  const op = { saidaMax: 4000 }; // cada chamada reserva 1000 in + 4000 out = US$ 0,042
  const m = criarMedidor(env);
  // simultâneas: as reservas em voo se enxergam; a terceira passaria de 0,09
  const b1 = m.reservar(1000, 'kit', 'anthropic', op), b2 = m.reservar(1000, 'peca', 'anthropic', op);
  assert.throws(() => m.reservar(1000, 'peca', 'anthropic', op), /TOTAL/);
  // erro 4xx: a API recusou, nada cobrado, reserva devolvida
  m.falhar(b2, Object.assign(new Error('x'), { status: 400 }));
  assert.equal(m.resumo().acumuladoUSD, 0.042);
  // falha ambígua (timeout/5xx/queda): fica cobrada pelo valor reservado
  const b3 = m.reservar(1000, 'refino', 'anthropic', op);
  m.falhar(b3, new Error('timeout'));
  assert.equal(m.resumo().acumuladoUSD, 0.084);
  assert.equal(m.resumo().porEtapa['refino:falha'].chamadas, 1);
  // liquidação com uso real menor troca a reserva pelo custo real
  m.registrar({ provedor: 'anthropic', etapa: 'kit', entrada: 1000, saida: 500, bilhete: b1 }); // 0,002 + 0,005
  assert.equal(m.resumo().acumuladoUSD, 0.049);
  // nova geração (novo medidor/processo) enxerga o acumulado; reserva sem liquidação (queda) segue contada
  const m2 = criarMedidor(env);
  assert.throws(() => m2.reservar(1000, 'kit', 'anthropic', op), /TOTAL/); // 0,049 + 0,042 = 0,091 > 0,09
  assert.equal(m2.resumo().acumuladoUSD, 0.049);
  // razão ilegível: falha fechada, nenhuma chamada paga sai
  fs.writeFileSync(env.SVP_LEDGER_PATH, 'lixo\n');
  assert.throws(() => criarMedidor(env).reservar(10, 'kit', 'anthropic', op), /ilegível/);
});

test('medidor: bilhetes únicos (UUID), tokens em voo contam a saída e rota de campanhas é bloqueada em modo de orçamento', async () => {
  const m = criarMedidor({ SVP_ORCAMENTO_TOKENS: '18500' });
  const b1 = m.reservar(1000, 'a', 'anthropic', { saidaMax: 8000 }), b2 = m.reservar(1000, 'b', 'anthropic', { saidaMax: 8000 });
  assert.notEqual(b1, b2);
  assert.throws(() => m.reservar(1000, 'c', 'anthropic', { saidaMax: 8000 }), /tokens/); // 18000 em voo + 1000 > 18500
  const { createServer } = await import('../server.mjs');
  const server = createServer({ env: { SVP_ORCAMENTO_TOTAL_USD: '2' } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api/campaigns`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 403);
  server.close();
});

test('QA sem IA não vira "aprovada com nota 10": fica só-geometria e sem nota', async () => {
  const { parecer } = await import('../src/kit/qa.mjs');
  const p = parecer([], {});
  assert.equal(p.status, 'aprovada_geometria');
  assert.equal(p.nota, null);
  assert.equal(p.avaliadaPorIA, false);
  const q = parecer([], { ia: { nota: 8, criterios: {} } });
  assert.equal(q.status, 'aprovada_qa');
  assert.equal(q.nota, 8);
});

test('textos do kit: cronograma acima do limite é truncado, não derruba o kit para o texto local', async () => {
  const { KitTextosSchema } = await import('../src/slides-pro/kit.mjs');
  const r = KitTextosSchema.parse({ pecas: {}, cronograma: [{ etapa: 'e'.repeat(200), quando: 'q'.repeat(200) }] });
  assert.equal(r.cronograma[0].etapa.length, 80);
  assert.equal(r.cronograma[0].quando.length, 60);
});

test('textos do kit: excesso de itens é cortado, não rejeitado', async () => {
  const { KitTextosSchema } = await import('../src/slides-pro/kit.mjs');
  const r = KitTextosSchema.parse({ pecas: { feed: { titulo: 't', apoio: Array(9).fill('a') } },
    cronograma: Array(12).fill({ etapa: 'e', quando: 'q' }), checklist: Array(15).fill('c') });
  assert.equal(r.pecas.feed.apoio.length, 5);
  assert.equal(r.cronograma.length, 8);
  assert.equal(r.checklist.length, 10);
});
