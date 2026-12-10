# Open checks (from the 2026-10-22 session)

What the systems, produce, jobs, growth, tech and trade tabs still need from the game. Each item:
what is open, how to check it, and what to send. Screenshots go to the game's own folder
(`<Stellaris user dir>/screenshots/`, F12 in game); name the colony or system in the message.
Background for each is in the `docs/` files named below.

## A. Screenshots from the real campaign (no cheats needed)

Session 2026-10-22 (Planetforgers, 2212.03.05, screenshots `2026_10_22_1`–`21`) settled outpost
and starbase costs, the market price formula, tech costs and research rates; results in
`docs/open-points.md`. What is left:

### 4. Market buy price — produce tab (small remainder)

The formula is confirmed (base × (1 + fluctuation) × (1 + fee)): alloys 5.20, energy 1.24, food
1.30 match. Minerals (game 1.32, ours 1.31) and consumer goods (2.55, ours 2.56) lean the way the
monthly automatic trades push them (buy 42 minerals, sell 10 consumer goods) — the save's
fluctuation may lag the screen.

- **Do:** at the next autosave on the 1st, open the market with minerals and consumer goods.
- **Send:** the screenshot and the date.

### 4b. Cooldowns, rolls and travel in Upcoming (2026-10-25) — throwaway game

Per item: a manual save before and after (diff in `$TMPDIR`), a screenshot of the greyed-out
tooltip ("available in …"), the dashboard's row for comparison. **Done 2026-10-25** (throwaway
`unitednationsofearth_-15512622`, results in `docs/tabs-shell.md` → "Cooldowns and expiries" and "Run-out
cooldowns stay"): minor artifact actions, the relic triumph, Satisfying Insults, colony decisions
on two colonies, species rights, moving the capital, the reform date, insults per empire, and a
run-out cooldown dismissed on a reloaded branch. Still open:

1. ~~**Astral actions**: which field records the use and its engine `cooldown`~~ — answered from
   a save (roamingcybergang, 2026-12-10): `country.astral_actions_usage_states_array.<action>`
   holds `unlockable`, `unlocked`, `usages` and `next_usable_date` (`docs/save-format.md`, "Astral
   rifts, astral actions and relics"). Still open: Upcoming does not list `next_usable_date` yet.
2. **Dimensional Lock** on a wormhole: the lock's save fields while built (180 days) and while it
   holds (3600), and their end against the game's tooltip.
3. **Shroud / psionic**: a delve (`last_delve_date`, `shroud_cooldown*`), a Shroud power or covenant
   used, a calling refreshed (`CALLINGS_REFRESH_COOLDOWN_DAYS` 360).
4. **Engine cooldowns left**: a federation law change (its timers are read since READER 86 and
   shown on the federation tab, not yet among the cooldowns), the jump drive (`jump_drive_cooldown`).
5. **Rolls**: an envoy on a first contact and a science ship on a dig site — the next roll's date
   against `days_left`, and the cycle after a roll (`last_roll`). The frontier tab's dig-site
   time (`#lib/frontierTime.ts`) assumes a roll every 90 days (`ARCHAEOLOGICAL_SITE_DISCOVERY_DAYS`),
   the skill bonus = the scientist's level, and clues reset per chapter: the game's breakthrough
   tooltip ("current score before dice roll") and the days between two rolls settle all three.
   **Can dig** (the frontier tab, `#lib/digAccess.ts`, 2026-11-29): Ruined Station (Ajandis,
   Thembolon Accord's space, a research agreement) reads "yes" but was missing from the game's
   Findings list in Roaming Cybergang 2243.08.02 — start an excavation there; and one in our
   subject's space (seen only for Under the Ice, begun 2242.06.01).
   **Federation candidates** (2026-11-29): whether the game shows another empire's ideology at
   government intel (the tab assumes so), its colony count from economy intel 1, and an
   association offer's acceptance against the tab's ≈ (same engine terms as an invite assumed).
6. **Days per jump**: a military fleet and a science ship over a known number of jumps, with a
   manual save each few days — calibrates `DEFAULT_DAYS_PER_JUMP` (10, a placeholder).

### 5. Trader enclave deal — trade tab

The trade tab prices XuraCorp's exotic gases (and the Riggans' motes, Muutagan's crystals) from
the 4.5.2 event script: 500·N energy at once, +N a month and −10·N energy a month for 10 years,
N = 1…5 — 14.2 energy a unit whatever N. Not yet seen in game; a deal's modifier in the save
(`enclave_trade_N_xur`) is what the tab reads as "our deal".

- **Do:** open XuraCorp (in contact in the campaign) → strategic resource; hover the options.
- **Send:** a screenshot of the options and their tooltips. If you take a deal, the date — the
  next autosave should show it on the trade tab.

### 11. Predicted votes — galcom tab, Proposable (from 2026-10-23)

Each AI's vote is predicted from the resolution's `ai_weight` × its opinion of us (0.5 at −750,
1.3 at 750, **linear between — assumed**). Checked only on Buzzword Standardization (base 7: the
three members with negative opinion missing from the game's list, exactly). The other proposable
ones carry `?` (conditions the save cannot answer for other empires).

- **Do:** on the Resolutions screen, hover "… Support" of each resolution the tab lists as
  proposable now (Charter of Worker's Rights, Equal Standing Act, Exploitation Act, the two Storm
  ones, Form Galactic Council).
- **Send:** each "Empires likely to support this Resolution" tooltip — compared with the tab's
  "for" list, it tests the opinion curve away from neutral and the unknown conditions.

### 12. Diplomatic weight with envoys or a council seat — galcom tab

Our weight's breakdown matched the game's tooltip at 2214.02.01 (no envoy in the Community, no
council). Envoys (`diplo_weight_delegate_mult`, +10 % each, Gravitas +2.5 %) and a council seat
(`diplo_weight_council_mult` +20 %, and × 1.5 when voting — `COUNCIL_DIPLOMACY_WEIGHT_MODIFIER`)
are listed, not summed.

- **Do:** once an envoy is assigned to the Galactic Community (or the council forms with us on
  it), hover our weight next to "Proposal Queue".
- **Send:** the tooltip; then the tab's "not explained" line shows how far off it is.

### 13. What intel shows of others — diplomacy tab

The tab follows the game's intel levels from the files (pacts and opinions from intel 50) and
treats subjects and wars between others as public — an assumption.

- **Do:** open the diplomacy view of one empire we have intel < 50 on and one ≥ 50.
- **Send:** both screenshots — which pacts, rivals, subjects and wars the game shows of them.

### 15. Naval capacity, and the `all` tab's error page (from 2026-10-25)

Companion mod 0.6.0 exports the naval capacity (`sdash_nc`); never run in game. Separately, the
Mac run of 0.1.1 showed a 500 on the `all` tab after a month, gone on reload — not reproduced
(every replayed state renders server-side), so a browser-side error; charts now rebuild when their
lines change, the suspected cause.

- **Do:** with mod 0.6.0, let an autosave pass with the `all` tab open; keep the browser's
  developer console open (it names a browser-side error).
- **Send:** a screenshot of the fleet manager's naval capacity and the date; any console error
  and the start window's output if the 500 shows again.

### 16. Ethics attraction — the factors the save cannot tell (from 2026-10-30)

Settled 2026-10-30 (throwaway nomad game, 2200.05.01, screenshots
`~/Pictures/Screenshots/screenshot_2026-10-30_20-09-12` … `20-09-53`; `docs/tabs-ethics.md`).
**Settled 2026-10-31 on the 4.5.3 open beta** (Roaming Korinth 2204.08.01, save; dashboard's
ethics tab): the rules now add onto 1, and what the save cannot tell is the council —
`value:count_councilors_with_ethic` = 0.1 (`@council_ethic_attraction`) per ruler or councilor with
the ethic. Egalitarian ×2.45 = 2.25 known + 0.2 (two councilors), xenophile ×2.1 = 2 + 0.1 (one),
spiritualist ×2.1 = 2 + 0.1 (the ruler): every remainder exact, so "From Relations" was 0. The
4.5.2 numbers (×3 = ×2.5 × 1.2, ×2.2 = ×2 × 1.1) fit the same count as a factor. The game's
tooltip (`screenshot_2026-10-31_01-49-58` … `01-50-08`) shows pop attraction, not these factors.
Done 2026-10-31: the dashboard counts the council rule from the save's leaders (extractor
`ethic_attraction.per_json`); the three ethics read ×2.45 / ×2.1 / ×2.1, known in full.

### 17. Amenities, happiness and stability — colony page (from 2026-10-30)

Settled 2026-10-30 (Roaming Korinth 2203.02.01, screenshots
`~/Pictures/Screenshots/screenshot_2026-10-30_22-12-11` … `22-13-38`): approval → stability and
stability → job output are linear (+28.5 at 97.5 %, +28.88 % at 98.143); the amenities' +20 % cap.
**Settled 2026-10-31 (4.5.3 open beta, 2204.08.20, `screenshot_2026-10-31_01-49-08`):** amenities
between the ends are linear too — 9659 provided for 6020 needed (1.604×) gives "Citizen Pop
Happiness +12.0 %"; linear predicts +12.09 % (a curve would be far off: squared, +7.3 %). The
save (2204.08.01) holds 9655.6 / 6020 / 3635.6 free against the tooltip's 9659 / 6020 / 3639 nineteen
days later.

### 18. Wanderlust — an arkship's visit (from 2026-10-31)

The dashboard reads the systems an arkship counted from the star flag `nomads.4720` sets,
`visited_by_nomad@root.owner`.

**Spelling settled 2026-12-07 (roamingcybergang 2271.11.01, 4.6.2 beta):** the save writes it
`visited_by_nomad0` — the id glued on, no `@`. 14 such flags, the `_seen` counters' sum. The
reader assumed `@` until READER 92, so no visit was ever found: targets stayed ⚑ on the map and
unseen in the planner's table (the user's report).

- **Left:** after the re-read (READER 92), a system the arkship entered says "counted <date>" on
  the map, no longer ⚑, and the events tab "Wanderlust: <system> (…)".

### 19. Tech costs on another difficulty or tech-cost scaling (from 2026-10-31)

Measured: cadet and admiral with "Difficulty Adjusted Technology Costs" on Normal (tier 1 ×1.05
and ×1.25). Assumed: Low and High as steps 1 and 3 of Normal's 2, and the ranks of the
difficulties in between (#lib/events.ts techCostFactor).

- **Do:** in a game on another difficulty, or with that setting on Low, High or Off, open the
  technology screen.
- **Send:** a screenshot (a tech's cost) and the save, with the galaxy settings.

### 20. Leader limits per class — leaders tab (from 2026-10-31)

**Settled 2026-11-12** (UNE 6, throwaway DB, 2208.01.02, `screenshots/2026_11_12_6`): the game's
leader screen 2/3 officials, 1/3 commanders, 1/3 scientists — the tab's limits 3 / 3 / 3. One
sample with no cap modifier held; re-check when a tradition or civic raises a cap.

The tab shows hired / limit per class (Roaming Korinth 2204.12: 2 / 4 each), the limit computed:
base 3 + every `country_<class>_cap_add` and `country_leader_cap_add` of what the save shows held —
traditions, perks, edicts, policies, civics, the origin, technologies, timed modifiers. Species
traits, leaders' own traits and situations are not counted.

- **Do:** open the game's leader screen (where it shows each class's count and limit).
- **Send:** a screenshot and the date.

### 21. The outliner's Roman numerals — colony vs. fleet (from 2026-10-31)

**Unverified.** On 2204.12 (4.5.3) the outliner showed "III" on the arkship colony (and beside its
designation, Capital Arkship) and "II" on Military Arkship I. Read as: the colony's numeral is its
governor's skill (Clyda Alford, level 2 + 1 bonus = 3; the colony's `governorSkill` 3, ascension
tier 1, capital building level 2), the fleet's its commander's base level (Fagan Nightsedge, also
2 + 1, shown as II). The leaders tab acts on level + bonus for every role ("fleet (3)"), as the
game's leader tooltip ("Skill Level: (2+1)/10") does. One sample only, both leaders at 2 + 1.

- **Do:** later in the game, when a governor and a commander differ in level or bonus (or the
  colony gets another ascension tier or capital upgrade), hover both numerals.
- **Send:** the screenshots and the date; the save.

### 22. Stability above the cap — colony page, companion mod 0.8.0 (from 2026-10-31)

**Partly checked 2205.10.01** (screenshots `screenshot_2026-10-31_09-25-00`, `-09`): the mod's
`sdash_stab_add` (33.35) is the tooltip's lines but approval (10 + 5.6 + 17.7), and base + flat +
approval's share is the tooltip's sum (110.9; the game shows approval rounded, +27). Stored on
the colony's carrier — the arkship's ship block. Still open:

- **A planet colony**: whether its variables land on the planet (`planets.planet.<id>.variables`,
  which `save.ts` reads). **Do:** once there is one, find `sdash_stab_add` in a save.
- **A stability multiplier** (`planet_stability_mult`, 0 so far): assumed to scale the whole sum.
  **Do:** when one applies (an edict, a situation stage), hover the stability of a colony at the
  cap. **Send:** the screenshot and the date.

### 23. Colony jobs by day — colony page, companion mod 0.9.0 (from 2026-10-31)

**Broken in game — fix the mod first** (seen 2026-10-31 in the 10:59 session's logs, 4.5.3):
`error.log` says `cannot find: num_sapient_pops` (`events/sdash_events.txt` line 181 — no such
trigger in 4.5.3's `triggers.log`; `num_unemployed` and `free_jobs` are there), and every line came
out empty, `SDASH|2|2205.10.02|event|colony-jobs|Peshnab the Faithful|||` once a month, with
"Unknown property `sdash_fj`" for the colony's variables in the log text. The dashboard rejects
those lines (malformed, per line), so nothing is stored. Don't upload 0.9.0+ to the stores before
this check passes.

**2026-11-01, 0.10.1 before its last fix** (Roaming Korinth, 4.5.3, 2206.11.18 → 2207.01.10, save
`2207.01.10.sav`): no `cannot find` any more, but the lines still came out `|||` with "Unknown
property `sdash_fj`" — **the export works, the log line read the wrong scope**: the variables sit
on the colony's carrier (`ships.0.variables`: `sdash_fj=286`, `sdash_un=0`, `sdash_pp=5814`), and
loc in colony scope cannot reach them (its promotions are Owner, System, Sector, Planet, Ship). The
values match the save: `pop_amount` 5814 = `num_sapient_pops`, no civilians, and `free_jobs` 286 =
the farmers' open workforce — the enforcers' 100 open are **not** in it (so it agrees with
`openJobs()` under crime automation, and the unit is workforce). Fixed by logging inside
`carrier = { }` — **seen 2026-11-01**: `SDASH|2|2207.02.02|event|colony-jobs|Peshnab the
Faithful|279|0|5821` (7 more pops, 7 fewer open workforce than the save's 286 / 5814 at 02.01),
no `sdash` error. Lines fire only on a change (3 of 52 days before; none 2207.01.10–02.01, the
values unchanged). Still open below: the numbers against the game's own tooltips.

**Earlier fix:** `num_sapient_pops` is a save field, not a trigger; the mod
now exports `pop_amount` (vanilla's `trigger:pop_amount`). Why `sdash_fj` and `sdash_un` came out
empty too is not known — the next session's `colony-jobs` lines and `error.log` tell whether that
fix was enough. `pop_amount` may count non-sapient pops the save's `num_sapient_pops` leaves out.

**Unverified.** The mod logs a colony's `free_jobs`, `num_unemployed` and `num_sapient_pops` on
each day one changes; the dashboard reads unemployed as civilians and pops − unemployed as
employed. Assumed: those triggers count what the save's `civilian`, `employable_pops` and open
positions (`max_workforce − workforce`) count — `free_jobs` may include the enforcer posts the
dashboard leaves out under crime automation (`openJobs()`), which would show as a jump at each save.

- **Do:** with the mod at 0.9.0, queue a building with jobs on the arkship; on the day it finishes
  and the few days after, hover the colony's jobs and pops in the game; a manual save on one of
  those days.
- **Send:** the screenshots with their dates, the save. Check: the `colony-jobs` lines in
  `logs/game.log` against the game's numbers, and the Pops chart's tick days against the saves'.

### 24. System entry events — map and events tab, companion mod 0.10.0 (from 2026-10-31)

**Partly checked**: Bir and Helito as the user saw them (2026-10-31); the four abandoned gateways
reduced to two by their once-flags (Urakhannon's Maw's L-Gate, Acamar) — not asked whether those
two showed the popup. Unverified: the mod's `system-entered` line (`[From.GetName]` in a
ship_event's scope), and the matches' other conditions (a match is "likely").

- **Do:** with the mod at 0.10.0, enter a new system (any) and one with a popup.
- **Send:** the date and the popup's title; `logs/game.log`'s `system-entered` lines. Check: the
  events tab dates the popup's system to that day, and a system without a popup shows nothing.

### 26. Arkships on the maps, settling down — map, migration and expansion tabs (from 2026-11-01)

Read from the Roaming Korinth saves (2207.02.01: the capital arkship Peshnab the Faithful at
Selea, system 563), not yet seen beside the game. **Assumed**: Arkship Remains' +60 %
environment tolerance counts on every colonizable class, also where the species' own
habitability is 0 % (an Ark-preference species: `trait_pc_ark_preference` gives only
`pc_ark_habitability`) — so the expansion tab's "Hab. settled" reads 60 % on every planet for
such a species. Whether the game's expansion planner shows a settle target's habitability at all is
unknown too.

- **Do:** on Roaming Korinth, open the galaxy map at the capital arkship; then the expansion
  planner with the arkship selected (settling needs Adaptability finished first — until then the
  planner may hide the targets).
- **Send:** both screenshots and the date. Check: the dashboard's arkship marker and "capital"
  button land on the same system; the planner's habitability for a target matches "Hab. now", and
  once settled the planet's habitability matches "Hab. settled".

### 27. Map modes and full window — map tab (from 2026-11-02)

Recomputed from `__data.json` on a DB copy (Planetforgers 2214.02.01, Roaming Korinth
2207.02.01) but never compared with the game's map or drawn in a browser. **Assumed**: the
diplomatic order and colours as `common/map_modes/00_map_modes.txt` lists them; our relation
record's `threat` is the threat we feel from them, not theirs from us (every empire read 0 in both
campaigns, so nothing showed it); the save's `hostile=yes` is not the game's `is_hostile` (it sat
on our subject Lolehndra, so the war colour comes from wars alone).

- **Do:** in a campaign with several contacts, the game's diplomatic (Ctrl+X), opinion (Ctrl+C)
  and AI attitude (Ctrl+V) map modes, zoomed out over the known empires; then the same modes on
  the dashboard's map tab, also in "⛶ full window", once with "wide + table".
- **Send:** the three screenshots and the date. Check: each empire's colour and its reason match
  the game's; an empire that threatens us (after a war or a conquest nearby) shows `threat` above
  0, and whose record it is in; full window fills the browser, the table beside scrolls on its own
  and Esc goes back.

### 28. Deficit fee and what-ifs — colonies, colony and government tabs (from 2026-11-02)

The fee rule (MattMills/stellarstellaris-win, inferred there) fits our saves within 4.4 % (the
budget's `planet_resource_deficit` against the sum), but no colony's own share has been seen in
game, and the what-ifs (⚙ What-ifs, a spoiler) are estimates never compared with a change made.
**Assumed**: the capital is the colony whose shortfall `country_base` covers; an output modifier
adds its share of today's output (an upper bound); a designation's candidates are those of its own
kind.

- **Do:** with the switch on, note one edict's "≈ if enacted now" and one colony's designation
  what-if; enact the edict (or switch the designation), let a month pass, then the budget's
  Planetary Deficit line (hover) and the resource's income tooltip.
- **Send:** the screenshots before and after, and the date. Check: the colonies tab's deficit
  total against the budget line; the month's change against the estimate.

### 29. Influence and pacts — influence and pacts tabs (from 2026-11-05)

**Power projection settled 2026-11-12** (UNE 6, 2208.01.02, `screenshots/2026_11_12_7`, `_8`): the
fleet manager's tooltip spells the rule out — Naval Coverage 100 % = "From Navy Size" 130 (Navy
Size 65 × (1 + Base +100 %)) ÷ Empire Size 52, capped at 100 %; Max 2.00 (Base +2.00); the top
bar books Power Projection 2.00. So the fit's inner "2 ×" is a +100 % base modifier on navy size
(a modifier could change it), the outer 2 the max. The influence tab read booked 2, max 2,
coverage 1 (navy 65, size 52).

Power projection is a fit, not a rule from the files: 2 × min(1, 2 × used naval capacity ÷ empire
size), exact in 40 saves; with no navy it books 0.2 (two empires, 2026-11-05 — settled), read as
a 10 % coverage floor. Income
lost at the storage cap is inferred without the companion mod (a stockpile that did not move
although the budget booked a gain).

- **Do:** hover the influence income in the top bar, and the navy size / naval coverage line of
  the fleet manager; note the influence stockpile.
- **Send:** the screenshots and the date. Check: the influence tab's sources and "Not collected"
  against the tooltip's Power Projection line and its maximum (`country_power_projection_max`).

### 31. What the engine adds to job output — jobs tab (from 2026-11-05)

**UNE 6's capital exact 2026-11-12** (2208.01.02, `screenshots/2026_11_12_10`): Technician 53.43 =
base 39.60 × (1 + 10 % Prosperous Unification + 20.94 % High Stability + 4 % Governor Skill); the
jobs tab predicts 53.44 with the same three lines, rest 0 (energy, minerals and food alike). The
Planetforgers' and Korinth's remainders below are still open.

**High Stability settled 2026-11-05**: +30 % × (stability − 50) ÷ 50 (the throwaway game's Physicist
tooltip: stability 73.345 → +14.01 %), now counted. Low Stability (−50 % × (50 − stability) ÷ 50) and
the governor's sector effect (not for its own colony) settled 2026-11-06 from the 2219.01 Miner and
Technician tooltips. Left in the panel's "Rest": +10 % on Planetforgers' capital research (Pleased,
+25 % workers and specialists — when?), −1 % (Theian Preservers 2201) and −3 % (Korinth) on worker
jobs, alloys and minerals on Planetforgers, and job output lost in a resource shortage (inputs).

- **Do:** hover a worker job's output (Miner, Technician) on a capital, and on Planetforgers' capital
  a Physicist's.
- **Send:** the tooltips and the date. Check: the lines the panel does not count yet.

### 32. Which contracts the game shows — contracts tab (from 2026-11-07)

The save holds every contract (`missions` + `contracts.available|in_progress`) but not who may
see one. The tab's rules are ours (`#lib/contracts.ts`): a nomad sees what it took and the offers
of empires it has communications with; a settled empire only the contracts it issued — others'
are a spoiler (by range beyond the border) or a cheat. Unknown: whether a settled empire sees
other empires' contracts at all (map icons, a list), and whether a nomad's list leaves out offers
it cannot accept (`possible_operator`: already on the same contract, a tech, out of reach).

- **Do:** as a nomad, open the contract list; as a settled empire with nomads around, look for
  contract icons on the galaxy map in systems that are not yours.
- **Send:** the screenshots and the date. Check: the contracts tab's rows without spoilers (the
  normal view should show exactly the game's).
- **Details (from 2026-11-18):** Roaming Cyber Gang 2218.12.01 offers Colony Startup (Pact of
  Fellnoll) and Diplomatic Support (Mishar Pact). **Do:** open each offer, hover its reward; order
  Selborne toward the contract's system and read the arrival estimate. **Check:** reward 750 trade
  - 150 society research + 50 influence, and 1750 trade + 350 unity + 50 influence (0 contracts
    completed: ×1 — a higher figure in game is `nomadic_contract_value_mult`, then drop or fit the
    ≈); "Colony Startup" 180 days, any arkship; the ETA against "3 jumps" decides whether the tab can
    give days.

### 33. Design stats and the starbase list — fleets and starbases tabs (from 2026-11-09)

**Partly checked 2026-11-12** (UNE 6, 2208.01.02, `screenshots/2026_11_12_11`, `_12`; design
Cheetah, screen, id 2451: point defence + 2 small red lasers, Reactor Booster): hull 200, armor
200, shields 100, power +35 (90 − 55), cost 108 alloys — **all equal** to the designer. Evasion
60 vs 62.3 %, speed 160 vs 166.22, upkeep 1.53 energy / 0.588 alloys vs 1.46 / 0.56 — the empire
modifiers, as expected. **Damage**: the designer says 9.51 a day, the tab's dmg/cooldown 1.33; no
plain unit fits (×10 = 13.3, with accuracy 11.1) — still open; a design without point defence
would tell whether PD counts. Starbases: the Sol starport 2 / 2 modules, 1 / 1 building, as the
game's panel; the only non-outpost, as the outliner.

The fleets tab adds a design's base stats from the game files (`#lib/designStats.ts`): hull,
armor, shields, evasion, speed, power, cost, upkeep, weapons — techs and empire modifiers left
out, so the designer's numbers should be at least these. The weapons' "dmg / cooldown" is ours;
the CSV's cooldown unit has not been matched with the designer's damage per day. The starbases
tab's table should list what the outliner lists.

- **Do:** open the ship designer on a saved warship design (one with a Reactor Booster if there is
  one) and hover hull, armor, speed, power and a weapon's damage; open the outliner's starbases.
- **Send:** the screenshots and the date, with the fleets tab's design detail and the starbases
  tab beside them. Check: which lines differ only by empire modifiers; the cooldown's unit.

### 42. Resettlement, exact — migration tab, companion mod 0.16.0 (from 2026-11-22)

**Assumed** (`sdash.31` on `on_pop_group_resettled`): From is the previous colony and `carrier`
reaches its planet or arkship from it; `local_pop_amount` holds the pops moved and reads as a
variable in the pop group's scope (as vanilla's refugees.4 checks it); the hook fires for a
player's resettlement (vanilla's bio.751 shows it fires for an event's `resettle_pop_group` too).
**Seen 2026-11-22** (Roaming Cyber Gang, 2228.04.09, one resettlement ordered): two lines, one per
pop group — `Selborne|Farleigh|100|Robot` and `…|32|Robot` — and no `sdash` line in `error.log`;
so From, `carrier` and `local_pop_amount` work. The save books the user's earlier resettlement
(unemployed robots to the new arkship) in the same unit: 2227.09.01 Selborne −239, Farleigh +239,
on the migration tab as one exact flow. **Confirmed** by the 2228.05.01 autosave: Selborne
(colony 0) −132, Farleigh (colony 178) +132 = the two lines. Still to see: the tab's flow for
2228.04, drawn from the lines.

- **Do:** with mod 0.16.0 linked, resettle one pop group between two of your colonies; let the
  month end (an autosave).
- **Send:** the `SDASH|…|event|resettled|…` line in `logs/game.log` and any `sdash` line in
  `logs/error.log` (copy both before restarting); the migration tab's violet flow for that month.
  Check: from, to and pops against what you ordered; the save's `GROWTH_CAT_RESETTLE` on both
  colonies (−n / +n) against the line.

### 43. First contact difficulty — frontier and contacts tabs (from 2026-11-22)

**Seen** (2228.04.09, the user's First Contacts screenshots, same moment as the save; the
detail windows 2026-11-22 16:23: Gimel stage 3, difficulty 11, skill bonus 7, insights 7, 40 %;
Gamma stage 2, difficulty 7, skill bonus 7, insights 0, 10 % — the tooltip gives no breakdown): the game
shows the stage's `difficulty` plus something. Not the source either (checked in the 4.5 files):
the Isolationist diplomatic stance shown under Gimel's species (no first contact modifier), nor
`intel_encryption_add` (none of its sources fits). +2 for a cautious protocol (`first_contact_defense_add`,
the only source in the 4.5 files) explains Xi 9, Phi 7, Caravaneers 5 and Artisan Troupe 3, but
Gimel (cautious, stage 7) showed 11, and Gamma and Epsilon (attack allowed, stage 5) showed 7: +2
from elsewhere. The dashboard marks difficulty ≈ until this is known.

**Found 2026-11-22.** Companion mod 0.16.0's export of every country's
`first_contact_defense_add` (`sdash_fcd`, 2228.06.01 autosave) read exactly the protocol: 2 for
the cautious, 0 for the rest — not the extra. What Gimel, Gamma and Epsilon share is the
**xenophobe** ethic (Gimel fanatic): +2, engine-side, in no game file. Stage + modifier +
xenophobe matches all 7 contacts on the screenshots (`firstContactDefense()`, READER 78).

- **Do:** at the next look at the First Contacts screen, compare a few contacts with the frontier
  tab — Pi Aliens (new at 2228.06.01, stage 5, neither cautious nor xenophobe) should read 5;
  ideally a fanatic xenophile or a gestalt, to rule out other ethic terms.
- **Send:** the screenshots. Check: each matches; a miss names the next term to fit.

### 46. Federation law votes — federation tab, companion mod 0.16.2 (from 2026-11-29)

**Assumed** (`sdash.32`/`sdash.33` on `on_federation_law_vote_succeed` / `_failed`): This is the
federation's president, From the proposer, and the events fire for every vote of a federation
with a player in it. Never seen in game: CWTools finds nothing in them, nothing more. Without the
line the history keeps its "≈ vote failed" estimate from the category's cooldown.

- **Do:** with mod 0.16.2 linked, in a campaign with a federation, let a law vote end (propose
  one, or wait for an AI member's).
- **Send:** the `SDASH|…|event|fed-vote|…` line in `logs/game.log` and any `sdash` line in
  `logs/error.log` (copy both before restarting); the federation tab's history for that day.
  Check: passed/failed and the proposer against the game's federation window.

### 47. Dig sites a research agreement opens — pacts and frontier tabs (from 2026-12-04)

Built from the game rule alone (`digSitesOpened()`, docs/tabs-galaxy.md "Pacts to offer"), never
seen on a real save.

- **Do:** on a nomad campaign (Roaming Cybergang), with the `pactAdvice` spoiler on, open the
  pacts tab, then the frontier tab's dig sites.
- **Send:** a screenshot of the research offers with a "+N dig sites" badge (hover it), and the
  game's dig-site window for one listed site. Check: the site lies in that empire's space and the
  game refuses to excavate it now; the frontier row's "→ offer one" lands on that empire's row.
  After an agreement is signed, the site turns "yes" on the frontier tab and the badge goes.

### 49. Federation research sharing — tech tab (from 2026-12-09)

Built from the files and the 4.6.2 patch notes alone (`agreementLines()`): a member of a Research
Cooperative counts as a research partner, and on a tech another member has, the speed line is the
federation's sharing (its perks' `federation_research_sharing_mult`: 25 % plus 5 % per
`research_share_*` level) instead of the agreement's 25 %, the higher of the two since 4.6.2.
Unchecked: whether the two add up instead, and whether the country modifier
`research_sharing_mult` ("Research Sharing from Agreements": ambassador traits, a waystation
module) raises the agreement's 25 %; the dashboard leaves it out.

- **Do:** on 4.6.2, in the Roaming Cybergang campaign (we preside over a research federation),
  pick a tech another member has, and one only an outside research partner has, if there is one.
- **Send:** a screenshot of each tech's research speed tooltip (hovered in the research view) and
  the save of that day. Check: the tech tab lists one line per tech with the same value as the
  tooltip.

## B. Throwaway-game sessions (console cheats; separate `DASHBOARD_DB`)

Setup as in `docs/testing.md` → "Testing in a throwaway game".

### 30. Research agreements and migration treaties — pacts tab (from 2026-11-05)

**Settled 2026-11-05: the +25 % adds** to our other research speed bonuses (throwaway Theian
Preservers 2200.06–07: ×1.26 → ×1.51; the tooltip lists the agreement as +25.00 %). **Two partners
with the same tech count once** (2200.08–2201.01: ×1.51 with both; the tooltip lists only one
agreement line). Open: how fast pops cross under a migration treaty (the tab shows species
counts per empire; no save of ours has seen a pop cross yet — Planetforgers' 719 Pyrrag'Thul with
the Oklarr may predate the treaty).

**Throwaway Theian Preservers, 2200.10–2214.01 (pacifist, fanatic materialist; treaties with three
xenophile AIs):** no pop arrived in our empire in 11 years — with 1,000+ open jobs on two colonies,
one of them arid (80 % for the Baanthurians, the crater modifier removed), migration allowed on
both sides, policies `resettlement_allowed`. Meanwhile treaty migration ran between the AIs
(Belmacosa homeworld: 502 Baanthurians at 50 % habitability, 118 Humans; United Nations: 112
Baanthurians) and **our own species left us**: 338 Theians in three new Baanthurian colonies — our
grown pops (they start as civilians, Dev Diary 388) emigrating while our open worker jobs stayed
open. Every receiving empire is xenophile; xenophilia has no migration modifier in the files
(`common/ethics/00_ethics.txt`, only pop attraction). **Not the condition:** with our pacifism
swapped for xenophile by console (2214), still no immigrant by 2219.01, while emigration went on
(Theians: 478 with the Baanthurian Council, 102 with the United Nations, a treaty partner). Open,
and engine-side: what makes an empire a destination — the dashboard only reports it.
The pacts tab lost the emigrants: the Baanthurian treaty ended, and `speciesByEmpire` reads only
current partners.

- **Do:** two research agreements with empires that both have a tech we can research
  (a throwaway game), research it, hover its
  progress in the research screen; a migration treaty with a neighbour and two months.
- **Send:** the tooltip's speed bonus lines and the dates. Check: the pacts tab's "extra this
  month" against the tooltip; the species counts across the two months.
- **Stacking, in the throwaway game:** give a second empire the tech in progress (`play <id>`,
  `research_technology <tech>`, `play 0`), sign a research agreement with it, two months: ×1.76
  (1.51 + 0.25) means each partner counts, ×1.51 once.

### 34. Unofficial designs and the Transit Hub — fleets and starbases tabs (from 2026-11-09)

Read from one save only (UNE 6 2208.01.01): a design no longer saved stays in `ship_design` while
ships use it, and `ship_design_implementation.upgrade` names the design they upgrade to. The
starbase planner ranks the Transit Hub (Hyper Drive II, a starport, a colony of ours) by the
system's civilians and growth — no save on this machine has researched Hyper Drive II, so it was
only seen on a DB copy with the tech added.

- **Do:** in a throwaway game, save a corvette design, build two corvettes to it, delete the design
  in the designer, save a new one, and let an autosave come. Then research Hyper Drive II and
  check the starbases tab's planner:

```
research_technology tech_hyper_drive_2
```

- **Send:** the date, a screenshot of the fleet's ships (their design names), and of the Transit
  Hub's tooltip on a starport with a colony. Check: the fleets tab shows the deleted design as
  unofficial with the right upgrade target; the planner lists the Transit Hub at that starport.

### 6. Trade calibration — the rest (paused 2026-10-23)

The trade model is fitted to tooltips at 16 empires, gifts and deals (2026-10-23; summary in
`docs/trade-calibration.md` → What we know, how to resume → Paused). Done in the campaign without
cheats — tooltips set up, not sent — not in a throwaway game. Open:

- the gift's decay: solved (2026-10-24) — the whole stack loses 2 a year, on the first gift's
  anniversary; a further gift does not reset it (`docs/trade-calibration.md` → Gifts);
- when a monthly deal breaks: in game it ended with "the other empire can't afford the monthly
  rate of resource X" — at a zero stockpile, or a negative net income? The deal finder's monthly
  mode assumes the stockpile runs out (net income after paying, months it lasts);
- the drift of basic resources (minerals and food up 6–9 % every half year, energy 10 % then
  flat, the rest steady; ruled out so far: `docs/trade-calibration.md`): its shape — KhellZen's
  seven-resource tooltip (nothing sent) at every monthly autosave for a few months. Smooth points
  to time, steps to a state change on their side (then compare that month's save). 2213.08 → 2214.01:
  no step, ~1 % down at 10,000's resolution. Mind an AI's room (0.8 of storage): offer 10,000
  only where it fits;
- the galactic market: **still open** — the 2026-10-24 throwaway test (`docs/trade-calibration.md`)
  founded it with us as its only member (no Galactic Community, so no AI had access); it showed our
  access changes nothing an AI values, not what an AI on the market does. Redo with the Community
  founded and the AIs in it;
- strategic resources: at once measured (2200.03.01 throwaway game, `docs/trade-calibration.md`);
  left: one monthly deal to confirm the 0.5 × months rule holds for them too (nanites are not
  tradable);
- the basic resources' curves at game start differ from the campaign's (consumer goods, alloys,
  food, trade; same file): when do they change — a step at some event, or gradually?;
- where a fallen empire's room really ends in a deal: its storage is known now (companion mod
  0.5.0: base + 120,000), so offer it alloys up to and past 0.8 of that to see the cut-off;
- a second monthly cap, net − `TRADE_MIN_RESOURCE_DELTA` (10): the mod "Stop Guessing What AI
  Will Trade You" (Workshop 3832466386, 2026-11-09) shows min(0.3 × gross, net − 10) a month,
  read off the define's name, not measured. `monthlyCap()` has the first half only; our one
  measurement cannot tell (KhellZen 2212.08: gross 181.9, net 95.2 — 54 against 85). Find an
  empire whose net is small against its gross (gross 100, net 20: the mod says 10, we say 30),
  ask it for that resource a month and note where it turns −1000;
- trading at war: the same mod lists no empire we are at war with, the trade tab does —
  `action_offer_trade_deal`'s `possible` has no war condition, so try the diplomacy screen with
  an empire at war with us (we filter the berserk machine fallen empire since 2026-11-09, its
  `potential`).

### 7. Stored research — tech tab

**Settled 2026-11-28** (Roaming Cyber Gang 2237.09–10.02, `docs/open-points.md` → "Stored
research"): the draw is the base gain, added unboosted; the game's tooltip and months remaining
count it boosted.

`docs/open-points.md` → "Stored research". The 4-day puzzle is solved (a monthly chunk after the
1st's autosave), and the game's tooltip shows stored research adding the modified monthly gain
while drawing the base. Left: confirm the draw per month equals the _base_ gain over a few months,
and what a tech finishing mid-month does with its overflow — plain monthly autosaves of the
campaign suffice, no cheats.

- **Send:** nothing; read from the next autosaves (`tech_status.stored_techpoints` vs. progress).

### 27. Multiplayer detection — ⚙ cheats off, companion mod 0.11.0 (from 2026-11-03)

`docs/no-cheats.md`. The rule: a save whose `player` block names an account
or lists two players is multiplayer. Seen so far: single player `unknown` (106 saves); Oracularity
of Noerm, a new multiplayer game, only `MirkoMachine`; UNE 2 `unknown` alone at 19:01, then
`unknown` + `MirkoMachine` in every save from 19:41 on — after the Noerm session, loaded in a way
nobody remembers. If a single-player load adds the account, the rule calls such a game
multiplayer and turns its cheats off wrongly.

- **Single player after multiplayer:** host any multiplayer game, quit to the menu, load a fresh
  single-player save (e.g. `dashboardtest1` 2200.01.01) in **single player**, save → its `player`
  block. `unknown` alone: the rule stands; `unknown` + the account: the rule needs another signal.
- **A single-player save hosted:** load a single-player save through the multiplayer lobby, save
  → its `player` block (UNE 2's shape expected), and with mod 0.11.0 the
  `SDASH|2|<date>|event|multiplayer` line in `game.log` at the next month.
  **2026-11-04, 4.5.3 (4e91), passed for the mod:** Yorphian Extractorate, a single-player game
  loaded through the lobby, the empire picked again ("Previously Played By: unknown",
  `screenshots/2026_11_04_1.png`): `game.log` has `SDASH|2|2203.11.01|event|multiplayer` (mod
  0.11.0), and the autosave 2203.11.01 lists `unknown` + `MirkoMachine` — UNE 2's shape, so the
  save rule agrees. A first lobby run (mod still 0.10.1) seemed to leave `unknown` alone, but that
  file's time went unchecked and the second run overwrote it: no evidence either way.
  **The dashboard passed too:** with that campaign viewed, ⚙ says "This is a multiplayer game:
  the cheats are off" and lists no cheat switch.
- **The dashboard:** with that campaign viewed, ⚙ says "This is a multiplayer game" and no cheat
  switch is listed; a tab with a cheat on before (e.g. `historyAll`) shows only what you know.
- **Send:** the save names, and whether the lobby or single player loaded each.
- **Seen 2026-11-07, open:** UNE 5 (`unitednationsofearth5_505588286`, the Ancient Highway's run
  43, 4.5.3, a new game with that mod and dev tools — no companion mod) lists `MirkoMachine`
  alone in its autosaves 2222.04–07, so the dashboard reads it as multiplayer and bars every
  cheat and intel spoiler there. Whether it was started through the lobby is not known; ask
  before changing the rule.
- **A single-player Ironman game names the account (2026-11-06, answered):** UNE 2's
  `ironman.sav` (4.5.3; the game restarted without mods, then a new **single-player** Ironman
  game, the user) lists `MirkoMachine` alone, the Noerm shape. So an account name is a
  multiplayer signal only outside Ironman: `multiplayerPlayers()` ignores it there since READER 48.
- **The native build names the account in single player too (2026-11-12, answered):** every save
  the native Linux build wrote (UNE 6, 4.5.4, and every campaign since the switch from Proton)
  lists `MirkoMachine` alone; the same campaigns' Proton saves said `unknown`. So a name is never a
  multiplayer signal: since READER 56 only two or more players are (`playerCount()`).

### 25. A root 404 during the first start — release smoke test (2026-10-31)

Smoke-testing the v0.1.6 Linux zip on an empty data folder, `/` answered 404 once, seconds after
answering 200, while the backlog of other campaigns was being read; the log showed nothing. Not
reproduced: 116 later requests, including a second empty data folder polled every second through
the backlog, were all 200. If a player reports a blank first page, start here.

### 35. District automation — colony what-ifs, colonies tab (from 2026-11-12)

**Settled 2026-11-12** (UNE 6, throwaway DB, Earth, 2208.01.04 and the 2208.02.01 autosave,
`screenshots/2026_11_12_17`–`_25`): Agricultural Focus (`tech_food_processing_1`) added 400 farmer
positions (800 → 1200), the Automation Building: Farmer **300 automated = 25 % of all 1200**; the
automation took open positions first — pops 800 → 900 (one more worker from the civilians), none
freed. Workforce 1290 = 900 pops + 90 job efficiency (pops only) + 300 automated; output base
77.40 = 12.9 × 6, so automated workforce produces like pops. Energy: "Automated Workforce" 12.00 =
300 ÷ 100 × 4 (in the job's and the colony's upkeep), the building 8 (Buildings 11 → 19). The save
reads the same (positions 1200, automated 300, pops 900, bonus 90). All three assumptions hold.

The what-if (`#lib/jobAutomation.ts`) assumes an automation building's 25 % (50 % for the upgrade)
is a share of the job's **positions** (4 farming districts = 800 farmer workforce → 200
automated), that automation takes open positions before those pops work, and that each automated
job costs its stratum's energy (`automation_resources`, workers 4) on top of the building's 8.
The save's per-job `automated_workforce` and the budget's `planet_automated_jobs` agree with the
rate (one empire 2200.01.01: 1519.6 predicted, 1527.8 booked), but no building of ours has been
built yet.

**2026-11-12, first try (UNE 6, throwaway DB):** the building cannot go into a district without
a zone — the user's catch; 4.5.4 `common/zones/00_zones.txt`: `zone_default` and `zone_urban`
exclude every `*_automation` building set, the resource zones (Agricultural Focus …) take them.
Earth's farming, mining and generator districts had no zone (the snapshot's `districtList`), so
the what-if now says "needs a zone in the Agriculture District first" (`zoneNeeded()`). Before
(`screenshot_2026-11-12_20-43-46`): Farmer +200 automated, frees 200, 600 minerals, −16 energy a
month (8 + 2 × 4).

- **Do:** in a throwaway game with Assembly Patterns (`research_technology tech_assembly_pattern`)
  note the colony page's "District automation" line for farmers, build a farming zone, then the
  Automation Building: Farmer (`instant_build`), let a month pass and save.
- **Send:** the farmer job's tooltip (automated workforce), the colony's energy upkeep tooltip
  ("Automated Jobs" line and the building's) and the date. Check: automated = 25 % of positions;
  energy = 8 + automated ÷ 100 × 4; whether pops left the farmer jobs or open positions filled
  first.

### 36. Which jobs a workforce key reaches, and what efficiency costs — bonuses tab (from 2026-11-15)

`researcher_jobs_bonus_workforce_mult` (Research Subsidies, Scientific Revolution, Academic
Privilege, psionic traits: "Bonus Workforce for Researcher jobs") names `researcher`. In 4.5.x that
is a paragon background job with `possible = { always = no }`
(common/pop_jobs/10_paragon_fake_jobs.txt), not physicists, biologists or engineers. So either the
engine maps it to the research jobs, or the bonus reaches nobody. No save of ours has the edict.
The tab treats it as reaching job `researcher` only, so it lists no line for it. The measured pile
holds whatever it really does.

- **Do:** in a throwaway game, `resource unity 5000`, note a colony's physicist tooltip (workforce),
  enact Research Subsidies, let a month pass and save.
- **Send:** both physicist tooltips and the date. Check: the save's `bonus_workforce` for
  physicists rises by 10 % of their workforce, or not at all.
- **Also:** a ship's upkeep and a building's build time in game against the tab's base and pile.
  (That job efficiency scales upkeep is confirmed: `docs/workspace-notes.md`, physicists
  2026-10-31.)

### 39. Research options on the 2nd — Upcoming and tech tab, companion mod 0.13.0 (from 2026-11-16)

`docs/companion-mod.md` ("Research options"). The mod asks `has_tech_option` for each of the 631
techs of the 4.5.4 data DB on the 2nd of each month (`sdash.6`). Replayed on a DB copy only (Roaming
Cyber Gang, node 460, 2026-11-16): Upcoming and the tech tab switched to the replayed list.
**Seen in game 2026-11-16** (Roaming Cyber Gang, 2213.09.02, Research options+ on: up to 6 cards):
17 `tech-option` lines and one `tech-options-end`, no `sdash` line in `error.log`; physics 5 and
society 6 matched the research screen card for card (bio-ship names: Fusion Metabolism = Fusion
Power), engineering 6 by count; the tech under research (Ceramo-Metal Materials) is among the
logged cards. Still open: the cost on the 2nd at full speed, and Upcoming's "later" row.

- **After a researched tech** (`sdash.7`): **seen in game 2026-11-17** — Specialized Combat
  Computers finished on 2214.01.02, the day the month's list was logged (the flag set by `sdash.1`
  on the 1st did not block it); 2214.01.03 logged one list of 18 cards with physics' six new ones,
  equal card for card to the save of 2214.01.04 in all three fields. Still open: two techs
  finishing on one day log one list.

- **The lines come at all:** with mod 0.13.0 linked, play past a 2nd → `game.log` has
  `SDASH|3|<date>.02|<run>|event|tech-option|…` lines and one `tech-options-end`; `error.log` has
  no `sdash` line (a tech key the game does not know would show there).
- **Same cards as the game:** compare the logged techs with the research screen on that day
  (screenshot). Open: whether the tech **under research** is among them — the save's cards hold it,
  and `withLiveOptions()` adds it when missing (else every 2nd would read as a new draw).
- **Cost:** 631 trigger checks once a month — any hitch on the 2nd at full speed?
- **Send:** the `SDASH` lines of one 2nd, the research screen of that day, and whether Upcoming
  showed the "later" row for a tech planned with − want.

### 40. The Edict Fund — government tab and recommendations, companion mod 0.14.0 (from 2026-11-18)

The edict what-ifs pay unity upkeep only beyond the fund's room (`#lib/edictFund.ts`). Assumed:
the fund is `country_edict_fund_add` × (1 + `country_edict_fund_mult`); it pays the upkeep after
`edict_size_effect` and `edicts_upkeep_mult`; the budget's `edicts` unity is what goes beyond it.
Without the mod: the estimate leaves out jobs (bureaucrats and priests under some civics).

- **Do:** with mod 0.14.0, in the nomad campaign, open Government → Edicts and hover the Edict
  Fund; enact an edict that fits in it, save, then one that does not, save.
- **Send:** the fund tooltip (total and its lines) and both saves. Check: `sdash_ef_add` /
  `sdash_ef_mult` against the tooltip, the fund against the dashboard's popup, and the second
  save's booked `edicts` unity against the what-if's "pays".

### 41. Arkship spinal modules and contract ships — contracts tab (from 2026-11-22)

`acceptNeeds()` names Stellar Ignition's Stellar Igniter and Deep Scan's System Scanner but never
judges them met: both are spinal modules, and no save has shown one on the player's arkship yet
(Roaming Cybergang 2227.09.01: only utility modules, in the arkship station's `modules`). Also
assumed: Pest Control and the Heirs' station count a battle won by any fleet of ours, so the Where
column says "military fleet" — whether an arkship's battle counts is not checked.

- **Do:** in a throwaway nomad game, research and build a spinal module on an arkship
  (`research_technology tech_arkship_stellar_igniter`), save; win a fight against space fauna
  with the arkship alone during a Pest Control contract.
- **Send:** the save, and whether the contract counted the arkship's win. Check: where the save
  stores the spinal module (the starbase's `modules`, or elsewhere), then let `acceptNeeds()` read it.

### 44. Ideologies and ambitions — ideologies and ambitions tabs (from 2026-11-24)

Built 2026-11-24 from the throwaway `unitednationsofearth2_-629118313` (Willpower, 32 AIs, our
Human Liberalism with three tenets, Force of Will for us, Nemesis for the Commonwealth of Man, the
one AI we talk to, and Hyperthermia for an unknown AI). Continue in that game: its saves up to
2200.08.01 are the test material. Read the workspace's `docs/vanilla-behaviour.md` first. Save
shapes: `docs/save-format.md` ("Ideologies", "Ambitions"). Background: `docs/open-points.md`
("Ambitions and ideologies, built 2026-11-24").

1. **One-word ideology names.** The tab's "Raxycodiumity", "Jurinnism" and "Tchaaskeranology"
   take the species name as the prefix; the engine's `GetPrefixFromAdj` may cut it differently.
   - **Do:** `event devtools.5` (communications with every empire), then open the Ideologies view
     and scroll to the Spiritualist Religions.
   - **Send:** the screenshot. Check: each name against the tab with `ideologiesAll` on; a miss
     shows how the prefix is cut (`ideologyWord()` in `server/save/values.ts`).
2. **The Ideologies view's fist count.** The "%" is settled (2026-11-24, see `docs/open-points.md`);
   the "0" beside the fist icon is not read yet.
   - **Do:** hover it on a foreign ideology.
   - **Send:** the tooltip. Then find the matching save field.
3. **Ambitions revealed beyond the personality.** The spoiler reads only the personality.
   - Force of Will: done 2026-11-24 (see `docs/open-points.md`).
   - Nemesis level 2: 1000 menace (`resource menace 1000` while playing that empire, see "Observer
     mode" in the workspace `AGENTS.md`) and the first Become the Crisis special project.
   - Hyperthermia's opinion "Thermarchy Empire" needs level 2, which needs the Galactic Crucible
     megastructure: likely too heavy to stage. Skip unless a campaign gets there.
   - **Send:** the AI's diplomacy screen and the opinion tooltip after each. Check: what the game
     shows at each level, so `REVEALING` (`#lib/ambitions.ts`) can count opinions too.
4. **The two tabs in a browser.** All switches off: seen 2026-11-24 (throwaway
   `unitednationsofearth4_-337465913`, 2205.10.01, screenshots
   `~/Pictures/Screenshots/screenshot_2026-11-24_21-53-44`, `21-53-57`); findings in
   `docs/open-points.md`. Still to do: once more with the spoiler and the cheats on.
   - **Send:** screenshots of anything misplaced.

Not checks but open work, in `docs/open-points.md`: each objective's reward in this galaxy, months
to the next ambition level, an ideology's level modifiers. And the zips pin extractor v0.1.25:
move `extractorVersion` to v0.1.26 or later at the next release, or players see tenets by their keys.

### 45. Ancient Highway 1.0.0 — highway tab (from 2026-11-26)

Built 2026-11-26 from real saves without a repair under way (`docs/tabs-galaxy.md`, "Since the
mod's 1.0.0"). A throwaway game with the mod and DevTools; its console events are in
`../stellaris-mod-AncientHighway/docs/console.md`.

1. **A repair under way.** The reader's shape (star flag `ahw_repairing`, system variable
   `ahw_repair_left`) follows the mod's script; no save had one.
   - **Do:** `event ahw_debug.6`, a day, `event ahw_debug.45`, `event ahw_debug.8`, then start the
     repair on the gate yourself (not `ahw_debug.40`, which finishes it at once); a manual save
     a few days in.
   - **Send:** the save's name. Check: the tab says "repair under way: N days left", N as the
     mod's count (`grep -a -A3 ahw_repair_left` in its gamestate); copy the block into
     `highway.test.ts` as the fixture.
2. **Names from the mod's texts.** On a throwaway DB without a launcher DB the resolutions and
   highway systems read as keys (`resolution_ahw_share_charts`, "ahw portal 2").
   - **Do:** with the real dashboard (`sdash`), `event ahw_debug.75`, `event ahw_debug.76` (an AI
     seals its gate), `event ahw_debug.80` (Force a Gate Open against it), then propose Share Ring
     Charts in the Community (Force a Gate Open acts once and never shows in the panel); a month.
   - **Send:** a screenshot of the highway tab's Galactic Community panel and the portals table
     with the cheat on.

## C. Not in the game

### 48. Pdx-Unlimiter's saves — the history (from 2026-12-06)

**Untested against Pdx-Unlimiter itself**: built and checked on a storage folder made by hand in its
layout from 19 real saves (`docs/database.md`), as Pdx-Unlimiter was not installed on the machine.
Assumed from its source alone: the folder layout and that `campaign.json`'s `date` reads as
`Y.M.D` (`campaignEntries` in `server/pdxu.ts` takes any three numbers).

- **Do:** on the machine with Pdx-Unlimiter, start the dashboard with its folder (or pick it
  on `/setup` in a zip) and let the banner finish:
  `sdash --beta --db-dir beta-live --pdxu-dir <its data folder>/savegames/stellaris`
- **Check:** the log line `Pdx-Unlimiter campaign <uuid>: the history of <campaign>` (not "kept
  as pdxu\_…" for a campaign the dashboard has); `read N/N saves`, N its saves not yet in the
  DB; `/timeline` one chain without new "?" parents; `sdb <campaign>` the node count.
- **Send:** the log lines and a `/timeline` screenshot; a `campaign.json` if any entry was skipped.

### 37. Upkeep what-ifs and the net in trade — government, species, traditions, tech tabs (from 2026-11-15)

**Assumed**: an upkeep `_mult` takes its share of what the budget books for its group today (an
upper bound, as the output path); `planet_pops_organics_*` is the budget's `planet_pops_traits`;
an edict's measured factor applies to its one-off cost too. Seen only against the save: 2203.09's
Recycling Campaign ≈ +2.1 consumer goods for 15 energy (base, no edict active), net −10.8 trade.

- **Do:** with ⚙ What-ifs on, note Recycling Campaign's line on the government tab; enact it,
  let a month pass, then hover the consumer goods income in the top bar.
- **Send:** the screenshots before and after, and the date. Check: the pops' consumer goods upkeep
  fell by the estimate; the edict's upkeep in the budget against "pays".

### 38. Crime decisions — colony what-ifs, recommendations (from 2026-11-15)

**Assumed**: crime before enforcers = crime + 25 per enforcer job (an upper bound at crime 0);
`planet_crime_mult` scales that gross crime; freed enforcer workforce works open jobs at the
colony's average net output; criminal jobs fill from the unemployed first. Only the save checked:
Selborne (Roaming Cyber Gang, 2210.10.20), crime 22.4, 0.36 enforcer jobs.

- **Do:** on a colony with crime well above 25 (throwaway game, `effect add_modifier = { modifier
= crime_wave days = 3600 }` on the planet), note both decisions' what-if lines; take the
  campaign, let a month pass, lower the enforcer jobs' priority until crime sits near 25.
- **Send:** the colony's crime, enforcer and criminal jobs and stability tooltip before and after.
  Check: enforcer jobs needed against "hold it at 25"; the stability tooltip's crime line (the
  engine-side penalty nothing in the files gives).

### 14. Storage, computed — resources panel (open task, 2026-10-24)

Without companion mod 0.5.0 the resources panel's storage is ≈ the base. Compute it instead, with a
breakdown like the game's tooltip, from the sources in `docs/storage.md`; check it against the
mod's exact value. Needs: researched techs in the snapshot (`tech_status.technology`: Construction
Templates, Mega-Engineering), our silos (planet zones' `building_resource_silo`, starbase
`resource_silo` — `Station.buildings`), influence left out (it ignores the general modifier), passed resolutions, relics,
civics, bio ships, Dyson gun stage — and an extraction fix: `building_modifier` sums the Resource
Silo's and Subterranean Cache's two blocks into a flat +10,000, dropping the Construction Templates
condition; starbase buildings', resolutions' and relics' storage modifiers are not extracted.

### 8. Releases

The extraction gained tables (starbase parts and levels, market lots, AI data, defines) that the
systems, produce, jobs and trade tabs need. Player zips bundle the extractor from the tag pinned
as `extractorVersion` (`v0.1.0`): release the extraction first (its `RELEASE.md`), bump
`extractorVersion`, then the dashboard (workspace `AGENTS.md`: release order).

### 10. Which empire would accept an embassy, a pact, subjugation — trade tab (idea, 2026-10-23)

Open question: can the trade tab show, per empire, whether it would accept an embassy, each pact
(non-aggression, commercial, research, migration, defensive) and vassalization — and why not? What
the files give (4.5.2 `common/defines/00_defines.txt`, `*_ACCEPTANCE_*`): per action a sum of
opinion × a factor (embassy 0.5, commercial 0.4, research 0.4, NAP 0.2, defensive 0.2, migration
0.5), the AI's attitude (alliance / coexist / other), existing pacts of that kind (−30 or −50 each),
border distance, shared rivals, allies and threat, relative strength; commercial pacts add the
trade value collected (`COMMERCIAL_PACT_ACCEPTANCE_GIVEN/TAKEN_VALUE`), research agreements the
techs one has and the other not; vassalization power difference, pops, loyalty and threat; plus
each action's `AI_acceptance_base_value` in `common/diplomatic_actions/00_actions.txt` (commercial
pact −50). Most inputs are in the save (opinion, attitude, pacts, rivals, relations; distance and
strength need work); the engine may add terms the files do not show, as the trade valuation did.
**Calibrate like trade:** the diplomacy screen's acceptance tooltip per action at a few empires,
against the formula — the files are a starting point, not the answer.

**Built for research agreements and commercial pacts (2026-11-18, `#lib/pactAdvice.ts`, the pacts
tab's "Pacts to offer" behind the `pactAdvice` spoiler) — uncalibrated.** Assumed, each to check:
the AI accepts above 0; "no border" (`border_range` 2147483647, a nomad's with everyone) adds no
distance term; the commercial "collected trade value" is the 10 % share each side passes on, not the
whole trade; the attitude term is 100 for `alliance`, else 50 for `coexist`. Roaming Korinth
2217.06.01 read Mishar Pact ≈ +133 (research) / +156 (commercial), Pact of Fellnoll ≈ −50 / −3,
Mictor Continuity ≈ −32 (commercial). **The game said −13** for Mishar's commercial pact on
2217.07.01 (screenshot `2026_11_18_1.png`, the proposal dialog; the model ≈ +158 that day), so the
sum is now read as an upper bound: only ≤ 0 greys a row. First suspect: the opinion term, +182 (0.4
× their `relation_current` of us, 454) — without it the sum is ≈ −24. The same dialog showed the
upkeep 0.40 influence (base 0.25: Isolationist +100 %, the nomad ruler −5 % a level), now measured
from the budget (`pactUpkeep()`). **The tooltip lists no terms at low intel** ("Since we do not
have enough intel, we can only speculate as to their reasons.", screenshot `2026_11_18_2.png`; our
intel on Mishar 11 in the manual save `2217.07.01.sav`), so the term breakdown on the pacts tab is
more than the game shows (behind the `pactAdvice` spoiler). That save: their `relation_current`
of us 454 (the opinion, confirmed 2026-10-19), honorbound_warriors (commercial −20), cordial; and
**a research agreement signed with them** between the 09:45 autosave and it (the model: ≈ +134) —
so the missing ≈ −170 is not a term every pact shares (distance, stance), but the commercial
pact's own: its trade terms, or an engine term for commercial pacts only. A research agreement
lifts our intel to at least 30 (`INTEL_FROM_RESEARCH_AGREEMENT`): hover again a month later.

- **Do:** in the nomad campaign (or any), open Diplomacy → propose a research agreement and a
  commercial pact to two or three empires; hover the acceptance.
- **Send:** a screenshot of each acceptance tooltip — hovered, so its terms show — and the save of
  that day. Check each term
  against the tab's popup (Accept column), and a distant settled empire's border distance term.

### 9. After the answers come in

- Growth (capacity done): add "what +1 district / a cleared blocker / a medical building / an
  edict gains" and the colony ranking to the growth tab; check the per-slot value on a habitat or
  Gaia world when there is one.
- 4 → `price()` in `#lib/market.ts`.
- 6 → add P for each newly measured resource to `WORTH` (`#lib/aiTrade.ts`) and its tooltips to
  the test; then gift → opinion, monthly deals by length, and the produce tab's trade-deal
  option.
- 7 → done 2026-11-28: the stored months (stored ÷ base gain) stand; due dates add the draw unboosted.
