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

import { organizarBriefing, lerBriefing } from '../src/sites/briefing.mjs';
test('briefing dirigido: organiza texto e áudio sem inventar; recusa vazio', async () => {
  const resp = JSON.stringify({ igreja: 'IASD Central', tema: 'Semana Santa', data: '', programacao: [{ quando: 'Sex', titulo: 'Abertura' }], perguntas: [] });
  const clientes = { gemini: async ({ user }) => { assert.ok(user.includes('falado no áudio')); return '```json\n' + resp + '\n```'; } };
  const r = await organizarBriefing({ texto: 'Pedido', audio: Buffer.from('x') }, { clientes, transcrever: async () => ({ texto: 'falado no áudio' }), env: {} });
  assert.equal(r.campos.igreja, 'IASD Central');
  assert.equal(r.campos.data, '');
  assert.equal(r.campos.programacao.length, 1);
  assert.equal(r.transcricao, 'falado no áudio');
  await assert.rejects(() => organizarBriefing({}, { clientes, env: {} }), /Escreva algo/);
  assert.deepEqual(lerBriefing('{"igreja":5}').igreja, '');
});

import { blocosDemo } from '../src/sites/demo.mjs';
import { variantesDe } from '../src/sites/montar.mjs';
test('catálogo de demonstração: 5 departamentos x 10 kits e só a proposta de catálogo', () => {
  const b = blocosDemo();
  assert.equal(b.length, 5);
  assert.ok(b.every((x) => x.itens.length === 10 && new Set(x.itens.map((i) => i.titulo)).size === 10));
  assert.deepEqual(variantesDe({ catalogo: true }).map((v) => v[0]), ['catalogo']);
  const c = conteudoDe(BriefSchema.parse({ ...base, catalogo: true }));
  assert.equal(c.blocos.length, 5);
  assert.ok(montarHtml(c, 'catalogo').includes('Kits por departamento (protótipo)'));
});

import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lerSite } from '../src/sites/sites.mjs';
test('catálogo com imagens: lê catalogo.json e lista só imagens seguras', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cat-'));
  const id = 'abcdef012345', d = path.join(dir, id);
  await mkdir(path.join(d, 'imagens'), { recursive: true });
  await writeFile(path.join(d, 'brief.json'), JSON.stringify(BriefSchema.parse({ ...base, catalogo: true })));
  await writeFile(path.join(d, 'catalogo.json'), JSON.stringify({ blocos: [{ titulo: 'A', itens: [{ titulo: 'x', subtitulo: 's', hue: 1, pecas: [], imagem: 'c01.jpg' }] }], destaques: [{ titulo: 'D', chamada: 'C', subtitulo: 's', bloco: 'A', oficial: true, selo: 'Oficial', fundo: 'd1.jpg', imagem: 'd1.jpg', pecas: [] }] }));
  await writeFile(path.join(d, 'imagens', 'c01.jpg'), 'x'); await writeFile(path.join(d, 'imagens', 'Mau Nome.jpg'), 'x');
  const s = await lerSite(id, { dir, extras: true });
  assert.equal(s.conteudo.blocos[0].itens[0].imagem, 'c01.jpg');
  assert.equal(s.conteudo.destaques[0].titulo, 'D');
  assert.deepEqual(s.extras.map((e) => e.name), ['imagens/c01.jpg']);
});
