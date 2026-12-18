# Solo build research brief: Pocket Circus ("Forte sozinho" builds)

<!-- Instruções para os ajudantes da build "Forte sozinho" (em inglês, como as ferramentas). Como usar: SKILL.md,
     passo 4b. Troque WORK pela pasta de trabalho (no scratchpad da sessão, nunca no repo). -->

Pocket Circus is a Windows overlay for the Dota 2 event mode "Midway of Madness" (pt-BR "Circo da Loucura"),
a co-op run of acts and bosses. Today every hero has ONE build (souvenirs with tags, item buy order, skill
order, Strange Exchange rows, augments, tips). That build came from run win rates and a hand-written guide, so
it often assumes a useful team: supports buy team auras and ally buffs, take souvenirs that buff allies, etc.

The app is getting a SECOND build per hero, shown first by default, called **"Forte sozinho"** ("strong on your
own"): the build that makes the PLAYER'S OWN HERO as strong as possible, whatever their role, without counting on
the team. You research a few heroes and write one JSON file per hero. **You never edit the project repository.**
You only write files in `SP\research\`.

- Work folder (SP): `WORK`
- Project, read only: `the circo-overlay repository`

## Read first
1. `SP\hero-research.md` (copy of this skill's hero-research.md): the brief used for the team builds. **Every format and style rule there still
   applies** (pt-BR text, official names, tags n/b/t/e, item `en` names from items.json, skills lines, exchange
   names, augments line, tips format and limits, ids). Read it fully. Only the goal and the output file differ.
2. The hero's CURRENT team build: `project\data\heroes.json` → `heroes.<id>`, `project\data\tips.json` →
   `heroes.<id>`, `project\data\skills.json` → `heroes.<id>`.
3. `SP\ref\heroes\<id>.json` (abilities, internal names, augment kinds, exclusive souvenirs),
   `SP\ref\items.json` (shop: `en`, `ptBr`, cost, components), `SP\ref\souvenirs.json`.
4. `SP\ref\mode-items.json` (written by `npm run heroes -- ref`): what each mode item/antique does, straight from
   the game files: tooltip lines and `AbilityValues` (numbers). Use it to tell what helps the hero itself from what only helps allies (an "aura"
   that affects allies may ALSO affect the holder: check; Telescope, for example, also gives the holder +150
   cast range and +20/15/15 stats). Base Dota items (Black King Bar, Octarine Core, ...) you know; check
   current numbers on the sites when it matters.

## The goal: "Dano e sobrevivência" (damage and survival of the player's own hero)
For each hero, build what makes YOUR hero hit hardest and stay alive, as if the teammates were random and
contribute nothing special:
- **Value:** own damage (spell amp, spell damage, attack damage, attack speed, crit, cleave, procs), cooldown
  reduction and mana that let YOUR spells be cast more, cast/attack range for YOUR spells/attacks, own HP,
  armor, magic resistance, regen, lifesteal/spell lifesteal, self barriers, evasion, self-dispel, BKB-like
  immunity, mobility and escapes for yourself.
- **Drop or demote:** effects whose value is mostly for allies: ally buffs, ally heals/saves, team auras,
  "reposition allies", souvenirs that trigger on or reward casting on allies, team-only range, etc. A hybrid
  item stays only if its self part alone is worth the gold; say so in its note.
- **Numbers are the referee.** dotacounterpick run win rates measure whole-team runs, so they are not the goal,
  but they are the sanity check: do not put an item or souvenir that clearly loses (well below the hero's
  baseline) in a core slot unless the self-power reasoning is strong, and then say it in the note. Between two
  self-power options, the better win rate wins.
- Look for damage/carry-oriented variants of the hero in the sources: midwaymadness.org flex picks, the
  "late" souvenirs and best late items on dotacounterpick, other guides (`dota2aid.com/midway-of-madness`,
  esport.vision, Reddit, YouTube descriptions) found with web search for "<hero> midway of madness build".
  Never invent numbers or names.
- Survival matters: a glass build that dies to bosses is not "strong". Keep at least one real survival
  item/souvenir in the first half of the build when the hero is fragile.

**Heroes that already play for themselves** (carries, most bruisers): if the current build is already the
strongest for the hero, say so: `"same": true`. Do not invent differences. If only some parts change (say,
souvenirs stay but two items change), change only those parts.

## Output: `SP\research\<id>.json`
```json
{
  "id": "cm",
  "same": false,
  "why": "pt-BR, one sentence, at most ~150 chars: what this build changes vs the team build and why",
  "hero": {
    "souvenirs": [ { "id": "…", "name": "…", "tag": "n|b|t|e", "note": "…" } ],
    "items": [ { "name": "<en from items.json>", "note": "…" } ],
    "skills": [ "…" ],
    "skillNote": "…",
    "exchange": [ "…", "…", "…" ],
    "augments": "Início: … Meio: … Fim: …"
  },
  "skills": { "order": ["<internal>", "…"], "ult": "<internal>" },
  "tips": [ … tips.json entries … ],
  "evidence": ["short English lines: the numbers and facts behind each change"],
  "sources": ["every URL actually read"],
  "conflicts": [],
  "unsure": []
}
```
Rules:
- `same: true` → write only `id`, `same`, `why` (e.g. "A build do time já é a mais forte para você: tudo nela é
  dano e vida para o seu herói."), `evidence`, `sources`, `unsure`. No `hero`, `skills` or `tips`.
- `same: false` → inside `hero`, include ONLY the fields that change. A field you include replaces the team
  field whole; a field you leave out keeps the team value. **If a field does not change, leave it out** (do not
  copy it). Same for top-level `skills` (leave out if the order is the same) and `tips` (see below).
- **Souvenir ids:** the same souvenir keeps the SAME id as in the team build (players' progress is saved by
  id). A souvenir that is not in the team list gets a new short lowercase ascii id that no team souvenir of
  this hero uses. The last entry is still the `"id": "skip"`, `"tag": "e"` line. A souvenir that is core for
  the team but bad for solo can move to the skip line or get tag `e`/`t` with a note.
- Notes are written from the solo point of view ("dano para você", "te mantém vivo"); keep a team note's text
  when it is still true for solo.
- **Tips:** write `tips` (3 to 6 entries, same format and rules as hero-research.md) whenever you change
  `souvenirs` or `items`, because tips point to souvenir ids (`have`, `lack`, `mark`) and items (`bag`,
  `noBag`) that must exist in THIS build (your souvenirs/items if you changed them, the team ones otherwise).
  Include the `firstOf` group for the core souvenir and the `firstOf` group for the next item in this build's
  buy order. If neither souvenirs nor items change, leave `tips` out (the team tips stay).
- `why` is shown in the app right under the "Forte sozinho" switch: plain pt-BR, concrete ("Troca as auras do
  time por dano de magia e Kaya e Sange para aguentar os chefes."), no site names, no jargon.
- `exchange` uses only: `Loja, Recursos, Poder, Descontos, Sorte, Sobrevivência, Ataque, Habilidades`.

## Before you finish, check each file
- Valid JSON; every item `en` is in `SP\ref\items.json`; every souvenir name is in `SP\ref\souvenirs.json`
  (ptBr or en) or is the comma list of the skip line; every tip `have/lack/mark` id exists in this build's
  souvenirs (yours or the team's); every `bag/noBag` name is in this build's items; ability internal names exist
  in the ref file. A one-off Node script in SP is fine (`SP\tools\` is yours to use).

## Final reply (short)
For each hero: same or not; the `why`; the first 3 solo items vs the first 3 team items; core souvenirs; and
anything in `unsure`/`conflicts` that needs a decision.
