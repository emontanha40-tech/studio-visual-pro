// Empacota o motor do Gerador de Slides PRO (src/slides-pro) para rodar no navegador, como artefato do Claude.
// Uso (na raiz do repositório):
//   npm i --no-save esbuild@0.24.0 pdfjs-dist@3.11.174
//   node tools/slides-pro-artifact/build.mjs
// Saída em output/slides-pro-artifact/ (fora do Git): publique essa pasta inteira como artefato,
// com as capacidades "sample" (IA) e "downloads" (baixar o PPTX). Ver docs/SLIDES-PRO-ARTEFATO.md.
import { build } from 'esbuild';
import { readFile, mkdir, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const AQUI = fileURLToPath(new URL('./', import.meta.url));
const SAIDA = path.join(REPO, 'output/slides-pro-artifact');

// O motor é o mesmo do servidor; só as dependências do Node são trocadas por equivalentes do navegador.
const shims = {
  'node:module': `import P from 'pptxgenjs'; import J from 'jszip'; export const createRequire = () => (n) => (n === 'pptxgenjs' ? P : J);`,
  'node:fs': `export const readFileSync = (f) => ({ toString() { const v = globalThis.__ARQ[f]; if (v == null) throw new Error('arquivo não carregado: ' + f); return v; } }); export default { readFileSync };`,
  'node:url': `export const fileURLToPath = () => 'assets/';`,
  'node:fs/promises': `export const readFile = async () => globalThis.__REGRAS; export default { readFile };`,
  'node:https': `export default {};`,
};

await mkdir(SAIDA, { recursive: true });
await build({
  entryPoints: [path.join(AQUI, 'src/entry.mjs')], bundle: true, format: 'esm', minify: true, target: 'es2020',
  outfile: path.join(SAIDA, 'motor.js'), loader: { '.md': 'text' }, nodePaths: [path.join(REPO, 'node_modules')],
  define: { 'process.env': '{}' }, legalComments: 'eof',
  plugins: [{
    name: 'shims',
    setup(b) {
      b.onResolve({ filter: /^node:/ }, (a) => ({ path: a.path, namespace: 'shim' }));
      b.onLoad({ filter: /.*/, namespace: 'shim' }, (a) => ({ contents: shims[a.path] || 'export default {}', resolveDir: REPO }));
      b.onLoad({ filter: /slides-pro[\\/](pptx|timing)\.mjs$/ }, async (a) => ({
        contents: (await readFile(a.path, 'utf8'))
          .replaceAll("'nodebuffer'", "'uint8array'")
          .replace('cur.addImage({ ...o, objectName: name })', "cur.addImage({ altText: 'imagem', ...o, objectName: name })"),
        loader: 'js',
      }));
    },
  }],
});
await cp(path.join(AQUI, 'index.html'), path.join(SAIDA, 'index.html'));
for (const f of ['pdf.min.js', 'pdf.worker.min.js']) await cp(path.join(REPO, 'node_modules/pdfjs-dist/build', f), path.join(SAIDA, f));
const ASSETS = path.join(REPO, 'assets/slides-pro');
await mkdir(path.join(SAIDA, 'assets'), { recursive: true });
for (const f of ['iphone.png', 'bloom.png', 'LICENCA-ICONES.txt']) await cp(path.join(ASSETS, f), path.join(SAIDA, 'assets', f));
await cp(path.join(ASSETS, 'icones'), path.join(SAIDA, 'assets/icones'), { recursive: true });
console.log('Artefato pronto em', SAIDA);
