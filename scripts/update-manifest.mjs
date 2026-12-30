// Assina ou confere a ficha de uma versão (update.json), que acompanha o instalador na página de versões.
//
//   node scripts/update-manifest.mjs sign <instalador.exe> <versão>
//     Usado pela montagem da versão (.github/workflows/release.yml). Lê a chave privada da variável
//     UPDATE_SIGNING_KEY (segredo do repositório; nunca é mostrada nem gravada), escreve update.json ao lado do
//     instalador e confere a assinatura com a chave pública que vai dentro do app. Se não bater, falha.
//
//   node scripts/update-manifest.mjs verify <instalador.exe> <update.json>
//     Para qualquer pessoa conferir à mão: a ficha foi assinada pelo projeto e o instalador é o da ficha.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, manifestMatches, manifestSignedBy, publicKeysIn } from './lib/update-manifest.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const keys = publicKeysIn(readFileSync(join(root, 'src', 'shared', 'update-key.ts'), 'utf8'));
const [command, installer, extra] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (keys.length === 0) fail('Nenhuma chave pública em src/shared/update-key.ts.');

if (command === 'sign') {
  const version = extra;
  if (!installer || !/^\d+\.\d+\.\d+$/.test(version ?? '')) fail('Uso: node scripts/update-manifest.mjs sign <instalador.exe> <versão>');
  const file = basename(installer);
  if (file !== `Pocket-Circus-Setup-${version}.exe`) fail(`O instalador da versão ${version} tem de se chamar Pocket-Circus-Setup-${version}.exe (veio ${file}).`);
  const privateKeyPem = process.env.UPDATE_SIGNING_KEY;
  if (!privateKeyPem) fail('Falta a chave de assinatura (segredo UPDATE_SIGNING_KEY do repositório).');
  const bytes = readFileSync(installer);
  const manifest = buildManifest({ version, file, bytes, privateKeyPem });
  if (!manifestSignedBy(manifest, keys)) fail('A assinatura não confere com a chave pública do app (src/shared/update-key.ts): o segredo é de outra chave.');
  const out = join(dirname(installer), 'update.json');
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${out}: versão ${manifest.version}, ${manifest.size} bytes, sha256 ${manifest.sha256}, assinatura conferida`);
} else if (command === 'verify') {
  if (!installer || !extra) fail('Uso: node scripts/update-manifest.mjs verify <instalador.exe> <update.json>');
  const manifest = JSON.parse(readFileSync(extra, 'utf8'));
  if (!manifestSignedBy(manifest, keys)) fail('RECUSADO: a ficha não foi assinada com a chave do projeto.');
  if (manifest.file !== basename(installer)) fail(`RECUSADO: a ficha é de ${manifest.file}.`);
  if (!manifestMatches(manifest, readFileSync(installer))) fail('RECUSADO: o instalador não é o da ficha (tamanho ou soma diferente).');
  console.log(`OK: ${manifest.file} (versão ${manifest.version}) é o instalador que o projeto assinou.`);
} else {
  fail('Uso: node scripts/update-manifest.mjs sign <instalador.exe> <versão> | verify <instalador.exe> <update.json>');
}
