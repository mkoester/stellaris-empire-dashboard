<script lang="ts">
	import ResourceChips from '../ResourceChips.svelte';
	import SortTable from '../SortTable.svelte';
	import type { Column } from '../sort.ts';
	import type { Resources, Station } from '../types.ts';
	import Panel from './Panel.svelte';

	// A nomad's waylines in one table (the `all` tab, between Starbases and Shipyards): per line its
	// waystations, its Logistics Hub, what its stations collect a month (≈, the Starbases panel's
	// figures summed), what they hold and how full. With a hub the game measures the whole line at
	// the hub (`waystation_collection_fill`, nomads.9035): its fill is the line's; without one, the
	// fullest station's.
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
	let { waystations, stations }: { waystations: Waystations; stations: Station[] } = $props();

	const sum = (xs: Resources[]): Resources => {
		const out: Resources = {};
		for (const x of xs) for (const [k, v] of Object.entries(x)) out[k] = (out[k] ?? 0) + (v ?? 0);
		return out;
	};
	type Row = {
		n: number;
		systems: number;
		hub: string | null;
		collects: Resources;
		worth: number;
		holds: Resources;
		fill: number | null;
		collecting: number; // its stations a logistic ship is collecting now
	};
	const rows: Row[] = $derived(
		waystations.waylines.map((l, i) => {
			const on = waystations.stations.filter((w) => w.line === i);
			const st = on.flatMap((w) => stations.filter((s) => s.systemId === w.systemId));
			const hubStation = st.find((s) => on.find((w) => w.systemId === s.systemId)?.hub);
			const fills = st.flatMap((s) => (s.fill == null ? [] : [s.fill]));
			return {
				n: i + 1,
				systems: l.built,
				hub: l.hub,
				collects: sum(on.map((w) => w.collects)),
				worth: on.reduce((t, w) => t + w.worth, 0),
				holds: sum(st.map((s) => s.stockpile ?? {})),
				fill: hubStation ? (hubStation.fill ?? null) : fills.length ? Math.max(...fills) : null,
				collecting: st.filter((s) => s.collecting).length
			};
		})
	);
	const total = (r: Resources) => Object.values(r).reduce((t, v) => t + v, 0) || null;
	const columns: Column<Row>[] = [
		{ id: 'n', label: 'Wayline', value: (r) => r.n, cell: lineCell },
		{ id: 'systems', label: '# Systems', value: (r) => r.systems, right: true, desc: true },
		{ id: 'hub', label: 'Logistics Hub', value: (r) => r.hub },
		{
			id: 'collects',
			label: '≈ Collects a month',
			value: (r) => r.worth || null,
			cell: collectsCell,
			desc: true,
			title:
				'what its waystations’ modules collect a month, summed (≈, the game’s figure is not in the save); sorted by its worth in trade'
		},
		{ id: 'holds', label: 'Holds', value: (r) => total(r.holds), cell: holdsCell, desc: true },
		{
			id: 'fill',
			label: 'Full',
			value: (r) => r.fill,
			cell: fillCell,
			right: true,
			desc: true,
			title:
				'with a Logistics Hub the whole line’s, as the game measures it there; else its fullest station’s'
		}
	];
</script>

{#snippet lineCell(r: Row)}#{r.n}{/snippet}
{#snippet collectsCell(r: Row)}<ResourceChips flows={r.collects} />{/snippet}
{#snippet holdsCell(r: Row)}<ResourceChips flows={r.holds} />{/snippet}
{#snippet fillCell(r: Row)}{#if r.fill !== null}<span
			class={r.fill > 0.8 ? 'text-amber-600' : ''}
			title={r.collecting
				? `a logistic ship is collecting ${r.collecting} of its stations`
				: undefined}
		>
			{`${Math.round(r.fill * 100)} %${r.collecting ? ' ⇢' : ''}`}
		</span>{/if}{/snippet}

<Panel title="Waylines">
	{#if rows.length}
		<SortTable
			{rows}
			{columns}
			key={(r) => r.n}
			sort={{ column: 'systems', desc: true }}
			rowClass={(r) => (r.collecting ? 'bg-sky-50 dark:bg-sky-950' : '')}
		/>
	{:else}<p class="text-sm">none</p>{/if}
</Panel>
