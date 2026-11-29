<script lang="ts">
	import Effects from '#lib/Effects.svelte';
	import EffectTotals from '#lib/EffectTotals.svelte';
	import { conditionOf } from '#lib/federationPerks.ts';
	import { fmt, pretty } from '#lib/format.ts';
	import { modifierLabel } from '#lib/modifiers.ts';
	import type { LawState } from '#lib/federationLaws.ts';
	import type { OfferKind } from '#lib/federationAccept.ts';
	import { followGame } from '#lib/live.ts';
	import AddGoal from '#lib/planner/AddGoal.svelte';
	import type { CategoryRow, LawRow } from '#lib/server/federation.ts';

	let { data } = $props();
	followGame(() => data.isHead);

	const v = $derived(data.view);
	const f = $derived(v?.federation ?? null);
	const nameOfMember = (id: number) => v?.members.find((m) => m.id === id)?.name ?? '?';
	const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : fmt(n));

	const STATE: Record<LawState, { label: string; tone: string }> = {
		in_force: {
			label: 'in force',
			tone: 'rounded bg-sky-100 px-1 font-semibold text-sky-900 dark:bg-sky-900 dark:text-sky-100'
		},
		proposable: { label: 'can be proposed', tone: '' },
		cooldown: { label: 'category on cooldown', tone: 'text-gray-500' },
		centralization: { label: 'needs more centralization', tone: 'text-gray-500' },
		level: { label: 'needs a higher federation level', tone: 'text-gray-500' },
		blocked: { label: 'not possible now', tone: 'text-gray-500' },
		unknown: { label: 'may be possible', tone: 'text-gray-500' }
	};
	const stateText = (l: LawRow) =>
		l.state === 'cooldown'
			? `${STATE.cooldown.label} until ${l.until}`
			: l.state === 'centralization'
				? `needs centralization ${l.needs}`
				: l.state === 'level'
					? `needs federation level ${l.needs}`
					: STATE[l.state].label;
	// not open to us yet: it waits for a federation level, or the centralization levels bring
	const later = (l: LawRow) => l.state === 'level' || l.state === 'centralization';
	const VOTE = { for: '👍', against: '👎' } as const;
	const voteMark = (vote: 'for' | 'against' | null) => (vote ? VOTE[vote] : '?');
	const passText = (l: LawRow) => {
		const o = l.outlook;
		if (!o) return '';
		const n = o.voters.length + 1;
		const sure = o.passes === true ? 'passes' : o.passes === false ? 'fails' : 'open';
		return `≈ ${sure}: ${fmt(o.forWeight)} for, ${fmt(o.againstWeight)} against${o.openWeight ? `, ${fmt(o.openWeight)} open` : ''} (${n} members)`;
	};
	const termLine = (t: { label: string; value: number | null; add?: number }) =>
		t.value === null ? `${t.label}: ${signed(t.add ?? 0)}?` : `${t.label}: ${signed(t.value)}`;
	// the laws in two halves, side by side where there is room: from War Declaration on (the
	// votes and treaties), else from the middle — a game version may lack a category (4.5 has no
	// Official Ideology)
	const lawHalves = $derived.by(() => {
		const cats = v?.categories ?? [];
		const at = cats.findIndex((c) => c.category === 'law_category_war_declaration_vote');
		const cut = at > 0 ? at : Math.ceil(cats.length / 2);
		return [cats.slice(0, cut), cats.slice(cut)];
	});
	const KIND: Record<OfferKind, string> = {
		invite: 'invite into ours',
		form: 'form a federation with',
		join: 'ask to join theirs'
	};
</script>

<header class="mb-4 flex items-start gap-4">
	<h1 class="flex-1 text-2xl font-bold">Federation</h1>
	<span class="shrink-0 text-2xl font-bold tabular-nums">{data.latest.date}</span>
</header>

{#if !v}
	<p class="text-sm text-gray-500">No save read yet.</p>
{:else}
	{#if !v.dataReady}
		<p class="mb-4 text-sm text-amber-700 dark:text-amber-400">
			The game data comes from an older extractor: it does not say how an AI weighs a law, so no
			vote can be estimated.
		</p>
	{/if}

	<div class="grid items-start gap-x-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
		<div>
			<h2 class="mb-2 text-xl font-semibold">Our federation</h2>
			<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
				{#if !f}
					<p class="text-gray-500">
						We are in no federation. Below: the types we could form, and{data.advice
							? ' how the empires we talk to would take an offer.'
							: ' (with the federation spoiler in ⚙) how the empires we talk to would take an offer.'}
					</p>
				{:else}
					<p class="mb-1 text-base font-semibold">{f.name}</p>
					<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
						<dt class="text-gray-500">Type</dt>
						<dd>{v.typeName}</dd>
						<dt class="text-gray-500">Level</dt>
						<dd>
							{f.level}{#if v.nextLevel}
								<span class="text-gray-500">
									{` · ${fmt(f.experience)} / ${fmt(v.nextLevel.experience)} XP`}
								</span>
							{/if}
							{#if v.xp?.next != null}
								{@const span = Math.max(1, v.xp.next - v.xp.floor)}
								<div
									class="mt-1 h-2 w-full max-w-xs overflow-hidden rounded bg-gray-200 dark:bg-gray-800"
									title="{fmt(f.experience - v.xp.floor)} of {fmt(span)} XP this level needs"
								>
									<div
										class="h-full bg-sky-500"
										style="width: {Math.min(
											100,
											Math.max(0, (100 * (f.experience - v.xp.floor)) / span)
										)}%"
									></div>
								</div>
							{/if}
							{#if v.xp?.perMonth != null}
								<div class="text-xs text-gray-500">
									<span
										class="cursor-help underline decoration-dotted"
										title="≈ cohesion × {v.xp.perMonth && f.cohesion
											? fmt(v.xp.perMonth / f.cohesion)
											: '?'} (FEDERATION_COHESION_TO_XP): what the game's level tooltip names (“Based on {fmt(
											f.cohesion
										)} Cohesion, our federation gains … XP every month”); below 0 cohesion it loses XP. Bonuses such as the Diplomacy finisher's +2 are not counted."
									>
										{v.xp.perMonth > 0 ? '+' : ''}{fmt(v.xp.perMonth)} XP a month
									</span>{#if v.xp.eta}{` · ≈ level ${v.xp.eta.level} on ${v.xp.eta.date}`}{/if}
								</div>
							{/if}
						</dd>
						<dt class="text-gray-500">Cohesion</dt>
						<dd class={f.cohesion < 0 ? 'text-red-600' : ''}>{fmt(f.cohesion)} (−100 … 100)</dd>
						<dt class="text-gray-500">President</dt>
						<dd>
							{nameOfMember(f.president)}{#if f.succession.type}
								<span class="text-gray-500">
									{` · ${pretty(f.succession.type)}, ${pretty(f.succession.term ?? '?')}, last ${f.succession.last ?? '?'}`}
								</span>{/if}
						</dd>
						<dt class="text-gray-500">Votes</dt>
						<dd>
							{f.equalVoting === false
								? 'by diplomatic weight'
								: 'one per member'}{f.failedVoteHalfPrice
								? ' · a failed vote costs half the cohesion'
								: ''}
						</dd>
						<dt class="text-gray-500">Envoys</dt>
						<dd>{f.envoys}</dd>
						{#if f.associates.length}
							<dt class="text-gray-500">Associates</dt>
							<dd>{f.associates.length}</dd>
						{/if}
						{#if v.perks.length}
							<dt class="text-gray-500">Perks</dt>
							<dd>{v.perks.length} (below)</dd>
						{/if}
					</dl>
				{/if}
			</section>
			{#if f}
				<h2 class="mb-2 text-xl font-semibold">Members</h2>
				<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
					<table class="w-full">
						<thead class="text-left text-gray-500">
							<tr>
								<th class="font-normal">Empire</th>
								<th class="font-normal">Votes</th>
								<th class="font-normal">Personality</th>
								<th
									class="font-normal"
									title="the game's Relations value (relation_current); their opinion of us, which the game shows below it, is not in the save"
								>
									Relations
								</th>
							</tr>
						</thead>
						<tbody>
							{#each v.members as m (m.id)}
								<tr>
									<td>
										{m.name}{m.president ? ' ★' : ''}{#if m.subjectOf}<span class="text-gray-500">
												{` (subject of ${m.subjectOf}, votes with it)`}
											</span>{/if}
									</td>
									<td class="tabular-nums">{m.weight === null ? '?' : fmt(m.weight)}</td>
									<td>{m.us ? '' : m.personality ? pretty(m.personality) : '?'}</td>
									<td class="tabular-nums">
										{m.us || m.opinionOfUs === null ? '' : fmt(m.opinionOfUs)}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</section>
			{/if}
			{#if f && v.perks.length}
				<h2 class="mb-2 text-xl font-semibold">Perks</h2>
				<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
					{#if v.perkEffects.length}
						<h3 class="mb-1 font-semibold">What reaches us</h3>
						<p class="mb-1 text-xs text-gray-500">
							The members' modifiers{v.members.some((m) => m.us && m.president)
								? ' and the president’s (we hold the presidency)'
								: ''}; a conditional one where its condition holds for us.
						</p>
						<div class="mb-3"><EffectTotals effects={v.perkEffects} /></div>
					{/if}
					<ul class="space-y-1.5">
						{#each v.perks as p (p.key)}
							<li>
								<span class="font-medium">{p.name}</span>
								<span class="text-xs text-gray-500">{` · level ${p.level}`}</span>
								{#each p.groups as g (g.scope)}
									<div class="ml-3">
										<span class="text-xs text-gray-500">{`${g.label}: `}</span><Effects
											explanation={g.effects}
										/>{#each g.effects.modifiers.filter((m) => m.when) as m (m.key)}<span
												class="ml-1 text-xs text-gray-500"
											>
												({modifierLabel(m)}
												{conditionOf(m.when)})
											</span>{/each}
									</div>
								{:else}
									{#if p.text}<div class="ml-3 text-xs opacity-75">{p.text}</div>{/if}
								{/each}
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		</div>
		{#if f}
			<div class="grid items-start gap-x-6 2xl:grid-cols-2">
				<div>
					<h2 class="mb-2 text-xl font-semibold">Laws</h2>
					<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
						<p class="mb-2 text-gray-500">
							A law passes with a majority of the votes. Each AI member's number is the one the
							game's law tooltip lists under Supporters (above 0) or Opposition: how it weighs the
							law, a quarter of the cohesion, less {v.rules?.threshold ?? '?'}. ? marks a condition
							the save cannot answer; then the number is a range. The result of a vote (majority,
							ties, subjects) is ≈.
						</p>
						{@render laws(lawHalves[0])}
					</section>
				</div>
				<div>
					<h2 class="mb-2 text-xl font-semibold">Laws: votes and treaties</h2>
					<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
						{@render laws(lawHalves[1])}
					</section>
				</div>
			</div>
		{/if}
	</div>

	<h2 class="mb-2 text-xl font-semibold">Offers</h2>
	<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
		{#if !data.advice}
			<p class="text-gray-500">
				{data.offerCount} empires we talk to could be offered a federation: how each would take it shows
				with the federation spoiler in ⚙.
			</p>
		{:else if !v.offers.length}
			<p class="text-gray-500">No empire we talk to could be offered one now.</p>
		{:else}
			<p class="mb-2 text-gray-500">
				≈ Their acceptance, as the game's offer tooltip sums it: the terms the files name. Not
				counted: shared threat, conqueror difference, crisis; above 0 is no promise.
			</p>
			<ul>
				{#each v.offers as o (o.id)}
					<li class="mb-1">
						<span class="font-semibold">{o.name}</span>
						<span class="text-gray-500">
							{` ${KIND[o.kind]}${o.federation ? ` (${o.federation})` : ''}`}
						</span>
						<span
							class="tabular-nums {o.offer.total > 0
								? 'text-green-700 dark:text-green-400'
								: 'text-red-600'}"
						>
							{` ≈ ${signed(o.offer.total)}`}
						</span>{#if o.offer.possible === false}<span class="text-gray-500">
								· not possible now
							</span>{/if}
						{#if o.kind !== 'join'}<AddGoal
								kind="federation_member"
								target={{ country: o.id }}
							/>{/if}
						<div class="pl-3 text-xs text-gray-500">
							{o.offer.terms.map(termLine).join('; ')}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<h2 class="mb-2 text-xl font-semibold">Federation types</h2>
	<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
		<p class="mb-2 text-gray-500">
			{f
				? 'Changing the type takes the president and a unanimous vote.'
				: 'The types we could found a federation as.'}
		</p>
		<ul>
			{#each v.types as t (t.key)}
				<li class={t.allowed === false ? 'text-gray-500' : ''}>
					{t.name}{t.ours
						? ' (ours)'
						: t.allowed === false
							? ' — not open to us'
							: t.allowed === null
								? ' — may be open to us'
								: ''}
					{#if !t.ours}<AddGoal kind="federation_type" target={{ type: t.key }} />{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#snippet laws(cats: CategoryRow[])}
	{#each cats as c (c.category)}
		<div class="mb-3">
			<h3 class="font-semibold">{c.name}</h3>
			<ul class="ml-2">
				{#each c.laws as l (l.key)}
					<li
						class="flex flex-wrap items-baseline gap-x-2 {later(l) ? 'opacity-50' : ''}"
						title={later(l) ? 'not open to us yet: our federation level is too low' : undefined}
					>
						<span class={STATE[l.state].tone} title={l.description ?? ''}>{l.name}</span>
						{#if l.state !== 'in_force'}
							<span class="text-xs text-gray-500">{stateText(l)}</span>
							{#if l.outlook}
								<details class="basis-full pl-3">
									<summary
										class="cursor-pointer {l.outlook.passes === true
											? 'text-green-700 dark:text-green-400'
											: l.outlook.passes === false
												? 'text-red-600'
												: ''}"
									>
										{passText(l)}
									</summary>
									<p class="text-xs text-gray-500">
										{l.passCohesion !== null
											? `If it passes: ${signed(l.passCohesion)} cohesion`
											: ''}{l.growth ? `, ${signed(l.growth)} a month while in force` : ''}; if it
										fails:
										{signed(l.failCohesion)} cohesion.
									</p>
									<ul class="text-xs">
										{#each l.outlook.voters as o (o.id)}
											<li>
												{voteMark(o.vote)}
												{o.name}{o.follows
													? ` — votes with ${o.follows}`
													: o.terms.length
														? ` ≈ ${fmt(o.low)}${o.high !== o.low ? ` … ${fmt(o.high)}` : ''}`
														: ' — no AI vote to read'}{o.favours
													? ` · ${o.favours} favours would carry it`
													: ''}
												{#if !o.follows && o.terms.length}
													<span class="text-gray-500">
														({o.terms.map(termLine).join('; ')})
													</span>
												{/if}
											</li>
										{/each}
									</ul>
								</details>
							{/if}
						{/if}
						<AddGoal kind="federation_law" target={{ law: l.key }} />
					</li>
				{/each}
			</ul>
		</div>
	{/each}
{/snippet}
