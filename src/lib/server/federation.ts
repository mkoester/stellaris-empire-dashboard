import { OFFER_ACTION, offer, type Offer, type OfferKind } from '#lib/federationAccept.ts';
import {
	federationScope,
	lawStatuses,
	levelChange,
	voterScope,
	type FederationPlan,
	type LawStatus
} from '#lib/federationLaws.ts';
import {
	lawOutlook,
	powerRules,
	relativeStep,
	voteRules,
	type LawOutlook,
	type Power,
	type VoteRules,
	type Voter
} from '#lib/federationVotes.ts';
import { aiFacts, facts } from '#lib/government.ts';
import { totalEffects, type EffectTotal } from '#lib/effects.ts';
import { ourPerkSources, perkRows, type PerkRow } from '#lib/federationPerks.ts';
import { addGameDays } from '#lib/series.ts';
import { evaluate, type Facts } from '#lib/triggers.ts';
import type { DiploCountry, Federation, GameData, Snapshot } from '#lib/types.ts';

// The federation tab's reading of a snapshot: our federation, its members, each law with where it
// stands and how the members would vote, and what the empires we talk to would say to a
// federation offer (#lib/federationVotes.ts, #lib/federationLaws.ts, #lib/federationAccept.ts).
// Only empires we talk to are named.

export type MemberRow = {
	id: number;
	name: string;
	us: boolean;
	president: boolean;
	subjectOf: string | null;
	weight: number | null; // its votes
	personality: string | null;
	opinionOfUs: number | null;
	ethics: string[];
};

export type LawRow = LawStatus & {
	name: string;
	description: string | null;
	outlook: LawOutlook | null; // proposable or not yet: how a vote would go now
};

export type CategoryRow = {
	category: string;
	name: string;
	inForce: string | null;
	laws: LawRow[];
};

export type OfferRow = {
	id: number;
	name: string;
	kind: OfferKind;
	federation: string | null; // join: theirs
	offer: Offer;
};

export type TypeRow = { key: string; name: string; allowed: boolean | null; ours: boolean };

export type FederationView = {
	federation: Federation | null;
	typeName: string | null;
	nextLevel: { level: number; experience: number } | null; // XP the next level needs
	// the level bar: this level's XP span, the monthly gain at today's cohesion, when it changes
	xp: {
		floor: number;
		next: number | null;
		perMonth: number | null;
		eta: { date: string; level: number } | null;
	} | null;
	perks: PerkRow[];
	perkEffects: EffectTotal[]; // what of them applies to us
	members: MemberRow[];
	categories: CategoryRow[];
	offers: OfferRow[];
	types: TypeRow[];
	rules: VoteRules | null;
	dataReady: boolean; // the data DB weighs laws (extractor 2026-11-29)
};

const powerOf = (d: DiploCountry | undefined): Power | null => d?.power ?? null;
const rivalsOf = (d: DiploCountry | undefined) =>
	new Set(
		(d?.relations ?? []).filter((r) => r.agreements.includes('is_rival')).map((r) => r.countryId)
	);

export function federationView(s: Snapshot, data: GameData): FederationView {
	const fd = data.federations;
	const fed = s.federation ?? null;
	const self = s.countryId ?? -1;
	const ours = facts(s, data.scriptedTriggers, { shipKinds: data.shipKinds });
	const diplo = new Map((s.diplomacy ?? []).map((d) => [d.id, d]));
	const info = new Map((s.countries ?? []).map((c) => [c.id, c]));
	const intel = new Map((s.aiIntel ?? []).map((a) => [a.countryId, a]));
	const relation = new Map((s.relations ?? []).map((r) => [r.countryId, r]));
	const nomads = new Set((s.diplomacy ?? []).filter((d) => d.nomadic).map((d) => d.id));
	const nameOf = (id: number) =>
		id === self ? 'us' : (info.get(id)?.name ?? relation.get(id)?.name ?? 'unknown empire');
	const rules = voteRules(data.defines);
	const pr = powerRules(data.defines);
	const ourPower: Power | null = s.score
		? {
				military: s.score.military,
				economy: s.score.economy,
				tech: s.score.tech
			}
		: powerOf(diplo.get(self));
	const ourRivals = rivalsOf(diplo.get(self));
	const identity = (id: number): Facts | null => {
		const c = info.get(id);
		return c ? aiFacts(c, nomads.has(id)) : null;
	};

	// --- types we could form or switch to ---
	const types: TypeRow[] = Object.entries(fd.types).map(([key, t]) => ({
		key,
		name: t.name,
		allowed: evaluate(t.allow, ours),
		ours: fed?.type === key
	}));

	// --- offers to the empires we talk to ---
	const offers: OfferRow[] = (s.aiIntel ?? []).flatMap((a) => {
		const c = info.get(a.countryId);
		const d = diplo.get(a.countryId);
		if (!c || c.type !== 'default' || fed?.members.includes(a.countryId)) return [];
		const theirFed = d?.federation ?? null;
		const kind: OfferKind | null = fed
			? theirFed === null && !d?.associate
				? 'invite'
				: null
			: theirFed !== null
				? 'join'
				: 'form';
		if (!kind) return [];
		const theirRivals = rivalsOf(d);
		const shared = d ? [...ourRivals].filter((r) => theirRivals.has(r)).length : null;
		const me = identity(a.countryId) as Facts;
		const rel = relation.get(a.countryId);
		return [
			{
				id: a.countryId,
				name: c.name,
				kind,
				federation: kind === 'join' ? theirFed : null,
				offer: offer(
					kind,
					{
						ai: a,
						identity: {
							...me,
							aiPersonality: a.personality,
							federation: theirFed !== null,
							scopes: { from: { ...ours, federation: fed !== null } }
						},
						borderRange: rel ? rel.borderRange : undefined,
						sharedRivals: shared,
						power: powerOf(d)
					},
					{ power: ourPower },
					data,
					fd.actions[OFFER_ACTION[kind]],
					pr,
					kind === 'form' ? (fd.types.default_federation?.aiWeight ?? null) : null
				)
			}
		];
	});
	offers.sort((x, y) => y.offer.total - x.offer.total);

	if (!fed)
		return {
			federation: null,
			typeName: null,
			nextLevel: null,
			xp: null,
			perks: [],
			perkEffects: [],
			members: [],
			categories: [],
			offers,
			types,
			rules,
			dataReady: Object.values(fd.laws).some((l) => l.aiWeight !== null)
		};

	// --- members and their votes ---
	const weightOf = (id: number) =>
		fed.equalVoting !== false ? 1 : (s.galcom?.weights[nameOf(id)]?.value ?? null);
	const members: MemberRow[] = fed.members.map((id) => {
		const overlord = diplo.get(id)?.overlord ?? null;
		return {
			id,
			name: nameOf(id),
			us: id === self,
			president: id === fed.president,
			subjectOf: overlord !== null && fed.members.includes(overlord) ? nameOf(overlord) : null,
			weight: weightOf(id),
			personality: intel.get(id)?.personality ?? null,
			opinionOfUs: intel.get(id)?.opinion ?? null,
			ethics: info.get(id)?.ethics ?? []
		};
	});
	const scope = federationScope(fed, ours);
	const proposer: Facts = {
		...ours,
		federation: true,
		federationLeader: fed.president === self,
		aiPersonality: null
	};
	const voters: Voter[] = fed.members
		.filter((id) => id !== self)
		.map((id) => {
			const me = identity(id);
			const a = intel.get(id);
			return {
				id,
				name: nameOf(id),
				weight: weightOf(id),
				overlord: diplo.get(id)?.overlord ?? null,
				// an empire we do not talk to, or a player, has no AI vote we can read
				facts:
					me && a
						? voterScope(
								me,
								{
									president: id === fed.president,
									personality: a.personality,
									subject: (diplo.get(id)?.overlord ?? null) !== null,
									subjects: s.diplomacy
										? s.diplomacy.filter((d) => d.overlord === id).length
										: null,
									fromStep: relativeStep(ourPower, powerOf(diplo.get(id)), pr)
								},
								scope,
								proposer
							)
						: null
			};
		});
	const categories: CategoryRow[] = lawStatuses(fed, fd, scope).map((c) => ({
		category: c.category,
		name: c.name,
		inForce: fed.laws[c.category] ?? null,
		laws: c.laws.map((l) => {
			const law = fd.laws[l.key];
			return {
				...l,
				name: law.name,
				description: law.description,
				outlook:
					l.state !== 'in_force' && law.aiWeight && rules
						? lawOutlook(
								law.aiWeight,
								voters,
								{ id: self, weight: weightOf(self) },
								fed.cohesion,
								rules
							)
						: null
			};
		})
	}));

	const t = fd.types[fed.type];
	const next = t?.levels.find((l) => l.level === fed.level);
	const toXp = data.defines.FEDERATION_COHESION_TO_XP;
	const step = t && toXp !== undefined ? levelChange(fed, t.levels, toXp) : null;
	return {
		federation: fed,
		typeName: t?.name ?? fed.type,
		nextLevel:
			next?.experience != null && t?.levels.some((l) => l.level === fed.level + 1)
				? { level: fed.level + 1, experience: next.experience }
				: null,
		xp: {
			floor: t?.levels.find((l) => l.level === fed.level - 1)?.experience ?? 0,
			next: next?.experience ?? null,
			perMonth: toXp === undefined ? null : fed.cohesion * toXp,
			eta: step ? { date: addGameDays(s.date, step.months * 30), level: step.level } : null
		},
		perks: perkRows(
			fed.perks,
			fd.perks,
			(key) => t?.levels.find((l) => l.perks.includes(key))?.level ?? 0
		),
		perkEffects: totalEffects(ourPerkSources(fed.perks, fd.perks, fed.president === self, ours)),
		members,
		categories,
		offers,
		types,
		rules,
		dataReady: Object.values(fd.laws).some((l) => l.aiWeight !== null)
	};
}

/** A law's outlook in a line: "≈ passes: 3 for, 1 against". */
export function outlookLine(o: LawOutlook): string {
	const how = o.passes === true ? 'passes' : o.passes === false ? 'fails' : 'open';
	const open = o.openWeight ? `, ${o.openWeight} open` : '';
	return `≈ ${how}: ${o.forWeight} for, ${o.againstWeight} against${open}`;
}

/** What the planner's federation goals read (offers only when the spoiler shows them). */
export function federationPlan(v: FederationView, advice: boolean): FederationPlan {
	return {
		president: !!v.federation && v.members.some((m) => m.us && m.president),
		nextLevel: v.nextLevel,
		laws: Object.fromEntries(
			v.categories.flatMap((c) =>
				c.laws.map((l) => [
					l.key,
					{
						state: l.state,
						until: l.until,
						needs: l.needs,
						why: l.why,
						outlook: l.outlook ? outlookLine(l.outlook) : null
					}
				])
			)
		),
		offers: advice
			? Object.fromEntries(v.offers.map((o) => [o.id, { total: o.offer.total, kind: o.kind }]))
			: {},
		typeAllowed: Object.fromEntries(v.types.map((t) => [t.key, t.allowed]))
	};
}
