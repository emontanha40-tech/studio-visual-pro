import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKit } from '../src/kit/batch.mjs';
import { KIT_PIECES } from '../src/kit/catalog.mjs';
import { sessaoGeometria } from '../src/kit/qa.mjs';
import { createServer, resumoFiscal } from '../server.mjs';

const briefing = { marca: 'Café Aurora', nicho: 'cafeteria', slogan: 'O melhor café da cidade', subtitulo: 'Torra própria e pão de fermentação natural', data: '20/12', local: 'Centro' };
const svgIds = KIT_PIECES.filter((p) => p.format === 'svg').map((p) => p.id);

test('fiscal do /kit: geometria + arte pronta em todas as peças SVG, sem bloqueio no desenho padrão', async () => {
  const { manifest } = await buildKit({ ...briefing, pieces: svgIds }, { photoResolver: async () => null, qa: {} });
  for (const id of svgIds) {
    const q = manifest.qa[id];
    assert.ok(q, id);
    assert.deepEqual(q.issues.filter((i) => i.severidade === 'BLOCKER').map((i) => i.observado), [], id);
    assert.ok(q.checksNotPerformed.includes('Ortografia por dicionário'), 'fiscal de arte rodou e declara o que não mede');
  }
});

test('fiscal de arte no SVG: linhas do mesmo parágrafo não contam como coladas; blocos diferentes colados sim', async () => {
  const sessao = await sessaoGeometria();
  try {
    const peca = { id: 'feed', width: 1080, height: 1350, safe: { t: 0.05, r: 0.05, b: 0.05, l: 0.05 } };
    const t = (y, fs, txt, cor = '#fff') => `<text x="100" y="${y}" font-family="Inter" font-weight="800" font-size="${fs}" fill="${cor}">${txt}</text>`;
    const svg = (corpo) => `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350"><rect width="1080" height="1350" fill="#123"/>${corpo}</svg>`;
    await sessao.medir(svg(t(500, 80, 'Primeira linha') + t(590, 80, 'segunda linha')), 1080, 1350);
    assert.equal((await sessao.arte(peca)).bloqueios, 0, 'parágrafo de duas linhas');
    await sessao.medir(svg(t(500, 80, 'Título grande') + t(552, 30, 'apoio colado', '#aaa')), 1080, 1350);
    const r = await sessao.arte(peca);
    assert.match(r.achados.map((a) => a.observado).join(' | '), /colados/);
  } finally { await sessao.fechar(); }
});

test('rota /api/kit/build devolve o parecer do fiscal no cabeçalho X-Kit-Fiscal', async (t) => {
  const server = createServer({ kitDeps: { photoResolver: async () => null } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); t.after(() => new Promise((r) => server.close(r)));
  const { port } = server.address();
  const r = await fetch(`http://127.0.0.1:${port}/api/kit/build`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...briefing, pieces: ['feed', 'lower-third'] }) });
  assert.equal(r.status, 200);
  const pecas = JSON.parse(decodeURIComponent(r.headers.get('x-kit-fiscal')));
  assert.deepEqual(pecas.map((p) => p.id).sort(), ['feed', 'lower-third']);
  for (const p of pecas) assert.match(p.status, /^aprovada_geometria$|^reprovada_qa$/);
});

test('resumoFiscal: só motivos de bloqueio, curto e codificado', () => {
  const txt = resumoFiscal({ feed: { status: 'reprovada_qa', issues: [{ severidade: 'BLOCKER', observado: 'x'.repeat(500) }, { severidade: 'WARNING', observado: 'aviso' }] } });
  const [p] = JSON.parse(decodeURIComponent(txt));
  assert.equal(p.motivos[0].length, 120); assert.equal(p.avisos, 1);
  assert.doesNotMatch(txt, /[^\x20-\x7e]/);
});

test('sem navegador o kit sai, mas marcado "fiscal não executado" (nunca aprovado)', async () => {
  const { manifest } = await buildKit({ ...briefing, pieces: ['feed'] }, {
    photoResolver: async () => null, rasterizer: async (items) => new Map(items.map((i) => [i.id, Buffer.from('png')])),
    qa: { sessao: async () => { throw new Error('Chromium ausente'); } },
  });
  assert.equal(manifest.qa.feed.status, 'fiscal_nao_executado');
  assert.match(manifest.qa.feed.erro, /Chromium ausente/);
});
