# Releasing

`main` carries releases, `develop` the next one; every release is a `--no-ff` merge into `main`,
tagged `vX.Y.Z` (the OKF vault's procedure, `practices/git-and-workspaces.md`). `develop` already
carries the version being released (`package.json`). **Pushing the tag publishes the release**:
`.github/workflows/release.yml` checks the tag is on `main` and matches `package.json`, tests,
builds the zips (Windows, Linux, macOS arm64 and x64, and `noarch` without runtimes for MacPorts),
the Windows installer (a Windows job, Inno Setup), the Flatpak bundle (a job in Flathub's builder
image) and creates the GitHub release with this
version's `CHANGELOG.md` section.

1. **Extractor first**: the zips bundle `stellaris-data-extraction` at the tag `package.json`
   pins (`extractorVersion`), and a release build refuses any other. If the extractor changed,
   release it, then set `extractorVersion` to its new tag. **Check what the pin lacks**: run
   `git log <extractorVersion>..develop` in the extractor, then look for whatever those commits
   add that the dashboard reads (tables in `server/gamedata.ts`, fields such as an outcome's `d`).
   0.2.1 found the pin two releases behind: v0.1.25, while the Ideologies tab needed v0.1.26's
   tables and the frontier needed unreleased outcome fields (2026-11-26). For a `vX.Y.Z` the workflow runs that
   tag's `scripts/release-check` and fails on a stale dump or one from a game beta (prereleases
   skip it); tags before v0.1.6 have no such script, so pin a newer one.
2. On `develop`, everything committed: in `CHANGELOG.md`, turn `Unreleased` into
   `## [X.Y.Z] - <date>` (own commit) — the release notes come from that section. Feature
   commits do not always add to it: write what is missing from `git log vX.Y.Z-1..develop`
   (0.1.26 had no `Unreleased` at all, 2026-11-17).
3. Merge into `main` in a short-lived worktree — the main checkout stays on `develop` (workspace
   `AGENTS.md`): `git worktree add ../worktrees/stellaris-empire-dashboard@main main`, there
   `git merge --ff-only origin/main && git merge --no-ff develop -m "Release vX.Y.Z (merge develop)"
&& git tag vX.Y.Z`, then `git worktree remove` it (v0.2.3, 2026-11-28; the local `main` exists,
   so no `-b`). The local `main` lags `origin/main` after a
   release tagged in a clone (step 4): on 2026-11-15 it still sat at v0.1.15, 7 commits behind.
4. Optional, before pushing: `node scripts/package.mjs --os linux` on that clean `main` and a smoke
   test (unzip into a temp dir, `XDG_DATA_HOME=<temp> ./start.sh`, pick the folders, open a few
   tabs). **The extractor's checkout must sit on the pinned tag** — the tag existing is not enough
   (`… is on no tag` while it is on `develop`): check out `vX.Y.Z` in
   `../stellaris-data-extraction` for the build, back to `develop` after. To skip `/setup` (e.g. driving it with `curl`),
   write `<temp>/stellaris-empire-dashboard/config.json` = `{"gameDir": …, "userDir": …}` first and
   start with `BROWSER=true`; the launcher prints its URL (checked 2026-10-31 for v0.1.4). Stopping
   it while it extracts a campaign's data in the background logs "extraction with mods failed …
   (exit null)": the killed extractor, not a fault (v0.1.15, 2026-11-12). In Claude Code's sandbox
   the Node download needs `NODE_USE_ENV_PROXY=1` and `nodejs.org` allowed (the vault's
   `claude-sandbox` skill), and pnpm's "Could not lock the dependency install" before the build is
   harmless in a clone (v0.1.18, 2026-11-15).
   **Before tagging for real** (v0.1.8, 2026-11-01): clone both repos into `$TMPDIR`, commit the
   pending changelog/pin there and make the tags in the clones only — a clone of the local
   checkout has no `main` (the checkout knows it only as `origin/main`): `git fetch <checkout>
  refs/remotes/origin/main:refs/heads/main` in the clone first (2026-11-14); give the dashboard clone a
   **copy** of `node_modules` (`cp -a`, 168 MB) — a symlinked one makes the build's pnpm want to
   reinstall (`ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`). The Windows zip on a Windows machine, the Mac zip for its architecture on a Mac (copy a few
   saves over; the game need not run there), when the launcher or packaging changed.
5. `git checkout develop`, bump the patch in `package.json`, commit `chore: version bump (vX.Y.Z+1)`.
6. Publish (by hand): `git push origin main develop`, then `git push origin vX.Y.Z` — the workflow
   does the rest (Actions tab). A failed run leaves no release: fix, move the tag only if it was
   never published (`git tag -f`, `git push -f origin vX.Y.Z`), or release the next patch.
7. Once the release is out, the package managers (`vX.Y.Z` on `main` only: the script refuses a
   prerelease, and the formula and Portfile anything not later than their own, so a
   `maint/<game X.Y>` release never takes them back):
   `node scripts/package-managers.mjs --version X.Y.Z --tap ~/Projects/workspace_oss/homebrew-tap --macports ~/Projects/workspace_oss/macports-ports --winget $TMPDIR/winget`
   (sandbox: `NODE_USE_ENV_PROXY=1`, allow `github.com` and `release-assets.githubusercontent.com`).
   Then commit and push the tap; for MacPorts, a branch in the fork, `port lint --nitpick` and
   `sudo port -vst install` on a Mac, and a PR to `macports/macports-ports` titled
   `stellaris-empire-dashboard: update to X.Y.Z`; for winget, `wingetcreate submit <dir>/X.Y.Z`
   (needs a GitHub token; the first one adds the package). Until each is merged, its upgrade
   command finds nothing new while the dashboard already announces it.

## Three kinds of build, by branch

Each is a tag the workflow builds and publishes; the title is the release's name on GitHub.

| Branch      | Tag             | Release title                                           | Notes from        |
| ----------- | --------------- | ------------------------------------------------------- | ----------------- |
| `main`      | `vX.Y.Z`        | Stellaris Empire Dashboard X.Y.Z (vG)                   | `## [X.Y.Z]`      |
| `develop`   | `vX.Y.Z-rc.N`   | Stellaris Empire Dashboard X.Y.Z rc-N (vG) (prerelease) | `## [Unreleased]` |
| `open-beta` | `vX.Y.Z-beta.N` | Stellaris Empire Dashboard X.Y.Z vN (for Open Beta B)   | `## [Unreleased]` |

Every release's notes open with the game it was built for (`scripts/game-version.sh`): a beta
build's `openBeta`, else the bundled extractor's `sql/stellaris.sql` `meta.game_version` ("Built for
Stellaris Cygnus v4.5.2 (9776)."), and a regular build's or release candidate's title its version
number, vG (`v4.5.2`; the step fails without one).

**A prerelease needs a non-empty `## [Unreleased]` section** — right after a regular release there
is none, and the run fails at its last step, after building everything (caught by a dry run before
the first beta build, 2026-10-31). **Dry run before pushing a new kind of tag**: clone the branch
into `$TMPDIR` with the extractor's pinned tag beside it, commit and tag there,
`git update-ref refs/remotes/origin/<branch> HEAD`, then run the workflow's check step (its `run:`
block, with `GITHUB_REF_NAME`, `GITHUB_SHA`, `GITHUB_ENV` set), `node scripts/version.mjs` and the
notes commands; a tag off its branch and one without `openBeta` must be refused.

X.Y.Z is always `package.json`'s version, N counts from 1 per X.Y.Z, B is `package.json`'s
`openBeta` (the game's beta version, e.g. `4.5.3`; set on `open-beta` only — a beta tag without it
fails). The workflow refuses a tag that is not on its branch or does not match the version. Every
kind bundles exactly the pinned extractor (`extractorVersion`), so a build needing unreleased
extractor work needs an extractor tag first.

## Maintenance release (an older game version)

Whether one build could serve every game version instead (postponed, maybe until 4.7):
`docs/one-build-for-all-game-versions.md`.

Players who stay on an older game (Steam's Betas list rolls it back) get a line of their own: a
branch **`maint/<game X.Y>`**, named after the game version it serves, not the dashboard's own
(`maint/4.5`: the 0.1.x line, cut from v0.1.31, the last release for 4.5), its worktree
`worktrees/stellaris-empire-dashboard@maint-<game X.Y>`. Fixes are cherry-picked
from `develop`; nothing goes back. A release there is a plain `vX.Y.Z` tag like `main`'s: the
workflow accepts a tag on `main` or on any `maint/*` branch, and publishes a `maint/*` one as a
regular release **never marked "Latest"** (`--latest=false`): the in-app update check offers
"Latest" to everyone, and it must stay the current game's line (2026-11-28).

**What `maint/4.5` can take** (the 0.1.35 backport, 2026-11-29): since then it bundles the extractor's
own 4.5 line, `v0.1.29+4.5.4` (extraction `RELEASE.md` § Maintenance line), so every table
`develop` reads exists for 4.5 too — 4.6 ones empty. Only what is 4.6 stays on 0.2.x: ideologies
(the federation candidates' Ideology column too), ambitions, the ethic axis change and the ethics
map on it, Ancient Highway (the mod needs 4.6). A backport drops those pages from `#lib/sitemap.ts` and `#lib/menu.ts`
(`sitemap.test.ts` names any panel that differs) and numbers `READER` above the line's own (78 → 79
for the event chains, not `develop`'s 81; the stored key names the line, so the numbers may
collide: `server/readerLine.ts`). **A migration on `develop` is backported at once, in the same
order**, used there or not: the lines share a player's DB, and a line that lacks a step refuses it. Work it out in a clone in `$TMPDIR`: cherry-pick oldest
first, keep the line's side of `CHANGELOG.md`, `AGENTS.md` and `docs/` (the line writes its own),
rewrite the clone's committer to the user's identity before the worktree pulls from it.
The 0.1.35 backport (29 picks, 2026-11-29): each `READER` bump becomes the line's next number with
the pick's own entry (79 → 85); a conflict where the pick only adds lines takes both sides, one
where both sides rewrite the same lines is resolved by hand — `app.ts`'s save-reading `prepare`
on `develop` merges a mod's texts (`modContentOf`, Ancient Highway's mod content), which the line
has not, and taking both sides there broke the build. `rerere` is on: a resolution recorded for
one pick is applied to later ones silently, so read each pick's resolved spots. A pick of
federation code drops what reads ideologies (`#lib/ideologies.ts` is not on the line). For
svelte-check, give the clone a copy of the worktree's `node_modules` (`cp -a`): with a symlink it
fails with the `./$types.js` errors below, with a copy it passes. The 0.1.36 backport (25 picks,
2026-12-09) took the start-up and history work (in-memory history, the progress page,
Pdx-Unlimiter): it builds on the packaging commit's app side (Stop, one instance) and the
Flatpak path detection, so those came along; the package-manager scripts, the `noarch` zip and the
release workflow's installers stayed off the line. A pick that `git status` shows as clean was
already on the line without `-x` (the save-version note). The end check:
`scripts/check-pages.mjs` on a copy of the released zip's 4.5.4 dashboard DB (`AGENTS.md`,
"Checking a change") with the line's extractor's SQLite — its snapshots predate the new reader
fields, so it shows pages render, not that they read new saves right.

A fix meant for both lines goes on `develop` as a commit of code and tests only: `CHANGELOG.md`
and `AGENTS.md` differ between the lines, so they go in a commit of their own on each, and the
cherry-pick (`-x`) applies cleanly. A cherry-pick that carries `CHANGELOG.md` anyway puts its
entry under the line's last released version, which has no `Unreleased` section (the save-version
note, 2026-11-29, also conflicting on imports the lines no longer share). Check the patch beforehand on a copy, never in the worktree:
`git archive maint/<game X.Y>` into `$TMPDIR` with the worktree's `node_modules` symlinked in,
`git apply`, then vitest and eslint. svelte-check fails in such a copy with hundreds of
"Cannot find module './$types.js'" errors, which come from the copy, not the patch (the live-stream
fix, 2026-11-28).

1. In the worktree, everything committed: `CHANGELOG.md`'s `## [X.Y.Z] - <date>`, `package.json`'s
   version X.Y.Z (the line's next patch; no bump after), the pinned extractor unchanged unless
   that game's data needs a fix (then an extractor maintenance tag first).
2. `git tag vX.Y.Z`, then publish (by hand): `git push origin maint/<game X.Y>`, then
   `git push origin vX.Y.Z`.
3. Check on GitHub that the current line's release is still "Latest". If not:
   `gh release edit <its tag> --latest`.

## Release candidate (from `develop`)

A build for testers before a release: no merge, no `CHANGELOG` heading, no version bump.

1. **Extractor**: `extractorVersion` must name a tag (`develop` needing unreleased extractor work:
   release the extractor first). Pin the newest extractor release, even when the dashboard reads
   nothing new from it, so testers try what the release will ship: its text fixes show up anyway
   (rc.4 took v0.1.32 for ~400 modifier labels, 2026-12-08).
2. On `develop`, everything committed: `git tag vX.Y.Z-rc.N`.
3. Publish (by hand): `git push origin develop`, then `git push origin vX.Y.Z-rc.N` — a GitHub
   prerelease (not "Latest"), zips named `…-X.Y.Z-rc.N-…`.
4. Check (works from the sandbox, keyless): `api.github.com/repos/mkoester/stellaris-empire-dashboard/releases/tags/<tag>`
   (title, `prerelease`, the seven assets, sizes near the last rc's), `…/releases/latest` still
   the last regular release, `…/actions/runs?head_sha=<sha>` then `…/actions/runs/<id>/jobs`
   (release, flatpak, installer, publish). That the pinned extractor is bundled: unzip the
   `noarch` zip and `diff -rq` its `extractor/extractor` with `git archive <extractor tag> extractor`.
5. A failed job leaves no release (`publish` waits for all three). Its log needs a token (the API
   answers 403 without): the user runs `gh run view <run id> --log-failed | tail -60`. Rerun only
   a flake (`gh run rerun <id> --failed`); after a fix on `develop`, tag the next rc, never move
   the pushed tag (rc.5 failed in the Flatpak job and has no release; rc.6 followed, 2026-12-09).

## Beta build (a game's open beta)

For players on Steam's `stellaris_test` branch. Work specifically for a running open beta lives on
the branch **`open-beta`** (cut from `develop`, `develop` merged in as needed); its builds are
**prereleases** tagged there: no merge into `main`, no `CHANGELOG` heading — the release notes are
its `Unreleased` section.

1. **Extractor first**: a beta tag on its `open-beta` (its `RELEASE.md`), unless the beta needs no
   extractor change; pin that tag in `extractorVersion` on `open-beta`. No change = the released
   extractor already reads the beta: v0.1.7-beta.1 (4.5.3, 2026-10-31) pinned v0.1.6, whose
   4.5.3 fixes had gone in through `develop`; v0.1.8-beta.1 pinned v0.1.7. To check, with the
   beta installed: `git archive vX.Y.Z | tar -x -C $TMPDIR/ext` from the extractor, then
   `python3 stellaris-extract.py <game dir> --out $TMPDIR/ext/b.sql --sqlite $TMPDIR/ext/b.sqlite`
   there (not `python3 -I`, which drops the script's folder from the path: `No module named
'extractor'`), and read its `meta.game_version` and the civic and origin counts. Then extract the same beta
   files with the extractor the last beta build pinned and compare the two SQLite files table by
   table — tables and columns gone, row counts, NULLs per column: a change must be a gain
   (v0.1.10 against v0.1.7 on 4.5.3 build 7793, 2026-11-01: one table more, ~40 names filled).
2. On `open-beta`, once per beta: `"openBeta": "4.5.3"` in `package.json` (the game's beta
   version, as the release title shows it), committed.
3. On `open-beta`, everything committed: `git tag vX.Y.Z-beta.N` (X.Y.Z = `package.json`'s
   version, N counting from 1). The zips are named `…-X.Y.Z-beta.N-…` and a beta build refuses an
   unpinned extractor just like a release.
4. Publish (by hand): `git push origin open-beta`, then `git push origin vX.Y.Z-beta.N`. The
   workflow checks the tag is on `open-beta`, and marks the GitHub release a prerelease (not
   "Latest"), titled "Stellaris Empire Dashboard X.Y.Z vN (for Open Beta 4.5.3)".
5. When the game patch goes live: `git checkout develop && git merge --no-ff open-beta`, drop
   `openBeta` from `package.json`, the extractor's release pinned again (a `vX.Y.Z` tag, not a
   beta one), then the normal release above. **Keep `open-beta`** and its worktree: open betas
   come several times a year. For the next one, bring it up to date with
   `git merge --ff-only develop` in its worktree.
   No version bump after a beta tag.
