// Varredura de anexos de clientes. Motor padrão: ClamAV (clamscan/clamdscan) como processo filho, sem rede e sem shell.
// Resultado: "limpo" | "infectado" | "nao_verificado" (motor ausente, erro ou tempo esgotado). Nunca "limpo" por omissão.
// Extensão futura: um agente de segurança do hub MCP (Assessor Studio) como segunda opinião — só depois de o contrato real
// ser levantado; hoje não existe aqui nenhuma chamada a ele.
import { execFile } from 'node:child_process';

// Uma varredura por vez: o clamscan carrega ~1 GB de assinaturas por execução e o servidor é compartilhado.
let fila = Promise.resolve();
export function varrer(caminho, env = process.env) {
  const r = fila.then(() => varrerAgora(caminho, env));
  fila = r.catch(() => {});
  return r;
}

function varrerAgora(caminho, env) {
  const cmd = env.SVP_ANTIVIRUS_CMD || (env.SVP_ANTIVIRUS === 'clamav' ? 'clamscan' : '');
  if (!cmd) return Promise.resolve({ status: 'nao_verificado', detalhe: 'Antivírus não configurado (SVP_ANTIVIRUS=clamav).' });
  const args = env.SVP_ANTIVIRUS_CMD ? [caminho] : ['--no-summary', '--stdout', caminho];
  return new Promise((ok) => {
    execFile(cmd, args, { timeout: Number(env.SVP_ANTIVIRUS_TIMEOUT_MS) || 120_000, maxBuffer: 64 * 1024, windowsHide: true }, (e, out) => {
      if (!e) return ok({ status: 'limpo', detalhe: String(out || '').trim().slice(0, 200) });
      if (e.code === 1) return ok({ status: 'infectado', detalhe: String(out || '').trim().slice(0, 200) }); // convenção ClamAV: 1 = achou algo
      ok({ status: 'nao_verificado', detalhe: `Falha na varredura (${e.code ?? e.signal ?? 'erro'}).` });
    });
  });
}
