# Open points

What is open, assumed, or confirmed in game, with dates and screenshots. Read before an in-game check and before calling a number verified; the numbered checks are in `open-checks.md`. _Moved verbatim from `AGENTS.md` on 2026-11-14._

## To discuss

- **Surplus policy and the storage forecast (4.6.2, game files):** `surplus_policy_sell` sets
  `auto_sell_surplus`. Its description says full-stockpile income is sold monthly while the Trade
  stockpile has room, and that regular sales lower market prices. The dashboard reads policy flags,
  but its storage forecast still treats net income as stockpile growth and does not account for
  these sales. Decide whether to adjust the forecast or explain the policy beside it.

- **A mod disabled in the playset stays in a campaign's data until the next save** (2026-11-29,
  the user: "we might need to discuss this"). The data DB is extracted with the mods of the
  campaign's latest save (`setup-and-data.md`, "Mods in the game data"), the playset only gives the
  order. Roaming Cybergang 2243.08.02 lists 35 mods; its playset "4.5 changes" enables 34 of 43 —
  Better Faction Info was switched off after that save, so the start still extracted "with 35 mods"
  and kept its stale federation texts. Deliberate (the data matches what the save was played with),
  but it surprises: the dashboard could say so at start ("Better Faction Info: in the save, disabled
  in the playset"), or follow the playset for the campaign being played. Undecided.

- **Five pages still take ~2 s in a late-game campaign** (2026-12-06, roamingcybergang at 2264,
  after `history()`'s cache took every page from ~7 s): `/` (23 MB of HTML), `/expansion` (20 MB),
  `/map`, `/maps`, `/systems`. Their own work and what they send: the expansion rows hold all 4870
  surveyed unowned planets, mostly barren, molten, frozen and toxic. Paging or filtering them on
  the server would cut both. Not started.
- **A stop during the start is not clean** (0.2.5): the start reads every save before the app
  answers (minutes after a reader change), the watcher cannot be interrupted, so Ctrl+C or a
  logout then ends at the launcher's 5 s give-up. Safe — each save is written in a transaction and
  read again at the next start, the DB passed `integrity_check` — but no `stopped`. An abort
  between saves would make it clean. Undecided whether it is worth it.

## Open (waiting on a player)

- **Which key a 4.5 save leaves empty** (2026-11-28, a Windows player on 0.1.32, Steam Cloud saves):
  jomini refused some of their saves, "encountered '}' for object value" deep in the gamestate
  (byte 39–60 M, also at 2200.10.01), so a key has nothing after its `=`. 0.1.34 / 0.2.4 read such
  saves with `""` there and log `<save>: N empty values read as "" (keys: …)`. Asked for that line
  and one save (`zamonianunion_-985039211/autosave_2201.01.01.sav`) on Discord: find what writes it
  (likely a mod), then decide whether the stopgap (`server/save/emptyValues.ts`) is enough.
  2026-11-29, a player on 0.1.34 (`clanoftheeldar_-621287445/autosave_2274.04.01.sav`, Steam
  Cloud): the save is **4.1.7** (`version="Lyra v4.1.7"` in `meta` and `gamestate`), not 4.5. Its
  one empty value is a blank vassal term, `{ key= value= }` in `agreements.agreements.0.term_data.discrete_terms`
  (between `subject_ver_species_policy` and `subject_ver_capital`); the log names only `value`,
  because `key=` is followed by `value`. Read with the stopgap, jomini makes it `{ key: "value", "": "" }`,
  so `terms` gains a harmless `value → "undefined"`. Open: is the first player's save 4.1 too,
  and did `gameNote` warn this player (it reads the install's version, not the save's)? Since
  2026-11-29 (unreleased, both lines) the note also goes by the campaign's newest save
  (`server/saveNote.ts`) and the log says `<save>: written by <version>, before 4.5`.

## Open (needs a running game on Linux)

- **Vivarium (2026-12-10, the Relics window's third tab)**: no save so far holds a critter
  (`vivarium_critters = { 0=none }`), so the vivarium tab is not built. In a throwaway game with
  the Grand Archive built (`tech_galactic_archivism`; its `country_vivarium_max_capacity_add`) and
  Gravity Wells (`tech_gravity_wells`, unlocks gravity snares), snare a space fauna fleet with a
  science ship, save, and read `vivarium_critters` and the country's vivarium fields
  (`docs/save-format.md`, "Astral rifts, astral actions and relics"). Then a reader, a `/vivarium`
  page and its link in `#lib/RelicsNav.svelte`.
- **Event choices (2026-11-29, Roaming Cybergang, the all tab's "Events resolved")**: (1) answer
  Genetic Entertainment (bio.3220, window 1726), save, and check the panel names the option picked:
  `pickedOption()` assumes the history's `option` is the index among the event's `option` blocks
  (refusal = 15); (2) what `human=-1` (older windows) and `option=-22` mean; (3) what
  `player_event.date` means (27 months after the window opened: a deadline?); (4) whether replaying
  from the month before rolls the five-year pulse differently (`docs/vanilla-behaviour.md`).

- **Specimens (2026-11-21, the archive tab and the trade tab's specimens)**: (1) storage location
  answered from the 4.6.2 save 2289.06.12: `standard_grand_archive_module.storage_slots` lists
  stored exhibit IDs, and the five IDs match owned exhibits absent from exhibition lists (see
  `docs/save-format.md`); (2) which specimens the trade screen lists —
  all the AI holds, or not its active exhibits; (3) who gets `has_already_traded_specimens`, and
  what `MIN_RELATION_TO_TRADE_SPECIMENS` 750 gates if not a deal we propose (AI-made offers?); (4) the specimen deal's ≈: gifts to six empires matched
  `tradeEnergy()` within 0–6 % without the defines' empty-exhibition × 1.5 (2026-11-21,
  `docs/trade-calibration.md`); open: the × 1.5 at an empire that has built its archive (none of the
  six had one), the × 1.25 for filling an exhibition, a deal where they give a specimen;
  (5) whether `activated` is the bonus switch (the exhibit's own click) and `unlocked` the paid
  exhibit — Roaming Cybergang's 11–13 specimens were all `locked`, none `activated`, through
  2231.04.29; after its Grand Archive was finished (timeline 2234.08.16) all 14 are `unlocked` and
  `activated=yes` at once (autosave 2234.09.01), so the two still flip together; (6) the exhibitions'
  multiplier from companion mod 0.15.0 (`sdash_sp*`) against the
  Collection view's numbers, and `error.log` clean of `sdash_`.

- **Waylines, our own (2026-11-16)**: the roaming tab was checked on the AI nomads' waystations
  only — `roamingcybergang` had none of ours at 2213.08; its first was built 2214.03.22 (the
  timeline's `timeline_first_waystation_built`; budget 2226.08.01: `starbase_waystations` food 11,
  trade 22, `_modules` trade 66), so the check needs only the game's window now. Then: its tier,
  modules, fill and stockpile against the waystation's own window, and a module's monthly
  collection against the tab's number. **Assumed**: the tier factor (×0.75 at Waystation I)
  applies to flat `starbase_collected_system_<r>_add` too (the Hydroponics Bay's food); the
  wayline groups follow neighbouring systems (matched the save's `waystation_networks` for all
  five AI waylines).

- **A dig site's chapter, confirmed from the saves (2026-11-20)**: `index` = the chapters done
  (`completed` holds one dated entry each; Roaming Cybergang 2226.08.01), so `DigSite.chapter` =
  `index` + 1 holds. An excavated site stays in the save at `index` = its stages, and showed
  "5 / 4" with a time estimate on the frontier tab: now "excavated", out of "Still to gain", and
  done on the map (`digSiteDone()`). Still to see in a browser: the Outcome's "← next" mark
  against the game's dig site window.
- **Observation Insights for a nomad, after an Insight (2026-11-20)**: Favor Insights sets the
  country flag `favored_insights`, and each waystation with a pre-FTL world reads that flag (−2
  society), not the situation — so it outlives the situation's end. The nomads' restart
  (`fircon.10`) sets `approach_study_insights` without the flag's approach; whether
  `set_situation_approach` runs that approach's `on_select` (which clears the flag) is not in the
  files. Check at the next Insight: the restarted situation's approach, the flag in the save, the
  waystation's society research. **Answered** (2026-11-22, Roaming Cybergang): at 2227.10.01 the
  situation (`approach_favor_insights`, progress 96.75) and `favored_insights`; at 2228.04.09 a new
  one (`approach_study_insights`, progress 0.75) and **no flag** — the restart clears it, so the
  flag does not outlive the situation. The waystation's society research is not checked.
- **The galaxy setup reaches every page with `disabled_precursors`** (2026-11-20):
  `Snapshot.galaxySetup` (READER 42) carries which precursors the galaxy has, which the Precursors
  panel otherwise keeps for its cheat. Open, the user's call: drop it in `pageLatest()` and send it
  to the galaxy tab alone.
- **The precursor and L-Gate panels, unchecked with a running chain (2026-11-20)**: Roaming
  Cybergang had no precursor chain and 0 L-Gate insights, so artifacts, the home system and the
  Precursor badge were seen on unit tests only. **Now checkable**: its timeline has
  `timeline_first_precursor_discovered` on 2232.05.01 (`precursor_system_count=1`).
- **The storms map mode, unchecked in a browser (2026-11-20)**: the fill and hover text are unit
  tested (`storms.test.ts`), not seen drawn; Roaming Cybergang has no Cosmic Weather Models, so the
  path ahead has not been shown on a real campaign. Compare with the game's Weather Forecast mode
  once researched: which systems it marks ahead (intel 1 vs 2), and its arrival estimates.
- **Cosmic storms over us, unseen (2026-11-20)**: the save format is read (`docs/save-format.md`,
  "Cosmic storms"); no storm has reached Roaming Cybergang's space by 2226.08. At the first that
  does: what the save adds on our planets and fleets, against the game's storm tooltip.
- **Outcome trees against the game (2026-11-15)**: the frontier tab's Outcome for an anomaly
  or project should match what its event window offers when it completes (options, rewards). A
  tree is built from the files (`stellaris-data-extraction` `extractor/outcomes.py`), so
  conditions are known only as "depends", never evaluated.
- **Tabs that did nothing when clicked, 0.1.17 on mkTuxedCachy (2026-11-15)**: every tab but
  `mods` and `about` gave no visible effect, then worked again a little later. The user then saw
  it only with two or more dashboard tabs open; closing all but one cured it. Explained: each page
  held three `/api/events` streams (layout `followLoads` + `followTicks`, page `followGame`), and a
  browser gives a host 6 HTTP/1.1 connections — two tabs held all six, so each click's
  `__data.json` waited. `about` has no server load, which fits; `mods` has one, which does not.
  Fixed for 0.1.19: one stream for the whole browser (SharedWorker `#lib/eventsWorker.ts`, hub
  in `#lib/live.ts`). Still to confirm in the browser: 3+ tabs click through, DevTools shows one
  `/api/events`.
- **Map heights, unchecked in a browser (2026-11-17)**: `GalaxyMap.svelte`'s bottom-edge handle
  (pointer capture, `scrollAlong()`): drag a map at the page's end (the frontier tab) down past the
  window's bottom in one go — the page should scroll along and the map follow; the height should
  survive a reload; a click on the handle without a drag stores nothing. Also check that a map last
  on its page (the frontier tab's; every map in "wide + table") is square with nothing stored on a
  tall window, and on a low one ends with its legend in sight once scrolled to.

**The checks still owed from the 2026-10-22 session — what, how, which screenshot — are listed in
`docs/open-checks.md`** (growth capacity, outpost influence, starbase costs, market price, tech
screen, trade calibration, stored research, releases).

- **Ambitions and ideologies, built 2026-11-24** (`docs/tabs-empire.md`, `docs/tabs-ethics.md`; save
  shapes in `docs/save-format.md`). The 2026-11-03 plan's `ambitionsAll` spoiler became the user's
  split: `ambitionsRevealed` (spoiler: what a personality gave away) and `ambitionsAll` (cheat).
  Open:
  - **Seen in game 2026-11-24** (throwaway `unitednationsofearth4_-337465913`, Ideological Rivals'
    rivals, saves 2200.08.01–2200.10.01, screenshots `~/Pictures/Screenshots/screenshot_2026-11-24_21-42-06`,
    `21-43-06`): a Force of Will AI staged to level 2 (1000 willpower, the first project's flag,
    an Absolute ethic) turned "Utopian Missionaries" within the month; its opinion of us holds no
    ambition modifier. A Nemesis AI was `became_the_crisis` at level 1, and a Hyperthermia AI was
    `hyperthermia_empire` with no level reached at all: both personalities come before level 2.
    The level read as none from level 2 on (the save repeats `level`): fixed in READER 80.
  - **Empty names in the ambitions tab** (2026-11-24, switches off, screenshot `21-53-57`):
    Force of Will level 2 "Gives: Ethical Authority, , Galactic Awareness", levels 3 and 5 "Has
    completed the Special Project". The texts end in scripted loc the extractor does not know
    (`menp_force_of_will_cultural_envoys` → `$cultural_envoy_ship_plural$` →
    `[GetCulturalEnvoyNamePlural]`; `FORCE_OF_WILL_SPECIAL_PROJECT_2` / `_4` =
    `[GetFoWProject2Name]` / `[GetFoWProject4Name]`, a spiritualist variant or a default in
    `common/scripted_loc/16_scripted_loc_forceofwill.txt`). `_clean_loc` resolves only the names
    in its `_SCRIPTED_LOC` table and drops the rest. Fix in the extractor: read every
    `defined_text`'s `default` key from `common/scripted_loc/` (or the empire's variant, where
    the dashboard knows the ideology). The ideologies tab looked right, "Authority of Ba Grax"
    included.
  - Revealed by more than a personality: Hyperthermia's "Thermarchy Empire" opinion from level 2,
    Nemesis' alerts and "Galactic Crisis Declared", Behemoth's warnings at level 5, and Defender's
    opinion (4.5.3 files). The spoiler reads only the personality.
  - Not shown yet: this galaxy's reward per objective (`crisis_objective.reward_json`), months to
    the next level, and the path's sites on a map.
  - One-word ideology names (spiritualist: "Raxycodiumity") take the species name as the prefix;
    the engine's `GetPrefixFromAdj` may cut it differently. Compare with the game's Ideologies view
    once such an ideology is known.
  - **A foreign ideology's codified tenets, confirmed** (2026-11-24, throwaway
    `unitednationsofearth4_-337465913`, autosave 2200.06.01, screenshots
    `~/Pictures/Screenshots/screenshot_2026-11-24_21-33-30`, `21-33-38`, `21-33-42`): after
    `add_ideological_strength = 300` the AIs codified one tier-I tenet each by themselves (Falleran
    Naturalism: Secrecy, Spuxulac Expansionism: Force Projection, Backattan Nativism: Security). The
    game's Ideologies view shows them for a foreign ideology at intel 100, and the tab read the same
    keys. No cheat switch needed.
  - **The "%" beside a foreign ideology is its Galactic Strength** (same session, screenshots
    `21-31-58`, `21-32-15`): "the percentage of pops following it" across the galaxy. Its tooltip
    lists the followers per adopting empire, in pops and as a share of that empire's pops (The
    Chosen: 164, 1.28 %; Falleran Star Dynasty: 54, 1.03 %). The save holds no follower count:
    per colony only `num_potential_followers`; the adopter's ideological faction (`pop_factions`,
    `created_for_ideology`) had 139 pops against the tooltip's 54. Not shown yet.
  - The "0" beside the fist icon is not read.
  - An ideology's level modifiers (data DB `ideology_modifier`) are not shown: several scale by a
    value only the running game knows.

- **Explored wormholes**: "both ends visited" is a proxy (reaching both ends by hyperlanes would
  show a link never jumped through; since 2026-11-20 only once Wormhole Stabilization is
  researched, which exploring needs — after that the proxy can still be wrong). At the first wormhole explored, diff its `bypasses.<id>`,
  `natural_wormholes.<id>` and the country block against an earlier save for a real marker.

- **Stations seen, exactly**: saves catch only the fleets present at save time. The companion mod
  could log each system entry (an `on_entering_system`-style on_action) with the station's shipset
  for `feed.ts`. Check the borders and the guesses against the game's map at the first sighting.

- **Megastructure scores, not yet checked in game**: the arc furnace's (Sol 20 at 2207.03.10)
  against the game's "best systems" tooltip; whether the catapult's `catapult_range_base` is in
  galaxy-map units (assumed); whether the in-system distance to
  the outermost body is what new ships of a mega shipyard travel (hyperlane arrival points are not
  stored); and whether the catapult's `max_jumps = 25` (another catapult) is a rule or AI weight.
- **Gestalt empires, first checked 2026-10-24** (throwaway Machine Intelligence, 2201.10.01;
  screenshots `~/Pictures/Screenshots/screenshot_2026-10-24_12-54-52` … `12-57-54`): a machine
  world's pops come from assembly (`GROWTH_CAT_ASSEMBLY` +4 = the game's "Monthly Pop Summary"),
  no natural growth — the growth tab shows both; jobs match the game's job screen pop for pop,
  in its strata `complex_drone` / `simple_drone` ("Menial Drones") / `maintenance_drone`; no
  factions (the game's "No Factions"). Jobs' output fixed 2026-10-24 (budget sources, `docs/save-format.md`); the
  species are named "Yorphid" (data DB `prescripted_name`) and "Trans-Yorphid" (the modified
  species' inline template `$affix$$base$`, `displayName()`). Not checked yet: habitability of a machine species on the
  expansion tab, galcom proposals barred to gestalts (`is_gestalt = no`), consumer goods on the
  produce tab.
- **Our factions**: confirmed against the game's factions screen at 2212.03.05 — support,
  approval, pops and their monthly change (`pops_change`, "(+51)") and both names match; the
  game **rounds percentages down** (support 0.05723 → 5 %, approval 0.99999 → 99 %), so the
  government tab does too. They form only after 10 years and the first other species met (4.5.2
  `is_faction_allowed`; 500 potential members). An autosave on the day one forms can lack
  `support_percent` (read as 0).
- **Faction Approval shows `+0.1`, not `+10%`**: `isPercentModifier` (`modifiers.ts`, copied from
  the planner's `civics.ts`) does not know `faction_approval`. Fix both copies together.

- **Stored research — settled 2026-11-28** (Roaming Cyber Gang, 4.6.1 beta, 2237.09.01 → 10.02,
  screenshot `screenshot_2026-11-28_16-31-11`): each month the field's **base** output is drawn
  from stored (or what is left) and added to the progress **unboosted** — physics 09 → 10: 151.2 →
  66.79 stored, +258.30 = 84.41 × 2.06 + 84.41; 10.01 → 10.02: +240.68 = 173.88 + the last 66.79;
  society 10.01 → 10.02: +322.68 = 119.07 × 1.71 + 119.07. The game's tooltip shows "Stored
  Research +140.78" (the _boosted_ gain, 82.32 × 1.71) and its "months remaining" count that, so
  they run short while research is stored (society 20 vs. 25, engineering 25 vs. 31). The due
  dates now project it (`researchDue()`, `techSpeed()` in `events.ts`; `researchSpeed()` takes the
  draw off instead of skipping such months). The history below is how it got here.
- **Stored research — history** (the user's question 2026-10-22: event research "never
  seemed applied", so they skipped such rewards; their hypothesis: it applies when the next tech
  starts). The game's own text (4.5.2 `concepts_l_english.yml` `concept_research_shared`): "Stored
  Research is received from certain events or when no research is selected. Each month, Stored
  Research equal to the Monthly Gain is used, increasing research speed" — the tech view shows
  "Stored: X (+Y/Day)" (`TECH_POINTS_STORED_DESC`). So it is **not lost and not deferred**: it
  trickles in, research at up to double speed until it is gone. Read from the saves on disk
  (`tech_status.stored_techpoints` vs. the queues' progress):
  - United Nations, society 2207.01 → 02: stored 383 → 359, Eco Simulation +49/month vs. ~+24
    before — the doubling.
  - Planetforgers, physics 2206.05 → 2207.10: stored 801 → 0 over ~14 months while researching.
  - It also **fills while a field's queue is empty** (United Nations 2207.03.01: society 766, no
    society tech; Planetforgers 2207.10.02: society 930, none).
  - Planetforgers 2212.03.01: physics stored 0 → 1370 (an event), by 03.05 1310.66 — the drop,
    59.34, is **exactly one month's physics gain** (budget income 59.35), and Exotic Materials Labs
    gained +143 in those 4 days. **Explained 2026-10-22:** research arrives in one monthly chunk
    _after_ the autosave on the 1st (society +34.8, engineering +46.0 in the same 4 days — one
    month each), so that window holds March's chunk: 59.34 drawn from stored. The game's research
    tooltip at 03.05 (screenshot `2026_10_22_5`): "+168.07 progress/month" = base 59.60 × 1.41
    (+84.04) plus "Stored Research: +84.03" — the tooltip shows the _modified_ monthly gain, but
    the progress gets the base (settled above). `researchRate()` (`events.ts`) now measures per chunk; it had
    scaled 4 days to a month (+1072.6/month, "due in 1 month"; the game: 5). Confirmed by the
    next autosave: 03.05 → 04.01 left progress (753.42 / 1315.66 / 774.72) and stored (1310.66)
    unchanged — April's chunk comes after it.
    To check, in a throwaway game: note the monthly physics gain, `resource physics_research 1000`
    (does the console add to stored?), then a manual save every day for ~10 days
    (`fast_forward 1`): stored drop vs. progress per day, the tech view's "+Y/Day", and what a tech
    finishing mid-month does with its overflow. The tech tab shows stored research and "≈ N months
    at double speed" (stored ÷ the field's monthly income) — revise once the rate is confirmed.

- **Embron's 50 % habitability is a ceiling, not its value** (2026-10-22, screenshot
  `2026_10_22_3`): the tooltip sums 110 % (Volcanic Preference, Planet Forgers, Red Giant, …,
  Devouring Giant −50 %) but "Species Habitability Cap: 50 %" — `red_giant_stage_4` (the Red
  Giant Expansion situation around Embrala) carries `habitability_ceil_add −0.5` and
  `pop_environment_tolerance −0.5`; stage 5 has −0.7 (a 30 % cap). The save's per-species value
  already includes the cap, so the dashboard shows it right; a hint before the next stage would
  need the situation's stage thresholds.

- **Pop growth: planet capacity, solved** (2026-10-22, Planetforgers 2212.03.05–06.01, screenshots
  `2026_10_22_4`, `22`–`24`; not in the save). **Capacity = housing + 400 × free district slots**
  on normal planets (volcanic, arid), free = the game's max districts − built − **queued**
  districts — a district queued even far back takes its 400 at once, long before its housing
  arrives (`growthFlags` warns). Six readings matched exactly (Embron 12600 / 12200 queued /
  12600 with one more slot / 13200 once that district was built — its slot already counted, +600
  housing — Caugantu Prime 6100 / 6500). Species habitability (Caugantu 80 → 90 %)
  and housing usage (Adaptability −10 %) do not enter; a queued building does not. The max
  districts come from the game's tooltip: Embron 25 = 20 size + 3 `civic_world_forgers`
  (`pc_volcanic_max_districts_add`) + 1 Expansion finished + 1 Adaptive Ecology — `districtCaps`
  now reads civics, origin, traditions and perks (`empireOwners`, `planets.ts`). Players measured
  other per-slot values in 3.0 (×100 since 4.0): habitats 300, Gaia ~600, tomb worlds ~200, and
  ~400 per cleared blocker (r/Stellaris "Population growth strategies in 3.0", 2021) — not
  checked; habitats get no capacity. The logistic term from the defines fits:
  `LOGISTIC_POP_GROWTH_R` 0.0025 × pops × (1 − pops / capacity), capped at 5 — Caugantu 1.28
  (game 1.39, the rest growth speed). The growth tab shows the capacity (`planetCapacity`).

- **Outpost cost, confirmed** (2026-10-22, Planetforgers 2212.03.05, screenshots
  `2026_10_22_11`–`15`): influence 67, 135, 202, 270, 337 at 1–5 jumps from our nearest system =
  floor(75 × jumps × 0.9) — the step formula holds, × `country_starbase_influence_cost_mult`
  (Reach for the Stars −10 %); alloys 90 = 100 × the Expansionist stance's
  `starbase_outpost_cost_mult` −10 %. `outpostMults()` (`systems.ts`) reads those from the save's
  traditions, perks and policy; civics, origins, councilors and Shroud cycles are not read yet.
  **Starbase upgrades**: outpost → starport cost 225 alloys of 250, starhold 1000 of 1000 — the
  outpost's modifier covers its starport upgrade only (`starbaseGain`). Modules and buildings
  50 alloys as in the files. **Other outpost modifiers, not included in `outpostMults()`** (4.6.2
  game files): `origin_star_slingshot` reduces influence distance cost by 75% and alloy cost by 15%;
  `councilor_private_prospectors` reduces both by 2%; Shroud cycles also modify both. Their actual
  contribution in a game remains unchecked.
- **Market price, confirmed** (2026-10-22, internal market, screenshots `2026_10_22_6`, `7`,
  `16`–`18`): buy = base × (1 + fluctuation %) × (1 + fee), in trade — alloys 5.20, energy 1.24,
  food 1.30 as `price()`; minerals and consumer goods off by 0.01 in the direction of that month's
  automatic trades.
- **Tech cost, confirmed** (2026-10-22, screenshots `2026_10_22_19`–`21`): base × (1 + 0.05 ×
  tier), rounded down — tier 1 1575 / 1312 / 1050, tier 2 2200 / 2750, rare or not
  (`techCostFactor`, `events.ts`).

- **Habitat district limits, not yet checked in game** (no habitat tech at 2207.03): whether
  `count_system_planet` counts the star as a major body (assumed yes: Sol 9 major → 8 districts),
  against the game's habitat placement tooltip.

- **Migration treaties: a foreign colony's case** — the treaty's flag is known (`migration_access`,
  2026-10-19), but the throwaway game's partner had no pops moving yet; check `/migration` once
  they do.
- **Battles: only some are recorded** — the throwaway war had more fights (the station, single
  civilian ships one by one) than its two `battles` entries; the station was killed by console
  `damage`, which may not count. Check at the next war which fights the list keeps.
- **Diplomacy tab: subjects and wars between others are assumed public**, and which pacts the
  game's diplomacy screen shows at which intel is from the files only. Check: a screenshot of an
  empire's diplomacy view at intel < 50 (no pacts expected) and one ≥ 50 against the tab; at the
  first intel drop (lost embassy or pact), whether the tab marks its facts "unverified since".
  Federations, first seen 2026-11-22 (Roaming Cybergang, 2227–2234), read since READER 86: the
  save shape is in `save-format.md`.
- **Federation votes** (the federation tab): the per-member number is confirmed (2026-11-29,
  `docs/tabs-galaxy.md` "Federation tab"). Still open: what a favour adds (+5 assumed; the vote
  dialog's favour buttons), how a tie ends, whether subjects vote with their overlord, a real vote's
  outcome against the tab's, the 180-day resubmit delay in the save, whether a failed vote starts
  its category's cooldown (the history's "≈ vote failed"; mod 0.16.2's `fed-vote` line settles it), and an invite's acceptance
  tooltip against the Offers terms (shared threat, conqueror difference and crisis not counted).
  `relative_power`: the game rates fleet, economy and tech each on its own (Slerpanoran Hegemony
  against us: Equivalent, Pathetic, Inferior — economy 846 vs 2008 Pathetic, tech 780 vs 2020 only
  Inferior, so not one ratio threshold); the laws' combined step is shown nowhere, and the tab's
  "equivalent" (1.47×) agreed with the −24 (no "Is less powerful" +25).
- **Subjects' numbers reach every page** (found 2026-11-29, not fixed): `pageLatest()` keeps
  `subjects`, so each subject's `power` (military, economy, tech, pops, colonies, sprawl) is in every
  page's data whatever the `subjectNumbers` spoiler says — the subjects tab gates only what it
  renders. Strip it in `pageLatest()` like `countries[].size`, and grep a page's `__data.json`.
- **Opinion is not `relation_current`** (2026-11-29, screenshot `screenshot_2026-11-29_18-25-34`):
  the game's tooltip shows "Relations: Positive Relations (+702)" — `relation_current` — and
  "Their Opinion of Us: +364", the sum of the relation's `modifier` values (269.6 in the save) and
  engine terms the save does not hold (Trust +100, Infidel Unbelievers −100, Mutual Rivals +50,
  Federation +50, Mutual Threats +5, Xenophile Diplomacy +10, Materialist Fools −20). Every
  "opinion" the dashboard shows or weighs is `relation_current` (`save/country.ts`,
  `save/diplomacy.ts`, `world.ts`): the contacts and diplomacy tabs, pact acceptance (whose sum ran
  far above the game's, open-checks 10), the GalCom opinion factor. Federation law votes do not
  use it.
- **Diplomacy tab, ethics**: check the chips against the game's contacts screen (ethics column)
  for two or three empires, and `federation fit` against a real federation's cohesion tooltip
  ("Opposing ethics(N)", the defines' lines) — how a fanatic ethic and a gestalt count.
  **The game has its own distance**, engine-computed: the trigger `opposing_ethics_divergence =
{ steps > N who = <country> }` (4.5.2 `common/scripted_effects/first_contact_effects.txt`), and
  `calculate_ethics_divergence` in `script_values/01_script_values_paragon.txt` turns it into a
  value (`complex_trigger_modifier`, `mode = add`). The companion mod could export that per empire
  to check our steps (whether it counts only opposed axes is unknown).
- **Rivals of us, confirmed** (2026-11-22, Roaming Cybergang autosave 2234.09.01): `rivalsOfUs`
  reads another empire's relation to us (`is_rival=yes`) — the Backattan Empire (16777242) has it
  on its relation to us, and our relation to it has none; ours (Havariggan Purifiers 40,
  Prikkiki-Ti 16777286, country 16) sit on our relations only. A rivalry is one-sided in the save.
  Still to see: the tab against the game's diplomacy screen.
- **Galactic Community: session timing, solved** (2214.01.01): `galactic_community.days` counts
  the days a resolution has been on the floor, up to `RESOLUTION_VOTE_TIMER` (1440) — the game's
  "Senate is in session 899" was 1440 − 541; after the vote `voting` and `days` go and `cooldown`
  counts the recess down from `SENATE_RECESS_TIMER` (720). Resolution 9 (Regulatory
  Facilitation): days 1411 on 2213.12.01, `pass_date` 2213.12.30, cooldown 719 on 2214.01.01;
  `category_timers.<category>` = the pass date. `galacticCommunity()` gives `voteEnds` and
  `nextVote` (READER 13), the galcom tab shows them. Still unknown: `election` (180; also in a
  game with no community, unchanged 2227–2234 in Roaming Cybergang — likely a constant), and
  **votes are weighed by diplomatic weight**, which no country stores: companion mod 0.4.0
  exports it, else the tab estimates it (see "Galactic Community" in `docs/save-format.md`).
  Passed resolutions: `galactic_community.passed = { <ids> }`; resolution descriptions lose loc
  commands ("members of the should …" — `[global_event_country.GetGalCommunityOrGalImperium]`), an
  extraction loc-cleanup gap.
- **The game's own timeline, unused**: `country.timeline_events = { { date definition data types
} }` (`timeline_first_deficit`, `timeline_galactic_community_resolution`, `timeline_event_year`,
  …) — a ready milestone source beside our diffing.
- **Fleet combats outside wars**: each fleet's `fleet_stats.combat_stats` holds only its last
  combat and is cleared some time after (2205.10.14's: in the 11.01 save, gone by 12.01), so the
  contacts tab's log (`combats()`, `combatLog()`) has what monthly saves caught. The losses are as
  of the save: 2 of the salvagers' 3 at 11.01, the game's report says 3 of 3. The companion mod
  0.2.0 logs every battle we fight (`combat` milestones); not yet seen in game, and the contacts
  tab does not use them yet.
- **The Shroud, open points** (2206.01.01, after the first delve; screenshot 2026_10_19_7): our
  `modules.standard_shroud_module = { attunement = { x y } month_start_attunement
last_month_attunement_offset patron_relations = { <ids> } last_delve_date }`; top-level
  `patron_relations.<id> = { owner patron position = { x y } contact calling = { tier
calling_start_date completed patron_objective } deeds = { { patron_objective } }
unlocked_passive_accords_count pre_communications_name … }` — eight patrons on a circle
  (positions ±1 / ±0.7), contact `none` or `completed` (the Composer of Strands after the delve),
  `is_preferred_patron` on the country. **A patron's standing (the game's
  "65 / 1000") is `month_start_attunement` towards it, × 1000** — confirmed 2026-10-19 over four
  autosaves: the Composer at (0, −1) showed 50 with month-start y −0.05 and 65 with −0.065, while
  `attunement` (y −0.2, then −0.215) runs a month ahead and 0.15 further. Whether it is the dot
  product with the patron's position or the distance along its axis is still open for the
  diagonal patrons (±0.7, ±0.7). The **shroud tab** (`/shroud`, `#lib/shroud.ts` pure,
  `shroud()` in save.ts; data DB `patron`, `calling*`, `deed`): a compass of the contacted
  patrons with our attunement (now and month start), and per contacted patron its standing, the
  calling (tier, reward), its deeds and — negative — the opposite patron's (the save's five
  each), accords and covenant. Uncontacted patrons stay hidden, as in the game. **History**
  (2026-12-09, the user's ask: keep a history of the Shroud's changes): `shroudHistory()` diffs
  the branch's consecutive saves — delve, contact, calling new / tier done / completed, deeds,
  preferred patron, standings (behind a switch) — for contacted patrons only; nothing new is read
  from the save. A tier step and a completion are untested on a real save: the first ones to see
  (Roaming Cybergang's Calling of Secrets, still open 2282.07.01). Diplomacy callings count only a
  first pact with an empire (`PACT_OF_CALLING`, workspace `docs/vanilla-behaviour.md` § The Shroud). **Levels
  (the user, 2026-12-09):** normal shows each calling's and deed's task, the game's own text for
  the patron objective it counts (data DB `calling_tier.requirement`, `deed.requirement`), and the
  accords and deeds explained on hover; the spoiler `shroudHints` adds whom a pact calling would
  still count with (`pactOptions()`: the save's `Shroud.pactsOpen`, READER 94 — regular empires
  we talk to, never that pact either way, not holding it, no `is_homicidal` civic — less our
  federation's members where the federation holds the pact for them: a research federation's
  members all have a research agreement, which no relation marks; Bloomwrought, 2282.07.01); the
  cheat `shroudAll` every patron of ours, "no contact yet" in red. Standings are a chart, a line
  per patron in its colour; the history keeps the events. Checked on `autosave_2282.07.01` (a
  throwaway vitest through `readSave`): Calling of Secrets counts with Vran Star Realm, Traveling
  Oned'Qarak Drifters, Traveling Giroan Wayfarers and Wandering Photecian Wayfarers, one
  federation member left out. Still to see: a completed calling, an accord unlocked, a favor
  (the Cradle's active accord "Favor" consumes the favors other empires owe).
- **Companion mod 0.5.0's storage: confirmed** (throwaway game, 2200.05.01, the first autosave
  after loading 0.5.0; screenshots `~/Pictures/Screenshots/screenshot_2026-10-24_11-57-04`, `-22`):
  `sdash_m_<res>` for every resource with storage on us (unity, research and nanites give
  nothing), the tradable ones on all 16 empires we talk to; the resources panel drops its ≈ and
  shows the game's top bar (25K energy, 15K, 50K trade). It confirmed three rows of
  `docs/storage.md` without a tooltip: the base (us and most AIs); fallen empires at base +
  120,000 (`fallen_empire_base` 100,000 + Mega-Engineering 20,000, which both have — the
  campaign's 135,000 minerals); bio ships (two empires with Biogenesis shipsets: food 25,000,
  alloys 12,500). No AI difficulty bonus at this setting.
- **Companion mod 0.4.0's diplomatic weight: confirmed** (2214.02.01, the first autosave with
  it): `variables.sdash_dw` on all 13 members, equal to the game's screen (642.41 → 642, …) and to
  the weights solved from the 2214.01.01 tallies. Open: the council's × 1.5 (no council yet).
- **Companion mod 0.3.0's spending events** (written 2026-10-22; seen 2228–2234 in Roaming
  Cybergang): `building-queued` / `-unqueued` print the planet's name (Selborne, Farleigh), so
  `carrier_event` and `[This.GetName]` work. `megastructure-started` (`sdash.28`,
  `[From.GetName]`) printed "Wir" for the Grand Archive (2231.04.29) but **nothing** on 2230.04.01
  and 06.23; the timeline has megastructures finished 2230.12.18 (id 118) and 2232.03.02
  (16777334) that no save holds — what they were, and why From has no name, is open. A megastructure
  **upgrade** fires no line at all (the user started the Ancient Highway's gate repair, 2026-11-22):
  `on_megastructure_build_start` is for new builds only. Still open:
  whether a colonization's planet already has an `owner`. An older
  dashboard skips the new kinds (`parseLine` returns null for an unknown kind).
- **Companion mod 0.2.0, not yet run in game** (written 2026-10-20 from 4.5.2's script docs):
  the daily tick (one set of `tick` lines per date, also after save/load — never two: **confirmed**
  2228.04.09–2234.09.01, two loads, no date twice), the `load`
  line's id against the loaded save's `sdash_tl`, each event line's names (do `[From.GetName]` in
  `on_war_beginning` and `[FromFromFrom.GetName]` in `on_space_battle_won` resolve, or print
  blank?), and whether event labels match the diffed ones (no duplicates on `/events`).
- **District caps via the mod, to check the computed ones**: the `free_district_slots` trigger
  (colony scope) can be exported with `export_trigger_value_to_variable`; no trigger for free
  building slots found. Matched by hand for Earth only.
- **`continue_game.json` on load**: if the game rewrites it when a save is _loaded_, it names the
  branch point exactly — `place()` already takes that as `loadedFrom`, nothing feeds it yet.
- **Companion mod, first loaded 2026-10-19** (throwaway game): it fires monthly and `[GetDate]`
  prints `2200.02.01` (zero-padded, as `feed.ts` expects). The first build's lines were garbled — a
  `$RES$` parameter inside the quoted log string lands one character off — so each line is now
  spelled out in the event. **All three first-run guesses hold** (2205.09.01, after a restart):
  variables print as plain decimals (`2460.95365`, unity `99861092.57269`), and
  `export_resource_income_to_variable` is net income — energy −19.36242 and minerals 36.04496,
  exactly the save's balance that day.
- **Galactic market prices**: `market()` reads `market.fluctuations` /
  `galactic_market_resources` as lists by resource index — confirmed on a 4.0.1 save at 2312
  (chennin/stellaris-dashboard-test-saves; 24 slots there vs. 26 resources in 4.5.2, so the order
  follows the game version's `strategic_resources`), and in our own game (Yorphia, founded from
  the console 2201.05.01): 26 slots, open for the basic five and the rare ones, every fluctuation 0
  through 2203.10.01 — we alone had access and never traded on it; the market tab says so. The
  game's market screen at base prices is still to be screenshotted. Prices exist
  only for saves read since 2026-10-17; older ones' saves are gone.
- **`/migration` holds four variants to compare** (over time, matrix, monthly flow, map) — the
  user picks which to keep, then drop the rest.
  The month slider marks where pops moved (the user's ask 2026-11-22): one lane each for
  migration and resettlement under the track (`FrameSlider` `lanes`), consecutive months joined
  into one band (`runs()` in `#lib/frameRuns.ts`) so a game with much migration shows areas, not a
  row of ticks; a click on a band picks its first month, ◀ ▶ step to the previous or next marked
  month. Not yet seen in a browser (the bands' line-up with the thumb).
  The map has a **circle** mode (the user's ask 2026-11-01; the profile's `migrationView`: layout
  and order, `MigrationCircle.svelte`, geometry shared with the diplomacy circle in `#lib/circle.ts`):
  our arkships clockwise from 12 o'clock — oldest first (`arkshipFirstSeen()`: the first save
  listing the ship, then ship id; the save's `construction_date` reads 2200.01.01 for every
  arkship, later ones too), by size (tier, then planet size) or by name (`arkshipOrder()`) —, every
  other migrating colony in a group after a gap. **Our arkship colonies migrate too** (`migration()`
  rows since READER 41, placed where the ship is): before, the rows came from planets only, and a
  nomad without a treaty partner got "No colonies." and no map. Other empires' arkship colonies
  stay out — a colony names no owner.
- **Next, the user's plan:** a configurable main dashboard (custom tabs pick empire panels now;
  the migration and planet panels are not pickable yet).
- **The daily tick on the 1st, before or after the payout?** `unbooked()` takes the payout off
  the step that crosses a month start. Saves on the 1st are after it (checked); if the mod's tick
  or monthly line on the 1st runs before it, a month shows +payout on the 1st and −payout on the
  2nd. **Answered** (2026-11-22, Roaming Cybergang): the tick on the 1st runs **before** it —
  2229.03.01's tick energy 29559.20 = 02.28's, the payout (−23.61) shows in 03.02's tick; the
  monthly line on the 1st (29535.59) is after it. Check `unbooked()` against that.
- **Hint rules**: not started.
- Cross-check the parsed numbers against the in-game UI.
