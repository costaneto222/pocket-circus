// Builds dos heróis: material de referência para a pesquisa e junção do resultado nos dados.
//
//   npm run heroes -- ref <pasta> [--dota "<pasta do Dota 2>"]
//       Lê os arquivos do modo (só leitura) e escreve em <pasta>/ref: um arquivo por herói jogável
//       (habilidades com nome interno e em português, tipos de aprimoramento, lembranças do herói),
//       a loja do modo (items.json), as lembranças (souvenirs.json) e os ids (hero-ids.json).
//   npm run heroes -- merge <pasta> [--dry]
//       Junta <pasta>/research/<id>.json e <pasta>/research/_meta.json em data/heroes.json,
//       data/tips.json, data/skills.json e data/teams.json. Com --dry só confere.
//
// O roteiro da pesquisa (o que cada ajudante lê, escreve e confere) está em
// .claude/skills/dota-patch-update/hero-research.md. Nada aqui grava na pasta do jogo.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { extractMode } from './mode/extract.mjs';

const DEFAULT_DOTA = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\dota 2 beta';
const root = resolve(import.meta.dirname, '..');
const dataFile = (f) => join(root, 'data', f);
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const [command, folder, ...rest] = process.argv.slice(2);
const option = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!['ref', 'merge'].includes(command) || !folder) {
  fail('Uso: npm run heroes -- ref <pasta> [--dota "<pasta do Dota 2>"]  ou  npm run heroes -- merge <pasta> [--dry]');
}
const work = resolve(folder);

/** Id curto de cada herói: o que os dados já usam; herói novo ganha um a partir do nome interno. */
function heroIds(playable) {
  const known = new Map();
  const heroes = readJson(dataFile('heroes.json'));
  const teams = readJson(dataFile('teams.json'));
  for (const [id, h] of Object.entries(heroes.heroes)) known.set(h.name, { id, short: h.short });
  for (const [id, h] of Object.entries(teams.heroes)) if (!known.has(h.name)) known.set(h.name, { id, short: h.name });
  return playable.map((h) => {
    const k = known.get(h.en);
    return { id: k?.id ?? h.name.replace(/^npc_dota_hero_/, ''), short: k?.short ?? h.en, en: h.en, internal: h.name };
  });
}

function writeRef() {
  const dota = option('--dota') ?? DEFAULT_DOTA;
  const modeDir = join(dota, 'game', 'dota_addons', 'dark_carnival');
  const baseDir = join(dota, 'game', 'dota');
  if (!existsSync(modeDir)) fail(`Não achei o modo em "${modeDir}". Passe a pasta do Dota 2 com --dota "<pasta>".`);
  const d = extractMode(modeDir, existsSync(join(baseDir, 'pak01_dir.vpk')) ? baseDir : null);
  const out = join(work, 'ref');
  mkdirSync(join(out, 'heroes'), { recursive: true });
  const ids = heroIds(d.heroes.filter((h) => h.inHeroList));
  for (const h of ids) {
    const ab = d.abilities[h.internal];
    const names = new Set(ab.abilities.map((a) => a.name));
    const kinds = {};
    for (const a of d.augments) {
      if (a.kind !== 'ability') continue;
      for (const [abName, ch] of Object.entries(a.changes ?? {})) if (names.has(abName)) (kinds[abName] ??= new Set()).add(Object.keys(ch).join('+'));
    }
    const file = {
      ...h,
      abilities: ab.abilities
        .filter((a) => !a.hidden)
        .map((a) => ({ internal: a.name, en: a.en, ptBr: a.ptBr, ultimate: !!a.ultimate, innate: !!a.innate, learnable: !(a.innate || a.notLearnable || !a.maxLevel), maxLevel: a.maxLevel })),
      abilityAugmentKinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, [...v]])),
      exclusiveSouvenirsInModeFiles: d.souvenirs.filter((s) => s.relicHero === h.internal).map((s) => ({ en: s.en, ptBr: s.ptBr })),
      tomes: (d.heroItems[h.internal] ?? []).map((t) => t.item),
    };
    writeFileSync(join(out, 'heroes', `${h.id}.json`), JSON.stringify(file, null, 1));
  }
  writeFileSync(join(out, 'hero-ids.json'), JSON.stringify(ids.map(({ id, short, en }) => ({ id, short, en })), null, 1));
  const lines = (list) => JSON.stringify(list).replace(/\},\{/g, '},\n{');
  writeFileSync(join(out, 'souvenirs.json'), lines(d.souvenirs.map((s) => ({ en: s.en, ptBr: s.ptBr, aliases: s.aliases, cost: s.cost, relicHero: s.relicHero }))));
  const byName = new Map(d.items.map((i) => [i.name, i]));
  const shop = d.items
    .filter((i) => i.purchasable && !i.neutral && !i.obsolete && i.en && !i.name.startsWith('item_recipe_'))
    .filter((i) => !/tome|pickup|potion|bag_of_gold|socket_tool|enchantment_paper|egg|tombstone|stuffed|dark_carnival_relic|affix/i.test(i.name))
    .map((i) => ({ en: i.en, ptBr: i.ptBr, cost: i.totalCost ?? i.cost, antique: i.antique || undefined, components: i.recipe && !i.recipe.disabledInMode ? i.recipe.components.map((c) => byName.get(c)?.en ?? c) : undefined }))
    .sort((a, b) => a.en.localeCompare(b.en));
  writeFileSync(join(out, 'items.json'), lines(shop));
  console.log(`Escrevi ${out}: ${ids.length} heróis, ${shop.length} itens da loja, ${d.souvenirs.length} lembranças.`);
}

/**
 * Nota do herói no mesmo formato para todos: veredito, força no dotacounterpick (o número que dá para
 * comparar entre heróis; a vitória de cada um é medida contra médias diferentes), posição e desbloqueio.
 */
function ratingLine(id, strength, unlock) {
  const ranked = Object.entries(strength).sort((a, b) => b[1] - a[1]);
  const rank = ranked.findIndex(([k]) => k === id) + 1;
  const s = strength[id];
  const verdict = rank === 1 ? 'Melhor herói do momento' : s >= 6 ? 'Muito forte' : s >= 3 ? 'Forte' : s >= 1 ? 'Bom' : s > -1 ? 'Na média' : s > -4 ? 'Abaixo da média' : 'Fraco no modo';
  const num = `${s > 0 ? '+' : s < 0 ? '−' : ''}${Math.abs(s).toFixed(1).replace('.', ',')}`;
  const cost = unlock === 'Grátis' ? 'Grátis.' : /^\d+ Engrenagens$/.test(unlock) ? `Custa ${unlock}.` : `Para liberar: ${unlock}.`;
  return `${verdict}: ${num} no dotacounterpick, ${rank}º de ${ranked.length}. ${cost}${s <= -4 ? ' Prefira outro se puder.' : ''}`;
}

function merge(dry) {
  const research = join(work, 'research');
  const ref = join(work, 'ref');
  const ids = readJson(join(ref, 'hero-ids.json'));
  const shop = new Set(readJson(join(ref, 'items.json')).map((i) => i.en));
  const souvNames = new Set(readJson(join(ref, 'souvenirs.json')).flatMap((s) => [s.en, s.ptBr, ...(s.aliases ?? []).flatMap((a) => [a.en, a.ptBr])]).filter(Boolean));
  const meta = readJson(join(research, '_meta.json'));
  const heroes = readJson(dataFile('heroes.json'));
  const tips = readJson(dataFile('tips.json'));
  const skills = readJson(dataFile('skills.json'));
  const teams = readJson(dataFile('teams.json'));
  const problems = [];
  const found = {};
  for (const { id } of ids) {
    const f = join(research, `${id}.json`);
    if (existsSync(f)) found[id] = readJson(f);
    else if (heroes.heroes[id]) problems.push(`${id}: sem pesquisa nova, ficou o que já havia`);
    else problems.push(`${id}: sem pesquisa e sem dados: o herói fica fora do painel`);
  }
  const name = (id) => ids.find((h) => h.id === id)?.en ?? id;
  // Legion primeiro (herói padrão), os outros pelo nome.
  const order = ids.map((h) => h.id).filter((id) => found[id] || heroes.heroes[id]);
  order.sort((a, b) => (a === 'lc' ? -1 : b === 'lc' ? 1 : name(a).localeCompare(name(b))));

  const out = { heroes: { order, tags: heroes.tags, heroes: {} }, tips: { ...tips, heroes: {} }, skills: { ...skills, heroes: {} }, teamHeroes: {} };
  for (const id of order) {
    const r = found[id];
    if (!r) {
      out.heroes.heroes[id] = heroes.heroes[id];
      out.tips.heroes[id] = tips.heroes[id] ?? [];
      if (skills.heroes[id]) out.skills.heroes[id] = skills.heroes[id];
      if (teams.heroes[id]) out.teamHeroes[id] = teams.heroes[id];
      continue;
    }
    const h = r.hero;
    for (const it of h.items) if (!shop.has(it.name)) problems.push(`${id}: item fora da loja do modo "${it.name}"`);
    for (const s of h.souvenirs) {
      for (const p of s.id === 'skip' ? s.name.split(/\s*,\s*/) : [s.name]) if (!souvNames.has(p)) problems.push(`${id}: lembrança desconhecida "${p}"`);
    }
    const unlock = meta.unlock?.[id] ?? heroes.heroes[id]?.unlock;
    if (!unlock) problems.push(`${id}: sem "unlock" no _meta.json (ficou "Grátis")`);
    out.heroes.heroes[id] = {
      name: h.name,
      short: h.short,
      rating: meta.strength?.[id] !== undefined ? ratingLine(id, meta.strength, unlock ?? 'Grátis') : h.rating,
      unlock: unlock ?? 'Grátis',
      souvenirs: h.souvenirs.map(({ id: sid, name: n, tag, note }) => ({ id: sid, name: n, tag, note })),
      items: h.items.map(({ name: n, note }) => ({ name: n, note })),
      skills: h.skills,
      skillNote: h.skillNote,
      exchange: h.exchange,
      augments: h.augments,
    };
    out.tips.heroes[id] = r.tips;
    if (r.skills?.order?.length) {
      // O par de outro nome (Kez) é escrito à mão em skills.json e fica de uma junção para a outra.
      const same = skills.heroes[id]?.same;
      out.skills.heroes[id] = { order: r.skills.order, ...(r.skills.ult ? { ult: r.skills.ult } : {}), ...(same ? { same } : {}) };
      if (!r.skills.ult) problems.push(`${id}: sem ult de pontos (confira se é o caso do herói)`);
    } else problems.push(`${id}: sem ordem de habilidades`);
    const partners = (r.team?.partners ?? []).filter((p) => p.id !== id && order.includes(p.id)).slice(0, 3).map(({ id: pid, winRate }) => ({ id: pid, winRate }));
    out.teamHeroes[id] = { name: h.name, roles: r.team?.roles ?? [], ...(partners.length ? { partners } : {}) };
  }
  const presets = (meta.presets ?? teams.presets).filter((p) => p.heroes.every((id) => out.teamHeroes[id]));
  const defaultTeam = (meta.defaultTeam ?? teams.defaultTeam).every((id) => out.teamHeroes[id]) ? meta.defaultTeam ?? teams.defaultTeam : teams.defaultTeam;
  const outTeams = { ...teams, heroes: out.teamHeroes, defaultTeam, presets };

  console.log(problems.length ? `Conferir:\n- ${problems.join('\n- ')}` : 'Nada a conferir.');
  console.log(`${order.length} heróis, ${Object.keys(out.skills.heroes).length} com ordem de habilidades, ${presets.length} composições.`);
  if (dry) return;
  const write = (f, v) => writeFileSync(dataFile(f), `${JSON.stringify(v, null, 2)}\n`);
  write('heroes.json', out.heroes);
  write('tips.json', out.tips);
  write('skills.json', out.skills);
  write('teams.json', outTeams);
  console.log('Gravei data/heroes.json, tips.json, skills.json e teams.json. Agora: npm run mode -- write, npm test.');
}

if (command === 'ref') writeRef();
else merge(rest.includes('--dry'));
