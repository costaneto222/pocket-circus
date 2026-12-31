# Security

Pocket Circus is only a window on top of Dota 2. It must never read another process's memory, inject code or
touch game files. It must not go online or run other programs either, with one narrow exception for each,
described under [New versions](#new-versions-the-only-time-it-goes-online-and-the-only-program-it-runs).
`tests/unit/safety.test.ts` enforces this on every build.

One thing it may do, and only when the player asks: **Look at the shop**. The option comes turned on, but a picture
is taken only when the player presses `Ctrl+Shift+L` or the **Look at the shop** button, never by itself and never
in a row. Each press takes one picture of the screen through the ordinary Windows screen capture, the one Discord
and OBS use, compares it with the item and ability pictures shipped inside the app and throws it away. It does not touch the
Dota process and does not look for or open the game window: it only asks Windows for the picture of the whole
screen. The picture must never be saved to a file, leave the PC or reach the app's page: only item names, the
prices written next to them and which of them carry the shop's discount tag do, plus, since 0.18.0, the Augments
for sale (which of the hero's abilities each one improves, out of the closed list of abilities the app already
knows, its rarity, whether it is cursed and the price of the one sold on its own) and the number of the next stage
the game writes at the top of the screen. No text is read from the picture: names come from matching pictures
shipped with the app, numbers from the shape of the digits. The player can turn the option off
under the gear: with it off, the app must never look at the screen, and the shortcut does not exist. The same test
pins this down: one single file may take the picture, only on the key or the button, and only with the option on.

## New versions: the only time it goes online, and the only program it runs

Until 0.15.0 the app never went online and never ran another program. From 0.16.0 on, one single file,
`src/main/updater.ts`, may use the network and may run a program. This is all it does:

- **Check.** With **Check for new versions automatically** on (it comes turned on), the app sends one request to
  the project's own page on GitHub, `https://github.com/costaneto222/pocket-circus/releases/latest`, about 12
  seconds after it opens and once a day while it stays open, and reads only the version number from GitHub's
  answer. On the first opening of a version that has this, it waits 2 minutes before the first request, and a
  **New version** card in the panel explains the option and how to turn it off. The request has no body and
  carries only the fixed app name (`Pocket-Circus`): nothing about the player, the PC, the game or the match.
  GitHub sees what any website sees when someone visits it: the IP address and the time.
- **Download, only when the player clicks Update now.** The app must never download or install by itself. It
  downloads two files from the project's releases page on GitHub (GitHub serves the files from
  `*.githubusercontent.com`): `update.json`, a small manifest signed with the project's key, and the installer.
- **Verify.** The ed25519 signature of the manifest, against the public key that ships inside the app
  (`src/shared/update-key.ts`); the version, which must be newer than the installed one (an old installer, even a
  signed one, is refused); and the installer's file name, size and SHA-256.
- **Run.** Only if everything matches, the app runs that installer silently, closes and reopens by itself. That
  verified installer is the only program the app can run.

Every request is written to `update-log.txt` in the data folder (`%APPDATA%\Pocket Circus`): day, time, address
and answer. The player opens it from the tray icon, **Open the connection log**. If the log cannot be written, the
request is not made. The player turns the check off by right-clicking the tray icon and unticking **Check for new
versions automatically**: with it off, the app must never go online. The app's page (the panel itself) has no
network access at all. The safety test pins all of this down: fixed addresses, only the project's GitHub, nothing
sent, and only the verified installer runs.

Each release's manifest is signed by the release workflow on GitHub with a private key kept only as a repository
secret (`UPDATE_SIGNING_KEY`); only the public half is in the code.

The only other network activity is listening on `127.0.0.1`, an address that exists only inside the PC, for what
Dota itself sends through Valve's Game State Integration.

## Reporting a problem

If you find a way the app breaks any of the rules above, or any other security problem, please report it
privately through GitHub: **Security** tab, **Report a vulnerability**
(<https://github.com/costaneto222/pocket-circus/security/advisories/new>). Please do not open a public issue for it.

## Verifying a download

Every installer on the [releases page](https://github.com/costaneto222/pocket-circus/releases) is built by GitHub
Actions from the public code, after the tests pass, and published with:

- `SHA256SUMS.txt`: compare with `Get-FileHash .\Pocket-Circus-Setup-X.Y.Z.exe` in PowerShell;
- a build provenance attestation: `gh attestation verify Pocket-Circus-Setup-X.Y.Z.exe --repo costaneto222/pocket-circus`;
- `update.json` (from 0.16.0 on), the signed manifest that **Update now** checks. To check it by hand, with the two
  files from the releases page and a copy of the code:
  `node scripts/update-manifest.mjs verify Pocket-Circus-Setup-X.Y.Z.exe update.json`.

If the fingerprint does not match, the attestation fails or the manifest is refused, do not run the file and
please report it.
