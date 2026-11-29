<script lang="ts">
	import { pretty } from '../format.ts';
	import QueueList from '../QueueList.svelte';
	import ResourceChips from '../ResourceChips.svelte';
	import SortTable from '../SortTable.svelte';
	import type { Column } from '../sort.ts';
	import type { LogisticShip, Resources, Station } from '../types.ts';
	import Panel from './Panel.svelte';

	// Our starbases. A nomad's split in three: arkships, waystations — each with what it collects a
	// month (≈, the roaming tab's reading), its wayline and the Logistics Hub collecting that line —
	// and the logistic ships under way with their cargo. Other starbases as one table.
	type Waystations = {
		stations: {
			systemId: number;
			collects: Resources;
			worth: number;
			hub: boolean;
			line: number;
		}[];
		waylines: { built: number; hub: string | null }[];
	};
	let {
		stations,
		date,
		waystations = null,
		logistics = []
	}: {
		stations: Station[];
		date: string;
		waystations?: Waystations | null;
		logistics?: LogisticShip[];
	} = $props();

	const isWaystation = (s: Station) => s.level.startsWith('waystation');
	const nomad = $derived(waystations !== null);
	const arks = $derived(stations.filter((s) => s.arkship));
	const ways = $derived(stations.filter(isWaystation));
	const others = $derived(
		nomad ? stations.filter((s) => !s.arkship && !isWaystation(s)) : stations
	);
	const wayOf = (s: Station) => waystations?.stations.find((w) => w.systemId === s.systemId);
	// a wayline by its 1-based number; a station alone on one is on none
	const lineOf = (s: Station) => {
		const w = wayOf(s);
		if (!w || w.line < 0) return null;
		const l = waystations!.waylines[w.line];
		return { n: w.line + 1, built: l.built, hub: l.hub };
	};

	const columns: Column<Station>[] = [
		{ id: 'system', label: 'System', value: (s) => s.system },
		{ id: 'level', label: 'Level', value: (s) => pretty(s.level) },
		{ id: 'modules', label: 'Modules', value: (s) => s.modules.map(pretty).join(', ') || null },
		{
			id: 'buildings',
			label: 'Buildings',
			value: (s) => s.buildings.map(pretty).join(', ') || null
		},
		{ id: 'queue', label: 'Queue', value: (s) => s.queue.length, cell: queue }
	];
	const wayColumns: Column<Station>[] = [
		{ id: 'system', label: 'System', value: (s) => s.system, cell: wayName },
		{
			id: 'line',
			label: 'Wayline',
			value: (s) => lineOf(s)?.n ?? null,
			cell: lineCell,
			title: 'waystations in neighbouring systems form a wayline; ◉ its Logistics Hub'
		},
		{ id: 'level', label: 'Tier', value: (s) => pretty(s.level.replace(/^waystation_/, '')) },
		{ id: 'modules', label: 'Modules', value: (s) => s.modules.map(pretty).join(', ') || null },
		{
			id: 'collects',
			label: '≈ Collects a month',
			value: (s) => wayOf(s)?.worth ?? null,
			cell: collectsCell,
			desc: true,
			title:
				'what its modules collect a month: its system’s deposits × the tier, the flat additions on top (≈, the game’s figure is not in the save); sorted by its worth in trade'
		},
		{
			id: 'stock',
			label: 'Holds',
			value: (s) => Object.values(s.stockpile ?? {}).reduce((t, v) => t + v, 0) || null,
			cell: stockCell,
			desc: true
		},
		{
			id: 'fill',
			label: 'Full',
			value: (s) => s.fill ?? null,
			cell: fillCell,
			right: true,
			desc: true
		}
	];
	const shipColumns: Column<LogisticShip>[] = [
		{ id: 'name', label: 'Logistic ship', value: (l) => l.name },
		{ id: 'where', label: 'Where', value: (l) => l.route.at || null, cell: whereCell },
		{
			id: 'cargo',
			label: 'Cargo',
			value: (l) => Object.values(l.cargo).reduce((t, v) => t + v, 0) || null,
			cell: cargoCell,
			desc: true
		},
		{
			id: 'fill',
			label: 'Full',
			value: (l) => l.fill,
			cell: shipFill,
			right: true,
			desc: true
		}
	];
	const moving = $derived(logistics.filter((l) => Object.keys(l.cargo).length || l.route.moving));
</script>

{#snippet queue(s: Station)}<QueueList queue={s.queue} slots={s.slots} {date} />{/snippet}
{#snippet wayName(s: Station)}{s.system}{#if wayOf(s)?.hub}<span
			class="ml-1 text-sky-700 dark:text-sky-400"
			title="Logistics Hub: collects its whole wayline here"
		>
			◉
		</span>{/if}{/snippet}
{#snippet lineCell(s: Station)}{@const l = lineOf(s)}{#if l && l.built > 1}<span
			title={l.hub ? `collected centrally at ${l.hub}` : 'connected; no Logistics Hub'}
		>
			{`#${l.n} · ${l.built} stations${l.hub ? `, hub ${l.hub}` : ''}`}
		</span>{:else}<span class="text-gray-500">alone</span>{/if}{/snippet}
{#snippet collectsCell(s: Station)}{#if wayOf(s)}<ResourceChips
			flows={wayOf(s)!.collects}
		/>{:else}<span class="text-gray-500">?</span>{/if}{/snippet}
{#snippet stockCell(s: Station)}<ResourceChips flows={s.stockpile ?? {}} />{/snippet}
{#snippet fillCell(s: Station)}{#if s.fill != null}<span
			class={s.fill > 0.8 ? 'text-amber-600' : ''}
			title="how full its stockpile is (the game's monthly value){s.collecting
				? '; a logistic ship is collecting it'
				: ''}"
		>
			{`${Math.round(s.fill * 100)} %${s.collecting ? ' ⇢' : ''}`}
		</span>{/if}{/snippet}
{#snippet whereCell(l: LogisticShip)}{l.route.at ||
		'between systems'}{#if l.route.moving && l.route.stops.length}<span class="text-gray-500">
			{` → ${l.route.stops[l.route.stops.length - 1].system}`}
		</span>{/if}{/snippet}
{#snippet cargoCell(l: LogisticShip)}<ResourceChips flows={l.cargo} />{/snippet}
{#snippet shipFill(l: LogisticShip)}{`${Math.round(l.fill * 100)} %`}{/snippet}

<Panel title="Starbases">
	{#if nomad}
		<h3 class="mb-1 text-sm font-semibold">Arkships</h3>
		{#if arks.length}
			<SortTable rows={arks} {columns} key={(s) => s.id} sort={{ column: '', desc: false }} />
		{:else}<p class="text-sm">none</p>{/if}
		<h3 class="mt-3 mb-1 text-sm font-semibold">Waystations</h3>
		{#if ways.length}
			<SortTable
				rows={ways}
				columns={wayColumns}
				key={(s) => s.id}
				sort={{ column: 'line', desc: false }}
				rowClass={(s) => (s.collecting ? 'bg-sky-50 dark:bg-sky-950' : '')}
			/>
			<p class="mt-1 text-xs text-gray-500">
				⇢ / highlighted: a logistic ship is collecting it now.
			</p>
		{:else}<p class="text-sm">none</p>{/if}
		{#if moving.length}
			<h3 class="mt-3 mb-1 text-sm font-semibold">Logistic ships</h3>
			<SortTable
				rows={moving}
				columns={shipColumns}
				key={(l) => l.fleetId}
				sort={{ column: 'cargo', desc: true }}
			/>
		{/if}
		{#if others.length}
			<h3 class="mt-3 mb-1 text-sm font-semibold">Other starbases</h3>
			<SortTable rows={others} {columns} key={(s) => s.id} sort={{ column: '', desc: false }} />
		{/if}
	{:else if stations.length}
		<SortTable rows={stations} {columns} key={(s) => s.id} sort={{ column: '', desc: false }} />
	{:else}<p class="text-sm">none</p>{/if}
</Panel>
