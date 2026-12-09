# Tabs: trade, growth, jobs, produce, influence, contracts

Trade, growth, pops charts, growth projection, job output bonuses, jobs and the shared values, produce, influence, contracts. Read before working on one of them. _Moved verbatim from `AGENTS.md` on 2026-11-14._

**Specimens in the trade tab** (2026-11-21, the user's ask): with the **`specimenTrade`** spoiler
(`intel`) "Specimens they would trade us" (every specimen of each empire we can trade with) and
"Which of our specimens they want most" (ours, per empire, by its bid). Worth from the defines, in
energy: sell value by rarity (250/500/1000/2000) × 1.3, not the defines' × 1.5 for an empty exhibition (gifts to six empires, 2026-11-21,
`docs/trade-calibration.md`), × 1.25 to a receiver whose exhibition it fills (untested); the price we pay = worth ÷ willingness, their bid = worth
to them × willingness (`specimenDeal()`: the energy-worth curve cancels as both sides are energy) —
in trade at energy's value, ≈ until checked against the trade screen. `blockers()` hide a row (not
tradable, the receiver has it, archive full, `has_already_traded_specimens` on either side, 3600
days); **`specimenTradeAll`** (cheat) shows them greyed ⊘ with the reason. `refusals()` fill the
"Willing?" column: an attitude that trades nothing (the trade screen's "Dismissive attitude:
−1000"). Not the opinion: `MIN_RELATION_TO_TRADE_SPECIMENS` 750 does not gate a deal we propose —
in the campaign at 2226.08.01 (2026-11-21, `~/Pictures/Screenshots/screenshot_2026-11-21_12-2*`)
the Misharan Pact at opinion 695 took our Heart of the Pulsar as a gift (+50) and gave its Uranium
Glassware for 2 rare crystals a month (+2), the Thembolon Accord at 232 took the gift (+41). Fallen
empires are left out: their trade screen has no specimens on either side (Indomitable Myrran
Aggression, the same day). An attitude that trades nothing still takes a gift (the Backattan
Empire, Suspicious: our Heart of the Pulsar for nothing, +46), so "refuses" means it gives nothing:
with 1 energy a month from it the same deal read "Suspicious attitude: −1000" (the same day). So "Willing?" is only in their list; in ours such an
empire's "They pay" reads "gift only" (sorted last) — it pays nothing but takes the specimen. The whole trade tab leaves out empires whose "Offer
Trade Deal" the game closes (`tradeClosed()`: Fanatic Purifiers, Devouring Swarms, Determined
Exterminators unless we are machines, scorched-earth Infernals unless we are Infernal — the
Havariggan Purifiers' greyed action, the same day). Both lists sit in one "Specimens"
panel, per exhibition side by side (theirs | ours), without an Exhibition column; the name is
tinted by its rarity instead of a Rarity column, and both show what the specimen gives us
(`SpecimenGives`: modifiers and monthly resources, × our exhibition's multiplier) — the user's asks,
2026-11-21. The archive tab's bonus filter (`SpecimenFilter`) narrows both lists.

**Trade tab** (`/trade`, `#lib/aiTrade.ts` pure; the user's biggest pain point, 2026-10-22: "who
trades what, both directions, for how much, normalised by trade"): the empires we have
communications with — regular and fallen ones only (`TRADING_TYPES` in save.ts; pre-FTL
civilisations, monsters, enclaves and the game's event countries also have communications), and
not the berserk machine fallen empire (`offersTrade()`: `action_offer_trade_deal`'s `potential`;
whether war bars a deal is open, `docs/open-checks.md` 6) —
with what the diplomacy screen shows: personality and its `trade_willingness`, attitude towards
us (one that does not trade refuses everything: data DB `attitude.trade`), their opinion of us
with its modifiers, trust, our deals, a gift's "Favorable Trade Deal" (data DB `opinion_modifier`:
+1 a point, max 100, decay 2 — a year, on the first gift's anniversary, seen 2202.06.01). Two switches since
2026-11-18 (the user's ask; one cheat before): the **`tradeIntel`** spoiler (`intel`) shows the deal
finder (we give X, for Y: per empire the most Y it would give per X, against selling X and buying
Y on the market with the fee), what a resource costs in trade and what a gift buys; the
**`tradeStockpiles`** cheat their stockpiles — the finder's "They take", "They spare" and "Can they
afford it", and per empire and resource whether it is short (under a third of its storage) or flush
(over three quarters). The estimates rest on stockpile and income, so the route sends them with
either switch (both barred in multiplayer and Ironman) and strips them with neither; a profile that
had the old switch on gets both. The price and gift tables colour each value against the market's
row: plain the same, orange → green the better (the column's best bold), grey worse; gifts per
empire against +0 (its best resource bold, +0 grey). The gift table counts per 1,000 trade of each resource (`valuesOf()`; the default) or per 1,000 units,
to see which resource buys the most opinion for the same value. **Estimated**: the AI's valuation is engine code;
measured 2026-10-23 on three empires (one fallen) and gifts to 13 more
(`docs/trade-calibration.md` → What we know; every tooltip line is a case in `aiTrade.test.ts`): the
acceptance is our side's worth × the AI's willingness minus its side's, linear in the amount
however large; a unit a month is worth 0.5 × the months of one at once, 10 years or 30; a unit is worth p ×
base/(base + its **gross** income of it), both per resource and fitted (`WORTH`; not `ai_weight`,
not the defines' income base of 50), every tooltip line within 3 % at its date; minerals and food drift
upward over time (at the same income: minerals 0.048 → 0.056, food 0.067 → 0.082 a unit from
2212.08 to 2213.08), energy rose 10 % then held, the rest held — the defines' "need"
(`TRADE_VALUE_RESOURCE`) is engine state; the curves hold the latest level (2213.08) and the test
checks older lines at their date's level (`LEVEL`); a gift buys that worth at the AI's willingness in opinion (`giftOpinion()`, whatever
its attitude — rivals and unfriendly ones took gifts; the "What a gift buys" table; "Favorable
Trade Deal", max 100 — −2 a year on the first gift's anniversary; worth nothing into
full storage); a resource not measured gets no estimate. It takes in at worth only up to 0.8 of its storage
(`room()`, `worthOf()`; the deal finder's "They take" column — the base max, storage modifiers
are not in the save). It gives at once its
stockpile above max(`ai_wants`, 500) (`spare()`, `TRADE_MIN_RESOURCE_STOCKPILE`) and a month at
most 0.3 of its **gross** income (`TRADE_MAX_RESOURCE_PERCENT`, `monthlyCap()`; `AiIntel.income`,
READER 12). Open: motes, gases, crystals and the other strategic resources (the nomad test game).
**Trade is a resource** there (default trade → energy) though it has no `ai_weight`: measured like
the rest. **Nomadic empires** (`AiIntel.nomadic`, READER 11) are those running
`situation_nomad_economy` — the origin misses most (2212.06.01: six such empires, one nomad
origin); they never give energy or minerals (`NOMAD_RESERVE`; the game's
`concept_operational_reserves_desc` says so for the market, for deals it is our assumption —
calibration rows 23–24), nor do we when nomadic. **Trader enclaves** (`Snapshot.traderEnclaves`,
flag `trader_enclave_country_1|2|3` = XuraCorp exotic gases, Riggans volatile motes, Muutagan rare
crystals) sell for energy only, 500·N at once plus 10·N a month for +N a month over 3600 days
(4.5.2 `leviathans.130–132`, `enclave_trade_N_*`) — 14.2 energy a unit whatever N
(`ENCLAVE_DEAL`); shown without the spoiler, our running deal from `countryModifiers`. **Pay once, receive monthly** (the deal finder's second mode, `lumpForMonthly()`): our lump's
worth buys a unit a month at 0.5 × the months of one at once (`TRADE_VALUE_RESOURCE_MONTHLY_MULT`),
so over the deal the AI pays twice a swap's units, the same total for any length — held to its
monthly cap; a deal breaks when the payer "can't afford the monthly rate" (seen in game), so the
mode shows its net income after paying and how long its stockpile lasts. **What a
resource costs in trade**: per empire the trade paid per unit (`wantPrice`) and received
(`offerPrice`), against the market's buy and sell price. Tables are `SortTable`s (a cell snippet
gets the column id, for matrices); willing, opinion and trust are tinted by `scaleColor()`. Not
yet: the produce tab's trade-deal option.

**Growth tab** (`/growth`, `#lib/growth.ts` pure; the user's ask 2026-10-22, built before the
capacity model — see "Pop growth: planet capacity" in `docs/open-points.md`): per colony, natural growth
(`GROWTH_CAT_GROWTH`) as the mean of its last six saves (fractions are a chance: Embron 5, 6, 5 …
→ 5.33, so the cap of 5 rounds up too), months per 100 pops, housing used of the total
(`Colony.housing`, `housingUsed` — `total_housing`, `housing_usage`, READER 8), free districts
under the limit and more behind blockers (`colonyDetails().caps`), habitability, and notes: at the
cap, overcrowded (growth stops at 1.15 × housing, `OVERCROWDING_NO_GROWTH_THRESHOLD`), low
habitability, not growing. Still to come once capacity is fitted: what +1 district, a cleared
blocker, a medical building or an edict would gain, and the colonies ranked by it.

**Pops charts** (all, growth and colony tabs; `popSeries()` / `colonyPopSeries()` in
`#lib/series.ts`, the user's ask 2026-11-01): pops on the left axis, the monthly change on the
right as the mean over the months around each point (`windowMean`, saves within one game month
counted once), each month's whole pops faint behind it (`Series.faint`: thin, dotted, the colour of
the line before — `lineStyles()`). The window is the profile's `popWindow` (`#lib/popWindow.ts`,
⚙ → Pops charts with a month strip): `back` 3 and `ahead` 2 by default, 0–6 each — ahead keeps the
line level with its month, and a chart's last `ahead` points average fewer months and change as
saves arrive. **The save at `GAME_START` (2200.01.01) has booked no month** (every colony's
`growth.by` empty): its change is unknown, a gap the mean bridges — read as 0 it dragged every
chart's start down. An empty `by` later is a real zero (UNE's Unity, 2202.07–08, pops unchanged).
The user's asks 2026-11-02. **Growth is booked in whole pops, the fraction
a chance of one more, and no remainder is kept or saved** (4.0 patch notes: "Fractional growth is
not retained from month to month"; checked in saves 2026-11-02 — `pop_groups.<id>.fractions` is
the faction-change remainder, keyed by faction id, `-1` = none), so one month is off the rate by up
to 1. The change comes from `Colony.growth.by` (`current_month_growth_details`) grouped by `popCause()`: growth,
assembly, migration (immigration, emigration, migration, resettlement), other; stratum, species,
ethos and faction changes and group merges are left out (they move pops between groups). The game
has **no refugee category** (4.5.x `GROWTH_CAT_*` localisation): refugees arrive as immigration.
Causes seen in this machine's DB (2026-11-01): growth, assembly, colonization, decline, emigration,
immigration, other, promotion (always 0). Empire-wide, migration between our own colonies cancels
out; a cause that never moved gets no line. The colony tab's jobs chart is `Pops (jobs)`.

**Growth projection** (`#lib/growthProjection.ts` pure, `GrowthProjection.svelte` on the growth tab
and each colony page, rows from `server/growth.ts`; the user's ask 2026-10-24): 10 to 200 years
(the pick remembered per viewer), per colony and summed, biological and mechanical apart — they follow different rules. Biological:
the logistic formula with the defines' floor (10 %), minimum pops (10) and cap (5), times a speed
**calibrated per colony** (measured growth ÷ the formula at today's pops), so every modifier counts
unlisted; without a capacity, the measured rate. Mechanical: assembly at its measured mean. Both
stop at `OVERCROWDING_NO_GROWTH|ASSEMBLY_THRESHOLD` × housing, housing need per pop as today.
Everything else is held at today's values (no new districts, colonies, migration, techs) — not
checked against a game run yet.

**Job output bonuses and how they stack** (jobs tab, first panel; the user's ask 2026-11-05;
`#lib/outputBonuses.ts` pure, `server/outputModel.ts`, `panels/OutputBonuses.svelte`): per colony
and resource, workforce (`ColonyJob.filled` + `bonus`, job efficiency's `bonus_workforce`, READER 46)
÷ 100 × (base + adds) × (1 + mults). Base: data DB `job_resource`. **Which modifiers reach a job**:
its economic category (`job.budget_source`) and every parent (data DB `economic_category`,
extraction 2026-11-05: physicists → researchers → jobs_specialist → jobs_productive → jobs →
planets → country); `<category>_produces_mult` and `<category>_<res>_produces_mult` of any of them,
`<own category>_<res>_produces_add` only (common/economic_categories README: adds do not inherit).
Sources: `empireSources()` (as research), the colony's buildings, designation, deposits and planet
modifiers (`heldOf`), its governor (`leaderRoles`, wasted ones out), the species' traits for their
share of each job (`ColonyJob.species`, READER 46; 4.5.x traits mostly change workforce, which the
save's `bonus_workforce` already holds), and the player's difficulty bonus
(`modifier:difficulty_<d>_player`: cadet +50 % to every job), and **High Stability**
(`stabilitySource()`: `planet_stability_high`'s +30 % × (stability − 50) ÷ 50, from 0 at 50 to all
of it at 100 — the game's Physicist tooltip at the throwaway Theian Preservers' capital: stability
73.345 → "High Stability +14.01%", 73.362 → +14.02 %; Roaming Korinth at 100 → +30 %), and **Low
Stability** below 50 the same way (`planet_stability_low`'s −50 % × (50 − stability) ÷ 50: 48.88 →
"Low Stability −1.11%", 2219.01). A governor's **sector** effect is not for its own colony (the
tooltip lists only "Governor Skill +6%"). Checked line by line on the 2219.01 Miner tooltip: (50 +
12.5 Mining Guilds) × (1 − 10 % Energy Shortages − 1.11 % + 2.5 % Mining Rush + 6 %) = 60.86, the
save books 60.86. **In a resource shortage** jobs whose inputs are short make less than the bonuses
say (alloys and consumer goods −59 % in Mineral Shortages III): a deficit, left in the rest. **Measured
against the save**: the colony's `produces` ÷ its base = the multiplier it got; the **rest**
(measured − counted) is what is not counted yet. Theian Preservers' capital: research and unity
rest 0.0, worker resources −1.0 % (Korinth −3 %: not crime, Korinth has none); Planetforgers'
capital research +10 % (Pleased, `pop_pleased` +25 % workers and specialists, never in a tooltip
yet?), alloys and minerals more (flat building output?) — open check 31. "+10 % is" values one more bonus against the measured
total (`realGain`).

**Bonuses tab** (`/bonuses`; the user's ask 2026-11-15: "how big is the impact of a +x bonus
to Y actually at this point in the game?"; `#lib/bonusPiles.ts` pure, `server/bonusPiles.ts`,
`panels/BonusCard.svelte`). One card per pile. Each card shows the lines that hold now, a dropdown
of typical values, "my own value…", and the result. Every pile works the same way: a bonus x
changes what is measured now by (1 + pile + x) ÷ (1 + pile) (`factor()`), or by the inverse for
a time a speed bonus shortens. −10 % upkeep on top of −20 % saves 12.5 %. A card's **parts** are
what it acts on, each with its own pile and what is measured now (`base`; null: the change is shown
relative only). A targeted bonus (an area, a resource, a ship size, a category) reaches only the
parts that name it (`reaches()`).

- **Presets** (`presets()`): every unconditional modifier the pile takes in the explanations of the
  sources a player picks (tech, tradition, perk, civic, edict, policy, agenda, ethic, origin,
  authority, resolution, trait, building, designation; static modifiers left out as one-offs). They
  are ranked by how many sources give a value, the top 6 kept, each naming one source as an
  example. The one shown first (`defaultPreset()`) is the most common one that helps (negative for
  cost and upkeep), and the smaller on a tie.
- **Research**: speed and cost from `researchBonuses()` (the tech tab's piles). Days are what is
  left on the tech in progress (its due date in Upcoming). Without one the change is relative.
- **Job output per resource**, research included (in the Research group): `outputModel()`, one part
  per job on each colony. Its base is its share of the colony's booked output (`output ÷
predicted`), its pile the colony's measured total (else counted), its targets its economic
  category chain. So `planet_researchers_produces_mult` reaches researchers only. Checked
  against the jobs tab's panel (2026-11-15, KhellZen 2210.01.01: food 101 at ×2.10, +10 % = +4.8).
- **Upkeep by economic category**: `<category>_upkeep_mult` and `<category>_<resource>_upkeep_mult`
  reach the category and every one below it, as output does (common/economic_categories README).
  Budget sources are categories, so their expenses are the parts. There is one card per category
  that has an upkeep bonus in the game data and expenses under it. The pile counts
  `empireSources()` only: not a building's or a planet's own, nor the penalty over naval or
  starbase capacity, so it carries ≈. No floor on upkeep mults in the defines; `TECH_COST_MIN`
  (0.25) and `TRADITION_COST_MIN` exist but are not applied here.
- **Pops**: `logistic_growth_mult` and `planet_pop_assembly_mult` on each colony's measured growth
  and assembly (`growthData()`). The pile counts only the empire-wide sources, while the measured
  rate holds every modifier, so it carries ≈.
- **Wellbeing**: `planet_stability_add`, `pop_happiness` (not for a gestalt), `planet_amenities_add`
  and `_mult` are flat, not a pile. They run through `whatIf()` (the colony what-ifs' chain), in the
  page for any value.
- **Speed**: buildings, ships (`starbase_shipyard_build_speed_mult`, plus a size's
  `shipsize_<size>_build_speed_mult` and its class's `shipclass_<class>_build_speed_mult`), starbase
  upgrades and modules, armies, blockers, megastructures, terraforming, colony development, planet
  decisions and excavation. What is queued now uses its base days (`GameData.buildDays`); otherwise
  the change of the time. Whether `progress_needed` already holds the speed is not known, so the
  queue's own numbers are not used. Council agenda speed (`council_agenda_progress_speed`) uses
  the agenda in Upcoming.
- **Job efficiency** (`efficiency()`): extra workforce, its own pile. The output pile multiplies
  it: output = (workforce + bonus) ÷ 100 × base × (1 + mults) (a 4.0 dev diary says so; our job
  model agrees). It scales the job's upkeep too (confirmed in game 2026-10-31,
  `../docs/workspace-notes.md` → "Game mechanics measured"). Each job's pile is **measured**: the save's
  `bonus_workforce` ÷ the workforce pops work. Throwaway Quentian Hegemony 2200.07: every job +10 %,
  workers +15 %. Parts are each job's booked output share plus its upkeep (`jobResources`, per 100
  workforce, before upkeep modifiers) as a negative amount. Key → jobs:
  `pop_bonus_workforce_mult` all; `pop_cat_<stratum>_…` and
  `worker_and_simple_drone_cat_…` / `specialist_and_complex_drone_cat_…` by `data.jobs[j].category`;
  `<job>_jobs_…` and `pop_<job>_…` one job (`foundry_jobs` = Metallurgists: the job key is
  `foundry`). A species' own (`robotic_pop_…`, `psionic_pop_…`) are not listed: the measured pile
  holds them. **`researcher_jobs_bonus_workforce_mult` names a paragon background job no pop
  works** (`researcher`, `possible = { always = no }`): open check 36.
- **Other output** (`budgetCards('produces')`): budget sources that are not a job's (stations,
  starbase modules, megastructures, `pop_category_*`, the country base), by economic category, as
  upkeep. `categoryKey()` takes `<category>_<resource>_<side>_mult` only for a real resource
  (`resourceInfo`): `country` prefixes every key, and `country_claim_influence_cost_mult` once
  read as the country's "claim_influence".
- **Costs** (`costs()`): `newConstruction()` (`#lib/spending.ts`, the construction items new in each
  save, cost exact) over the last 360 days, a month on average. By kind: buildings
  (`planet_building`, `planet_upgrade_building`), districts, zones (`planet_zones`, under
  `planet_structures`), ships and colony ships (`starbase_shipyard_build_cost_mult`,
  `ship_<size>_cost_mult`), starbase upgrades, modules and buildings, armies, blockers. Checked:
  UNE 5 2245.01.01, one 300-mineral district in the year → −10 % = −2.5 minerals a month; a
  1000-mineral zone → −8.3. Relative only: outposts, megastructures, terraforming, leaders, edicts,
  resolutions, claims, resettlement.
- **Empire size** (`empireSize()`): `empireSizeBreakdown()` (`#lib/empireSize.ts`) from `sizeInputs()`
  (`server/empire.ts`, the empire tab's estimate). Four parts plus "all of it"
  (`empire_size_mult`), scaled to the save's size above the floor. What a change does to tech
  and tradition cost (+0.2 % a point above 100) and agenda cost (+0.1 %): `sizeCostChange()`.
  UNE 5 at 146: −10 % from pops = −3.9 → tech cost −0.7 %.
- **Tradition cost** on the next tradition in Upcoming (floor `TRADITION_COST_MIN` 0.25, not
  applied); **naval capacity** (`country_naval_cap_mult`) on the companion mod's `sdash_nc`,
  relative without it.
- **Not piles, so not here:** districts, envoys, starbase and edict capacity, ascension perks,
  `country_naval_cap_add` (flat). `bonus_pop_growth_mult` multiplies the flat Bonus Pop Growth
  (clone vats, assemblers; the Budding trait's text: "stacks with other sources of Bonus Pop Growth"), not
  logistic growth. Where the save books it is not established yet, so it is left out.
- **Not yet:** ship combat (fire rate, damage, hull, armor, shields: no fleet power to apply them
  to), habitability, housing, crime, amenities usage, diplomatic weight, ethic attraction.
- Open: check 36 in `docs/open-checks.md`.

**Jobs tab and the shared values** (`/jobs`, `#lib/unitCosts.ts` pure, `server/unitCosts.ts`; the
user's asks 2026-10-22: "normalised costs for everything we produce" and "how well does each job
perform on each colony, which colonies should be specialised"):

- **Which job a budget source is** (`jobSources()`, `#lib/jobs.ts`): the budget books a job's
  output under its `resources.category` (data DB `job.budget_source`), **not** under its name —
  drone jobs share the organic jobs' (`technician_drone` → `planet_technician`, `fabricator` →
  `planet_metallurgists`), `patrol_drone` and others the generic `planet_jobs`. A source goes to
  the jobs the empire works with it, split by worked pops when several do (marked estimated).
  Matching by name left a gestalt's jobs panel empty but for Maintenance Drones (Yorphia
  2203.10.01). **What a stratum makes as such is booked under the stratum**
  (`pop_category_<stratum>s`, a gestalt's `pop_category_drones`): civilians' unity under Social
  Welfare, every stratum's trade (2201.01.01: civilians unity 11.24, trade 6.74). Its income goes
  to the stratum's worked jobs by pops; its expenses are the pops' upkeep (below).
- **What a unit costs us**, per source from the latest budget: a job's inputs plus its workers'
  upkeep — the stratum's `pop_category_<stratum>s` expenses per pop (a gestalt's three drone
  strata share one, `pop_category_drones`) **and** what every pop eats,
  `planet_pops_traits` (food; alloys for the Planetforgers' species) per pop; without the latter
  worker jobs came out near free (technicians 0.02 trade per energy) —, stations' and starbase
  modules' upkeep. Several outputs split the cost by value. Not counted: what building it cost,
  building and district upkeep.
- **Values** (`unitValues()`, `valuesOf(snaps)`): the market's base price where it sells (trade
  = 1), else the output-weighted mean of its sources' cost per unit, iterated to a fixed point.
  The systems, produce and trade-offs tabs value resources at these (the produce tab's own
  overrides on top, "ours" resets one). 2212.03.05: physics 0.74, society 1.53, engineering 1.49,
  unity 0.95.
- **Colonies × resources**: a colony's output (`Colony.produces`) against its filled jobs at the
  empire's mean per pop (budget `planet_<job>` income ÷ filled) — 100 % average; shown only where
  its jobs make at least 1 a month (flat building output read Caugantu's alloys as 604 %). The
  best colony per resource is bold; the per-job output per colony is not in the save, so this is
  per resource.

**Produce tab** (`/produce`, `#lib/produce.ts` pure, inputs from `server/produce.ts`; the user's
ask 2026-10-22: "the best way to generate resource X, real and normalised costs"): pick a
resource, every option that adds it ranked by **trade per unit** over a horizon (1, 5, 10 years):
(one-off cost + months × what it uses per month) ÷ (months × units), other resources at market
base prices — the market's buy price (`price × (1 + marketFee)`, the save's fluctuation) is the
same unit, shown above the table, and "beats buying after" is the payback against it. What else an
option yields is shown, **not netted**: netted, a mining district's minerals made it the cheapest
alloys source (Planetforgers' miners yield a little alloys) at a negative price. Options: the
trade-offs tab's stations, districts and buildings (`tradeoffData()`; `jobMeasure()` and
`paidFactor()` shared from `server/tradeoffs.ts`), starbase modules and buildings of types we have
built where a starbase has a free slot (data DB `starbase_level` slots; output and upkeep scaled
by what the budget books for the built ones), a blocker cleared plus a district in the room it
makes (cost both, days both), and edicts we could enact (`edictRows`: possible, unlocked, not
active) — their output modifiers (`edictModifiers`, data DB `tradition_modifier`) as a share of
what the group yields today (`groupFlows()`: per job, stratum and station kind; `changeGain()`),
marked `estimated`, an upper bound since the game adds multipliers. Values of what the market
does not sell (influence, unity, research) are the viewer's, in `produceView.weights`. Not
offered: buildings never built (no unlock data per building), designations, job swaps, new
colonies, trade deals (step 4).

**Influence tab** (`/influence`, `#lib/influence.ts` pure; the user's ask 2026-11-05: "how much
do I get and from which source, how much do I spend and for what, how much am I not collecting"):
the month by budget source (`resourceBudget()` with `INFLUENCE_LABELS`), the sources over time
(`influenceSeries()`), what the budget does not book (`unbooked()`, `namedSpending()`), and **Not
collected** (`uncollected()`):

- **Power projection** (budget `country_power_projection`): at most 2
  (`country_power_projection_influence_produces_add`, `empire_base`), × naval coverage —
  `navy_coverage_shortage` (1 − navy size ÷ empire size, clamped, mult −1). **Fitted on 40 saves
  (2026-11-05): navy size = 2 × `used_naval_capacity`**, so coverage = min(1, 2 × used ÷
  `empire_size`) — 15 at 52 → 1.1538, 28 at 70 → 1.6, 15 at 119 → 0.5042, exact. The maximum is
  read as booked ÷ coverage, so modifiers count (Planetforgers 2214.02 books 5.25 at full
  coverage). **A navy of 0 books 0.2**: Roaming Korinth (nomad) and the throwaway Theian
  Preservers (2200.03–05, fleet disbanded; 1.2 at 15 of size 50 before) — read as a 10 % coverage
  floor (a flat 0.2 minimum would read the same at the default maximum of 2).
- **Rival slots**: 0.5 influence a rival (`common/diplomacy_economy`, valued at what a rival books
  now when there is one); slots 3 (`empire_base`) + 2 with the Animosity stance
  (`diplo_stance_animosity*` policy flag) + 1 with `tr_enmity_adopt`.
  **Who can be declared a rival** (4.5.4 `diplomatic_actions/00_actions.txt` `action_make_rival`,
  checked 2026-11-16 for the user's question): any of our opinion **of them** ≤ terrible (−750,
  `OPINION_TERRIBLE`), **an envoy of ours harming relations with them** (`is_harming_relations_with`
  — no need to wait for opinion to drop), war, a Supremacist or Animosity stance on either side,
  their rivalry of us, a fallen empire either side, the Mirror Empire. **An insult does not
  qualify**: `opinion_insult` (−200, decays 2 a month) sits on the insulted empire's opinion of us,
  and the rule reads ours of them. Never for purifiers (other species), devouring swarms,
  terminators (organics), assimilators, inward perfection, or against one's own subjects or
  overlord. A rival books +0.5 influence: for an empire at its influence cap, the slots are no
  help.
- **Lost at the storage cap** (`lostAtCap()`): with companion mod's `storageMax`, the net while at
  it; without, a stockpile that did not move although the budget booked a gain (Planetforgers
  2214.01–02: 1000 both, +5.8 booked) — estimated; the unexplained row then says so.

**Where influence can go** (`#lib/influenceSinks.ts` pure, the user's ask 2026-11-16: "this time
I have too much influence; find all possible sinks"): every cost and upkeep naming influence in the
4.5.4 files — a scan of every `cost`/`upkeep` block under `common/`, plus the defines' outpost,
claim, branch office, capital, GalCom and agreement costs —, as base costs, grouped. **Hidden**
what this empire cannot use in this playthrough (the user's rule: a nomad never settles, a settled
empire never embarks): nomad-only (`is_nomadic` potentials: waystations, arkships, wayline pacts)
or settled-only (outposts, claims, the capital, megastructures that must be inside the borders —
gateway, ring world, orbital ring, habitat complex, Dyson gun; hyper relay, quantum catapult and
cosmogenesis work at a waystation), and what needs an origin, civic or authority the empire lacks
(branch offices: `auth_corporate`; the knights, wilderness, deep sleep, worldscaping, Inner
Focus). **Greyed**, with the reason on hover: a tech or perk not yet had, no regular empire with
communications (pacts, envoys, espionage, proxy wars, claims), the GalCom not founded or not a
member, no Galactic Council, no subject; a group with nothing available greys its header too. Left out: the CFL trophy relics and Flash-Forge Hyper
Relay (neither read from the save); the Imperial Council is always greyed (the emperor is not
read). Roaming Cyber Gang 2213.08.02 (nomad, no communications with a regular empire): every
pact greyed, the waystation and a new arkship open.

**Contracts tab** (`/contracts`, `#lib/contracts.ts` pure, `server/contracts.ts`; the user's ask
2026-11-07: contracts for nomadic and settled empires, a tab and on the maps). `Snapshot.contracts`
(READER 52, `contracts()` in save.ts) is every contract in the galaxy — **the save does not say
who may see or accept one** (the game's `potential_operator` / `possible_operator`; scripts can
only count them: `count_visible_contracts`, `count_available_contracts`), so the rules are ours
(the user's call): a **nomad** (`nomadic()`) sees what it operates and the offers of issuers it
has communications with (an issuer needs that to issue at all, `can_issue_contracts_trigger`);
spoiler `contractSpoilers` (intel) the other offers; cheat `contractsAll` everything. A **settled**
empire sees what it issued; the spoiler adds others' contracts up to `contractView.range` jumps
beyond the border (`jumpsFromBorder()` over discovered lanes — Planetforgers 2214.02.01: 32 of 129
visited systems reachable, so most contracts need range "anywhere"), the cheat everything.
What the game shows a settled empire of others' contracts is not known (`docs/open-checks.md` 32).
The tab bar dims the tab by the same rule (`tabData.ts` uses `whyOf()`, without spoilers): a
nomad's offers from empires it talks to count — before, only issued or taken ones did, and Roaming
Cyber Gang 2218.12.01 (two offers listed) had the tab greyed (the user's report 2026-11-18).
**Details per contract** (the user's ask 2026-11-18: what to do, what it costs, how long, which
arkship): `contractDetail()` from the data DB's `contract` (`description` with `{issuer}` /
`{system}` filled, `steps`, `reward_json`, `failed_opinion`, `operator_techs_json`) and the
`special_project`s of its `event_chain` (days, `requirements_json` — `carries_colony` is an arkship
—, `arkship_branches`); `detailed: false` with an older data DB, the line says so. The reward is
`contract_scaling_reward_effect` × `contract_bonus_value` (+10 % per `country.variables.
contract_completed`, `Snapshot.contractsCompleted`, READER 66) plus unscaled influence; the other
factor `nomadic_contract_value_mult` is not read, so the scaled amounts and the trade total carry
≈ (a lower bound). Cost to the operator: no resources — the arkship's time, and the issuer's
opinion on failure. Arkships: jumps from each along the known lanes, nearest first; **no days** — a jump's duration is not read (`docs/open-checks.md` 32). A
contract without projects (Diplomatic Support: the AI's travel project only, a player gets points
of interest) counts as an arkship's job. `arkship_branches` (Colony Startup only, 4.5.x) changes
the _issuer's_ colony bonus, not our reward: `branchLine()` says so and names what our nearest
arkship would give (`COLONY_SUPPORT`, hand-copied from the game files — re-check on updates). `pageLatest()` drops `contracts`: the galaxy's list names
issuers we never met (it reached every page until 2026-11-18).
**Who is aboard** (the user's ask 2026-11-19: two arkships at the pickup, the game picks one at
random and no panel says which): Diplomatic Support, Prisoner Disposal and the Sightseeing Tour
mark the carrying arkship's _fleet_ with a flag (`CONTRACT_CARGO`); `arkships()` keeps those
flags as `Arkship.cargo` with the day set (READER 67; a flag's value is its hour, `flagDate()`),
and `aboardOf()` names the ship in the Nearest ship column and the details. The flag names no
contract, but a nomad can hold only one of each type (`already_doing_same_contract`), so the key
links them exactly — no guessing. Checked on Roaming Cybergang 2225.08.21: Farleigh, as the save's
`carrying_delegates`.
**Where** (the user's ask 2026-11-20: which can be done remotely, which need a trip): `remoteOf()`
— remote when every project of the contract is a research project (a `cost`, no ship needed: the
onboard ones, `location = no` on the project even where the contract has a system), the contract
has no system (the game's `location`, data DB `contract.location`), or it asks for no trip
(`NO_TRIP`: Join Wars); else "at <system>". `–` with a data DB before 2026-11-20 (no `location`
column; it also lacks the projects that inline scripts define). The Work column shows a remote
one's research cost. **Transports** (`TRANSPORT`): Diplomatic Support, Prisoner Disposal and the
Sightseeing Tour mark pickup and drop-off with flags named for the operator (`<flag><our id>`, a
planet's carrier flag or a star's flag); `Contract.pickup`/`dropoff` (READER 69) are their
systems, for our active ones. The Where column shows "pickup → drop-off" (Prisoner Disposal: "your
choice"), and hovering the row or either system draws an arrow on the map. Roaming Cyber Gang
2226.08.01: Diplomatic Support Mishar → Slerpanor; the arrow not yet seen in a browser.
**Where names the place of the work, not of the issue, and the ships that count** (the user's ask
2026-11-22: "at Dorellion (science ship)"): `shipsOf()` reads the projects' requirements
(`carries_colony` → arkship), and for the contracts without a project a table, `DONE_BY`, read from
the events that count their progress (its comment cites each). Scan Debris is a science ship's
debris scan; Build Waystation counts only a waystation built in the contract's own system
(nomads.3054 checks that system's star flag; the description's "in this Empire's system" means it),
by a construction ship or an arkship; Harvest either of those; Deep Scan, Stellar Ignition and
Intercept Raid an arkship; Pest Control, the Heirs' station and Raid Planet a military fleet
(whether an arkship's won battle counts is not checked). Raid Planet's place is any colony of the
system's owner. A transport not yet taken shows where it goes (`TRANSPORT.to`: the issuer's capital,
your choice, set after the pickup). A mod's contract without projects shows no ship.
**Nearest ship** (2026-11-22, replacing Nearest arkship and the Beyond column) is our nearest ship
of a kind that can do it: arkships, science ships and construction ships (`civilianShips`, class
`science_ship` / `constructor`), military fleets (`fleets`); arkships alone where nothing is known.
Beyond (jumps past our border) was dropped, the user's question: a nomad owns no system, so it was
always `–`, and for a settled empire it only repeated the range filter, which still uses it.
Issuer and Taken by wrap (`EmpireName`'s `wrap`), so the table fits beside the map.
**What the game asks before it offers or lets us accept** (the user's ask 2026-11-22: "if it is
offered to me, I have everything I need"). That holds in the game; the dashboard listed more: an
offer counted as offered to a nomad on communications alone. Now the techs of `potential_operator`
count too (data DB `contract.offer_techs_json`, 2026-11-22: groups, any one tech each — Clear
Blockers: Planetary Engineering; Build Waystation: Waystations I; Stellar Ignition: its igniter
tech; Deep Scan: any of arkship tier 2 or 3, Sensors 2, System Scanner). An offer we lack one for is
a spoiler, "not offered to you: needs …" in its State cell, and does not undim the tab
(`unoffered()`, `whyOf()`'s `offerable`, `emptyTabs()`'s contract types). A data DB without the
column changes nothing. `potential_operator`'s other conditions (not at war with the issuer; Build
Waystation's `benefits_from_waystation_network`) and Raid Planet's bombardment policy and pacts are
not checked. To accept (`possible_operator`): the techs as before, and `arkshipNeed()` — the only contracts
that ask for a certain arkship (4.6.2 files, 2026-12-09): Deep Scan a science arkship of tier 2+
or one with a Sensor Array or System Scanner, Stellar Ignition one with the Stellar Igniter; the
same arkship does the work (both are arkship actions). The user's ask 2026-12-09: mark them. A
chip on the name (green: ours that can, in its title; amber: none), a line in the details, and
Nearest ship counts only those arkships ("no Stellar Igniter" when none). A module is read per
arkship from its station (`Station.modules` by `stationShip`). The spinal ones (igniter, scanner)
are taken to be stored there like the utility and weapon modules, all starbase modules; no save
has shown one yet (Roaming Cybergang 2282.06.01: none built).
Names and categories from the data DB's `contract` (`GameData.contractTypes`, `{}` without the
table: the key shows); kinds (military, science, resource, diplomacy, other) from the category's
name, symbols ours (`KIND_INFO`). The map tab has a `contracts` layer (`contractMarkers()`); the
systems, situations, diplomacy and megastructures maps draw `ContractMarks.svelte` in their
`layer` (`contractMarksAt()`), the history map not (it shows a past month). Checked 2026-11-07
on a fresh DB with Planetforgers 2214.02.01 (settled): 0 rows plain, 1 spoiler at +7 (Lolehndra's
Remote Physics Research), 18 with the cheat, every map 200; the nomad rules by unit tests only
(no nomad player save with contracts on this machine), the drawing not seen in a browser.
