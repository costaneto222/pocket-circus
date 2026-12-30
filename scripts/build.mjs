// Monta dist/: processo principal, preload e página, tudo empacotado em arquivos únicos.
// O app final não tem dependência de execução: só o que está em dist/.
import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { officialBuild } from './lib/build-origin.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'renderer', 'fonts'), { recursive: true });

// O dia da montagem vai dentro do app: é dele que sai o aviso "pode haver versão nova" (src/shared/update.ts).
// CIRCO_BUILT_ON ("AAAA-MM-DD") fixa outro dia.
const two = (n) => String(n).padStart(2, '0');
const now = new Date();
const builtOn = process.env.CIRCO_BUILT_ON ?? `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
if (!/^\d{4}-\d{2}-\d{2}$/.test(builtOn)) throw new Error(`CIRCO_BUILT_ON inválido: ${builtOn} (use AAAA-MM-DD)`);

// Oficial ou de teste: a montagem do GitHub a partir da etiqueta da versão é a oficial (scripts/lib/build-origin.mjs).
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const official = officialBuild(process.env, version);

const common = { bundle: true, logLevel: 'warning', legalComments: 'none', absWorkingDir: root };
const node = { ...common, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] };

await Promise.all([
  build({ ...node, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js', define: { __BUILT_ON__: JSON.stringify(builtOn), __OFFICIAL__: JSON.stringify(official) } }),
  build({ ...node, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload.js' }),
  build({
    ...common,
    entryPoints: ['src/renderer/app.ts'],
    outfile: 'dist/renderer/app.js',
    platform: 'browser',
    format: 'iife',
    target: 'chrome130',
  }),
]);

for (const file of ['index.html', 'styles.css']) {
  copyFileSync(join(root, 'src', 'renderer', file), join(out, 'renderer', file));
}

// Fontes locais (licença SIL OFL): o app não busca nada na internet.
const fonts = [
  ['@fontsource/rye', 'rye-latin-400-normal.woff2'],
  ['@fontsource/inter', 'inter-latin-400-normal.woff2'],
  ['@fontsource/inter', 'inter-latin-600-normal.woff2'],
  ['@fontsource/inter', 'inter-latin-800-normal.woff2'],
  // Cirílico (russo). A Rye não tem: em russo os títulos usam a Inter.
  ['@fontsource/inter', 'inter-cyrillic-400-normal.woff2'],
  ['@fontsource/inter', 'inter-cyrillic-600-normal.woff2'],
  ['@fontsource/inter', 'inter-cyrillic-800-normal.woff2'],
];
for (const [pkg, file] of fonts) {
  copyFileSync(join(root, 'node_modules', pkg, 'files', file), join(out, 'renderer', 'fonts', file));
}
for (const pkg of ['@fontsource/rye', '@fontsource/inter']) {
  copyFileSync(
    join(root, 'node_modules', pkg, 'LICENSE'),
    join(out, 'renderer', 'fonts', `LICENSE-${pkg.split('/')[1]}.txt`),
  );
}

cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true });
console.log('dist/ pronto');
