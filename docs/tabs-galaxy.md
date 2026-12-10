# Tabs: galaxy, fleets, systems and diplomacy

Galaxy, subjects, history, map rings and quadrants, fleets, starbases, systems, system entry events, megastructures, pacts, diplomacy, DLCs and mods. Read before working on one of them. _Moved verbatim from `AGENTS.md` on 2026-11-14._

**Galaxy tab** (`/galaxy`, `#lib/galaxySetup.ts` pure; the user's ask 2026-11-01, after the mod
In-Game Settings View): the save's whole `galaxy` block (`Snapshot.galaxySetup`, READER 42; the
cost sliders and difficulty read from it as before), grouped as the setup screen's categories
(4.5.x `common/gamesetup_settings/gamesetup_settings.txt`: Gameplay, Galaxy, Empires, Precursors,
Game Length, DLC), keys we do not know under "Other". The save's keys differ from the setup
screen's tokens (`template` = galaxy_size, `shape`, `habitability` = colonizable_planet_odds,
`primitive` = primitive_odds, `logistic_ceiling_v2`); labels are the localisation's where it has
one (`NUM_HYPERLANES` "Hyperlane Density"), else ours — the dashboard is English only. Disabled
precursors are named from the data DB's `precursor` (empty without the table). Years are after
2200 (`mid_game_start=100` → 2300). Not yet compared with the game's own setup screen. **What
differs from the default is highlighted** (the user's ask 2026-11-12; `defaultOf()`, the default in
the row's hover): per galaxy size from `map/setup_scenarios/<size>.txt` (data DB `setup_scenario`:
empire counts, wormholes, gateways, hyperlanes, planet odds, crisis strength), else the `*_DEFAULT`
define (game length, cost and capacity sliders, growth, logistics, storms — their caps per size —,
voidworms, cutholoids, fallen empires), else the engine's (`ENGINE_DEFAULT`: difficulty Ensign,
crisis "any", AI aggressiveness normal, … — **assumed**, said in the hover); `resource_abundance`
gets none (its define is a slider step: 2 of 0–5, the save holds 1). Checked on UNE 6 (medium):
only the 3 nomad empires (default 2) stand out. **Difficulty** (the same ask): the row coloured by
its place — Civilian green, Cadet plain, Ensign yellow on to Grand Admiral red (the user's
colours) — with a popup of what it does, and a folded table of all seven: the static modifiers
`difficulty_<d>_player` (ours, Civilian and Cadet), `difficulty_<d>` (the AI's regular empires,
Captain up; not players' subjects) and `difficulty_<d>_npc` (non-playable countries, from Ensign),
and a tech's extra cost a tier at this game's scaling (`techCostFactor()`; traditions have no
tiers — how the setting scales them is not known).

**Subjects tab** (`/subjects`; the user's ask 2026-11-01: "subjects and branch offices: an
overview"): the subject agreement cards (`SubjectCards.svelte`, shared with the contacts tab), and
per subject (`SubjectDetails.svelte`, `#lib/subjects.ts` pure; the user's ask 2026-11-12, with
`stellaris-mod-VassalOrders` in mind): loyalty over time with its trend and the share from opinion
(× 0.01, `SUBJECT_MONTHLY_LOYALTY_OPINION_MULTIPLIER`), when the deal can be renegotiated
(`date_changed` + `AGREEMENT_CHANGE_COOLDOWN_MONTHS` 60; a deal never changed is open at once
without `has_cooldown_on_first_renegotiation` — **assumed**, not seen in game) and what a proposal
costs, the specialisation's level, XP and months to the next (XP = loyalty × 0.1 a month) with its
perks as popups (data DB `specialist_*`, extractor 0.1.16), our holdings against the
`subject_holdings_limit_N` term, and what the subject does — opinion of us, trust, wars, breach of
a resolution, every policy (fleet doctrine …) from its own country block (`Subject.stance`, READER
55). Its numbers (`Subject.power`: military, economy, tech power, fleet, naval use, size, pops,
colonies, rank) only with the `subjectNumbers` spoiler (a cheat until 2026-11-17; `intel`) — the game shows Inferior / Equivalent /
Superior. Checked 2026-11-12 on a DB copy (UNE 6, Silicron 2208.02.01: loyalty 92.8, +3.9 a month,
+3.7 from opinion 366, renegotiation open since 2205.11.01, holdings 0 / 1, 26 policies named); UNE 6
counts as multiplayer, so the cheat stays off there (the guard). The
branch offices and holdings we own and those on our colonies (`Snapshot.external`, READER 43:
`colony.<id>.externally_owned_buildings`, see `docs/save-format.md`), and for a MegaCorp the
**branch office planner** (`#lib/branchOffices.ts` pure; after the mod Branch Office Expansion
Planner): every regular empire's colony with trade (`Snapshot.branchSites`, jumps from our
capital), ranked by trade a month per 100 influence — an office's income 0.5 × the colony's trade
(`BRANCH_OFFICE_INCOME_SCALE`), its cost 75 influence + 5 a jump, at most 1000
(`BRANCH_OFFICE_INFLUENCE_COST_*`), +5 empire size each (4.5.2 defines). **Estimated (≈)**: the
jumps' origin is a guess (our capital), value modifiers and the office's buildings are left out;
the one office in our saves (an AI's on a nomad's arkship, Planetforgers 2214.02.01) booked 59.48
trade on a colony making 112.24 — 6 % above 0.5 ×. By default only colonies an office can open on
now: a commercial pact with the owner (`Relation.agreements`), no office there. **No save of ours
has a MegaCorp player**: the planner and our own offices are checked by unit tests only.

**History tab** (`/history`, `#lib/history.ts` pure; the user's ask 2026-11-01: "the known history
of the galaxy since 2200", the migration tab's slider — now `FrameSlider.svelte`, both tabs): a
map coloured by system owner at the month picked and the events up to it (colonies founded,
systems claimed, taken or lost, communications opened, guardians slain, wars). Each save carries
`Snapshot.history` (READER 43, ~5 KB: `historyReading()` in `server/world.ts` — every system's
station owner, every planet colony with its `colonize_date` and system, the guardian kill flags,
names); `knownHistory()` diffs them along the branch. **What we know is decided at the branch's
latest save and applied to the whole past** (the user's rules; 2026-11-17: "only what I know
about empires, depending on my own intel, and only for empires I met"): our own history; of an
empire we met (a relation), its systems from military intel 1 ("Location of Starbases") and its
colonies from economy intel 1 ("Low Intel on Colonies") — both intel 30, the two categories' levels
being equal at every value (`common/intel_levels`) —, its wars from diplomacy intel 1 (intel 20);
of an empire not met nothing (it is "an unknown empire" where it takes a system from one we know),
named as we know them (relations: the pre-communications name until we talk; the save's own names
only with the cheat — a real name in the page data spoiled first contacts); guardians' falls
(common knowledge — the flags `killed_guardian`, `horror_killed`, `killed_wraith`,
`tiyanki_killed`, `killed_hatchling`, global `toxic_god_killed`, `guardians_zanaam_destroyed`:
**none seen in a save yet**), wars with a side we know (named by the save only where we know every side: its name is made of
theirs); not
others' discoveries nor battles we did not fight. Before the first save read only colonies are
known (by `colonize_date`; before 2200 — homeworlds, pre-FTLs at "2016.05.09" — read as
2200.01.01), and a system whose colony predates that save counts as its owner's since then. A
change between two saves is dated "≤" the later one. The `historyMet` spoiler shows everything about the empires we met, the `historyAll` cheat everything about every empire by its own name (both `intel`: off in multiplayer and Ironman; the user's split, 2026-11-17).
Checked 2026-11-01 on a DB copy (Roaming Korinth, 2207.02): known now us, Vivisandia Vestige and
Skull Clan — 10 colonies, 9 claims, 2 communications; with the spoiler 80 and 100. **Open:** when a
guardian was first discovered (the user's ask) is not read — its system is not tied to the flag;
arkship colonies (nomads') are not in the reading, which reads planets.

**Maps tab** (`/maps`, the user's ask 2026-11-28; `#lib/maps/modes.ts` pure): several map
modes on one map, toggled, the simple map (`empire`) by default; the profile's `mapsView` keeps
the modes on, **in the order switched on**. Each mode has a channel: `territory` (the map tab's
country modes), `system` (claims, storms) or `overlay` (marks and lines: what was found, with its
layer checkboxes). Two modes in one channel share it — **the first fills, the second outlines**
(`Territory.outline`: the border in its colour; `GalaxyMap`'s `ring`: a ring round the star) — a
third is refused with the reason (`blocked()`), ⇄ swaps them (`swap()`). The server reads only
the switched-on modes' data. **`wide + table`** is offered only when a mode on has a table: beside
the map, a tab per table (`tablesOf()`: the territory modes share "empires"; claims, storms, found),
the one switched on last shown unless the viewer picked another (`localStorage` `maps-table`).
**A source tab's map is extracted, not copied**: its server part into `server/maps/`, its marks
and table into `src/lib/maps/` (the map tab: `galaxy.ts`, `FoundMarks`, `FoundTable`), and the
source tab renders the same pieces. **A new map mode goes into `MAPS_MODES`**, its data into the
maps route's loader. Still to come (phase 2, in this order): migration, diplomacy, contracts,
highway, waylines, ethics, systems, megastructures, frontier.

**Fleet map filters** (`GalaxyMap`, shared by every map): the toolbar filters our military,
construction/logistic, science and other mobile fleets, plus enemy, vassal, federation, neutral and
other fleets. Paths are optional per group; potential battles mark systems shared by opposing
military routes. Foreign locations and destinations require the Maps spoiler setting “Show other
empires’ fleet locations and destinations”; multiplayer and Ironman suppress that intel regardless
of the stored setting. Filter and path choices are profile-wide. The save reader stores each fleet's
owner, class, current system and hyperlane paths to its ordered destinations (READER 96).

**Map rings and quadrants** (`#lib/quadrants.ts` pure, `server/quadrants.ts`; the user's ask
2026-11-01, after the mod Quadrant Fixed): every `GalaxyMap` draws them from the layout's
`quadrants` (`page.data`, so no page passes them) — the profile's `quadrants` setting (⚙: on by
default, rings between by galaxy size — about one per 100 units of the band — or 0–10, 4/8/16
sectors, the cross turned by half a sector — default 8, turned: N, NE, E …, the user's call
2026-11-01) and the campaign's radii. **The core is the galaxy's
origin**: the innermost system of Roaming Korinth's large galaxy sat at 113 from it, the save's
`galaxy.core_radius` 112.5. Inner ring 2 % of the outer radius inside the innermost system, outer
2 % outside the outermost — of the systems on the main hyperlane network, not the L-Cluster
(`mainNetwork()`; 2207.02.01: 104 → 480, the two systems at 488 and 524 off the network left
out). Every star is shown from the start, so the radii reveal nothing. Directions are the map's as
drawn (north up, x mirrored: `bearing()`). Drawn only in a browser — not seen yet.

**Fleets tab** (`/fleets`, `#lib/designStats.ts` pure; the user's ask 2026-11-09: "fleets and
ship designs — a ship with a design no longer saved: make it an unofficial design so I can still
see it"): the latest save's military fleets with their design mix (`Fleet.designs`) and our ship
designs (`Snapshot.designs`, `shipDesigns()` in save.ts, READER 53: saved ∪ used by non-station
fleets) — status saved / saved, unused / **unofficial** (used, not saved), unofficial first.
**Only sizes the player configures** (`configurable()`, the user's call 2026-11-09): data DB
`ship_size.class` `shipclass_military` (warships, bio ships) or `_military_special` (Colossus),
plus the Juggernaut (filed as `shipclass_starbase`); no civilian ships, transports, stations,
defense platforms, observation posts or starbases — without the data DB's sizes, by the key. A
design's detail: sections and components by name, the fleets using it, what its ships upgrade to,
and **base stats** from the data DB's `ship_size`, `section_template`, `component_template`
(`GameData.shipParts`, extractor 2026-11-09; empty with an older data DB — names and keys only):
hull (size + `ship_hitpoints_add`) × mult, armor, shields, evasion, speed × `ship_speed_mult`,
power drawn against reactor output × `ship_reactor_power_mult`, cost and upkeep summed over size,
sections and components, every other modifier listed, and per weapon its CSV row (damage,
cooldown, range, accuracy, tracking). **Techs and empire modifiers are not applied**, and the
"damage / cooldown" column compares designs only — the CSV's cooldown unit has not been matched
with the designer's damage per day. Not yet compared with the ship designer (`docs/open-checks.md` 33).

**Starbases tab** (`/starbases`, `#lib/starbases.ts` pure; the user's ask 2026-11-09: "overview
of my starbases — separate regular ones and shipyards like in the outliner, or a toggle"): the
latest save's `stations` as one table (system, level, modules and buildings by the data DB's
names, free slots, build queue, shipyard queue) with the profile's `starbaseView` — `yard` all /
shipyards / without shipyard (`Station.shipyard`), `outposts` (off by default: many, nothing to
build) and the planner's `range` —, the starbase capacity and the Shipyards panel. Free slots =
the level's (`freeSlots()`) less what is built, `?` for a level the data DB lacks; queued items are
not taken off. **A level's slots are its ship size's capacity** (`levelSlots()`:
`starbase_module_capacity_add` / `starbase_building_capacity_add` in the data DB's
`ship_size.modifiers_json`, joined on `starbase_level.ship_size`; the level's own slot list only
without one, or with a data DB from before `modifiers_json`) — 4.5.3 counts that way, and mods change
the ship size, not the list (2026-11-09: Slightly Larger Starbases [4.5] makes a starport 3/2 and a
citadel 12/6; vanilla's 41 levels are unchanged, the two agree everywhere). It also repaired the
arkships with BPVR, whose level lists the extractor counted as 0.
**The `all` tab's Starbases and Shipyards** (the user's ask 2026-11-29): for a nomad the Starbases
panel splits arkships, waystations and other starbases. A waystation shows its wayline (`#n`,
grouped by `networks()`, which matched the save's `waystation_networks` on every line seen), what
it collects a month (≈, `waylinesOf()` without the site ranking: its built modules' picks), what
it holds, how full, ⇢ / highlighted while a logistic ship collects it, and ◉ a Logistics Hub
(`waystation_logistics_hub`), which also names the line's hub (the roaming tab shows the real hub
instead of the guessed collection point where one exists). Below, the logistic ships with cargo or
under way (`Snapshot.logistics`, READER 89). The Shipyards panel lists each arkship: capacity and
the ships in its colony's queue, capital ships by its station (`Station.stationShip` =
`Arkship.shipId`, READER 89). **Waylines** (between them, a nomad only; `WaylineSummary.svelte`, the
user's ask 2026-11-29): one row per wayline — its number, how many systems, its Logistics Hub, what
its waystations collect a month (≈, summed), what they hold, and how full: the hub's fill where one
collects the line (the game measures the whole line there), else the fullest station's.
**Starbase planner** (same tab, `#lib/starbasePlanner.ts` pure, `server/starbasePlanner.ts`; the
user's ask 2026-11-09: "where in my empire and border + x would it make sense to build what —
resources in the systems, max deposit output, effects on my colonies, e.g. push automatic
migration on the colony with the highest pop growth"): per starbase module and building (data DB
`starbase_part` with `potential_json`/`possible_json`, `starbase_part_modifier`, extractor
2026-11-09 — `owner = { … }` unwrapped to the country's conditions; `GameData.starbaseParts`, `{}`
from an older data DB) and per candidate system (ours, and the discovered unclaimed ones up to
`starbaseView.range` beyond the border), what its modifiers would do there: station output mults
× the system's orbital deposits' base output (mining → gatherers, research → researchers; "stations
on k of n deposits"); `planet_resettlement_unemployed_mult` on the system's colonies by civilians

- last month's growth and assembly — **the Transit Hub** (`system_modifier` +200 %, needs a
  starport, Hyper Drive II and a colony of ours there; the user caught that it was missing from the
  first plan); `planet_stability_add` (colonies below 50 count fully); governing ethics attraction
  by pops. Everything else is listed unranked. Conditions: the empire's through `#lib/triggers.ts`
  (`atStarbase()` answers `is_normal_starbase`, rings, citadels, arkships, waystations and
  `has_starbase_size` at each level), so a part shows the level it needs ("upgrade to starport"),
  an outpost first outside the border, a free slot; what the save cannot answer (`solar_system = {
… }`) marks it `?`. Already built in the system: skipped. **None of this machine's saves has
  researched Hyper Drive II** (2026-11-09: every campaign, UNE 5's 2245 save too) — the Transit Hub
  row was seen only on a DB copy with the tech added to Planetforgers 2214.02.01 (Embrala, Embron
  +5 pops a month).

**Systems tab** (`/systems`, `#lib/systems.ts` pure; the user's ask 2026-10-22): our systems — and
the discovered ones up to +0…+10 jumps beyond the border, or all (`systemView.range`, facts only) —
with what the galaxy knows (star, bodies, deposits' base yield, anomalies, megastructures,
bypasses), what each **cost** and **earned**, cumulative per save, in trade (the shared values,
see the jobs tab — without them a system making only research could never break even), a
projection (12–120 months) and the break-even month. `+0` beyond the border is `mine` (the user's
call), so the ranges start at +1.
Monthly: the starbase's level, modules and buildings and the stations (`Snapshot.orbitalStations`,
since READER 5) have base upkeep and output in the data DB (`costs.ship`, `costs.module`,
`costs.starbaseBuilding`, deposits); the budget books them per kind empire-wide (`starbases`,
`starbase_modules`, `starbase_buildings`, `station_gatherers|researchers`,
`orbital_mining|research_deposits` — read from the 2212.03.05 save), and `allocate()` splits each
booked total over the systems by base share, so modifiers count. One-off: the outpost when a
system turns ours in `knownSystems` (100 alloys + influence **estimated** as
`EXPANSION_COST_BASE + EXPANSION_COST_DISTANCE × (jumps − 1)` from our nearest system, capped —
the engine's distance basis is not in the files); construction items in the system
(`Construction.systemId`, since READER 5; exact) when both saves list construction, else what the
starbase gained, at data DB prices; new stations at their size's cost. What the first save already
shows counts as "before history" (approximate), except the capital's starbase. The colonies
toggle (`systemView.colonies`) adds each colony's `produces`/`upkeep` and the construction on it
(colony → system from the latest galaxy's bodies). Not counted: ships built at a system's shipyard,
refunds of cancelled items, the influence of claims.

**System entry events** (the user's ask 2026-10-31: Bir's "Crystalline Asteroids" popup "on the
map and on the events tab"; `#lib/systemEvents.ts` pure, data DB `system_entry_event`): the popups
entering a system fires — the events of `on_entering_system_first_time`, `on_entering_system` and
`on_entering_system_fleet` that test star flags on the system (73 in 4.5.3: guardians, ruined
megastructures, gateways, Helito's "Missing Orbitals" on `on_entering_system_fleet`, …). The save
keeps star flags from galaxy generation (`galactic_object.<id>.flags`), so `systemEntries()`
(`save/country.ts`, handed the campaign's events by `toSnapshot()`'s `ReadingData`) lists the systems we entered
(`visited_objects` and our own) whose flags match one — all of its flags, one of its `OR` flags,
none forbidden (`entryEventsFor()`) — as `Snapshot.entryEvents` (READER 37). **A once-per-empire
popup** (`once_flag`: the trigger wants a country flag unset, the event sets it — apoc.1
`encountered_first_gateway`) counts only at a system first listed while that flag turned from
unset (at the last save that listed entries) to set (`firstEntries()`); several such systems in one
interval are each "one of N". Checked 2026-10-31 on a copy of this machine's DB (Roaming Korinth,
2206.10): of four abandoned gateways the L-Gate at Urakhannon's Maw (2204.01.01, `apoc.3`) and
Acamar (2205.07.21) — Achernar and Elissa came after the flag; Bir (2205.09.18) and Helito
(2206.03.28) as the user saw them. The events tab's kind `system-event` ("Bir: Crystalline
Asteroids"; not at the history's first save) and the map's layer "system entry events" (each
system at its first reading — the popup's own outcome may set a flag that no longer matches, as
Helito's `solarpunk_system_revealed`). **Likely, not certain**: the events' other conditions (a
ruined gateway in the system, global flags) are not checked. Companion mod 0.10.0 logs each first
entry (`system-entered`), which only re-dates a matching milestone to the day (`fromLog()`, `alone:
false`) — most first entries fire nothing.

**Megastructures tab** (`/megastructures`, `#lib/megastructures.ts`, pure): every system ranked
per structure (arc furnace, dyson swarm, dyson sphere, ring world, matter decompressor, stellar
cannon, quantum catapult, mega shipyard, sentry array), with a map coloured by score and a table,
filtered to my systems, up to +0…+10 jumps beyond the border, or all. Structure, range, the
fitting switch and the picked system are the profile's `megastructureView` (default Arc Furnace). `MEGA_RULES` is taken from 4.5.2
`common/megastructures/*` (file per rule; re-check on game updates): star classes, no
binary/trinary, no colonizable planet (`colonizable_planet`: the data DB's colonizable classes plus
city, relic, nuked, hive, machine, habitat), no non-gate megastructure already there (ruined ones
block too, though they can be restored), The Machine Age (arc furnace and swarm need it, the Dyson
Sphere only exists without it). Scores: the arc furnace's is the game's own `tooltip_system_score`
(bodies neither star nor colonizable without a research deposit; ≤ 10 poor, ≥ 16 good); the only
structure with one. The others are ours: swarm = the star's deposit amounts, sphere = colonizable
planets frozen + deposits, ring world = deposit amounts removed with every non-star body, catapult
= the farthest system on the 2D map (and how many lie within the stages' 300/450/750), mega
shipyard = the outermost body's distance from the star (the way out for new ships), sentry array
= systems not ours within 20 **hyperlane jumps** (stage 1; 40 and 60 shown, the finished array
sees everything — `has_full_sensor_range`). `sensor_range` is jumps: ship sensors are 1–4 and
starbases add 1, which in map units (~20 between systems) would not leave their own system. Jumps
run over discovered lanes, so early on the score saturates (2207.03.10: 37 for every reachable
system). Rules needing bodies are unknown (`?`) in unvisited systems.
The tab is dimmed in the tab bar (`megastructuresEmpty`, `#lib/tabData.ts`) until a structure is
found in a visited system (built or ruined, ours too; gateways and L-Gates not) or a structure's
tech is researched (`MEGA_RULES[*].tech`, the first stage's `prerequisites`) — the user's rule,
2026-11-15. It reads the stored galaxy, not the display switches' view of it.
2207.03.10: catapult best near the centre (Elthir: farthest 387, centre 83); arc furnace Sol 20.

**Pacts tab** (`/pacts`, `#lib/pacts.ts` pure; the user's ask 2026-11-05: "what do I get from
them, per type, then per empire"): every type we hold (`PACT_TYPES`: the relation flag and the
budget category) with partners and booked upkeep (0.25 influence for migration treaties, research
agreements, commercial pacts and NAPs, 1 defensive pact, 0.5 guarantee; free under some federation
perks and laws, `common/diplomacy_economy/00_diplomacy_economy.txt`). Dimmed while no relation
holds a pact.

- **Migration treaties** (`speciesExchange()`): our main (founder) species in each partner's
  empire and its main species in ours, save by save, from `Snapshot.speciesByEmpire` (READER 45:
  us and our treaty partners, pops by species name — a modified species keeps its parent's name,
  Oklarr 2214.02 had two "Pyrragthul" —, under 1 % left out). **The save has no per-species
  migration**: `last_month_growth_data.species` holds net growth per species and stratum only, the
  causes are per colony. Shown plainly, like `/migration`'s foreign colonies.
- **Our species abroad** (`ourSpeciesAbroad()`, READER 47): our species in every empire we have
  communications with, whether a treaty still holds or not (`EmpireSpecies.onlyOurs`: for
  non-partners only our species are read), with the change since the first save that showed them.
  Treaties end, emigrants stay: the throwaway Theian Preservers had 338 Theians in three
  Baanthurian colonies (2214.01) after that treaty had ended, which the treaty section no longer
  showed.
- **Commercial pacts** (`commercialSplit()`): we gain 10 % of the partner's trade production
  (`COMMERCIAL_PACTS_INCOME_PERCENTAGE`), booked as trade under `commercial_pacts`, not taken from
  the partner. **Fit**: Planetforgers 2214.02 booked 46.85, Σ 0.1 × (partner's trade income − its
  own `commercial_pacts` trade, `AiIntel.commercialPactTrade`) 46.83. The total and each
  partner's share are always shown (the user's ask 2026-11-17; before, a partner's share needed
  economy intel 3 with `pactIntel`, or `pactAll`).
- **Research agreements** (`researchValue()`, `techCounts()`, `techHints()`): +25 % research speed
  (`RESEARCH_AGREEMENT_SPEED_MULT`) on a tech the partner has, **added to the speed we already
  have — confirmed in game** (the user's point 2026-11-05; throwaway Theian Preservers 2200.07: the
  tooltip lists "Baanthurian Research Agreement: +25.00%" beside the other bonuses, +51 % = 26 +
  25, progress ×1.510 against ×1.260 without; multiplied would be ×1.575). On the tech tab it is a
  speed line of its own for the tech in progress (`agreementLines()` in
  `server/researchBonuses.ts`, scope `tech`): +0.25 × output a month, and 0.25 ÷ (factor + 0.25) of a tech's time saved — 20 % with
  no other bonus, 14.5 % at ×1.48. **The factor is measured, not modelled** (`researchSpeed()`,
  `#lib/researchSpeed.ts`): progress gained between two consecutive month-start saves ÷ the earlier
  one's research output — Planetforgers ×1.48 in every area and month (2213–2214), Roaming Korinth
  1.19 then 1.24, UNE 1.07, Yorphia 0.94. **Stored research comes on top, unboosted** (2214.02:
  2.48 = 1.48 + 1 while points were stored), so the draw — the base output, or what is left — is
  taken off first (2026-11-28; before, such months were skipped). Partners' own speed is
  unknown: their gain is read at ×1, an upper bound. Two partners with the same tech count once (seen in game: ×1.51 with both, one tooltip line)
  (open check 30). Plain: this month's extra research (where the tech in progress is one the
  partner has — the game shows the bonus on the tech) and our measured speed. `pactIntel`: the
  partner's techs per area at technology intel 1 (intel ≥ 30; an agreement keeps it there) — the
  game shows that number and **no intel level lists the techs** (`intel_tech_researched_all` is in
  the localisation, in no level). `pactAll`: which techs, research saved each way, and the hints
  (the cards on offer and techs `inReach()` a partner has, by research saved). From
  `AiIntel.techsWeLack` / `techsTheyLack` (READER 45, research
  partners only, to keep snapshots small); costs × `techCostFactor()`.

- **Pacts to offer** (`#lib/pactAdvice.ts` pure, the `pactAdvice` spoiler, `intel`; the user's ask
  2026-11-18: "build the research agreement recommendation as well as a commercial pact
  recommendation, grey out the ones which are not yet available because they won't accept, but
  keep them in their ranked position"): every empire we talk to without the pact, ranked by what it
  brings a month in trade (`valuesOf`) less its influence upkeep (`pactUpkeep()`: the kind's booked
  upkeep per partner, else base × another pact type's booked over base, else base — Isolationist
  doubles it, 2217.07.01). Research: +25 % of our output
  per area on the share (by cost) of the techs in progress and on the cards that they have and no
  partner already gives — every contact's `techsWeLack` since READER 64, `theyLackCount` for the
  acceptance; on 2217.06.01 "every tech in reach" (128, rare and arcane ones included) diluted a
  partner's 4–5 to almost nothing, the cards did not. Commercial: 10 % of their trade production.
  Greyed with the reason: the action's `possible` (trust ≥ 20 or our good opinion, an embassy or
  Diplomatic Networking, independence) and the AI acceptance from the defines, personalities
  (`*_acceptance`) and attitudes (`alliance`/`coexist`, extractor 2026-11-18; older data DB:
  unknown, "?"). Hidden: what is never possible — our or their purifier, inward-perfection, swarm
  or terminator civics, a research agreement with anything but a regular empire. The acceptance is
  an upper bound — the game showed −13 where it read +156 —, so only a sum at or below 0 greys a
  row; a positive one shows as "≤": `docs/open-checks.md` 10.
  **Dig sites** (2026-12-04, the user's ask after the 4.6.2 beta notes: "recommend research
  agreements if one would lead to new available dig sites"): for a nomad, each research row names
  the dig sites in that empire's space the agreement would open (`digSitesOpened()`: `digAccess`
  now and with the agreement, `can_excavate_outside_borders`), and with Frontier Archaeology those
  it would stop costing −100 opinion a chapter (nomads.40 fires only without an agreement). Not in
  the worth: a dig site's yield has no honest trade estimate. An empire whose gain is unknown
  stays listed when it opens sites. The sites are the frontier tab's (visited systems, shown to us,
  owners from the campaign's galaxy, `digContextOf()`); each row has the anchor
  `#offer-research-<id>`, which the frontier tab's "→ offer one" links to. Astral Rifts follow the
  same rule (`can_explore_rifts_outside_borders`): the astral tab says per rift whether we may enter
  it (`docs/tabs-empire.md`, "Astral tab").

The route sends a partner's data only as far as the switches allow. `levelOf()` covers the economy
and technology categories too (`INTEL_LEVELS`, 00_intel_levels.txt: both move together).

**Federation tab** (`/federation`, `#lib/federationVotes.ts`, `#lib/federationLaws.ts`,
`#lib/federationAccept.ts` pure, `server/federation.ts`; the user's ask 2026-11-29: "how likely
members agree to federation laws", and laws as goals). **Our federation** (`Snapshot.federation`,
READER 86): type, level and experience to the next (data DB `federation_type_perk.experience`),
cohesion, president and succession, voting (one per member or diplomatic weight), envoys,
associates. **Perks** (`#lib/federationPerks.ts`, the user's ask 2026-11-29): each held perk
with its modifiers by whom they apply to — every member, the president, the federation, each
envoy (data DB `federation_perk_modifier.scope`) — a triggered one with its condition, and the
game's text for a perk without modifiers (Forgiving Votes); above them what reaches us, summed: the
members' part, the president's while we hold it, a triggered one where its condition holds for us.
The federation's and the envoys' parts are shown, not summed. Our federation, Members and Perks sit left, the laws right, in two
panels side by side where there is room (`Laws`, and from War Declaration on `Laws: votes and
treaties`; split at the middle where a version lacks that category). The level shows a bar over
this level's XP span, the monthly gain (≈ cohesion × `FEDERATION_COHESION_TO_XP`) and the
estimated date of the next level. **Members**: votes, personality, Relations (`relation_current`, which the game
shows as Relations; their opinion of us is not in the save, `docs/open-points.md`); a subject of a member votes with
it. **Laws**, per category (data DB `federation_law`, the game's order): in force, can be proposed,
category on cooldown until (the federation's `timed_modifier`
`federation_law_category_<x>_cooldown`, 3600 days), needs centralization N (`required_centralization`
against the in-force centralization law's `unlocks_centralization`), not possible (`allow` false,
`federation_level > 1` for centralization low) or may be possible (`allow` unknown). Laws for other
types or with a failing `potential` are left out. Each law not in force shows **≈ how a vote would
go**: per AI member the law's `ai_weight` (base + every `add` whose condition holds, in the
voter's scope; `federation.` and `from.` leaves answered in the federation's and our scope) plus
`FEDERATION_WEIGHT_COHESION_FACTOR` × cohesion, for at `FEDERATION_LAW_SUPPORT_THRESHOLD` (50) or
more. A condition the save cannot answer (a crisis stage, the ruler's traits, ideology) widens the
member's sum to a range, and the vote stays open when the range spans 50. `relative_power` is
weighed from the three powers × `RELATIVE_POWER_*_MULT` against `RELATIVE_POWER_SUPERIOR` /
`_OVERWHELMING` (≈, the engine's formula is not in the files). Favours that would carry an AI that
votes against: the gap / `DIPLO_ACTION_FAVOR_AI_ACCEPTANCE_VALUE` (5, assumed per favour). A law
passes on a majority of the votes, ours counted for; a tie fails (≈). Costs: the law's
`enact_cohesion` once, its `cohesion_growth` a month, a failed vote −10 (−5 with
`failed_vote_half_price`; `events/federations_vote_events.txt` fedvote.2). The cohesion growth
is not in the save: `federation_cohesion_growth` conditions read as unknown. Roaming Cybergang
2243.08.02 (our Research Cooperative, level 1, cohesion 100, one AI member): Low centralization not
possible (level 1), its vote ≈ for (26 + 50 at cohesion ≥ 99 + 25); succession term on cooldown
until 2248.05.07. **Presidency** row (the user's ask 2026-11-29): last change, next ≈ (a term of
n years of 360 days from `last_succession_date`, `nextPresident()`) in months, and to whom where
the law says; the level ETA in months too. **Delegates** (the game's word for envoys assigned to a
federation, the user 2026-11-29; the code keeps the save's `envoy`): the leaders the federation's `envoy` lists
(READER 88; class `official`, `assignment=federation` — the game's Envoy assignment), ours by
name, each worth `FEDERATION_ENVOY_BASE_EFFECT` (1) cohesion a month before traits (extracted from
2026-11-29: "?" with an older data DB) plus the envoy-scope perks. **Associates**: by name, each
with how it would take an invite. **History** (`#lib/federationHistory.ts` pure, milestones kind
`federation`; the user's ask 2026-11-29): between consecutive saves a law in force changed (a vote
passed), a category cooldown began with its law unchanged (≈ a vote failed), the president (dated
to `last_succession_date`), a level with its perks, members and associates; filtered by group.
Companion mod 0.16.2 logs `fed-vote|passed|failed|<proposer>` (`on_federation_law_vote_succeed` /
`_failed`): the line dates the diffed entry exactly, names the proposer and drops the ≈ (the law is
in neither scope). **A perk can grant a pact category** (the user's find 2026-11-29): the Research
Cooperative's `research_federation_passive` sets `research_agreement = yes` itself, and its save
lists no research pact law; the federation's settings (`research_agreement`, `commercial_pact`,
`free_migration`, READER 89) against the `_yes` law in force mark such a category "in effect
anyway", and its `_no` law red: its `on_enact` switches the setting off. **Candidates** (`#lib/federationCandidates.ts` pure; the user's
ask 2026-11-29): a sortable table of every regular empire we talk to, faded where both offers are
surely impossible, "hide those we surely cannot offer anything" (per browser,
`federation-hide-unavailable`; a ? never hides). What a row shows follows our intel on it
(`common/intel_categories`): authority and ethics from intel 10, federation and overlord from 20,
systems (the history map's owners), colonies and each area's strength as the game words it
(Pathetic … Overwhelming, theirs against ours, `RELATIVE_POWER_*`; ≈: one ratio threshold for all
three, which the game's own readings contradict, `docs/open-points.md` "Federation votes") from 30;
authority, each ethic and the ideology highlighted where they are ours (an ethic at another
strength lighter), red where they oppose (the opposite pole; a gestalt beside a non-gestalt); its ideology where we
know that ideology and have government intel, or with `ideologiesAll`. The new cheat
`federationNumbers` (`intel`) shows power, pops and sprawl as numbers (CountryInfo `size`, READER
88; `pageLatest()` keeps it off every page). An empire's standing decides first: in a federation,
a member's subject (only its overlord invites it) or someone else's; then the action's
`possible`. **Association** (`action_offer_federation_association_status`: base −50, no scripted
acceptance, 20 trust or good opinion) is weighed by the same engine terms. **Acceptance** (the
`federationAdvice` spoiler, `intel`: the game shows an empire's
acceptance only when you open the offer; without it only what diplomacy intel shows of the
standing): invite into ours; from outside one, form one with it or ask to join, ranked by the sum of the action's base (−50), the scripted `ai_acceptance` (ideology) and
the engine's terms from `FEDERATION_ACCEPTANCE_*` — their opinion of us × 0.1, attitude (+30 / 0 /
−50, data DB `attitude.alliance`/`coexist`), shared rivals × 10 (both sides' `is_rival`),
relative strength 5 per 1× we are stronger (capped at ±20, ≈), border distance × −0.1; forming,
also the Galactic Union's `ai_weight`. Not counted: shared threat, conqueror difference, crisis. An
invite still needs the members' vote (the invite law in force). **Federation types**: whether
each is open to us (`allow` against our empire); switching takes the president and a unanimous
vote. Every law, type and offer has a plan button (`federation_law`, `federation_type`,
`federation_member`; `federation_level` from the add form). **Checked in game 2026-11-29**
(Roaming Cybergang 2243.08.02, screenshots `screenshot_2026-11-29_18-24-41` / `18-24-49`): the
game's Laws tab lists each member's number under Supporters or Opposition on hover, and it is
the sum above less the threshold — Slerpanoran Hegemony "1" on Succession Type Random (26 and
25 cohesion, less 50), "−24" on Can Subjects Join Yes (26, −25 "Has no Subjects" and 25
cohesion, less 50); the tab shows that number. The lock colours on the laws are the centralization they need, which the tab's
statuses match. Still open: `docs/open-points.md` "Federation votes".

**Diplomacy tab** (`/diplomacy`, `#lib/diplomacy.ts` pure, `diplomacy()` and `ourIntel()` in
`server/world.ts`; the user's ask 2026-10-23: "all the player knows(!) about all other empires"):
every country but `other`, the relations between them (pacts and rivalries are flags on each
country's `relations_manager.relation`; subjects `country.overlord`; wars every `war`), as a table,
a matrix (row's opinion of the column, pact abbreviations) and a graph — on the galaxy map at the
capitals (`GalaxyMap` `selected` bound to the empire whose capital is clicked; capitals not yet
discovered are added faint, the intel names them) or on a circle (`DiplomacyCircle.svelte`, the
default), its empires grouped by `clusters()`: **blocs** (federations, overlords with their
subjects), **mutual opinion** (average-linkage merging while the known opinions between two groups
average at least `diplomacyView.threshold`, 100; unknown pairs do not count) or **cooperation**
(`PACT_SCORE`: defensive pact 3 … rivalry −3, war −5 — our weights, not the game's; a group needs
on average one point per pair) — each group an arc, listed under the circle. Edge kinds toggle
(`diplomacyView.hiddenEdges`, all/none buttons, embassies and closed borders off by default); a click
focuses one empire and fades the rest (per viewer, Esc clears). **What we know is the game's intel
model**: our `intel_manager` value per country (0–100) → a level per category (4.5.2
`common/intel_levels/00_intel_levels.txt`), and what a level reveals
(`common/intel_categories/*`): government 1 (intel 10) ethics, civics, capital (and the ruler, not
stored); government 2 (40) origin; diplomacy 1 (20)
rivalries, federation; diplomacy 2 (50) pacts and opinions. A pact shows through either side,
their opinion of us always; subjects and wars are **assumed public** (`docs/open-points.md`). An
empire is never shown by its id (the user's ask 2026-11-17): a side we have no name for is
"unknown empire", and a war keeps the save's name ("Prikki - Kilik Xeno Filth Removal", made of
the sides' own names) only where every side is shown by a name. `diplomacyView()`
walks the branch's saves: a fact keeps its reading from the last save whose intel showed it — gone
if that save showed it gone, else **"unverified since"** that date when the intel no longer shows
it. Snapshots keep relations only among the diplomatic kinds (empires, fallen, enclaves, traders,
marauders) and with communications (`Snapshot.diplomacy`, `intel`, `allWars`, READER 14). The
`diplomacyAll` spoiler (⚙, `intel`) is the latest save's truth; the route strips nothing else, since the
model never passes hidden facts. 2214.01.01: 47 countries, 113 relations shown of 141, 115
opinions of 228.
**Ethics** (the user's ask 2026-10-27, `#lib/ethics.ts` pure): what government intel shows, as
`EthicChip`s (a dot per pole, `ethic-*` in `colors.ts`, bold when fanatic, `ethic:` popups), short
names on the circle (`Au`, `XI` fanatic, …), **steps apart from ours** — each ethic's place on its
axis from the data DB (the ethic's `cost` signed by `category_opposite`: −3…+3, absolute ±3 since 4.6, `GameData.ethicAxes`), summed over the
four axes, 0–16; gestalt against non-gestalt has no scale — and **changes seen**
(`ethicsHistory()`: two visible readings in a row that differ, dated between them). Two more
circle groupings: `ethics` (average linkage while the mean steps apart stay ≤
`diplomacyView.ethicsDistance`, 3) and `federation` (`agglomerateGroups()`: a group's ethics scored
whole by the defines — −0.15 per unique ethic beyond 3, −0.5 per axis held at both poles — while ≥
`cohesionFloor`, −0.3); unknown ethics stay alone. **The counting is a guess** (≈): a fanatic ethic
as its regular one, an opposition once per axis, and a gestalt is just one more ethic there, so it
joins anyone. Ethics' effect on AI opinion is not modelled — saves store no ethics opinion
modifier (2214: claims, insult, gift, GalCom, new contact only). 2214.02.01: we (Authoritarian,
Fanatic Materialist) group with the two other fanatic materialists; no change seen in the history.
**What we know of an empire** (the user's ask 2026-10-27, `empireFacts()`): every empire name —
table, matrix, circle — has it as a tooltip (`factsText()`): intel and its levels, government,
ethics, civics, origin, capital, federation, overlord, subjects, opinions, and for what intel does
not reach "unknown — from intel N"; the graph names each empire's government and civics under it
(`diplomacyView.details`). **Legend** above the graph: relation kinds, "unverified", each ethic once for both its variants
(`ethics:<regular>`, the user's call), every authority (`GameData.authorities`), and the civics
and origins our intel has shown of the empires on the graph (the user's call 2026-10-27: every
known empire's listed 42 civics, most of fallen empires, enclaves and pre-FTL civilisations the
graph filters out; all empires with `diplomacyAll`) — ethics and authorities no empire on the
graph has are greyed, the count of those that do beside each item. Hover lights what an
item stands for (`legendMatch()`: its edges and the empires on them, or the empires holding it), a
click keeps it lit (several at once, per viewer, not stored). The map draws only in a browser (`GalaxyMap` waits for its size), so its lines are unchecked here.

**DLCs and mods** (`/dlc`, `/mods`, `#lib/addons.ts`, pure): what is active comes from each
save's `meta` (`required_dlcs`, `mods`: names; `version`) → `Snapshot.dlcs|mods|gameVersion`;
the changelog is the `dlc` and `mod` milestones, so it follows the save graph and starts with the
first save read since 2026-10-18. The DLC catalogue is the data DB's `dlc` table (all 36 of
`dlc_info.txt`, category from the installed DLCs' descriptors, Steam release dates). Installed
mods are the launcher's descriptors, `<user dir>/mod/*.mod`, the user dir being
`STELLARIS_SAVE_DIR`'s parent (`server/mods.ts`, read at start); `supports()` compares their
`supported_version` (`v4.5.*`) with the save's version. A dev copy registered next to its workshop version (`link-mod.sh`) has the same name and id: rows are keyed by descriptor file, marked "local", and left out of the version notes (`trackedMods()`) — and of the two, only the one in the load order is active (the save names mods only; 2026-10-31 both showed active, the Workshop subscription in no playset) — keyed by name and id they once broke the tab (a duplicate key, client-side only). 2207.03.10: 28 DLCs, 17 mods. **Merged
DLCs**: Utopia, Synthetic Dawn and Humanoids are gameplay DLCs no script checks for (data DB
`dlc.host_checks` 0) and saves leave them out of `required_dlcs` though installed — shown as
"base game". **Mod updates**: the launcher's `launcher-v2.sqlite` (`mods.timeUpdated`, seconds;
`version` where the descriptor has none, read-only) completes the descriptors; at each start
`noteModVersions` notes every mod whose version, supported version or update time changed in
the `mod_version` table, with the head's game date — the mods tab's "Updates", since
2026-10-18 (many mods name no version: their update shows as a new update time). **Load order**
(`#`, the default sort): `<user dir>/dlc_load.json`'s `enabled_mods`, read per request — the
launcher writes it from the active playset's order (2026-10-31: the same order as
`launcher-v2.sqlite` `playsets_mods.position`) at a game start **and on every playset edit**
(2026-11-09: rewritten after the game had closed), so it is the active playset, not necessarily
the last game's. **Age**: days since the workshop's update (`ageDays()`, real time at the
request). The save's `meta.mods` is alphabetical, no source of the order. The DLC tab
opens per category.

**Mods' texts and techs** (`#lib/localisation.ts`, `#lib/modContent.ts` pure, `loadModContent()`
in `server/mods.ts`; 2026-11-07, for the Ancient Highway): the data DB is the game's own files,
so what a mod adds showed its raw keys ("ahw node 40 1"). At start the dashboard reads each
**enabled** mod (`dlc_load.json`'s order, the descriptor's `path` — `ModInfo.path`, absolute or
relative to the user dir): `localisation/english/*.yml` and `replace/` (later mods win, `$key$`
filled once, colour codes dropped) and `common/technology/*.txt` with jomini (area, tier, field,
rarity; `@variables` from the game's `common/scripted_variables/` — `gameDir`, else unknown — and
the mods' own). `withModContent()` puts the texts into `GameData.modText` and adds the techs the
data DB lacks (its own win); `displayName()` reads the texts through the prescripted map (data DB
first), `modName()` names special projects (map, situations), contracts (`ContractContext.names`)
and megastructures (`mapMarkers`' `names`). **The reader key takes a hash of the texts**
(`textHash()`, only when there are any, so a dashboard without mods keeps its key): a mod's new
names re-read the saves. Not read: other languages, a mod's other `common/` folders.

**Ancient Highway** (`/highway`, `#lib/highway.ts` pure, `HighwayMarks.svelte`; the user's ask
2026-11-07: initial support for `../stellaris-mod-AncientHighway`, in the making — its
`AGENTS.md`, "How it works", is the source of every flag below). `Snapshot.highway` (READER 82,
`readHighway()`; null without a ring node) from what the mod writes: star flags `ahw_ring` (with
the variable `ahw_reach`), `ahw_portal`, `ahw_unclaimable`, `ahw_entry_N` / `ahw_exit_N` (a gate
pair N: portal ↔ ring node), `ahw_broken`, `ahw_studied`, `ahw_xst_a_j` / `ahw_xst_b_j` (express
link j's stations); megastructures `ahw_gate_N` (repaired) / `ahw_gate_broken_N`; global flags
`ahw_sealed_N`, `ahw_express_awake`, `ahw_express_open_j`, `ahw_express_stable_j`; country flags
`ahw_highway_studied`, `ahw_grant_head_start` and variables `ahw_got_theory|construction` (the
share of each tech granted, capped at 0.8); the techs' progress from `tech_status` (queue or
`stored_techpoints_for_tech`). A portal's anchor is its one hyperlane's far end; **ours** is the
one whose anchor we own, or the mod's `saved_event_target` `ahw_player_portal`. Others are the
regular empires (type `default`, nomads included) that have been on the highway or studied it —
fallen empires, fauna and event countries have visited every highway system and are left out.
`GalaxySystem.highway` / `unclaimable` (READER 82) mark ring nodes and portals: outpost goals are
blocked, megastructure candidates and expansion planets left out. **Routing** (`ruleFor()` in
`#lib/galaxyGraph.ts`): `ahw_link_N` needs Highway Gate Theory and lists connections only once
repaired (the scripted connection drops a broken node — run 43, 2222.04: pair 1 repaired, the
other eight none), blocked by `ahw_sealed_N` unless we own that anchor (`ownSeals()` in save.ts;
**friends of the sealer pass in game but not here**); `ahw_express_j` open with its open or stable
flag. The mod's star classes are `SPECIAL_STARS` with its own effects (no shield regeneration and
10 %/month, armour −0.1 %/day). **The tab** (shown only in a campaign with the mod,
`highwayTab()`): our gate and its next step (`nextStep()`), both techs (cost ≈ base × slider ×
difficulty, empire size left out), open `AHW_*` studies, the express links, a map (gate pairs and
express links, solid while usable; portals by stage), "What others know about the ring" and the
terms. What shows (`highwayView()`): what we visited, our portal and — once studied — its exit;
spoiler **`highwayFriends`** (intel) adds what our close friends know and their rows
(`closeFriends()`: the mod's `ahw_close_friend` — federation, overlord or subject either way,
fellow subjects, defensive pact or guarantee either way, the same side of a war); cheat
**`highwayAll`** everything. Checked 2026-11-07 against run 43's 2222.04–07 saves (a DB copy and
the dev server): pair 1 "Caedris 21" off Linkirk repaired and ours, exit Caedris Node 5, seven AI
portals studied and one broken, express dormant, Gate Construction 1925 of 2750 (= the 70 %
granted), nine other empires with studies or techs, 68 systems reached over the highway; every
touched tab 200. **Run 43 reads as multiplayer** (its `player` block names the account, open
check 27), so both switches are barred there — they are checked by unit tests only, and the
drawing is not seen in a browser yet. **A flag the mod renames breaks this silently**: change
`#lib/highway.ts` with it.

**Since the mod's 1.0.0** (2026-11-26, READER 83): a **repair under way** — the mod counts the 90
days itself (star flag `ahw_repairing`, system variable `ahw_repair_left`; `ahw_repair_dropped`
once an owner loss took the engine's upgrade, the count going on), shown on the gate and as the
next step; no save with one yet, so the test's shape follows the mod's script. A gate **forced
open** by the Galactic Community (timed star flag `ahw_forced_open`, `flag_days` the days left):
no seal until then. The mod's **resolutions** (`resolution_ahw_*`) in force, voted on or proposed,
from `Snapshot.galcom`, and whether we may propose them (member, our gate repaired, Gate Theory:
the mod's `ahw_can_use_own_gate`); Force a Gate Open is one-shot (a `pass_date`, never in
`passed`), so only the gate shows it. The **story fragments** we found (country flags
`ahw_frag_11`–`_22`, of 12). A nomad's next step says it gets no portal. The terms add the
60-day **wind-up** per gate (two per trip; express links none — jumps here leave it out) and
**who passes** (empires, caravaneers, enclaves; fallen empires and marauders from the mid game).
Checked on a throwaway DB, dev server: UNE 6 (`2208.01.02.sav`, 4.5.4: our gate forced open
until 2218.02.22, two resolutions in force, the repeal proposed) and the Roaming Cybergang's
`autosave_2231.10.01` (4.6.0, a nomad: 4 of 12 fragments); names were keys there (no launcher DB,
so no mod texts).
