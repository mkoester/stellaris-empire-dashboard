# One build for every game version (instead of `maint/<game X.Y>`)

**Status: undecided, postponed** (the user, 2026-12-02: maybe until 4.7 comes out). This records
what was measured, so the decision does not start from scratch.

Today every older game version gets its own release line: `maint/4.5` here (0.1.x) and in the
extraction (`v0.1.29+4.5.4`). The lines share a player's DB, which needed line-qualified reader
keys and `OPENS_FROM` (`docs/database.md`, 2026-12-02), and every fix for 4.5 players is a backport
(`RELEASE.md` § Maintenance release). The alternative is one build that reads every game version
we track. It would also give each package manager a single version to carry (`docs/packaging.md`).

## What was measured (2026-12-02, develop 0.2.5-dev against `maint/4.5` 0.1.35)

**Extractor: works as it is.**

- The current extractor (`main`, 0.1.30) runs on the `stellaris-upstream` snapshot `game-v4.5.4`
  without an error, in 30 s.
- It builds the same 210 tables as maint's own 4.5.4 dump, and 208 of them have the same row count.
- The other two, `pop_faction_type` (21 → 42) and `faction_demand` (303 → 550), are a fix, not a
  fault. They gain 4.5's secret-society factions (`the_curtain_*`, `the_grand_dance_*`,
  `the_masquerade_*`, in `common/pop_faction_types/00_secret_societies.txt`), which maint does not
  have yet (0.1.30's faction fixes, still to be merged into `maint/4.5`).
- The 4.6-only tables (`ideology`, `tenet`, …) exist and stay empty.

**Save reader: only adds, nothing replaced** (`save.ts`, `save/`, `world.ts`, `types.ts`, `upgrade.ts`:
347 lines added, 109 removed, almost all of them reformatting):

- Ideologies and tenets are read with `?? {}` (`/ideologies/ideologies`, `/tenets`), and
  `ideologies()`/`ambitions()` skip what a save lacks. So a 4.5 save gives empty lists.
- Ancient Highway reads only its own flags and event targets (`ahw_*`): nothing in a 4.5 save.
- The xenophobe check widened from `(fanatic_)?` to `((fanatic|absolute)_)?`, which matches 4.5 too.
- `displayName` gained two keys (`ideology_ajd_keyword`, `ideology_single_word_format`) that a 4.5
  save never names.

**Game data: one formula changed, and it gives the same result on 4.5.** The ethic axis position
moved from `category_value - 2` to `±cost` by `category_opposite` (`gamedata.ts`). On the 4.5.4 data
both give the same position for all 17 ethics. Ideology data is read only when its tables exist
(`hasTable`).

**Pages: the one real piece of work.**

- Highway already has a page condition (`when: 'highway'` in `#lib/sitemap.ts`).
- Ideologies and ambitions have none, so a 4.5 campaign would show them empty. They need a
  condition too.
- The ethics page grew by about 330 lines (the ethics map, `#lib/ethicsMap.ts`). Not yet checked
  whether the map reads right on a 4.5 save.

**Companion mod:**

- `supported_version` names one game version (`v4.6.*`). `#lib/gameNote.ts` reads it for the
  warnings and the update notice.
- Its generated `sdash_tech_options.txt` lists 4.6's techs. The 4 that 4.6 added are harmless on
  4.5 only if `has_tech_option` with an unknown tech is merely false and not an `error.log` line:
  not checked.

## What it would take

1. Retire the extraction's `maint/4.5`: build a 4.5 dump with the normal extractor from the
   snapshot. Cheap, and it can come first, on its own.
2. Page conditions for ideologies and ambitions (by snapshot content or the data DB's game version),
   and check the ethics map on a 4.5 save.
3. `gameNote` and the update notice per campaign's game version instead of per build. The mod's
   `supported_version` as `v4.*`, once `has_tech_option` on an unknown tech is checked in game.
4. A test that reads a 4.5 save (a fixture from the snapshot's era) next to a 4.6 one.

Then `maint/4.5` here could stop at its last release. Players on 4.5 would take the newest build.

## Open questions for the decision

- Does 4.7 change the save format in a way that only _replaces_ (not adds)? That is the case one
  build cannot carry without branching code, and the reason to wait for it.
- How many players stay on an older game version? Download counts of the 0.1.x zips (the OSS stats
  project) would tell.
