import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DATA } from '../../src/shared/data';
import { currentRun, defaultState, LIMITS, sanitizeState, toggleRoshan } from '../../src/shared/state';

test('estado padrão: um run vazio por herói', () => {
  const s = defaultState();
  assert.equal(s.hero, 'lc');
  assert.deepEqual(Object.keys(s.runs), DATA.heroes.order);
  assert.deepEqual(s.runs.lc, { have: {}, extra: [], inv: {}, gold: 0, stage: 1 });
  assert.deepEqual(s.team, DATA.teams.defaultTeam);
  assert.deepEqual(s.roshan, [], 'a lista do Bebê Roshan começa vazia');
});

test('lista do Bebê Roshan: marca e desmarca, na ordem dos heróis do app, e sobrevive à gravação', () => {
  const s = defaultState();
  toggleRoshan(s, 'gyro');
  toggleRoshan(s, 'lc');
  toggleRoshan(s, 'herói-que-não-existe');
  assert.deepEqual(s.roshan, ['lc', 'gyro'], 'na ordem do app, sem herói desconhecido');
  toggleRoshan(s, 'lc');
  assert.deepEqual(s.roshan, ['gyro']);
  assert.deepEqual(sanitizeState(JSON.parse(JSON.stringify(s))).roshan, ['gyro']);
  // Estado gravado por uma versão antiga (sem a lista) ou com lixo dentro.
  const old = JSON.parse(JSON.stringify(defaultState())) as Record<string, unknown>;
  delete old.roshan;
  assert.deepEqual(sanitizeState(old).roshan, []);
  assert.deepEqual(sanitizeState({ ...old, roshan: ['gyro', 7, 'pudge', 'gyro', 'lc', null] }).roshan, ['lc', 'gyro']);
  assert.deepEqual(sanitizeState({ ...old, roshan: 'lc' }).roshan, []);
});

test('lixo vira estado padrão', () => {
  for (const junk of [null, undefined, 42, 'x', [], { runs: 'oi' }, { hero: 7, runs: { lc: [] } }]) {
    assert.deepEqual(sanitizeState(junk), defaultState());
  }
});

test('estado válido passa sem mudar e cada herói guarda a própria run', () => {
  const s = defaultState();
  s.hero = 'gyro';
  s.runs.gyro = { have: { rig: true }, extra: ['Achado'], inv: { Hyperstone: 1 }, pins: ['Kaya', 'Yasha'], gold: 1250, stage: 3 };
  s.runs.lc = { have: { warhorn: true }, extra: [], inv: { Sange: 2 }, gold: 300, stage: 2 };
  s.team = ['lc', 'none', 'gyro', 'none'];
  s.points = 24;
  const out = sanitizeState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(out, s);
  assert.equal(currentRun(out).gold, 1250);
});

test('valores fora do limite, itens e lembranças desconhecidos são descartados', () => {
  const out = sanitizeState({
    hero: 'pudge',
    runs: {
      lc: {
        have: { warhorn: true, inventado: true, gauntlet: 'sim' },
        extra: ['  ok  ', '', 5, 'x'.repeat(500)],
        inv: { Sange: 3.9, 'Item Falso': 2, Kaya: -1, Reaver: 1e9, __proto__: 4 },
        gold: -50,
        stage: 9,
      },
      pudge: { gold: 1 },
    },
    team: ['lc', 'lc', 'pudge', 'gyro', 'largo'],
    points: 'muitos',
  });
  assert.equal(out.hero, 'lc');
  assert.deepEqual(out.runs.lc?.have, { warhorn: true });
  assert.deepEqual(out.runs.lc?.extra, ['ok', 'x'.repeat(LIMITS.extraLength)]);
  assert.deepEqual(out.runs.lc?.inv, { Sange: 3, Reaver: LIMITS.itemQty });
  assert.equal(out.runs.lc?.gold, 0);
  assert.equal(out.runs.lc?.stage, 4);
  assert.equal(out.runs.pudge, undefined);
  assert.deepEqual(out.team, ['lc', 'none', 'none', 'gyro']);
  assert.equal(out.points, 0);
});

test('itens fixados: só nomes conhecidos, sem repetir, sem os que já estão na mochila e até o limite', () => {
  const many = Object.keys(DATA.recipes).filter((n) => n !== 'Sange' && n !== 'Kaya');
  const out = sanitizeState({ hero: 'lc', runs: { lc: { inv: { Sange: 1 }, pins: ['Kaya', 'Kaya', 'Item Falso', 5, 'Sange', '__proto__', ...many] } } });
  const pins = out.runs.lc?.pins ?? [];
  assert.equal(pins.length, LIMITS.pins);
  assert.deepEqual(pins.slice(0, 2), ['Kaya', many[0]]);
  assert.equal(new Set(pins).size, pins.length, 'sem repetir');
  assert.ok(!pins.includes('Sange'), 'o que já está na mochila não fica fixado');
  assert.equal(sanitizeState({ runs: { lc: { pins: [] } } }).runs.lc?.pins, undefined);
  assert.equal(sanitizeState({ runs: { lc: { pins: 'Kaya' } } }).runs.lc?.pins, undefined);
  assert.equal(sanitizeState({ runs: { lc: {} } }).runs.lc?.pins, undefined, 'run antiga, sem o campo');
});

test('ouro, ato e pontos aceitam texto numérico (campo de formulário)', () => {
  const out = sanitizeState({ runs: { lc: { gold: '1500', stage: '2' } }, points: '30' });
  assert.equal(out.runs.lc?.gold, 1500);
  assert.equal(out.runs.lc?.stage, 2);
  assert.equal(out.points, 30);
  assert.equal(sanitizeState({ points: 500 }).points, LIMITS.points, 'o jogo não deixa passar do limite');
});

test('estado da versão antiga: as Engrenagens gastas viram os pontos que elas compram', () => {
  assert.equal(sanitizeState({ cogs: 149 }).points, 5);
  assert.equal(sanitizeState({ cogs: 150 }).points, 6);
  assert.equal(sanitizeState({ cogs: 510 }).points, 15);
  assert.equal(sanitizeState({ cogs: 9_999_999 }).points, LIMITS.points);
  assert.equal(sanitizeState({ cogs: 150, points: 2 }).points, 2, 'os pontos guardados valem mais que as Engrenagens antigas');
  assert.equal('cogs' in sanitizeState({ cogs: 150 }), false);
});

test('a marca "ato pela foto da loja" fica gravada; a marca antiga do palpite pelo mapa some, e o ato fica', () => {
  const out = sanitizeState({ runs: { lc: { stage: 3, stageSeen: true }, gyro: { stage: 2, stageAuto: true }, axe: { stage: 2, stageSeen: 'sim' } } });
  assert.deepEqual(out.runs.lc, { have: {}, extra: [], inv: {}, gold: 0, stage: 3, stageSeen: true });
  assert.deepEqual(out.runs.gyro, { have: {}, extra: [], inv: {}, gold: 0, stage: 2 });
  assert.deepEqual(out.runs.axe, { have: {}, extra: [], inv: {}, gold: 0, stage: 2 });
});
