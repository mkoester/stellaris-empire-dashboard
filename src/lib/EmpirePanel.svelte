<script lang="ts">
	import { onMount } from 'svelte';
	import type { ComponentProps } from 'svelte';
	import { resolve } from '$app/paths';
	import Chart from './Chart.svelte';
	import ResolvedEvents from './panels/ResolvedEvents.svelte';
	import UpcomingEvents from './panels/UpcomingEvents.svelte';
	import Flows from './Flows.svelte';
	import Jobs from './Jobs.svelte';
	import SortTable from './SortTable.svelte';
	import type { Column } from './sort.ts';
	import type { Colony } from './types.ts';
	import { automationSummary } from './automation.ts';
	import { budgetRows } from './flows.ts';
	import { openJobs } from './jobs.ts';
	import Resources from './Resources.svelte';
	import Upcoming from './Upcoming.svelte';
	import Designation from './Designation.svelte';
	import DistrictName from './DistrictName.svelte';
	import DistrictSummary from './DistrictSummary.svelte';
	import AutomationSummary from './panels/AutomationSummary.svelte';
	import Edicts from './panels/Edicts.svelte';
	import Modifiers from './panels/Modifiers.svelte';
	import Blockers from './panels/Blockers.svelte';
	import Events from './panels/Events.svelte';
	import Expansion from './panels/Expansion.svelte';
	import Government from './panels/Government.svelte';
	import Leaders from './panels/Leaders.svelte';
	import { shipLabel } from './ships.ts';
	import Migration from './panels/Migration.svelte';
	import FleetMovement from './panels/FleetMovement.svelte';
	import Traditions from './panels/Traditions.svelte';
	import CivilianShips from './panels/CivilianShips.svelte';
	import Score from './panels/Score.svelte';
	import ResearchTiers from './panels/ResearchTiers.svelte';
	import Sectors from './panels/Sectors.svelte';
	import WaylineSummary from './panels/WaylineSummary.svelte';
	import Shipyards from './panels/Shipyards.svelte';
	import Starbases from './panels/Starbases.svelte';
	import Ships from './panels/Ships.svelte';
	import SpeciesPanel from './panels/Species.svelte';
	import { colorOf } from './colors.ts';
	import { fmt, nameOf, pretty } from './format.ts';
	import { gameYear, POP_CHANGE_LINES } from './series.ts';
	import type { EmpireData } from './server/empire.ts';
	import type { PanelId } from './settings.ts';
	import WhatIfLine from './WhatIfLine.svelte';
	import { POLICY_YEARS } from './government.ts';
	import { keep, recall } from './browserStore.ts';
	import {
		ranked,
		worthwhile,
		type Recommendation,
		type RecommendationKind
	} from './recommendations.ts';

	// One empire panel by id: the `all` tab lays them all out, a custom tab shows its pick.
	let { id, data }: { id: PanelId; data: EmpireData } = $props();
	const RECOMMENDATIONS_VIEW = 'recommendations-show-all';
	let showAllRecommendations = $state(false);
	onMount(() => (showAllRecommendations = recall(RECOMMENDATIONS_VIEW) === '1'));
	const recommendationKinds: RecommendationKind[] = ['edict', 'policy', 'designation', 'decision'];
	const recommendationLabels: Record<RecommendationKind, string> = {
		edict: 'Edicts',
		policy: 'Policies',
		designation: 'Designations',
		decision: 'Planet decisions'
	};
	const recommendations = $derived(
		data.recommendations
			? showAllRecommendations
				? ranked(data.recommendations)
				: worthwhile(data.recommendations)
			: []
	);
	const recommendationsByKind = $derived(
		Object.fromEntries(
			recommendationKinds.map((kind) => [kind, recommendations.filter((r) => r.kind === kind)])
		) as Record<RecommendationKind, Recommendation[]>
	);
	const recommendationHref = (r: Recommendation) =>
		r.planetId !== null
			? data.isHead
				? resolve('/colony/[id]', { id: String(r.planetId) })
				: resolve(`/colony/[id]?node=${data.tip}`, { id: String(r.planetId) })
			: data.isHead
				? resolve('/government')
				: resolve(`/government?node=${data.tip}`);

	const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
	const colonyColumns: Column<Colony>[] = [
		{ id: 'name', label: 'Colony', value: (c) => c.name, cell: colonyName },
		{
			id: 'designation',
			label: 'Designation',
			value: (c) => pretty(c.designation),
			cell: designationCell
		},
		{ id: 'pops', label: 'Pops', value: (c) => c.pops, cell: numCell, right: true },
		{
			id: 'growth',
			label: '±/mo',
			value: (c) => c.growth?.net ?? null,
			cell: colonyGrowth,
			right: true,
			title: 'last month: growth, migration, …'
		},
		{ id: 'employed', label: 'Employed', value: (c) => c.employed, cell: numCell, right: true },
		{ id: 'civilians', label: 'Civilians', value: (c) => c.civilians, cell: numCell, right: true },
		{
			id: 'open',
			label: 'Open jobs',
			value: (c) => openJobs(c).open,
			cell: colonyOpen,
			right: true
		},
		{ id: 'stability', label: 'Stability', value: (c) => c.stability, cell: numCell, right: true },
		{
			id: 'happiness',
			label: 'Happiness',
			value: (c) => c.happiness,
			cell: happinessCell,
			right: true
		},
		{
			id: 'housing',
			label: 'Free housing',
			value: (c) => c.freeHousing,
			cell: numCell,
			right: true
		},
		{
			id: 'amenities',
			label: 'Free amenities',
			value: (c) => c.freeAmenities,
			cell: numCell,
			right: true
		},
		{ id: 'districts', label: 'Districts', value: (c) => c.districts, right: true },
		{
			id: 'queue',
			label: 'Build queue',
			value: (c) => c.buildQueue.length,
			cell: colonyQueue,
			right: true
		},
		{
			id: 'automation',
			label: 'Automation',
			value: (c) => (c.automation.enabled ? automationSummary(c.automation.settings) : 'off')
		}
	];

	const events = $derived(data.upcoming);
	// Research per field (physics, society, engineering), then tradition, then agenda.
	const headerOrder = [
		'physics_research',
		'society_research',
		'engineering_research',
		'unity',
		'agenda'
	];
	const headerProgress = $derived(
		headerOrder.flatMap((tint) => events.filter((e) => e.tint === tint && e.total))
	);
	const headerLabel = (e: (typeof events)[number]) =>
		e.kind === 'research'
			? `next ${e.tint.replace('_research', '')} research`
			: e.kind === 'tradition'
				? 'next tradition'
				: 'agenda';
	const percent = (e: (typeof events)[number]) =>
		`${Math.min(100, Math.floor((100 * e.done!) / e.total!))}%`;
	const researchMarkers = $derived(
		events
			.filter((e) => e.kind === 'research')
			.map((e) => ({ x: gameYear(e.date), tint: e.tint, label: `${e.date.slice(0, 7)} ${e.what}` }))
	);

	// Stay on the same branch when opening a colony.
	const colonyHref = (planetId: number) =>
		!data.isHead
			? resolve(`/colony/[id]?node=${data.tip}`, { id: String(planetId) })
			: resolve('/colony/[id]', { id: String(planetId) });

	const charts = $derived({
		// below the floor the estimated size goes under 50: the axis starts at 0 then
		'chart-empire-size': {
			title: 'Empire size',
			series: data.charts.empireSize,
			yMin: 'actual (estimated)' in data.charts.empireSize.lines ? 0 : 50
		},
		'chart-pops': {
			title: 'Pops',
			series: data.charts.pops,
			right: POP_CHANGE_LINES,
			rightFloor: 5
		},
		'chart-score': { title: 'Score and power', series: data.charts.score },
		'chart-agenda': { title: 'Council agenda', series: data.charts.agenda, right: ['per month'] },
		'chart-research': {
			title: 'Research per month',
			series: data.charts.research,
			markers: researchMarkers
		},
		'chart-balance': { title: 'Net per month', series: data.charts.balance },
		'chart-stockpile': { title: 'Stockpile', series: data.charts.stockpile },
		'chart-income': { title: 'Income per month', series: data.charts.income }
	} as Record<string, Omit<ComponentProps<typeof Chart>, 'range' | 'extent'>>);
</script>

{#snippet recommendationRow(row: Recommendation, rankNumber: number | null)}
	<li class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
		{#if rankNumber !== null}<span class="text-gray-500">{rankNumber}.</span>{/if}
		<a class="underline" href={recommendationHref(row)}>
			{row.label}{row.target ? ` — ${row.target}` : ''}
		</a>
		{#if row.possible === null}<span
				class="text-gray-500"
				title="The save cannot confirm all conditions"
			>
				conditions uncertain
			</span>{/if}
		<WhatIfLine what={row.what} label="if changed now" showSmall emptyLabel="no modelled change" />
		{#if row.rule}<span class="text-xs text-green-700 dark:text-green-500" title="a rule of thumb">
				recommended: {row.rule}
			</span>{/if}
		{#if row.kind === 'policy'}<span class="text-xs text-amber-600">
				then locked for {POLICY_YEARS} years
			</span>{/if}
	</li>
{/snippet}

{#if id === 'header'}
	<header class="flex flex-col gap-1">
		<!-- the game date always top right; everything else wraps to its left -->
		<div class="flex items-start gap-4">
			<div class="flex flex-1 flex-wrap items-baseline gap-x-4">
				<h1 class="text-2xl font-bold">{data.latest.empireName}</h1>
				{#if data.latest.score}
					<span>
						rank <b>{data.latest.score.rank}</b> · score
						<b>{fmt(data.latest.score.score)}</b>
					</span>
				{/if}
				{#if data.latest.empireSize !== null}
					<span>empire size <b>{fmt(data.latest.empireSize)}</b></span>
				{/if}
				{#if data.latest.starbases}
					<span>
						starbases <b>{data.latest.starbases.used} / {data.latest.starbases.capacity}</b>
					</span>
				{/if}
				{#if data.latest.envoys}
					<span title="envoys on an assignment / all envoys">
						envoys working <b>{data.latest.envoys.used} / {data.latest.envoys.total}</b>
					</span>
				{/if}
				{#if data.latest.navalUsed !== null}
					<span>
						naval capacity used <b>
							{fmt(data.latest.navalUsed)}{data.latest.navalMax !== null
								? ` / ${fmt(data.latest.navalMax)}`
								: ''}
						</b>
					</span>
				{/if}
				{#if data.latest.pops !== null}
					<span>pops <b>{fmt(data.latest.pops)}</b></span>
				{/if}
				<a
					class="underline"
					href={data.isHead ? resolve('/timeline') : resolve(`/timeline?node=${data.tip}`)}
				>
					save graph
				</a>
				{#if !data.isHead}
					<a class="underline" href={resolve('/')}>back to the current game</a>
				{/if}
				{#if data.guessedLinks > 0}
					<span class="text-amber-600">
						{data.guessedLinks} branch point{data.guessedLinks > 1 ? 's' : ''} guessed — check the save
						graph
					</span>
				{/if}
			</div>
			<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
		</div>
		<div class="flex flex-wrap items-baseline gap-x-4">
			{#each headerProgress.filter((e) => e.kind === 'research') as e (e.tint)}
				{@render progress(e)}
			{/each}
		</div>
		<div class="flex flex-wrap items-baseline gap-x-4">
			{#each headerProgress.filter((e) => e.kind !== 'research') as e (e.tint)}
				{@render progress(e)}
			{/each}
		</div>
	</header>
{:else if id === 'resources'}
	<Resources
		stockpile={data.topBar.stockpile}
		balance={data.topBar.balance ?? {}}
		reserves={data.topBar.reserves}
		orders={data.latest.marketOrders}
		galactic={data.latest.market?.galactic}
		date={data.latest.date}
		live={data.isHead}
		storage={data.storage}
	/>
{:else if id === 'upcoming'}
	<section>
		<h2 class="mb-2 text-xl font-semibold">Upcoming</h2>
		<Upcoming
			events={data.upcoming}
			node={data.isHead ? null : data.tip}
			explain={data.explain}
			names={data.names}
		/>
	</section>
{:else if id === 'recommendations' && data.recommendations}
	<section>
		<div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
			<h2 class="text-xl font-semibold">
				Recommendations <span class="text-sm font-normal text-gray-500">(spoiler)</span>
			</h2>
			<label class="flex items-center gap-2 text-sm">
				<input
					type="checkbox"
					checked={showAllRecommendations}
					onchange={(event) => {
						showAllRecommendations = event.currentTarget.checked;
						keep(RECOMMENDATIONS_VIEW, showAllRecommendations ? '1' : '0');
					}}
				/>
				Show all options, ranked
			</label>
		</div>
		{#if recommendations.length}
			{#if showAllRecommendations}
				<ol class="space-y-2">
					{#each recommendations as row, i (`${row.kind}:${row.planetId ?? ''}:${row.label}`)}
						{@render recommendationRow(row, i + 1)}
					{/each}
				</ol>
			{:else}
				{#each recommendationKinds as kind (kind)}
					{@const rows = recommendationsByKind[kind]}
					{#if rows.length}
						<h3 class="mt-3 mb-1 font-semibold">{recommendationLabels[kind]}</h3>
						<ol class="space-y-2">
							{#each rows as row (`${row.kind}:${row.planetId ?? ''}:${row.label}`)}
								{@render recommendationRow(row, null)}
							{/each}
						</ol>
					{/if}
				{/each}
			{/if}
		{:else}
			<p class="text-sm text-gray-500">No worthwhile changes found.</p>
		{/if}
	</section>
{:else if id in charts}
	{#key data.tip}
		<Chart {...charts[id]} extent={data.xExtent} events={data.milestones} />
	{/key}
{:else if id === 'colonies'}
	<section>
		<h2 class="mb-2 text-xl font-semibold">Colonies</h2>
		<div class="overflow-x-auto">
			<SortTable
				rows={data.latest.colonies}
				columns={colonyColumns}
				key={(c) => c.planetId + ':' + c.name}
				sort={{ column: 'pops', desc: true }}
				below={colonyDistricts}
			/>
		</div>
	</section>
{:else if id === 'events'}
	<Events events={data.milestones} />
{:else if id === 'jobs'}
	<section>
		<h2 class="mb-2 text-xl font-semibold">Jobs</h2>
		<Jobs rows={data.empireJobs} explain={data.explain} />
	</section>
{:else if id === 'pop-resources'}
	<section>
		<h2 class="mb-2 text-xl font-semibold">Pops' resources per month</h2>
		<p class="mb-2 text-sm text-gray-500">
			What jobs produce and use, and what pops and buildings cost — the budget's planet and pop
			sources.
		</p>
		<Flows rows={budgetRows(data.latest.planetBudget ?? [])} />
	</section>
{:else if id === 'score'}
	{#if data.latest.score}<Score score={data.latest.score} />{/if}
{:else if id === 'leaders'}
	<Leaders
		leaders={data.latest.leaders ?? {}}
		limits={data.leaderLimits}
		idle={data.latest.idleLeaders ?? []}
	/>
{:else if id === 'ships'}
	<Ships
		ships={data.latest.ships ?? []}
		fleets={data.latest.fleets ?? []}
		navalUsed={data.latest.navalUsed}
		navalMax={data.latest.navalMax}
	/>
{:else if id === 'edicts'}
	<Edicts edicts={data.edicts} explain={data.explain} />
{:else if id === 'blockers'}
	<Blockers hints={data.blockerHints.hints} names={data.blockerHints.names} />
{:else if id === 'modifiers'}
	<Modifiers modifiers={data.modifiers} date={data.latest.date} explain={data.explain} />
{:else if id === 'sectors'}
	<Sectors sectors={data.latest.sectors ?? []} />
{:else if id === 'migration'}
	<Migration colonies={data.latest.colonies} node={data.isHead ? null : data.tip} />
{:else if id === 'automation'}
	<AutomationSummary
		defaults={data.latest.defaultAutomation ?? []}
		blocked={data.latest.automationBlocked ?? []}
	/>
{:else if id === 'traditions'}
	<Traditions trees={data.trees} perks={data.perks} explain={data.explain} />
{:else if id === 'fleet-movement'}
	<FleetMovement
		fleets={[
			...(data.latest.fleets ?? []).map((f) => ({
				name: f.name,
				kind: 'military',
				route: f.route
			})),
			...(data.latest.civilianShips ?? []).map((s) => ({
				name: s.name,
				kind: shipLabel(s),
				route: s.route
			}))
		]}
	/>
{:else if id === 'civilian-ships'}
	<CivilianShips
		ships={data.latest.civilianShips ?? []}
		totals={data.shipTotals}
		due={Object.fromEntries(
			data.upcoming.flatMap((e) =>
				e.fleetId !== undefined ? [[e.fleetId, (e.exact ? '' : '≈ ') + e.date]] : []
			)
		)}
	/>
{:else if id === 'starbases'}
	<Starbases
		stations={data.latest.stations ?? []}
		date={data.latest.date}
		waystations={data.waystations ?? null}
		logistics={data.latest.logistics ?? []}
	/>
{:else if id === 'waylines' && data.waystations}
	<WaylineSummary waystations={data.waystations} stations={data.latest.stations ?? []} />
{:else if id === 'shipyards'}
	<Shipyards
		stations={data.latest.stations ?? []}
		megas={data.latest.megaShipyards ?? []}
		arkships={data.latest.arkships ?? []}
		colonies={data.latest.colonies ?? []}
		researched={data.latest.progress?.researched ?? []}
		date={data.latest.date}
	/>
{:else if id === 'research-tiers'}
	<ResearchTiers tiers={data.tiers} />
{:else if id === 'government'}
	<Government government={data.government} explain={data.explain} />
{:else if id === 'species'}
	<SpeciesPanel species={data.species} explain={data.explain} />
{:else if id === 'expansion'}
	<Expansion
		planets={data.expansion}
		date={data.latest.date}
		view={data.expansionView}
		species={data.expansionSpecies}
		defines={data.habDefines}
		canDetox={data.canDetox}
		habitats={data.habitats}
		rowLine={data.expansionRowLine}
		compact
	/>
{:else if id === 'events-resolved'}
	<ResolvedEvents {...data.eventsResolved} spoilers={data.eventSpoilers} />
{:else if id === 'events-upcoming' && data.eventsUpcoming}
	<UpcomingEvents rows={data.eventsUpcoming} />
{/if}

{#snippet numCell(c: Colony, id: string)}{fmt(
		Number(colonyColumns.find((x) => x.id === id)!.value(c) ?? 0)
	)}{/snippet}
{#snippet designationCell(c: Colony)}<Designation key={c.designation} />{/snippet}
{#snippet happinessCell(c: Colony)}{pct(c.happiness)}{/snippet}
{#snippet colonyName(c: Colony)}
	<a class="underline" href={colonyHref(c.planetId)}>{c.name}</a>{#if c.colonizing}&nbsp;<span
			class="text-xs text-green-700"
			title="being settled: complete at 100 colonists"
		>
			colonizing {fmt(c.pops)}/100
		</span>{/if}
{/snippet}
{#snippet colonyGrowth(c: Colony)}<span
		class={(c.growth?.net ?? 0) < 0
			? 'text-red-600'
			: (c.growth?.net ?? 0) > 0
				? 'text-green-600'
				: ''}
		title={c.growth
			? Object.entries(c.growth.by)
					.map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`)
					.join(', ')
			: ''}
	>
		{c.growth ? (c.growth.net > 0 ? '+' : '') + fmt(c.growth.net) : ''}
	</span>{/snippet}
{#snippet colonyOpen(c: Colony)}{@const jobs = openJobs(c)}{fmt(
		jobs.open
	)}{#if jobs.reserved}&nbsp;<span
			class="cursor-help text-gray-500"
			title="{jobs.reserved} open enforcer job{jobs.reserved === 1
				? ''
				: 's'} not counted: crime automation fills them as needed"
		>
			({fmt(jobs.reserved)})
		</span>{/if}{/snippet}
{#snippet colonyQueue(c: Colony)}{#if c.buildQueue.length}<DistrictName
			name={nameOf(data.names, c.buildQueue[0].name)}
			color={data.colors[c.buildQueue[0].name]}
		/>{#if c.buildQueue.length > 1}&nbsp;(+{c.buildQueue.length - 1}){/if}{:else}∅{/if}{/snippet}
{#snippet colonyDistricts(c: Colony)}<DistrictSummary
		districts={c.districtList}
		names={data.names}
		colors={data.colors}
	/>{/snippet}
{#snippet progress(e: (typeof events)[number])}
	<span
		style:color={colorOf(e.tint)}
		title="{e.what}: {fmt(e.done!)} / {fmt(e.total!)}, ≈ {e.date}"
	>
		{headerLabel(e)} <b>{percent(e)}</b> ≈ {Math.round(e.months)} mo
	</span>
{/snippet}
