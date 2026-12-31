# Ability icons

The PNG images in this folder are ability icons from **Dota 2**, © Valve Corporation. Dota 2 and Valve are
trademarks of Valve Corporation. Pocket Circus is a fan-made tool and is not affiliated with or endorsed by Valve.

These images are **not** covered by the MIT license of this project. They are the abilities of the 31 heroes of
the Midway of Madness mode that can receive an Augment. The optional "Look at the shop" feature compares them with
the small picture inside each Augment box in a picture of the screen, to tell which ability an Augment improves,
and the panel shows the same picture next to the ability's name.

They were converted from the files installed with the game (read only) by `npm run mode -- abilities`
(`scripts/mode/abilities.mjs`), together with `data/augments.json`, which holds the ability and rarity names in
the five languages the game ships, as Valve wrote them. If Valve asks for their removal, delete this folder and
empty the `heroes` and `abilities` objects of that file: the app keeps working, and "Look at the shop" still
tells the rarity and the curse of each Augment, without naming the ability.
