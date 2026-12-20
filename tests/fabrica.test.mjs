import test from 'node:test';
import assert from 'node:assert/strict';
const { validarReceita, carregarReceitas } = await import('../src/fabrica/receitas.mjs');
const { montarOrdem, listaPalavras, preencher } = await import('../src/fabrica/ordem.mjs');

const base = {
  id: 'teste-vinheta', nome: 'Vinheta teste', peca: 'vinheta', app: 'after-effects', arquivo: 'envato/teste/t.aep', composicao: 'Final',
  saida: { formato: 'mp4', largura: 1920, altura: 1080, duracaoSeg: 20 },
  slots: [
    { id: 'p1', tipo: 'texto', camada: 'Text 01', campo: 'palavras', indice: 0, max: 10, obrigatorio: true, maiusculas: true },
    { id: 'p2', tipo: 'texto', camada: 'Text 02', campo: 'palavras', indice: 1, max: 10 },
    { id: 'tit', tipo: 'texto', camada: 'Title', campo: 'tema', max: 12 },
    { id: 'v1', tipo: 'video', camada: 'Media 01', campo: 'video', indice: 0, obrigatorio: true },
    { id: 'v2', tipo: 'video', camada: 'Media 02', campo: 'video', indice: 1 },
    { id: 'logo', tipo: 'imagem', camada: 'Logo', campo: 'logo', obrigatorio: true },
    { id: 'cor', tipo: 'cor', camada: 'Control', efeito: 'Main Color', papel: 'primaria' },
  ],
  licenca: { fonte: 'Envato Elements' }, status: 'aprovada',
};

test('receita: valida e recusa caminhos e combinações erradas', () => {
  assert.equal(validarReceita(base).slots.length, 7);
  assert.throws(() => validarReceita({ ...base, arquivo: '../../etc/passwd' }), /arquivo/);
  assert.throws(() => validarReceita({ ...base, arquivo: 'C:/x.aep' }), /arquivo/);
  assert.throws(() => validarReceita({ ...base, composicao: undefined }), /composição/);
  assert.throws(() => validarReceita({ ...base, app: 'photoshop' }), /Photoshop/);
  assert.throws(() => validarReceita({ ...base, slots: [...base.slots, base.slots[0]] }), /repetido/);
  assert.throws(() => validarReceita({ ...base, saida: { formato: 'mp4', largura: 1920, altura: 1080 } }), /duracaoSeg/);
});

test('receitas do repositório carregam sem erro', () => {
  const { receitas, erros } = carregarReceitas();
  assert.deepEqual(erros, []);
  assert.ok(receitas.some((r) => r.id === 'intro-opener-motiongray' && r.status === 'rascunho'));
});

test('ordem: preenche, corta sem partir palavra, repete mídia e aponta faltas', () => {
  const r = validarReceita(base);
  const pedido = {
    projetoId: 7, titulo: 'Culto\u0000 de Gratidão', pecas: ['vinheta', 'vinheta', 'telao'],
    campos: { palavras: 'ordem, missão\nfé', tema: 'Gratidão e esperança' }, cores: { primaria: '#0B2545', destaque: 'dourado' },
    anexos: [{ id: 1, nome: 'logo-igreja.png', tipo: 'image/png' }, { id: 2, nome: 'culto.mp4', tipo: 'video/mp4' }, { id: 3, nome: 'ruim.mp4', tipo: 'video/mp4', varredura: 'infectado' }],
  };
  const o = montarOrdem(pedido, [r], 0);
  assert.equal(o.itens.length, 2);
  const v = o.itens[0];
  const val = Object.fromEntries(v.valores.map((x) => [x.slot, x]));
  assert.equal(val.p1.valor, 'ORDEM');
  assert.equal(val.p2.valor, 'missão');
  assert.equal(val.tit.valor, 'Gratidão e');
  assert.equal(val.v1.arquivo.id, 2);
  assert.equal(val.v2.arquivo.id, 2, 'pouco vídeo: repete em ciclo');
  assert.equal(val.logo.arquivo.id, 1);
  assert.equal(val.cor.valor, '#0b2545');
  assert.ok(v.pendencias.some((p) => p.slot === 'tit' && p.nivel === 'aviso'));
  assert.ok(v.pendencias.some((p) => p.slot === 'v2' && /repetido/.test(p.motivo)));
  assert.ok(o.itens[1].pendencias.some((p) => p.nivel === 'bloqueia'), 'sem receita de telão');
  assert.equal(o.status, 'pendente');
  assert.equal(o.titulo, 'Culto de Gratidão');
  assert.ok(!JSON.stringify(o).includes('ruim.mp4'), 'arquivo infectado não entra');
  // mesma entrada, mesma ordem (idempotente)
  assert.equal(montarOrdem(pedido, [r], 5).id, o.id);
});

test('ordem: falta obrigatória bloqueia; completa fica pronta', () => {
  const r = validarReceita(base);
  const sem = preencher(r, { campos: {}, anexos: [] });
  assert.deepEqual(sem.pendencias.filter((p) => p.nivel === 'bloqueia').map((p) => p.slot).sort(), ['logo', 'p1', 'v1']);
  const o = montarOrdem({ pecas: ['vinheta'], campos: { palavras: ['fé', 'missão'], tema: 'Fé' }, cores: { primaria: '#112233' },
    anexos: [{ id: 1, nome: 'Logo.png', tipo: 'image/png' }, { id: 2, nome: 'a.mp4', tipo: 'video/mp4' }, { id: 3, nome: 'b.mp4', tipo: 'video/mp4' }] }, [r]);
  assert.equal(o.status, 'pronta');
  assert.throws(() => montarOrdem({ pecas: [] }, [r]), /peça/);
  assert.deepEqual(listaPalavras(' a ; b / c|d '), ['a', 'b', 'c', 'd']);
});
