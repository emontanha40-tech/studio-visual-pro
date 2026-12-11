import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarArte } from '../src/kit/qaArte.mjs';

const base = () => ({ W: 1080, H: 1350, imagens: [{ src: 'casal.png', ok: true }], fontes: [{ familia: 'Montserrat', peso: '800', status: 'loaded' }], usadas: ['Montserrat'],
  textos: [{ bloco: 0, t: 'Gratidão', x: 100, y: 150, w: 880, h: 170, fs: 200, cortado: false, decor: false, sobre: [{ total: 4, atras: 2, frente: 0, rosto: 0, pontos: 18 }] }],
  pessoas: [{ box: { x: 290, y: 313, w: 500, h: 702 }, qa: { aprovado: true, recortada: true }, cortadaEmbaixo: true, bordaCoberta: 1, encostaNaBase: false }] });

test('arte correta passa, com aviso de sobreposição de estilo', () => {
  const r = avaliarArte(base(), { safe: { t: 0.05, r: 0.05, b: 0.05, l: 0.05 } });
  assert.equal(r.aprovado, true);
  assert.equal(r.revisaoHumana, 'obrigatória');
});
test('bloqueia pessoa sem recorte, rosto coberto, texto cortado e corpo cortado no ar', () => {
  const m = base();
  m.pessoas[0].qa = null; m.pessoas[0].bordaCoberta = 0;
  m.textos[0].cortado = true; m.textos[0].sobre[0].rosto = 1; m.textos[0].sobre[0].frente = 1;
  const r = avaliarArte(m, {});
  const txt = r.achados.map((a) => a.observado).join(' | ');
  assert.equal(r.aprovado, false);
  for (const k of ['sem recorte', 'cobre o rosto', 'cortado pela caixa', 'cortado no ar']) assert.match(txt, new RegExp(k));
});
test('bloqueia fonte não carregada, imagem quebrada, área segura e texto escondido atrás da pessoa', () => {
  const m = base();
  m.usadas.push('Great Vibes'); m.imagens[0].ok = false;
  m.textos[0].x = 10; m.textos[0].sobre[0].atras = 9;
  const txt = avaliarArte(m, {}).achados.map((a) => a.observado).join(' | ');
  for (const k of ['Great Vibes', 'não carregou', 'área segura', 'escondido atrás']) assert.match(txt, new RegExp(k));
});
