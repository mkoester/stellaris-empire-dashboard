import { levelOf } from './diplomacy.ts';
import type { EthicAxis } from './types.ts';
import type { Offer } from './federationAccept.ts';
import { relativeStep, type Power, type PowerRules } from './federationVotes.ts';

// The federation tab's candidates: every empire we talk to, with whether we could invite it into
// our federation or offer it association status, and what we know of it — only as far as our
// intel on it goes (common/intel_levels, common/intel_categories, 4.6): authority, ethics and
// civics at government intel 1 (intel 10); its federation and overlord at diplomacy intel 1
// (intel 20); relative power per area and its systems and colonies at economy intel 1 (intel 30;
// the subjects tab's rule). Exact power, sprawl and pops only with the `federationNumbers` cheat.
// The acceptance and whether the game would allow the offer come with the `federationAdvice`
// spoiler. Pure.

export type Area = 'military' | 'economy' | 'tech';
export const AREAS: Area[] = ['military', 'economy', 'tech'];

/** Their power in one area against ours, as the game words it ("superior": they are). */
export function areaStep(theirs: Power | null, ours: Power | null, r: PowerRules | null, a: Area) {
	if (!theirs || !ours || !r) return null;
	const only = (p: Power): Power => ({
		military: a === 'military' ? p.military : 0,
		economy: a === 'economy' ? p.economy : 0,
		tech: a === 'tech' ? p.tech : 0
	});
	return relativeStep(only(theirs), only(ours), { ...r, fleet: 1, economy: 1, tech: 1 });
}

/** Whether an offer can be made: true, false (sure), or null (the save cannot tell). */
export type Chance = {
	applies: boolean; // association without a federation of ours does not
	possible: boolean | null;
	why: string | null;
	offer: Offer | null;
};

export type Standing = {
	ourFederation: boolean;
	federation: string | null; // the federation it belongs to
	associateOf: 'ours' | 'other' | null;
	overlord: { name: string; member: boolean; us: boolean } | null;
};

/**
 * Inviting it into our federation (or forming one with it): an empire in a federation cannot be;
 * a subject only by its overlord, from within the federation (the action's `potential` and
 * `possible`); else the game's conditions as far as the save tells (`offer.possible`).
 */
export function inviteChance(st: Standing, o: Offer | null): Chance {
	if (st.federation)
		return { applies: true, possible: false, why: `already in ${st.federation}`, offer: null };
	if (st.overlord && !st.overlord.us)
		return {
			applies: true,
			possible: false,
			why: st.overlord.member
				? `subject of ${st.overlord.name}: only its overlord can invite it`
				: `subject of ${st.overlord.name}`,
			offer: null
		};
	return fromOffer(o);
}

/** Offering it association status: only a federation can, and not to a member of one. */
export function associateChance(st: Standing, o: Offer | null): Chance {
	if (!st.ourFederation)
		return { applies: false, possible: null, why: 'we have no federation', offer: null };
	if (st.associateOf === 'ours')
		return { applies: true, possible: false, why: 'our associate already', offer: null };
	if (st.federation)
		return { applies: true, possible: false, why: `already in ${st.federation}`, offer: null };
	return fromOffer(o);
}

const fromOffer = (o: Offer | null): Chance => ({
	applies: true,
	possible: o?.possible ?? null,
	why:
		o?.possible === false
			? 'the game’s conditions fail (trust or opinion, embassy, civics such as Inward Perfection or Fanatic Purifiers)'
			: null,
	offer: o
});

/** Sure to be unavailable: every offer that applies is impossible for certain. */
export const surelyUnavailable = (chances: Chance[]) => {
	const apply = chances.filter((c) => c.applies);
	return apply.length > 0 && apply.every((c) => c.possible === false);
};

/** Whether our intel on it opens a category (its first level: intel 10, 20, 30). */
export const knows = (intel: number, category: 'government' | 'diplomacy' | 'economy') =>
	levelOf(intel, category) >= 1;

/**
 * Without the `federationAdvice` spoiler: no acceptance and no verdict of the game's conditions —
 * only a reason our diplomacy intel shows (in a federation, a subject); none without that intel.
 */
export function withoutAdvice(c: Chance, diplomacyIntel: boolean): Chance {
	return c.offer === null && c.possible === false && diplomacyIntel
		? c
		: { ...c, possible: null, why: c.applies ? null : c.why, offer: null };
}

/** How one of their ethics stands to ours: held by us, our pole at another strength, the opposite pole. */
export type EthicMatch = 'same' | 'near' | 'opposed' | null;

export function ethicMatch(
	theirs: string,
	ours: string[],
	axes: Record<string, EthicAxis>
): EthicMatch {
	if (ours.includes(theirs)) return 'same';
	const t = axes[theirs];
	if (!t || t.axis === 'hive') return null;
	for (const o of ours) {
		const a = axes[o];
		if (a?.axis !== t.axis) continue;
		return Math.sign(a.pos) === Math.sign(t.pos) ? 'near' : 'opposed';
	}
	return null;
}

const GESTALT = ['auth_hive_mind', 'auth_machine_intelligence'];

/** Their authority against ours: the same, a gestalt beside a non-gestalt (no shared ethics), or neither. */
export function authorityMatch(theirs: string, ours: string | null): 'same' | 'apart' | null {
	if (!ours) return null;
	if (theirs === ours) return 'same';
	return GESTALT.includes(theirs) !== GESTALT.includes(ours) ? 'apart' : null;
}
