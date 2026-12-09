<script lang="ts">
	import { onMount } from 'svelte';
	import { keep, recall } from '#lib/browserStore.ts';
	import Chart from '#lib/Chart.svelte';
	import { followGame } from '#lib/live.ts';
	import Panel from '#lib/panels/Panel.svelte';
	import type { DeedRow, PactOptions, PatronCard } from '#lib/shroud.ts';
	import SortTable from '#lib/SortTable.svelte';

	let { data } = $props();

	// the compass's path through the Shroud: a gimmick, off until switched on, remembered here
	let showPath = $state(false);
	onMount(() => (showPath = recall('shroud-path') === '1'));
	const rememberPath = () => keep('shroud-path', showPath ? '1' : '0');

	// a pact calling's hint (`shroudHints`): whom a first pact would count with, who of them would
	// sign now (the pacts tab's rules, ≈) and what stands in the way of the others
	const pactTitle = (o: PactOptions) => {
		const all = o.candidates ?? [];
		const now = all.filter((x) => !x.why.length).map((x) => x.name);
		const later = all.filter((x) => x.why.length).map((x) => `${x.name}: ${x.why.join('; ')}`);
		return [
			now.length ? `Could sign now (≈): ${now.join(', ')}` : 'No one would sign now (≈).',
			...(later.length ? ['', 'Not yet:', ...later] : []),
			'',
			'Only a first pact with an empire counts: those you never had it with and do not hold now.',
			...(o.federation
				? [`${o.federation} federation member(s) already have it through the federation.`]
				: []),
			...(o.never
				? [`${o.never} more never sign it (Inward Perfection, purifiers and the like).`]
				: [])
		].join('\n');
	};
	followGame(() => data.isHead);

	// the Shroud plane as a compass: radius 1 → R px, y up as in the game's screen (the Composer
	// of Strands at (0, −1) sits at the bottom)
	const R = 110;
	const at = (p: { x: number; y: number }) => ({ cx: R + 10 + p.x * R, cy: R + 10 - p.y * R });
	const fmt = (v: number) => (Math.abs(v) < 1 ? v.toFixed(1) : String(Math.round(v)));
</script>

{#snippet deedName(d: DeedRow)}<span
		class="cursor-help underline decoration-dotted underline-offset-2"
		title={d.title}
	>
		{d.name}
	</span>{/snippet}
{#snippet weightUp(d: DeedRow)}<span class="text-green-600">
		{d.weight > 0 ? '+' : ''}{fmt(d.weight)}
	</span>{/snippet}
{#snippet weightDown(d: DeedRow)}<span class="text-red-600">
		{d.weight > 0 ? '+' : ''}{fmt(d.weight)}
	</span>{/snippet}
{#snippet deeds(rows: DeedRow[], tone: string)}
	<div class="text-sm">
		<SortTable
			{rows}
			columns={[
				{ id: 'name', label: 'Deed', value: (d) => d.name, cell: deedName },
				{
					id: 'weight',
					label: 'Weight',
					value: (d) => d.weight,
					cell: tone === 'text-red-600' ? weightDown : weightUp,
					right: true
				}
			]}
			key={(d) => d.key}
			sort={{ column: '', desc: false }}
		/>
	</div>
{/snippet}

<header class="mb-4 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">The Shroud</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>
<p class="-mt-3 mb-4 text-sm text-gray-500">In game: Contacts (F10), the Shroud.</p>

{#snippet card(c: PatronCard)}
	<Panel title={c.name}>
		<div class="mb-2 flex flex-wrap items-baseline gap-x-4 text-sm">
			<span class="tabular-nums">
				standing <b style:color={c.color}>{c.standing}</b> / 1000
			</span>
			{#if c.preferred}<span class="text-gray-500">preferred patron</span>{/if}
			{#if !c.contacted}<span
					class="text-red-600"
					title="shown by the cheat in ⚙: the game hides a patron until contact"
				>
					no contact yet
				</span>{/if}
		</div>
		{#if c.calling}
			<div class="mb-2 text-sm">
				<b>{c.calling.name}</b>, tier {c.calling.tier}{c.calling.reward !== null
					? ` · reward ${c.calling.reward}`
					: ''}{c.calling.start ? ` · since ${c.calling.start}` : ''}{c.calling.completed
					? ' · completed'
					: ''}
			</div>
			{#if c.calling.requirement}{@const o = c.calling.completed ? null : c.calling.options}
				<div class="mb-2 text-sm">
					To do: {#if o?.candidates?.length}<span
							class="cursor-help underline decoration-dotted underline-offset-2"
							title={pactTitle(o)}
						>
							{c.calling.requirement}
						</span>{:else}{c.calling.requirement}{/if}
					{#if c.calling.pactCalling && !c.calling.completed && !o}<div
							class="text-xs text-gray-500"
						>
							Whom a first pact would count with: switch on the Shroud hints in ⚙.
						</div>{:else if o && o.candidates === null}<div class="text-xs text-gray-500">
							Which empires it would count with shows after the next save.
						</div>{:else if o && o.candidates?.length === 0}<div class="text-xs text-amber-600">
							No empire you talk to is left that a first pact would count with{o.federation
								? `; ${o.federation} federation member(s) have it through the federation`
								: ''}{o.never ? `; ${o.never} never sign it` : ''}.
						</div>{:else if o?.candidates?.length}{@const now = o.candidates.filter(
							(x) => !x.why.length
						).length}
						<div
							class={now ? 'text-xs text-green-700 dark:text-green-400' : 'text-xs text-amber-600'}
						>
							{now
								? `${now} of ${o.candidates.length} would sign now (≈): hover the task`
								: `none of ${o.candidates.length} would sign now (≈): hover the task for what is missing`}
						</div>{/if}
				</div>{/if}
		{/if}
		<div class="mb-2 flex gap-8">
			<div>
				<h3 class="text-sm font-semibold text-green-600">Positive deeds</h3>
				{@render deeds(c.positive, 'text-green-600')}
			</div>
			<div>
				<h3 class="text-sm font-semibold text-red-600">Negative deeds</h3>
				{@render deeds(c.negative, 'text-red-600')}
			</div>
		</div>
		<div class="text-sm text-gray-500">
			accords: {#each c.accords as a, i (a.name)}{i ? ', ' : ''}<span
					class="cursor-help underline decoration-dotted underline-offset-2"
					title={a.title}
				>
					{a.name}
				</span>{` (${a.kind})`}{:else}–{/each}{#if c.covenant}<span
					class="cursor-help underline decoration-dotted underline-offset-2"
					title={c.covenantDesc ?? undefined}
				>
					{` · ${c.covenant}`}
				</span>{/if}
		</div>
	</Panel>
{/snippet}

{#if !data.shroud}
	<p class="text-sm text-gray-500">
		{data.seenAt ? 'No access to the Shroud yet.' : 'No save read since this tab exists.'}
	</p>
{:else}
	{@const s = data.shroud}
	{#if data.cards.length === 0}
		<p class="text-sm text-gray-500">No patron contacted yet: delve into the Shroud.</p>
	{/if}
	<!-- the four major patrons first, two a row, then the minor ones -->
	{#each [data.cards.filter((c) => c.major), data.cards.filter((c) => !c.major)] as group, gi (gi)}
		{#if group.length}<div class="mb-6 grid items-start gap-6 xl:grid-cols-2">
				{#each group as c (c.key)}{@render card(c)}{/each}
			</div>{/if}
	{/each}

	<div class="grid items-start gap-6 xl:grid-cols-2">
		<div class="flex min-w-0 flex-col gap-6">
			<Panel title="Attunement">
				<svg width={2 * R + 20} height={2 * R + 20} role="img" aria-label="attunement">
					<circle cx={R + 10} cy={R + 10} r={R} fill="none" stroke="currentColor" opacity="0.3" />
					<line
						x1="10"
						y1={R + 10}
						x2={2 * R + 10}
						y2={R + 10}
						stroke="currentColor"
						opacity="0.1"
					/>
					<line
						x1={R + 10}
						y1="10"
						x2={R + 10}
						y2={2 * R + 10}
						stroke="currentColor"
						opacity="0.1"
					/>
					{#each data.known as p (p.key)}
						<circle {...at(p)} r="8" fill={p.color ?? 'gray'} />
					{/each}
					{#if showPath && data.path.length > 1}<polyline
							points={data.path.map((q) => `${at(q).cx},${at(q).cy}`).join(' ')}
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linejoin="round"
							opacity="0.5"
						/><circle {...at(data.path[0])} r="3" fill="currentColor" opacity="0.5" />{/if}
					<circle {...at(s.monthStart)} r="4" fill="none" stroke="currentColor" />
					<circle {...at(s.attunement)} r="4" fill="currentColor" />
				</svg>
				<p class="text-xs text-gray-500">
					● now ({fmt(s.attunement.x * 1000)}, {fmt(s.attunement.y * 1000)}), ○ at the month's start
					— standings count from it{s.lastDelve ? ` · last delve ${s.lastDelve}` : ''}
				</p>
				{#if data.path.length > 1}<label class="mt-1 flex items-center gap-1 text-xs text-gray-500">
						<input type="checkbox" bind:checked={showPath} onchange={rememberPath} /> our path
						through the Shroud, save by save ({data.path.length} places, the first a small dot)
					</label>{/if}
			</Panel>
			{#if Object.keys(data.standings.lines).length}
				<Panel
					title="Standing"
					note="Each contacted patron's standing at the start of each month, as its panel in the game shows it (−1000 to 1000)."
				>
					<Chart
						title="standing per patron"
						series={data.standings}
						extent={data.xExtent}
						colors={data.standingColors}
						yMin={-1000}
						yMax={1000}
					/>
				</Panel>
			{/if}
		</div>
		{#if data.history.length}
			<Panel
				title="History"
				note="What changed from one save to the next on this timeline, newest first: contacts, delves, callings and their rewards (the base, before bonuses such as an agenda's +40 %), deeds. The standings are in the chart."
			>
				<table class="text-sm">
					<tbody>
						{#each data.history as e, i (i)}<tr>
								<td class="pr-4 align-top whitespace-nowrap text-gray-500 tabular-nums">
									{e.date}
								</td>
								<td>{e.text}</td>
							</tr>{/each}
					</tbody>
				</table>
			</Panel>
		{/if}
	</div>
{/if}
