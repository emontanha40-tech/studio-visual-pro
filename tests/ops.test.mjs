import http from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { criarFila } from '../packages/ops-core/src/fila.mjs';
import { criarAprovacoes } from '../packages/ops-core/src/aprovacoes.mjs';
import { criarAuth } from '../packages/ops-core/src/auth.mjs';
import { detectarSegredo } from '../packages/ops-core/src/segredos.mjs';
import { criarServidor } from '../packages/ops-core/src/servidor.mjs';
import { cifrarChave, decifrarChave, gerarChave } from '../scripts/svp-backup-chave.mjs';

const QUADRO = { tarefas: [
  { id: 'AA-1', etapa: 'E1', titulo: 'primeira', dono: 'servidor', estado: 'pendente' },
  { id: 'AA-2', etapa: 'E1', titulo: 'segunda (depende)', dono: 'servidor', estado: 'pendente', depende: ['AA-1'] },
  { id: 'HH-1', etapa: 'E2', titulo: 'humana', dono: 'humano', estado: 'pendente', tipo: 'dominio' },
  { id: 'HH-2', etapa: 'E2', titulo: 'credencial', dono: 'humano', estado: 'pendente', tipo: 'credencial' },
] };
const novo = (agora) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-')); fs.writeFileSync(path.join(dir, 'quadro.json'), JSON.stringify(QUADRO)); return { dir, fila: criarFila({ dir, agora }) }; };

test('fila: respeita dependências, ordem e impede duplicidade por lease', () => {
  const { dir, fila } = novo();
  const outro = criarFila({ dir });
  assert.equal(fila.reivindicar({ agente: 'A', dono: 'servidor' }).id, 'AA-1');
  assert.equal(outro.reivindicar({ agente: 'B', dono: 'servidor' }), null, 'B não pega AA-1 (lease) nem AA-2 (dependência)');
  assert.equal(fila.reivindicar({ agente: 'A', dono: 'servidor' }).id, 'AA-1', 'o mesmo agente retoma a sua tarefa');
  assert.equal(fila.tarefa('AA-1').tentativas, 1, 'retomada não conta como nova tentativa');
  assert.throws(() => outro.concluir('AA-1', 'B', { evidencia: 'tentando concluir sem deter a tarefa' }), /detém/);
  fila.concluir('AA-1', 'A', { evidencia: 'Executado: saída 0, versão 1.2.3.' });
  assert.equal(outro.reivindicar({ agente: 'B', dono: 'servidor' }).id, 'AA-2');
});

test('fila: retomada após interrupção (lease vencido), 3 falhas bloqueiam, heartbeat renova', () => {
  let t = 1_000_000; const { fila } = novo(() => t);
  fila.reivindicar({ agente: 'A', dono: 'servidor', leaseMs: 1000 });
  t += 500; fila.heartbeat('AA-1', 'A', 1000);
  t += 800; assert.equal(fila.tarefa('AA-1').estado, 'em_execucao', 'heartbeat manteve');
  t += 5000; assert.equal(fila.tarefa('AA-1').estado, 'pendente', 'lease vencido volta à fila');
  assert.throws(() => fila.heartbeat('AA-1', 'A'), /não detém|venceu/);
  assert.equal(fila.reivindicar({ agente: 'B', dono: 'servidor' }).id, 'AA-1', 'outro agente assume');
  assert.equal(fila.falhar('AA-1', 'B', 'erro 1').bloqueada, false);
  fila.reivindicar({ agente: 'B', dono: 'servidor' }); assert.equal(fila.falhar('AA-1', 'B', 'erro 2').bloqueada, true, '3ª tentativa (contando a do agente que caiu)');
  assert.equal(fila.tarefa('AA-1').estado, 'bloqueado');
  assert.equal(fila.reivindicar({ agente: 'B', dono: 'servidor' }), null, 'bloqueada não volta sozinha');
  fila.liberar('AA-1');
  assert.equal(fila.reivindicar({ agente: 'B', dono: 'servidor' }).id, 'AA-1');
});

test('evidência exige conteúdo e nunca aceita segredo', () => {
  const { fila } = novo();
  fila.reivindicar({ agente: 'A', dono: 'servidor' });
  assert.throws(() => fila.concluir('AA-1', 'A', { evidencia: 'ok' }), /evidência/i);
  for (const ruim of ['chave sk-ant-api03-abcdefghijklmnop', 'token ghp_abcdefghijklmnopqrstuvwx', 'senha=Abcdefghijklmnop1234', 'link https://x/b/' + 'A'.repeat(43), '-----BEGIN RSA PRIVATE KEY-----']) {
    assert.ok(detectarSegredo(ruim), ruim);
    assert.throws(() => fila.evidenciar('AA-1', 'A', ruim), /parece conter/);
  }
  assert.equal(detectarSegredo('porta 4195 em loopback, versão 1.5.4, 111 GB livres'), null);
});

test('aprovações: idempotentes, decisão conclui a tarefa humana (exceto credencial) e não se decide duas vezes', () => {
  const { dir, fila } = novo(); const ap = criarAprovacoes({ dir, fila });
  ap.criar({ id: 'HH-1', tipo: 'dominio', titulo: 'Escolher domínio', tarefa: 'HH-1' }); ap.criar({ id: 'HH-1', tipo: 'dominio', titulo: 'duplicada', tarefa: 'HH-1' });
  ap.criar({ id: 'HH-2', tipo: 'credencial', titulo: 'Senha', tarefa: 'HH-2' });
  assert.equal(ap.listar().length, 2);
  assert.throws(() => ap.criar({ id: 'X-1', tipo: 'inexistente', titulo: 'x' }), /Tipo/);
  ap.decidir('HH-1', { decisao: 'aprovado', nota: 'briefing.exemplo.com.br' });
  assert.equal(fila.tarefa('HH-1').estado, 'concluido');
  assert.match(fila.tarefa('HH-1').evidencias[0].resumo, /Aprovado pelo operador/);
  assert.throws(() => ap.decidir('HH-1', { decisao: 'rejeitado' }), /já foi decidida/);
  ap.decidir('HH-2', { decisao: 'aprovado' });
  assert.equal(fila.tarefa('HH-2').estado, 'pendente', 'credencial só conclui pelo fluxo próprio');
  assert.throws(() => ap.decidir('HH-2', { decisao: 'talvez' }), /já foi|inválida/);
});

test('auth: setup de uso único e expirável, login com limite de tentativas, sessão expira', () => {
  let t = 5_000_000; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-')); const arq = path.join(dir, 'senha.json');
  const a = criarAuth({ arquivo: arq, agora: () => t, sessaoMs: 1000, setupMs: 1000 });
  assert.throws(() => a.login('x'), /sem senha/);
  const s = a.iniciarSetup();
  assert.throws(() => a.definirSenha('token-errado-qualquer-coisa-123', 'senha-bem-longa-123'), /inválido/);
  assert.throws(() => a.definirSenha(s.token, 'curta'), /12 caracteres/);
  a.definirSenha(s.token, 'senha-bem-longa-123');
  assert.equal(fs.statSync(arq).mode & 0o777, 0o600);
  assert.ok(!fs.readFileSync(arq, 'utf8').includes('senha-bem-longa-123'), 'senha nunca em claro');
  assert.throws(() => a.definirSenha(s.token, 'outra-senha-longa-123'), /já foi definida/, 'uso único');
  assert.throws(() => a.iniciarSetup(), /já foi definida/);
  const { token } = a.login('senha-bem-longa-123');
  assert.equal(a.valida(token), true);
  t += 2000; assert.equal(a.valida(token), false, 'sessão expirou');
  for (let i = 0; i < 5; i++) assert.throws(() => a.login('errada-errada-errada'), /incorreta/);
  assert.throws(() => a.login('senha-bem-longa-123'), /Muitas tentativas/);
  const exp = criarAuth({ arquivo: path.join(dir, 'x.json'), agora: () => t, setupMs: 1000 }); const s2 = exp.iniciarSetup(); t += 2000;
  assert.throws(() => exp.definirSenha(s2.token, 'senha-bem-longa-123'), /expirado/);
});

test('painel HTTP: estado real, decisões e recuperação só com login, origem checada, sem vazar segredos', async (t) => {
  const { dir, fila } = novo(); const ap = criarAprovacoes({ dir, fila });
  ap.criar({ id: 'HH-1', tipo: 'dominio', titulo: 'Escolher domínio', tarefa: 'HH-1' });
  const chave = path.join(dir, 'chave'); gerarChave(chave); const rec = path.join(dir, 'rec.enc');
  const auth = criarAuth({ arquivo: path.join(dir, 'senha.json') });
  const cfg = { nome: 'TESTE', dir: 'ops', servicos: [{ id: 'x', nome: 'Servico X', porta: 1, gerenciado: false }], backups: { dir: path.join(dir, 'nada') }, diagnosticoDir: path.join(dir, 'nada') };
  const srv = criarServidor({ cfg, raiz: dir, fila, aprovacoes: ap, auth, recuperacao: { gerar: (s) => { fs.rmSync(rec, { force: true }); cifrarChave(chave, rec, s); }, arquivo: () => (fs.existsSync(rec) ? fs.readFileSync(rec) : null) } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); t.after(() => new Promise((r) => srv.close(r)));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const post = (u, b, h = {}) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
  assert.equal((await (await fetch(base + '/api/estado')).json()).restrito, true, 'sem login o estado vem restrito');
  assert.equal(await new Promise((ok, no) => { const q = http.request({ host: '127.0.0.1', port: srv.address().port, path: '/api/estado', headers: { host: 'mau.example' } }, (r) => { r.resume(); ok(r.statusCode); }); q.on('error', no); q.end(); }), 421, 'Host desconhecido (DNS rebinding)');
  const s0 = auth.iniciarSetup(); await post(`/api/setup/${s0.token}`, { senha: 'senha-bem-longa-123' });
  const { token: tk0 } = await (await post('/api/login', { senha: 'senha-bem-longa-123' })).json();
  const est = await (await fetch(base + '/api/estado', { headers: { authorization: `Bearer ${tk0}` } })).json();
  assert.equal(est.produto, 'TESTE');
  assert.equal(est.servicos[0].estado, 'sem resposta', 'porta 1 fechada: o painel diz a verdade');
  assert.equal(est.backups.indisponivel, true);
  assert.equal(est.progresso.total, 4);
  assert.equal((await post('/api/aprovacoes/HH-1/decidir', { decisao: 'aprovado' })).status, 401, 'sem login não decide');
  assert.equal((await post('/api/login', { senha: 'errada-errada-1234' })).status, 401);
  const { token } = await (await post('/api/login', { senha: 'senha-bem-longa-123' })).json();
  const H = { authorization: `Bearer ${token}` };
  assert.equal((await post('/api/aprovacoes/HH-1/decidir', { decisao: 'aprovado' }, { ...H, origin: 'https://site-mau.example' })).status, 403, 'origem estranha');
  assert.equal((await post('/api/aprovacoes/HH-1/decidir', { decisao: 'aprovado', nota: 'ok' }, H)).status, 200);
  assert.equal((await (await fetch(base + '/api/estado', { headers: H })).json()).tarefas.find((x) => x.id === 'HH-1').estado, 'concluido');
  assert.equal((await post('/api/backup/recuperacao', { senha: 'senha-recuperacao-123', confirmacao: 'diferente-diferente-1' }, H)).status, 400);
  assert.equal((await fetch(base + '/api/backup/recuperacao.enc', { headers: H })).status, 404);
  assert.equal((await post('/api/backup/recuperacao', { senha: 'senha-recuperacao-123', confirmacao: 'senha-recuperacao-123' })).status, 401);
  const ok = await post('/api/backup/recuperacao', { senha: 'senha-recuperacao-123', confirmacao: 'senha-recuperacao-123' }, H);
  assert.equal(ok.status, 200);
  assert.ok(!JSON.stringify(await ok.json()).includes('senha-recuperacao-123'));
  const enc = Buffer.from(await (await fetch(base + '/api/backup/recuperacao.enc', { headers: H })).arrayBuffer());
  const volta = path.join(dir, 'volta'); fs.writeFileSync(path.join(dir, 'recbaixado.enc'), enc);
  decifrarChave(path.join(dir, 'recbaixado.enc'), volta, 'senha-recuperacao-123');
  assert.equal(fs.readFileSync(volta, 'utf8'), fs.readFileSync(chave, 'utf8'), 'a cópia baixada restaura a chave original');
  assert.ok(!JSON.stringify(await (await fetch(base + '/api/estado', { headers: H })).json()).includes(fs.readFileSync(chave, 'utf8').trim()), 'a chave nunca aparece no estado');
  for (const rota of ['/', '/painel.mjs', '/painel.css']) assert.equal((await fetch(base + rota)).status, 200);
  assert.equal((await fetch(base + '/package.json')).status, 404);
});

test('CLI: executar registra comando, saída e código como evidência real; concluir só com --concluir e saída 0', () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-')); fs.mkdirSync(path.join(raiz, 'ops')); fs.mkdirSync(path.join(raiz, 'scripts')); fs.mkdirSync(path.join(raiz, 'packages'), { recursive: true });
  fs.cpSync('packages/ops-core', path.join(raiz, 'packages/ops-core'), { recursive: true }); fs.copyFileSync('scripts/ops.mjs', path.join(raiz, 'scripts/ops.mjs'));
  fs.writeFileSync(path.join(raiz, 'ops/quadro.json'), JSON.stringify(QUADRO)); fs.writeFileSync(path.join(raiz, 'ops/config.json'), JSON.stringify({ nome: 'T', dir: 'ops' }));
  const ops = (...a) => execFileSync(process.execPath, ['scripts/ops.mjs', ...a], { cwd: raiz, encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  assert.match(ops('reivindicar', 'servidor', 'agenteS'), /AA-1/);
  ops('executar', 'AA-1', 'agenteS', '--concluir', '--', process.execPath, '-e', 'console.log("versao 1.5.4 instalada")');
  const f = JSON.parse(fs.readFileSync(path.join(raiz, 'ops/estado/AA-1.json'), 'utf8'));
  assert.equal(f.estado, 'concluido');
  assert.match(f.evidencias[0].resumo, /versao 1\.5\.4 instalada/);
  assert.match(f.evidencias[0].resumo, /saída: 0/);
  assert.match(ops('reivindicar', 'servidor', 'agenteS'), /AA-2/);
  assert.throws(() => ops('executar', 'AA-2', 'agenteS', '--concluir', '--', process.execPath, '-e', 'process.exit(3)'), /./);
  const g = JSON.parse(fs.readFileSync(path.join(raiz, 'ops/estado/AA-2.json'), 'utf8'));
  assert.equal(g.estado, 'em_execucao', 'saída diferente de 0 não conclui');
  assert.match(g.evidencias[0].resumo, /saída: 3/);
  ops('executar', 'AA-2', 'agenteS', '--', process.execPath, '-e', 'console.log("chave sk-"+"ant-api03-abcdefghijklmnop")');
  const ev = () => JSON.parse(fs.readFileSync(path.join(raiz, 'ops/estado/AA-2.json'), 'utf8')).evidencias.at(-1).resumo;
  assert.match(ev(), /saída omitida: possível segredo/, 'segredo na SAÍDA: omitida');
  assert.ok(!ev().includes('sk-ant'));
  ops('executar', 'AA-2', 'agenteS', '--', process.execPath, '-e', 'void "sk-ant-api03-abcdefghijklmnop"');
  assert.match(ev(), /comando omitido: possível segredo/, 'segredo no COMANDO: omitido');
});

test('unidades systemd: nenhuma diretiva com comentário na mesma linha (o systemd ignora a diretiva)', () => {
  for (const f of fs.readdirSync('deploy').filter((x) => /\.(service|timer)$/.test(x))) {
    for (const l of fs.readFileSync(path.join('deploy', f), 'utf8').split('\n')) {
      if (/^[A-Za-z]+=/.test(l)) assert.ok(!/\s#/.test(l), `${f}: comentário na linha de diretiva → ${l}`);
    }
  }
});

test('painel no navegador: definir senha, entrar, ver tarefas, gerar e baixar a cópia, sem estouro em 390 px', { timeout: 60000 }, async (t) => {
  const { createRequire } = await import('node:module'); let chromium;
  const req = createRequire(import.meta.url);
  for (const mod of ['playwright', 'playwright-core']) { try { ({ chromium } = req(mod)); break; } catch { /* tenta o próximo */ } }
  if (!chromium) return t.skip('playwright/playwright-core indisponível');
  const { dir, fila } = novo(); const ap = criarAprovacoes({ dir, fila });
  const chave = path.join(dir, 'chave'); gerarChave(chave); const rec = path.join(dir, 'rec.enc');
  const auth = criarAuth({ arquivo: path.join(dir, 'senha.json') });
  const cfg = { nome: 'TESTE', dir: 'ops', servicos: [], backups: { dir: path.join(dir, 'nada') }, diagnosticoDir: path.join(dir, 'nada') };
  const srv = criarServidor({ cfg, raiz: dir, fila, aprovacoes: ap, auth, recuperacao: { gerar: (s) => { fs.rmSync(rec, { force: true }); cifrarChave(chave, rec, s); }, arquivo: () => (fs.existsSync(rec) ? fs.readFileSync(rec) : null) } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); t.after(() => new Promise((r) => srv.close(r)));
  const base = `http://127.0.0.1:${srv.address().port}`;
  let nav; try { nav = await chromium.launch({ executablePath: process.env.SVP_CHROMIUM_PATH || undefined, args: ['--no-sandbox'] }); } catch { return t.skip('Chromium indisponível (defina SVP_CHROMIUM_PATH)'); }
  t.after(() => nav.close());
  const pag = await nav.newPage({ viewport: { width: 390, height: 800 }, acceptDownloads: true });
  const erros = []; pag.on('pageerror', (e) => erros.push(e.message)); pag.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pag.goto(`${base}/setup?t=${encodeURIComponent(auth.iniciarSetup().token)}`);
  await pag.fill('#nova', 'senha-bem-longa-123'); await pag.click('#definir');
  await pag.waitForSelector('#login-box:not([hidden])');
  await pag.fill('#senha', 'senha-bem-longa-123'); await pag.click('#entrar');
  await pag.waitForSelector('#tarefas tr');
  assert.ok((await pag.$$('#tarefas tr')).length >= 1, 'tarefas aparecem após o login');
  assert.equal(await pag.isHidden('#login-box'), true, 'a tela não volta a pedir senha');
  await pag.fill('#rs', 'senha-recuperacao-123'); await pag.fill('#rc', 'senha-recuperacao-123'); await pag.click('#rgerar');
  await pag.waitForFunction(() => document.body.innerText.includes('ecupera'));
  const [dl] = await Promise.all([pag.waitForEvent('download'), pag.click('#rbaixar')]);
  assert.match(dl.suggestedFilename(), /\.enc$/);
  assert.ok(await pag.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sem estouro lateral em 390 px');
  assert.deepEqual(erros, [], 'sem erros no console');
});
