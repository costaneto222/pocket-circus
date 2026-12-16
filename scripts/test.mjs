// Roda uma suíte de testes: empacota os .test.ts com esbuild e chama o node --test.
// Uso: node scripts/test.mjs <unit|migration|e2e>
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const suite = process.argv[2] ?? 'unit';
const srcDir = join(root, 'tests', suite);
if (!existsSync(srcDir)) {
  console.error(`Suíte desconhecida: ${suite}`);
  process.exit(2);
}

const outDir = join(root, '.cache', 'tests', suite);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const entries = readdirSync(srcDir)
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => join(srcDir, f));
if (entries.length === 0) {
  console.error(`Nenhum teste em tests/${suite}`);
  process.exit(2);
}

await build({
  entryPoints: entries,
  outdir: outDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  sourcemap: 'inline',
  logLevel: 'warning',
});

const args = ['--test', '--test-reporter=spec'];
// Um app de verdade por vez, e nenhum teste fica esperando para sempre.
if (suite === 'e2e') args.push('--test-concurrency=1', '--test-timeout=180000');
args.push(...readdirSync(outDir).filter((f) => f.endsWith('.mjs')).map((f) => join(outDir, f)));

const res = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: process.env });
process.exit(res.status ?? 1);
