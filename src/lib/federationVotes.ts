import { evaluate, POWER_STEPS, type Facts } from './triggers.ts';
import type { AiWeight } from './votes.ts';

// How the AI members of our federation would vote on a law we propose (4.6 files, checked in
// game 2026-11-29): `action_vote_for_federation_law` is a majority vote (`requires_unanimous_vote =
// no`) any member may propose. Each AI weighs the law by its `ai_weight` (common/federation_laws:
// `base` plus `add` modifiers, conditions in the voter's scope, `from` the proposer) and the engine
// adds FEDERATION_WEIGHT_COHESION_FACTOR × the federation's cohesion; it supports at
// FEDERATION_LAW_SUPPORT_THRESHOLD or more. The game's law tooltip ("Supporters: <empire>: 1",
// "Opposition: <empire>: −24") shows that sum less the threshold — the vote action's
// AI_acceptance_base_value −50 —, so a supporter is above 0 (Roaming Cybergang 2243.08.02,
// cohesion 100: Succession Type Random 26 + 25 − 50 = 1, Can Subjects Join Yes 26 − 25 + 25 − 50 =
// −24). Opinion of the proposer is no term. A favour adds DIPLO_ACTION_FAVOR_AI_ACCEPTANCE_VALUE
// (assumed); subjects vote with their overlord (`VOTES_WITH_OVERLORD`, not seen yet). Pure.

export type VoteRules = {
	threshold: number; // FEDERATION_LAW_SUPPORT_THRESHOLD
	cohesionFactor: number; // FEDERATION_WEIGHT_COHESION_FACTOR
	favour: number; // DIPLO_ACTION_FAVOR_AI_ACCEPTANCE_VALUE
};

/** The rules from the data DB's defines; null without them (an older data DB). */
export function voteRules(defines: Record<string, number>): VoteRules | null {
	const [threshold, cohesionFactor, favour] = [
		defines.FEDERATION_LAW_SUPPORT_THRESHOLD,
		defines.FEDERATION_WEIGHT_COHESION_FACTOR,
		defines.DIPLO_ACTION_FAVOR_AI_ACCEPTANCE_VALUE
	];
	return threshold === undefined || cohesionFactor === undefined
		? null
		: { threshold, cohesionFactor, favour: favour ?? 0 };
}

/** One line of the weighing; `value` null: whether it applies is not known. */
export type WeightTerm = { label: string; value: number | null; add: number };

export type Weighing = {
	terms: WeightTerm[]; // those that apply or may apply
	low: number; // the sum if every unknown term goes against it …
	high: number; // … and if every one goes for it
};

/**
 * An `ai_weight` model summed for one AI (`base` and the `add`s whose conditions hold; a
 * `factor` multiplies). Unknown conditions widen the range instead of guessing.
 */
export function weigh(w: AiWeight, f: Facts): Weighing {
	let [low, high] = [w.base ?? 0, w.base ?? 0];
	const terms: WeightTerm[] = [];
	for (const m of w.modifiers) {
		const holds = m.trigger === null ? true : evaluate(m.trigger, f);
		if (holds === false) continue;
		const label = m.label ?? 'unnamed';
		if (m.add !== null) {
			terms.push({ label, value: holds ? m.add : null, add: m.add });
			if (holds) [low, high] = [low + m.add, high + m.add];
			else [low, high] = [low + Math.min(0, m.add), high + Math.max(0, m.add)];
		}
		if (m.factor !== null) {
			const [a, b] = [low * m.factor, high * m.factor];
			[low, high] = holds
				? [Math.min(a, b), Math.max(a, b)]
				: [Math.min(low, a, b), Math.max(high, a, b)];
		}
	}
	return { terms, low, high };
}

export type LawVote = {
	terms: WeightTerm[]; // base (−threshold), the law's own, then cohesion
	// low/high: what the game's law tooltip shows for this member (one number once all are known)
	low: number;
	high: number;
	vote: 'for' | 'against' | null; // null: an unknown term decides it
	favours: number | null; // favours that would carry it, when it is against
};

/** How one AI member votes on the law (≈). */
export function lawVote(w: AiWeight, f: Facts, cohesion: number, rules: VoteRules): LawVote {
	const own = weigh(w, f);
	const c = cohesion * rules.cohesionFactor;
	// as the game's tooltip: the threshold taken off, a supporter above 0
	const [low, high] = [own.low + c - rules.threshold, own.high + c - rules.threshold];
	const vote = low >= 0 ? 'for' : high < 0 ? 'against' : null;
	return {
		terms: [
			{ label: 'base', value: -rules.threshold, add: -rules.threshold },
			...own.terms,
			{ label: 'Federation cohesion', value: c, add: c }
		],
		low,
		high,
		vote,
		favours: vote === 'against' && rules.favour > 0 ? Math.ceil(-high / rules.favour) : null
	};
}

/** A member of the federation, as the vote sees it. */
export type Voter = {
	id: number;
	name: string;
	weight: number | null; // its votes: 1 under equal voting, else its diplomatic weight
	facts: Facts | null; // null: we are the proposer, or a player
	overlord: number | null; // a subject votes with its overlord, when that is a member
};

export type VoterOutlook = LawVote & {
	id: number;
	name: string;
	weight: number | null;
	follows: string | null; // the overlord it votes with
};

export type LawOutlook = {
	voters: VoterOutlook[]; // the other members
	forWeight: number; // our vote included
	againstWeight: number;
	openWeight: number; // not known which way
	passes: boolean | null; // a majority of the weight for it; null when the open ones decide
	weightKnown: boolean; // every member's weight known
};

/** How the law would fare if we propose it: each other member's vote, and the result (≈). */
export function lawOutlook(
	w: AiWeight,
	voters: Voter[],
	us: { id: number; weight: number | null },
	cohesion: number,
	rules: VoteRules
): LawOutlook {
	const own = new Map(
		voters.flatMap((v) => (v.facts ? [[v.id, lawVote(w, v.facts, cohesion, rules)] as const] : []))
	);
	const byId = new Map(voters.map((v) => [v.id, v]));
	const out = voters.map((v): VoterOutlook => {
		const lord = v.overlord !== null ? byId.get(v.overlord) : undefined;
		const follows = v.overlord === us.id ? 'us' : lord ? lord.name : null;
		const mine = own.get(v.id);
		const base = mine ?? {
			terms: [],
			low: Number.NEGATIVE_INFINITY,
			high: Number.POSITIVE_INFINITY,
			vote: null,
			favours: null
		};
		const vote = v.overlord === us.id ? 'for' : lord ? (own.get(lord.id)?.vote ?? null) : base.vote;
		return { ...base, vote, id: v.id, name: v.name, weight: v.weight, follows };
	});
	const sum = (pick: (v: VoterOutlook) => boolean) =>
		out.filter(pick).reduce((n, v) => n + (v.weight ?? 1), 0);
	const forWeight = (us.weight ?? 1) + sum((v) => v.vote === 'for');
	const againstWeight = sum((v) => v.vote === 'against');
	const openWeight = sum((v) => v.vote === null);
	return {
		voters: out,
		forWeight,
		againstWeight,
		openWeight,
		passes:
			forWeight > againstWeight + openWeight
				? true
				: forWeight + openWeight <= againstWeight
					? false
					: null,
		weightKnown: us.weight !== null && voters.every((v) => v.weight !== null)
	};
}

export type Power = { military: number; economy: number; tech: number };
export type PowerRules = {
	superior: number;
	overwhelming: number;
	fleet: number;
	economy: number;
	tech: number;
};

/** The relative power rules from the defines; null without them. */
export function powerRules(d: Record<string, number>): PowerRules | null {
	const r = {
		superior: d.RELATIVE_POWER_SUPERIOR,
		overwhelming: d.RELATIVE_POWER_OVERWHELMING,
		fleet: d.RELATIVE_POWER_FLEET_MULT,
		economy: d.RELATIVE_POWER_ECONOMY_MULT,
		tech: d.RELATIVE_POWER_TECH_MULT
	};
	return Object.values(r).some((v) => v === undefined) ? null : r;
}

/**
 * `relative_power = { who = A … }` in B's scope: A's step against B (≈ — the engine's formula is
 * not in the files; this weighs the three powers by RELATIVE_POWER_*_MULT and takes the ratio
 * against RELATIVE_POWER_SUPERIOR / _OVERWHELMING, and their inverses for the weaker steps).
 */
export function relativeStep(
	a: Power | null,
	b: Power | null,
	r: PowerRules | null
): string | null {
	if (!a || !b || !r) return null;
	const total = (p: Power) => r.fleet * p.military + r.economy * p.economy + r.tech * p.tech;
	const [x, y] = [total(a), total(b)];
	if (y <= 0) return x > 0 ? 'overwhelming' : 'equivalent';
	const ratio = x / y;
	const step =
		ratio >= r.overwhelming
			? 4
			: ratio >= r.superior
				? 3
				: ratio > 1 / r.superior
					? 2
					: ratio > 1 / r.overwhelming
						? 1
						: 0;
	return POWER_STEPS[step];
}
