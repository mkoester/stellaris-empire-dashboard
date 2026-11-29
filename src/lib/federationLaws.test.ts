import { describe, expect, it } from 'vitest';
import { offer } from './federationAccept.ts';
import { NO_FEDERATION_DATA, type FederationData, type FederationLaw } from './federationData.ts';
import {
	centralization,
	cooldownOf,
	federationScope,
	lawStatuses,
	levelChange,
	nextPresident
} from './federationLaws.ts';
import type { Facts } from './triggers.ts';
import type { AiIntel, Federation } from './types.ts';

const base: Facts = {
	countryType: 'default',
	government: [],
	origin: null,
	governmentType: null,
	dlcs: ['Federations'],
	policyFlags: [],
	countryFlags: [],
	traditions: [],
	perks: [],
	techs: [],
	atWar: null,
	situations: null,
	nomadic: false
};
const law = (category: string, over: Partial<FederationLaw> = {}): FederationLaw => ({
	name: 'x',
	description: null,
	category,
	potential: null,
	allow: null,
	types: null,
	requiredCentralization: null,
	unlocksCentralization: null,
	cohesionGrowth: null,
	enactCohesion: -5,
	aiWeight: null,
	...over
});
const data: FederationData = {
	...NO_FEDERATION_DATA,
	categories: {
		law_category_centralization: {
			name: 'Centralization',
			laws: ['centralization_minimal', 'centralization_low']
		},
		law_category_voting_weight: {
			name: 'Voting Weight',
			laws: ['vote_weight_equal', 'vote_weight_diplomatic']
		},
		law_category_succession_term: {
			name: 'Succession Term',
			laws: ['succession_term_years_20', 'succession_term_years_40']
		},
		law_category_fleet_contribution: {
			name: 'Fleet Contribution',
			laws: ['fleet_low', 'fleet_low_hegemony', 'fleet_none']
		}
	},
	laws: {
		centralization_minimal: law('law_category_centralization', { unlocksCentralization: 1 }),
		centralization_low: law('law_category_centralization', {
			unlocksCentralization: 2,
			enactCohesion: -10,
			cohesionGrowth: -1,
			// 4.6: `federation_level > 1`
			allow: { leaf: 'federation_level', cmp: '>', value: '1' }
		}),
		vote_weight_equal: law('law_category_voting_weight'),
		vote_weight_diplomatic: law('law_category_voting_weight', { requiredCentralization: 3 }),
		succession_term_years_20: law('law_category_succession_term'),
		succession_term_years_40: law('law_category_succession_term'),
		fleet_low: law('law_category_fleet_contribution', {
			potential: {
				op: 'not',
				args: [{ leaf: 'has_federation_type', value: 'hegemony_federation' }]
			}
		}),
		fleet_low_hegemony: law('law_category_fleet_contribution', {
			types: ['hegemony_federation']
		}),
		fleet_none: law('law_category_fleet_contribution')
	}
};
const fed = (over: Partial<Federation> = {}): Federation => ({
	id: 1,
	name: 'Union',
	type: 'research_federation',
	level: 1,
	experience: 1124,
	cohesion: 100,
	laws: {
		law_category_centralization: 'centralization_minimal',
		law_category_voting_weight: 'vote_weight_equal',
		law_category_succession_term: 'succession_term_years_40',
		law_category_fleet_contribution: 'fleet_none'
	},
	members: [0, 7],
	associates: [],
	president: 0,
	envoys: 2,
	perks: [],
	flags: ['enable_federation_cooldowns'],
	// as Roaming Cybergang 2243.08.02
	cooldowns: [
		{ modifier: 'federation_law_category_succession_term_cooldown', until: '2248.04.23' }
	],
	equalVoting: true,
	failedVoteHalfPrice: false,
	succession: { type: null, term: null, last: null },
	start: null,
	...over
});

describe('lawStatuses', () => {
	it('names where each law stands', () => {
		const f = fed();
		const rows = lawStatuses(f, data, federationScope(f, base));
		const states = Object.fromEntries(
			rows.map((c) => [c.category, c.laws.map((l) => [l.key, l.state, l.until ?? l.needs ?? ''])])
		);
		expect(states).toEqual({
			law_category_centralization: [
				['centralization_minimal', 'in_force', ''],
				['centralization_low', 'level', 2]
			],
			law_category_voting_weight: [
				['vote_weight_equal', 'in_force', ''],
				['vote_weight_diplomatic', 'centralization', 3]
			],
			law_category_succession_term: [
				['succession_term_years_20', 'cooldown', '2248.04.23'],
				['succession_term_years_40', 'in_force', '']
			],
			// the hegemony's own variant left out
			law_category_fleet_contribution: [
				['fleet_low', 'proposable', ''],
				['fleet_none', 'in_force', '']
			]
		});
	});

	it('opens a law at level 2, with what it costs', () => {
		const f = fed({ level: 2, failedVoteHalfPrice: true });
		const low = lawStatuses(f, data, federationScope(f, base))[0].laws[1];
		expect(low).toMatchObject({
			state: 'proposable',
			passCohesion: -10,
			failCohesion: -5,
			growth: -1
		});
	});

	it('reads the centralization in force', () => {
		expect(centralization(fed(), data)).toBe(1);
		expect(cooldownOf('law_category_centralization')).toBe(
			'federation_law_category_centralization_cooldown'
		);
	});
});

describe('offer', () => {
	const defines = {
		FEDERATION_ACCEPTANCE_OPINION_FACTOR: 0.1,
		FEDERATION_ACCEPTANCE_ATTITUDE_ALLIANCE: 30,
		FEDERATION_ACCEPTANCE_ATTITUDE_COEXIST: 0,
		FEDERATION_ACCEPTANCE_OTHER_ATTITUDE: -50,
		FEDERATION_ACCEPTANCE_SHARED_RIVAL: 10,
		FEDERATION_ACCEPTANCE_RELATIVE_STRENGTH_FACTOR: 5,
		FEDERATION_ACCEPTANCE_RELATIVE_STRENGTH_MAX: 20,
		FEDERATION_ACCEPTANCE_DISTANCE_MULT: -0.1
	};
	const ai = {
		countryId: 7,
		personality: 'federation_builders',
		attitude: 'cordial',
		opinion: 400
	} as AiIntel;
	const rules = { superior: 1.5, overwhelming: 2.5, fleet: 2, economy: 3, tech: 1 };

	it('sums the engine terms and the scripted ones', () => {
		const o = offer(
			'invite',
			{
				ai,
				identity: base,
				borderRange: 30,
				sharedRivals: 1,
				power: { military: 100, economy: 100, tech: 100 }
			},
			{ power: { military: 200, economy: 200, tech: 200 } },
			{
				defines,
				attitudes: { cordial: { name: 'Cordial', trade: true, alliance: true, coexist: true } }
			},
			{
				base: -50,
				allianceVote: true,
				unanimous: null,
				presidentOnly: null,
				possible: null,
				aiAcceptance: {
					base: null,
					modifiers: [
						{
							factor: null,
							add: 20,
							trigger: { leaf: 'from.exists', value: 'ideology' },
							label: 'Ideology match'
						}
					]
				}
			},
			rules
		);
		expect(o.terms.map((t) => [t.label, t.value])).toEqual([
			['base', -50],
			['their opinion of us', 40],
			['attitude (Cordial)', 30],
			['shared rivals', 10],
			['relative strength', 5],
			['border distance', -3],
			['Ideology match', null]
		]);
		expect(o.total).toBe(32);
		expect(o.open).toEqual(['Ideology match']);
	});
});

describe('nextPresident', () => {
	// Roaming Cybergang 2243.08.02: rotation, 40-year terms, last succession 2232.02.12, us president
	const ours = fed({ succession: { type: 'rotation', term: 'years_40', last: '2232.02.12' } });
	it('rotates to the next member when the term ends', () => {
		expect(nextPresident(ours)).toEqual({
			date: '2272.02.12',
			type: 'rotation',
			term: 40,
			next: 7
		});
	});
	it('names the one other member under Random, nobody with more or under Strongest', () => {
		const random = { ...ours, succession: { ...ours.succession, type: 'random' } };
		expect(nextPresident(random)?.next).toBe(7);
		expect(nextPresident({ ...random, members: [0, 7, 9] })?.next).toBeNull();
		const strongest = { ...ours, succession: { ...ours.succession, type: 'strongest' } };
		expect(nextPresident(strongest)?.next).toBeNull();
	});
	it('has no date under a Status Change term', () => {
		expect(
			nextPresident({ ...ours, succession: { ...ours.succession, term: 'status_change' } })
		).toBeNull();
	});
});

describe('levelChange', () => {
	const levels = [
		{ level: 1, experience: 1200 },
		{ level: 2, experience: 2400 },
		{ level: 3, experience: 4800 },
		{ level: 4, experience: 9600 },
		{ level: 5, experience: null }
	];
	it('gains the next level at cohesion × 0.1 a month', () => {
		// Roaming Cybergang 2243.08.02: 1124.36 / 1200 at cohesion 100, "+10.00 XP every month"
		expect(levelChange(fed({ experience: 1124.36 }), levels, 0.1)).toEqual({
			months: 8,
			level: 2,
			perMonth: 10
		});
	});
	it('loses a level below 0, nothing at the top or at 0', () => {
		expect(levelChange(fed({ level: 3, experience: 2600, cohesion: -40 }), levels, 0.1)).toEqual({
			months: 50,
			level: 2,
			perMonth: -4
		});
		expect(levelChange(fed({ level: 5, experience: 9700 }), levels, 0.1)).toBeNull();
		expect(levelChange(fed({ cohesion: 0 }), levels, 0.1)).toBeNull();
		expect(levelChange(fed({ cohesion: -50 }), levels, 0.1)).toBeNull();
	});
});
