import test from 'node:test';
import assert from 'node:assert/strict';
import { pedeFotoVazada, LAYOUTS_PEDIDO } from '../src/kit/estilos.mjs';
import { recortarPessoas } from '../src/kit/recorte.mjs';

test('pedido de foto vazada é reconhecido no texto', () => {
  assert.ok(pedeFotoVazada('Foto vazada em relevo, flutuando'));
  assert.ok(pedeFotoVazada('pessoas recortadas'));
  assert.ok(!pedeFotoVazada('foto cheia com véu'));
  assert.ok(LAYOUTS_PEDIDO.includes('vazada'));
});

test('sem SVP_RECORTE_PY o recorte devolve erro explicativo (sem quebrar)', async () => {
  const r = await recortarPessoas(Buffer.from('x'), { env: {} });
  assert.ok(r.erro && !r.png);
});
