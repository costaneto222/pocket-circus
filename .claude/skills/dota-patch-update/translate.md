# Translation brief: Pocket Circus data texts (Dota 2 "Midway of Madness")

<!-- Instruções para os ajudantes de tradução (em inglês, como as ferramentas). Como usar: SKILL.md, passo 5.
     Troque WORK pela pasta de trabalho, LANG pela língua (en, es, ru) e PART pelo pedaço (ou "all"). -->

Pocket Circus is a free Windows overlay that sits on top of Dota 2 during the event mode "Midway of Madness" and
tells the player what to do: tips per hero and act, the item build, souvenirs, the upgrade tree (Strange Exchange)
and bosses. Its data texts are written in Brazilian Portuguese. You translate a batch of them into LANG.
**You never edit the project repository.** You only read and write files in WORK.

## Input
- `WORK/LANG.todo.PART.json`: an array of `{ "key", "pt", "source" }`. `pt` is the original text; `source` is the
  same text with every in-game name replaced by a mark like `[[i:Force Boots|Force Boots]]`,
  `[[a:largo_frogstomp|Frogstomp]]`, `[[s:Totem de Nishai|Nishai's Totem]]`, `[[b:Cogliacci|Cogliacci]]`
  or `[[t:encore|Encore]]` (i = item, a = ability, s = souvenir, b = boss, t = mode term such as the augment NPC,
  a difficulty or the Encore; after `|` comes the English name, for context only).
- `WORK/glossary.LANG.json`: how the game itself writes the mode terms, the upgrade tree rows and nodes, and the hero
  names in LANG. Use these exact words in the prose (outside the marks).

Some entries also have `previous`: the old translation of an earlier version of the same text. Reuse its wording
where the meaning did not change, and change only what changed (numbers, names, sentences added or removed);
translate from scratch when the text now says something different.

## Output
Write `WORK/LANG.done.PART.json`: one JSON object `{ "<key>": "<translation>", ... }` with every key of the input,
UTF-8, valid JSON. Translate `source` (not `pt`).

## Rules (an automatic check rejects the text otherwise)
1. Keep every `[[...]]` mark exactly as it is, the same number of times; you may move it to fit the grammar of
   the sentence, but never translate, rename, split or drop it. The app replaces each mark with the official
   in-game name in the player's language. Do not add marks that are not in the source.
2. Keep placeholders such as `{extras}` exactly.
3. Keep `**bold**` on the same words (the mark, or the translated phrase that was bold). Every `**` must be closed.
4. No Portuguese left over (the check rejects ã, õ, ç outside the marks).

## Style
- The reader is a player in the middle of a run, glancing at a small window: short, plain, direct sentences in the
  imperative, like the original. Do not add information, hedging or explanations that are not in the source; do
  not drop any either (numbers, percentages, conditions, "only if", act numbers).
- Dota vocabulary as players say it in LANG (the glossary wins for mode terms). Hero names as in the glossary.
- Numbers: keep the values. Decimal separator: `.` in English, `,` in Spanish and Russian. Win rates like
  "vitória 60,8% (base 51,5%)" become "win rate 60.8% (baseline 51.5%)" style.
- "Ato 1/2/3" are the acts of the run (the game counts stages; the app says acts: keep "Act"); "Cogliacci" is the
  final boss; "Arlequim" (Harlequin) is a difficulty and "Bis" (Encore) the final boss's second phase. Both usually
  come as `t:` marks; "Antiguidade" is an item rarity (glossary word); "Aprimoramentos" in tips means item augments.
- Site names (dotacounterpick, midwaymadness.org) stay as they are.
- English: neutral, no slang. Spanish: Latin American Spanish, informal "tú". Russian: "вы" is not needed in
  imperatives; use the plural/polite imperative only where the original addresses the player directly ("Купите"),
  and keep the tone of the existing Russian of the project site (polite, plain).

## Finish
Re-read your output once against the rules above, fix it, and report in under 100 words: how many texts you
translated, and any text whose meaning was unclear (key + one line).
