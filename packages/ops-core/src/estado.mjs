// Agrega o estado do painel a partir de fontes REAIS (fila, aprovações, serviços, backups, diagnóstico, custos).
import fs from 'node:fs';
import path from 'node:path';
import { verificarServicos, recursos, estadoBackups, ultimoDiagnostico } from './servicos.mjs';

function gastoIA(arquivo) {
  if (!arquivo) return { disponivel: false };
  try {
    const m = new Map();
    for (const l of fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean)) { try { const r = JSON.parse(l); if (r.id) m.set(r.id, r); } catch { /* linha ruim */ } }
    let usd = 0; for (const r of m.values()) if (r.tipo !== 'liberada') usd += Number(r.custoUSD) || 0;
    return { disponivel: true, acumuladoUSD: +usd.toFixed(4), registros: m.size };
  } catch { return { disponivel: false }; }
}

export async function montarEstado({ cfg, fila, aprovacoes, raiz }) {
  const r = (p) => (p ? path.resolve(raiz, p) : null);
  const custos = (() => { try { return JSON.parse(fs.readFileSync(path.join(r(cfg.dir), 'custos.json'), 'utf8')); } catch { return { itens: [], opcoesBackup: [] }; } })();
  return {
    produto: cfg.nome, geradoEm: new Date().toISOString(),
    progresso: fila.resumo(),
    tarefas: fila.tarefas().map((t) => ({ id: t.id, etapa: t.etapa, titulo: t.titulo, dono: t.dono, estado: t.estado, depende: t.depende || [], tentativas: t.tentativas, lease: t.lease ? { agente: t.lease.agente, ate: new Date(t.lease.ate).toISOString() } : null, erro: t.erro || null, evidencias: t.evidencias.length, ultimaEvidencia: t.evidencias.at(-1)?.em || null })),
    aprovacoes: aprovacoes.listar(),
    servicos: await verificarServicos(cfg.servicos),
    recursos: recursos(),
    backups: estadoBackups(r(cfg.backups?.dir)),
    diagnostico: ultimoDiagnostico(r(cfg.diagnosticoDir)),
    custos: { ...custos, ia: gastoIA(r(cfg.custosIA)) },
  };
}
