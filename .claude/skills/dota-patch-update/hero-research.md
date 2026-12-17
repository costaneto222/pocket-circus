# Hero research brief: Circo de Bolso (Dota 2 "Midway of Madness" / "Circo da Loucura")

<!-- Instruções para os ajudantes de pesquisa (em inglês, como as ferramentas). Como usar: SKILL.md, passo 4.
     Troque WORK pela pasta de trabalho (no scratchpad da sessão, nunca no repo). -->

Circo de Bolso is a Windows overlay that tells the player, during a run of the Dota 2 event mode
"Midway of Madness" (pt-BR: "Circo da Loucura"), what to do: which souvenirs to take, which items to buy
next, which ability to level, Strange Exchange order, augments, and short tips. Today it has full data for
4 heroes; we are writing the same data for all 31 playable heroes. You research a few heroes and write one
JSON file per hero. **You never edit the project repository.** You only write files in the research folder
given in your task.

Work folder (call it SP): WORK. It holds `ref\` (written by `npm run heroes -- ref WORK`) and `research\`.
Project (read only): the circo-overlay repository.

## What to read first
- `SP\ref\heroes\<id>.json`: the hero's abilities, read from the installed game files. Each one has:
  - its internal name and English and Portuguese names;
  - whether it is the ultimate, innate or learnable;
  - the kinds of augment that exist for each ability;
  - the souvenirs the game files tie to this hero.
- `SP\ref\items.json`: every shop item and antique in the mode, with English name, official pt-BR name, total
  cost and components. **Build items must use the `en` name exactly as written there.**
- `SP\ref\souvenirs.json`: every souvenir in the mode (English and official pt-BR name).
- `SP\ref\hero-ids.json`: our short id for each hero (use these ids for partners).
- Examples of finished data (the style to copy):
  - `project\data\heroes.json`: `heroes.lc`, `heroes.largo`, `heroes.gyro`, `heroes.mirana`;
  - `project\data\tips.json`: `heroes.lc` etc.;
  - `project\data\skills.json`;
  - `project\data\teams.json`: roles.

## Sources (fetch both for every hero)
1. dotacounterpick, the hero page `https://dotacounterpick.com/midway-of-madness/<slug>`. Slugs look like `axe`,
   `crystal-maiden` and `keeper-of-the-light`; the hero list at `https://dotacounterpick.com/midway-of-madness`
   links them. It has:
   - statistics from millions of runs: strength (score vs. average, adjusted for rank and teammates), win rate,
     pick rate and number of runs;
   - souvenirs "to start with" and "later" (and souvenir win rates if shown);
   - late-game item win rates (vs. the hero's baseline);
   - skill order (often only the first 3 abilities);
   - teammates it wins most and least with;
   - best teams;
   - "Good to know" notes.
2. midwaymadness.org, the hero guide `https://midwaymadness.org/heroes/<slug>` (index: `https://midwaymadness.org/heroes`).
   It is hand-written and has:
   - how to play the hero;
   - its 4 hero-exclusive souvenirs with their text;
   - main and flex pool souvenir picks;
   - augment values and augment priority by stage (Early / Mid / Late);
   - Strange Exchange branch order;
   - antique and shop buy order with gold costs;
   - positioning and boss survival advice;
   - unlock info.

When you call WebFetch, ask for the specific sections above verbatim (names, numbers, order). Do not ask for a
summary. If a page is long, fetch it more than once with different questions. If a fetch fails, retry once,
then note the failure in `unsure`.

**When the sources disagree, the dotacounterpick numbers win** (they come from millions of runs). The guide is
then used for what dotacounterpick lacks: order, augments, exchange and tips. Record each disagreement in
`conflicts`, and when it matters to the player, say it in plain words in `skillNote` or in an item `note`.

Never invent numbers or names. If neither source has something, write less and say so in `unsure`.

## Output: one file per hero, `SP\research\<id>.json`
```json
{
  "id": "axe",
  "hero": {
    "name": "Axe",
    "short": "Axe",
    "rating": "…",
    "souvenirs": [ { "id": "…", "name": "…", "tag": "n|b|t|e", "note": "…" } ],
    "items": [ { "name": "<en name from items.json>", "note": "…" } ],
    "skills": [ "…", "…", "…" ],
    "skillNote": "…",
    "exchange": [ "…", "…", "…" ],
    "augments": "Início: … Meio: … Fim: …"
  },
  "skills": { "order": ["<internal basic ability>", "…"], "ult": "<internal ultimate>" },
  "tips": [ … tips.json entries … ],
  "team": { "roles": ["tank|aoe|boss|heal", "…"], "partners": [ { "id": "lc", "winRate": 42.7 } ] },
  "facts": { "strength": 0.1, "winRate": 42.2, "pickRate": 21.3, "runs": 3799769, "unlock": "…as the guide says…" },
  "sources": ["<every URL you actually read>"],
  "conflicts": ["…"],
  "unsure": ["…"]
}
```

## Rules for each field
All text the player reads is **Brazilian Portuguese, simple and short**: the tone of the existing notes, with
no English jargon where Portuguese exists. Use the official pt-BR names from the ref files for abilities,
items and souvenirs. Numbers use a decimal comma: `+8,8`, `42,2%`.

### `hero` fields
- **name:** the English hero name as in hero-ids.json.
- **short:** from hero-ids.json.
- **rating:** one line in the style of the 4 examples:
  - a verdict, then the dotacounterpick strength with sign and decimal comma, then how to unlock it;
  - for example: `"Forte: +3,1 no dotacounterpick (vitória 46,0%). Grátis."`;
  - if a hero is weak in this mode, say it plainly: `"Fraco no modo: −8,6 no dotacounterpick. Prefira outro se puder."`.
- **souvenirs:** 7 to 14 entries, best first, then one last entry with `"id": "skip"` and `"tag": "e"`.
  - **name:** the official pt-BR name from souvenirs.json (`ptBr`); if it has none, the `en` name. Use the
    exact string.
  - **id:** a short lowercase ascii id, unique within the hero. **For lc, largo, gyro and mirana, keep the
    existing id when it is the same souvenir** (player progress is saved by id).
  - **tag:**
    - `n` (Núcleo): the 1–3 souvenirs the build is built around. These are usually hero-exclusive ones that
      dotacounterpick lists "to start with" or that have the best win rate.
    - `b` (Bom): good picks, such as dotacounterpick "later" picks, main pool picks with a good win rate, and
      the remaining strong exclusives.
    - `t` (Talvez): situational, flex pool or mixed signals.
    - `e` (Evite): a clearly bad souvenir for this hero (low win rate, or the guide says skip).
  - **note:** what it does for this hero, or why the tag, in at most about 140 characters. Cite a number when
    there is one ("vitória 56,8% com ela").
  - **The skip entry:** `name` = comma-separated names of common souvenirs to skip, `note` = "Pule todas essas."
    (or a short reason).
- **items:** 5 to 10 items in **buy order**, using the `en` name exactly as in items.json.
  - Only items and antiques from items.json; never souvenirs, neutral items, consumables or tomes.
  - The order comes from the guide's buy order. The choice is checked against dotacounterpick's item win rates:
    prefer items whose win rate beats the hero's baseline, and drop or move down items that lose.
  - **note:** in pt-BR, why it is bought, in at most about 110 characters. Mention "Antiguidade." first for antiques,
    as the examples do.
- **skills:** 3 or 4 short pt-BR lines, as in the examples ("X no máximo primeiro", "Depois Y", …). Use the
  ability pt-BR names from the ref file.
- **skillNote:** one line on where the order comes from, or on a disagreement.
- **exchange:** exactly 3 Strange Exchange branches in priority order, using only these pt-BR names:
  `Loja, Recursos, Poder, Descontos, Sorte, Sobrevivência, Ataque, Habilidades`.
  (English names on the site map to them: Shop, Resources, Power, Discounts, Fortune, Survival, Attack, Spells.)
- **augments:** one line, "Início: … Meio: … Fim: …", from the guide's priority by stage. Use pt-BR ability
  names and plain words such as "níveis extras", "raio", "recarga e custo de mana", "dano" or "duração".

### Other fields
- **skills.order / skills.ult:** internal names from the ref file, and only `learnable: true`, non-innate ones.
  - `order` = the basic abilities in max-first priority (normally 3; include every learnable basic ability).
  - `ult` = the learnable ultimate. If the hero has no normal ultimate, explain it in `unsure`.
  - Priority source: dotacounterpick skill order; else the guide; else the augment priority. Say which in `skillNote`.
- **tips:** 3 to 6 entries in exactly the tips.json format.
  - Conditions:
    - `have` / `lack`: souvenir ids of THIS hero's list;
    - `bag` / `noBag`: English item names from THIS hero's `items`;
    - `stageMin` / `stageMax`: 1–3 = act, 4 = final boss Cogliacci;
    - `firstOf`: only the first matching one shows.
  - Write these:
    1. A `firstOf` group about getting the core souvenir. The first entry has `"lack": [<core id>]`, `"warn": true`
       and `"mark": "<core id>"`; the fallback is how to use it once you have it.
    2. A `firstOf` group about the next item, using `noBag` conditions in buy order. Item names go in **bold
       pt-BR** (`**Chifre de Minotauro**`).
    3. One or two play tips from the guide: how to use the kit in the arena and against bosses.
  - Add a warning entry if a souvenir marked `e` was taken (see lc's backplate example).
  - Keep each `text` under about 170 characters, imperative and concrete.
  - Do not repeat the general tips (act timers, saving gold for Cogliacci, "não acumule lembranças extras").
- **team.roles:** from teams.json's roles: tank = "Tanque/disable", aoe = "Dano em área", boss = "Matador de
  chefe", heal = "Cura". Pick 1–2 that match how the hero plays in this mode. For heroes already in
  teams.json, keep their roles unless the sources clearly say otherwise (note it in `conflicts`).
- **team.partners:** up to 3 teammates dotacounterpick says this hero wins most with (our ids), with win rate.
- **facts:** the raw numbers you used, plus `unlock` exactly as the guide or the site states it (free, cogs,
  act progress, …).

## Before you finish, check each file
- It is valid JSON.
- Every build item `en` name is in items.json.
- Every souvenir `name` is in souvenirs.json (ptBr or en) or is a comma list for skip.
- Every tip condition id exists in that hero's souvenirs, and every bag/noBag name is in its items.
- The ability internal names exist in the ref file.

A quick Node one-off script in SP is fine for the check.

## Your final reply
Keep it short:
- the files written;
- for each hero: strength number, the core souvenirs and the first 3 items;
- anything in `unsure` or `conflicts` that the main session must decide.

## Appendix: the extra job given to one helper (writes `_meta.json`)
```json
{
  "presets": [ { "heroes": ["lc","largo"], "name": "Legion + Largo", "winRate": 67.5, "note": "67,5%, a dupla com mais vitórias" } ],
  "defaultTeam": ["…4 ids…"],
  "unlock": { "<id>": "Grátis" | "<how it unlocks, short pt-BR>" },
  "unlockNote": "one pt-BR line on how hero unlocking works now",
  "strength": { "<id>": <dotacounterpick strength number> },
  "sources": ["…"],
  "unsure": ["…"]
}
```
- presets: 6 to 8 of the best teams by win rate from dotacounterpick (best duos, trios and full teams), using
  our ids. Include at least one strong team made only of free heroes and say so in its note. Notes are short
  pt-BR with the win rate written with a decimal comma.
- defaultTeam: the best 4-hero team made of free heroes.
- unlock: for every hero, from https://midwaymadness.org/heroes and dotacounterpick. The same label for heroes
  that unlock the same way (the overlay groups the hero picker by this label; "Grátis" first).
- strength: the dotacounterpick strength for every hero from the tier list.
