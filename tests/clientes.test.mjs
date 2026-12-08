import test from 'node:test';
import assert from 'node:assert/strict';
const { abrirClientes, validarCliente } = await import('../src/clientes/store.mjs');
const { createServer } = await import('../server.mjs');

test('cadastro: valida, higieniza e relaciona clientes e projetos', () => {
  const s = abrirClientes(':memory:');
  assert.throws(() => s.criarCliente({ nome: 'x' }), /nome/);
  assert.throws(() => s.criarCliente({ nome: 'Igreja Vida', email: 'ruim' }), /E-mail/);
  assert.ok(validarCliente({ nome: 'A\u0000B  ', whatsapp: '(11) 99999-0000abc' }).c.nome === 'A B');
  const c = s.criarCliente({ nome: 'Igreja Vida', tipo: 'igreja', email: 'A@B.com', whatsapp: '(11) 99999-0000' });
  assert.equal(c.email, 'a@b.com');
  const p = s.criarProjeto(c.id, 'Série Esperança Viva');
  assert.equal(p.status, 'novo');
  assert.throws(() => s.criarProjeto(999, 'Nada'), /não encontrado/);
  assert.equal(s.mudarStatus(p.id, 'em_producao').status, 'em_producao');
  assert.throws(() => s.mudarStatus(p.id, 'qualquer'), /inválido/);
  assert.equal(s.listarClientes('vida')[0].projetos, 1);
  assert.equal(s.listarClientes("'; DROP TABLE clientes;--").length, 0);
  assert.equal(s.obterCliente(c.id).projetos.length, 1);
  s.close();
});

test('API interna de clientes e página /clientes', async (t) => {
  const server = createServer({ env: { STUDIO_DB_PATH: ':memory:', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '' } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  assert.equal((await fetch(base + '/clientes')).status, 200);
  assert.equal((await fetch(base + '/clientes.mjs')).status, 200);
  assert.equal((await post('/api/clientes', { nome: '' })).status, 400);
  const c = await (await post('/api/clientes', { nome: 'Empresa X', tipo: 'empresa' })).json();
  assert.equal(c.cliente.nome, 'Empresa X');
  const pr = await (await post(`/api/clientes/${c.cliente.id}/projetos`, { titulo: 'Lançamento' })).json();
  assert.equal((await post(`/api/projetos/${pr.projeto.id}/status`, { status: 'entregue' })).status, 200);
  assert.equal((await fetch(base + '/api/clientes/9999')).status, 404);
  const l = await (await fetch(base + '/api/clientes?q=empresa')).json();
  assert.equal(l.clientes[0].projetos, 1);
});
