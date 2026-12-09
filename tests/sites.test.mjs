import test from 'node:test';
import assert from 'node:assert/strict';
import { BriefSchema, conteudoDe, contraste, FUNDO_ESCURO, FUNDO_CLARO } from '../src/sites/schema.mjs';
import { montarHtml } from '../src/sites/montar.mjs';

const base = { igreja: 'Igreja Teste', tema: 'Semana Santa 2027', whatsapp: '(11) 91234-5678', cor: '#E9A23B' };

test('brief valida, normaliza o WhatsApp e recusa dado ruim', () => {
  assert.equal(BriefSchema.parse(base).whatsapp, '5511912345678');
  assert.equal(BriefSchema.safeParse({ ...base, cor: 'vermelho' }).success, false);
  assert.equal(BriefSchema.safeParse({ ...base, whatsapp: '123' }).success, false);
});

test('cores da marca são ajustadas para contraste AA em fundo escuro e claro', () => {
  for (const cor of ['#FFFF00', '#111111', '#E9A23B']) {
    const c = conteudoDe(BriefSchema.parse({ ...base, cor }));
    assert.ok(contraste(c.corNoEscuro, FUNDO_ESCURO) >= 4.5, cor);
    assert.ok(contraste(c.corNoClaro, FUNDO_CLARO) >= 4.5, cor);
  }
});

test('HTML escapa conteúdo do cliente e mostra o texto sem JavaScript', () => {
  const c = conteudoDe(BriefSchema.parse({ ...base, tema: '<script>alert(1)</script>', texto: 'Olá' }));
  const html = montarHtml(c, 'luz');
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<p>Olá</p>'));
  assert.ok(!/<\/script>[^]*<\/script>[^]*<\/script>[^]*<\/script>/.test(html.replace(/<script src[^>]*><\/script>/, '')) );
});
