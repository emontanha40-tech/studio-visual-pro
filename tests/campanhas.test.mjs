import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CAMPANHAS, ESTILOS, FORMATOS } from '../src/campanhas/catalogo.mjs';
import { listarCampanhas, gerarArte, guardarOficial, htmlPeca, peca, aprovar, kitZip } from '../src/campanhas/campanhas.mjs';
import { guardarBase, arquivoDe, packBase, funcaoDe, listarBase, retirarBase } from '../src/campanhas/base.mjs';
import { salvarAgenda, lerAgendas, cruzar, conflitos, departamentoDe } from '../src/campanhas/agenda.mjs';
import { inspecionar, revisarTexto, conferirImagem, conferirAno, lerParecer } from '../src/campanhas/fiscal.mjs';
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

test('rascunho do motor não vira kit sem aprovação; aprovação é da versão exata', async () => {
  const ctx = await novoCtx();
  await gerarArte('calebe', { ...ctx, env: {}, gerar });
  await assert.rejects(kitZip('calebe', 'epico', {}, ctx), /rascunho/);
  await assert.rejects(aprovar('calebe', 9, ctx), /rascunho/);
  await aprovar('calebe', 1, ctx);
  assert.equal((await listarCampanhas(ctx)).find((c) => c.id === 'calebe').aprovada, 1);
  assert.equal((await kitZip('calebe', 'epico', {}, ctx)).readUInt32LE(0), 0x04034b50);
  await gerarArte('calebe', { ...ctx, env: {}, gerar });
  await assert.rejects(kitZip('calebe', 'epico', {}, ctx), /rascunho/);
});

test('base oficial: guarda como veio, classifica, recusa formato estranho e monta o pack', async () => {
  const ctx = await novoCtx();
  await assert.rejects(guardarBase('semana-santa', 'x.svg', Buffer.from('<svg/>'), ctx), /PNG, JPG, PDF/);
  await assert.rejects(packBase('semana-santa', {}, ctx), /não tem base/);
  const item = await guardarBase('semana-santa', '../../Arte base.png', PNG, { ...ctx, fonte: 'Divisão' });
  assert.equal(item.nome, 'Arte_base.png');
  assert.equal(item.alerta, 'baixa resolução');
  assert.deepEqual((await arquivoDe('semana-santa', item.chave, ctx)).data, PNG);
  const zip = await packBase('semana-santa', { local: 'Igreja Central' }, ctx);
  assert.ok(zip.includes(Buffer.from('1_Para_postar/Arte_base.png')));
  assert.ok(zip.includes(Buffer.from('COMECE_AQUI.txt')));
  assert.equal(funcaoDe('Looping_-_Semana', 0, 0, 'mp4'), 'Vídeo: telão em loop');
  assert.equal(funcaoDe('Cartao_Decisao', 0, 0, 'pdf'), 'Cartão de decisão');
});

test('agenda: valida, cruza por Divisão, União e sede, e aponta data divergente sem escolher', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'ag-'));
  const ev = (nome, inicio, origem) => ({ nome, inicio, fim: inicio, origem });
  await assert.rejects(salvarAgenda({ sede: 'xyz', ano: 2027, eventos: [ev('A', '2027-01-01', 'dsa')] }, { dir }), /sede/);
  await assert.rejects(salvarAgenda({ sede: 'anp', ano: 2027, eventos: [ev('A', '2027-13-01', 'dsa')] }, { dir }), /inválido/);
  await salvarAgenda({ sede: 'anp', ano: 2027, eventos: [ev('10 Dias de Clamor', '2027-02-18', 'dsa'), ev('Semana de Evangelismo', '2027-11-20', 'uniao'), ev('Campori ANP', '2027-10-08', 'local'), ev('Quebrando o Silêncio', '2027-08-16', 'local')] }, { dir });
  const ags = await lerAgendas({ dir });
  assert.equal(cruzar(ags, 'anp').length, 4);
  assert.deepEqual(cruzar(ags, 'acp').map((e) => e.nome), ['10 Dias de Clamor', 'Semana de Evangelismo']); // mesma União
  assert.deepEqual(cruzar(ags, 'apac').map((e) => e.nome), ['10 Dias de Clamor']); // outra União
  assert.equal(cruzar(ags, 'anp').find((e) => e.nome === 'Campori ANP').departamento, 'desbravadores');
  for (const n of ['Semana Santa', 'Semana de Evangelismo', 'Semana de Evangelismo da Primavera', 'Final de Semana de Reavivamento']) assert.equal(departamentoDe(n), 'evangelismo', n);
  assert.equal(departamentoDe('Término do Maná'), 'ministerio-de-publicacoes');
  assert.match(conflitos(ags)['quebrando-silencio'], /28 de agosto.*16\/08/);
  assert.equal(conflitos(ags)['dez-dias'], undefined);
});

test('fiscal: pega arquivo quebrado, medida mentirosa, ano trocado e data impossível', async () => {
  const ctx = await novoCtx();
  await guardarBase('dez-dias', 'quebrado.pdf', Buffer.from('%PDF-1.4 cortado'), ctx);
  await guardarBase('dez-dias', 'sermao.pptx', Buffer.from('PK\u0003\u0004 pela metade'), ctx);
  await guardarBase('dez-dias', 'logo_inteiro.png', PNG, ctx);
  const laudo = await inspecionar('dez-dias', {}, { ...ctx, campanha: CAMPANHAS.find((c) => c.id === 'dez-dias') });
  assert.equal(laudo.situacao, 'reprovado');
  const de = (n) => laudo.itens.find((i) => i.nome === n).situacao;
  assert.deepEqual([de('quebrado.pdf'), de('sermao.pptx'), de('logo_inteiro.png')], ['reprovado', 'reprovado', 'ok']);

  assert.match(conferirImagem({ nome: '1920x1080_x.png', funcao: 'Story', w: 1080, h: 1920 })[0].texto, /nome diz/);
  assert.equal(conferirImagem({ nome: 'f.png', funcao: 'Feed', w: 300, h: 375 })[0].nivel, 'reprovado');
  assert.equal(conferirAno('Feed_10dias_2026.png', '2027')[0].nivel, 'reprovado');
  assert.deepEqual(conferirAno('arte_2048x2048.png', '2027'), []);
  assert.deepEqual(conferirAno('1920x1080_arte_2027.png', '2027'), []);

  const semana = CAMPANHAS.find((c) => c.id === 'semana-santa');
  const niveis = (d) => revisarTexto(d, semana).map((m) => m.nivel);
  assert.deepEqual(niveis({ local: 'Igreja Central', quando: '20 a 27 de março, 19h30' }), []);
  assert.deepEqual(niveis({ local: 'Igreja Central', quando: '32 de março' }), ['reprovado']);
  assert.deepEqual(niveis({ local: 'Igreja Central', quando: '20 de março de 2026' }), ['reprovado']);
  assert.deepEqual(niveis({ local: 'Igreja  Central Central', quando: '20 de abril' }), ['atencao', 'atencao', 'atencao']);
  assert.equal(lerParecer('```json\n{"nota": 12, "problemas": [{"peca":"a","problema":"b","gravidade":"x"}]}\n```').problemas[0].gravidade, 'media');
});

test('só material de 2027 entra; o retirado sai da base sem ser apagado', async () => {
  const ctx = await novoCtx();
  await assert.rejects(guardarBase('dez-dias', 'Feed_10diasdeclamor_2026.png', PNG, ctx), /só aceita material de 2027/);
  const item = await guardarBase('dez-dias', 'logo_2027.png', PNG, ctx);
  await retirarBase('dez-dias', item.chave, 'teste', ctx);
  assert.deepEqual(await listarBase('dez-dias', ctx), []);
  assert.deepEqual(await readFile(path.join(ctx.dir, 'dez-dias', 'retirados', `${item.chave}.bin`)), PNG);
});
