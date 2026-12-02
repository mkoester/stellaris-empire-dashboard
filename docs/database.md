# Dashboard DB: start-up, cleaning up, migrations so far

Detail behind the DB rules in `AGENTS.md`. Read before changing `watch.ts`, `campaigns.ts` or adding a migration. _Moved verbatim from `AGENTS.md` on 2026-11-14._

- **A start reads one campaign, the rest follows in the background** (`watch.ts`): before the
  dashboard is up, only the head campaign's saves to read (new, changed, or of an older reader) —
  with an empty DB the campaign of the newest save. The other campaigns' saves wait in a backlog
  read beside it from the start on, one save per turn of the watcher's lock, so live autosaves and
  pages get through. The parse workers are shared out by `shareWorkers` (the user's rule,
  2026-11-29): while the head campaign is read, at most one per other campaign (at most
  `parallelCampaigns` of them, the most recently played first) and the rest to the head, at least
  one; afterwards in proportion to the saves each campaign has left. Re-reads a campaign's mods ask
  for meanwhile wait for the watcher (`state.rereadLater` in `app.ts`). A save stays in the
  backlog until its turn, so a campaign viewed or played meanwhile still finds the rest.
  A backlog read places a save after the campaign's node read last (`record(…, at)`) and **never
  moves the head** — game.log months go to the head's campaign. A campaign viewed meanwhile
  (`refreshCampaign`) or played meanwhile (a new autosave in it) has its backlog read at once,
  first. Pages reload on the `refreshed` event. Checked 2026-10-22 on a copy of this machine's DB:
  the head campaign's 10 saves before the first page, the other campaign's 27 within 34 s.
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
