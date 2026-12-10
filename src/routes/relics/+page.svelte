<script lang="ts">
	import InfoPopup from '#lib/InfoPopup.svelte';
	import { followGame } from '#lib/live.ts';
	import Panel from '#lib/panels/Panel.svelte';
	import RelicsNav from '#lib/RelicsNav.svelte';

	let { data } = $props();
	followGame(() => data.isHead);
</script>

<header class="mb-2 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">Relics</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>
<RelicsNav />

<Panel title="Relics held">
	{#if !data.known}
		<p class="text-sm text-gray-500">Not read from this save yet: the next autosave brings it.</p>
	{:else if data.relics.length}
		<p class="mb-2 text-sm">
			{#if data.triumph}
				<span class="text-gray-500">
					Triumph cooling down: {data.triumph.days} days, until {data.triumph.until}.
				</span>
			{:else}
				<span class="text-green-700 dark:text-green-400">A triumph can be activated now.</span>
			{/if}
		</p>
		<ul class="space-y-1 text-sm">
			{#each data.relics as r (r.key)}
				<li>
					<InfoPopup ref={`relic:${r.key}`}><span class="font-semibold">{r.name}</span></InfoPopup>
					{#if r.last}<span class="text-gray-500"> · last triumph</span>{/if}
					{#if r.newest}<span class="text-gray-500"> · newest</span>{/if}
				</li>
			{/each}
		</ul>
		<p class="mt-2 text-xs text-gray-500">Hover a relic for its passive effects and its triumph.</p>
	{:else}
		<p class="text-sm text-gray-500">No relic held yet.</p>
	{/if}
</Panel>
