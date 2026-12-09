# Dashboard DB: start-up, cleaning up, migrations so far

Detail behind the DB rules in `AGENTS.md`. Read before changing `watch.ts`, `campaigns.ts` or adding a migration. _Moved verbatim from `AGENTS.md` on 2026-11-14._

- **A start reads everything before the server listens** (`watch.ts`, since 0.2.5): every save to
  read (new, changed, or of an older reader), of every campaign — the head campaign's first (with
  an empty DB the campaign of the newest save), then the others, most recently played first, each
  oldest first, on the parse workers (`parallelWorkers`), twice their count parsed ahead of the DB
  turn; the DB is written on the main thread in save order, and the log counts it ("read 20/56
  saves"). The workers stay up afterwards: a campaign read again because its mods or their order
  changed in the launcher is parsed on all of them, a new save jumps their queue, the archive takes
  one at a time (until 2026-12-08 they stopped after the start, and such a re-read ran on the main
  thread: the user's ask, the slow pages of 0.2.4 came from the history, not the workers). Re-reads a campaign's mods ask for meanwhile wait for the watcher
  (`state.rereadLater` in `app.ts`). A save of another campaign, or a re-read, is placed after the
  campaign's node read last (`record(…, at)`) and **never moves the head** — game.log months go to
  the head's campaign. Before (0.2.4), only the head campaign was read before the first page and
  the others in the background, workers shared out by campaign: pages served meanwhile took ~1.5 s
  each. Measured 2026-12-06 on the packaged build: 56 stale saves of a late-game campaign (2 MB
  snapshots) with 2 workers, 87 s; no page of the app was served until the last one was read (the
  packaged launcher shows a starting page meanwhile, `docs/packaging.md`).
- **A save archive is read after the start, in the background** (`watch.ts`, `pdxu.ts`; Pdx-Unlimiter's
  storage, `docs/setup-and-data.md`; the user's ask 2026-12-06: it may hold every monthly autosave, and
  a `READER` bump re-reads all of it — 1000 late-game saves would have kept a start closed for 15–30
  min). The start reads the game folder alone, as above; the archive follows once the dashboard
  answers, then every 30 s for what Pdx-Unlimiter imported meanwhile. A save at a time, each its own
  `exclusive()` turn, so the 2 s poll still takes a new autosave between two of them; parsed on the
  parse workers (the main thread with `parallelWorkers` 1). Order: the head's campaign, then the
  others by where they were left, each newest first. `save_file` keys them `pdxu/<campaign uuid>/<entry
uuid>`, with `mtime:size` and the reader as for the game folder. The layout says how far it is.
  - **Recognised without a parse:** `peekFingerprint` inflates the gamestate as a stream and reads the
    top-level `tick` and `random_count` (5.5 million lines down in a 2264 save: ~170 ms against ~2 s).
    A save the campaign already holds — every autosave Pdx-Unlimiter imports from the game folder —
    is only noted, unless its reading is stale: then it is parsed and `refresh()`ed, which also brings
    a save the game folder no longer holds to the new reader.
  - **Campaign:** an archive campaign belongs to the campaign holding the first of its 20 newest saves
    the graph has (`campaignOfFingerprint`), else it is `pdxu_<uuid>`; decided once, stored in `state`
    as `archive:pdxu:<uuid>` (no migration), and kept when the campaign is deleted (its later saves come
    back under that name, as the game folder's do).
  - **Placed in the past** (`backfill()` in `db.ts`, `splice()` in `#lib/timeline.ts`): into the path
    to the campaign's tip (the head, else its highest id, else for an archive-only campaign its latest
    date), after the last node dated on or before it, the node that followed re-parented onto it. Any
    reading order gives the same chain. It never moves the head. Pdx-Unlimiter's own reload branches
    are laid onto that one path.
  - **Negative ids:** an archived node's id is below every other (`-1`, `-2`, …) and its `seq` counts
    down from 0 (the timeline's "#0", "#-1"). The queries that take the highest id for a campaign's
    newest observation (`lastNode`, `campaignTips`, `latestSaveDate`, the `ORDER BY id DESC LIMIT 1`
    of the layout) therefore never pick it, and the id order puts the old history first. **No node id
    stands for "none"**: a walk up the parents tests `parentId === null`, never `?? -1` (`path()`,
    `planner.ts` had it until this change).
  - Measured 2026-12-06 on 18 of roamingcybergang's saves (2243–2264) behind 3 in the game folder, 2
    workers: the start read the 3 (6 s), the archive followed at ~2.9 s a save, the longest stall of the
    main thread meanwhile 66 ms; one chain in date order, nothing ambiguous; the duplicate recognised
    without a parse. A late snapshot is ~1.9 MB in the DB: 1000 archived saves add ~2 GB, and the
    history cache holds them for the campaign shown. Pdx-Unlimiter's own limit per campaign
    (`enableMaxCampaignSaves`, off by default) is the knob.
- **Cleaning up** (`campaigns.ts`, `POST /api/campaigns`): the config tab lists every campaign in
  the history with a delete; a campaign with no saves left on disk (`Watcher.onDisk`, from the last
  scan) gets a banner once — "keep it" goes to the `keptCampaigns` setting, never asked again.
  `deleteCampaign` drops its nodes, snapshots and galaxy but keeps its `save_file` rows, so saves
  still on disk are not read back in (`refresh` leaves a save not in the graph out); a new save of
  that campaign starts it afresh.
- **Migrations so far:** 16 — `node.seq`, each campaign numbering its own nodes (the timeline's
  "#", the user's ask 2026-10-30), the stored ones in the order they were recorded; `id` stays the
  global key of links (`?node=`), parents and snapshots. Checked 2026-10-30 on a copy of this
  machine's DB: five campaigns, ids 1…303 → each 1…n without gaps (Roaming Korinth 287–303 →
  1–17), `dashboard.v15.sqlite` left beside it. Tests building an older DB use the base tables
  alone (`openDb(file, [])`) and insert nodes as 0.1.0 did. The server log names nodes the same
  way (`nodeLabel()`: "new node #17 of roamingkorinth_…"). 17 — `plan_event`, the planner's log
  of changes (`docs/tabs-planner.md`). Checked 2026-10-31 on a copy of this machine's DB (`dashboard.v16.sqlite`
  left beside it). `deleteCampaign` drops a campaign's plan rows before its nodes (foreign key).
  18 — indexes only: `node (campaign, kind, id)` for a campaign's latest save, and an expression
  index on a snapshot's `galaxySetup.ironman`. Before them the layout spent ~400 ms of every page
  in `campaignName` and `campaignRows` (CPU profile on a copy of this machine's DB, 2026-11-15,
  330 nodes, 91 MB of snapshots). A query that should start from an expression index says so with
  `+n.campaign`, or the planner takes the campaign's index and parses each snapshot.

- **Two release lines, one DB** (2026-12-02). A player who rolls the game back runs `maint/<game X.Y>`
  on the DB `develop` wrote, and back. Each line numbers its `READER` on its own, and the numbers
  had already collided (maint/4.5's 79–85 are other readers than `develop`'s; equal keys would have
  made each line take the other's readings as its own). So the key in `save_file` names the line,
  the game version the build is for (`__GAME_TARGET__`): `4.6/89:<data DB stamp>`, and
  `isCurrentReading()` (`server/readerLine.ts`) decides: the same key, or a newer line's reading,
  needs no re-read; an older line's or one from before lines (`89:…`) is read again. An older line
  never re-reads a newer line's reading: that would drop the newer fields until the newer line read
  it again, and the two would take turns re-reading every save. Their first start after the change
  re-reads the saves on disk once. The schema stays shared: every migration lands on every line.
- **An older dashboard opens a newer DB** when nothing in between breaks it (2026-12-02). Each build
  stores `OPENS_FROM` (`db.ts`) in `state` (`opensFrom`) when it opens or migrates a DB: the lowest
  version whose code can still use it. A dashboard that finds a newer DB uses it as it is, without
  migrating, copying or touching `user_version`, if `opensFrom` is not above its own version; and
  refuses it otherwise, as before. A DB from before this has no `opensFrom` and is refused as
  before, and so do builds released before it (0.2.4, 0.1.35). A step that keeps `OPENS_FROM` must
  leave the older code's writes valid: its rows leave a new column NULL, so the newer code reads
  NULL right (or fills it in). Set at 18, the version of the three steps after 0.1.0.
