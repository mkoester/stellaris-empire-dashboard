<script lang="ts">
	import Panel from '../panels/Panel.svelte';
	import SortTable from '../SortTable.svelte';
	import { LAYER_INFO, type MapMarker } from '../mapLayers.ts';
	import { monthStarts } from '../series.ts';
	import type { Column } from '../sort.ts';

	// What was found on the map (`#lib/server/maps/galaxy.ts` `foundMarkers`): what is still to do,
	// and below, folded, what is done — the map tab's and the maps tab's table. Hover or click a row
	// to find it on the map.
	type Marker = MapMarker & { id: number };
	let {
		markers,
		date,
		systemName,
		showDone = $bindable(false),
		hovered = $bindable(null),
		selected = $bindable(null)
	}: {
		markers: Marker[];
		/** the latest save's: how old each find is */
		date: string;
		systemName: (id: number) => string | null;
		showDone?: boolean;
		hovered?: number | null;
		selected?: number | null;
	} = $props();

	const open = $derived(markers.filter((m) => !m.done));
	const done = $derived(markers.filter((m) => m.done));

	const columns: Column<Marker>[] = $derived([
		{ id: 'layer', label: 'What', value: (r) => LAYER_INFO[r.layer].label, cell: what },
		{ id: 'label', label: 'Name', value: (r) => r.label, cell: name },
		{ id: 'system', label: 'System', value: (r) => systemName(r.systemId) },
		{ id: 'detail', label: 'Detail', value: (r) => r.detail },
		{
			id: 'difficulty',
			label: 'Difficulty',
			value: (r) => r.difficulty ?? null,
			title: 'first contacts and dig sites as the save holds it; anomalies their level'
		},
		{
			id: 'seen',
			label: 'Seen',
			value: (r) => r.seen?.date ?? null,
			cell: seen,
			title:
				'when the saves first show it — a first contact its own date, a bypass or megastructure the first visit of its system; ≤ at the history’s first save (then or earlier)'
		},
		{
			id: 'age',
			label: 'Age',
			value: (r) => (r.seen ? monthStarts(r.seen.date, date) : null),
			cell: age,
			title: 'months since it was first seen'
		},
		{
			id: 'ongoing',
			label: 'Ongoing',
			value: (r) => (r.ongoing === undefined || r.ongoing === null ? null : r.ongoing ? 1 : 0),
			cell: ongoing,
			title: 'an envoy on the contact, an excavation running; – where the save does not tell'
		},
		{ id: 'progress', label: 'Progress', value: (r) => r.progress ?? null }
	]);
	const doneColumns: Column<Marker>[] = $derived([
		...columns.filter((c) => c.id !== 'ongoing' && c.id !== 'age'),
		{
			id: 'doneAt',
			label: 'Done',
			value: (r) => r.doneAt ?? null,
			title:
				'the first save showing it done: gone from the save, a contact finished, a target counted; – where the history does not tell (a claimed ruin, a popup its structure’s row stands for)'
		}
	]);
</script>

{#snippet seen(r: Marker)}{#if r.seen}{r.seen.by ? '≤ ' : ''}{r.seen.date}{/if}{/snippet}
{#snippet age(r: Marker)}{#if r.seen}{r.seen.by ? '≥ ' : ''}{monthStarts(r.seen.date, date)} mo{/if}{/snippet}
{#snippet ongoing(r: Marker)}{r.ongoing ? '✓' : r.ongoing === false ? 'waiting' : '–'}{/snippet}
{#snippet name(r: Marker)}{#if r.tip}<span
			class="cursor-help underline decoration-dotted"
			title={r.tip}
		>
			{r.label}
		</span>{:else}{r.label}{/if}{/snippet}
{#snippet what(r: Marker)}
	<span style:color={LAYER_INFO[r.layer].color}>{LAYER_INFO[r.layer].symbol}</span>
	{LAYER_INFO[r.layer].label}
{/snippet}

<Panel
	title="Found"
	note="What is still to do. Hover or click a row to find it on the map; what is done moves below."
>
	{#if open.length}
		<SortTable
			rows={open}
			{columns}
			key={(r) => r.id}
			link={(r) => r.systemId}
			bind:hovered
			bind:selected
		/>
	{:else}<p class="text-sm text-gray-500">Nothing open in the layers shown.</p>{/if}
</Panel>

<details bind:open={showDone}>
	<summary class="cursor-pointer text-xl font-semibold">
		Found &amp; done <span class="text-base font-normal text-gray-500">{done.length}</span>
	</summary>
	<p class="my-2 text-sm text-gray-500">
		Resolved anomalies, excavated dig sites, finished first contacts and the stations of empires
		met, finished special projects, counted Wanderlust targets, claimed ruins, and entry popups
		whose structure has its own row. Shown on the map (faded) while this is open.
	</p>
	{#if done.length}
		<SortTable
			rows={done}
			columns={doneColumns}
			key={(r) => r.id}
			link={(r) => r.systemId}
			bind:hovered
			bind:selected
		/>
	{:else}<p class="text-sm text-gray-500">Nothing done yet in the layers shown.</p>{/if}
</details>
