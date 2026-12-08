// Clientes e projetos da Connect (uso INTERNO). Fatia 1 do portal de briefing: cadastro e acompanhamento pela equipe.
// O cliente não acessa o SVP; o link de briefing (token_hash) é da fatia 2. Banco SQLite local (node:sqlite).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PROJECT_ROOT } from '../brand/htmlGenerator.mjs';

export const STATUS_PROJETO = ['novo', 'em_analise', 'em_producao', 'entregue', 'arquivado'];
export const TIPOS_CLIENTE = ['igreja', 'empresa', 'pessoa', 'outro'];
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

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

export function abrirClientes(dbPath = process.env.STUDIO_DB_PATH || path.join(PROJECT_ROOT, 'data', 'studio.db')) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, tipo TEXT NOT NULL, responsavel TEXT, whatsapp TEXT, email TEXT,
    documento TEXT, cidade TEXT, observacoes TEXT, aceite_lgpd_em INTEGER, criado_em INTEGER NOT NULL, atualizado_em INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS projetos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'novo', token_hash TEXT, token_expira_em INTEGER, criado_em INTEGER NOT NULL, atualizado_em INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS projetos_cliente ON projetos(cliente_id);
  CREATE INDEX IF NOT EXISTS clientes_nome ON clientes(nome COLLATE NOCASE);`);
  const pub = (r) => r && ({ id: r.id, nome: r.nome, tipo: r.tipo, responsavel: r.responsavel, whatsapp: r.whatsapp, email: r.email, documento: r.documento,
    cidade: r.cidade, observacoes: r.observacoes, criadoEm: r.criado_em, atualizadoEm: r.atualizado_em, ...(r.projetos != null ? { projetos: r.projetos } : {}) });
  const proj = (r) => r && ({ id: r.id, clienteId: r.cliente_id, titulo: r.titulo, status: r.status, criadoEm: r.criado_em, atualizadoEm: r.atualizado_em });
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
    close() { db.close(); },
  };
}
