// Trava das regras de design (docs/REGRAS-DESIGN-SVP.md). Se falhar, a interface voltou a ficar genérica: corrija, não relaxe o teste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICONES } from '../public/icones.mjs';

const raiz = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const EMOJI = /(?![©®™])\p{Extended_Pictographic}/u;
const telas = async (dir) => (await readdir(raiz(dir))).filter((f) => /\.(html|mjs|css)$/.test(f)).map((f) => path.join(dir, f));

test('nenhum emoji na interface do SVP nem na página do cliente', async () => {
  for (const f of [...await telas('public'), ...await telas('portal')]) {
    const linha = (await readFile(raiz(f), 'utf8')).split('\n').findIndex((l) => EMOJI.test(l));
    assert.equal(linha, -1, `emoji em ${f}:${linha + 1}`);
  }
});

test('menu usa só ícones próprios e a tela de criação não oferece cartões de estilo', async () => {
  const shell = await readFile(raiz('public/shell.mjs'), 'utf8');
  const usados = [...shell.matchAll(/^\s*(?:const CRIAR = )?\['([a-z]+)', '/gm)].map((m) => m[1]);
  assert.ok(usados.length >= 10, 'menu lido');
  for (const nome of usados) assert.ok(ICONES[nome], `ícone inexistente: ${nome}`);
  const criar = await readFile(raiz('public/slides-pro.html'), 'utf8');
  assert.doesNotMatch(criar, /sp-presets|sp-k-estilo/);
});
