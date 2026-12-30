/**
 * Versão nova pelo app: o que o atualizador pede, o que ele recusa e a única coisa que ele roda.
 * Sem internet e sem rodar nada: a rede e o "rodar o instalador" destes testes são de mentira.
 */
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildManifest, manifestMatches, manifestSignedBy, manifestText as scriptText, publicKeysIn } from '../../scripts/lib/update-manifest.mjs';
import { assetUrl, fileSha256, latestVersion, reachable, signedBy, Updater, type Method, type Reply } from '../../src/main/updater';
import { installerName, manifestText, MANIFEST_MAX_BYTES, MANIFEST_NAME, parseManifest } from '../../src/shared/update';
import { UPDATE_KEYS } from '../../src/shared/update-key';

const LATEST = 'https://github.com/costaneto222/pocket-circus/releases/latest';
const TAG = 'https://github.com/costaneto222/pocket-circus/releases/tag/v';
const CDN = 'https://release-assets.githubusercontent.com/github-production-release-asset/1/';

/** Um par de chaves só do teste. A chave de verdade do projeto nunca aparece aqui. */
function testKeys(): { privateKeyPem: string; publicKey: string } {
  const pair = generateKeyPairSync('ed25519');
  return {
    privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    publicKey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  };
}

interface Answer {
  status: number;
  location?: string;
  body?: Uint8Array[];
  fail?: string;
}

/** Uma internet de mentira: responde só os endereços da tabela e anota tudo o que foi pedido. */
function fakeNet(routes: Record<string, Answer>): { calls: { method: Method; url: string }[]; send: (method: Method, url: string) => Promise<Reply> } {
  const calls: { method: Method; url: string }[] = [];
  const send = async (method: Method, url: string): Promise<Reply> => {
    calls.push({ method, url });
    const answer = routes[url];
    if (!answer) throw new Error(`sem rota: ${url}`);
    if (answer.fail) throw new Error(answer.fail);
    const body = (async function* () {
      for (const chunk of answer.body ?? []) yield chunk;
    })();
    return { status: answer.status, location: answer.location, body, close: () => {} };
  };
  return { calls, send };
}

function chunks(bytes: Uint8Array, size: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytes.subarray(i, i + size));
  return out;
}

/** As rotas de uma versão publicada: a ficha e o instalador, cada um com o redirecionamento do GitHub. */
function published(version: string, manifestBytes: Uint8Array, installer: Uint8Array): Record<string, Answer> {
  return {
    [assetUrl(version, MANIFEST_NAME)]: { status: 302, location: `${CDN}manifest?senha=temporaria` },
    [`${CDN}manifest?senha=temporaria`]: { status: 200, body: [manifestBytes] },
    [assetUrl(version, installerName(version))]: { status: 302, location: `${CDN}installer?senha=temporaria` },
    [`${CDN}installer?senha=temporaria`]: { status: 200, body: chunks(installer, 1000) },
  };
}

function json(value: unknown): Uint8Array {
  return Buffer.from(JSON.stringify(value), 'utf8');
}

function installerBytes(seed: number, size = 5321): Uint8Array {
  const bytes = Buffer.alloc(size);
  for (let i = 0; i < size; i++) bytes[i] = (i * 31 + seed) % 251;
  return bytes;
}

interface Bench {
  dir: string;
  updater: Updater;
  calls: { method: Method; url: string }[];
  launched: string[];
  log: () => string;
  files: () => string[];
}

function bench(routes: Record<string, Answer>, keys: readonly string[], version = '0.15.0'): Bench {
  const dir = mkdtempSync(join(tmpdir(), 'circo-update-'));
  const net = fakeNet(routes);
  const launched: string[] = [];
  const updater = new Updater({
    dir,
    version,
    head: () => 'REGISTRO DE TESTE',
    keys,
    send: net.send,
    launch: async (file) => {
      launched.push(file);
    },
  });
  return {
    dir,
    updater,
    calls: net.calls,
    launched,
    log: () => (existsSync(updater.logFile) ? readFileSync(updater.logFile, 'utf8') : ''),
    files: () => (existsSync(join(dir, 'update')) ? readdirSync(join(dir, 'update')) : []),
  };
}

test('só dois lugares, sempre por https: o repositório do projeto no GitHub e o endereço dos arquivos do GitHub', () => {
  for (const ok of [
    LATEST,
    `${TAG}0.16.0`,
    assetUrl('0.16.0', 'update.json'),
    'https://release-assets.githubusercontent.com/github-production-release-asset/1/2?x=1',
    'https://objects.githubusercontent.com/a/b',
  ]) {
    assert.equal(reachable(ok), ok, ok);
  }
  for (const bad of [
    undefined,
    '',
    '/costaneto222/pocket-circus/releases/latest',
    'http://github.com/costaneto222/pocket-circus/releases/latest',
    'https://github.com/outro/repositorio/releases/latest',
    'https://github.com/costaneto222/pocket-circus-falso/releases/latest',
    'https://github.com/costaneto222/pocket-circus/../../outro/x',
    'https://github.com.exemplo.com/costaneto222/pocket-circus/releases/latest',
    'https://gist.github.com/costaneto222/pocket-circus/x',
    'https://github.com:8443/costaneto222/pocket-circus/releases/latest',
    'https://alguem@github.com/costaneto222/pocket-circus/releases/latest',
    'https://falsogithubusercontent.com/a',
    'https://githubusercontent.com.exemplo.com/a',
    'https://exemplo.com/a',
    'file:///C:/Windows/notepad.exe',
    'ws://release-assets.githubusercontent.com/a',
  ]) {
    assert.equal(reachable(bad), undefined, String(bad));
  }
});

test('da resposta da página "versão mais nova" sai só o número da versão', () => {
  assert.equal(latestVersion(`${TAG}0.16.0`), '0.16.0');
  assert.equal(latestVersion(`${TAG}12.0.3`), '12.0.3');
  for (const bad of [undefined, '', 'https://github.com/costaneto222/pocket-circus/releases', `${TAG}0.16`, `${TAG}0.16.0-beta`, `${TAG}0.16.0/x`, `${TAG}../../x`, 'https://exemplo.com/releases/tag/v9.9.9']) {
    assert.equal(latestVersion(bad), undefined, String(bad));
  }
});

test('conferir: um pedido só, sem corpo, à página fixa do projeto; diz se há versão mais nova, igual ou se não deu para saber', async () => {
  const newer = bench({ [LATEST]: { status: 302, location: `${TAG}0.16.0` } }, []);
  assert.deepEqual(await newer.updater.check(), { state: 'newer', version: '0.16.0' });
  assert.deepEqual(newer.calls, [{ method: 'HEAD', url: LATEST }]);
  // O pedido e a resposta ficam no registro, com a explicação no alto.
  const log = newer.log();
  assert.match(log, /REGISTRO DE TESTE/);
  assert.match(log, /\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {2}HEAD https:\/\/github\.com\/costaneto222\/pocket-circus\/releases\/latest\n/);
  assert.match(log, / {4}-> 302 https:\/\/github\.com\/costaneto222\/pocket-circus\/releases\/tag\/v0\.16\.0\n/);
  rmSync(newer.dir, { recursive: true, force: true });

  const same = bench({ [LATEST]: { status: 302, location: `${TAG}0.15.0` } }, []);
  assert.deepEqual(await same.updater.check(), { state: 'current' });
  rmSync(same.dir, { recursive: true, force: true });

  // Versão instalada mais nova que a publicada (montagem de teste): nada a oferecer.
  const ahead = bench({ [LATEST]: { status: 302, location: `${TAG}0.14.0` } }, []);
  assert.deepEqual(await ahead.updater.check(), { state: 'current' });
  rmSync(ahead.dir, { recursive: true, force: true });

  for (const answer of [
    { status: 0, fail: 'getaddrinfo ENOTFOUND github.com' },
    { status: 200 },
    { status: 302, location: 'https://github.com/costaneto222/pocket-circus/releases' },
    { status: 302, location: 'https://exemplo.com/releases/tag/v9.9.9' },
    { status: 404 },
  ]) {
    const b = bench({ [LATEST]: answer }, []);
    assert.deepEqual(await b.updater.check(), { state: 'unknown' }, JSON.stringify(answer));
    assert.equal(b.calls.length, 1);
    rmSync(b.dir, { recursive: true, force: true });
  }
  const offline = bench({ [LATEST]: { status: 0, fail: 'timeout' } }, []);
  await offline.updater.check();
  assert.match(offline.log(), / {4}-> error: timeout\n/);
  rmSync(offline.dir, { recursive: true, force: true });
});

test('sem conseguir anotar no registro, o pedido não sai', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'circo-update-'));
  // No lugar da pasta de dados há um arquivo: o registro não tem onde ser gravado.
  const blocked = join(dir, 'ocupado');
  writeFileSync(blocked, 'x');
  const net = fakeNet({ [LATEST]: { status: 302, location: `${TAG}0.16.0` } });
  const updater = new Updater({ dir: join(blocked, 'dados'), version: '0.15.0', head: () => '', keys: [], send: net.send, launch: async () => {} });
  assert.deepEqual(await updater.check(), { state: 'unknown' });
  assert.deepEqual(net.calls, [], 'nenhum pedido foi feito');
  rmSync(dir, { recursive: true, force: true });
});

test('atualizar: baixa a ficha e o instalador, confere assinatura, versão, tamanho e soma, e roda só esse instalador', async () => {
  const keys = testKeys();
  const installer = installerBytes(7);
  const manifest = buildManifest({ version: '0.16.0', file: installerName('0.16.0'), bytes: installer, privateKeyPem: keys.privateKeyPem });
  const b = bench(published('0.16.0', json(manifest), installer), [keys.publicKey]);

  const seen: number[] = [];
  await b.updater.download('0.16.0', (percent) => seen.push(percent));
  assert.equal(seen.at(-1), 100);
  assert.deepEqual([...seen].sort((x, y) => x - y), seen, 'o andamento só cresce');
  assert.deepEqual(b.launched, [], 'baixar não roda nada');
  assert.deepEqual(b.files(), [installerName('0.16.0')]);

  await b.updater.install();
  assert.equal(b.launched.length, 1);
  const ran = b.launched[0]!;
  assert.equal(ran, join(b.dir, 'update', installerName('0.16.0')));
  assert.equal(fileSha256(ran), createHash('sha256').update(installer).digest('hex'), 'o que rodou é o instalador assinado');

  // Só pedidos GET, só aos endereços do projeto e aos do GitHub para onde ele redireciona.
  assert.deepEqual(
    b.calls.map((c) => `${c.method} ${c.url.split('?')[0]}`),
    [
      `GET ${assetUrl('0.16.0', MANIFEST_NAME)}`,
      `GET ${CDN}manifest`,
      `GET ${assetUrl('0.16.0', installerName('0.16.0'))}`,
      `GET ${CDN}installer`,
    ],
  );
  // O registro conta a história inteira, sem a senha temporária do endereço dos arquivos.
  const log = b.log();
  assert.equal(log.match(/ {2}GET /g)?.length, 4);
  assert.doesNotMatch(log, /senha/);
  assert.match(log, /update 0\.16\.0: installer checked \(5321 bytes, sha256 [0-9a-f]{64}, signature ok\)/);
  assert.match(log, /update 0\.16\.0: starting the installer/);

  // Um instalador conferido roda uma vez só.
  await assert.rejects(b.updater.install(), /nenhum instalador conferido/);
  assert.equal(b.launched.length, 1);
  rmSync(b.dir, { recursive: true, force: true });
});

test('recusa: ficha assinada com outra chave, ficha de outra versão, ficha mexida ou ficha que não é ficha', async () => {
  const keys = testKeys();
  const stranger = testKeys();
  const installer = installerBytes(3);
  const file = installerName('0.16.0');

  const cases: [string, Uint8Array][] = [
    ['assinada com outra chave', json(buildManifest({ version: '0.16.0', file, bytes: installer, privateKeyPem: stranger.privateKeyPem }))],
    // Ficha verdadeira de uma versão antiga, servida como se fosse da nova: não passa (a versão entra na assinatura).
    ['ficha de outra versão', json(buildManifest({ version: '0.15.5', file: installerName('0.15.5'), bytes: installer, privateKeyPem: keys.privateKeyPem }))],
    ['versão trocada depois de assinar', json({ ...buildManifest({ version: '0.15.5', file: installerName('0.15.5'), bytes: installer, privateKeyPem: keys.privateKeyPem }), version: '0.16.0', file })],
    ['soma trocada depois de assinar', json({ ...buildManifest({ version: '0.16.0', file, bytes: installer, privateKeyPem: keys.privateKeyPem }), sha256: 'a'.repeat(64) })],
    ['não é JSON', Buffer.from('<html>404</html>')],
    ['grande demais', Buffer.alloc(MANIFEST_MAX_BYTES + 1, 0x20)],
  ];
  for (const [name, manifestBytes] of cases) {
    const b = bench(published('0.16.0', manifestBytes, installer), [keys.publicKey]);
    await assert.rejects(b.updater.download('0.16.0', () => {}), /recusada|ficha maior/, name);
    await assert.rejects(b.updater.install(), /nenhum instalador conferido/, name);
    assert.deepEqual(b.launched, [], name);
    assert.deepEqual(b.files(), [], `${name}: nada fica no disco`);
    assert.ok(!b.calls.some((c) => c.url.includes('installer')), `${name}: o instalador nem é pedido`);
    rmSync(b.dir, { recursive: true, force: true });
  }
});

test('recusa: instalador diferente do assinado (bytes trocados, maior ou cortado)', async () => {
  const keys = testKeys();
  const installer = installerBytes(5);
  const manifest = json(buildManifest({ version: '0.16.0', file: installerName('0.16.0'), bytes: installer, privateKeyPem: keys.privateKeyPem }));
  const swapped = Buffer.from(installer);
  swapped[100] = (swapped[100]! + 1) % 256;
  const cases: [string, Uint8Array][] = [
    ['um byte trocado', swapped],
    ['maior', Buffer.concat([installer, Buffer.from([1])])],
    ['cortado', installer.subarray(0, installer.length - 1)],
    ['vazio', new Uint8Array()],
  ];
  for (const [name, served] of cases) {
    const b = bench(published('0.16.0', manifest, served), [keys.publicKey]);
    await assert.rejects(b.updater.download('0.16.0', () => {}), /recusada/, name);
    await assert.rejects(b.updater.install(), /nenhum instalador conferido/, name);
    assert.deepEqual(b.launched, [], name);
    assert.deepEqual(b.files(), [], `${name}: o arquivo baixado é apagado`);
    assert.match(b.log(), /update 0\.16\.0: refused, download failed/, name);
    rmSync(b.dir, { recursive: true, force: true });
  }
});

test('recusa: redirecionamento para fora do GitHub (o endereço de fora nunca é chamado), resposta estranha e versão que não é mais nova', async () => {
  const keys = testKeys();
  const installer = installerBytes(9);
  const manifest = json(buildManifest({ version: '0.16.0', file: installerName('0.16.0'), bytes: installer, privateKeyPem: keys.privateKeyPem }));

  const away = bench(
    {
      ...published('0.16.0', manifest, installer),
      [assetUrl('0.16.0', installerName('0.16.0'))]: { status: 302, location: 'https://exemplo.com/instalador.exe' },
      'https://exemplo.com/instalador.exe': { status: 200, body: [installer] },
    },
    [keys.publicKey],
  );
  await assert.rejects(away.updater.download('0.16.0', () => {}), /endereço fora da lista/);
  assert.ok(!away.calls.some((c) => c.url.includes('exemplo.com')), 'o endereço de fora não foi chamado');
  assert.match(away.log(), /GET https:\/\/exemplo\.com\/instalador\.exe {2}-> refused: not a project address/);
  assert.deepEqual(away.launched, []);
  rmSync(away.dir, { recursive: true, force: true });

  // Redirecionamento sem https, ou que nunca acaba.
  const plain = bench({ [assetUrl('0.16.0', MANIFEST_NAME)]: { status: 302, location: 'http://release-assets.githubusercontent.com/x' } }, [keys.publicKey]);
  await assert.rejects(plain.updater.download('0.16.0', () => {}), /endereço fora da lista/);
  assert.equal(plain.calls.length, 1);
  rmSync(plain.dir, { recursive: true, force: true });
  const loop = bench({ [assetUrl('0.16.0', MANIFEST_NAME)]: { status: 302, location: assetUrl('0.16.0', MANIFEST_NAME) } }, [keys.publicKey]);
  await assert.rejects(loop.updater.download('0.16.0', () => {}), /redirecionamentos demais/);
  assert.ok(loop.calls.length <= 6);
  rmSync(loop.dir, { recursive: true, force: true });

  const missing = bench({ [assetUrl('0.16.0', MANIFEST_NAME)]: { status: 404 } }, [keys.publicKey]);
  await assert.rejects(missing.updater.download('0.16.0', () => {}), /resposta 404/);
  rmSync(missing.dir, { recursive: true, force: true });

  // Versão igual, mais velha ou ilegível: nem pede nada.
  for (const version of ['0.15.0', '0.14.9', '0.16', 'latest', '../../x']) {
    const b = bench(published('0.16.0', manifest, installer), [keys.publicKey]);
    await assert.rejects(b.updater.download(version, () => {}), /não é mais nova/, version);
    assert.deepEqual(b.calls, [], version);
    rmSync(b.dir, { recursive: true, force: true });
  }
});

test('o arquivo é conferido de novo no disco na hora de rodar: se mudou, não roda', async () => {
  const keys = testKeys();
  const installer = installerBytes(11);
  const manifest = buildManifest({ version: '0.16.0', file: installerName('0.16.0'), bytes: installer, privateKeyPem: keys.privateKeyPem });
  const b = bench(published('0.16.0', json(manifest), installer), [keys.publicKey]);
  await b.updater.download('0.16.0', () => {});
  writeFileSync(join(b.dir, 'update', installerName('0.16.0')), 'outro programa');
  await assert.rejects(b.updater.install(), /recusada/);
  assert.deepEqual(b.launched, []);
  assert.match(b.log(), /update 0\.16\.0: refused, the file changed on disk/);
  rmSync(b.dir, { recursive: true, force: true });
});

test('a faxina apaga só instaladores que o próprio atualizador baixou', () => {
  const b = bench({}, []);
  b.updater.touchLog();
  assert.match(b.log(), /REGISTRO DE TESTE/, 'o registro existe mesmo antes do primeiro pedido');
  // Sem a pasta dos instaladores (nunca houve download), a faxina não quebra.
  b.updater.tidy();
  const folder = join(b.dir, 'update');
  mkdirSync(folder, { recursive: true });
  for (const name of ['Pocket-Circus-Setup-0.16.0.exe', 'Pocket-Circus-Setup-0.17.0.exe.part', 'anotacoes.txt', 'Outro-Setup-1.0.0.exe']) writeFileSync(join(folder, name), 'x');
  b.updater.tidy();
  assert.deepEqual(readdirSync(folder).sort(), ['Outro-Setup-1.0.0.exe', 'anotacoes.txt']);
  assert.ok(existsSync(join(b.dir, 'update-log.txt')), 'o registro fica');
  rmSync(b.dir, { recursive: true, force: true });
});

test('a ficha: formato exato; o script que assina e o app falam do mesmo texto', () => {
  const keys = testKeys();
  const installer = installerBytes(1);
  const manifest = buildManifest({ version: '1.2.3', file: installerName('1.2.3'), bytes: installer, privateKeyPem: keys.privateKeyPem });
  assert.deepEqual(parseManifest(JSON.stringify(manifest)), manifest);
  assert.equal(scriptText(manifest), manifestText(manifest));
  assert.equal(manifestText(manifest), `pocket-circus-update\nv1\n1.2.3\nPocket-Circus-Setup-1.2.3.exe\n${installer.length}\n${manifest.sha256}\n`);
  // O app e o script conferem a mesma assinatura.
  assert.equal(signedBy(manifest, [keys.publicKey]), true);
  assert.equal(manifestSignedBy(manifest, [keys.publicKey]), true);
  assert.equal(manifestMatches(manifest, installer), true);
  assert.equal(signedBy(manifest, [testKeys().publicKey]), false);
  assert.equal(signedBy(manifest, []), false);
  assert.equal(signedBy(manifest, ['lixo', keys.publicKey]), true, 'uma chave ilegível na lista não derruba as outras');
  assert.equal(signedBy({ ...manifest, size: manifest.size + 1 }, [keys.publicKey]), false);

  for (const bad of [
    '',
    'null',
    '[]',
    JSON.stringify({ ...manifest, v: 2 }),
    JSON.stringify({ ...manifest, version: '1.2' }),
    JSON.stringify({ ...manifest, file: 'outro.exe' }),
    JSON.stringify({ ...manifest, file: '../Pocket-Circus-Setup-1.2.3.exe' }),
    JSON.stringify({ ...manifest, size: 0 }),
    JSON.stringify({ ...manifest, size: 1.5 }),
    JSON.stringify({ ...manifest, size: 10 ** 12 }),
    JSON.stringify({ ...manifest, sha256: manifest.sha256.toUpperCase() }),
    JSON.stringify({ ...manifest, sha256: manifest.sha256.slice(1) }),
    JSON.stringify({ ...manifest, signature: 'curta' }),
    JSON.stringify({ ...manifest, signature: undefined }),
  ]) {
    assert.equal(parseManifest(bad), undefined, bad.slice(0, 60));
  }
});

test('a chave pública que vai no app é uma chave ed25519 de verdade, e o script de assinatura lê a mesma', () => {
  assert.ok(UPDATE_KEYS.length >= 1);
  for (const key of UPDATE_KEYS) {
    const der = Buffer.from(key, 'base64');
    assert.equal(der.length, 44, 'SPKI de ed25519 tem 44 bytes');
    assert.equal(der.subarray(0, 12).toString('hex'), '302a300506032b6570032100');
  }
  const source = readFileSync(join(process.cwd(), 'src', 'shared', 'update-key.ts'), 'utf8');
  assert.deepEqual(publicKeysIn(source), [...UPDATE_KEYS]);
  // Chave privada nunca vai para o código.
  assert.doesNotMatch(source, /PRIVATE KEY/);
});
