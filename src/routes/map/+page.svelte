<script lang="ts">
	import GalaxyMap from '#lib/GalaxyMap.svelte';
	import { followGame } from '#lib/live.ts';
	import { LAYER_INFO, MAP_LAYERS, type MapFilter, type MapLayer } from '#lib/mapLayers.ts';
	import { claimFill, MAP_MODES, MODE_INFO, recolor, type MapMode } from '#lib/mapModes.ts';
	import { stormFill } from '#lib/storms.ts';
	import type { MapWidth } from '#lib/mapView.ts';
	import Panel from '#lib/panels/Panel.svelte';
	import FoundTable from '#lib/maps/FoundTable.svelte';
	import FoundMarks from '#lib/maps/FoundMarks.svelte';
	import ContextMenu, { type MenuItem } from '#lib/ContextMenu.svelte';
	import { goalKey } from '#lib/planner/replay.ts';
	import { newGoalId, planAction, putSettings, systemGoals } from '#lib/settings.ts';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { wanderlustName } from '#lib/wanderlust.ts';

	let { data } = $props();
	followGame(() => data.isHead);

	// the filter is the profile's: changed here, stored at once
	let filter: MapFilter = $derived(data.filter);
	const toggle = (l: MapLayer) => {
		filter = {
			...filter,
			hidden: filter.hidden.includes(l)
				? filter.hidden.filter((x) => x !== l)
				: [...filter.hidden, l]
		};
		void putSettings({ mapFilter: filter });
	};
	const on = (l: MapLayer) => !filter.hidden.includes(l);
	const setMode = (mode: MapMode) => {
		filter = { ...filter, mode };
		void putSettings({ mapFilter: filter });
	};
	// the map mode: borders recoloured by what we know of each empire, or systems filled
	const territories = $derived(
		on('borders') ? recolor(filter.mode, data.territories, data.modes, data.attitudes) : []
	);
	// a system mode fills systems instead: claims, storms
	const systemFill = $derived(
		filter.mode === 'claims'
			? claimFill(data.claims)
			: filter.mode === 'storms'
				? stormFill(data.storms?.list ?? [], (id) => byId.get(id), data.storms?.date ?? '')
				: null
	);
	// each system of a recoloured territory says why on hover
	const why = $derived(
		filter.mode === 'empire' || systemFill
			? {}
			: Object.fromEntries(territories.flatMap((t) => t.systems.map((id) => [id, t.label])))
	);

	let hovered: number | null = $state(null);
	let selected: number | null = $state(null);
	let map: ReturnType<typeof GalaxyMap> | undefined = $state();
	let width: MapWidth = $state('normal'); // "wide + table": the Found table goes beside the map

	// a right-click on a system: the goals that fit it, to add to the planner (want or avoid)
	let menu = $state<{ x: number; y: number; heading: string; items: MenuItem[] } | null>(null);
	async function systemMenu(id: number, at: { x: number; y: number }) {
		const name = byId.get(id)?.name ?? `system ${id}`;
		menu = { ...at, heading: `Plan for ${name} …`, items: [] };
		const goals = await systemGoals(data.tip, id);
		const planned = new Set((page.data.plan?.keys as string[] | undefined) ?? []);
		const add = (g: (typeof goals)[number], polarity: 'want' | 'avoid') => async () => {
			await planAction(data.tip, [
				{ goal: newGoalId(), op: 'add', data: { kind: g.kind, target: g.target, polarity } }
			]);
			await invalidateAll();
		};
		menu = {
			...at,
			heading: `Plan for ${name} …`,
			items: goals.flatMap((g): MenuItem[] => {
				const done = planned.has(goalKey(g.kind, g.target));
				const avoid = g.why === 'to avoid';
				const text = `${g.label}${g.why && !avoid ? ` · ${g.why}` : ''}`;
				return done
					? [
							{
								label: `✓ ${text}`,
								disabled: true,
								title: 'already in the planner',
								action: () => {}
							}
						]
					: [
							{
								label: `${avoid ? '⊘ avoid: ' : '+ '}${text}`,
								action: () => void add(g, avoid ? 'avoid' : 'want')()
							}
						];
			})
		};
	}

	// search by system name, the known systems offered as completions
	let query = $state('');
	const names = $derived(
		[...new Map(data.systems.filter((s) => s.known).map((s) => [s.name, s.id]))].sort(([a], [b]) =>
			a.localeCompare(b)
		)
	);
	const find = (q: string, prefix: boolean) => {
		const l = q.trim().toLowerCase();
		return l
			? (names.find(([n]) => n.toLowerCase() === l) ??
					(prefix ? names.find(([n]) => n.toLowerCase().startsWith(l)) : undefined))
			: undefined;
	};
	const go = (hit: [string, number] | undefined) => {
		if (!hit) return;
		query = hit[0];
		selected = hit[1];
		map?.show(hit[1]);
	};

	type Marker = (typeof data.markers)[number];
	const markers = $derived(data.markers.filter((m) => on(m.layer)));
	// what is still to do, and what is no longer (resolved, excavated, met, …): the latter in a
	// folded table, on the map only while it is unfolded — per viewer, not stored
	const open = $derived(markers.filter((m) => !m.done));
	let showDone = $state(false);
	const drawn = $derived(showDone ? markers : open);
	const count = (l: MapLayer) => {
		if (l === 'borders') return String(data.territories.length);
		const all = data.markers.filter((m) => m.layer === l);
		const finished = all.filter((m) => m.done).length;
		const needless = all.filter((m) => m.needless).length;
		const again = all.filter((m) => m.again).length;
		const extra = [
			needless && `${needless} not needed`,
			finished && `+${finished} done`,
			again && `${again} pay unity again`
		].filter(Boolean);
		return extra.length ? `${all.length - finished} (${extra.join(', ')})` : String(all.length);
	};
	const byId = $derived(new Map(data.systems.map((s) => [s.id, s])));
	// several markers in one system: side by side
	const bySystem = $derived(
		drawn.reduce(
			(m, x) => m.set(x.systemId, [...(m.get(x.systemId) ?? []), x]),
			new Map<number, Marker[]>()
		)
	);
	const titles = $derived.by(() => {
		const out: Record<number, string> = { ...why, ...systemFill?.titles };
		for (const [id, list] of bySystem) {
			// what an anomaly, project or dig site leads to goes below its line (spoilers)
			const text = list
				.map(
					(m) =>
						`${m.label} (${m.detail}${m.again ? ', counted, pays unity again' : m.done ? ', done' : m.needless ? ', not needed' : ''})${m.tip ? `\n${m.tip}` : ''}`
				)
				.join(list.some((m) => m.tip) ? '\n\n' : '; ');
			out[id] = out[id] ? `${out[id]}; ${text}` : text;
		}
		return out;
	});
</script>

{#snippet found()}
	<FoundTable
		{markers}
		date={data.latest.date}
		systemName={(id) => byId.get(id)?.name ?? null}
		bind:showDone
		bind:hovered
		bind:selected
	/>
{/snippet}

<header class="mb-4 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">Map</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>

{#if !data.seenAt}
	<p class="mb-4 text-sm text-amber-600">No galaxy read yet; it fills after the next save.</p>
{/if}

<div class="mb-3 flex flex-wrap items-center gap-2 text-sm">
	<label class="flex items-center gap-1">
		find system
		<input
			class="rounded border border-gray-300 bg-transparent px-1 dark:border-gray-700"
			list="system-names"
			placeholder="name…"
			bind:value={query}
			oninput={() => go(find(query, false))}
			onkeydown={(e) => e.key === 'Enter' && go(find(query, true))}
		/>
	</label>
	<datalist id="system-names">
		{#each names as [n, id] (id)}<option value={n}></option>{/each}
	</datalist>
</div>

{#if data.wanderlust && on('wanderlust')}
	<p
		class="mb-3 text-sm"
		title="the arkship counts a target system once, on entering it; the game asks for 80 % of each category's systems. counted / needed · found: the targets in systems we visited or own. Bold: the found ones not yet counted are enough to finish it"
	>
		<span style:color={LAYER_INFO.wanderlust.color}>{LAYER_INFO.wanderlust.symbol}</span>
		Wanderlust{#if data.wanderlust.complete}: every category explored{:else}:
			{#each data.wanderlustOutlook ?? [] as c, i (c.key)}{i ? ' · ' : ''}<span
					class={c.done
						? 'text-green-700 dark:text-green-500'
						: c.finishable
							? 'font-semibold underline decoration-2'
							: ''}
					style:text-decoration-color={c.finishable ? LAYER_INFO.wanderlust.color : undefined}
					title={c.done
						? 'done'
						: `${c.need} more to visit; ${c.open} found and not yet counted${c.finishable ? ': enough to finish it' : ''}`}
				>
					{wanderlustName(c.key)}
					{c.seen} / {c.count}{c.done ? ' ✓' : ` (${c.found} found)`}
				</span>{/each}{/if}
	</p>
{/if}

<div class="flex flex-col gap-6">
	<Panel
		title="Discovered galaxy"
		note="What your empire has found, in the systems it discovered. Borders: your empire and those you have communications with in their map colours; stations you saw but cannot name yet are guessed by shipset (dashed). Click a system to pick it, right-click it to add a goal to the planner."
	>
		<GalaxyMap
			systems={data.systems}
			{territories}
			fill={systemFill?.fill}
			{titles}
			focus={[
				{
					label: 'markers',
					points: drawn.flatMap((m) => byId.get(m.systemId) ?? [])
				}
			]}
			heightKey="galaxy-map-height"
			label="Galaxy map"
			bind:hovered
			bind:selected
			bind:this={map}
			bind:width
			beside={found}
			onsystemmenu={systemMenu}
		>
			{#snippet controls()}
				<div class="flex flex-wrap items-center gap-2 text-sm">
					<span class="text-gray-500">map mode</span>
					{#each MAP_MODES as m (m)}
						<button
							class="rounded border border-gray-300 px-2 py-0.5 dark:border-gray-700 {filter.mode ===
							m
								? 'bg-gray-200 dark:bg-gray-800'
								: ''}"
							aria-pressed={filter.mode === m}
							title={MODE_INFO[m].note}
							onclick={() => setMode(m)}
						>
							{MODE_INFO[m].label}
						</button>
					{/each}
					{#if filter.mode !== 'empire'}
						<span class="text-gray-500">{MODE_INFO[filter.mode].note}</span>
					{/if}
				</div>
				{#if filter.mode === 'storms'}
					<p class="mt-1 text-sm text-gray-500">
						{#if !data.storms}No storms read yet: the next save brings them.{:else}{data.storms.list
								.length
								? `${data.storms.list.length} storm${data.storms.list.length > 1 ? 's' : ''}`
								: 'No storm'} in the galaxy at {data.storms.date}{data.storms.forecast
								? ''
								: '; research Cosmic Weather Models to see where they go next'}.{/if}
					</p>
				{:else if filter.mode !== 'empire' && MODE_INFO[filter.mode].kind === 'country' && !data.modes}
					<p class="mt-1 text-sm text-amber-600">
						No diplomacy read yet: every empire shows grey until the next save.
					</p>
				{/if}
				<div class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
					{#each MAP_LAYERS as l (l)}
						<label class="flex items-center gap-1">
							<input type="checkbox" checked={on(l)} onchange={() => toggle(l)} />
							<span style:color={LAYER_INFO[l].color}>{LAYER_INFO[l].symbol}</span>
							{LAYER_INFO[l].label} <span class="text-gray-500">{count(l)}</span>
						</label>
					{/each}
				</div>
			{/snippet}
			{#snippet layer(at)}
				<FoundMarks markers={drawn} systems={byId} {at} />
			{/snippet}
		</GalaxyMap>
	</Panel>

	{#if width !== 'side'}{@render found()}{/if}
</div>

{#if menu}
	<ContextMenu {...menu} onclose={() => (menu = null)} />
{/if}
