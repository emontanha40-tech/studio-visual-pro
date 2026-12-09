// Clientes e projetos da Connect (uso INTERNO). Fatia 1 do portal de briefing: cadastro e acompanhamento pela equipe.
// O cliente não acessa o SVP; o link de briefing (token_hash) é da fatia 2. Banco SQLite local (node:sqlite).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomBytes, randomUUID, createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

import { acharSede } from './iasd.mjs';

export const STATUS_PROJETO = ['novo', 'em_analise', 'em_producao', 'entregue', 'arquivado'];
export const TIPOS_CLIENTE = ['igreja', 'empresa', 'pessoa', 'outro'];
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

export const CAMPOS_BRIEFING = {
  tema: 120, publico: 200, data: 60, local: 160, tom: 160, cores: 160, textos: 800, referencias: 600, observacoes: 800,
  nivel: 20, sede: 40, departamento: 40, programa: 80,
};
export const MAX_ANEXO_BYTES = 40 * 1024 * 1024; // por arquivo: folgado para fotos de celular e PDFs de arte
export const VERSAO_TERMOS = '2026-12-minuta-1'; // versão do texto de privacidade/consentimento aceito (muda a cada revisão do texto)
export const MAX_ANEXOS = 10; // por projeto
export const MAX_ANEXOS_TOTAL = 300 * 1024 * 1024;
/** Tipo real pelos primeiros bytes (a extensão e o Content-Type enviados pelo cliente não valem). null = não permitido. */
export function detectarTipo(b) {
  if (!Buffer.isBuffer(b) || b.length < 12) return null;
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}
const nomeSeguro = (n) => String(n || 'arquivo').replace(/[\u0000-\u001f\u007f/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'arquivo';
const hash = (t) => createHash('sha256').update(String(t)).digest('hex');
const erro = (m, status) => Object.assign(new Error(m), { status });
export function limparBriefing(d = {}) {
  const o = {};
  for (const [k, n] of Object.entries(CAMPOS_BRIEFING)) o[k] = String(d?.[k] ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, n);
  return o;
}

/** Mapeia cliente + briefing para os campos do Slides PRO. Só PREENCHE o formulário: quem gera é a equipe, depois de revisar. */
export function mapearParaGeracao(cliente, projeto, b) {
  const d = b?.dados || {};
  // Sem escolha no briefing, o nome do cadastro ainda identifica uma sede ("APaC", "União Central Brasileira").
  const achada = d.nivel ? null : acharSede(cliente.nome);
  const cor = String(d.cores || '').match(/#[0-9a-f]{6}\b/i)?.[0] || '';
  // Só os textos do cliente viram conteúdo de slide, SEM rótulo (o roteirizador usaria o rótulo como título).
  // Referências e observações são orientação para a equipe/direção de arte, nunca texto de slide.
  const conteudo = String(d.textos || '').trim();
  const orientacao = [d.referencias && `Referências do cliente: ${d.referencias}`, d.observacoes && `Observações do cliente: ${d.observacoes}`].filter(Boolean).join(' · ');
  return {
    campos: {
      tema: String(d.tema || projeto.titulo).slice(0, 300), conteudo: conteudo.slice(0, 20000), publico: String(d.publico || '').slice(0, 200),
      marca: String(cliente.nome || '').slice(0, 40), cor, direcao: [d.tom && `Tom: ${d.tom}`, d.cores && !cor && `Cores/identidade: ${d.cores}`, orientacao].filter(Boolean).join('. ').slice(0, 400),
      data: String(d.data || '').slice(0, 80), local: String(d.local || '').slice(0, 120),
      nivel: String(d.nivel || achada?.nivel || ''), sede: String(d.sede || achada?.id || ''), departamento: String(d.departamento || ''), programa: String(d.programa || ''),
      // WhatsApp do cadastro é contato interno do cliente, não resposta de briefing: não vai para o campo que sai impresso nas artes.
    },
    origem: { cliente: cliente.nome, projeto: projeto.titulo, versao: b?.versao ?? null, enviadoEm: b?.enviadoEm ?? null },
  };
}

export function validarCliente(d = {}) {
  const c = {
    nome: txt(d.nome, 120), tipo: TIPOS_CLIENTE.includes(d.tipo) ? d.tipo : 'outro', responsavel: txt(d.responsavel, 120),
    whatsapp: txt(d.whatsapp, 30).replace(/[^\d+()\s-]/g, ''), email: txt(d.email, 160).toLowerCase(), documento: txt(d.documento, 30),
    cidade: txt(d.cidade, 80), observacoes: txt(d.observacoes, 1000),
  };
  const erros = [];
  if (c.nome.length < 2) erros.push('Informe o nome do cliente (igreja, empresa ou pessoa).');
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) erros.push('E-mail inválido.');
  if (c.whatsapp && c.whatsapp.replace(/\D/g, '').length < 10) erros.push('WhatsApp deve ter DDD e número.');
  return { c, erros };
}

const derivar = (segredo, projetoId, expiraEm) => createHmac('sha256', segredo).update(`briefing:${projetoId}:${expiraEm}`).digest('base64url');

/** Segredo da equipe (fora do Git e fora da pasta do portal público). Criado na primeira vez, legível só pelo dono. */
export function lerSegredo(arquivo = path.join(PROJECT_ROOT, 'data', 'link.segredo')) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  try { fs.writeFileSync(arquivo, randomBytes(32).toString('base64url'), { flag: 'wx', mode: 0o600 }); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  return fs.readFileSync(arquivo, 'utf8').trim();
}

export function abrirClientes(dbPath = process.env.SVP_CLIENTES_DB || path.join(PROJECT_ROOT, 'data', 'clientes.db'), { dirAnexos, segredo } = {}) {
  const raizAnexos = dirAnexos || (dbPath === ':memory:' ? fs.mkdtempSync(path.join(os.tmpdir(), 'svp-anexos-')) : path.join(path.dirname(dbPath), 'anexos-clientes'));
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;
  CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, tipo TEXT NOT NULL, responsavel TEXT, whatsapp TEXT, email TEXT,
    documento TEXT, cidade TEXT, observacoes TEXT, aceite_lgpd_em INTEGER, criado_em INTEGER NOT NULL, atualizado_em INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS projetos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'novo', token_hash TEXT, token_expira_em INTEGER, criado_em INTEGER NOT NULL, atualizado_em INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS briefings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, projeto_id INTEGER NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    versao INTEGER NOT NULL, dados_json TEXT NOT NULL, enviado_em INTEGER NOT NULL, UNIQUE (projeto_id, versao));
  CREATE TABLE IF NOT EXISTS anexos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, projeto_id INTEGER NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    nome TEXT NOT NULL, tipo TEXT NOT NULL, tamanho INTEGER NOT NULL, arquivo TEXT NOT NULL, sha256 TEXT NOT NULL, enviado_em INTEGER NOT NULL,
    varredura TEXT NOT NULL DEFAULT 'pendente', varredura_detalhe TEXT, varredura_em INTEGER);
  CREATE INDEX IF NOT EXISTS projetos_token ON projetos(token_hash);
  CREATE INDEX IF NOT EXISTS projetos_cliente ON projetos(cliente_id);
  CREATE INDEX IF NOT EXISTS clientes_nome ON clientes(nome COLLATE NOCASE);`);
  if (!db.prepare("SELECT 1 FROM pragma_table_info('anexos') WHERE name = 'varredura'").get()) db.exec("ALTER TABLE anexos ADD COLUMN varredura TEXT NOT NULL DEFAULT 'pendente'; ALTER TABLE anexos ADD COLUMN varredura_detalhe TEXT; ALTER TABLE anexos ADD COLUMN varredura_em INTEGER;");
  if (!db.prepare("SELECT 1 FROM pragma_table_info('clientes') WHERE name = 'aceite_versao'").get()) db.exec('ALTER TABLE clientes ADD COLUMN aceite_versao TEXT');
  const pub = (r) => r && ({ id: r.id, nome: r.nome, tipo: r.tipo, responsavel: r.responsavel, whatsapp: r.whatsapp, email: r.email, documento: r.documento,
    cidade: r.cidade, observacoes: r.observacoes, criadoEm: r.criado_em, atualizadoEm: r.atualizado_em, ...(r.projetos != null ? { projetos: r.projetos } : {}) });
  const proj = (r) => r && ({ linkAtivo: Boolean(r.token_hash && r.token_expira_em > Date.now()), linkExpiraEm: r.token_hash ? r.token_expira_em : null, id: r.id, clienteId: r.cliente_id, titulo: r.titulo, status: r.status, criadoEm: r.criado_em, atualizadoEm: r.atualizado_em });
  return {
    criarCliente(dados) {
      const { c, erros } = validarCliente(dados);
      if (erros.length) { const e = new Error(erros.join(' ')); e.status = 400; throw e; }
      const t = Date.now();
      const r = db.prepare('INSERT INTO clientes (nome,tipo,responsavel,whatsapp,email,documento,cidade,observacoes,criado_em,atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(c.nome, c.tipo, c.responsavel, c.whatsapp, c.email, c.documento, c.cidade, c.observacoes, t, t);
      return this.obterCliente(Number(r.lastInsertRowid));
    },
    listarClientes(busca = '') {
      const q = `%${txt(busca, 80).replace(/[%_]/g, '')}%`;
      return db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM projetos p WHERE p.cliente_id = c.id) AS projetos FROM clientes c
        WHERE c.nome LIKE ? OR c.responsavel LIKE ? OR c.email LIKE ? ORDER BY c.atualizado_em DESC, c.id DESC LIMIT 200`).all(q, q, q).map(pub);
    },
    obterCliente(id) {
      const c = db.prepare('SELECT * FROM clientes WHERE id = ?').get(Number(id));
      if (!c) return null;
      return { ...pub(c), projetos: db.prepare('SELECT * FROM projetos WHERE cliente_id = ? ORDER BY id DESC').all(c.id).map(proj) };
    },
    criarProjeto(clienteId, titulo) {
      const nome = txt(titulo, 140);
      if (nome.length < 2) { const e = new Error('Informe o título do projeto.'); e.status = 400; throw e; }
      if (!db.prepare('SELECT 1 FROM clientes WHERE id = ?').get(Number(clienteId))) { const e = new Error('Cliente não encontrado.'); e.status = 404; throw e; }
      const t = Date.now();
      const r = db.prepare('INSERT INTO projetos (cliente_id,titulo,criado_em,atualizado_em) VALUES (?,?,?,?)').run(Number(clienteId), nome, t, t);
      db.prepare('UPDATE clientes SET atualizado_em = ? WHERE id = ?').run(t, Number(clienteId));
      return proj(db.prepare('SELECT * FROM projetos WHERE id = ?').get(Number(r.lastInsertRowid)));
    },
    mudarStatus(projetoId, status) {
      if (!STATUS_PROJETO.includes(status)) { const e = new Error('Status inválido.'); e.status = 400; throw e; }
      const t = Date.now();
      const r = db.prepare('UPDATE projetos SET status = ?, atualizado_em = ? WHERE id = ?').run(status, t, Number(projetoId));
      if (!r.changes) { const e = new Error('Projeto não encontrado.'); e.status = 404; throw e; }
      return proj(db.prepare('SELECT * FROM projetos WHERE id = ?').get(Number(projetoId)));
    },
    // ---- Link de briefing (fatia 2): o token só existe em claro na resposta da geração; o banco guarda o hash. ----
    gerarLink(projetoId, { dias = 30, agora = Date.now() } = {}) {
      const expiraEm = agora + Math.min(Math.max(Number(dias) || 30, 1), 90) * 86400000;
      // Com segredo da equipe, o link pode ser recalculado para ser visto de novo; o banco continua guardando só o hash.
      const token = segredo ? derivar(segredo, Number(projetoId), expiraEm) : randomBytes(32).toString('base64url');
      const r = db.prepare('UPDATE projetos SET token_hash = ?, token_expira_em = ?, atualizado_em = ? WHERE id = ?')
        .run(hash(token), expiraEm, agora, Number(projetoId));
      if (!r.changes) throw erro('Projeto não encontrado.', 404);
      return { token, expiraEm };
    },
    // Link em vigor, para a equipe rever e reenviar. null se não há link, se venceu ou se foi gerado sem o segredo.
    linkAtual(projetoId, agora = Date.now()) {
      const p = db.prepare('SELECT token_hash, token_expira_em FROM projetos WHERE id = ?').get(Number(projetoId));
      if (!segredo || !p?.token_hash || !(p.token_expira_em > agora)) return null;
      const token = derivar(segredo, Number(projetoId), p.token_expira_em);
      return hash(token) === p.token_hash ? { token, expiraEm: p.token_expira_em } : null;
    },
    revogarLink(projetoId) {
      const r = db.prepare('UPDATE projetos SET token_hash = NULL, token_expira_em = NULL WHERE id = ?').run(Number(projetoId));
      if (!r.changes) throw erro('Projeto não encontrado.', 404);
      return true;
    },
    // Visão do portal: só o necessário ao cliente (nada de outros clientes ou projetos). Token inválido/expirado/revogado → null.
    porToken(token, agora = Date.now()) {
      if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
      const p = db.prepare('SELECT * FROM projetos WHERE token_hash = ?').get(hash(token));
      if (!p || !p.token_expira_em || p.token_expira_em < agora) return null;
      const c = db.prepare('SELECT * FROM clientes WHERE id = ?').get(p.cliente_id);
      const b = db.prepare('SELECT * FROM briefings WHERE projeto_id = ? ORDER BY versao DESC LIMIT 1').get(p.id);
      return {
        projetoId: p.id, titulo: p.titulo, status: p.status, editavel: ['novo', 'em_analise'].includes(p.status),
        cadastro: { nome: c.nome, responsavel: c.responsavel || '', whatsapp: c.whatsapp || '', email: c.email || '', documentoPreenchido: Boolean(c.documento), cidade: c.cidade || '', aceito: Boolean(c.aceite_lgpd_em) },
        anexos: db.prepare("SELECT id, nome, tipo, tamanho FROM anexos WHERE projeto_id = ? AND varredura != 'infectado' ORDER BY id").all(p.id),
        briefing: b ? { versao: b.versao, enviadoEm: b.enviado_em, dados: JSON.parse(b.dados_json) } : null,
      };
    },
    salvarBriefingDoCliente(token, { cadastro = {}, briefing = {}, aceite = false } = {}, agora = Date.now()) {
      const v = this.porToken(token, agora);
      if (!v) throw erro('Link inválido ou expirado.', 404);
      if (!v.editavel) throw erro('Este briefing já está em produção e não pode mais ser alterado pelo link. Fale com a equipe.', 409);
      if (aceite !== true && !v.cadastro.aceito) throw erro('É necessário aceitar o uso dos dados para enviar.', 400);
      const docAtual = db.prepare('SELECT c.documento FROM clientes c JOIN projetos p ON p.cliente_id = c.id WHERE p.id = ?').get(v.projetoId).documento || '';
      const atual = { responsavel: v.cadastro.responsavel, whatsapp: v.cadastro.whatsapp, email: v.cadastro.email, documento: docAtual, cidade: v.cadastro.cidade };
      const enviado = Object.fromEntries(Object.keys(atual).filter((k) => cadastro?.[k] !== undefined && !(k === 'documento' && !String(cadastro[k]).trim())).map((k) => [k, cadastro[k]]));
      const { c, erros } = validarCliente({ ...atual, ...enviado, nome: v.cadastro.nome });
      if (erros.length) throw erro(erros.join(' '), 400);
      const dados = limparBriefing(briefing);
      if (dados.tema.length < 3) throw erro('Informe o tema do projeto.', 400);
      db.exec('BEGIN');
      try {
        const cli = db.prepare('SELECT cliente_id FROM projetos WHERE id = ?').get(v.projetoId).cliente_id;
        db.prepare('UPDATE clientes SET responsavel=?, whatsapp=?, email=?, documento=?, cidade=?, aceite_lgpd_em=COALESCE(aceite_lgpd_em, ?), aceite_versao=COALESCE(aceite_versao, ?), atualizado_em=? WHERE id=?')
          .run(c.responsavel, c.whatsapp, c.email, c.documento, c.cidade, aceite === true ? agora : null, aceite === true ? VERSAO_TERMOS : null, agora, cli);
        const versao = (db.prepare('SELECT MAX(versao) m FROM briefings WHERE projeto_id = ?').get(v.projetoId).m || 0) + 1;
        db.prepare('INSERT INTO briefings (projeto_id, versao, dados_json, enviado_em) VALUES (?,?,?,?)').run(v.projetoId, versao, JSON.stringify(dados), agora);
        db.prepare("UPDATE projetos SET status = CASE WHEN status = 'novo' THEN 'em_analise' ELSE status END, atualizado_em = ? WHERE id = ?").run(agora, v.projetoId);
        db.exec('COMMIT');
        return { versao, enviadoEm: agora };
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    // ---- Anexos do cliente (fatia 4): PNG/JPEG/WebP/PDF por magic bytes; arquivo guardado FORA de public/ com nome aleatório. ----
    listarAnexos(projetoId) {
      return db.prepare('SELECT id, nome, tipo, tamanho, enviado_em, varredura, varredura_detalhe FROM anexos WHERE projeto_id = ? ORDER BY id').all(Number(projetoId))
        .map((a) => ({ id: a.id, nome: a.nome, tipo: a.tipo, tamanho: a.tamanho, enviadoEm: a.enviado_em, varredura: a.varredura, varreduraDetalhe: a.varredura_detalhe }));
    },
    adicionarAnexo(token, { nome, dados }, agora = Date.now()) {
      const v = this.porToken(token, agora);
      if (!v) throw erro('Link inválido ou expirado.', 404);
      if (!v.editavel) throw erro('O projeto já está em produção; envie novos arquivos pela equipe.', 409);
      if (!Buffer.isBuffer(dados) || !dados.length) throw erro('Arquivo vazio.', 400);
      if (dados.length > MAX_ANEXO_BYTES) throw erro(`Arquivo acima de ${MAX_ANEXO_BYTES / 1048576} MB.`, 413);
      const t = detectarTipo(dados);
      if (!t) throw erro('Tipo não permitido. Envie PNG, JPG, WebP ou PDF.', 415);
      const { n, total } = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(tamanho),0) total FROM anexos WHERE projeto_id = ?').get(v.projetoId);
      if (n >= MAX_ANEXOS) throw erro(`Limite de ${MAX_ANEXOS} arquivos por briefing. Remova algum para enviar outro.`, 409);
      if (total + dados.length > MAX_ANEXOS_TOTAL) throw erro('Limite total de arquivos do briefing atingido.', 413);
      const dir = path.join(raizAnexos, String(v.projetoId));
      fs.mkdirSync(dir, { recursive: true });
      const arquivo = `${randomUUID()}.${t.ext}`;
      fs.writeFileSync(path.join(dir, arquivo), dados, { flag: 'wx' });
      const base = nomeSeguro(nome).replace(/\.[A-Za-z0-9]{1,5}$/, '');
      const r = db.prepare('INSERT INTO anexos (projeto_id,nome,tipo,tamanho,arquivo,sha256,enviado_em) VALUES (?,?,?,?,?,?,?)')
        .run(v.projetoId, `${base}.${t.ext}`, t.mime, dados.length, arquivo, createHash('sha256').update(dados).digest('hex'), agora);
      return { id: Number(r.lastInsertRowid), nome: `${base}.${t.ext}`, tipo: t.mime, tamanho: dados.length, caminho: path.join(dir, arquivo) };
    },
    /** Grava o resultado da varredura. Infectado: o arquivo some do disco e o registro fica como prova ("infectado", sem arquivo). */
    marcarVarredura(anexoId, { status, detalhe = '' }, agora = Date.now()) {
      if (!['limpo', 'infectado', 'nao_verificado'].includes(status)) throw erro('Resultado de varredura inválido.', 400);
      const a = db.prepare('SELECT * FROM anexos WHERE id = ?').get(Number(anexoId));
      if (!a) throw erro('Arquivo não encontrado.', 404);
      db.prepare('UPDATE anexos SET varredura = ?, varredura_detalhe = ?, varredura_em = ? WHERE id = ?').run(status, String(detalhe).slice(0, 200), agora, a.id);
      if (status === 'infectado') fs.rmSync(path.join(raizAnexos, String(a.projeto_id), a.arquivo), { force: true });
      return true;
    },
    removerAnexoDoCliente(token, id) {
      const v = this.porToken(token);
      if (!v) throw erro('Link inválido ou expirado.', 404);
      if (!v.editavel) throw erro('O projeto já está em produção.', 409);
      const a = db.prepare('SELECT * FROM anexos WHERE id = ? AND projeto_id = ?').get(Number(id), v.projetoId);
      if (!a) throw erro('Arquivo não encontrado.', 404);
      db.prepare('DELETE FROM anexos WHERE id = ?').run(a.id);
      fs.rmSync(path.join(raizAnexos, String(v.projetoId), a.arquivo), { force: true });
      return true;
    },
    lerAnexo(projetoId, id) {
      const a = db.prepare('SELECT * FROM anexos WHERE id = ? AND projeto_id = ?').get(Number(id), Number(projetoId));
      if (!a || a.varredura === 'infectado') return null; // infectado nunca é entregue
      const caminho = path.join(raizAnexos, String(a.projeto_id), a.arquivo);
      return fs.existsSync(caminho) ? { nome: a.nome, tipo: a.tipo, caminho, varredura: a.varredura } : null;
    },
    /** Expurgo por retenção: projetos entregues/arquivados há mais de `meses` (padrão 24) e clientes que ficaram sem projeto e sem atividade. dryRun lista sem apagar. */
    expurgar({ meses = 24, dryRun = true, agora = Date.now() } = {}) {
      const corte = agora - meses * 30 * 86400000;
      const projetos = db.prepare("SELECT id FROM projetos WHERE status IN ('entregue','arquivado') AND atualizado_em < ?").all(corte).map((r) => r.id);
      if (!dryRun) for (const id of projetos) this.excluirProjeto(id);
      const clientes = db.prepare('SELECT c.id FROM clientes c WHERE c.atualizado_em < ? AND NOT EXISTS (SELECT 1 FROM projetos p WHERE p.cliente_id = c.id)').all(corte).map((r) => r.id);
      if (!dryRun) for (const id of clientes) this.excluirCliente(id);
      return { dryRun, projetos, clientes };
    },
    excluirProjeto(projetoId) {
      const id = Number(projetoId);
      if (!db.prepare('SELECT 1 FROM projetos WHERE id = ?').get(id)) throw erro('Projeto não encontrado.', 404);
      db.prepare('DELETE FROM projetos WHERE id = ?').run(id); // cascata: briefings e anexos (linhas)
      fs.rmSync(path.join(raizAnexos, String(id)), { recursive: true, force: true }); // arquivos em disco
      return true;
    },
    excluirCliente(clienteId) {
      const id = Number(clienteId);
      if (!db.prepare('SELECT 1 FROM clientes WHERE id = ?').get(id)) throw erro('Cliente não encontrado.', 404);
      const ids = db.prepare('SELECT id FROM projetos WHERE cliente_id = ?').all(id).map((r) => r.id);
      db.prepare('DELETE FROM clientes WHERE id = ?').run(id);
      for (const pid of ids) fs.rmSync(path.join(raizAnexos, String(pid)), { recursive: true, force: true });
      return true;
    },
    prefillDoProjeto(projetoId) {
      const p = db.prepare('SELECT * FROM projetos WHERE id = ?').get(Number(projetoId));
      if (!p) throw erro('Projeto não encontrado.', 404);
      const c = this.obterCliente(p.cliente_id);
      const b = this.briefingsDoProjeto(p.id)[0] || null;
      return { ...mapearParaGeracao(c, proj(p), b), temBriefing: Boolean(b) };
    },
    // Pedidos respondidos que ainda esperam a equipe, os mais novos primeiro.
    chegaram() {
      return db.prepare(`SELECT p.id, MAX(b.enviado_em) AS enviado FROM projetos p JOIN briefings b ON b.projeto_id = p.id
        WHERE p.status IN ('novo','em_analise') GROUP BY p.id ORDER BY enviado DESC LIMIT 20`).all()
        .map((r) => ({ projetoId: r.id, ...this.prefillDoProjeto(r.id), anexos: this.listarAnexos(r.id).filter((a) => a.varredura !== 'infectado') }));
    },
    briefingsDoProjeto(projetoId) {
      return db.prepare('SELECT versao, dados_json, enviado_em FROM briefings WHERE projeto_id = ? ORDER BY versao DESC').all(Number(projetoId))
        .map((b) => ({ versao: b.versao, enviadoEm: b.enviado_em, dados: JSON.parse(b.dados_json) }));
    },
    close() { db.close(); },
  };
}
