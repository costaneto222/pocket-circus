# Item and souvenir icons

The PNG images in this folder are item and souvenir icons from **Dota 2**, © Valve Corporation. Dota 2 and
Valve are trademarks of Valve Corporation. Pocket Circus is a fan-made tool and is not affiliated with or
endorsed by Valve.

These images are **not** covered by the MIT license of this project. They are shown next to the item names
only so players can recognize, at a glance, the same picture they see in the game's shop. The optional "Look at
the shop" feature compares the same pictures with a picture of the screen, to tell which items the merchant is
offering.

They were converted from the files installed with the game (read only) by `npm run mode -- write` and
`npm run mode -- shop` (`scripts/mode/icons.mjs`). The same applies to the cropped screenshots of the game's shop
used only by the tests (`tests/fixtures/shop-*.png` and `tests/fixtures/stage-lines-1920x1080.png`), and to the
ability icons in `assets/abilities` (see the notice there). If Valve asks for their removal, delete this folder,
`data/icons.json` and those screenshots: the app keeps working with names only, and "Look at the shop" stops
recognizing items.

## Item texts

`data/item-info.json` holds what each item does (its attribute lines and the description of its active and
passive abilities) in the five languages the game ships, **as Valve wrote them**, © Valve Corporation. Like the
icons, this text is **not** covered by the MIT license of this project. It is shown in a balloon when the player
rests the mouse on an item, so they read the same words the game's shop shows.

It was read from the files installed with the game (read only) by `npm run mode -- write` and
`npm run mode -- info` (`scripts/mode/item-info.mjs`). If Valve asks for its removal, empty the `items` object of
that file: the app keeps working, and the balloon shows only the item's name and price.
