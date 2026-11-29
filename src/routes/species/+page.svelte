<script lang="ts">
	import ChoiceEvent from '#lib/ChoiceEvent.svelte';
	import Effects from '#lib/Effects.svelte';
	import { pretty } from '#lib/format.ts';
	import InfoPopup from '#lib/InfoPopup.svelte';
	import { followGame } from '#lib/live.ts';
	import Panel from '#lib/panels/Panel.svelte';
	import WhatIfLine from '#lib/WhatIfLine.svelte';

	let { data } = $props();
	followGame(() => data.isHead);

	// every habitability preference: `trait_pc_arid_preference`, `trait_cold_planet_preference`,
	// a machine's `trait_machine_pc_*` and a robot's `trait_auto_*` (4.5.2)
	const isClimate = (trait: string) => /_preference(_terraforming)?$/.test(trait);
</script>

<header class="mb-4 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">Species</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>

<div class="flex flex-col gap-6">
	{#each data.species as s (s.id)}
		<Panel title={s.name}>
			<p class="mb-1 text-sm text-gray-500">
				{s.className} · {Math.round(s.pops).toLocaleString('en')} pops{s.budget
					? ` · traits ${s.budget.points} / ${s.budget.maxPoints} points, ${s.budget.picks} / ${s.budget.maxPicks} picks`
					: ''}
			</p>
			<!-- the climate preference lists every planet class: a row of its own; the other traits
			     side by side, as many as the width allows, more picks wrapping into more rows -->
			<div class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-x-4 gap-y-1.5 text-sm">
				{#each [...s.traits].sort((a, b) => Number(isClimate(b)) - Number(isClimate(a))) as t (t)}
					<div class={['min-w-0', isClimate(t) && 'col-span-full']}>
						<b>
							<InfoPopup explanation={data.explain[`trait:${t}`]}>
								{data.explain[`trait:${t}`]?.title ?? pretty(t.replace(/^trait_/, ''))}
							</InfoPopup>
						</b>
						<div><Effects explanation={data.explain[`trait:${t}`]} /></div>
					</div>
				{/each}
			</div>
			{#if s.rights.length}
				<table class="mt-2 text-left text-sm">
					<tbody>
						{#each s.rights as r (r.kind)}
							<tr class="align-top">
								<th class="pr-3 font-normal whitespace-nowrap text-gray-500">{r.label}</th>
								<td>
									{#each r.options as o, i (o.key)}{i ? ' · ' : ''}<span
											class={o.selected
												? 'font-semibold'
												: o.allowed === false
													? 'text-gray-500 line-through'
													: 'text-gray-500'}
										>
											<InfoPopup explanation={data.explain[`right:${o.key}`]}>{o.name}</InfoPopup>
										</span>{/each}
									{#each r.options.filter((o) => s.whatIfs[`right:${o.key}`]) as o (o.key)}<div>
											<WhatIfLine what={s.whatIfs[`right:${o.key}`]} label={o.name} />
										</div>{/each}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</Panel>
	{:else}<p class="text-sm text-gray-500">No species read yet.</p>{/each}
	{#if data.choices.length}
		<Panel
			title="Choices that change a species"
			collapse="species-choices"
			note="Events whose options add, remove or draw a species trait, from the game files (with your mods). Each shows its options read against your empire: what it cannot get is greyed."
		>
			<div class="flex flex-col gap-3">
				{#each [...data.choices].sort((a, b) => Number(b.open) - Number(a.open)) as c (c.id)}
					<ChoiceEvent event={c} spoilers={data.eventSpoilers} variants={c.variants} />
				{/each}
			</div>
		</Panel>
	{/if}
</div>
