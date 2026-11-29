<script lang="ts">
	import Effects from '#lib/Effects.svelte';
	import EffectTotals from '#lib/EffectTotals.svelte';
	import { conditionOf } from '#lib/federationPerks.ts';
	import { fmt, pretty } from '#lib/format.ts';
	import { modifierLabel } from '#lib/modifiers.ts';
	import { keep, recall } from '#lib/browserStore.ts';
	import type { Area, Chance } from '#lib/federationCandidates.ts';
	import SortTable from '#lib/SortTable.svelte';
	import type { Column } from '#lib/sort.ts';
	import { onMount } from 'svelte';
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
	const months = (n: number) => `${n} month${n === 1 ? '' : 's'}`;
	// `years_40` → "40-year terms"
	const termText = (t: string | null) => {
		const y = /^years_(\d+)$/.exec(t ?? '');
		return y ? `${y[1]}-year terms` : pretty(t ?? '?');
	};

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
	// --- history: the branch's `federation` milestones (#lib/federationHistory.ts), newest first ---
	const HISTORY_GROUPS = [
		{ id: 'laws', label: 'laws and votes' },
		{ id: 'presidents', label: 'presidents' },
		{ id: 'levels', label: 'levels' },
		{ id: 'members', label: 'members and associates' }
	] as const;
	type HistoryGroup = (typeof HISTORY_GROUPS)[number]['id'];
	const groupOf = (label: string): HistoryGroup =>
		/law passed|vote (passed|failed)/.test(label)
			? 'laws'
			: /president/.test(label)
				? 'presidents'
				: /level/.test(label)
					? 'levels'
					: 'members';
	let historyShown = $state<Record<HistoryGroup, boolean>>({
		laws: true,
		presidents: true,
		levels: true,
		members: true
	});
	const history = $derived(data.milestones.filter((m) => m.kind === 'federation').toReversed());
	const shownHistory = $derived(history.filter((m) => historyShown[groupOf(m.label)]));
	// --- candidates (#lib/federationCandidates.ts) ---
	type CandidateRow = NonNullable<typeof v>['candidates'][number];
	const HIDE_KEY = 'federation-hide-unavailable';
	let hideUnavailable = $state(false);
	onMount(() => {
		hideUnavailable = recall(HIDE_KEY) === '1';
	});
	const rememberHide = () => keep(HIDE_KEY, hideUnavailable ? '1' : '0');
	const unavailableCount = $derived((v?.candidates ?? []).filter((c) => c.unavailable).length);
	const shownCandidates = $derived(
		(v?.candidates ?? []).filter((c) => !hideUnavailable || !c.unavailable)
	);
	// their strength against ours: green where we are stronger
	const STEP_TONE: Record<string, string> = {
		pathetic: 'text-green-700 dark:text-green-400',
		inferior: 'text-green-700 dark:text-green-400',
		superior: 'text-red-600',
		overwhelming: 'text-red-600'
	};
	const STEP_NOTE =
		'theirs against ours, one ratio threshold for every area (RELATIVE_POWER_*): the game rates each area its own way, so a step may differ (docs/open-points.md)';
	const STEP_RANK: Record<string, number> = {
		pathetic: 0,
		inferior: 1,
		equivalent: 2,
		superior: 3,
		overwhelming: 4
	};
	const standingText = (c: CandidateRow) =>
		[
			c.federation ? `in ${c.federation}` : null,
			c.associate === 'ours'
				? 'our associate'
				: c.associate === 'other'
					? 'associate of another federation'
					: null,
			c.overlord
				? `subject of ${c.overlord.us ? 'us' : c.overlord.name}${c.overlord.member && !c.overlord.us ? ' (a member)' : ''}`
				: null
		]
			.filter(Boolean)
			.join(', ') || '–';
	const MATCH_SCORE: Record<string, number> = { same: 2, near: 1, opposed: -2, none: 0 };
	const MATCH_TONE: Record<string, string> = {
		same: 'rounded bg-green-100 px-1 text-green-900 dark:bg-green-900 dark:text-green-100',
		near: 'rounded bg-green-50 px-1 text-green-800 dark:bg-green-950 dark:text-green-200',
		opposed: 'text-red-600',
		apart: 'text-red-600'
	};
	const authorityName = (k: string) => pretty(k.replace(/^auth_/, ''));
	const ethicName = (k: string) => pretty(k.replace(/^ethic_/, ''));
	const chanceValue = (x: Chance) =>
		x.possible === false ? -10000 : (x.offer?.total ?? (x.applies ? -5000 : null));
	const stepValue = (c: CandidateRow, a: Area) =>
		c.power ? c.power[a] : c.steps[a] ? STEP_RANK[c.steps[a]] : null;
	const candidateColumns: Column<CandidateRow>[] = $derived([
		{ id: 'name', label: 'Empire', value: (c) => c.name },
		{
			id: 'first',
			label: v?.federation ? 'Invite' : 'Form / join',
			value: (c) => chanceValue(c.first),
			cell: firstCell,
			desc: true,
			title: v?.federation ? 'invite it into our federation' : `${KIND.form} it, or ${KIND.join}`
		},
		...(v?.federation
			? [
					{
						id: 'association',
						label: 'Associate',
						value: (c: CandidateRow) => chanceValue(c.association),
						cell: associationCell,
						desc: true,
						title: 'offer it association status with our federation'
					}
				]
			: []),
		{
			id: 'standing',
			label: 'Federation, overlord',
			value: (c) => (c.federation === undefined ? null : standingText(c)),
			cell: standingCell
		},
		{
			id: 'authority',
			label: 'Authority',
			value: (c) => (c.authority ? authorityName(c.authority.key) : null),
			cell: authorityCell,
			title: 'highlighted: ours; red: a gestalt beside a non-gestalt empire (they share no ethics)'
		},
		{
			id: 'ethics',
			label: 'Ethics',
			// most shared first: each shared ethic 2, our pole at another strength 1, an opposite −2
			value: (c) =>
				c.ethics ? c.ethics.reduce((t, e) => t + (MATCH_SCORE[e.match ?? 'none'] ?? 0), 0) : null,
			cell: ethicsCell,
			desc: true,
			title:
				'highlighted: an ethic we hold; lighter: our ethic at another strength; red: the opposite of ours (opposing ethics cost the federation cohesion)'
		},
		{
			id: 'ideology',
			label: 'Ideology',
			value: (c) => c.ideology?.name ?? null,
			cell: ideologyCell,
			title: 'highlighted: our ideology'
		},
		{ id: 'systems', label: 'Systems', value: (c) => c.systems, right: true, desc: true },
		{ id: 'colonies', label: 'Colonies', value: (c) => c.colonies, right: true, desc: true },
		...(data.numbers
			? [
					{
						id: 'pops',
						label: 'Pops',
						value: (c: CandidateRow) => c.pops,
						right: true,
						desc: true
					},
					{
						id: 'sprawl',
						label: 'Sprawl',
						value: (c: CandidateRow) => c.sprawl,
						right: true,
						desc: true
					}
				]
			: []),
		{
			id: 'military',
			label: '≈ Military',
			value: (c) => stepValue(c, 'military'),
			cell: militaryCell,
			desc: true
		},
		{
			id: 'economy',
			label: '≈ Economy',
			value: (c) => stepValue(c, 'economy'),
			cell: economyCell,
			desc: true
		},
		{
			id: 'tech',
			label: '≈ Tech',
			value: (c) => stepValue(c, 'tech'),
			cell: techCell,
			desc: true,
			title: STEP_NOTE
		},
		{ id: 'intel', label: 'Intel', value: (c) => c.intel, right: true, desc: true }
	]);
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
									</span>{#if v.xp.eta}{` · ≈ level ${v.xp.eta.level} on ${v.xp.eta.date} (in ${months(v.xp.eta.months)})`}{/if}
								</div>
							{/if}
						</dd>
						<dt class="text-gray-500">Cohesion</dt>
						<dd class={f.cohesion < 0 ? 'text-red-600' : ''}>{fmt(f.cohesion)} (−100 … 100)</dd>
						<dt class="text-gray-500">President</dt>
						<dd>
							{nameOfMember(f.president)}{#if f.succession.type}<span class="text-gray-500">
									{` · ${pretty(f.succession.type)}, ${termText(f.succession.term)}`}
								</span>{/if}
						</dd>
						<dt class="text-gray-500">Presidency</dt>
						<dd>
							last change {f.succession.last ?? '?'}{#if v.presidency}<span
									title="a term runs its years of 360 days from the last change (the succession law); ≈"
								>
									{` · next ≈ ${v.presidency.date} (in ${months(v.presidency.months)})${v.presidency.to ? `, to ${v.presidency.to}` : ''}`}
								</span>{:else}<span class="ml-1 text-gray-500">
									· next: decided at the time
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
						<dt
							class="cursor-help text-gray-500 underline decoration-dotted"
							title="envoys assigned to the federation: the game calls them delegates"
						>
							Delegates
						</dt>
						<dd>
							{#if v.envoys.length}{v.envoys.map((e) => e.name).join(', ')}{:else}none assigned{/if}
							<div class="text-xs text-gray-500">
								each: {v.envoyEffect.cohesion === null
									? '? cohesion a month (from the next extraction release)'
									: `+${fmt(v.envoyEffect.cohesion)} cohesion a month`} (FEDERATION_ENVOY_BASE_EFFECT,
								before their traits){#each v.envoyEffect.perks as g, i (i)}<span class="mx-1">
										·
									</span><Effects explanation={g.effects} />{/each}
							</div>
						</dd>
						{#if v.associates.length}
							<dt class="text-gray-500">Associates</dt>
							<dd>
								{#each v.associates as a, i (a.id)}{i ? ', ' : ''}{a.name}{#if a.invite}<span
											class="ml-1"
										>
											{@render chanceCell(a.invite, 'invite', a.id)}
										</span>{/if}{/each}
								<div class="text-xs text-gray-500">invite into the federation: ≈ acceptance</div>
							</dd>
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

	{#if f}
		<h2 class="mb-2 text-xl font-semibold">History</h2>
		<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
			<p class="mb-2 text-gray-500">
				What changed between saves, dated to the first save that shows it (a presidency to its day).
				A law that changed means a vote passed; ≈ a vote failed: a category's cooldown began with
				its law unchanged.
			</p>
			<div class="mb-2 flex flex-wrap gap-3">
				{#each HISTORY_GROUPS as g (g.id)}
					<label class="flex items-center gap-1">
						<input type="checkbox" bind:checked={historyShown[g.id]} />
						{g.label} ({history.filter((m) => groupOf(m.label) === g.id).length})
					</label>
				{/each}
			</div>
			{#if shownHistory.length}
				<ul class="space-y-0.5">
					{#each shownHistory as m, i (i)}
						<li>
							<span class="text-gray-500 tabular-nums">{m.date}</span>
							<span class="ml-2">{m.label.replace(/^federation:? ?/, '')}</span>
						</li>
					{/each}
				</ul>
			{:else}<p class="text-gray-500">Nothing yet.</p>{/if}
		</section>
	{/if}

	<h2 class="mb-2 text-xl font-semibold">Candidates</h2>
	<section class="mb-6 rounded border border-gray-200 p-3 text-sm dark:border-gray-800">
		{#if !v.candidates.length}
			<p class="text-gray-500">No empire we talk to could be offered anything now.</p>
		{:else}
			<p class="mb-2 text-gray-500">
				Every empire we talk to, as far as our intel on it shows: government from intel 10,
				federation and overlord from 20, size and strength from 30 (strength as the game words it:
				theirs against ours). {data.advice
					? '≈ Their acceptance, as the game’s offer tooltip sums it; not counted: shared threat, conqueror difference, crisis; above 0 is no promise.'
					: 'How each would take an offer shows with the federation spoiler in ⚙.'}
			</p>
			{#if unavailableCount}
				<label class="mb-2 flex items-center gap-1">
					<input type="checkbox" bind:checked={hideUnavailable} onchange={rememberHide} /> hide
					those we surely cannot offer anything ({unavailableCount})
				</label>
			{/if}
			<div class="overflow-x-auto">
				<SortTable
					rows={shownCandidates}
					columns={candidateColumns}
					key={(c) => c.id}
					rowClass={(c) => (c.unavailable ? 'opacity-60' : '')}
				/>
			</div>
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

{#snippet chanceCell(c: Chance, kind: OfferKind | null, id: number)}{#if c.possible === false}<span
			class="text-red-600 dark:text-red-400"
		>
			{c.why ?? 'not possible now'}
		</span>{:else if c.offer}<span
			class="cursor-help tabular-nums {c.offer.total > 0
				? 'text-green-700 dark:text-green-400'
				: 'text-red-600'}"
			title={c.offer.terms.map(termLine).join('; ')}
		>
			≈ {signed(c.offer.total)}
		</span>{#if c.possible === null}<span
				class="text-gray-500"
				title="the save cannot tell whether the game allows it"
			>
				?
			</span>{/if}{#if kind && kind !== 'join'}<AddGoal
				kind="federation_member"
				target={{ country: id }}
			/>{/if}{:else if !c.applies}<span class="text-gray-500">{c.why}</span>{:else}<span
			class="text-gray-500"
		>
			?
		</span>{/if}{/snippet}
{#snippet authorityCell(c: CandidateRow)}{#if c.authority}<span
			class={MATCH_TONE[c.authority.match ?? ''] ?? ''}
		>
			{authorityName(c.authority.key)}
		</span>{/if}{/snippet}
{#snippet ethicsCell(c: CandidateRow)}{#each c.ethics ?? [] as e, i (e.key)}{#if i}<span
				class="mr-1"
			>
				,
			</span>{/if}<span class={MATCH_TONE[e.match ?? ''] ?? ''}>
			{ethicName(e.key)}
		</span>{/each}{/snippet}
{#snippet ideologyCell(c: CandidateRow)}{#if c.ideology}<span
			class={c.ideology.ours ? MATCH_TONE.same : ''}
		>
			{c.ideology.name}
		</span>{/if}{/snippet}
{#snippet firstCell(c: CandidateRow)}{@render chanceCell(c.first, c.kind, c.id)}{/snippet}
{#snippet associationCell(c: CandidateRow)}{@render chanceCell(c.association, null, c.id)}{/snippet}
{#snippet standingCell(c: CandidateRow)}{#if c.federation === undefined}<span
			class="text-gray-500"
			title="needs diplomacy intel (20)"
		>
			?
		</span>{:else}{standingText(c)}{/if}{/snippet}
{#snippet stepCell(c: CandidateRow, area: Area)}{#if c.power}<span title={c.steps[area] ?? ''}>
			{fmt(c.power[area])}
		</span>{:else if c.steps[area]}<span class={STEP_TONE[c.steps[area]] ?? ''}>
			{pretty(c.steps[area])}
		</span>{:else}<span class="text-gray-500">?</span>{/if}{/snippet}
{#snippet militaryCell(c: CandidateRow)}{@render stepCell(c, 'military')}{/snippet}
{#snippet economyCell(c: CandidateRow)}{@render stepCell(c, 'economy')}{/snippet}
{#snippet techCell(c: CandidateRow)}{@render stepCell(c, 'tech')}{/snippet}

{#snippet laws(cats: CategoryRow[])}
	{#each cats as c (c.category)}
		<div class="mb-3">
			<h3 class="font-semibold">{c.name}</h3>
			{#if c.granted}
				<p class="ml-2 text-xs text-green-700 dark:text-green-400">
					in effect anyway: a perk of our federation type grants it to all members — enabling it by
					law adds nothing
				</p>
			{/if}
			<ul class="ml-2">
				{#each c.laws as l (l.key)}
					<li
						class="flex flex-wrap items-baseline gap-x-2 {later(l) ? 'opacity-50' : ''}"
						title={later(l) ? 'not open to us yet: our federation level is too low' : undefined}
					>
						<span class={STATE[l.state].tone} title={l.description ?? ''}>{l.name}</span>
						{#if c.granted && l.state !== 'in_force' && /_no$/.test(l.key)}
							<span
								class="text-xs text-red-600"
								title="its on_enact sets the federation setting to no (4.6 common/federation_laws)"
							>
								passing it switches off what the perk grants
							</span>
						{/if}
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
