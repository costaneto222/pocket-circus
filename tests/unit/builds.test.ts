import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allSouvenirs, BUILDS, DATA, heroBuild, heroSkills, heroTips, pt } from '../../src/shared/data';
import { evalTips, extrasCount, heroTreeRows, queueRows, search } from '../../src/shared/engine';
import { defaultState, emptyRun, sanitizeState } from '../../src/shared/state';
import { collectTexts } from '../../src/shared/text-keys';
import type { HeroRun, Tip, TipEntry } from '../../src/shared/types';

const { heroes, recipes, gameNames } = DATA;
const flat = (entries: TipEntry[]): Tip[] => entries.flatMap((e) => ('firstOf' in e ? e.firstOf : [e]));
const isSkip = (id: string): boolean => /^skip(-|$)/.test(id);
const EXCHANGE = new Set(DATA.tree.rows.map((r) => r.names['pt-BR']));
const run = (over: Partial<HeroRun> = {}): HeroRun => ({ ...emptyRun(), ...over });

test('todo herói tem a build "Forte sozinho", com o porquê, e ela guarda só partes conhecidas', () => {
  const parts = new Set(['why', 'souvenirs', 'items', 'skills', 'skillNote', 'exchange', 'augments']);
  for (const id of heroes.order) {
    const solo = heroes.heroes[id]!.solo;
    assert.ok(solo, `${id}: sem build "Forte sozinho" (npm run heroes -- solo)`);
    assert.ok(solo.why.trim(), `${id}: sem o porquê da build`);
    for (const k of Object.keys(solo)) assert.ok(parts.has(k), `${id}: parte desconhecida "${k}"`);
    // Parte igual à do time não é guardada: viria repetida para traduzir.
    for (const k of ['items', 'souvenirs', 'skills', 'exchange'] as const) {
      if (solo[k]) assert.notDeepEqual(solo[k], heroes.heroes[id]![k], `${id}: "${k}" igual à build do time`);
    }
  }
});

test('as duas builds de cada herói são completas e válidas', () => {
  for (const id of heroes.order) {
    for (const kind of BUILDS) {
      const b = heroBuild(id, kind)!;
      const where = `${id} (${kind})`;
      assert.ok(b.items.length >= 3, `${where}: poucos itens`);
      for (const item of b.items) {
        assert.ok(recipes[item.name], `${where}: item sem receita "${item.name}"`);
        assert.ok(item.note.trim(), `${where}: item ${item.name} sem nota`);
      }
      assert.equal(new Set(b.items.map((i) => i.name)).size, b.items.length, `${where}: item repetido na build`);
      const ids = b.souvenirs.map((s) => s.id);
      assert.equal(new Set(ids).size, ids.length, `${where}: lembrança com id repetido`);
      for (const s of b.souvenirs) {
        assert.ok(heroes.tags[s.tag], `${where}: etiqueta desconhecida "${s.tag}"`);
        assert.ok(s.name && s.note, `${where}: lembrança ${s.id} sem nome ou nota`);
      }
      assert.ok(b.souvenirs.some((s) => s.tag === 'n'), `${where}: sem lembrança núcleo`);
      assert.ok(b.skills.length > 0 && b.skillNote && b.augments, `${where}: habilidades ou aprimoramentos vazios`);
      assert.equal(b.exchange.length, 3, `${where}: Troca Estranha sem 3 linhas`);
      for (const x of b.exchange) assert.ok(EXCHANGE.has(x), `${where}: linha da Troca Estranha desconhecida "${x}"`);
      assert.equal(heroTreeRows(id, kind).length, 3, `${where}: linhas da árvore`);
    }
  }
});

test('a mesma lembrança tem o mesmo id nas duas builds (o progresso salvo usa o id)', () => {
  for (const id of heroes.order) {
    const team = new Map(heroes.heroes[id]!.souvenirs.map((s) => [s.id, s.name]));
    const teamByName = new Map(heroes.heroes[id]!.souvenirs.filter((s) => !isSkip(s.id)).map((s) => [s.name, s.id]));
    for (const s of heroes.heroes[id]!.solo?.souvenirs ?? []) {
      if (isSkip(s.id)) {
        // A linha "pule estas" com outra lista tem outro id (cada id tem os seus ícones).
        if (s.id === 'skip') assert.equal(s.name, team.get('skip'), `${id}: "skip" com outra lista; use "skip-solo"`);
        continue;
      }
      if (team.has(s.id)) assert.equal(s.name, team.get(s.id), `${id}: id "${s.id}" com outra lembrança`);
      const byName = teamByName.get(s.name);
      if (byName) assert.equal(s.id, byName, `${id}: "${s.name}" com outro id`);
    }
    const all = allSouvenirs(id).map((s) => s.id);
    assert.equal(new Set(all).size, all.length, `${id}: id repetido entre as builds`);
  }
});

test('as dicas de cada build só citam lembranças e itens daquela build', () => {
  for (const id of Object.keys(DATA.tips.solo ?? {})) assert.ok(heroes.heroes[id], `dicas "Forte sozinho" de herói desconhecido: ${id}`);
  const items = new Set(Object.keys(recipes).map(pt));
  const abilities = new Set(Object.values(gameNames.abilities).map((a) => a.name));
  for (const id of heroes.order) {
    for (const kind of BUILDS) {
      const b = heroBuild(id, kind)!;
      const where = `${id} (${kind})`;
      const souv = new Set(b.souvenirs.map((s) => s.id));
      const bag = new Set(b.items.map((i) => i.name));
      const names = new Set(allSouvenirs(id).map((s) => s.name));
      const entries = heroTips(id, kind);
      assert.ok(entries.length, `${where}: sem dicas`);
      for (const tip of flat(entries)) {
        assert.ok(tip.text.trim(), `${where}: dica vazia`);
        assert.equal((tip.text.match(/\*\*/g) ?? []).length % 2, 0, `${where}: negrito sem fechar em "${tip.text}"`);
        for (const s of [...(tip.when?.have ?? []), ...(tip.when?.lack ?? [])]) assert.ok(souv.has(s), `${where}: dica cita lembrança fora da build "${s}"`);
        for (const n of [...(tip.when?.bag ?? []), ...(tip.when?.noBag ?? [])]) assert.ok(bag.has(n), `${where}: dica cita item fora da build "${n}"`);
        if (tip.mark) {
          assert.ok(souv.has(tip.mark), `${where}: "Peguei" para lembrança fora da build "${tip.mark}"`);
          assert.ok(tip.when?.lack?.includes(tip.mark), `${where}: "Peguei" sem a condição de não ter "${tip.mark}"`);
        }
        for (const n of tip.when?.noBag ?? []) assert.ok(tip.text.includes(`**${pt(n)}**`), `${where}: "${tip.text}" sem **${pt(n)}**`);
        for (const [, bold] of tip.text.matchAll(/\*\*(.+?)\*\*/g)) {
          const known = items.has(bold!) || names.has(bold!) || abilities.has(bold!) || /^aprimoramento/.test(bold!);
          assert.ok(known, `${where}: negrito que não é nome do jogo: "${bold}"`);
        }
      }
    }
  }
});

test('a ordem de habilidades da "Forte sozinho" usa habilidades que o jogo conhece', () => {
  for (const id of heroes.order) {
    const plan = heroSkills(id, 'solo');
    assert.ok(plan, `${id}: sem ordem de habilidades`);
    for (const key of [...plan.order, plan.ult].filter(Boolean)) assert.ok(gameNames.abilities[key!], `${id}: "${key}"`);
    // O par de nomes do Kez vale nas duas builds.
    assert.deepEqual(plan.same, heroSkills(id, 'team')!.same);
  }
});

test('a build escolhida muda a fila, as dicas e a árvore; a "Forte sozinho" sem uma parte usa a do time', () => {
  const changed = heroes.order.find((id) => heroes.heroes[id]!.solo?.items);
  assert.ok(changed, 'algum herói tem itens próprios na "Forte sozinho"');
  const solo = queueRows(changed, 'solo', run()).map((r) => r.name);
  const team = queueRows(changed, 'team', run()).map((r) => r.name);
  assert.deepEqual(solo, heroes.heroes[changed]!.solo!.items!.map((i) => i.name));
  assert.deepEqual(team, heroes.heroes[changed]!.items.map((i) => i.name));

  for (const id of heroes.order) {
    const s = heroes.heroes[id]!.solo!;
    const b = heroBuild(id, 'solo')!;
    if (!s.items) assert.deepEqual(b.items, heroes.heroes[id]!.items, `${id}: itens vêm da build do time`);
    if (!s.exchange) assert.deepEqual(heroTreeRows(id, 'solo'), heroTreeRows(id, 'team'), `${id}: árvore vem da build do time`);
    assert.equal(heroTips(id, 'solo'), DATA.tips.solo?.[id] ?? DATA.tips.heroes[id], `${id}: dicas`);
    assert.equal(b.same, !s.souvenirs && !s.items && !s.skills && !s.skillNote && !s.exchange && !s.augments && !DATA.tips.solo?.[id] && !DATA.skills.heroes[id]?.solo);
    assert.equal(heroBuild(id, 'team')!.why, '');
  }
  // As dicas da "Forte sozinho" aparecem com ela escolhida.
  const withTips = heroes.order.find((id) => DATA.tips.solo?.[id]);
  if (withTips) {
    const texts = new Set(flat(DATA.tips.solo![withTips]!).map((t) => t.text));
    assert.ok(evalTips(withTips, 'solo', run()).some((t) => texts.has(t.text)));
  }
});

test('lembrança marcada só na outra build continua contando e aparece na busca', () => {
  for (const id of heroes.order) {
    const inSolo = new Set(heroBuild(id, 'solo')!.souvenirs.map((s) => s.id));
    const onlyTeam = heroes.heroes[id]!.souvenirs.find((s) => !inSolo.has(s.id) && s.tag !== 'n' && !s.id.startsWith('skip'));
    if (!onlyTeam) continue;
    const r = run({ have: { [onlyTeam.id]: true } });
    assert.equal(extrasCount(id, 'solo', r), 1, `${id}: a marcada fora da build conta como extra`);
    const hit = search(onlyTeam.name, id, 'solo', r).find((h) => h.kind === 'souvenir');
    assert.equal(hit?.key, onlyTeam.id, `${id}: a busca acha a lembrança da outra build`);
    return;
  }
});

test('a escolha da build é salva: começa em "Forte sozinho" e o arquivo velho também vai para ela', () => {
  assert.equal(defaultState().build, 'solo');
  assert.equal(sanitizeState({}).build, 'solo', 'estado de antes da escolha existir');
  assert.equal(sanitizeState({ build: 'team' }).build, 'team');
  assert.equal(sanitizeState({ build: 'solo' }).build, 'solo');
  assert.equal(sanitizeState({ build: 'outra' }).build, 'solo');
  assert.equal(sanitizeState({ build: 1 }).build, 'solo');
  // Lembrança das duas builds sobrevive ao recarregar.
  for (const id of heroes.order) {
    const ids = allSouvenirs(id).map((s) => s.id);
    const have = Object.fromEntries(ids.map((s) => [s, true]));
    const state = sanitizeState({ hero: id, runs: { [id]: { have: { ...have, inventada: true } } } });
    assert.deepEqual(Object.keys(state.runs[id]!.have).sort(), [...ids].sort(), id);
  }
});

test('os textos da "Forte sozinho" entram na tradução com chave própria', () => {
  const keys = new Set(collectTexts(DATA).map((s) => s.key));
  for (const id of heroes.order) {
    assert.ok(keys.has(`heroes.${id}.solo.why`), `${id}: o porquê`);
    for (const s of heroes.heroes[id]!.solo?.souvenirs ?? []) assert.ok(keys.has(`heroes.${id}.solo.souvenirs.${s.id}.note`), `${id}: ${s.id}`);
    (heroes.heroes[id]!.solo?.items ?? []).forEach((_, i) => assert.ok(keys.has(`heroes.${id}.solo.items.${i}.note`), `${id}: item ${i}`));
  }
  for (const id of Object.keys(DATA.tips.solo ?? {})) assert.ok(keys.has(`tips.solo.${id}.0`) || keys.has(`tips.solo.${id}.0.0`), `${id}: dicas`);
});
