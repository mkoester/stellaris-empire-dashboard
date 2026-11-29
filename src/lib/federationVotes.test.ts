import { describe, expect, it } from 'vitest';
import { federationScope, voterScope } from './federationLaws.ts';
import { lawOutlook, lawVote, relativeStep, weigh, type Voter } from './federationVotes.ts';
import type { Facts } from './triggers.ts';
import type { Federation } from './types.ts';
import type { AiWeight } from './votes.ts';

// An excerpt of `centralization_low`'s weight as the extractor writes it (4.6.1 beta files,
// modifiers 0, 1, 2, 5 and 6 of 17).
const LOW: AiWeight = {
	base: 0,
	modifiers: [
		{ factor: null, add: 26, trigger: null, label: 'Is generally positive' },
		{
			factor: null,
			add: 50,
			trigger: {
				op: 'and',
				args: [
					{ leaf: 'federation.federation_cohesion', cmp: '>=', value: '99' },
					{ leaf: 'federation.has_federation_law', value: 'centralization_minimal' }
				]
			},
			label: 'Cohesion is very high'
		},
		{
			factor: null,
			add: -50,
			trigger: {
				op: 'and',
				args: [
					{ leaf: 'is_federation_leader', value: 'no' },
					{ leaf: 'federation.federation_cohesion', cmp: '<', value: '90' }
				]
			},
			label: 'Cohesion is not 90 or higher'
		},
		{
			factor: null,
			add: 10,
			trigger: { leaf: 'is_authoritarian', value: 'yes' },
			label: 'Authoritarian'
		},
		{
			factor: null,
			add: 25,
			trigger: { leaf: 'relative_power', which: 'from', cmp: '>=', value: 'superior' },
			label: 'Is less powerful'
		}
	]
};
const RULES = { threshold: 50, cohesionFactor: 0.25, favour: 5 };

const base: Facts = {
	countryType: 'default',
	government: ['ethic_egalitarian'],
	origin: null,
	governmentType: null,
	dlcs: null,
	policyFlags: [],
	countryFlags: [],
	traditions: [],
	perks: [],
	techs: [],
	atWar: null,
	situations: null,
	nomadic: false
};
const fed = (cohesion: number): Federation => ({
	id: 1,
	name: 'Union',
	type: 'research_federation',
	level: 2,
	experience: 3000,
	cohesion,
	laws: { law_category_centralization: 'centralization_minimal' },
	members: [0, 7],
	associates: [],
	president: 0,
	envoys: 2,
	perks: [],
	flags: [],
	cooldowns: [],
	equalVoting: true,
	failedVoteHalfPrice: false,
	succession: { type: null, term: null, last: null },
	start: null
});
const voter = (cohesion: number, step: string | null, gov = base.government) =>
	voterScope(
		{ ...base, government: gov },
		{
			president: false,
			personality: 'erudite_explorers',
			subject: false,
			subjects: 0,
			fromStep: step
		},
		federationScope(fed(cohesion), base),
		base
	);

describe('lawVote', () => {
	it('supports a raise at full cohesion: −50 + 26 + 50 + 25 cohesion', () => {
		const v = lawVote(LOW, voter(100, 'equivalent'), 100, RULES);
		expect(v.terms.map((t) => [t.label, t.value])).toEqual([
			['base', -50],
			['Is generally positive', 26],
			['Cohesion is very high', 50],
			['Federation cohesion', 25]
		]);
		expect([v.low, v.high, v.vote, v.favours]).toEqual([51, 51, 'for', null]);
	});

	it('opposes it at low cohesion, with the favours that would carry it', () => {
		// −50 + 26 − 50 − 15 (cohesion −60) = −89: 18 favours of 5
		const v = lawVote(LOW, voter(-60, 'equivalent'), -60, RULES);
		expect([v.high, v.vote, v.favours]).toEqual([-89, 'against', 18]);
	});

	it('leaves the vote open when an unknown term decides it', () => {
		// cohesion 95 (no −50 from 90 on): 26 + 23.75; the proposer's power unknown (+25 or not)
		const v = lawVote(LOW, voter(95, null), 95, RULES);
		expect([v.low, v.high, v.vote]).toEqual([-0.25, 24.75, null]);
		expect(v.terms.find((t) => t.label === 'Is less powerful')?.value).toBeNull();
	});

	it('counts the ethic and the stronger proposer', () => {
		const v = lawVote(LOW, voter(95, 'superior', ['ethic_authoritarian']), 95, RULES);
		expect([v.low, v.vote]).toEqual([34.75, 'for']);
		// below 90 a member that is not the president minds the cohesion: 26 − 50 + 10 + 25 + 20
		expect(lawVote(LOW, voter(80, 'superior', ['ethic_authoritarian']), 80, RULES).low).toBe(-19);
	});
});

describe('the law tooltip of the game', () => {
	// Roaming Cybergang 2243.08.02, cohesion 100: the game's Laws tab showed Slerpanoran Hegemony
	// (no subjects) "Supporters: 1" on Succession Type Random and "Opposition: −24" on Can
	// Subjects Join Yes (screenshots 2026-11-29_18-24-41, 18-24-49); the weights as extracted
	const random: AiWeight = {
		base: 0,
		modifiers: [{ factor: null, add: 26, trigger: null, label: 'Is generally positive' }]
	};
	const subjectsYes: AiWeight = {
		base: 0,
		modifiers: [
			{ factor: null, add: 26, trigger: null, label: 'Is generally positive' },
			{
				factor: null,
				add: 25,
				trigger: { leaf: 'relative_power', which: 'from', cmp: '>=', value: 'superior' },
				label: 'Is less powerful'
			},
			{
				factor: null,
				add: 75,
				trigger: { leaf: 'subjects', cmp: '>', value: '0' },
				label: 'Has Subjects'
			},
			{
				factor: null,
				add: -25,
				trigger: {
					op: 'and',
					args: [
						{ leaf: 'is_subject', value: 'no' },
						{ leaf: 'subjects', value: '0' }
					]
				},
				label: 'Has no Subjects'
			}
		]
	};
	it('shows what the game shows', () => {
		expect(lawVote(random, voter(100, 'equivalent'), 100, RULES)).toMatchObject({
			low: 1,
			high: 1,
			vote: 'for'
		});
		expect(lawVote(subjectsYes, voter(100, 'equivalent'), 100, RULES)).toMatchObject({
			low: -24,
			high: -24,
			vote: 'against',
			favours: 5
		});
	});
});

describe('weigh', () => {
	it('multiplies by a factor that holds', () => {
		const w: AiWeight = { base: 10, modifiers: [{ factor: 2, add: null, trigger: null }] };
		expect(weigh(w, base)).toMatchObject({ low: 20, high: 20 });
	});
});

describe('lawOutlook', () => {
	const voters = (cohesion: number): Voter[] => [
		{ id: 7, name: 'Blorg', weight: 1, facts: voter(cohesion, 'equivalent'), overlord: null },
		{ id: 8, name: 'Blorg Vassal', weight: 1, facts: null, overlord: 7 },
		{ id: 9, name: 'Our Subject', weight: 1, facts: null, overlord: 0 }
	];

	it('passes with a majority: subjects vote with their overlord', () => {
		const o = lawOutlook(LOW, voters(100), { id: 0, weight: 1 }, 100, RULES);
		expect(o.voters.map((v) => [v.name, v.vote, v.follows])).toEqual([
			['Blorg', 'for', null],
			['Blorg Vassal', 'for', 'Blorg'],
			['Our Subject', 'for', 'us']
		]);
		expect([o.forWeight, o.againstWeight, o.passes]).toEqual([4, 0, true]);
	});

	it('fails when the bloc votes against', () => {
		const o = lawOutlook(LOW, voters(-60), { id: 0, weight: 1 }, -60, RULES);
		// us and our subject for (2), Blorg and its vassal against (2): a tie fails
		expect([o.forWeight, o.againstWeight, o.passes]).toEqual([2, 2, false]);
	});
});

describe('relativeStep', () => {
	const r = { superior: 1.5, overwhelming: 2.5, fleet: 2, economy: 3, tech: 1 };
	const p = (n: number) => ({ military: n, economy: n, tech: n });
	it('weighs the powers and steps by the thresholds', () => {
		expect(relativeStep(p(300), p(100), r)).toBe('overwhelming');
		expect(relativeStep(p(160), p(100), r)).toBe('superior');
		expect(relativeStep(p(100), p(100), r)).toBe('equivalent');
		expect(relativeStep(p(60), p(100), r)).toBe('inferior');
		expect(relativeStep(p(30), p(100), r)).toBe('pathetic');
		expect(relativeStep(null, p(100), r)).toBeNull();
	});
});
