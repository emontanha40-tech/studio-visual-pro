import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CAMPANHAS, ESTILOS, FORMATOS } from '../src/campanhas/catalogo.mjs';
import { listarCampanhas, gerarArte, guardarOficial, htmlPeca, peca } from '../src/campanhas/campanhas.mjs';
import { departamentoPorId } from '../src/clientes/iasd.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
const gerar = async () => ({ bytes: PNG });
const novoCtx = async () => ({ dir: await mkdtemp(path.join(tmpdir(), 'camp-')), cerebroDir: await mkdtemp(path.join(tmpdir(), 'cer-')) });

test('catálogo: departamentos existem e cenas cabem no pedido de imagem', () => {
  for (const c of CAMPANHAS) {
    assert.ok(departamentoPorId(c.departamento), c.id);
    assert.ok(c.cena.length < 300, `${c.id}: a cena seria cortada`);
    assert.ok(c.versiculo && c.data);
  }
});

test('arte gerada guarda versões, respeita o limite de custo e a oficial passa na frente', async () => {
  const ctx = await novoCtx();
  await gerarArte('calebe', { ...ctx, env: {}, gerar });
  await gerarArte('calebe', { ...ctx, env: {}, gerar });
  await assert.rejects(gerarArte('calebe', { ...ctx, env: { SVP_CAMPANHAS_ARTES_MAX: '2' }, gerar }), /Limite/);
  let c = (await listarCampanhas(ctx)).find((x) => x.id === 'calebe');
  assert.deepEqual([c.pronta, c.oficial, c.versoes], [true, false, [1, 2]]);
  await assert.rejects(guardarOficial('calebe', 'alta', Buffer.from('<svg/>'), ctx), /PNG ou JPG/);
  await assert.rejects(guardarOficial('inexistente', 'alta', PNG, ctx), /não encontrada/);
  await guardarOficial('calebe', 'alta', PNG, ctx);
  c = (await listarCampanhas(ctx)).find((x) => x.id === 'calebe');
  assert.equal(c.oficial, true);
});

test('peças: texto do pedido é escapado, aviso de imagem generativa só quando não é oficial, onde e quando no cartaz', () => {
  const c = CAMPANHAS[0], a = { alta: PNG, larga: PNG, oficial: false };
  const html = htmlPeca(c, a, { estilo: 'editorial', formato: 'cartaz', local: '<script>x</script>' });
  assert.ok(!html.includes('<script>x'));
  assert.match(html, /ONDE:/);
  assert.match(html, /Imagem generativa/);
  assert.doesNotMatch(htmlPeca(c, { ...a, oficial: true }, { estilo: 'epico', formato: 'feed' }), /Imagem generativa/);
});

test('renderiza as três propostas e usa cache; recusa proposta desconhecida', async () => {
  const ctx = await novoCtx();
  await assert.rejects(peca('natal', 'epico', 'feed', {}, ctx), /não encontrada/);
  await assert.rejects(peca('calebe', 'epico', 'feed', {}, ctx), /ainda não tem arte/);
  await gerarArte('calebe', { ...ctx, env: {}, gerar });
  for (const [estilo] of ESTILOS) {
    const jpg = await peca('calebe', estilo, 'feed', { nivel: 'associacao', sede: 'apac' }, ctx);
    assert.equal(jpg.readUInt16BE(0), 0xffd8);
  }
  await assert.rejects(peca('calebe', 'xyz', 'feed', {}, ctx), /desconhecid/);
  assert.equal(Object.keys(FORMATOS).length, 5);
});
