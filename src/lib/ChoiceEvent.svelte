<script lang="ts">
	import Outcome from './Outcome.svelte';
	import type { ChoiceEventView } from './types.ts';

	// One choice event: its title, what the save names in it (the species it is about, the empire
	// asking), and what its options do — the tree, behind the `eventSpoilers` switch (`tree` null:
	// switched off, or the data DB has no row for it). `variants`: how many the game has of it.
	let {
		event,
		spoilers,
		variants = 1
	}: { event: ChoiceEventView; spoilers: boolean; variants?: number } = $props();
	const named = $derived(event.targets.filter((t) => t.label));
</script>

<div class="text-sm">
	<b>{event.title}</b>
	{#if event.open}<span
			class="ml-1 rounded bg-green-600/15 px-1 text-[11px] text-green-700"
			title="this event's window is open in the latest save"
		>
			open now
		</span>{/if}
	<span class="ml-1 text-gray-400" title="the game's id of this event">
		{event.id}{variants > 1 ? ` (+${variants - 1} variants)` : ''}
	</span>
	{#if named.length}<div class="text-gray-500">
			{#each named as t, i (t.name)}{i ? ' · ' : ''}<span title={`${t.type} ${t.name}`}>
					{t.label}
				</span>{/each}
		</div>{/if}
	<div>
		{#if event.tree}<Outcome tree={event.tree} />{:else if spoilers}<span class="text-gray-500">
				No outcome data for this event (an older data DB, or an event with one option).
			</span>{:else}<span class="text-gray-500">
				What its options do: switch on “Show what an event’s options do” in ⚙.
			</span>{/if}
	</div>
</div>
