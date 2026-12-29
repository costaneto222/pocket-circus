# Security

Pocket Circus is only a window on top of Dota 2. It must never read another process's memory, inject code,
touch game files, go online or run other programs. `tests/unit/safety.test.ts` enforces this on every build.

One thing it may do, and only when the player asks: **Look at the shop**. The option comes turned on, but a
picture is taken only when the player presses `Ctrl+Shift+L` or the **Look at the shop** button, never by itself
and never in a row. Each press takes one picture of the screen through the ordinary Windows screen capture, the
one Discord and OBS use, compares it with the item pictures shipped inside the app and throws it away. It does not
touch the Dota process and does not look for or open the game window: it only asks Windows for the picture of the
whole screen. The picture must never be saved to a file, leave the PC or reach the app's page: only item names do.
The player can turn the option off under the gear: with it off, the app must never look at the screen, and the
shortcut does not exist. The same test pins this down: one single file may take the picture, only on the key or
the button, and only with the option on.

## Reporting a problem

If you find a way the app breaks any of the rules above, or any other security problem, please report it
privately through GitHub: **Security** tab, **Report a vulnerability**
(<https://github.com/costaneto222/pocket-circus/security/advisories/new>). Please do not open a public issue for it.

## Verifying a download

Every installer on the [releases page](https://github.com/costaneto222/pocket-circus/releases) is built by GitHub
Actions from the public code, after the tests pass, and published with:

- `SHA256SUMS.txt`: compare with `Get-FileHash .\Pocket-Circus-Setup-X.Y.Z.exe` in PowerShell;
- a build provenance attestation: `gh attestation verify Pocket-Circus-Setup-X.Y.Z.exe --repo costaneto222/pocket-circus`.

If the fingerprint does not match, or the attestation fails, do not run the file and please report it.
