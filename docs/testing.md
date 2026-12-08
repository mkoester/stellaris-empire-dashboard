# Testing: DB copies, replays and throwaway games

How to check a change end to end on a DB copy, replay a live month, read a save ad hoc, and the throwaway games with their console commands. Read before any end-to-end or in-game check. _Moved verbatim from `AGENTS.md` on 2026-11-14._

`STELLARIS_TEST_SAVE=<.sav>` enables the real-save test in `save.test.ts`; vitest swallows its
`console.log` dump unless run with `--silent=false`. Its assertions fit our 4.5.2 campaign (a
4.0.1 save fails one); for an ad-hoc look at any save, a throwaway `src/lib/server/*.test.ts`
calling `readSave`/`toSnapshot` (and `loadGameData` for the data DB) works — delete it after.

**A change to the save reader that must not change its output is checked on real saves, old tree
against new** (2026-11-15, the split of `save.ts`): `git archive develop src package.json | tar -x`
into `$TMPDIR` with `node_modules` linked, then one Node script per tree that imports
`src/lib/server/save.ts` and `gamedata.ts` (Node runs the `.ts` files as they are), reads the same
saves with `loadGameData(<data DB>)` and writes each snapshot's JSON; `diff` them. Read each save
alone _and_ after another: that comparison is what showed the old reader's names following the
save read before, which no unit test could see (each sets its own state).

**Tests of a server module that reads the process-wide state** (`getDb()`, `getGameData()`) set
`globalThis.__stellarisDashboard` before a dynamic `import()` of the module — `planner.test.ts` is
the pattern, with an in-memory DB and only the game data fields its goals read. This is also why
vitest keeps one worker per file (`isolate`, its default): with shared workers that state would
leak between test files.

**Checking a change end to end: run against a copy of the DB**, never the real one (history — a
dev server ingests saves and moves the head). On the Linux game machine the one in use is
`~/.local/share/stellaris-empire-dashboard-test/` (every campaign, the nomad Roaming Korinth
included, 2026-10-31) — on mkTuxedoCachy from the 4.6 campaign until 2026-11-26 (`sdash` writes
`-test`, its default `--db-dir`; since then that campaign runs on `-beta-live`, `AGENTS.md`; the released zip's own `~/.local/share/stellaris-empire-dashboard/`
was the one in use until 2026-11-22 and is stale since); find the one in use with `sdb <campaign>
--db <file>`, the newest "recorded"; on the game machine the released zip's is stale since
2026-10-18
(UNE 3 alone: an exploration that read it reported the nomad campaign missing); on a Mac in `~/Library/Application Support/stellaris-empire-dashboard/`. **Take the copy with
`sqlite3 <db> ".backup '<copy>'"`** (consistent while the dashboard writes); **once the dashboard
is closed, open the source as `file:<db>?immutable=1`**: with no `-shm` left, SQLite must create
one beside the DB, which the sandbox cannot, and every open fails "unable to open database file"
(2026-11-16). Or copy `dashboard.sqlite*` (WAL files included) to a
temp dir, start `pnpm dev` with `DASHBOARD_DB` pointing there and the real save dir (or a copy of
one campaign's folder, so a READER bump re-reads only that campaign — it then logs "cannot read
the launcher's playsets" on every read: no launcher DB beside the copy, 2026-11-18; harmless except that no mod's texts load, so what a mod adds is named by its keys — `resolution_ahw_share_charts`, "ahw portal 2", 2026-11-26), then request
pages and `/__data.json` with curl (to only read what the copy holds, point `STELLARIS_SAVE_DIR` at an
empty folder: nothing is ingested, the head stays) and stop the server — all in one command where the sandbox gives
each command its own network namespace. `__data.json` is devalue-encoded: decode the last node's
`data` with `unflatten` from `node_modules/.pnpm/devalue@*/node_modules/devalue/index.js` (a
`node --experimental-strip-types` script can import the pure `src/lib/*.ts` to recompute from it).
A profile switch is flipped on the copy with `PUT /api/settings` (`{"display":{…}}` — **it replaces
the whole `display`**, `parseDisplay()` defaulting what is left out, so send every switch the check
needs in one PUT, the gates `showSpoilers` / `showCheats` included (2026-11-07: a second PUT for the
cheat silently switched the spoiler off), with the
page's `?node=`) — **the body replaces the whole `display`**: send every switch wanted at once
(with its gate, `showSpoilers` / `showCheats`), a second PUT turns the first one's off. **A
campaign that is not the head is read in the background and never becomes the head** ("late
node" in the log, a few seconds after start): request its pages with `?node=<its tip>` (`SELECT
max(id) FROM node WHERE campaign LIKE '<folder>%'` on the copy), or they answer for the head's
campaign — 200 and plausible (2026-11-07: the highway tab hidden, its data empty). **A `?node=` the copy lacks serves another node silently** (the dev server reads new saves into its copy, so ids found in an earlier copy may not exist in a fresh one — 2026-11-12): check the decoded `tip` before trusting a page. A save-wide question (every colony across the history) is quickest as a
throwaway `src/lib/server/*.test.ts` over the copy: set `globalThis.__stellarisDashboard = {
updates, status, explanations: {}, gameData: loadGameData(<data DB>) }` before importing
server modules that call `getGameData()`/`getExplanations()` — delete it after. **To find where
a page hangs**, call its server function from such a test under `timeout 150` and log each step's
time with `appendFileSync` to a file: vitest holds a test's console output, and `timeout` killing
it loses all of it (2026-11-06, Roaming Korinth's planner: `plannerPage` → `suggestions()` →
`display()` per body).

**Replaying a live month** (what a player sees as the mod's line and then the autosave arrive):
on the copy delete the nodes after the one to start from (`snapshot`, `node`, the later saves'
`save_file` rows; `state.head`), give `STELLARIS_SAVE_DIR` a folder holding only the saves up to
it and `STELLARIS_GAME_LOG` an empty file; once the server is up, append the month's `SDASH|2|…`
lines (the real log's, or written from a snapshot's stockpile and balance — `parseLine()` needs
only the `SDASH|` part), fetch `__data.json`, then copy the next autosave in and fetch again. The
save merges into the log month's node (same id, same tip). 2026-10-25: every state rendered 200
server-side; a browser-side error needs a browser, which the sandbox cannot start.

## The page check: open tasks (the user's, 2026-11-19)

`scripts/check-pages.mjs` (`AGENTS.md`, "Checking a change") runs only on a player's real dashboard
DB for now, so its result depends on whose DB and which campaigns.

- [ ] **A test DB**: a small dashboard DB in the repo (or built by a script from throwaway-game
      saves) that covers the page variants — a settled empire with colonies, a nomad, a custom tab
      (`/tab/[id]` is never reached today), a multiplayer or Ironman campaign — so the check runs the
      same for everyone and in CI.
  - [ ] **Keep it up to date**: a migration (`MIGRATIONS` in `db.ts`) or a `READER` bump must
        bring it along — decide how (regenerate from its saves, or migrate it on open and commit).
- [ ] **Run it before a release, not on every change**, if it stays slow (about 2 min for 450
      pages, 2026-11-19): a step in `RELEASE.md` (or the release workflow, once the test DB exists).

## Measuring a page

How 0.1.18's speed-up was found (2026-11-15): reading the code suggested a warm-up, the profile
showed two queries. Measure the packaged path, not `vite dev`:

1. `node_modules/.bin/vite build`; a folder holding a copy of `release/launcher.mjs` and a symlink
   `app` → `build/` runs it as a zip would.
2. A consistent DB copy, WAL included: `VACUUM INTO '<copy>'` from a read-only `node:sqlite`
   connection. A copy of an older schema also runs the new migration, with its backup beside it.
   **In the sandbox that open fails** ("unable to open database file", 2026-11-15) where the DB's
   folder is not writable — the released zip's `~/.local/share/stellaris-empire-dashboard/` on
   mkTuxedCachy; a WAL database needs its `-shm` beside it even to read. With the dashboard
   stopped (no `-wal` file left) a plain `cp` of `dashboard.sqlite` is consistent; otherwise copy
   all three files to `$TMPDIR` and `VACUUM INTO` from that copy.
3. One command: start the launcher with `DASHBOARD_DB`, `STELLARIS_SAVE_DIR`,
   `STELLARIS_DATA_DB` (one of `data/*.sqlite`), `XDG_DATA_HOME=$TMPDIR/…` and a `PORT`; wait for
   `every campaign is up to date` in its log (until 0.2.4, **a catch-up re-reading saves made
   requests ~1.5 s and drowned every other effect**; since 0.2.5 the app answers only after it,
   the launcher's starting page before), time each route twice with `curl -w '%{time_total}'`, then
   `kill -INT` the launcher.
4. To see where the time goes, start it with `node --cpu-prof --cpu-prof-dir=<dir>`, request one
   page ~15 times, stop it, and sum the profile's `samples`/`timeDeltas` per function (self and
   total time). A cost every route shares sits in `+layout.server.ts`. **Profile the launcher,
   not `vite dev`**: vite under `--cpu-prof` wrote no profile on `kill -INT` (2026-12-06).
   **A page that got slow with no code change: look at the data first** — snapshot sizes per game
   year (`length(json)` by `substr(node.date,1,4)`) and the largest fields of the newest one
   (`json_each(json)` by `length(value)`). 2026-12-06: ~7 s a page was a late-game campaign's
   2 MB snapshots (4870 planets in `expansion`), parsed whole on every request, not the parallel
   reading suspected first; the cure was `history()`'s cache (`AGENTS.md`).
5. A suspect query: `EXPLAIN QUERY PLAN` and a timed `prepare().all()` on the copy, before and
   after a candidate `CREATE INDEX`. SQLite takes an expression index only when the query cannot
   use another one first (`+n.campaign`, `campaignIronman`).
6. **Diffing renders before and after** (old code in a copy of the tree: `git ls-files` copied,
   the changed file from `git show HEAD:…`, `node_modules` symlinked, the parse worker bundle
   copied; both on copies of one DB, each its own `vite dev` port): besides `version` and `at:`,
   mask every 13-digit epoch number — `__data.json` carries the `at` stamp as a bare value — and
   the version label (a tree outside git shows `v0.2.5`, not `v0.2.5-SNAPSHOT`). Control: two
   different nodes must still differ.

## Testing in a throwaway game

**Reading a save ad hoc** (a number the tabs do not show yet): a throwaway script in
`src/lib/server/` (so `#lib` imports resolve) that runs `readSave` + `toSnapshot`, started with
`node` and deleted after — call `setPrescriptedNames` first, or prescripted names read as their keys
("planet name zrobots" for Yorphia). Never regex a fixed window of the raw `gamestate` from a
country's start: it runs into the next country's block and reads their values (2026-10-24: a
"lost" silo that was there all along) — bound the block by its braces, or use the snapshot.
A raw search over a 4.6 gamestate (45 MB) is quickest with `grep -n -a` for the keys, then `sed -n`
the line range: a Python regex that walked every country block ran past two minutes
(2026-11-24). The nearest line above a hit that matches `^\t<id>=$` names the country it sits in.

**Benchmarking save ingestion**: `node --experimental-strip-types scripts/bench-save-reading.mjs
--saves <save games directory> [--workers 2,4]`. It runs the ordered sequential baseline and each
worker count in a fresh Node process, parses all saves in the selected directory, serializes
`record()` through one in-memory SQLite connection, and verifies matching snapshot hashes and node
counts. Parsing runs in a bounded window that can cross campaign boundaries while commit order
stays fixed; the report includes the maximum number of campaigns parsed at once. It separates
read/parse work, serialized DB writes, head-campaign readiness, peak RSS and an injected live-save
latency while a second campaign is catching up. It uses
`NO_READING_DATA`: game-data extraction, per-campaign mod names and entry-event data are outside
this parser benchmark. Use a stable copy of the save directory; a game can rotate autosaves while
the benchmark runs, and files that change during a run make it fail.

Observed 2026-11-29 on Node 26.13.1 with 16 logical CPUs, 127 saves across five campaigns:
sequential runs took 204–276 s (head campaign ready in 168–228 s, peak RSS 746–774 MiB), two
workers took 139 s (head ready in 114 s, 1,438 MiB), and four took 85 s (head ready in 70 s,
2,363 MiB). The baseline varied substantially between runs. Snapshot hashes matched and all modes
recorded 126 nodes; workers reached two and three simultaneous campaigns respectively. The
injected live-save latency was 4.16 s sequential, 2.96 s with two workers and 3.37 s with four.
SQLite writes took 2–3 s, so save parsing is the main cost. Parallel parsing is useful for a large
backfill, with a substantial memory cost; this benchmark does not choose a production worker count.

The application now defaults to two parse workers and at most two campaigns being processed at
once (both configurable on `/setup`, from 1 to 8). Worker count is capped at the parallelism
available to Node on the machine. Raising either can shorten a large backlog when CPU is available, but
each active parser adds memory pressure; a four-worker run used about 2.3 GiB peak RSS on this
corpus, compared with about 0.75 GiB sequentially. Campaign concurrency controls how broadly
backfill work is spread; worker count controls the maximum simultaneous parsing work. Neither
setting creates more CPU capacity, and higher values can make the game and other applications less
responsive. A user with limited free memory should start at the defaults or lower workers; a user
with spare CPU and memory can increase workers gradually and watch the result during the initial
backfill.

The helper `scripts/save-reading-worker.mjs` is the worker-thread entry point used by
`scripts/bench-save-reading.mjs`. It receives a file path and campaign name, runs the same save
parser and snapshot conversion as the main process, and returns the result for the benchmark to
commit. It is separate from the production worker bundle (`src/lib/server/save-worker.ts`), which
the app build emits alongside its server chunks. The benchmark does not exercise application
setup, UI, campaign preparation, refresh/re-read paths, shutdown behaviour, or watcher scheduling.
It demonstrates parser cost and a possible speed/memory tradeoff, not an end-to-end production
result.

To repeat the measurement, point `--saves` at a **copy** of a directory with representative saves;
the script launches child processes and temporary SQLite databases. `--workers` accepts a
comma-separated set of counts (for example `--workers 2,4`); the sequential run is always included.
The script also runs an injected live-save priority scenario for each mode and checks snapshots
against the sequential baseline. It reports an error if the corpus changes during a run or if
snapshots/node counts differ. `scripts/save-reading-worker.mjs` is not run directly. Keep the two
scripts together because the benchmark resolves its worker path relative to its own URL.

The setup page shows processor and memory figures using Node's [OS APIs](https://nodejs.org/api/os.html):
`os.cpus().length` is the logical processor count, `os.availableParallelism()` is the parallelism
recommendation, and `os.totalmem()` / `os.freemem()` report total/free system memory. These values
are context, not a promise about resources available to the dashboard: containers, virtual
machines, memory pressure and other running applications can change what the process can use.
“Free” is the OS-reported free amount, not a guarantee that all of it is available for this app.
Use a live monitor while a backfill runs.

To open a monitor and what to inspect:

- **Windows:** press `Ctrl`+`Shift`+`Esc` for [Task Manager](https://support.microsoft.com/en-us/accessibility/windows/keyboard-shortcuts-in-windows).
  Open **Performance** to see CPU,
  logical processors and memory; use **Processes** to find the dashboard and check its CPU and
  memory use.
- **macOS:** press `Command`+`Space`, type **Activity Monitor**, and press Return. See Apple's
  [Activity Monitor guide](https://support.apple.com/guide/activity-monitor/welcome/mac). **CPU** shows
  processor activity; **Memory** shows memory pressure and process use. Search for the dashboard
  process to inspect its use.
- **Linux:** open the desktop's application menu and search for **System Monitor** (the name and
  location depend on the desktop). Its Resources view shows CPU and memory, and its process list
  can be sorted by CPU or memory. From a terminal, `top` is commonly available; `htop` is an
  optional alternative if installed. GNOME documents [System Monitor](https://help.gnome.org/gnome-system-monitor/).
  Check the dashboard process as well as overall system use.

For tuning, if CPU remains busy and memory pressure is comfortable, increase workers one step and
compare. If the game stutters, the system reports low available memory, or swapping rises, reduce
workers. The workers read the start's saves before the server listens, and stay up for re-reads
and the archive (`docs/database.md`); a batch parses twice the worker count ahead of the ordered DB writes (`readAll`), so completed snapshots do
not pile up. Each start logs what it reads with and where to change it, and warns about a value in
`config.json` it ignores:

```text
reading saves: 7 parse workers (8 cores, 16 threads, 16 available to Node)
  change it on the dashboard's /setup page ("Save reading performance"), or in <app dir>/config.json: …
```

A worker failure logs that reads fall back to the main thread. Node counts threads, not cores
(`os.cpus()`, `os.availableParallelism()`): the cores come from `cores.ts` — Linux's
`/sys/devices/system/cpu/cpu*/topology/core_cpus_list`, macOS `sysctl hw.physicalcpu`, Windows
`Win32_Processor.NumberOfCores` through PowerShell; only the Linux one is checked (this machine,
Ryzen 7 4800H: 8 cores, 16 threads, as `lscpu` says).

End to end (2026-11-29, this machine, 130 saves in five campaigns, 459 MB, a fresh DB, `vite dev`
until "every campaign is up to date"): 7 workers and 3 campaigns took 67 s with the lanes after
the head campaign, 59 s with `shareWorkers` (the 30 saves of the other four campaigns all read
while the head campaign's 99 were), the main thread alone 258 s; all three built the same graph
(129 nodes, campaign, seq, date and parent seq compared). (`shareWorkers` and the per-campaign lanes are gone
since 0.2.5: the start reads campaign after campaign, each with every worker.)

**The current throwaway game** (2026-10-24): `yorphianextractorate_888024433` (Machine
Intelligence, Shroud-Forged; companion mod 0.5.0). Holds: console stockpiles, a planet and a
starbase Resource Silo, Construction Templates, Mega-Engineering, the galactic market founded from
the console (we host; with no Galactic Community we alone have access), two 1000-energy gifts to Lahtrepian (9), the first accepted 2201.06.01 (+41; 39 from
2202.06.01; the second gift: 78; 76 from 2203.06.01 — the first gift's date holds). Since 2026-10-24
it runs on the native build: its saves are in the native user dir (workspace `AGENTS.md`).

**The second throwaway game** (2026-11-05): `federatedtheianpreservers_-1907099999` (Lithoid,
oligarchic, fanatic materialist, pacifist → xenophile by console 2214; Ensign — not Cadet, whose
+50 % to every job blurs output checks), dashboard DB `sdash --db-dir throwaway`. Holds: research
agreements with two empires on one tech (2200.06–2201), migration treaties since 2200.10, a second
colony Curiel (arid, by console), Mineral and Energy Shortages from 2219. Lessons: **pick a tech in
every area before measuring research speed** — an empty queue stores the points, and stored points
spoil the measurement for months; **`fast_forward` writes no autosaves** — only the companion
mod's months arrive, which carry no colonies or species: make a manual save at the end. Console
recipes: `stellaris-modding-insights/docs/07-debugging-and-console.md`.

New save shapes come from **throwaway games with console cheats, never the real campaign** (its
history lives only in the DB), against a **separate `DASHBOARD_DB`**, the companion mod on (cheats
end achievements anyway). Per topic a manual save before and after, diffed in `$TMPDIR`, plus a
screenshot of the game's panel. Commands, from the wiki's console page (verified for 4.5):
`debugtooltip` (ids), `contact`, `communications`, `debug_yesmen` (AI accepts all), `play <id>`,
`war <attacker> <defender> <wg>` (`wg_subjugation`, `wg_tribute`), `peace_on_player <id>`,
`activate_ascension_perk <ap>`, `activate_tradition <tr>`, `research_technology <tech>`,
`unity`/`influence`/`cash` (= `energy`)/`minerals`/`food`/`consumer_goods`/`alloys <n>` (no
prefix), every other resource `resource <res> <n>` — `trade` too, and the rare ones by their save
key: `sr_living_metal`, `sr_zro`, `sr_dark_matter` (2026-10-23; `volatile_motes`, `exotic_gases`,
`rare_crystals`, `nanites` as named). Amounts stop at our storage (2200: energy 25,000, minerals,
food, consumer goods and alloys 15,000, trade 50,000), `instant_build` (**while on, every
country's storage of every resource is 1,000,000** — influence and research included — and
stockpiles grow past the real limit; turn it off before a month whose storage you measure;
2026-10-24, gone again the month after), `survey`, `fast_forward <days>`,
`factions.spawnall`, `federation_add_experience`/`_cohesion`, `event <id>` (`action.96` opens the Galactic Market
nomination, an event chain, not a situation — skipping the resolution, so none of its modifiers;
`action.98` ends it, at once if fired: it founds the market only with a nominated planet (the
planet decision "Market Nomination", 1000 energy, 150 influence), else it fails — so
`action.96`, nominate, `action.98` founds it at once with us as host (2026-10-24, worked);
`galcom.16` founds
the Galactic Community, `distar.11000` opens the L-Gates, `crisis.199|1000|2000|8005`,
`fallen_empires_awakening.1` after `play`-ing a fallen empire), `effect <script>`. Situations:
`effect add_situation_progress = 500` moved our Psionic Ascension to its next stage (2026-10-19;
an `every_situation = { limit = … }` form did not).
