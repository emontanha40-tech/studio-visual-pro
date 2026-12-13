#!/usr/bin/env node
// CLI dos agentes sobre a fila persistente (ops/). Sem dependências.
//   status                              resumo + próximas tarefas
//   reivindicar <dono> <agente>          pega a próxima tarefa livre (lease de 15 min); imprime JSON
//   heartbeat <ID> <agente>              renova o lease
//   executar <ID> <agente> [--concluir] -- <comando> [args…]   roda SEM shell, registra comando+saída+código como evidência
//   evidenciar <ID> <agente> "<texto>"   registra evidência
//   concluir <ID> <agente> "<evidência>" [--humano]  (--humano: decisão humana já tomada fora da fila) conclui (exige evidência real)
//   falhar <ID> <agente> "<motivo>"      devolve à fila (3 falhas ⇒ bloqueada)
//   bloquear <ID> "<motivo>" | liberar <ID>
//   semear                               cria no painel as aprovações das tarefas humanas do quadro
import { execFile } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { criarFila } from '../packages/ops-core/src/fila.mjs';
import { criarAprovacoes, TIPOS } from '../packages/ops-core/src/aprovacoes.mjs';
import { detectarSegredo } from '../packages/ops-core/src/segredos.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(process.env.OPS_CONFIG || path.join(RAIZ, 'ops/config.json'), 'utf8')); // OPS_CONFIG: outro projeto/servidor
const dir = path.resolve(RAIZ, cfg.dir);
const fila = criarFila({ dir }), aprov = criarAprovacoes({ dir, fila });
const [cmd, ...r] = process.argv.slice(2);
const out = (o) => console.log(typeof o === 'string' ? o : JSON.stringify(o, null, 2));
const sep = r.indexOf('--');

async function executar(id, agente, concluir, comando) {
  const t0 = Date.now();
  const res = await new Promise((ok) => execFile(comando[0], comando.slice(1), { timeout: 600_000, maxBuffer: 1 << 20, windowsHide: true }, (e, so, se) => ok({ codigo: e ? (e.code ?? 1) : 0, saida: `${so || ''}${se ? `\n[stderr]\n${se}` : ''}` })));
  const trecho = res.saida.trim().split('\n').slice(-40).join('\n').slice(0, 3000);
  const seg = detectarSegredo(trecho);
  const texto = `$ ${comando.join(' ')}\nsaída: ${res.codigo} em ${((Date.now() - t0) / 1000).toFixed(1)} s\n${seg ? `[saída omitida: possível segredo (${seg})]` : trecho}`;
  fila.evidenciar(id, agente, detectarSegredo(comando.join(' ')) ? `$ [comando omitido: possível segredo]\nsaída: ${res.codigo}` : texto);
  if (res.codigo === 0 && concluir) fila.concluir(id, agente, { evidencia: `Concluída pelo comando acima (saída 0) em ${new Date().toISOString()}.` });
  return { codigo: res.codigo, concluida: res.codigo === 0 && concluir };
}
try {
  if (cmd === 'status') out({ resumo: fila.resumo(), emExecucao: fila.tarefas().filter((t) => t.estado === 'em_execucao').map((t) => `${t.id}@${t.lease.agente}`), pendentes: fila.tarefas().filter((t) => t.estado === 'pendente').map((t) => `${t.id}(${t.dono})`) });
  else if (cmd === 'reivindicar') out(fila.reivindicar({ dono: r[0], agente: r[1] }) ?? 'nada disponível');
  else if (cmd === 'heartbeat') out(fila.heartbeat(r[0], r[1]));
  else if (cmd === 'executar' && sep > 1) { const x = await executar(r[0], r[1], r.slice(2, sep).includes('--concluir'), r.slice(sep + 1)); out(x); process.exit(x.codigo === 0 ? 0 : 1); }
  else if (cmd === 'evidenciar') out(fila.evidenciar(r[0], r[1], r[2]));
  else if (cmd === 'concluir') out(fila.concluir(r[0], r[1], { evidencia: r[2], humano: r.includes('--humano') }));
  else if (cmd === 'falhar') out(fila.falhar(r[0], r[1], r[2]));
  else if (cmd === 'bloquear') out(fila.bloquear(r[0], r[1]));
  else if (cmd === 'liberar') out(fila.liberar(r[0]));
  else if (cmd === 'semear') {
    const n = fila.quadro().tarefas.filter((t) => t.dono === 'humano' && TIPOS[t.tipo]).map((t) => aprov.criar({ id: t.id, tipo: t.tipo, titulo: t.titulo, detalhe: t.detalhe || '', link: t.link || '', tarefa: t.id, custo: t.custo || null })).length;
    out(`${n} aprovação(ões) no painel.`);
  } else { console.error('Uso: ops.mjs status|reivindicar|heartbeat|executar|evidenciar|concluir|falhar|bloquear|liberar|semear'); process.exit(2); }
} catch (e) { console.error(`FALHOU: ${e.message}`); process.exit(1); }
