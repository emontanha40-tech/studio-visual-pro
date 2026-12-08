import test from 'node:test';
import assert from 'node:assert/strict';
import { escolherEstilo, LAYOUTS, FONTES } from '../src/kit/estilos.mjs';
import { renderPieceSVG } from '../src/kit/render.mjs';
import { buildIdentity } from '../src/kit/identity.mjs';

const perfilSerifa = {
  identidade: { estilo: 'Minimalista editorial' },
  composicao: { estrutura: 'coluna única alinhada à esquerda', grade: 'muito espaço negativo' },
  tipografia: { titulo: 'Serifada de transição tipo Times, peso regular, caixa mista' },
};

test('o modelo de referência define letra e disposição; o pedido do usuário prevalece', () => {
  const e = escolherEstilo({ perfil: perfilSerifa, semente: 1 });
  assert.deepEqual([e.layout, e.fonte, e.peso, e.caixaAlta, e.origem], ['editorial', 'playfair', 500, false, 'modelo']);
  assert.equal(escolherEstilo({ perfil: perfilSerifa, preferencia: 'moldura' }).layout, 'moldura');
  const caps = escolherEstilo({ perfil: { tipografia: { titulo: 'Sans-serif pesada em caixa-alta' } } });
  assert.deepEqual([caps.fonte, caps.caixaAlta], ['inter', true]);
});

test('sem modelo, a semente varia a disposição entre versões', () => {
  const usados = new Set([0, 1, 2, 3].map((i) => escolherEstilo({ semente: 10 + i * 7919 }).layout));
  assert.equal(usados.size, LAYOUTS.length);
});

test('cada disposição gera um desenho próprio e usa a letra escolhida', () => {
  const identity = buildIdentity({ marca: 'Igreja Teste', nicho: 'culto', slogan: 'Existe um caminho de volta', subtitulo: 'Quatro sábados' });
  const peca = { id: 'feed', name: 'Feed', width: 1080, height: 1350, safe: { t: 0.05, r: 0.05, b: 0.05, l: 0.05 } };
  const foto = { bytes: Buffer.from('x'), mime: 'image/jpeg' };
  const svgs = LAYOUTS.map((layout) => {
    const e = escolherEstilo({ preferencia: layout });
    const svg = renderPieceSVG(peca, { ...identity, estilo_arte: e }, foto);
    assert.ok(svg.includes(FONTES[e.fonte].familia.split(',')[0].replaceAll("'", '&apos;')) || svg.includes(FONTES[e.fonte].familia.split(',')[0].replaceAll("'", '&#39;')) || svg.includes(FONTES[e.fonte].familia.split(',')[0]));
    return svg;
  });
  assert.equal(new Set(svgs).size, LAYOUTS.length);
});
