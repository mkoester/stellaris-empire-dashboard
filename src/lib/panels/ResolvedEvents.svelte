<script lang="ts">
	import ChoiceEvent from '../ChoiceEvent.svelte';
	import type { ChoiceEventView } from '../types.ts';

	// The all tab's "Events resolved": each event window a save showed open, with the option chosen
	// in it (the save's choice history names a window by number only, so the event is known only for
	// one a save caught open), and how many other choices no save named (`resolvedEvents()`).
	type Row = ChoiceEventView & {
		instance: number;
		date: string;
		pick: { option: number; name: string | null; human: number } | null;
	};
	let {
		rows,
		unnamed,
		since,
		spoilers
	}: { rows: Row[]; unnamed: number; since: string | null; spoilers: boolean } = $props();

	const pickText = (p: NonNullable<Row['pick']>) =>
		p.name
			? `“${p.name}”`
			: p.option < 0
				? `no option (code ${p.option})`
				: `option ${p.option + 1}`;
	const pickTitle = (p: NonNullable<Row['pick']>) =>
		`the save's choice history: option index ${p.option}, human=${p.human}` +
		(p.human === 1
			? ' (chosen in the window)'
			: ' (not marked as a player’s click; meaning unconfirmed)');
</script>

<section>
	<h2 class="mb-2 text-xl font-semibold">Events resolved</h2>
	<p class="mb-2 max-w-3xl text-sm text-gray-500">
		Event windows a save caught open, and what was chosen. The game keeps which option was picked in
		each window, but names the event only while its window is open, so windows opened and closed
		between two saves stay unnamed.
	</p>
	<div class="flex flex-col gap-3">
		{#each rows as r (r.instance)}
			<div>
				<div class="text-sm">
					<span class="text-gray-500 tabular-nums">{r.date}</span>
					{#if r.pick}<span class="ml-2" title={pickTitle(r.pick)}>
							chose <b>{pickText(r.pick)}</b>
						</span>{:else}<span class="ml-2 text-amber-600">
							not answered in any save read yet
						</span>{/if}
				</div>
				<ChoiceEvent event={r} {spoilers} />
			</div>
		{:else}<p class="text-sm text-gray-500">No save has caught an event window open yet.</p>{/each}
	</div>
	{#if since}<p class="mt-2 text-sm text-gray-500">
			{`${unnamed} more choice${unnamed === 1 ? '' : 's'} since ${since} in windows no save caught open.`}
		</p>{/if}
</section>
