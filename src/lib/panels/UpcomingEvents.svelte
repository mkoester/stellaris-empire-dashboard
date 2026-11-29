<script lang="ts">
	import ChoiceEvent from '../ChoiceEvent.svelte';
	import type { ChoiceEventView } from '../types.ts';

	// The all tab's last panel, a cheat: the events the save has scheduled for our empire and its
	// planets, soonest first, each with what it will do (`upcomingEvents()`). The game shows an
	// event only when it fires; the save holds it, and its targets, from the moment it was scheduled.
	type Row = ChoiceEventView & { days: number; date: string; planet: string | null };
	let { rows }: { rows: Row[] } = $props();
</script>

<section>
	<h2 class="mb-2 text-xl font-semibold">
		Upcoming events <span class="text-sm font-normal text-gray-500">(cheat)</span>
	</h2>
	<p class="mb-2 max-w-3xl text-sm text-gray-500">
		What the latest save has scheduled for your empire and its planets. A hidden event opens no
		window: what it does happens by itself.
	</p>
	<div class="flex flex-col gap-3">
		{#each rows as r, i (i)}
			<div>
				<div class="text-sm">
					<span class="tabular-nums">{r.date}</span>
					<span class="ml-1 text-gray-500">
						{`in ${r.days} days${r.planet ? ` · on ${r.planet}` : ''}`}
					</span>
					{#if r.hidden}<span class="ml-1 text-gray-500" title="hide_window: no window opens">
							hidden
						</span>{/if}
				</div>
				<ChoiceEvent event={r} spoilers={true} />
			</div>
		{:else}<p class="text-sm text-gray-500">Nothing scheduled in the latest save.</p>{/each}
	</div>
</section>
