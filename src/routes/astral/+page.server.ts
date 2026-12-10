import { error } from '@sveltejs/kit';
import { actionState, affordable, costNow, nextRoll, riftAccess } from '#lib/astral.ts';
import { toDays } from '#lib/events.ts';
import { facts } from '#lib/government.ts';
import { getGameData } from '#lib/server/app.ts';
import { branch } from '#lib/server/branch.ts';
import { display } from '#lib/server/settings.ts';
import { evaluate } from '#lib/triggers.ts';

// The game's Astral Actions window (the Relics window's fourth tab): each action this empire may
// take (its `potential`), what it costs now, how many completed astral rifts unlock it, and
// whether it is ready or cooling down; then the astral rifts we explore, and the rift types
// entered. The types never entered are a spoiler (`astralRiftTypes`).
export function load({ url }) {
	const b = branch(url);
	if (!b) error(404, 'no save yet');
	const { snaps, ...rest } = b;
	const data = getGameData();
	const s =
		snaps.findLast((x) => x.kind === 'save' && x.astral !== null && x.astral !== undefined) ?? null;
	const a = s?.astral ?? null;
	const date = s?.date ?? '';
	const f = s ? facts(s, data.scriptedTriggers) : null;
	const vars = Object.fromEntries(
		(s?.conditionVariables ?? []).filter((v) => v.scope === 'us').map((v) => [v.name, v.value])
	);
	const triumph = (s?.countryModifiers ?? []).find((m) => m.key === 'relic_activation_cooldown');
	const triumphDaysLeft = triumph?.until ? Math.max(0, toDays(triumph.until) - toDays(date)) : null;
	const uses = new Map((a?.actions ?? []).map((u) => [u.key, u]));
	const completed = a?.completed ?? 0;
	const stock = s?.stockpile ?? {};
	const actions = data.astralActions
		// shown at all for this empire; an insight used up gives way to its upgrade
		.filter((d) => !f || evaluate(d.potential, f) !== false)
		.filter((d) => !(d.upgrade && uses.get(d.key)?.usages === 0))
		.map((d) => {
			const cost = costNow(d, vars, triumphDaysLeft);
			const allowed = f ? evaluate(d.allow, f) : null;
			return {
				key: d.key,
				name: d.name,
				description: d.description,
				threshold: d.unlockThreshold,
				cooldownDays: d.cooldownDays,
				usages: uses.get(d.key)?.usages ?? null,
				state: actionState(d, uses.get(d.key), completed, date),
				cost,
				affordable: cost ? affordable(cost, stock) : null,
				allowed
			};
		});
	const leaders = new Map((s?.leaderList ?? []).map((l) => [l.id, l.name]));
	const relations = s?.relations ?? [];
	const us = {
		id: s?.countryId ?? -1,
		nomadic: f?.nomadic === true,
		origin: s?.origin ?? null,
		researchPartners: new Set(
			relations.filter((x) => x.agreements.includes('research_agreement')).map((x) => x.countryId)
		)
	};
	const talking = new Map(
		relations.filter((x) => x.communications).map((x) => [x.countryId, x.name])
	);
	const ownerName = (id: number | null) =>
		id === null ? null : id === us.id ? 'us' : (talking.get(id) ?? 'unknown empire');
	// a rift nobody explores yet: its clues, difficulty and roll are zeros until one starts
	const waiting = (r: { status: string }) => r.status === 'waiting_for_explorer';
	const rifts = (a?.rifts ?? [])
		.filter((r) => r.status !== 'finished')
		.map((r) => ({
			owner: ownerName(r.owner),
			access: riftAccess(r.owner, us),
			id: r.id,
			name: data.astralRifts[r.type]?.name ?? (r.type || 'Astral Rift (not entered)'),
			relic: data.astralRifts[r.type]?.relic ?? null,
			status: r.status.replace(/_/g, ' '),
			difficulty: waiting(r) ? null : r.difficulty,
			clues: waiting(r) ? null : r.clues,
			nextRoll: waiting(r) ? null : nextRoll(date, r.daysLeft),
			leader: r.leader !== null ? (leaders.get(r.leader) ?? null) : null,
			log: r.log
		}));
	const entered = new Set(a?.explored ?? []);
	const spoil = display().astralRiftTypes;
	const types = Object.values(data.astralRifts)
		.filter((t) => entered.has(t.key) || (spoil && t.randomized && !(t.settledOnly && f?.nomadic)))
		.map((t) => ({ key: t.key, name: t.name, relic: t.relic, entered: entered.has(t.key) }));
	return {
		...rest,
		seenAt: s?.date ?? null,
		noData: data.astralActions.length === 0,
		completed,
		threads: stock.astral_threads ?? 0,
		triumphDaysLeft,
		actions,
		rifts,
		finished: (a?.rifts ?? []).filter((r) => r.status === 'finished').length,
		types,
		enteredCount: entered.size,
		typeCount: Object.values(data.astralRifts).filter((t) => t.randomized).length,
		spoil
	};
}
