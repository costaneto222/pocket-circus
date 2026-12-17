# Security

Pocket Circus is only a window on top of Dota 2. It must never read another process's memory, inject code,
touch game files, go online or run other programs. `tests/unit/safety.test.ts` enforces this on every build.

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
