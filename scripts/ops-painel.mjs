#!/usr/bin/env node
// Gera o painel executivo (ops/painel.html) e o resumo em texto a partir de ops/quadro.json. Sem segredos.
// Uso: node scripts/ops-painel.mjs [--texto]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function resumo(q) {
  const por = {};
  for (const t of q.tarefas) { const e = (por[t.etapa] ||= { total: 0, ok: 0 }); e.total++; if (t.estado === 'concluido') e.ok++; }
  const feitas = new Set(q.tarefas.filter((t) => t.estado === 'concluido').map((t) => t.id));
  const pend = q.tarefas.filter((t) => t.estado !== 'concluido');
  return {
    etapas: Object.entries(por).map(([nome, e]) => ({ nome, ...e, pct: Math.round((e.ok / e.total) * 100) })),
    humanas: pend.filter((t) => t.dono === 'humano'),
    servidor: pend.filter((t) => t.dono === 'servidor'),
    bloqueadas: pend.filter((t) => (t.depende || []).some((d) => !feitas.has(d))).map((t) => t.id),
  };
}

export function html(q, links = {}) {
  const r = resumo(q);
  const li = (t) => `<li><b>${esc(t.id)}</b> · ${esc(t.titulo)}${links[t.id] ? ` · <a href="${esc(links[t.id])}">abrir</a>` : ''}${t.depende?.length ? ` <small>(depende de ${esc(t.depende.join(', '))})</small>` : ''}</li>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SVP · painel executivo</title><meta name="claude:search" content="Painel executivo de operações do portal de briefing do Studio Visual Pro: progresso por etapa, pendências que só o dono pode resolver e tarefas da sessão do servidor. Página de leitura, sem dados de clientes nem credenciais.">
<style>body{font:16px/1.5 system-ui,Arial,sans-serif;margin:0;background:#f8fafc;color:#0f172a}main{max-width:820px;margin:0 auto;padding:20px 16px 48px}h1{font-size:clamp(24px,6vw,32px)}h2{margin-top:28px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px 16px;margin:8px 0}.bar{height:10px;background:#e2e8f0;border-radius:99px;overflow:hidden}.bar i{display:block;height:100%;background:#1d4ed8}
li{margin:6px 0}small{color:#475569}</style></head><body><main>
<h1>Painel executivo do SVP</h1><p><small>Atualizado em ${esc(q.atualizadoEm)} · gerado de ops/quadro.json · sem segredos</small></p>
<h2>Progresso por etapa</h2>${r.etapas.map((e) => `<div class="card"><b>${esc(e.nome)}</b> · ${e.ok}/${e.total} (${e.pct}%)<div class="bar" role="progressbar" aria-valuenow="${e.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${e.pct}%"></i></div></div>`).join('')}
<h2>Só você pode fazer (${r.humanas.length})</h2><ul>${r.humanas.map(li).join('') || '<li>Nada pendente.</li>'}</ul>
<h2>Com a sessão do servidor (${r.servidor.length})</h2><ul>${r.servidor.map(li).join('') || '<li>Nada pendente.</li>'}</ul>
<p><small>Concluído significa verificado com evidência; "pendente" não foi executado.</small></p></main></body></html>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const q = JSON.parse(fs.readFileSync(path.join(RAIZ, 'ops/quadro.json'), 'utf8'));
  const r = resumo(q);
  if (process.argv.includes('--texto')) {
    for (const e of r.etapas) console.log(`${e.nome}: ${e.ok}/${e.total} (${e.pct}%)`);
    console.log(`Humanas: ${r.humanas.map((t) => t.id).join(', ')}\nServidor: ${r.servidor.map((t) => t.id).join(', ')}`);
  } else { fs.writeFileSync(path.join(RAIZ, 'ops/painel.html'), html(q)); console.log('ops/painel.html gerado'); }
}
