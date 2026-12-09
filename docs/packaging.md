# Packaging

What a zip per OS holds, the launcher, stopping, the version. Read before changing `scripts/package.mjs`, `release/` or the release workflow; the release steps themselves are in `RELEASE.md`. _Moved verbatim from `AGENTS.md` on 2026-11-14._

`node scripts/package.mjs [--os windows|linux|macos]` →
`dist/stellaris-empire-dashboard-<version>-<os>-<arch>.zip` (`windows-x64`, `linux-x64`,
`macos-arm64`, `macos-x64`): the build plus `jomini` (the only external import left in the build),
Node 26 (pinned, SHA-256 from nodejs.org; it needs macOS 13.5+, and Intel Macs are Tier 2 until early 2028), the extractor from
`../stellaris-data-extraction` by `git archive HEAD` (a release build refuses one that is not on
the tag `package.json` pins as `extractorVersion`), Python where the system has none recent
enough, and `release/`: `launcher.mjs`, `start.bat` / `start.command` / `start.sh` (checks
`python3 ≥ 3.10`), `README.txt` for players — **its "Where things are" is the list of every
folder for players**; a new discovery path in `locate.ts` goes there too.

- **Windows**: Python's embeddable package (pinned, SHA-256 from python.org's release API; its
  `._pth` gets `..\extractor`).
- **macOS**: python-build-standalone's `install_only_stripped` CPython (pinned release and
  SHA-256 from its GitHub release assets), the same version as Windows'. Apple ships only 3.9
  with the Command Line Tools. The interpreter is static, so `libpython`, Tcl/Tk, pip, headers
  and `lib-dynload` (only `_tkinter`, `_dbm`) are pruned (69 → 53 MB zip). Checked 2026-10-22
  with the same prune of the release's _Linux_ build here: a full extraction, 281 civics and 77
  origins. Zips store symlinks as symlinks (`zip -y`: `python3 → python3.14`). `start.command`
  clears the quarantine mark on its own folder (`xattr -dr com.apple.quarantine .`) once the
  player has allowed it in Privacy & Security; the bundled Python is not notarized, Node is.
  **The Mac zips have not run on a Mac yet** — first run per `RELEASE.md`.
  Downloads are cached in `.cache/`. **In the Claude Code sandbox** Node's `fetch` needs
  `NODE_USE_ENV_PROXY=1` to reach nodejs.org (it ignores the proxy otherwise: `EAI_AGAIN`), and
  the command must name `nodejs.org` among its allowed hosts — a clone in `$TMPDIR` has no `.cache/`
  and downloads Node (2026-11-12).

**`launcher.mjs` serves the app through its own HTTP server**, not adapter-node's `index.js`:
without `ORIGIN` adapter-node 6 takes every request for `https`, and SvelteKit rejects the forms
(`/setup`, `/timeline`) as `Cross-site POST form submissions are forbidden` — only on the built
app, `pnpm dev` never shows it. It marks each request `http` in a header named by `PROTOCOL_HEADER`,
so 127.0.0.1, localhost and a LAN address (`--lan`) all work, and a foreign origin is still refused.

**Who may ask what is `server/guard.ts`, called from `hooks.server.ts`** (so `vite dev`, where
SvelteKit skips its own cross-site check, is covered too). The launcher takes the origin from
whatever `Host` the browser sent, so without a check a website that points its own name at
127.0.0.1 (DNS rebinding) would count as the dashboard itself: only `localhost`, IP addresses,
names without a dot and `.local` names are served. A write with a foreign `Origin` is refused
whatever its content type. And with `--lan`, where every device on the network reaches it without
a login, the folders (`POST /setup`) and the campaigns (`POST /api/campaigns`) change only from the
computer it runs on — a new endpoint that deletes history or names a path goes into `LOCAL_ONLY`.

**Stopping** (Ctrl+C, a closed window — SIGHUP on Windows, macOS and Linux — or a kill): the
launcher closes its server and every connection (the event stream never goes idle), then emits
adapter-node's `sveltekit:shutdown`; `stop()` in `app.ts` waits for a start-up and the save being
read, stops the game.log tail and closes the DB, which folds the WAL back. Nothing keeps the
process alive after that; it gives up after 5 s (Windows kills a closed console ~10 s later), a
second Ctrl+C exits at once. A stop during start-up never serves. Checked 2026-10-25 on Linux with
a built app and a DB copy (SIGINT/HUP/TERM: exit 0 in ~15 ms, no `-wal` left; the old launcher:
exit 130, `-wal` left). **Not yet seen on Windows or a Mac.** `pnpm dev` is Vite's, unaffected.

**Stop button and one instance** (2026-12-02, for package managers: a menu entry has no window to
close). The launcher puts its `shutdown` on `globalThis` (`Symbol.for('stellaris-dashboard.stop')`);
`POST /api/stop` (`#lib/server/launcher.ts`) calls it 200 ms after answering, and Settings → Stop
and /setup show the button only when it is there (`vite dev` has none: 404). It is in `LOCAL_ONLY`
and passes `leadsToSetup`, so it works before the folders are set but never from another device
or site. Before loading the app, the launcher asks the 20 ports it would take for
`/.well-known/stellaris-empire-dashboard` (answered by the launcher itself); if one answers, it
opens the browser there and exits. Checked 2026-12-02 on Linux with a built app
(second start exit 0 and the URL; cross-site stop 403; stop 204, `stopped`, exit 0).

**The launcher listens before the app has loaded** (0.2.5): loading it reads every save to read
first (`docs/database.md`), up to minutes after a release that re-reads them, and a menu entry
has no window to show that. Until then it answers the mark (so a second start finds it, instead of
starting a second instance on the same DB), a page saying what the start does (the app's
`startNote()` through `Symbol.for('stellaris-dashboard.startNote')`, "reading saves: 20 of 56"),
reloading itself every 2 s, and a 503 to everything else (an open tab's event stream retries it,
`#lib/liveStream.ts`). The mark check waits 5 s per port: a start parsing on the main thread
answers late. Stopping during the start ends at the 5 s give-up: the save being read is read
again at the next start. Checked 2026-12-06 with a built app on 56 stale saves: at 20 read, the
page said "reading saves: 20 of 56", `/api/events` 503, the mark 200, a second start "already
runs", exit 0 at once; Ctrl+C at 12 read: exit 0 after 5 s, the DB intact.

**Opening the browser** (0.2.5, a Windows player's wish): the launcher asks the app
(`Symbol.for('stellaris-dashboard.opensBrowser')`, `opensBrowser()` in `app.ts`) once it serves:
always while `/setup` is needed (folders not set, or the start failed), else unless `--no-browser`
or `config.json`'s `openBrowser: false` (the checkbox on `/setup`). A second start of a running
dashboard always opens it. Checked 2026-12-06 with a built app: the setting off → "Not opening the
browser", off but no folders → opened, no config → opened.

## Package managers (2026-12-02)

**Homebrew: a formula in our own tap** (`mkoester/homebrew-tap`, `workspace_oss/homebrew-tap`;
`scripts/brewFormula.mjs`, tested; `scripts/package-managers.mjs --tap` hashes the released zips).
Which zip it installs follows where Homebrew has bottles (2026-12-02: `node` and `python@3.14`
for Apple silicon on macOS 15+ only, none for Intel any more — Intel macOS is Tier 3, Homebrew on
Intel ends in or after 2027-09): Apple silicon on macOS 15+ gets the `noarch` zip with brew's own
`node` and `python@3.14` (the user, 2026-12-02); Apple silicon on 13/14 and every Intel Mac get
the `macos-arm64` / `macos-x64` zip with its own Node and Python, since brew would compile both
there (the user: for hours on an old Mac). The wrapper runs whichever the install holds. The
choice is a Ruby `if` inside `on_macos`: Homebrew's style check refuses `url` and `sha256`
inside `on_arm` / `on_intel` (`rubocops/components_order.rb`; GoReleaser's formulae do the same).
Casks are the vendors' builds, unaffected. A formula, not a cask: Homebrew quarantines cask
downloads only, so no notarization (an official cask needs one since Homebrew 5). Its test runs
`--version` and the extractor's `--help` with the install's Python. Checked: the generator on
v0.2.4's real assets (hashes; a second run and `0.2.5-rc.1` refused), the bundled wrapper's shape
on Linux (start, both test steps, Stop). **Not yet on a Mac, and not even parsed as Ruby** (no
Ruby here): `brew install --build-from-source ./Formula/stellaris-empire-dashboard.rb` on an
Apple silicon Mac with macOS 15+ and on an Intel one, `brew test`, `brew audit --strict`, and
that the bundled Python runs without `start.command`'s quarantine clearing and `chmod`. The
first formula is 0.2.5's (0.2.4 has no `--version` and no `noarch` zip). Release step:
`RELEASE.md` step 7.

**MacPorts: a port in the official `macports-ports`** (`games/stellaris-empire-dashboard/Portfile`;
a self-hosted port repo would need every user to edit `sources.conf`). It fetches the `noarch` zip
(`package.mjs`: no runtimes) and runs it with MacPorts' `nodejs26` and `python314` (the user,
2026-12-02: the MacPorts way, best chance of acceptance). Prebuilt on 2026-12-02: `python314` for
Intel on every macOS, `nodejs26` for Intel on macOS 15 and 26 only (it compiles on Intel 13 and 14),
and for Apple silicon throughout — the reason to have MacPorts beside Homebrew, which ends on Intel.
`scripts/macportsPortfile.mjs` (tested) writes it, `scripts/package-managers.mjs --macports` with
the zip's rmd160, sha256 and size. No `test` phase: MacPorts runs it before activation, when the
wrapper's launcher is not under the prefix yet. Checked on Linux: the Portfile parses as Tcl, and
its `destroot` run for real (stubbed MacPorts commands, a fake prefix with the system's Node and
Python as `bin/node` and `bin/python3.14`) installs a wrapper that starts and stops the dashboard.
**Not yet** `port lint --nitpick`, `sudo port -vst install` on a Mac, nor the PR (a fork of
`macports/macports-ports` in `workspace_oss`, its upstream rules; the first PR adds the port, each
release one updating it). MacPorts also serves distfiles from its own mirrors, so GitHub sees only
part of its downloads.

**winget: the Windows installer** (`release/installer.iss`, Inno Setup 6). The release workflow's
Windows job builds `…-windows-x64-setup.exe` from the `windows-x64` zip; players can download it
directly too. Per user, no admin rights (`%LOCALAPPDATA%\Programs\Stellaris Empire Dashboard`),
with a Start-menu entry that runs `start.bat` in its console window and an uninstaller, which leaves
the history in `%APPDATA%` alone. An update replaces `app`, `extractor`, `node` and `python` whole
(`[InstallDelete]`). Its AppId never changes: winget and Windows know the install by it (the
manifests' `ProductCode` is the AppId plus `_is1`, a test checks both agree). The icon
`release/dashboard.ico` is `src/lib/assets/favicon.svg` at 16–256 px (`rsvg-convert` per size,
packed with Pillow). winget runs the installer with `/WINGET=1`, and only then does it write
`upgrade.txt`, which the launcher reads into `STELLARIS_DASHBOARD_UPGRADE` (`winget upgrade
mkoester.StellarisEmpireDashboard`); a directly downloaded installer keeps the notice's link to
GitHub. `scripts/wingetManifests.mjs` (tested) writes the version, installer and en-US locale
manifests (schema 1.10.0, `InstallerType: inno`, `Scope: user`); `scripts/package-managers.mjs
--winget <dir>` hashes the released installer, and `wingetcreate submit <dir>/X.Y.Z` opens the PR
to `microsoft/winget-pkgs`. Unsigned: a direct download meets SmartScreen ("More info" → "Run
anyway"); SignPath signs open-source projects for free, if that gets in the way. **Not yet run
anywhere**: neither Inno Setup nor the Windows job (no Windows and no Wine here). Check it with a
`vX.Y.Z-rc.N` tag (a prerelease: the job builds its installer too), then on Windows: install,
start from the Start menu, Stop, upgrade with the next one, uninstall; `winget validate` and
`winget install --manifest <dir>`.

**The update notice of a package-managed install** names the package manager's command:
the package sets `STELLARIS_DASHBOARD_UPGRADE` (the formula: `brew upgrade
stellaris-empire-dashboard`), and the tab bar's "vX available" then links to ⚙ Updates, which
shows the command with a copy button and the release notes, instead of to the zips; the console
line names it too (`upgradeCommand()`, `server/updates.ts`). The Portfile sets `sudo port selfupdate
&& sudo port upgrade stellaris-empire-dashboard`; the Windows installer writes it to `upgrade.txt` when
winget runs it. The Flatpak bundle sets none: it has no repository to update from, so its notice
links to the release page like a zip's.

**Flatpak: a bundle on the release page, not Flathub** (2026-12-02). `scripts/flatpakManifest.mjs`
(tested) makes the manifest, desktop file and AppStream metainfo; `scripts/flatpak.mjs` writes
them, with the icon (`src/lib/assets/favicon.svg`), beside the `noarch` zip; the release
workflow's `flatpak` job builds `…-linux-x86_64.flatpak` in Flathub's builder image
(`ghcr.io/flathub-infra/flatpak-github-actions:freedesktop-26.08`,
`flatpak/flatpak-github-actions/flatpak-builder@v6`). Players install it with
`flatpak install --user <file>`; the bundle names Flathub for the runtime. Before the build the
job copies the image's flatpak installations into the container's own layer: once Flathub's SDK
is newer than the image's, updating it in place fails with "Invalid cross-device link" and
flatpak-builder segfaults (rc.5 failed so, 2026-12-09).

- Runtime `org.freedesktop.Platform` 26.08 (Python 3.14, and `xdg-open` through the portal), Node
  from the SDK extension `node26`, copied into `/app/node` by its `install.sh`.
- Permissions: the network (the browser outside, the update check); read-only Steam
  (`xdg-data/Steam`, `~/.steam`, Flatpak Steam's `~/.var/app/com.valvesoftware.Steam`) and the
  game's user folder; read-write only `xdg-data/stellaris-empire-dashboard`, **the same folder a
  zip install uses**, so history moves between the two. Inside the sandbox `XDG_DATA_HOME` is the
  app's own, so `dataHome()` (`server/config.ts`) takes `HOST_XDG_DATA_HOME` or `~/.local/share`
  when `FLATPAK_ID` is set, for that folder and for finding Steam (`locate.ts`).
- A Steam library on another drive is invisible to it: /setup's error then names the
  `flatpak override --user --filesystem=<folder>:ro <id>` to run (`sandboxHint()`, `locate.ts`).
- **Why not Flathub** (its requirements, read 2026-12-02): every submission must be built from
  source, offline — no tool generates pnpm sources, and the extractor comes from another repo;
  the name must not carry a vendor's trademark ("Stellaris"); console software and thin launchers
  or web wrappers are refused, and this is a server that opens the browser. Each is a reviewer's
  call; the first is work, the second a rename.
- **Checked on Linux** (2026-12-02, the user's desktop, a local bundle of 0.2.5-SNAPSHOT): built,
  installed system-wide, started from the menu; /setup found the game and the user folders and
  named the host's data folder; a second start only opened the browser; Stop ended it (`flatpak
ps` empty). Not yet: the CI job (an rc tag), and reading saves inside it. Agents cannot build it
  (the sandbox cannot nest Flatpak's bubblewrap). To build locally:
  `flatpak install flathub org.flatpak.Builder`, then
  `node scripts/package.mjs --os noarch && node scripts/flatpak.mjs --zip dist/<name>-noarch.zip --out dist/flatpak && flatpak run org.flatpak.Builder --install-deps-from=flathub --force-clean --state-dir=dist/.flatpak-builder --repo=dist/flatpak-repo dist/flatpak-build dist/flatpak/io.github.mkoester.StellarisEmpireDashboard.json && flatpak build-bundle --runtime-repo=https://flathub.org/repo/flathub.flatpakrepo dist/flatpak-repo dist/stellaris-empire-dashboard.flatpak io.github.mkoester.StellarisEmpireDashboard && flatpak install dist/stellaris-empire-dashboard.flatpak` — a bundle, as players get it. The Builder's own `--system --install` fails at the end: as a Flatpak itself it cannot write the system installation (`open(O_TMPFILE): Permission denied`, 2026-12-02).

**At logout or shutdown** (2026-12-02) the launcher stops as on Ctrl+C: serving ends, the save
being read is stored, the DB closed. A hard kill loses nothing either (every write is one SQLite
transaction or a file renamed into place); the save being read is read again at the next start.

- Flatpak: one SIGTERM to the app's scope; its outer `flatpak run` dies, the dashboard inside
  finishes (the user, `systemctl --user stop app-flatpak-<id>-*.scope`: `Stopping …`, then
  `stopped`).
- Linux zip in a terminal: the terminal's SIGHUP and the session's SIGTERM arrive together. A
  second signal used to force `exit(1)`; since 0.2.5 only a second SIGINT/SIGBREAK does
  (`shutdown()` in `release/launcher.mjs`; SIGTERM + SIGHUP checked: exit 1 before, 0 after).
- macOS (zip, Homebrew, MacPorts): Terminal may ask whether to end the running process and
  cancel the logout; once confirmed, SIGHUP. Not checked.
- Windows (zip, installer): Node handles a console's close (SIGHUP) but probably not logoff or
  shutdown, so Windows ends the process without the clean stop. Not checked.

Each carries one version, so `maint/<game X.Y>` stays zip-only.

The version in the header and the zip names is `scripts/version.mjs` (decorated with git state;
a commit tagged `v<version>` counts as a release, since CI builds from the detached tag).
The launcher's start line names it and the head campaign's game version: `startVersions()` in
`app.ts`, handed over on `globalThis` by `hooks.server.ts`, as the app is a bundle of its own.
Before it prints that line and opens the browser, the launcher requests `/` once (warm-up: 0.36 s
cold, 0.09 s after, on a copy of the author's DB, 2026-11-15).
**Newer releases** (the user's ask 2026-11-19): `server/updates.ts` asks GitHub's
`releases/latest` (never a prerelease or draft) once the dashboard runs, then every
`updateHours` (a global setting like the theme, ⚙ Updates, default 3, 0 = never); a newer one shows
as a link beside the version and in the launcher's console. **Only a release build asks**
(`isRelease()`: an undecorated `X.Y.Z`) — a `develop` build (`-<hash>`, `-SNAPSHOT`) or an rc/beta
never does (the user: "ignore on develop"), so no test or dev server reaches GitHub. One timer per
process on `globalThis`, unref'd so a stop is not held up; the next check counts from the last one,
at most one interval away. Node's `fetch` ignores `HTTPS_PROXY` unless `NODE_USE_ENV_PROXY=1`: in
the sandbox it fails "fetch failed" (curl works), so check it there with that set.
Releasing: `RELEASE.md` — pushing a `vX.Y.Z` tag on `main` runs `.github/workflows/release.yml`,
which checks out the extractor at `extractorVersion` next to the dashboard, tests, packages and
creates the GitHub release with both zips and the `CHANGELOG.md` section as notes. A
`vX.Y.Z-rc.N` tag on `develop` (a release candidate, "X.Y.Z rc-N") and a `vX.Y.Z-beta.N` tag on
`open-beta` (the branch for a running open beta, "X.Y.Z vN (for Open Beta <openBeta>)", from
`package.json`'s `openBeta`) do the same as GitHub prereleases, their notes the `Unreleased`
section (`RELEASE.md`, "Three kinds of build"). The Windows zip
ran on a real Windows machine (2026-10-25, the user); Wine cannot start in the sandbox
(`wineserver` needs a writable `/tmp`).
