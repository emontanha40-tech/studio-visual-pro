// Fila persistente de tarefas. Definições em <dir>/quadro.json (versionado); estado de cada tarefa em <dir>/estado/<ID>.json
// (um arquivo por tarefa: dois agentes em branches diferentes quase nunca conflitam). Escrita atômica + trava de arquivo.
import fs from 'node:fs';
import path from 'node:path';
import { exigirSemSegredo } from './segredos.mjs';

const MAX_TENTATIVAS = 3;
const ID = /^[A-Z]{2,6}-\d{1,3}$/;
const erro = (m, status = 400) => Object.assign(new Error(m), { status });

export function criarFila({ dir, agora = () => Date.now() }) {
  const dQuadro = path.join(dir, 'quadro.json'), dEstado = path.join(dir, 'estado'), dEv = path.join(dir, 'evidencias'), trava = path.join(dir, '.trava');
  fs.mkdirSync(dEstado, { recursive: true }); fs.mkdirSync(dEv, { recursive: true });
  const quadro = () => JSON.parse(fs.readFileSync(dQuadro, 'utf8'));
  const arq = (id) => { if (!ID.test(id)) throw erro('ID de tarefa inválido.'); return path.join(dEstado, `${id}.json`); };
  const lerEstado = (id) => { try { return JSON.parse(fs.readFileSync(arq(id), 'utf8')); } catch { return {}; } };

  function comTrava(fn) {
    const limite = agora() + 3000;
    for (;;) {
      try { fs.closeSync(fs.openSync(trava, 'wx')); break; }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try { if (Date.now() - fs.statSync(trava).mtimeMs > 10_000) fs.rmSync(trava, { force: true }); } catch { /* outro processo liberou */ }
        if (Date.now() > limite) throw erro('Fila ocupada; tente novamente.', 503);
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      }
    }
    try { return fn(); } finally { fs.rmSync(trava, { force: true }); }
  }
  const gravar = (id, est) => { const f = arq(id), t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(est, null, 2)); fs.renameSync(t, f); };

  /** Estado efetivo: arquivo de estado vence o quadro; lease vencido volta a "pendente" (retomada após interrupção). */
  function efetivo(t) {
    const e = lerEstado(t.id);
    let estado = e.estado || t.estado || 'pendente';
    if (estado === 'em_execucao' && !(e.lease && e.lease.ate > agora())) estado = 'pendente';
    return { ...t, ...e, estado, tentativas: e.tentativas || 0, evidencias: e.evidencias || [] };
  }
  const todas = () => quadro().tarefas.map(efetivo);
  const porId = (id) => { const t = todas().find((x) => x.id === id); if (!t) throw erro('Tarefa não encontrada.', 404); return t; };

  function livre(t, mapa) { return t.estado === 'pendente' && (t.depende || []).every((d) => mapa.get(d)?.estado === 'concluido'); }

  return {
    quadro, tarefas: todas, tarefa: porId,
    /** Pega a próxima tarefa do `dono` com dependências cumpridas. Um lease impede que outro agente execute a mesma tarefa. */
    reivindicar({ agente, dono, leaseMs = 15 * 60_000 }) {
      if (!agente || !dono) throw erro('agente e dono são obrigatórios.');
      return comTrava(() => {
        const ts = todas(), mapa = new Map(ts.map((t) => [t.id, t]));
        const minha = ts.find((t) => t.dono === dono && t.estado === 'em_execucao' && t.lease?.agente === agente);
        const alvo = minha || ts.find((t) => t.dono === dono && livre(t, mapa));
        if (!alvo) return null;
        const e = lerEstado(alvo.id);
        const est = { ...e, estado: 'em_execucao', lease: { agente, ate: agora() + leaseMs }, tentativas: minha ? (e.tentativas || 0) : (e.tentativas || 0) + 1, atualizadoEm: new Date(agora()).toISOString() };
        gravar(alvo.id, est);
        return efetivo({ ...alvo, ...est });
      });
    },
    heartbeat(id, agente, leaseMs = 15 * 60_000) {
      return comTrava(() => {
        const e = lerEstado(id);
        if (e.estado !== 'em_execucao' || e.lease?.agente !== agente || e.lease.ate <= agora()) throw erro('Você não detém esta tarefa (ou o lease venceu).', 409);
        e.lease.ate = agora() + leaseMs; gravar(id, e); return true;
      });
    },
    /** Concluir exige evidência real, sem segredo, e que quem conclui detenha a tarefa (ou seja a decisão humana registrada). */
    concluir(id, agente, { evidencia, humano = false } = {}) {
      const texto = String(evidencia ?? '').trim();
      if (texto.length < 10) throw erro('Conclusão exige evidência (mín. 10 caracteres).');
      exigirSemSegredo(texto, 'Evidência');
      return comTrava(() => {
        const t = porId(id), e = lerEstado(id);
        if (!humano && !(e.estado === 'em_execucao' && e.lease?.agente === agente && e.lease.ate > agora())) throw erro('Só quem detém a tarefa pode concluí-la.', 409);
        if (humano && t.dono !== 'humano') throw erro('Decisão humana só conclui tarefas de dono humano.', 409);
        const em = new Date(agora()).toISOString();
        const ev = [...(e.evidencias || []), { em, agente, resumo: texto.slice(0, 4000) }];
        gravar(id, { ...e, estado: 'concluido', lease: null, evidencias: ev, atualizadoEm: em });
        fs.appendFileSync(path.join(dEv, `${id}.md`), `\n## ${em} · ${agente}\n${texto.slice(0, 4000)}\n`);
        return efetivo({ ...t, ...lerEstado(id) });
      });
    },
    /** Registra evidência parcial (ex.: saída de um comando) sem concluir. */
    evidenciar(id, agente, texto) {
      exigirSemSegredo(texto, 'Evidência');
      return comTrava(() => {
        const e = lerEstado(id);
        if (!(e.estado === 'em_execucao' && e.lease?.agente === agente && e.lease.ate > agora())) throw erro('Só quem detém a tarefa registra evidência.', 409);
        const em = new Date(agora()).toISOString();
        gravar(id, { ...e, evidencias: [...(e.evidencias || []), { em, agente, resumo: String(texto).slice(0, 4000) }], atualizadoEm: em });
        fs.appendFileSync(path.join(dEv, `${id}.md`), `\n## ${em} · ${agente}\n${String(texto).slice(0, 4000)}\n`);
        return true;
      });
    },
    falhar(id, agente, motivo) {
      exigirSemSegredo(motivo, 'Motivo');
      return comTrava(() => {
        const e = lerEstado(id);
        if (e.lease?.agente !== agente) throw erro('Só quem detém a tarefa registra a falha.', 409);
        const bloqueia = (e.tentativas || 1) >= MAX_TENTATIVAS;
        gravar(id, { ...e, estado: bloqueia ? 'bloqueado' : 'pendente', lease: null, erro: String(motivo).slice(0, 500), atualizadoEm: new Date(agora()).toISOString() });
        return { bloqueada: bloqueia };
      });
    },
    bloquear(id, motivo) { exigirSemSegredo(motivo, 'Motivo'); return comTrava(() => { gravar(id, { ...lerEstado(id), estado: 'bloqueado', lease: null, erro: String(motivo).slice(0, 500), atualizadoEm: new Date(agora()).toISOString() }); return true; }); },
    liberar(id) { return comTrava(() => { const e = lerEstado(id); gravar(id, { ...e, estado: 'pendente', lease: null, erro: undefined, tentativas: 0 }); return true; }); },
    resumo() {
      const ts = todas(), por = {};
      for (const t of ts) { const e = (por[t.etapa] ||= { total: 0, ok: 0 }); e.total++; if (t.estado === 'concluido') e.ok++; }
      const mapa = new Map(ts.map((t) => [t.id, t]));
      return {
        etapas: Object.entries(por).map(([nome, e]) => ({ nome, ...e, pct: Math.round((e.ok / e.total) * 100) })),
        total: ts.length, concluidas: ts.filter((t) => t.estado === 'concluido').length,
        bloqueadas: ts.filter((t) => t.estado === 'bloqueado' || (t.estado === 'pendente' && (t.depende || []).some((d) => mapa.get(d)?.estado !== 'concluido'))).map((t) => t.id),
      };
    },
  };
}
