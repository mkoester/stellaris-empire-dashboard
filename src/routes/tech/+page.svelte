<script lang="ts">
	import AddGoal from '#lib/planner/AddGoal.svelte';
	import SortTable from '#lib/SortTable.svelte';
	import type { Column } from '#lib/sort.ts';
	import { colorOf, progressColor } from '#lib/colors.ts';
	import InfoPopup from '#lib/InfoPopup.svelte';
	import WhatIfLine from '#lib/WhatIfLine.svelte';
	import { followGame } from '#lib/live.ts';
	import Panel from '#lib/panels/Panel.svelte';
	import ResearchBonuses from '#lib/panels/ResearchBonuses.svelte';
	import ResearchTiers from '#lib/panels/ResearchTiers.svelte';
	import TechTree from '#lib/TechTree.svelte';
	import { AREAS } from '#lib/techTiers.ts';

	let { data } = $props();
	followGame(() => data.isHead);
	type Offer = (typeof data.offers)[number];
	const offerColumns: Column<Offer>[] = [
		{ id: 'when', label: 'Seen', value: (o) => o.from, cell: offerWhen },
		{ id: 'area', label: 'Field', value: (o) => o.area, cell: offerArea },
		{
			id: 'cards',
			label: 'Cards',
			value: (o) => o.cards.find((t) => t.key === o.picked)?.name ?? null,
			cell: offerCards
		}
	];
</script>

{#snippet offerWhen(o: Offer)}<span class="whitespace-nowrap text-gray-500 tabular-nums">
		{o.from}{o.to !== o.from ? ` – ${o.to}` : ''}
	</span>{/snippet}
{#snippet offerArea(o: Offer)}<span style:color={colorOf(`${o.area}_research`)}>
		{o.area}
	</span>{/snippet}
{#snippet offerCards(o: Offer)}{#each o.cards as t, i (t.key)}{i ? ' · ' : ''}<span
			class={o.picked === t.key ? 'font-semibold' : 'text-gray-500'}
		>
			<InfoPopup explanation={data.explain[`tech:${t.key}`]}>{t.name}</InfoPopup>
		</span>{/each}{/snippet}

{#snippet progressed(
	list: {
		key: string;
		name: string;
		area: string;
		points: number;
		cost: number | null;
		percent: number | null;
		onOffer: boolean;
		researching?: boolean;
	}[]
)}{#each list as k, i (k.key)}{i ? ' · ' : ''}<span style:color={colorOf(`${k.area}_research`)}>
			{k.researching ? '▶ ' : ''}<InfoPopup explanation={data.explain[`tech:${k.key}`]}>
				{k.name}
			</InfoPopup>
		</span>{#if k.percent !== null}<span
				class="tabular-nums"
				style:color={progressColor(k.percent)}
				title="{Math.round(k.points)} research points"
			>
				{` ${Math.floor(k.percent)} %`}
			</span>{:else}<span class="text-gray-500 tabular-nums">
				{` ${Math.round(k.points)}`}
			</span>{/if}<span class="text-gray-500">
			{k.onOffer && !k.researching ? ' · on offer' : ''}
		</span>{/each}{/snippet}

<header class="mb-4 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">Technology</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>

<div class="grid gap-8 lg:grid-cols-2">
	<Panel
		title="Researching"
		note="Costs as the game shows them: base cost × the technology slider × empire size × difficulty. The due date: the field's measured research speed × its monthly output. Stored research (from events, or while a field researches nothing) adds the field's base monthly output on top, unboosted by research speed, until it is gone. The game's own months remaining count it boosted, so they come out too soon while research is stored."
	>
		<table class="text-left text-sm">
			<tbody>
				{#each data.queues as q (q.area)}
					<tr class="border-b border-gray-100 dark:border-gray-900">
						<td class="p-1" style:color={colorOf(`${q.area}_research`)}>{q.area}</td>
						<td class="p-1">
							<InfoPopup explanation={data.explain[`tech:${q.key}`]}>{q.name}</InfoPopup>
						</td>
						<td class="p-1 text-gray-500">{q.tier !== null ? `T${q.tier}` : ''}</td>
						<td class="p-1 text-right tabular-nums">
							{Math.round(q.progress)}{q.cost ? ` / ${q.cost}` : ''}
						</td>
						<td class="p-1 text-gray-500">{q.due ? `due ${q.due.date}` : ''}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if data.stored.length}
			<p class="mt-2 text-sm">
				Stored:
				{#each data.stored as s, i (s.area)}{i ? ' · ' : ''}<span
						style:color={colorOf(`${s.area}_research`)}
					>
						{s.area}
					</span>
					{Math.round(s.points)}{s.months !== null
						? ` (≈ ${Math.round(s.months * 10) / 10} months, the base output a month on top)`
						: ''}{/each}
			</p>
		{/if}
		{#if data.permanent.length}
			<p class="mt-2 text-sm">
				Permanent research options <span class="text-gray-500">
					(stay on offer until researched)
				</span>:
				{@render progressed(data.permanent)}
			</p>
		{/if}
		{#if data.kept.length}
			<p class="mt-2 text-sm">
				Kept progress <span class="text-gray-500">
					(interrupted — it comes back with the tech, should a draw offer it again)
				</span>:
				{@render progressed(data.kept)}
			</p>
		{/if}
	</Panel>

	<Panel
		title={data.optionsDate ? `On offer · ${data.optionsDate}` : 'On offer'}
		note="The cards the game offers now, per field — as of the last save, or the 2nd of the month with the companion mod (0.13.0) — redrawn once the field's current tech is done. ▶ being researched, ★ a permanent option (stays until researched), progress where a tech has some — ↺ kept from switching away (it stays with the tech, but the card does not: the next draw may drop it).{data.permanentKnown
			? ''
			: ' Permanent options show from the next save on.'}{data.keptKnown
			? ''
			: ' Kept progress shows once the saves are read again.'}"
	>
		<table class="text-left text-sm">
			<tbody>
				{#each AREAS as area (area)}
					<tr class="align-top">
						<td class="p-1 pr-3" style:color={colorOf(`${area}_research`)}>{area}</td>
						<td class="p-1">
							{#each data.options[area] ?? [] as t, i (t.key)}{i ? ' · ' : ''}<span
									class={t.researching ? 'font-semibold' : ''}
								>
									{#if t.researching}▶
									{/if}{#if t.permanent}<span title="a permanent option: stays until researched">
											★
										</span>
									{/if}<InfoPopup explanation={data.explain[`tech:${t.key}`]}>{t.name}</InfoPopup>
								</span><span class="text-gray-500">
									{t.tier !== null ? ` T${t.tier}` : ''}{t.repeats
										? ` repeatable, ${t.repeats}`
										: ''}{t.kept ? ' ↺' : ''}{t.progress !== null
										? ` ${Math.round(t.progress)}${t.percent !== null ? ` (${Math.floor(t.percent)} %)` : ''}`
										: ''}
								</span>{#if !t.researching}<AddGoal
										kind="tech"
										target={{ tech: t.key }}
									/>{/if}{/each}
							{#each (data.options[area] ?? []).filter((t) => data.whatIfs?.[`tech:${t.key}`]) as t (t.key)}<div>
									<WhatIfLine what={data.whatIfs?.[`tech:${t.key}`]} label={t.name} />
								</div>{/each}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</Panel>

	<div class="lg:col-span-2">
		<Panel
			title="Tech tree"
			note="Every tech this empire can still get, per field: a column per step of prerequisites, never left of its tier; dashed lines are 'one of' prerequisites, ↖ one in another field, ★ rare, ⚠ dangerous. Hover a tech for + want / − want (what it needs follows by itself in the planner); click it for what it needs and leads to."
		>
			<TechTree
				tree={data.tree}
				researched={data.researched.map((t) => t.key)}
				researching={data.queues.map((q) => q.key)}
				onOffer={Object.values(data.options)
					.flat()
					.map((t) => t.key)}
				reach={data.reach}
			/>
		</Panel>
	</div>

	{#if data.bonuses}
		<div class="lg:col-span-2"><ResearchBonuses areas={data.bonuses} /></div>
	{/if}

	<ResearchTiers tiers={data.tiers} />

	<Panel title="Researched ({data.researched.length})">
		{#each AREAS as area (area)}
			<div class="mb-2 text-sm">
				<span style:color={colorOf(`${area}_research`)}>{area}:</span>
				{#each data.researched.filter((t) => t.area === area) as t, i (t.key)}{i
						? ' · '
						: ''}<InfoPopup explanation={data.explain[`tech:${t.key}`]}>{t.name}</InfoPopup>{/each}
			</div>
		{/each}
	</Panel>

	<Panel
		title="Offered over time"
		note="Each set of cards the saves showed per field, newest first, with the dates seen; bold: the one researched from it."
	>
		{#if data.offers.length}
			<SortTable
				rows={data.offers}
				columns={offerColumns}
				key={(o) => `${o.area}:${o.from}`}
				sort={{ column: '', desc: false }}
			/>
		{:else}<p class="text-sm text-gray-500">No offers recorded yet.</p>{/if}
	</Panel>
</div>
