import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chooseDataDir } from '../../src/main/data-dir';

const APPDATA = join('C:', 'Users', 'alguem', 'AppData', 'Roaming');
const NEW = join(APPDATA, 'Pocket Circus');
const OLD = join(APPDATA, 'Circo de Bolso');
const has = (...dirs: string[]) => (p: string) => dirs.includes(p);

test('instalação nova usa a pasta Pocket Circus', () => {
  assert.equal(chooseDataDir(APPDATA, has()), NEW);
});

test('quem já usava o Circo de Bolso continua na pasta antiga (nada é movido)', () => {
  assert.equal(chooseDataDir(APPDATA, has(OLD)), OLD);
});

test('se as duas existem, vale a nova', () => {
  assert.equal(chooseDataDir(APPDATA, has(OLD, NEW)), NEW);
  assert.equal(chooseDataDir(APPDATA, has(NEW)), NEW);
});
