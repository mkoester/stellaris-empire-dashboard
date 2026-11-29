import type { FederationData } from './federationData.ts';
import { describe, evaluate, type Facts } from './triggers.ts';
import type { Federation } from './types.ts';

// Which federation laws we could propose now, and the scopes their conditions are read in.
// A law's `potential` and `allow` are in the federation's scope (`has_federation_law`,
// `has_modifier = federation_law_category_<x>_cooldown`, `federation_level`); a category changed
// is closed for 3600 days by that modifier, which the save keeps as the federation's
// `timed_modifier` (Roaming Cybergang 2243.08.02: succession term, 1715 days left). A law above
// the centralization in force waits for it (`required_centralization` against the in-force
// centralization law's `unlocks_centralization`). Pure.

// events/federations_vote_events.txt fedvote.2: a failed law vote, halved by the
// `failed_vote_half_price` setting (level 4 perk `cohesion_failed_vote_1`)
export const FAILED_VOTE_COHESION = -10;
export const CENTRALIZATION = 'law_category_centralization';

/** The federation's scope: what its laws test. `base` lends the galaxy-wide facts (DLCs, flags). */
export function federationScope(fed: Federation, base: Facts): Facts {
	return {
		...base,
		government: [],
		origin: null,
		governmentType: null,
		policyFlags: [],
		countryFlags: [],
		traditions: [],
		perks: [],
		techs: [],
		federation: true,
		federationLaws: Object.values(fed.laws),
		federationType: fed.type,
		federationLevel: fed.level,
		federationCohesion: fed.cohesion,
		federationCohesionGrowth: null, // not in the save; the engine sums it
		federationFlags: fed.flags,
		modifiers: fed.cooldowns.map((c) => c.modifier),
		scopes: undefined
	};
}

/** A member's scope as its vote weighs a law: its identity plus federation, role and the proposer. */
export function voterScope(
	identity: Facts,
	o: {
		president: boolean;
		personality: string | null;
		subject: boolean;
		subjects: number | null; // how many subjects it has
		fromStep: string | null; // relative_power of the proposer against it
	},
	federation: Facts,
	proposer: Facts
): Facts {
	return {
		...identity,
		federation: true,
		federationLeader: o.president,
		aiPersonality: o.personality,
		subject: o.subject,
		subjectCount: o.subjects,
		relativePower: { from: o.fromStep },
		scopes: { federation, from: proposer }
	};
}

/** The centralization in force: its law's level (1 minimal … 5 very high), 0 without one. */
export function centralization(fed: Federation, data: FederationData): number {
	const law = fed.laws[CENTRALIZATION];
	return (law ? data.laws[law]?.unlocksCentralization : null) ?? 0;
}

export type LawState =
	'in_force' | 'proposable' | 'cooldown' | 'centralization' | 'blocked' | 'unknown';

export type LawStatus = {
	key: string;
	state: LawState;
	until?: string; // cooldown: when the category opens
	needs?: number; // centralization: the level it needs
	why?: string; // blocked: the condition that fails
	passCohesion: number | null; // cohesion it costs if it passes (once)
	failCohesion: number; // … and if the vote fails
	growth: number | null; // cohesion a month while in force
};

/** The cooldown modifier a category's change sets: `federation_law_category_<x>_cooldown`. */
export const cooldownOf = (category: string) => `federation_${category}_cooldown`;

/**
 * Each category's laws this federation can have, with where each stands. Laws for another
 * federation type, or whose `potential` fails, are left out.
 */
export function lawStatuses(
	fed: Federation,
	data: FederationData,
	scope: Facts
): { category: string; name: string; laws: LawStatus[] }[] {
	const level = centralization(fed, data);
	const fail = FAILED_VOTE_COHESION * (fed.failedVoteHalfPrice ? 0.5 : 1);
	return Object.entries(data.categories).flatMap(([category, c]) => {
		const cooldown = fed.cooldowns.find((x) => x.modifier === cooldownOf(category));
		const laws = c.laws.flatMap((key): LawStatus[] => {
			const law = data.laws[key];
			if (!law || (law.types && !law.types.includes(fed.type))) return [];
			const inForce = fed.laws[category] === key;
			if (!inForce && evaluate(law.potential, scope) === false) return [];
			const costs = {
				passCohesion: law.enactCohesion,
				failCohesion: fail,
				growth: law.cohesionGrowth
			};
			if (inForce) return [{ key, state: 'in_force', ...costs }];
			if (cooldown) return [{ key, state: 'cooldown', until: cooldown.until, ...costs }];
			if ((law.requiredCentralization ?? 0) > level)
				return [{ key, state: 'centralization', needs: law.requiredCentralization ?? 0, ...costs }];
			const allowed = evaluate(law.allow, scope);
			if (allowed === false) return [{ key, state: 'blocked', why: describe(law.allow), ...costs }];
			return [{ key, state: allowed === null ? 'unknown' : 'proposable', ...costs }];
		});
		return laws.length > 1 ? [{ category, name: c.name, laws }] : [];
	});
}

/** What the planner's federation goals read of the federation tab (#lib/server/federation.ts). */
export type FederationPlan = {
	president: boolean;
	nextLevel: { level: number; experience: number } | null;
	laws: Record<
		string,
		Pick<LawStatus, 'state' | 'until' | 'needs' | 'why'> & { outlook: string | null }
	>;
	offers: Record<number, { total: number; kind: string }>; // only with the federation spoiler
	typeAllowed: Record<string, boolean | null>;
};
