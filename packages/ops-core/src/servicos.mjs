// Estado REAL dos serviços e dos recursos do host. Se não consegue medir, diz "sem resposta"/"indisponível": nunca inventa.
import net from 'node:net';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

const porta = (host, p, ms = 800) => new Promise((ok) => {
  const t0 = Date.now(), s = net.connect({ host, port: p, timeout: ms }, () => { s.destroy(); ok({ ativo: true, ms: Date.now() - t0 }); });
  s.on('error', () => ok({ ativo: false })); s.on('timeout', () => { s.destroy(); ok({ ativo: false }); });
});
export async function verificarServicos(lista = []) {
  return Promise.all(lista.map(async (s) => {
    const r = await porta(s.host || '127.0.0.1', s.porta);
    let saude = null;
    if (r.ativo && s.saude) { try { saude = (await fetch(`http://${s.host || '127.0.0.1'}:${s.porta}${s.saude}`, { signal: AbortSignal.timeout(1500) })).ok; } catch { saude = false; } }
    return { id: s.id, nome: s.nome, porta: s.porta, gerenciado: Boolean(s.gerenciado), estado: r.ativo ? (saude === false ? 'responde, saúde falhou' : 'ativo') : 'sem resposta', ms: r.ms ?? null };
  }));
}
export function recursos(raiz = '/') {
  const total = os.totalmem(), livre = os.freemem();
  let disco = null; try { const s = fs.statfsSync(raiz); disco = { totalGB: +((s.blocks * s.bsize) / 2 ** 30).toFixed(1), livreGB: +((s.bavail * s.bsize) / 2 ** 30).toFixed(1) }; } catch { /* indisponível */ }
  return { memoriaTotalGB: +(total / 2 ** 30).toFixed(1), memoriaLivreGB: +(livre / 2 ** 30).toFixed(1), carga1m: +os.loadavg()[0].toFixed(2), cpus: os.cpus().length, disco };
}
/** Backups cifrados existentes e idade do mais recente; último diagnóstico gravado pelo timer. */
export function estadoBackups(dirBackups) {
  try {
    const arqs = fs.readdirSync(dirBackups).filter((f) => f.endsWith('.svpbk')).map((f) => ({ f, t: fs.statSync(path.join(dirBackups, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    return { total: arqs.length, ultimo: arqs[0] ? new Date(arqs[0].t).toISOString() : null, horasDesdeUltimo: arqs[0] ? +((Date.now() - arqs[0].t) / 3.6e6).toFixed(1) : null };
  } catch { return { indisponivel: true }; }
}
export function ultimoDiagnostico(dirRel) {
  try {
    const f = fs.readdirSync(dirRel).filter((x) => x.startsWith('diagnostico-')).sort().pop();
    return f ? JSON.parse(fs.readFileSync(path.join(dirRel, f), 'utf8')) : null;
  } catch { return null; }
}
