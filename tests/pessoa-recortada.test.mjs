import test from 'node:test';
import assert from 'node:assert/strict';
import { REGRA_PESSOA_RECORTADA, fotoDePessoaValida } from '../src/kit/photos.mjs';

test('regra permanente: pessoa sempre recortada', () => {
  assert.equal(REGRA_PESSOA_RECORTADA.obrigatoria, true);
  assert.equal(fotoDePessoaValida({ temPessoa: true, recortada: false }), false);
  assert.equal(fotoDePessoaValida({ temPessoa: true, recortada: true }), true);
  assert.equal(fotoDePessoaValida({ temPessoa: false }), true);
});
