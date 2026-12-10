// Foto vazada: recorta as pessoas do fundo com uma ferramenta LOCAL (rembg em Python). Nenhuma foto sai da máquina.
// Configuração: SVP_RECORTE_PY = Python com `rembg` instalado (venv fora do repositório). Sem isso, o kit usa a disposição Moldura.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../../scripts/svp-recorte.py', import.meta.url));

function dimensoesPng(b) { return b.length > 24 && b.toString('latin1', 1, 4) === 'PNG' ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null; }

/** @returns {Promise<{png:Buffer,w:number,h:number}|{erro:string}>} */
export async function recortarPessoas(bytes, { env = process.env, timeoutMs = 240000 } = {}) {
  const py = env.SVP_RECORTE_PY;
  if (!py) return { erro: 'Recorte indisponível: defina SVP_RECORTE_PY (Python com rembg).' };
  const dir = await mkdtemp(path.join(tmpdir(), 'svp-recorte-'));
  try {
    const ent = path.join(dir, 'in.img'), sai = path.join(dir, 'out.png');
    await writeFile(ent, bytes);
    await new Promise((ok, falha) => execFile(py, [SCRIPT, ent, sai], { timeout: timeoutMs, env: { PATH: env.PATH, HOME: env.HOME, LANG: 'C.UTF-8' } }, (e, _o, se) => (e ? falha(new Error(String(se || e.message).split('\n').filter(Boolean).pop() || 'falha')) : ok())));
    const png = await readFile(sai), d = dimensoesPng(png);
    return d ? { png, ...d } : { erro: 'Recorte inválido.' };
  } catch (e) { return { erro: `Recorte falhou: ${String(e.message).slice(0, 160)}` }; }
  finally { await rm(dir, { recursive: true, force: true }); }
}
