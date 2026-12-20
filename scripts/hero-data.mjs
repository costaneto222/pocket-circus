// Builds dos heróis: material de referência para a pesquisa e junção do resultado nos dados.
//
//   npm run heroes -- ref <pasta> [--dota "<pasta do Dota 2>"]
//       Lê os arquivos do modo (só leitura) e escreve em <pasta>/ref: um arquivo por herói jogável
//       (habilidades com nome interno e em português, tipos de aprimoramento, lembranças do herói),
//       a loja do modo (items.json), as lembranças (souvenirs.json) e os ids (hero-ids.json).
//   npm run heroes -- merge <pasta> [--dry]
//       Junta <pasta>/research/<id>.json e <pasta>/research/_meta.json em data/heroes.json,
//       data/tips.json, data/skills.json e data/teams.json. Com --dry só confere.
//   npm run heroes -- damage <pasta> [--dry]
//       Junta a pesquisa de dano (<pasta>/research/<id>.json: como o herói dá mais dano em chefe e em área, os
//       papéis e a força do dia) em tips.json (`damage`) e teams.json (`roles` e `strength`). Com --dry só confere.
//   npm run heroes -- solo <pasta> [--dry]
//       Junta a pesquisa da build "Forte sozinho" (<pasta>/research/<id>.json) em `solo` de cada herói
//       (data/heroes.json), em tips.json (`solo`) e em skills.json (`solo` do herói). Guarda só o que muda
//       em relação à build do time. Com --dry só confere.
//
// O roteiro da pesquisa (o que cada ajudante lê, escreve e confere) está em
// .claude/skills/dota-patch-update/hero-research.md (build do time), solo-research.md ("Forte sozinho") e
// damage-research.md (dano em chefe e em área).
// Nada aqui grava na pasta do jogo.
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

if (!['ref', 'merge', 'solo', 'damage'].includes(command) || !folder) {
  fail('Uso: npm run heroes -- ref <pasta> [--dota "<pasta do Dota 2>"]  ou  npm run heroes -- merge|solo|damage <pasta> [--dry]');
}

/** A linha "pule estas" junta várias lembranças separadas por vírgula ("skip"; na "Forte sozinho", "skip-solo"). */
const isSkip = (id) => /^skip(-|$)/.test(id);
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
  const info = modeItemInfo(modeDir, d.items, shop);
  writeFileSync(join(out, 'mode-items.json'), JSON.stringify(info, null, 1));
  console.log(`Escrevi ${out}: ${ids.length} heróis, ${shop.length} itens da loja (${info.length} do modo com descrição), ${d.souvenirs.length} lembranças.`);
}

/**
 * O que cada item próprio do modo faz, para a pesquisa separar o que fortalece o herói do que só ajuda
 * aliado: as linhas do texto em inglês do jogo e os números (AbilityValues) do arquivo de itens do modo.
 */
function modeItemInfo(modeDir, items, shop) {
  const read = (rel) => (existsSync(join(modeDir, rel)) ? readFileSync(join(modeDir, rel), 'utf8') : '');
  const loc = read('resource/addon_english.txt').split(/\r?\n/);
  const kv = read('scripts/npc/npc_items_custom.txt');
  const byEn = new Map(items.filter((i) => i.purchasable && !i.neutral && !i.obsolete).map((i) => [i.en, i]));
  const values = (name) => {
    const at = kv.search(new RegExp(`^\\s*"${name}"\\s*$`, 'm'));
    if (at < 0) return null;
    const start = kv.indexOf('{', at);
    let depth = 0;
    let end = start;
    for (; end < kv.length; end++) {
      if (kv[end] === '{') depth++;
      else if (kv[end] === '}' && --depth === 0) break;
    }
    const body = kv.slice(start, end + 1);
    const v = body.indexOf('"AbilityValues"');
    return (v >= 0 ? body.slice(v) : body).replace(/\t+/g, ' ').replace(/\r/g, '').replace(/\n\s*\n/g, '\n').slice(0, 1800);
  };
  const out = [];
  for (const s of shop) {
    const i = byEn.get(s.en);
    if (!i || !(i.antique || i.modeDefines)) continue;
    const key = `"dota_tooltip_ability_${i.name}`.toLowerCase();
    const tooltip = loc.filter((l) => l.toLowerCase().includes(key)).map((l) => l.trim().replace(/\s{2,}/g, ' '));
    out.push({ en: s.en, ptBr: s.ptBr, cost: s.cost, antique: !!s.antique, internal: i.name, tooltip, values: values(i.name) });
  }
  return out;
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
      for (const p of isSkip(s.id) ? s.name.split(/\s*,\s*/) : [s.name]) if (!souvNames.has(p)) problems.push(`${id}: lembrança desconhecida "${p}"`);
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
      // A build "Forte sozinho" vem de outra pesquisa (npm run heroes -- solo): fica como estava.
      ...(heroes.heroes[id]?.solo ? { solo: heroes.heroes[id].solo } : {}),
    };
    out.tips.heroes[id] = r.tips;
    if (r.skills?.order?.length) {
      // O par de outro nome (Kez) é escrito à mão em skills.json e fica de uma junção para a outra.
      const same = skills.heroes[id]?.same;
      const solo = skills.heroes[id]?.solo;
      out.skills.heroes[id] = { order: r.skills.order, ...(r.skills.ult ? { ult: r.skills.ult } : {}), ...(same ? { same } : {}), ...(solo ? { solo } : {}) };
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

/** Linhas da Troca Estranha, como heroes.json escreve (nome em português do jogo). */
const EXCHANGE = ['Loja', 'Recursos', 'Poder', 'Descontos', 'Sorte', 'Sobrevivência', 'Ataque', 'Habilidades'];
const BUILD_FIELDS = ['souvenirs', 'items', 'skills', 'skillNote', 'exchange', 'augments'];

/**
 * Build "Forte sozinho": junta a pesquisa (um arquivo por herói, formato em solo-research.md) guardando só
 * as partes que mudam. A mesma lembrança mantém o id da build do time; a linha "pule estas" com outra
 * lista vira "skip-solo" (cada id tem um ícone só).
 */
function mergeSolo(dry) {
  const research = join(work, 'research');
  const ref = join(work, 'ref');
  const shop = new Set(readJson(join(ref, 'items.json')).map((i) => i.en));
  const souvNames = new Set(readJson(join(ref, 'souvenirs.json')).flatMap((s) => [s.en, s.ptBr, ...(s.aliases ?? []).flatMap((a) => [a.en, a.ptBr])]).filter(Boolean));
  const heroes = readJson(dataFile('heroes.json'));
  const tips = readJson(dataFile('tips.json'));
  const skills = readJson(dataFile('skills.json'));
  const problems = [];
  const report = [];
  const soloTips = {};
  for (const id of heroes.order) {
    const team = heroes.heroes[id];
    const f = join(research, `${id}.json`);
    if (!existsSync(f)) {
      problems.push(`${id}: sem pesquisa da build "Forte sozinho" (ficou o que havia)`);
      if (tips.solo?.[id]) soloTips[id] = tips.solo[id];
      continue;
    }
    const r = readJson(f);
    const say = (m) => problems.push(`${id}: ${m}`);
    if (typeof r.why !== 'string' || !r.why.trim()) say('sem "why"');
    const solo = { why: (r.why ?? '').trim() };
    const h = r.same ? {} : (r.hero ?? {});
    for (const k of Object.keys(h)) if (!BUILD_FIELDS.includes(k)) say(`campo desconhecido em "hero": ${k}`);

    // Lembranças: mesmo id = mesma lembrança; id novo não pode ser de outra lembrança do time.
    let souvenirs = h.souvenirs;
    let skipRenamed = false;
    if (souvenirs) {
      const teamById = new Map(team.souvenirs.map((s) => [s.id, s]));
      const teamByName = new Map(team.souvenirs.filter((s) => !isSkip(s.id)).map((s) => [s.name, s.id]));
      const seen = new Set();
      souvenirs = souvenirs.map((s) => ({ id: s.id, name: s.name, tag: s.tag, note: s.note }));
      for (const s of souvenirs) {
        if (!/^[a-z0-9-]+$/.test(s.id ?? '')) say(`lembrança com id inválido "${s.id}"`);
        if (!['n', 'b', 't', 'e'].includes(s.tag)) say(`lembrança "${s.name}" com etiqueta "${s.tag}"`);
        if (!s.note?.trim()) say(`lembrança "${s.name}" sem nota`);
        for (const p of isSkip(s.id) ? s.name.split(/\s*,\s*/) : [s.name]) if (!souvNames.has(p)) say(`lembrança desconhecida "${p}"`);
        if (isSkip(s.id)) {
          if (teamById.get('skip')?.name !== s.name) {
            s.id = 'skip-solo';
            skipRenamed = true;
          }
        } else {
          const same = teamById.get(s.id);
          if (same && same.name !== s.name) say(`id "${s.id}" é "${same.name}" na build do time, mas "${s.name}" aqui`);
          const byName = teamByName.get(s.name);
          if (byName && byName !== s.id) say(`"${s.name}" tem o id "${byName}" na build do time, mas "${s.id}" aqui`);
        }
        if (seen.has(s.id)) say(`id repetido "${s.id}"`);
        seen.add(s.id);
      }
    }
    const items = h.items?.map(({ name: n, note }) => ({ name: n, note }));
    for (const it of items ?? []) {
      if (!shop.has(it.name)) say(`item fora da loja do modo "${it.name}"`);
      if (!it.note?.trim()) say(`item "${it.name}" sem nota`);
    }
    if (h.exchange && (h.exchange.length !== 3 || h.exchange.some((x) => !EXCHANGE.includes(x)) || new Set(h.exchange).size !== 3)) {
      say(`Troca Estranha inválida: ${JSON.stringify(h.exchange)}`);
    }
    const parts = { souvenirs, items, skills: h.skills, skillNote: h.skillNote, exchange: h.exchange, augments: h.augments };
    const changed = [];
    for (const k of BUILD_FIELDS) {
      if (parts[k] === undefined) continue;
      // Igual à do time: não guarda (a parte vem da build do time).
      if (JSON.stringify(parts[k]) === JSON.stringify(team[k])) continue;
      solo[k] = parts[k];
      changed.push(k);
    }

    // Dicas: as da pesquisa, se mudou lembrança ou item; senão ficam as do time.
    const buildSouv = new Set((solo.souvenirs ?? team.souvenirs).map((s) => s.id));
    const buildItems = new Set((solo.items ?? team.items).map((i) => i.name));
    if (!r.same && r.tips?.length) {
      const fix = (ids) => ids?.map((x) => (skipRenamed && x === 'skip' ? 'skip-solo' : x));
      const visit = (entries) =>
        entries.map((e) => {
          if (e.firstOf) return { firstOf: visit(e.firstOf) };
          const out = { ...e };
          if (e.when) out.when = { ...e.when, ...(e.when.have ? { have: fix(e.when.have) } : {}), ...(e.when.lack ? { lack: fix(e.when.lack) } : {}) };
          if (e.mark) out.mark = fix([e.mark])[0];
          const w = out.when ?? {};
          for (const x of [...(w.have ?? []), ...(w.lack ?? []), ...(out.mark ? [out.mark] : [])]) if (!buildSouv.has(x)) say(`dica cita a lembrança "${x}", que não está na build`);
          for (const x of [...(w.bag ?? []), ...(w.noBag ?? [])]) if (!buildItems.has(x)) say(`dica cita o item "${x}", que não está na build`);
          if (!out.text?.trim()) say('dica sem texto');
          return out;
        });
      soloTips[id] = visit(r.tips);
      if (!changed.includes('souvenirs') && !changed.includes('items')) changed.push('tips');
    } else if (changed.includes('souvenirs') || changed.includes('items')) {
      // Sem dicas próprias, valem as do time: elas precisam caber na build nova.
      const check = (entries) => {
        for (const e of entries ?? []) {
          if (e.firstOf) check(e.firstOf);
          const w = e.when ?? {};
          for (const x of [...(w.have ?? []), ...(w.lack ?? []), ...(e.mark ? [e.mark] : [])]) if (!buildSouv.has(x)) say(`sem dicas próprias, e a dica do time cita a lembrança "${x}", que saiu da build`);
          for (const x of [...(w.bag ?? []), ...(w.noBag ?? [])]) if (!buildItems.has(x)) say(`sem dicas próprias, e a dica do time cita o item "${x}", que saiu da build`);
        }
      };
      check(tips.heroes[id]);
    }

    // Ordem de habilidades: só quando muda.
    const plan = skills.heroes[id];
    if (plan) delete plan.solo;
    if (!r.same && r.skills?.order?.length && plan) {
      const known = new Set(readJson(join(ref, 'heroes', `${id}.json`)).abilities.filter((a) => a.learnable).map((a) => a.internal));
      for (const k of [...r.skills.order, r.skills.ult].filter(Boolean)) if (!known.has(k)) say(`habilidade "${k}" não existe ou não é de pontos`);
      const next = { order: r.skills.order, ...(r.skills.ult ? { ult: r.skills.ult } : {}) };
      if (JSON.stringify(next.order) !== JSON.stringify(plan.order) || next.ult !== plan.ult) {
        plan.solo = next;
        changed.push('ordem');
      }
    }
    team.solo = solo;
    report.push(`${id}: ${changed.length ? changed.join(', ') : 'igual à do time'}`);
  }
  console.log(report.join('\n'));
  console.log(problems.length ? `Conferir:\n- ${problems.join('\n- ')}` : 'Nada a conferir.');
  if (dry) return;
  // tips.json: "solo" depois de "heroes", antes de "general".
  const outTips = { heroes: tips.heroes, solo: soloTips, ...Object.fromEntries(Object.entries(tips).filter(([k]) => !['heroes', 'solo'].includes(k))) };
  const write = (f, v) => writeFileSync(dataFile(f), `${JSON.stringify(v, null, 2)}\n`);
  write('heroes.json', heroes);
  write('tips.json', outTips);
  write('skills.json', skills);
  console.log('Gravei data/heroes.json, tips.json e skills.json. Agora: npm run mode -- write, npm test.');
}

/** Tamanho máximo de uma dica de dano (o roteiro pede até uns 170 caracteres). */
const DAMAGE_MAX = 200;
const DAMAGE_ROLES = ['boss', 'aoe'];

/**
 * Pesquisa de dano: `damage` em tips.json (texto de chefe e de área de cada herói) e, em teams.json, os papéis
 * (quando a pesquisa muda) e a força do dia (ordena "quem cobre" na Composição).
 */
function mergeDamage(dry) {
  const dir = join(work, 'research');
  const ref = join(work, 'ref');
  const heroes = readJson(dataFile('heroes.json'));
  const tips = readJson(dataFile('tips.json'));
  const teams = readJson(dataFile('teams.json'));
  const shop = readJson(join(ref, 'items.json'));
  const souvenirs = readJson(join(ref, 'souvenirs.json'));
  const official = new Set([...shop, ...souvenirs].flatMap((x) => [x.en, x.ptBr]).filter(Boolean));
  const damage = {};
  const problems = [];
  const report = [];
  for (const id of heroes.order) {
    const say = (m) => problems.push(`${id}: ${m}`);
    const file = join(dir, `${id}.json`);
    if (!existsSync(file)) {
      say('sem pesquisa de dano');
      continue;
    }
    const r = readJson(file);
    const h = heroes.heroes[id];
    const own = new Set([
      ...readJson(join(ref, 'heroes', `${id}.json`)).abilities.flatMap((a) => [a.ptBr, a.en]),
      ...[...h.souvenirs, ...(h.solo?.souvenirs ?? [])].map((s) => s.name),
    ]);
    const entry = {};
    for (const role of DAMAGE_ROLES) {
      const text = typeof r[role] === 'string' ? r[role].trim() : '';
      if (!text) {
        say(`sem texto de ${role}`);
        continue;
      }
      if (text.length > DAMAGE_MAX) say(`texto de ${role} com ${text.length} caracteres`);
      if ((text.match(/\*\*/g) ?? []).length % 2) say(`negrito sem fechar no texto de ${role}`);
      for (const [, bold] of text.matchAll(/\*\*(.+?)\*\*/g)) if (!official.has(bold) && !own.has(bold)) say(`negrito que não é nome do jogo: "${bold}"`);
      entry[role] = text;
    }
    damage[id] = entry;
    const team = teams.heroes[id];
    if (!team) {
      say('fora de teams.json');
      continue;
    }
    const roles = Array.isArray(r.roles) ? r.roles : [];
    if (roles.length >= 1 && roles.length <= 2 && roles.every((x) => teams.roles[x])) {
      if (roles.join() !== team.roles.join()) report.push(`${id}: papéis ${team.roles.join('+')} -> ${roles.join('+')}`);
      team.roles = roles;
    } else say(`papéis inválidos: ${JSON.stringify(r.roles)}`);
    if (typeof r.strength === 'number' && Number.isFinite(r.strength)) team.strength = r.strength;
    else say('sem força do dotacounterpick');
  }
  console.log(report.length ? report.join('\n') : 'Papéis iguais aos de antes.');
  console.log(problems.length ? `Conferir:\n- ${problems.join('\n- ')}` : 'Nada a conferir.');
  if (dry) return;
  // tips.json: "damage" depois de "solo", antes de "general".
  const { general, ...rest } = tips;
  const write = (f, v) => writeFileSync(dataFile(f), `${JSON.stringify(v, null, 2)}\n`);
  write('tips.json', { ...rest, damage, general });
  write('teams.json', teams);
  console.log('Gravei data/tips.json e data/teams.json. Agora: npm run mode -- write, npm run i18n -- export, npm test.');
}

if (command === 'ref') writeRef();
else if (command === 'solo') mergeSolo(rest.includes('--dry'));
else if (command === 'damage') mergeDamage(rest.includes('--dry'));
else merge(rest.includes('--dry'));
