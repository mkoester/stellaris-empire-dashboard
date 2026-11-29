import { describe, expect, it } from 'vitest';
import type { FederationPerk } from './federationData.ts';
import { conditionOf, ourPerkSources, perkRows } from './federationPerks.ts';
import type { Facts } from './triggers.ts';

const mod = (scope: FederationPerk['modifiers'][number]['scope'], key: string, value: number) => ({
	key,
	value,
	label: null,
	positiveIsGood: true,
	scope
});
// rows as the 4.6 data DB has them (federation_perk_modifier)
const perks: Record<string, FederationPerk> = {
	president_unity_1: {
		name: 'Presidential Unity',
		effect: null,
		modifiers: [mod('leader', 'country_unity_produces_mult', 0.1)]
	},
	extra_envoy_1: {
		name: 'Extra Envoy',
		effect: null,
		modifiers: [mod('leader', 'envoys_add', 1)]
	},
	cohesion_failed_vote_1: {
		name: 'Forgiving Votes',
		effect: 'Failed federation votes impose a 50% smaller Cohesion penalty to the federation.',
		modifiers: []
	},
	culture_workers_1: {
		name: 'Culture Workers',
		effect: null,
		modifiers: [
			{ ...mod('members', 'job_culture_worker_add', 1), when: { leaf: 'is_gestalt', value: 'no' } },
			{
				...mod('members', 'job_culture_worker_gestalt_add', 1),
				when: { leaf: 'is_gestalt', value: 'yes' }
			}
		]
	},
	federation_fleet_size_1: {
		name: 'Fleet Size',
		effect: null,
		modifiers: [
			mod('members', 'federation_naval_cap_contribution_mult', 0.25),
			mod('federation', 'cohesion_ethics_penalty_mult', -0.5)
		]
	}
};
const us: Facts = {
	countryType: 'default',
	government: [],
	origin: null,
	governmentType: null,
	dlcs: [],
	policyFlags: [],
	countryFlags: [],
	traditions: [],
	perks: [],
	techs: [],
	atWar: null,
	situations: null,
	nomadic: false
};

describe('perkRows', () => {
	it('groups a perk’s modifiers by whom they apply to, members first', () => {
		const [r] = perkRows(['federation_fleet_size_1'], perks, () => 2);
		expect(r.level).toBe(2);
		expect(r.groups.map((g) => g.label)).toEqual(['every member', 'the federation']);
		expect(r.groups[0].effects.modifiers.map((m) => m.key)).toEqual([
			'federation_naval_cap_contribution_mult'
		]);
		expect(r.groups[0].effects.modifiers[0]).not.toHaveProperty('scope');
	});
	it('keeps the game’s text for a perk without modifiers', () => {
		const [r] = perkRows(['cohesion_failed_vote_1'], perks, () => 4);
		expect(r.groups).toEqual([]);
		expect(r.text).toMatch(/50% smaller/);
	});
	it('names a perk the data DB lacks by its key', () => {
		expect(perkRows(['modded_perk'], perks, () => 0)[0]).toMatchObject({
			name: 'modded_perk',
			groups: [],
			text: null
		});
	});
});

describe('ourPerkSources', () => {
	const keys = Object.keys(perks);
	const keysOf = (president: boolean) =>
		ourPerkSources(keys, perks, president, us).flatMap((s) => s.modifiers.map((m) => m.key));
	it('counts the president’s part only while we are it', () => {
		expect(keysOf(false)).not.toContain('country_unity_produces_mult');
		expect(keysOf(true)).toContain('country_unity_produces_mult');
	});
	it('never counts the federation’s own part', () => {
		expect(keysOf(true)).not.toContain('cohesion_ethics_penalty_mult');
	});
	it('counts a triggered modifier where its condition holds for us', () => {
		expect(keysOf(false)).toContain('job_culture_worker_add');
		expect(keysOf(false)).not.toContain('job_culture_worker_gestalt_add');
	});
});

describe('conditionOf', () => {
	it('reads a condition, nothing for a plain modifier', () => {
		expect(conditionOf({ leaf: 'has_crisis', value: 'yes' })).toBe('if crisis');
		expect(conditionOf(undefined)).toBe('');
	});
});
