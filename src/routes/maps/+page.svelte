<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import GalaxyMap from '#lib/GalaxyMap.svelte';
	import { followGame } from '#lib/live.ts';
	import { keep, recall } from '#lib/browserStore.ts';
	import { LAYER_INFO, MAP_LAYERS, type MapLayer } from '#lib/mapLayers.ts';
	import { claimFill, modeReading, recolor, type MapMode } from '#lib/mapModes.ts';
	import type { MapWidth } from '#lib/mapView.ts';
	import {
		blocked,
		combineSystems,
		combineTerritories,
		inChannel,
		MAPS_MODES,
		MODE_IDS,
		role,
		swap,
		TABLE_LABELS,
		tablesOf,
		toggle,
		type Channel,
		type MapsView,
		type ModeId
	} from '#lib/maps/modes.ts';
	import FoundMarks from '#lib/maps/FoundMarks.svelte';
	import EthicChip from '#lib/EthicChip.svelte';
	import { sortEthics } from '#lib/ethics.ts';
	import { nameOf } from '#lib/format.ts';
	import FoundTable from '#lib/maps/FoundTable.svelte';
	import Panel from '#lib/panels/Panel.svelte';
	import { putSettings } from '#lib/settings.ts';
	import SortTable from '#lib/SortTable.svelte';
	import type { Column } from '#lib/sort.ts';
	import { stormFill, stormType } from '#lib/storms.ts';
	import type { Territory } from '#lib/territories.ts';
	import type { Claim, Storm } from '#lib/types.ts';

	let { data } = $props();
	followGame(() => data.isHead);

	// the view is the profile's: changed here, stored, and the page data read again — a mode
	// switched on brings its data with it
	let view: MapsView = $derived(data.view);
	let saving = $state(false);
	async function store(next: MapsView) {
		view = next;
		saving = true;
		try {
			await putSettings({ mapsView: next });
			await invalidateAll();
		} finally {
			saving = false;
		}
	}
	const flip = (m: ModeId) => void store({ ...view, on: toggle(view.on, m) }).catch(console.error);
	const swapIn = (c: Channel) => void store({ ...view, on: swap(view.on, c) }).catch(console.error);
	const flipLayer = (l: MapLayer) =>
		void store({
			...view,
			hidden: view.hidden.includes(l) ? view.hidden.filter((x) => x !== l) : [...view.hidden, l]
		}).catch(console.error);

	const byId = $derived(new Map(data.systems.map((s) => [s.id, s])));
	const sysName = (id: number) => byId.get(id)?.name ?? null;

	// territories: the first territory mode fills, the second outlines
	const paint = (m: ModeId): Territory[] =>
		recolor(m as MapMode, data.territories, data.country?.modes ?? null, data.country?.attitudes);
	const territoryModes = $derived(inChannel(view.on, 'territory'));
	const territories = $derived(
		territoryModes.length
			? combineTerritories(
					paint(territoryModes[0]),
					territoryModes[1] ? paint(territoryModes[1]) : null,
					data.territories
				)
			: []
	);
	// stars: the first system mode fills, the second rings
	const colouring = (m: ModeId) =>
		m === 'claims'
			? claimFill(data.claims ?? [])
			: m === 'storms'
				? stormFill(data.storms?.list ?? [], (id) => byId.get(id), data.storms?.date ?? '')
				: null;
	const systemModes = $derived(inChannel(view.on, 'system'));
	const stars = $derived(
		combineSystems(
			systemModes[0] ? colouring(systemModes[0]) : null,
			systemModes[1] ? colouring(systemModes[1]) : null
		)
	);

	// what was found, in the layers picked; done ones only while their table is unfolded
	let showDone = $state(false);
	const markers = $derived(
		(data.found?.markers ?? []).filter((m) => !view.hidden.includes(m.layer))
	);
	const drawn = $derived(showDone ? markers : markers.filter((m) => !m.done));

	// each system's hover: why its territory looks so, its star's colourings, what was found there
	const titles = $derived.by(() => {
		const out: Record<number, string> = {};
		const add = (id: number, text: string) => (out[id] = out[id] ? `${out[id]}; ${text}` : text);
		if (territoryModes.some((m) => m !== 'empire') || territoryModes.length > 1)
			for (const t of territories) for (const id of t.systems) add(id, t.label);
		for (const [id, text] of Object.entries(stars.titles)) add(Number(id), text);
		for (const m of drawn) add(m.systemId, `${m.label} (${m.detail}${m.done ? ', done' : ''})`);
		return out;
	});

	let hovered: number | null = $state(null);
	let selected: number | null = $state(null);
	let width: MapWidth = $state('normal');

	// the tables of the modes on, a tab each; the one picked last kept in this browser
	const TABLE_KEY = 'maps-table';
	const tables = $derived(tablesOf(view.on));
	let picked = $state<string | null>(null);
	onMount(() => (picked = recall(TABLE_KEY)));
	const table = $derived(picked && tables.includes(picked) ? picked : (tables.at(-1) ?? null));
	const pick = (t: string) => {
		picked = t;
		keep(TABLE_KEY, t);
	};

	const GROUPS: { channel: Channel; title: string; second: string }[] = [
		{ channel: 'territory', title: 'territories', second: 'outline' },
		{ channel: 'system', title: 'stars', second: 'ring' },
		{ channel: 'overlay', title: 'on top', second: '' }
	];

	// the empires table: each territory as the modes on colour it
	type EmpireRow = { key: string; name: string; fill: Territory; outline?: Territory };
	const empireRows = $derived.by((): EmpireRow[] => {
		const [a, b] = territoryModes;
		if (!a) return [];
		const second = b ? new Map(paint(b).map((t) => [t.key, t])) : null;
		return paint(a).map((t) => ({
			key: t.key,
			name: data.territories.find((x) => x.key === t.key)?.label ?? t.key,
			fill: t,
			outline: second?.get(t.key)
		}));
	});
	// each territory mode's reading of the empire: a number where the mode is a scale, so the
	// column sorts by it, shown without the mode's name
	const reading = (m: ModeId | undefined, r: EmpireRow) =>
		m
			? modeReading(m as MapMode, r.key, data.country?.modes ?? null, data.country?.attitudes)
			: null;
	// an empire's authority and ethics, as far as our intel reaches (the diplomacy tab's reading,
	// spoilers and cheats as ⚙ says): its badges in the table
	const govOf = (key: string) => {
		const d = data.country?.modes;
		const id = Number(/^country:(\d+)$/.exec(key)?.[1] ?? NaN);
		if (!d || Number.isNaN(id)) return null;
		return id === d.us ? d.government : (d.countries.find((c) => c.id === id)?.government ?? null);
	};
	const modeColumn = (m: ModeId, id: string, label: string): Column<EmpireRow> => ({
		id,
		label,
		value: (r) => reading(m, r)?.value ?? null,
		cell: readingCell,
		right: ['opinion', 'intel', 'trust', 'threat', 'freshness'].includes(m),
		// bigger is better: the first click puts the best first
		desc: ['opinion', 'intel', 'trust'].includes(m)
	});
	const empireColumns: Column<EmpireRow>[] = $derived([
		{ id: 'name', label: 'Empire', value: (r) => r.name, cell: empireCell },
		...territoryModes
			.filter((m) => m !== 'empire')
			.map((m) =>
				modeColumn(
					m,
					m,
					`${MAPS_MODES[m].label}${territoryModes.length > 1 ? ` (${role(view.on, m)})` : ''}`
				)
			)
	]);

	type ClaimRow = Claim & { id: number };
	const claimRows = $derived((data.claims ?? []).map((c, id) => ({ ...c, id })));
	const claimColumns: Column<ClaimRow>[] = [
		{ id: 'system', label: 'System', value: (r) => r.system },
		{ id: 'who', label: 'Claimed by', value: (r) => (r.ours ? 'us' : r.claimant) },
		{ id: 'holder', label: 'Held by', value: (r) => (r.ours ? r.holder : 'us') },
		{ id: 'claims', label: 'Claims', value: (r) => r.claims, title: 'claim strength' },
		{ id: 'since', label: 'Since', value: (r) => r.since }
	];

	const stormColumns: Column<Storm>[] = [
		{ id: 'name', label: 'Storm', value: (r) => r.name },
		{ id: 'type', label: 'Type', value: (r) => stormType(r.type) },
		{
			id: 'where',
			label: 'Over',
			value: (r) => r.systems.map((id) => sysName(id) ?? '?').join(', ')
		},
		{
			id: 'next',
			label: 'Next',
			value: (r) => (r.path[0] === undefined ? null : sysName(r.path[0]))
		},
		{ id: 'days', label: 'In (days)', value: (r) => r.daysToNext },
		{ id: 'us', label: 'Over us', value: (r) => (r.affectsUs ? 'yes' : '') }
	];
</script>

{#snippet empireCell(r: EmpireRow)}
	<span
		class="mr-1 inline-block h-2.5 w-2.5 rounded-sm border"
		style:background={r.fill.color}
		style:border-color={r.outline?.color}
		style:border-width={r.outline ? '2px' : undefined}
	></span>{r.name}
	{@const g = govOf(r.key)}
	{#if g}<span
			class="ml-1 rounded bg-gray-100 px-1 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-300"
			title="authority{g.stale ? `, unverified since ${g.asOf}` : ''}"
		>
			{g.value.authority ? nameOf(data.country?.names ?? {}, g.value.authority) : '?'}
		</span>{#each sortEthics(g.value.ethics, data.country?.axes ?? {}) as e (e)}<span class="ml-1">
				<EthicChip
					ethic={e}
					name={nameOf(data.country?.names ?? {}, e)}
					axes={data.country?.axes ?? {}}
					stale={g.stale}
					short
					explanation={data.country?.explain[`ethic:${e}`]}
				/>
			</span>{/each}{/if}
{/snippet}

{#snippet readingCell(r: EmpireRow, id: string)}
	{@const x = reading(id as ModeId, r)}
	{#if x?.since}<span
			class="cursor-help underline decoration-dotted"
			title="unverified since {x.since}"
		>
			{x.text}
		</span>{:else}{x?.text ?? '–'}{/if}
{/snippet}

{#snippet tableOf(t: string)}
	{#if t === 'empires'}
		<Panel title="Empires" note="Each empire as the territory modes on colour it.">
			{#if !data.country?.modes}
				<p class="text-sm text-amber-600">
					No diplomacy read yet: every empire shows grey until the next save.
				</p>
			{/if}
			<SortTable rows={empireRows} columns={empireColumns} key={(r) => r.key} />
		</Panel>
	{:else if t === 'claims'}
		<Panel title="Claims" note="Systems we claim, and our systems others claim.">
			{#if claimRows.length}
				<SortTable
					rows={claimRows}
					columns={claimColumns}
					key={(r) => r.id}
					link={(r) => r.systemId}
					bind:hovered
					bind:selected
				/>
			{:else}<p class="text-sm text-gray-500">No claims.</p>{/if}
		</Panel>
	{:else if t === 'storms'}
		<Panel title="Storms" note={MAPS_MODES.storms.note}>
			{#if !data.storms}
				<p class="text-sm text-gray-500">No storms read yet: the next save brings them.</p>
			{:else if data.storms.list.length}
				<SortTable
					rows={data.storms.list}
					columns={stormColumns}
					key={(r) => r.id}
					link={(r) => r.systems[0] ?? r.path[0]}
					bind:hovered
					bind:selected
				/>
			{:else}<p class="text-sm text-gray-500">No storm in the galaxy at {data.storms.date}.</p>{/if}
		</Panel>
	{:else if t === 'found'}
		<FoundTable
			{markers}
			date={data.latest.date}
			systemName={sysName}
			bind:showDone
			bind:hovered
			bind:selected
		/>
	{/if}
{/snippet}

{#snippet beside()}
	{#if tables.length > 1}
		<div
			class="mb-2 flex flex-wrap gap-1 border-b border-gray-200 text-sm dark:border-gray-800"
			role="tablist"
		>
			{#each tables as t (t)}
				<button
					role="tab"
					aria-selected={t === table}
					class="rounded-t border-b-2 px-2 py-0.5 {t === table
						? 'border-blue-500 font-semibold'
						: 'border-transparent text-gray-500 hover:text-current'}"
					onclick={() => pick(t)}
				>
					{TABLE_LABELS[t]}
				</button>
			{/each}
		</div>
	{/if}
	{#if table}{@render tableOf(table)}{/if}
{/snippet}

<header class="mb-4 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">Maps</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>

{#if !data.seenAt}
	<p class="mb-4 text-sm text-amber-600">No galaxy read yet; it fills after the next save.</p>
{/if}

<div class="flex flex-col gap-6">
	<Panel
		title="Maps"
		note="Several map modes on one map. Two that colour the same thing share it: the first switched on fills, the second draws the outline (a territory's border, a ring around a star) — ⇄ swaps them. Marks and lines on top combine freely."
	>
		<GalaxyMap
			systems={data.systems}
			{territories}
			fill={stars.fill}
			ring={stars.ring}
			{titles}
			focus={[{ label: 'markers', points: drawn.flatMap((m) => byId.get(m.systemId) ?? []) }]}
			heightKey="maps-map-height"
			label="Galaxy map, several modes"
			bind:hovered
			bind:selected
			bind:width
			beside={tables.length ? beside : undefined}
		>
			{#snippet controls()}
				<div class="flex flex-col gap-1 text-sm {saving ? 'opacity-60' : ''}">
					{#each GROUPS as g (g.channel)}
						{@const modes = MODE_IDS.filter((m) => MAPS_MODES[m].channel === g.channel)}
						<div class="flex flex-wrap items-center gap-1">
							<span class="w-20 text-gray-500">{g.title}</span>
							{#each modes as m (m)}
								{@const r = role(view.on, m)}
								{@const why = blocked(view.on, m)}
								<button
									class="rounded border px-2 py-0.5 disabled:opacity-40 {view.on.includes(m)
										? 'border-blue-500 bg-blue-50 dark:bg-blue-950'
										: 'border-gray-300 dark:border-gray-700'}"
									aria-pressed={view.on.includes(m)}
									disabled={!!why}
									title={why ?? MAPS_MODES[m].note}
									onclick={() => flip(m)}
								>
									{MAPS_MODES[m].label}{#if r}<span class="ml-1 text-[10px] text-gray-500">
											{r === 'fill' ? 'fill' : g.second}
										</span>{/if}
								</button>
							{/each}
							{#if inChannel(view.on, g.channel).length === 2}
								<button
									class="rounded border border-gray-300 px-1 dark:border-gray-700"
									title="swap fill and {g.second}"
									onclick={() => swapIn(g.channel)}
								>
									⇄
								</button>
							{/if}
						</div>
					{/each}
					{#if view.on.includes('found')}
						<div class="flex flex-wrap gap-x-3 gap-y-1 pl-21">
							{#each MAP_LAYERS.filter((l) => l !== 'borders') as l (l)}
								<label class="flex items-center gap-1">
									<input
										type="checkbox"
										checked={!view.hidden.includes(l)}
										onchange={() => flipLayer(l)}
									/>
									<span style:color={LAYER_INFO[l].color}>{LAYER_INFO[l].symbol}</span>
									{LAYER_INFO[l].label}
								</label>
							{/each}
						</div>
					{/if}
					{#each view.on.filter((m) => m !== 'empire') as m (m)}
						<p class="text-gray-500">
							<b>
								{MAPS_MODES[m].label}
							</b>{#if role(view.on, m)}{` (${role(view.on, m) === 'fill' ? 'fill' : MAPS_MODES[m].channel === 'system' ? 'ring' : 'outline'})`}{/if}:
							{MAPS_MODES[m].note}
						</p>
					{/each}
				</div>
			{/snippet}
			{#snippet layer(at)}
				{#if data.found}<FoundMarks markers={drawn} systems={byId} {at} />{/if}
			{/snippet}
		</GalaxyMap>
	</Panel>

	{#if width !== 'side' && tables.length}{@render beside()}{/if}
</div>
