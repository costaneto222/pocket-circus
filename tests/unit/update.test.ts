/** Aviso de versão nova, sem internet: quando aparece, quando volta depois do "Depois". */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysBetween, isDay, localDay, UPDATE_EVERY_DAYS, updateDue } from '../../src/shared/update';

test('o aviso volta a cada 3 a 5 dias (pedido do Costa)', () => {
  assert.ok(UPDATE_EVERY_DAYS >= 3 && UPDATE_EVERY_DAYS <= 5);
});

test('dia válido é "AAAA-MM-DD" que existe no calendário', () => {
  assert.equal(isDay('2026-12-17'), true);
  assert.equal(isDay('2024-02-29'), true);
  for (const bad of ['2026-02-30', '2026-13-01', '17/12/2026', '2026-1-7', '', null, 20261217, undefined]) assert.equal(isDay(bad), false, String(bad));
});

test('conta os dias pelo calendário, passando de mês e de ano', () => {
  assert.equal(daysBetween('2026-12-17', '2026-12-21'), 4);
  assert.equal(daysBetween('2026-12-30', '2027-01-03'), 4);
  assert.equal(daysBetween('2026-12-21', '2026-12-17'), -4);
  assert.equal(localDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('versão com menos de 4 dias: sem aviso; com 4 ou mais: aviso', () => {
  assert.equal(updateDue('2026-12-17', '2026-12-17'), false);
  assert.equal(updateDue('2026-12-17', '2026-12-20'), false);
  assert.equal(updateDue('2026-12-17', '2026-12-21'), true);
  assert.equal(updateDue('2026-12-17', '2027-03-01'), true);
});

test('"Depois" esconde por 4 dias; data estranha não trava o aviso nem o mostra cedo', () => {
  assert.equal(updateDue('2026-12-01', '2026-12-10', '2026-12-10'), false);
  assert.equal(updateDue('2026-12-01', '2026-12-13', '2026-12-10'), false);
  assert.equal(updateDue('2026-12-01', '2026-12-14', '2026-12-10'), true);
  // Relógio do PC voltou no tempo: um "Depois" no futuro não segura o aviso para sempre.
  assert.equal(updateDue('2026-12-01', '2026-12-14', '2027-06-01'), true);
  assert.equal(updateDue('2026-12-01', '2026-12-14', 'lixo'), true);
  // Montagem sem dia (ou relógio antes da montagem): nunca avisa.
  assert.equal(updateDue('', '2026-12-14'), false);
  assert.equal(updateDue('2026-12-20', '2026-12-14'), false);
});
