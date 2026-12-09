import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SEDES, DEPARTAMENTOS, quemE, acharSede } from '../src/clientes/iasd.mjs';
import { mapearParaGeracao } from '../src/clientes/store.mjs';
import { lerBriefing } from '../src/clientes/leitura.mjs';
import { guardarLogoOficial, temLogoOficial, assinaturaOficial } from '../src/cerebro/logo-oficial.mjs';

test('cadastro oficial: 8 Uniões brasileiras, ids únicos e toda Associação ligada a uma União', () => {
  const unioes = SEDES.filter((s) => s.nivel === 'uniao');
  assert.equal(unioes.length, 8);
  assert.equal(new Set(SEDES.map((s) => s.id)).size, SEDES.length);
  assert.ok(SEDES.filter((s) => s.nivel === 'associacao').every((s) => unioes.some((u) => u.id === s.uniao)));
  assert.ok(SEDES.every((s) => s.nome.length <= 40), 'o nome cabe no campo de marca do motor');
  assert.ok(DEPARTAMENTOS.every((d) => d.programas.length));
});

test('de quem é: assinatura da sede ou da igreja, e orientação para o motor', () => {
  const q = quemE({ nivel: 'associacao', sede: 'apac', departamento: 'ministerio-jovem', programa: 'Missão Calebe' });
  assert.equal(q.assinatura, 'Associação Paulista Central');
  assert.match(q.orientacao, /Ministério Jovem.*Missão Calebe/);
  assert.equal(quemE({ nivel: 'igreja', sede: 'apac', igreja: 'Igreja Central' }).assinatura, 'Igreja Central');
  assert.equal(quemE({}).nivel, '');
  assert.equal(acharSede('uniao central brasileira').id, 'ucb');
  assert.equal(acharSede('APaC').id, 'apac');
  assert.equal(acharSede('Igreja Vida'), null);
});

test('briefing leva sede e departamento à criação e diz de quem é', () => {
  const p = mapearParaGeracao({ nome: 'APaC' }, { titulo: 'Calebe' }, { dados: { departamento: 'ministerio-jovem', programa: 'Missão Calebe' } });
  assert.deepEqual([p.campos.nivel, p.campos.sede], ['associacao', 'apac']);
  const l = lerBriefing({ campos: p.campos });
  assert.equal(l.de, 'APaC · Ministério Jovem · Missão Calebe');
  assert.match(l.campanha, /Calebe/);
  assert.ok(!l.falta.includes('quem está pedindo'));
  assert.ok(lerBriefing({ campos: {} }).falta.includes('quem está pedindo'));
});

test('logo oficial: só PNG; a assinatura compõe o nome ao lado sem alterar o arquivo guardado', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'logo-'));
  assert.equal(await assinaturaOficial('União Sul-Brasileira', { dir }), null);
  await assert.rejects(guardarLogoOficial(Buffer.from('<svg/>'), { dir }), /PNG/);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
  await guardarLogoOficial(png, { dir });
  assert.equal(await temLogoOficial({ dir }), true);
  const out = await assinaturaOficial('União Sul-Brasileira', { dir });
  assert.ok(out.readUInt32BE(16) > 200, 'assinatura composta com o nome');
  assert.deepEqual(await readFile(path.join(dir, 'logo-iasd.png')), png);
});
