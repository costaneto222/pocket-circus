/**
 * Leitura do que o Dota envia, com a partida real gravada pela sonda (16/12/2026,
 * Legion Commander): herói, ouro, itens, palpite de ato e próxima habilidade.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { DATA, pt } from '../../src/shared/data';
import { ActTracker, guessAct, inventoryOf, isCirco, nextSkill, readGame } from '../../src/shared/game';
import type { GameInfo, Stage } from '../../src/shared/types';

interface Fixture {
  packets: { at: string; packet: Record<string, unknown> }[];
}
const run = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'circo-run.json'), 'utf8')) as Fixture;
const infos: GameInfo[] = run.packets.map((p) => readGame(p.packet, DATA.gameNames));

/** O ato de verdade em cada momento da partida gravada (relógio do jogo, em segundos). */
function realAct(clock: number): Stage {
  if (clock < 645) return 1;
  if (clock < 1547) return 2;
  if (clock < 2254) return 3;
  return 4;
}

test('a partida gravada é reconhecida como Circo, com fases na ordem: escolha, jogo e fim', () => {
  assert.equal(infos[0]!.phase, 'menu', 'antes da partida o jogo manda só o "provider"');
  assert.equal(infos.at(-1)!.phase, 'menu', 'e depois também');
  const phases = infos.map((i) => i.phase).filter((p, i, all) => p !== all[i - 1]);
  assert.deepEqual(phases, ['menu', 'pick', 'play', 'end', 'menu']);
  for (const info of infos.filter((i) => i.phase !== 'menu')) {
    assert.equal(info.circo, true);
    assert.equal(info.match, 'teste-0001');
  }
});

test('o herói aparece já na escolha, como a Legion do painel', () => {
  const firstHero = infos.findIndex((i) => i.heroName !== undefined);
  assert.equal(infos[firstHero]!.phase, 'pick');
  for (const info of infos.slice(firstHero).filter((i) => i.phase !== 'menu')) {
    assert.equal(info.hero, 'lc');
    assert.equal(info.heroName, 'Legion Commander');
  }
});

test('ouro e itens vêm com os nomes do painel; neutro e lembrança ficam de fora', () => {
  const late = infos.find((i) => i.clock === 2289)!;
  assert.equal(late.gold, 1161);
  assert.deepEqual([...late.items!].sort(), ['Daedalus', 'Paladin Sword', 'Reaver', 'Sabatons of Mordiggian', "Watcher's Gaze"]);
  assert.equal(late.unknown, undefined, 'nenhum item da partida ficou sem nome');
  // Fusão vista na partida: Botas de Fase + Bracelete viraram Escarpes.
  const before = infos.find((i) => i.items?.includes('Phase Boots') && i.items.includes('Armlet of Mordiggian'))!;
  const after = infos.find((i) => i.items?.includes('Sabatons of Mordiggian'))!;
  assert.ok(before.clock! < after.clock!);
  for (const info of infos) assert.ok(!(info.items ?? []).some((n) => /souvenir|activator/i.test(n)));
});

test('todo item que chegou na partida está na tabela de receitas do painel', () => {
  for (const info of infos) for (const name of info.items ?? []) assert.ok(DATA.recipes[name], name);
});

test('inventário: repetidos contam', () => {
  assert.deepEqual(inventoryOf(['Blades of Attack', 'Boots of Speed', 'Blades of Attack']), { 'Blades of Attack': 2, 'Boots of Speed': 1 });
});

test('pacote estranho não quebra: vira "menu" sem nada', () => {
  for (const raw of [undefined, null, 1, 'x', [], {}, { map: 1 }, { map: { game_state: 7 }, items: 'x', hero: [] }]) {
    const info = readGame(raw, DATA.gameNames);
    assert.ok(info.phase === 'menu' || info.phase === 'pick', JSON.stringify(raw));
    assert.equal(info.hero, undefined);
  }
});

test('herói que o painel não conhece vem com nome legível e sem id', () => {
  const info = readGame({ map: { name: 'camp', game_state: 'DOTA_GAMERULES_STATE_GAME_IN_PROGRESS' }, hero: { name: 'npc_dota_hero_zz_nao_existe' } }, DATA.gameNames);
  assert.equal(info.hero, undefined);
  assert.equal(info.heroName, 'Zz Nao Existe');
});

test('o modo é reconhecido pelo mapa ou pela pasta do modo, e uma partida normal não é Circo', () => {
  assert.equal(isCirco({ name: 'camp' }), true);
  assert.equal(isCirco({ name: 'x', customgamename: 'dota_addons\\dark_carnival' }), true);
  assert.equal(isCirco({ name: 'dota', customgamename: '' }), false);
});

test('palpite de ato: na partida gravada, o ato só avança, na ordem, e perto da hora certa', () => {
  const tracker = new ActTracker(DATA.acts);
  let stage: Stage = 1;
  const changes: [number, Stage][] = [];
  for (const info of infos) {
    const next = tracker.update(info, stage);
    if (next) {
      stage = next;
      changes.push([info.clock!, next]);
    }
  }
  assert.deepEqual(
    changes.map(([, s]) => s),
    [2, 3, 4],
  );
  for (const [clock, s] of changes) {
    assert.equal(realAct(clock), s, `ato ${s} às ${clock}s: não troca antes da hora`);
    // Os retratos são de 30 em 30 s: a troca vem até um minuto e meio depois da hora certa.
    assert.ok(realAct(clock - 90) < s, `ato ${s} às ${clock}s: não demora demais`);
  }
});

test('palpite de ato: longe de tudo, não arrisca', () => {
  assert.equal(guessAct(30_000, 30_000, DATA.acts), undefined);
  assert.equal(guessAct(undefined, 0, DATA.acts), undefined);
});

test('palpite de ato: a correção do jogador vale até o herói sair daquele lugar', () => {
  const tracker = new ActTracker({ note: '', radius: 1000, settle: 10, points: [[0, 0, 2], [5000, 0, 3]] });
  const at = (clock: number, x: number): GameInfo => ({ match: 'm', circo: true, phase: 'play', clock, x, y: 0 });
  assert.equal(tracker.update(at(0, 0), 1), undefined);
  assert.equal(tracker.update(at(20, 0), 1), 2);
  tracker.correct(1);
  assert.equal(tracker.update(at(40, 0), 1), undefined, 'parado no mesmo lugar, a correção fica');
  assert.equal(tracker.update(at(60, 0), 1), undefined);
  assert.equal(tracker.update(at(70, 20_000), 1), undefined, 'saiu');
  assert.equal(tracker.update(at(80, 5000), 1), undefined);
  assert.equal(tracker.update(at(95, 5000), 1), 3, 'chegou num lugar de outro ato');
  assert.equal(tracker.update(at(120, 0), 3), undefined);
  assert.equal(tracker.update(at(140, 0), 3), undefined, 'nunca volta para trás');
});

test('próxima habilidade da Legion segue a ordem do guia e a ult quando o nível deixa', () => {
  const at = (level: number, levels: [number, number, number, number]): ReturnType<typeof nextSkill> =>
    nextSkill(
      'lc',
      {
        level,
        abilities: [
          { key: 'legion_commander_overwhelming_odds_dc', level: levels[0] },
          { key: 'legion_commander_press_the_attack', level: levels[1] },
          { key: 'legion_commander_moment_of_courage_dc', level: levels[2] },
          { key: 'legion_commander_gladiators_unite', level: levels[3] },
        ],
      },
      DATA.skills,
      DATA.gameNames,
      'team',
    );
  assert.equal(at(1, [0, 0, 0, 0])?.key, 'legion_commander_overwhelming_odds_dc');
  assert.equal(at(5, [4, 0, 0, 0])?.key, 'legion_commander_moment_of_courage_dc');
  assert.equal(at(6, [3, 1, 1, 0])?.key, 'legion_commander_gladiators_unite', 'no nível 6, a ult');
  assert.equal(at(6, [3, 1, 1, 0])?.ult, true);
  assert.equal(at(8, [4, 4, 0, 1])?.key, 'legion_commander_moment_of_courage_dc');
  assert.equal(at(30, [4, 4, 4, 9]), undefined, 'tudo no máximo: nada a sugerir');
  // Regra do Dota: a básica sobe de 2 em 2 níveis do herói (nível 1, 3, 5, 7), a ult de 6 em 6.
  assert.equal(at(2, [1, 0, 0, 0])?.key, 'legion_commander_moment_of_courage_dc', 'no nível 2 a primeira ainda não sobe');
  assert.equal(at(3, [1, 1, 0, 0])?.key, 'legion_commander_overwhelming_odds_dc');
  assert.equal(at(4, [2, 0, 2, 0])?.key, 'legion_commander_press_the_attack');
  assert.equal(at(3, [2, 0, 0, 1])?.key, 'legion_commander_moment_of_courage_dc', 'ult no nível 1 pelo Warhorn: a próxima só no 12');
  assert.equal(at(12, [4, 4, 4, 1])?.key, 'legion_commander_gladiators_unite');
  assert.equal(at(2, [1, 1, 1, 0]), undefined, 'nada que dê para subir agora');
  assert.equal(nextSkill('lc', { level: 3 }, DATA.skills, DATA.gameNames, 'team'), undefined, 'sem habilidades no pacote, nada');
  // Na partida gravada, cada pacote com as habilidades do herói dá uma sugestão com nome em
  // português. (No minijogo do monociclo, entre o chefe 1 e o ato 2, o herói troca de habilidades.)
  const own = (i: GameInfo): boolean => Boolean(i.abilities?.some((a) => a.key === 'legion_commander_gladiators_unite'));
  assert.ok(infos.some((i) => i.abilities?.some((a) => a.key.startsWith('unicycle_race_'))), 'o minijogo aparece');
  let advised = 0;
  for (const info of infos.filter((i) => own(i) && i.phase === 'play')) {
    const next = nextSkill('lc', info, DATA.skills, DATA.gameNames, 'team');
    if (!next) continue;
    advised++;
    assert.doesNotMatch(next.name, /_/, 'nome legível');
    assert.ok(next.level < next.max);
  }
  assert.ok(advised >= 10, `sugestões na partida: ${advised}`);
});

test('Invoker não tem ult de pontos: a próxima habilidade é sempre uma das três esferas', () => {
  const plan = DATA.skills.heroes.invoker!;
  assert.equal(plan.ult, undefined);
  const at = (level: number, orbs: number[]) =>
    nextSkill(
      'invoker',
      {
        level,
        abilities: [
          ...['invoker_quas', 'invoker_wex', 'invoker_exort'].map((key, i) => ({ key, level: orbs[i]! })),
          { key: 'invoker_invoke', level: 1 },
        ],
      },
      DATA.skills,
      DATA.gameNames,
      'team',
    );
  assert.equal(at(1, [0, 0, 0])?.key, plan.order[0]);
  assert.equal(at(6, [0, 0, 0])?.ult, false, 'no nível 6 não aparece ult');
  assert.equal(at(30, [8, 8, 8]), undefined, 'esferas no máximo (8): nada a sugerir');
});

test('Kez na forma Sai: o jogo manda o nome do Sai e o painel conta o par da Katana', () => {
  const plan = DATA.skills.heroes.kez!;
  assert.ok(plan.ult && plan.same, 'o Kez tem ult e os pares Sai');
  const saiOf = Object.fromEntries(Object.entries(plan.same).map(([sai, katana]) => [katana, sai]));
  const keys = [...plan.order, plan.ult];
  assert.deepEqual(keys.map((k) => Boolean(saiOf[k])), keys.map(() => true), 'cada Katana tem o seu Sai');
  const stance = (sai: boolean, levels: number[], level: number) =>
    nextSkill('kez', { level, abilities: keys.map((k, i) => ({ key: sai ? saiOf[k]! : k, level: levels[i]! })) }, DATA.skills, DATA.gameNames, 'team');
  for (const sai of [false, true]) {
    assert.equal(stance(sai, [0, 0, 0, 0], 1)?.key, plan.order[0], sai ? 'forma Sai' : 'forma Katana');
    assert.equal(stance(sai, [2, 1, 1, 0], 6)?.key, plan.ult, 'no nível 6, a ult');
    assert.doesNotMatch(stance(sai, [0, 0, 0, 0], 1)?.name ?? '', /_/, 'nome legível');
  }
});

test('todo item das builds (e cada peça deles) tem nome interno na tabela do jogo', () => {
  const internal = new Set(Object.values(DATA.gameNames.items));
  const missing = new Set<string>();
  const walk = (name: string): void => {
    if (!internal.has(name)) missing.add(name);
    for (const c of DATA.recipes[name]?.components ?? []) walk(c);
  };
  for (const id of DATA.heroes.order) for (const item of DATA.heroes.heroes[id]!.items) walk(item.name);
  assert.deepEqual([...missing].sort(), []);
});

test('todo herói do painel e toda habilidade da ordem têm nome na tabela do jogo', () => {
  const ids = Object.values(DATA.gameNames.heroes).map((h) => h.id);
  for (const id of DATA.heroes.order) assert.ok(ids.includes(id), id);
  for (const [id, plan] of Object.entries(DATA.skills.heroes)) {
    assert.ok(DATA.heroes.heroes[id], id);
    for (const key of [...plan.order, ...(plan.ult ? [plan.ult] : []), ...Object.keys(plan.same ?? {})]) {
      assert.ok(DATA.gameNames.abilities[key], `${id}: ${key}`);
    }
  }
  for (const id of DATA.heroes.order) assert.ok(DATA.skills.heroes[id], `ordem de habilidades de ${id}`);
});

test('nome em português: o oficial do jogo vem antes do nome do painel original', () => {
  for (const [en, official] of Object.entries(DATA.gameNames.ptBr)) assert.equal(pt(en), official);
  assert.equal(pt('Nome Que Não Existe'), 'Nome Que Não Existe');
});
