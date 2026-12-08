import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarServidorChave } from '../scripts/svp-chave-web.mjs';

const subir = async (opts) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svp-chave-'));
  const arquivo = path.join(dir, 'sub', 'k');
  const { server, token } = criarServidorChave({ arquivo, ...opts });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, token, arquivo, base: `http://127.0.0.1:${server.address().port}` };
};
const enviar = (base, token, chave) => fetch(`${base}/${token}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ chave }) });
const CHAVE = 'sk-ant-api03-' + 'A'.repeat(40);

test('chave web: token errado = 404; formato inválido e chave recusada não gravam nada', async () => {
  const s = await subir({ validar: async () => 401 });
  assert.equal((await fetch(`${s.base}/errado`)).status, 404);
  assert.equal((await enviar(s.base, s.token, 'abc')).status, 400);
  const r = await enviar(s.base, s.token, CHAVE);
  assert.equal(r.status, 422);
  assert.ok(!(await r.text()).includes(CHAVE));
  assert.equal(fs.existsSync(s.arquivo), false);
  s.server.close();
});

test('chave web: chave válida grava com permissão 600, não devolve a chave e encerra o formulário', async () => {
  const s = await subir({ validar: async () => 200 });
  const r = await enviar(s.base, s.token, ` "${CHAVE}" `);
  const t = await r.text();
  assert.equal(r.status, 200); assert.ok(t.includes('gravada')); assert.ok(!t.includes(CHAVE));
  assert.equal(fs.readFileSync(s.arquivo, 'utf8'), CHAVE);
  assert.equal(fs.statSync(s.arquivo).mode & 0o777, 0o600);
  const g = await fetch(`${s.base}/${s.token}`); assert.ok((await g.text()).includes('já gravada'));
  await new Promise((r2) => setTimeout(r2, 700));
  await assert.rejects(fetch(`${s.base}/${s.token}`)); // servidor fechado
});

test('chave web: limite de tentativas', async () => {
  const s = await subir({ validar: async () => 401, tentativas: 2 });
  assert.equal((await enviar(s.base, s.token, CHAVE)).status, 422);
  assert.equal((await enviar(s.base, s.token, CHAVE)).status, 422);
  assert.equal((await enviar(s.base, s.token, CHAVE)).status, 429);
});
