<script lang="ts">
	import { LAYER_INFO, type MapMarker } from '../mapLayers.ts';
	import type { Point } from '../mapView.ts';

	// What was found, on a map (`GalaxyMap`'s `layer`): each marker's symbol right above its
	// system, several side by side; done ones faded, needless ones and those that only pay again
	// (#lib/mapLayers.ts) half so. The map tab's and the maps tab's.
	let {
		markers,
		systems,
		at
	}: {
		markers: (MapMarker & { id: number })[];
		systems: Map<number, Point>;
		at: (p: Point) => Point;
	} = $props();

	const bySystem = $derived(
		markers.reduce(
			(m, x) => m.set(x.systemId, [...(m.get(x.systemId) ?? []), x]),
			new Map<number, typeof markers>()
		)
	);
</script>

{#each [...bySystem] as [id, list] (id)}
	{@const s = systems.get(id)}
	{#if s}
		{@const p = at(s)}
		{#each list as m, i (m.id)}
			<text
				class="pointer-events-none text-[13px] font-bold"
				x={p.x + 6 + i * 11}
				y={p.y - 5}
				opacity={m.done ? 0.4 : m.needless || m.again ? 0.55 : 1}
				fill={LAYER_INFO[m.layer].color}
			>
				{LAYER_INFO[m.layer].symbol}
			</text>
		{/each}
	{/if}
{/each}
