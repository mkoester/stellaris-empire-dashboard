<script lang="ts">
	import InfoPopup from '#lib/InfoPopup.svelte';
	import { followGame } from '#lib/live.ts';
	import Panel from '#lib/panels/Panel.svelte';
	import RelicsNav from '#lib/RelicsNav.svelte';
	import ResourceChips from '#lib/ResourceChips.svelte';

	let { data } = $props();
	followGame(() => data.isHead);

	type Action = (typeof data.actions)[number];
	// a cost is a spend: shown as the top bar shows one
	const spend = (cost: Record<string, number>) =>
		Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, -v]));
	const stateText = (a: Action): string => {
		switch (a.state.kind) {
			case 'locked':
				return `locked: needs ${a.state.needs} completed astral rifts`;
			case 'used up':
				return 'used up';
			case 'cooldown':
				return `cooling down: ${a.state.days} days, until ${a.state.until}`;
			case 'ready':
				return a.allowed === false
					? 'not allowed now'
					: a.affordable === false
						? 'ready, but not affordable'
						: 'ready';
		}
	};
	const tone = (a: Action) =>
		a.state.kind === 'ready' && a.allowed !== false && a.affordable !== false
			? 'text-green-700 dark:text-green-400'
			: 'text-gray-500';
</script>

<header class="mb-2 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">Astral Actions</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>
<RelicsNav />

{#if data.noData}
	<p class="text-sm text-gray-500">
		The game data holds no astral actions: an extraction older than 0.2.3. Update the dashboard.
	</p>
{:else}
	<p class="mb-4 max-w-3xl text-sm text-gray-500">
		Completed astral rifts: <span class="font-semibold">{data.completed}</span> — each action
		unlocks at its count. Astral Threads:
		<span class="font-semibold">
			{Math.floor(data.threads)}
		</span>.{#if data.seenAt && data.seenAt !== data.latest.date}
			As of the save of {data.seenAt}.{/if}
	</p>

	<Panel title="Astral actions">
		<ul class="space-y-1 text-sm">
			{#each data.actions as a (a.key)}
				<li class="flex flex-wrap items-baseline gap-x-2">
					<InfoPopup
						explanation={{
							title: a.name,
							description: a.description,
							modifiers: [],
							text: null,
							facts: [
								`unlocks at ${a.threshold} completed astral rift${a.threshold === 1 ? '' : 's'}`,
								...(a.cooldownDays ? [`cooldown ${a.cooldownDays} days`] : []),
								...(a.usages !== null && a.usages >= 0
									? [`${a.usages} use${a.usages === 1 ? '' : 's'} left`]
									: [])
							]
						}}
					>
						<span class="font-semibold">{a.name}</span>
					</InfoPopup>
					{#if a.cost}<ResourceChips
							flows={spend(a.cost)}
							sign={-1}
							maximumFractionDigits={0}
						/>{:else}<span class="text-gray-500"> cost unknown </span>{/if}
					<span class={tone(a)}>{stateText(a)}</span>
				</li>
			{/each}
		</ul>
	</Panel>

	<Panel title="Astral rifts we explore" note="and those waiting for an explorer that we know of">
		{#if data.rifts.length}
			<ul class="space-y-2 text-sm">
				{#each data.rifts as r (r.id)}
					<li>
						<span class="font-semibold">{r.name}</span>
						<span class="text-gray-500">
							{r.status}{r.leader ? ` · ${r.leader}` : ''}{r.clues !== null
								? ` · ${r.clues} clue${r.clues === 1 ? '' : 's'}`
								: ''}{r.difficulty !== null ? ` · difficulty ${r.difficulty}` : ''}{r.nextRoll
								? ` · next roll ${r.nextRoll}`
								: ''}
						</span>
						<div
							class="text-xs"
							class:text-gray-500={r.access.ok}
							class:text-amber-700={!r.access.ok}
						>
							{r.owner
								? `in ${r.owner === 'us' ? 'our' : `${r.owner}’s`} space`
								: 'in unclaimed space'}: {r.access.ok ? 'we may explore it' : 'closed to us'} ({r
								.access.why})
						</div>
						{#if r.relic}<span class="text-gray-500">
								· can give <InfoPopup ref={`relic:${r.relic}`}>a relic</InfoPopup>
							</span>{/if}
						{#if r.log.length}
							<div class="text-xs text-gray-500">
								rolls: {r.log
									.map(
										(l) => `${l.date} ${l.roll}+${l.bonus} vs ${l.difficulty} → ${l.clues} clues`
									)
									.join('; ')}
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-sm text-gray-500">No astral rift being explored.</p>
		{/if}
		<p class="mt-2 text-xs text-gray-500">{data.finished} finished.</p>
	</Panel>

	<Panel
		title="Astral rift types"
		note={data.spoil ? 'every type (spoiler)' : `${data.enteredCount} entered`}
	>
		<ul class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
			{#each data.types as t (t.key)}
				<li class:text-gray-500={!t.entered}>
					{t.name}{#if t.relic}<span class="text-gray-500">
							· <InfoPopup ref={`relic:${t.relic}`}>relic</InfoPopup>
						</span>{/if}
				</li>
			{/each}
		</ul>
	</Panel>
{/if}
