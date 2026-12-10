// The astral tab (`/astral`): what each astral action costs now and whether it can be taken, as
// the game's Astral Actions window shows it (data DB `astral_action`, the save's
// `astral_actions_usage_states_array`). Pure.

import { toDays } from './events.ts';
import { addGameDays } from './series.ts';
import type { MapMarker } from './mapLayers.ts';
import type {
	AstralActionDef,
	AstralActionUse,
	AstralCost,
	AstralRift,
	AstralRiftDef,
	Resources,
	Snapshot
} from './types.ts';

type VarCheck = { variable: string; op: string; value: number };

const isVarCheck = (w: AstralCost['when']): w is VarCheck =>
	w !== null && typeof w === 'object' && 'variable' in w;

/** The country variables the costs read (scaled costs' counters, conditional costs' checks). */
export function astralVariables(actions: AstralActionDef[]): string[] {
	return [
		...new Set(
			actions.flatMap((a) =>
				a.costs.flatMap((c) => [
					...(c.scaled?.variable ? [c.scaled.variable] : []),
					...(isVarCheck(c.when) ? [c.when.variable] : [])
				])
			)
		)
	].sort();
}

function compare(v: number, op: string, n: number): boolean {
	switch (op) {
		case '<':
			return v < n;
		case '<=':
			return v <= n;
		case '>':
			return v > n;
		case '>=':
			return v >= n;
		case '!=':
			return v !== n;
		default:
			return v === n;
	}
}

/**
 * What an action costs now: every `cost` block whose condition holds, summed. A scaled amount is
 * × min(max, base + increase × the variable); Lateral Artifacting's also × the relic triumph
 * cooldown's days left / base_days, rounded up (`lateral_artifacting_cost`), and nothing without
 * that cooldown. A variable the save leaves out is 0. Null when a block's condition is not a
 * variable check (unknown).
 */
export function costNow(
	a: Pick<AstralActionDef, 'costs'>,
	vars: Record<string, number>,
	triumphDaysLeft: number | null
): Resources | null {
	const out: Resources = {};
	for (const c of a.costs) {
		if (c.when !== null && !isVarCheck(c.when)) return null;
		if (isVarCheck(c.when) && !compare(vars[c.when.variable] ?? 0, c.when.op, c.when.value))
			continue;
		let mult = 1;
		if (c.scaled) {
			const used = c.scaled.variable ? (vars[c.scaled.variable] ?? 0) : 0;
			mult = c.scaled.base + c.scaled.increase * used;
			if (c.scaled.max !== null) mult = Math.min(c.scaled.max, mult);
			if (c.scaled.base_days)
				mult = Math.max(0, Math.ceil((mult * (triumphDaysLeft ?? 0)) / c.scaled.base_days));
		}
		for (const [r, v] of Object.entries(c.resources)) out[r] = (out[r] ?? 0) + v * mult;
	}
	return out;
}

export type ActionState =
	| { kind: 'locked'; needs: number } // fewer completed rifts than its threshold
	| { kind: 'used up' } // usages 0: taken as often as it can be
	| { kind: 'cooldown'; until: string; days: number }
	| { kind: 'ready' };

/** Where an action stands: locked, used up, cooling down, or ready (affordable or not aside). */
export function actionState(
	a: Pick<AstralActionDef, 'unlockThreshold'>,
	use: AstralActionUse | undefined,
	completed: number,
	date: string
): ActionState {
	if (completed < a.unlockThreshold && use?.unlocked !== true)
		return { kind: 'locked', needs: a.unlockThreshold };
	if (use?.usages === 0) return { kind: 'used up' };
	if (use?.nextUsable && use.nextUsable > date)
		return { kind: 'cooldown', until: use.nextUsable, days: toDays(use.nextUsable) - toDays(date) };
	return { kind: 'ready' };
}

/** Whether the stockpile covers a cost. */
export const affordable = (cost: Resources, stock: Resources): boolean =>
	Object.entries(cost).every(([r, v]) => (stock[r] ?? 0) >= v);

/** The day an astral rift's next roll comes (days_left from the save's date). */
export const nextRoll = (date: string, daysLeft: number | null): string | null =>
	daysLeft === null ? null : addGameDays(date, daysLeft);

/**
 * Whether we may send a science ship into a rift (`common/game_rules/00_rules.txt`): in our own
 * space always; outside it only a nomad or a Riftworld origin (`can_explore_rifts_outside_borders`),
 * in a system nobody owns, or — a nomad only — one whose owner has a research agreement with us
 * (the owner then gets research and threads, "Astral Partnership", nomads_events_1.txt).
 */
export function riftAccess(
	owner: number | null,
	us: { id: number; nomadic: boolean; origin: string | null; researchPartners: Set<number> }
): { ok: boolean; why: string } {
	if (owner === us.id) return { ok: true, why: 'in our space' };
	const outside = us.nomadic || us.origin === 'origin_riftworld';
	if (!outside) return { ok: false, why: 'outside our borders' };
	if (owner === null) return { ok: true, why: 'in unclaimed space' };
	if (us.nomadic && us.researchPartners.has(owner))
		return { ok: true, why: 'research agreement with the owner' };
	return {
		ok: false,
		why: us.nomadic ? 'needs a research agreement with the owner' : 'in another empire’s space'
	};
}

type Us = Parameters<typeof riftAccess>[1];

/**
 * The maps tab's astral rifts (found): those the newest reading lists — ours, explored or being
 * explored, and those waiting for an explorer that we know of — seen at the first save listing
 * them, done (finished) at the first save showing it. A waiting rift's type is unknown until
 * entered; its detail says whether we may enter it (`riftAccess`). `saves` oldest first.
 */
export function riftMarkers(
	saves: Pick<Snapshot, 'date' | 'astral'>[],
	us: Us,
	names: Record<string, AstralRiftDef>,
	ownerName: (id: number | null) => string
): (MapMarker & { layer: 'rifts' })[] {
	const read = saves.filter((s) => s.astral);
	const newest = read.at(-1)?.astral;
	if (!newest) return [];
	const first = new Map<number, string>();
	const finished = new Map<number, string>();
	for (const s of read)
		for (const r of s.astral!.rifts) {
			if (!first.has(r.id)) first.set(r.id, s.date);
			if (r.status === 'finished' && !finished.has(r.id)) finished.set(r.id, s.date);
		}
	const detail = (r: AstralRift): string => {
		const where =
			r.owner === null
				? 'unclaimed space'
				: r.owner === us.id
					? 'our space'
					: `${ownerName(r.owner)}’s space`;
		if (r.status === 'finished') return 'astral rift, explored';
		if (r.status === 'in_progress') return `astral rift being explored, in ${where}`;
		const a = riftAccess(r.owner, us);
		return `astral rift waiting for an explorer, in ${where}: ${a.ok ? 'open to us' : `closed to us (${a.why})`}`;
	};
	return newest.rifts.flatMap((r) =>
		typeof r.systemId !== 'number'
			? []
			: [
					{
						layer: 'rifts' as const,
						systemId: r.systemId,
						label:
							names[r.type]?.name ??
							(r.type ? r.type.replace(/_/g, ' ') : 'Astral Rift (not entered)'),
						detail: detail(r),
						difficulty: r.status === 'waiting_for_explorer' ? null : r.difficulty || null,
						seen: first.has(r.id)
							? { date: first.get(r.id)!, by: first.get(r.id) === read[0].date }
							: null,
						done: r.status === 'finished',
						doneAt: finished.get(r.id) ?? null,
						ongoing: r.status === 'in_progress',
						progress: r.status === 'in_progress' && r.clues !== null ? `${r.clues} clues` : null
					}
				]
	);
}
