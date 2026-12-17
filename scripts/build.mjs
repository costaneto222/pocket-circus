// Monta dist/: processo principal, preload e página, tudo empacotado em arquivos únicos.
// O app final não tem dependência de execução: só o que está em dist/.
import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'renderer', 'fonts'), { recursive: true });

const common = { bundle: true, logLevel: 'warning', legalComments: 'none', absWorkingDir: root };
const node = { ...common, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] };

await Promise.all([
  build({ ...node, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js' }),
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
