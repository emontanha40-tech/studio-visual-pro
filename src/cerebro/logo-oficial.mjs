// Logo oficial da Igreja Adventista: o dono envia o arquivo UMA vez; o motor nunca desenha nem altera o símbolo.
// A assinatura é o arquivo oficial com o nome da sede ou da igreja composto ao lado.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';

const ARQUIVO = 'logo-iasd.png';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const erro = (m, status = 400) => Object.assign(new Error(m), { status });

export async function temLogoOficial({ dir }) { return access(path.join(dir, ARQUIVO)).then(() => true, () => false); }
const arquivoDep = (dep) => { if (!/^[a-z-]{2,40}$/.test(dep)) throw erro('Departamento inválido.'); return `logo-dep-${dep}.png`; };
export async function temLogoDepartamento(dep, { dir }) { return access(path.join(dir, arquivoDep(dep))).then(() => true, () => false); }
export async function guardarLogoDepartamento(dep, buf, { dir }) {
  if (!buf?.length || !buf.subarray(0, 8).equals(PNG)) throw erro('Envie a logo do departamento em PNG.');
  if (buf.length > 5 * 1024 * 1024) throw erro('Logo acima de 5 MB.', 413);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, arquivoDep(dep)), buf);
}
export const lerLogoOficial = ({ dir }) => readFile(path.join(dir, ARQUIVO)).catch(() => null);

export async function guardarLogoOficial(buf, { dir }) {
  if (!buf?.length || !buf.subarray(0, 8).equals(PNG)) throw erro('Envie a logo oficial em PNG (de preferência branca, com fundo transparente).');
  if (buf.length > 5 * 1024 * 1024) throw erro('Logo acima de 5 MB.', 413);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, ARQUIVO), buf);
}

/** PNG transparente: logo oficial ao lado do nome (em branco, para os fundos escuros das artes). Devolve null sem logo cadastrada. */
export async function assinaturaOficial(nome, { dir }) {
  const logo = await lerLogoOficial({ dir });
  if (!logo) return null;
  if (!String(nome || '').trim()) return logo;
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ timeout: 15000, ...(process.env.SVP_CHROMIUM_PATH ? { executablePath: process.env.SVP_CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 800 } });
    const fonte = await readFile(new URL('../../assets/fonts/Inter-Variable.woff2', import.meta.url));
    await page.setContent(`<meta charset="utf-8"><style>@font-face{font-family:I;src:url(data:font/woff2;base64,${fonte.toString('base64')});font-weight:100 900}
      body{margin:0;background:transparent}#a{display:inline-flex;align-items:center;gap:36px;padding:8px}
      img{height:220px;max-width:640px;object-fit:contain}p{margin:0;color:#fff;font:700 78px/1.08 I;letter-spacing:-.01em;max-width:700px;text-wrap:balance;border-left:5px solid rgba(255,255,255,.7);padding-left:36px}</style>
      <div id="a"><img src="data:image/png;base64,${logo.toString('base64')}"><p></p></div>`);
    await page.evaluate(async (t) => { document.querySelector('p').textContent = t; await document.fonts.ready; await document.querySelector('img').decode(); }, String(nome).slice(0, 60));
    return await page.locator('#a').screenshot({ omitBackground: true });
  } finally { await browser.close(); }
}
