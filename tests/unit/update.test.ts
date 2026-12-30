/** Aviso de versão nova, sem internet: quando aparece, quando volta depois do "Depois". */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysBetween, isDay, isNewer, laterHolds, localDay, parseVersion, UPDATE_EVERY_DAYS, updateDue } from '../../src/shared/update';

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

test('com resposta recente do GitHub, o palpite pela idade não aparece; sem resposta há 4 dias, volta', () => {
  // O GitHub respondeu hoje ou há poucos dias: quem avisa é a resposta dele.
  assert.equal(updateDue('2026-12-01', '2026-12-14', undefined, '2026-12-14'), false);
  assert.equal(updateDue('2026-12-01', '2026-12-14', undefined, '2026-12-11'), false);
  // PC sem internet há 4 dias (ou opção desligada: sem dia nenhum): vale a idade, como antes.
  assert.equal(updateDue('2026-12-01', '2026-12-14', undefined, '2026-12-10'), true);
  assert.equal(updateDue('2026-12-01', '2026-12-14', undefined, undefined), true);
  // Dia estranho ou no futuro não cala o aviso.
  assert.equal(updateDue('2026-12-01', '2026-12-14', undefined, 'lixo'), true);
  assert.equal(updateDue('2026-12-01', '2026-12-14', undefined, '2027-01-01'), true);
  // O "Depois" continua valendo por cima.
  assert.equal(updateDue('2026-12-01', '2026-12-14', '2026-12-13', '2026-12-01'), false);
});

test('"Depois" guarda o cartão da versão nova por 4 dias', () => {
  assert.equal(laterHolds('2026-12-14', '2026-12-14'), true);
  assert.equal(laterHolds('2026-12-17', '2026-12-14'), true);
  assert.equal(laterHolds('2026-12-18', '2026-12-14'), false);
  assert.equal(laterHolds('2026-12-14', undefined), false);
  assert.equal(laterHolds('2026-12-14', '2027-06-01'), false, 'relógio voltou no tempo: não guarda para sempre');
  assert.equal(laterHolds('2026-12-14', 'lixo'), false);
});

test('versão é "1.2.3" e mais nada; comparar é por número, não por texto', () => {
  assert.deepEqual(parseVersion('0.16.0'), [0, 16, 0]);
  for (const bad of ['0.16', '0.16.0.1', 'v0.16.0', '0.16.0-beta', '00.16.0', '0.016.0', ' 0.16.0', '0.16.0\n', '', null, 160, '1.2.x', '99999.1.1']) {
    assert.equal(parseVersion(bad), undefined, String(bad));
  }
  assert.equal(isNewer('0.16.0', '0.15.0'), true);
  assert.equal(isNewer('0.15.1', '0.15.0'), true);
  assert.equal(isNewer('1.0.0', '0.99.99'), true);
  assert.equal(isNewer('0.10.0', '0.9.0'), true, '10 é maior que 9');
  assert.equal(isNewer('0.15.0', '0.15.0'), false);
  assert.equal(isNewer('0.14.9', '0.15.0'), false);
  assert.equal(isNewer('lixo', '0.15.0'), false);
  assert.equal(isNewer('0.16.0', 'lixo'), false);
});
