import { OFFER_ACTION, offer, type Offer, type OfferKind } from '#lib/federationAccept.ts';
import {
	federationScope,
	lawStatuses,
	levelChange,
	nextPresident,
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
import { ourPerkSources, perkRows, type PerkGroup, type PerkRow } from '#lib/federationPerks.ts';
import {
	AREAS,
	areaStep,
	associateChance,
	authorityMatch,
	ethicMatch,
	inviteChance,
	knows,
	surelyUnavailable,
	type Area,
	type Chance,
	type EthicMatch,
	type Standing
} from '#lib/federationCandidates.ts';
import { knownIds } from '#lib/ideologies.ts';
import { toDays } from '#lib/events.ts';
import { addGameDays } from '#lib/series.ts';
import { evaluate, type Facts } from '#lib/triggers.ts';
import type { AiIntel, DiploCountry, Federation, GameData, Snapshot } from '#lib/types.ts';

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
	// in effect although its "yes" law is not in force: a perk of the federation type grants it
	granted: boolean;
	laws: LawRow[];
};

/** One empire we talk to: what we could offer it and, as far as our intel goes, what it is.
 * `null`: our intel does not show it; `undefined` (federation, overlord): no diplomacy intel. */
export type CandidateRow = {
	id: number;
	name: string;
	intel: number;
	kind: OfferKind; // the first offer: invite into ours, form one with it, or ask to join its
	authority: { key: string; match: 'same' | 'apart' | null } | null;
	ethics: { key: string; match: EthicMatch }[] | null;
	ideology: { name: string; ours: boolean } | null;
	federation: string | null | undefined;
	associate: 'ours' | 'other' | null | undefined;
	overlord: Standing['overlord'] | undefined;
	systems: number | null;
	colonies: number | null;
	pops: number | null; // cheat
	sprawl: number | null; // cheat
	steps: Record<Area, string | null>; // their power against ours, as the game words it
	power: Power | null; // cheat
	first: Chance;
	association: Chance;
	unavailable: boolean; // sure: every offer that applies is impossible
};

// the federation setting each pact category's laws switch (`set_federation_settings` in their
// `on_enact`, 4.6 common/federation_laws/)
const SETTING_OF: Record<string, keyof NonNullable<Federation['settings']>> = {
	law_category_research_pact: 'researchAgreement',
	law_category_commercial_pact: 'commercialPact',
	law_category_free_migration: 'freeMigration'
};

/**
 * The setting is on although the category's `_yes` law is not in force (its `_no` one is, or none
 * — a Research Cooperative's save lists no research pact law): a perk grants it.
 */
export function grantedAnyway(fed: Federation, category: string): boolean {
	const setting = SETTING_OF[category];
	return !!setting && !!fed.settings?.[setting] && !/_yes$/.test(fed.laws[category] ?? '');
}

export const ASSOCIATE_ACTION = 'action_offer_federation_association_status';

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
		eta: { date: string; level: number; months: number } | null;
	} | null;
	perks: PerkRow[];
	perkEffects: EffectTotal[]; // what of them applies to us
	members: MemberRow[];
	categories: CategoryRow[];
	candidates: CandidateRow[];
	// when the presidency changes next (≈, `nextPresident()`), and to whom where the law says
	presidency: { date: string; months: number; to: string | null } | null;
	// the leaders assigned to it as envoys: ours by name; what each brings
	envoys: { name: string; ours: boolean }[];
	envoyEffect: { cohesion: number | null; perks: PerkGroup[] };
	// our associates, each with how it would take an invitation (as on the candidates)
	associates: { id: number; name: string; invite: Chance | null }[];
	types: TypeRow[];
	rules: VoteRules | null;
	dataReady: boolean; // the data DB weighs laws (extractor 2026-11-29)
};

const powerOf = (d: DiploCountry | undefined): Power | null => d?.power ?? null;
const rivalsOf = (d: DiploCountry | undefined) =>
	new Set(
		(d?.relations ?? []).filter((r) => r.agreements.includes('is_rival')).map((r) => r.countryId)
	);

/** What the cheats open on the candidates: exact numbers (`federationNumbers`), every ideology's
 * adopters (`ideologiesAll`). */
export type CandidateCheats = { size: boolean; ideologies: boolean };

export function federationView(
	s: Snapshot,
	data: GameData,
	numbers: CandidateCheats = { size: false, ideologies: false }
): FederationView {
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

	// --- every empire we talk to: what we could offer it, and what we know of it ---
	const intelOf = new Map((s.intel ?? []).map((x) => [x.countryId, x.intel]));
	const systemsOf = new Map<number, number>();
	for (const [, owner] of s.history?.owners ?? [])
		systemsOf.set(owner, (systemsOf.get(owner) ?? 0) + 1);
	const known = s.ideologies ? knownIds(s.ideologies, self) : new Set<number>();
	const ideologyOf = (id: number) =>
		s.ideologies?.ideologies.find((i) => i.adopters.includes(id)) ?? null;
	const offerTo = (
		kind: OfferKind,
		action: string,
		a: AiIntel,
		d: DiploCountry | undefined
	): Offer => {
		const theirRivals = rivalsOf(d);
		const shared = d ? [...ourRivals].filter((r) => theirRivals.has(r)).length : null;
		const rel = relation.get(a.countryId);
		return offer(
			kind,
			{
				ai: a,
				identity: {
					...(identity(a.countryId) as Facts),
					aiPersonality: a.personality,
					federation: (d?.federation ?? null) !== null,
					scopes: { from: { ...ours, federation: fed !== null } }
				},
				borderRange: rel ? rel.borderRange : undefined,
				sharedRivals: shared,
				power: powerOf(d)
			},
			{ power: ourPower },
			data,
			fd.actions[action],
			pr,
			kind === 'form' ? (fd.types.default_federation?.aiWeight ?? null) : null
		);
	};
	// ours from `government` (civics, ethics, authority keys): `countries` holds the others only
	const us = {
		authority: s.government?.find((k) => k.startsWith('auth_')) ?? null,
		ethics: s.government?.filter((k) => k.startsWith('ethic_')) ?? []
	};
	const ourIdeology = ideologyOf(self);
	const candidates: CandidateRow[] = (s.aiIntel ?? []).flatMap((a) => {
		const id = a.countryId;
		const c = info.get(id);
		const d = diplo.get(id);
		if (!c || c.type !== 'default' || fed?.members.includes(id)) return [];
		if (!relation.get(id)?.communications) return [];
		const intel = Math.round(intelOf.get(id) ?? 0);
		const theirFed = d?.federation ?? null;
		const lord = d?.overlord ?? null;
		const standing: Standing = {
			ourFederation: fed !== null,
			federation: theirFed,
			associateOf: d?.associate == null ? null : d.associate === fed?.id ? 'ours' : 'other',
			overlord:
				lord === null
					? null
					: {
							name: nameOf(lord),
							member: fed?.members.includes(lord) ?? false,
							us: lord === self
						}
		};
		const kind: OfferKind = fed ? 'invite' : theirFed !== null ? 'join' : 'form';
		const firstOffer = offerTo(kind, OFFER_ACTION[kind], a, d);
		const first: Chance =
			kind === 'join'
				? { applies: true, possible: firstOffer.possible, why: null, offer: firstOffer }
				: inviteChance(standing, firstOffer);
		const association = associateChance(standing, offerTo('invite', ASSOCIATE_ACTION, a, d));
		const gov = knows(intel, 'government');
		const dip = knows(intel, 'diplomacy');
		const eco = knows(intel, 'economy');
		const ideology = ideologyOf(id);
		const p = powerOf(d);
		return [
			{
				id,
				name: c.name,
				intel,
				kind,
				authority:
					gov && c.authority
						? { key: c.authority, match: authorityMatch(c.authority, us.authority) }
						: null,
				ethics: gov
					? c.ethics.map((e) => ({
							key: e,
							match: ethicMatch(e, us.ethics, data.ethicAxes)
						}))
					: null,
				ideology:
					ideology && (numbers.ideologies || (gov && known.has(ideology.id)))
						? { name: ideology.name, ours: ideology.id === ourIdeology?.id }
						: null,
				federation: dip ? theirFed : undefined,
				associate: dip ? standing.associateOf : undefined,
				overlord: dip ? standing.overlord : undefined,
				systems: eco || numbers.size ? (systemsOf.get(id) ?? 0) : null,
				colonies: eco || numbers.size ? (c.size?.colonies ?? null) : null,
				pops: numbers.size ? (c.size?.pops ?? null) : null,
				sprawl: numbers.size ? (c.size?.empireSize ?? null) : null,
				steps: Object.fromEntries(
					AREAS.map((x) => [x, eco || numbers.size ? areaStep(p, ourPower, pr, x) : null])
				) as Record<Area, string | null>,
				power: numbers.size ? p : null,
				first,
				association,
				unavailable: surelyUnavailable([first, association])
			}
		];
	});
	candidates.sort(
		(x, y) => (y.first.offer?.total ?? -Infinity) - (x.first.offer?.total ?? -Infinity)
	);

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
			candidates,
			presidency: null,
			envoys: [],
			envoyEffect: { cohesion: null, perks: [] },
			associates: [],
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
		granted: grantedAnyway(fed, c.category),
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
			eta: step
				? {
						date: addGameDays(s.date, step.months * 30),
						level: step.level,
						months: Math.ceil(step.months)
					}
				: null
		},
		perks: perkRows(
			fed.perks,
			fd.perks,
			(key) => t?.levels.find((l) => l.perks.includes(key))?.level ?? 0
		),
		perkEffects: totalEffects(ourPerkSources(fed.perks, fd.perks, fed.president === self, ours)),
		members,
		categories,
		candidates,
		envoys: (fed.envoyIds ?? []).map((id) => {
			const l = (s.leaderList ?? []).find((x) => x.id === id);
			return l ? { name: l.name, ours: true } : { name: 'another member’s delegate', ours: false };
		}),
		envoyEffect: {
			cohesion: data.defines.FEDERATION_ENVOY_BASE_EFFECT ?? null,
			perks: perkRows(fed.perks, fd.perks, () => 0).flatMap((r) =>
				r.groups.filter((g) => g.scope === 'envoy')
			)
		},
		associates: fed.associates.map((id) => ({
			id,
			name: nameOf(id),
			invite: candidates.find((c) => c.id === id)?.first ?? null
		})),
		presidency: (() => {
			const n = nextPresident(fed);
			return n
				? {
						date: n.date,
						months: Math.max(0, Math.round((toDays(n.date) - toDays(s.date)) / 30)),
						to: n.next === null ? null : nameOf(n.next)
					}
				: null;
		})(),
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
			? Object.fromEntries(
					v.candidates.flatMap((c) =>
						c.first.offer ? [[c.id, { total: c.first.offer.total, kind: c.kind }]] : []
					)
				)
			: {},
		typeAllowed: Object.fromEntries(v.types.map((t) => [t.key, t.allowed]))
	};
}
