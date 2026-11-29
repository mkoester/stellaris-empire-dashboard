import type { DiploAction } from './federationData.ts';
import { weigh, type Power, type PowerRules } from './federationVotes.ts';
import { evaluate, type Facts } from './triggers.ts';
import type { AiIntel, GameData } from './types.ts';
import type { AiWeight } from './votes.ts';

// Whether an AI would take a federation offer (≈, 4.6 files): inviting it into our federation
// (or forming one with it: `action_invite_to_federation` from outside one), and asking to join its
// federation (`action_ask_to_join_federation`). The action's AI_acceptance_base_value and scripted
// `ai_acceptance` (ideology), plus the engine's own terms from the NAI defines
// FEDERATION_ACCEPTANCE_*: their opinion of us × OPINION_FACTOR, attitude (ALLIANCE / COEXIST /
// OTHER_ATTITUDE), SHARED_RIVAL per rival, RELATIVE_STRENGTH_FACTOR per 1× we are stronger (capped
// at RELATIVE_STRENGTH_MAX), border distance × DISTANCE_MULT; forming, the federation type's
// `ai_weight` ("AI desirability of forming/accepting this federation type", 00_example.txt).
// Not counted, as the save does not answer them: shared threat, conqueror difference, crisis.
// Pure.

export type OfferKind = 'invite' | 'join' | 'form';

export const OFFER_ACTION: Record<OfferKind, string> = {
	invite: 'action_invite_to_federation',
	form: 'action_invite_to_federation',
	join: 'action_ask_to_join_federation'
};

export type Term = { label: string; value: number | null }; // null: not known
export type Offer = {
	terms: Term[];
	total: number; // the known terms
	open: string[]; // terms the save does not answer, left out of the total
	possible: boolean | null; // the action's `possible`, as far as the save tells
};

export type Candidate = {
	ai: AiIntel; // their view of us
	identity: Facts; // theirs, with `from` = us in its scopes
	borderRange: number | null | undefined; // undefined: no relation of ours to them
	sharedRivals: number | null;
	power: Power | null;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** How an AI would weigh the offer, term by term as its tooltip lists them (≈). */
export function offer(
	kind: OfferKind,
	c: Candidate,
	us: { power: Power | null },
	data: Pick<GameData, 'defines' | 'attitudes'>,
	action: DiploAction | undefined,
	rules: PowerRules | null,
	typeWeight: AiWeight | null = null
): Offer {
	const d = (k: string) => data.defines[`FEDERATION_ACCEPTANCE_${k}`] ?? null;
	const times = (f: number | null, v: number | null | undefined) =>
		f === null || v === null || v === undefined ? null : f * v;
	const att = c.ai.attitude ? data.attitudes[c.ai.attitude] : undefined;
	const attitude =
		att?.alliance === undefined
			? null
			: att.alliance
				? d('ATTITUDE_ALLIANCE')
				: att.coexist
					? d('ATTITUDE_COEXIST')
					: d('OTHER_ATTITUDE');
	const strength = (() => {
		const [f, max] = [d('RELATIVE_STRENGTH_FACTOR'), d('RELATIVE_STRENGTH_MAX')];
		if (!rules || !us.power || !c.power || f === null || max === null) return null;
		const total = (p: Power) =>
			rules.fleet * p.military + rules.economy * p.economy + rules.tech * p.tech;
		const theirs = total(c.power);
		return theirs > 0 ? clamp((total(us.power) / theirs - 1) * f, -max, max) : max;
	})();
	const terms: Term[] = [
		{ label: 'base', value: action?.base ?? null },
		{ label: 'their opinion of us', value: times(d('OPINION_FACTOR'), c.ai.opinion) },
		{ label: `attitude (${att?.name ?? c.ai.attitude ?? '?'})`, value: attitude },
		{ label: 'shared rivals', value: times(d('SHARED_RIVAL'), c.sharedRivals) },
		{ label: 'relative strength', value: strength },
		{
			label: c.borderRange === null ? 'border distance (no border)' : 'border distance',
			value: c.borderRange === undefined ? null : times(d('DISTANCE_MULT'), c.borderRange ?? 0)
		}
	];
	// the action's scripted part and, forming, the type's: each modifier that holds or may hold
	for (const w of [action?.aiAcceptance ?? null, kind === 'form' ? typeWeight : null]) {
		if (!w) continue;
		for (const t of weigh(w, c.identity).terms)
			if (t.add !== 0) terms.push({ label: t.label, value: t.value });
	}
	return {
		terms,
		total: terms.reduce((n, t) => n + (t.value ?? 0), 0),
		open: terms.filter((t) => t.value === null).map((t) => t.label),
		possible: action?.possible ? evaluate(action.possible, c.identity) : null
	};
}
