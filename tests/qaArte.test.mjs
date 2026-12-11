import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarArte } from '../src/kit/qaArte.mjs';

const base = () => ({ W: 1080, H: 1350, imagens: [{ src: 'casal.png', ok: true }], fontes: [{ familia: 'Montserrat', peso: '800', status: 'loaded' }], usadas: ['Montserrat'],
  textos: [{ bloco: 0, t: 'Gratidão', x: 230, y: 150, w: 620, h: 120, fs: 150, cortado: false, decor: false, sobre: [{ total: 0, atras: 0, frente: 0, rosto: 0, pontos: 80 }] }],
  pessoas: [{ box: { x: 290, y: 313, w: 500, h: 702 }, qa: { aprovado: true, recortada: true }, cortadaEmbaixo: true, bordaCoberta: 1, encostaNaBase: false }] });

test('arte correta passa (título inteiro, sem tocar na pessoa)', () => {
  const r = avaliarArte(base(), { safe: { t: 0.05, r: 0.05, b: 0.05, l: 0.05 } });
  assert.equal(r.aprovado, true);
  assert.equal(r.revisaoHumana, 'obrigatória');
});
test('bloqueia pessoa sem recorte, rosto coberto, texto cortado e corpo cortado no ar', () => {
  const m = base();
  m.pessoas[0].qa = null; m.pessoas[0].bordaCoberta = 0;
  m.textos[0].cortado = true; m.textos[0].sobre[0] = { total: 4, atras: 0, frente: 1, rosto: 1, pontos: 80 };
  const r = avaliarArte(m, {});
  const txt = r.achados.map((a) => a.observado).join(' | ');
  assert.equal(r.aprovado, false);
  for (const k of ['sem recorte', 'cobre o rosto', 'cortado pela caixa', 'cortado no ar']) assert.match(txt, new RegExp(k));
});
test('bloqueia fonte não carregada, imagem quebrada, área segura e texto escondido atrás da pessoa', () => {
  const m = base();
  m.usadas.push('Great Vibes'); m.imagens[0].ok = false;
  m.textos[0].x = 10; m.textos[0].fs = 40; m.textos[0].sobre[0] = { total: 40, atras: 36, frente: 0, rosto: 0, pontos: 80 };
  const txt = avaliarArte(m, {}).achados.map((a) => a.observado).join(' | ');
  for (const k of ['Great Vibes', 'não carregou', 'área segura', 'escondido atrás']) assert.match(txt, new RegExp(k));
});
test('harmonia: título cortado pela pessoa, título largo demais e blocos colados são bloqueados', () => {
  const m = base();
  m.textos[0].sobre[0] = { total: 6, atras: 3, frente: 0, rosto: 0, pontos: 80 };
  m.textos[0].w = 900;
  m.textos.push({ bloco: 1, t: 'Todo o distrito convidado', x: 300, y: 280, w: 480, h: 30, fs: 26, cortado: false, decor: false, sobre: [] });
  const r = avaliarArte(m, { safe: { t: 0.05, r: 0.05, b: 0.05, l: 0.05 } });
  const txt = r.achados.map((a) => a.observado).join(' | ');
  assert.equal(r.aprovado, false);
  for (const k of ['cortado pela pessoa', 'da largura', 'colados']) assert.match(txt, new RegExp(k));
});
test('visual limpo: texto dentro de caixa é bloqueado; pessoa com base esmaecida não fica "cortada no ar"', () => {
  const m = base();
  m.textos.push({ bloco: 2, t: 'Todo o distrito convidado', x: 300, y: 1100, w: 480, h: 30, fs: 26, cortado: false, decor: false, sobre: [], caixa: 'convite' });
  m.pessoas[0].bordaCoberta = 0; m.pessoas[0].esmaecida = true;
  const r = avaliarArte(m, { safe: { t: 0.05, r: 0.05, b: 0.05, l: 0.05 } });
  const txt = r.achados.map((a) => a.observado).join(' | ');
  assert.match(txt, /caixa ou moldura/);
  assert.doesNotMatch(txt, /cortado no ar/);
});
test('letra com degradê cortada pela própria caixa (ponto do i) é bloqueada', () => {
  const m = base(); m.textos[0].clipada = true;
  const txt = avaliarArte(m, {}).achados.map((a) => a.observado).join(' | ');
  assert.match(txt, /parte das letras cortada/);
});
