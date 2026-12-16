import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { JsonFile, loadJson, writeJsonAtomic } from '../../src/main/json-store';

interface Doc {
  n: number;
}

const sanitize = (raw: unknown): Doc =>
  typeof raw === 'object' && raw !== null && typeof (raw as Doc).n === 'number' ? { n: (raw as Doc).n } : { n: 0 };

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'circo-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('primeira execução: sem arquivo, devolve o padrão e não cria nada', (t) => {
  const dir = tempDir(t);
  const loaded = loadJson(join(dir, 'state.json'), sanitize);
  assert.deepEqual(loaded, { value: { n: 0 }, source: 'ok' });
  assert.deepEqual(readdirSync(dir), []);
});

test('grava e lê de volta, criando a pasta se preciso e sem deixar temporário', (t) => {
  const dir = tempDir(t);
  const file = join(dir, 'sub', 'state.json');
  writeJsonAtomic(file, { n: 7 });
  assert.deepEqual(loadJson(file, sanitize), { value: { n: 7 }, source: 'ok' });
  assert.deepEqual(readdirSync(join(dir, 'sub')), ['state.json']);
});

test('a versão anterior fica guardada como .bak', (t) => {
  const file = join(tempDir(t), 'state.json');
  writeJsonAtomic(file, { n: 1 });
  writeJsonAtomic(file, { n: 2 });
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { n: 2 });
  assert.deepEqual(JSON.parse(readFileSync(file + '.bak', 'utf8')), { n: 1 });
});

test('arquivo corrompido: recupera do .bak', (t) => {
  const file = join(tempDir(t), 'state.json');
  writeJsonAtomic(file, { n: 1 });
  writeJsonAtomic(file, { n: 2 });
  writeFileSync(file, '{"n": 2, lixo');
  assert.deepEqual(loadJson(file, sanitize), { value: { n: 1 }, source: 'backup' });
});

test('arquivo corrompido sem .bak: volta ao padrão e guarda uma cópia .corrupt', (t) => {
  const file = join(tempDir(t), 'state.json');
  writeFileSync(file, 'isto não é json');
  assert.deepEqual(loadJson(file, sanitize), { value: { n: 0 }, source: 'reset' });
  assert.equal(readFileSync(file + '.corrupt', 'utf8'), 'isto não é json');
});

test('um arquivo corrompido nunca substitui um .bak bom', (t) => {
  const file = join(tempDir(t), 'state.json');
  writeJsonAtomic(file, { n: 1 });
  writeJsonAtomic(file, { n: 2 });
  writeFileSync(file, '');
  writeJsonAtomic(file, { n: 3 });
  assert.deepEqual(JSON.parse(readFileSync(file + '.bak', 'utf8')), { n: 1 });
  assert.deepEqual(loadJson(file, sanitize), { value: { n: 3 }, source: 'ok' });
});

test('gravação adiada: várias mudanças seguidas viram uma gravação só, com o último valor', async (t) => {
  const file = join(tempDir(t), 'state.json');
  const store = new JsonFile<Doc>(file, 30);
  store.save({ n: 1 });
  store.save({ n: 2 });
  store.save({ n: 3 });
  assert.equal(existsSync(file), false, 'ainda não gravou');
  await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { n: 3 });
  assert.equal(existsSync(file + '.bak'), false, 'foi uma gravação só');
});

test('flush grava na hora (usado ao sair) e não repete depois', async (t) => {
  const file = join(tempDir(t), 'state.json');
  const store = new JsonFile<Doc>(file, 10_000);
  store.save({ n: 9 });
  store.flush();
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { n: 9 });
  store.flush();
  assert.equal(existsSync(file + '.bak'), false);
});

test('erro de gravação não derruba o app: vai para o aviso de erro', (t) => {
  const dir = tempDir(t);
  // Um arquivo no lugar onde deveria haver uma pasta torna a gravação impossível.
  writeFileSync(join(dir, 'bloqueio'), 'x');
  const errors: unknown[] = [];
  const store = new JsonFile<Doc>(join(dir, 'bloqueio', 'state.json'), 10, (err) => errors.push(err));
  store.save({ n: 1 });
  assert.doesNotThrow(() => store.flush());
  assert.equal(errors.length, 1);
});
