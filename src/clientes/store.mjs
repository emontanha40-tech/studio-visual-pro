// Clientes e projetos da Connect (uso INTERNO). Fatia 1 do portal de briefing: cadastro e acompanhamento pela equipe.
// O cliente não acessa o SVP; o link de briefing (token_hash) é da fatia 2. Banco SQLite local (node:sqlite).
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { PROJECT_ROOT } from '../brand/htmlGenerator.mjs';

export const STATUS_PROJETO = ['novo', 'em_analise', 'em_producao', 'entregue', 'arquivado'];
export const TIPOS_CLIENTE = ['igreja', 'empresa', 'pessoa', 'outro'];
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

export const CAMPOS_BRIEFING = {
  tema: 120, publico: 200, data: 60, local: 160, tom: 160, cores: 160, textos: 800, referencias: 600, observacoes: 800,
};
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
  const cor = String(d.cores || '').match(/#[0-9a-f]{6}\b/i)?.[0] || '';
  const conteudo = [
    d.tema && `Tema: ${d.tema}`, d.publico && `Público: ${d.publico}`, d.data && `Data e horário: ${d.data}`, d.local && `Local: ${d.local}`,
    d.textos && `Textos que devem aparecer:\n${d.textos}`, d.referencias && `Referências do cliente:\n${d.referencias}`, d.observacoes && `Observações do cliente:\n${d.observacoes}`,
  ].filter(Boolean).join('\n\n');
  return {
    campos: {
      tema: String(d.tema || projeto.titulo).slice(0, 300), conteudo: conteudo.slice(0, 20000), publico: String(d.publico || '').slice(0, 200),
      marca: String(cliente.nome || '').slice(0, 40), cor, direcao: [d.tom && `Tom: ${d.tom}`, d.cores && !cor && `Cores/identidade: ${d.cores}`].filter(Boolean).join('. ').slice(0, 400),
      data: String(d.data || '').slice(0, 80), local: String(d.local || '').slice(0, 120),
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

export function abrirClientes(dbPath = process.env.STUDIO_DB_PATH || path.join(PROJECT_ROOT, 'data', 'studio.db')) {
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
  CREATE INDEX IF NOT EXISTS projetos_token ON projetos(token_hash);
  CREATE INDEX IF NOT EXISTS projetos_cliente ON projetos(cliente_id);
  CREATE INDEX IF NOT EXISTS clientes_nome ON clientes(nome COLLATE NOCASE);`);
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
      const token = randomBytes(32).toString('base64url');
      const r = db.prepare('UPDATE projetos SET token_hash = ?, token_expira_em = ?, atualizado_em = ? WHERE id = ?')
        .run(hash(token), agora + Math.min(Math.max(Number(dias) || 30, 1), 90) * 86400000, agora, Number(projetoId));
      if (!r.changes) throw erro('Projeto não encontrado.', 404);
      return { token, expiraEm: agora + Math.min(Math.max(Number(dias) || 30, 1), 90) * 86400000 };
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
        db.prepare('UPDATE clientes SET responsavel=?, whatsapp=?, email=?, documento=?, cidade=?, aceite_lgpd_em=COALESCE(aceite_lgpd_em, ?), atualizado_em=? WHERE id=?')
          .run(c.responsavel, c.whatsapp, c.email, c.documento, c.cidade, aceite === true ? agora : null, agora, cli);
        const versao = (db.prepare('SELECT MAX(versao) m FROM briefings WHERE projeto_id = ?').get(v.projetoId).m || 0) + 1;
        db.prepare('INSERT INTO briefings (projeto_id, versao, dados_json, enviado_em) VALUES (?,?,?,?)').run(v.projetoId, versao, JSON.stringify(dados), agora);
        db.prepare("UPDATE projetos SET status = CASE WHEN status = 'novo' THEN 'em_analise' ELSE status END, atualizado_em = ? WHERE id = ?").run(agora, v.projetoId);
        db.exec('COMMIT');
        return { versao, enviadoEm: agora };
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    prefillDoProjeto(projetoId) {
      const p = db.prepare('SELECT * FROM projetos WHERE id = ?').get(Number(projetoId));
      if (!p) throw erro('Projeto não encontrado.', 404);
      const c = this.obterCliente(p.cliente_id);
      const b = this.briefingsDoProjeto(p.id)[0] || null;
      return { ...mapearParaGeracao(c, proj(p), b), temBriefing: Boolean(b) };
    },
    briefingsDoProjeto(projetoId) {
      return db.prepare('SELECT versao, dados_json, enviado_em FROM briefings WHERE projeto_id = ? ORDER BY versao DESC').all(Number(projetoId))
        .map((b) => ({ versao: b.versao, enviadoEm: b.enviado_em, dados: JSON.parse(b.dados_json) }));
    },
    close() { db.close(); },
  };
}
