import { describe as group, expect, it } from 'vitest';
import {
	describe,
	evaluate,
	testedVariables,
	variableTest,
	type Facts,
	type Trigger
} from './triggers.ts';

// Our 2207.03.10 empire: a democracy, not nomadic, with the policy flags the save lists.
const facts: Facts = {
	countryType: 'default',
	government: ['civic_beacon_of_liberty', 'ethic_fanatic_egalitarian', 'auth_democratic'],
	origin: 'origin_default',
	governmentType: 'gov_representative_democracy',
	dlcs: ['Utopia'],
	policyFlags: ['unrestricted_wars', 'diplo_stance_expansionist'],
	countryFlags: [],
	traditions: [],
	perks: [],
	techs: ['tech_lasers_1'],
	atWar: false,
	situations: 0,
	nomadic: false
};

// diplo_stance_belligerent's potential (4.5.2 common/policies/00_policies.txt)
const belligerent: Trigger = {
	op: 'and',
	args: [
		{
			op: 'or',
			args: [
				{ leaf: 'is_country_type', value: 'default' },
				{ leaf: 'is_country_type', value: 'awakened_fallen_empire' }
			]
		},
		{ leaf: 'is_nomadic', value: 'no' }
	]
};

group('evaluate', () => {
	it('answers the leaves the save knows', () => {
		expect(evaluate(belligerent, facts)).toBe(true);
		// nomadic by its situation, whatever the origin; unknown without situations
		expect(evaluate(belligerent, { ...facts, nomadic: true })).toBe(false);
		expect(evaluate(belligerent, { ...facts, nomadic: null })).toBe(null);
		expect(evaluate({ leaf: 'is_country_type', value: 'fallen_empire' }, facts)).toBe(false);
		expect(evaluate({ leaf: 'has_policy_flag', value: 'unrestricted_wars' }, facts)).toBe(true);
		expect(evaluate({ leaf: 'is_gestalt', value: 'yes' }, facts)).toBe(false);
		expect(evaluate({ leaf: 'is_democratic_authority', value: 'yes' }, facts)).toBe(true);
		expect(evaluate({ leaf: 'is_imperial_authority', value: 'yes' }, facts)).toBe(false);
		// fanatic egalitarian: egalitarian and fanatic egalitarian, not xenophobe
		expect(evaluate({ leaf: 'is_egalitarian', value: 'yes' }, facts)).toBe(true);
		expect(evaluate({ leaf: 'is_fanatic_egalitarian', value: 'yes' }, facts)).toBe(true);
		expect(evaluate({ leaf: 'is_xenophobe', value: 'yes' }, facts)).toBe(false);
		expect(evaluate({ leaf: 'any_situation', value: 'scope' }, facts)).toBe(false);
		// a scripted trigger, by its body (is_dark_consortium_empire: one of two civics)
		const withScripted = {
			...facts,
			scripted: {
				is_dark_consortium_empire: {
					op: 'or' as const,
					args: [
						{ leaf: 'has_valid_civic', value: 'civic_dark_consortium' },
						{ leaf: 'has_valid_civic', value: 'civic_corporate_dark_consortium' }
					]
				},
				loops: { leaf: 'loops', value: 'yes' }
			}
		};
		expect(evaluate({ leaf: 'is_dark_consortium_empire', value: 'yes' }, withScripted)).toBe(false);
		expect(evaluate({ leaf: 'is_dark_consortium_empire', value: 'no' }, withScripted)).toBe(true);
		expect(evaluate({ leaf: 'loops', value: 'yes' }, withScripted)).toBeNull();
	});

	it('stays unknown where the save cannot tell, unless the rest decides', () => {
		const rivals: Trigger = { leaf: 'num_rivals', cmp: '>', value: '0' };
		expect(evaluate(rivals, facts)).toBeNull();
		expect(evaluate({ op: 'and', args: [rivals, belligerent] }, facts)).toBeNull();
		expect(
			evaluate({ op: 'and', args: [rivals, { leaf: 'is_gestalt', value: 'yes' }] }, facts)
		).toBe(false);
		expect(evaluate({ op: 'or', args: [rivals, belligerent] }, facts)).toBe(true);
		expect(evaluate({ op: 'not', args: [rivals] }, facts)).toBeNull();
	});

	it('takes no trigger as always true', () => {
		expect(evaluate(null, facts)).toBe(true);
	});
});

group('describe', () => {
	it('reads like the condition', () => {
		expect(
			describe({
				op: 'or',
				args: [
					{ leaf: 'has_policy_flag', value: 'unrestricted_wars' },
					{ leaf: 'has_policy_flag', value: 'liberation_wars' }
				]
			})
		).toBe('policy flag unrestricted wars or policy flag liberation wars');
		expect(describe({ op: 'not', args: [{ leaf: 'is_subject', value: 'yes' }] })).toBe(
			'not subject'
		);
		expect(describe({ leaf: 'num_rivals', cmp: '>', value: '1' })).toBe('num rivals > 1');
	});
});

group('perk and tree counts', () => {
	it('answers num_ascension_perks and num_tradition_categories from the save', () => {
		const f: Facts = {
			...facts,
			perks: ['ap_a'],
			traditions: ['tr_x_adopt', 'tr_x_1', 'tr_y_adopt']
		};
		expect(evaluate({ leaf: 'num_ascension_perks', cmp: '>', value: '1' }, f)).toBe(false);
		expect(
			evaluate({ leaf: 'num_ascension_perks', cmp: '>', value: '1' }, { ...f, perks: ['a', 'b'] })
		).toBe(true);
		expect(evaluate({ leaf: 'num_tradition_categories', cmp: '<', value: '7' }, f)).toBe(true);
	});
});

group('ship kinds', () => {
	// country_uses_bio_ships (4.5.2 scripted_triggers/07_scripted_triggers_ships.txt)
	const bio: Trigger = {
		op: 'and',
		args: [
			{ leaf: 'exists', value: 'this' },
			{ leaf: 'uses_ship_category', value: 'bio_ship' }
		]
	};
	it('answers uses_ship_category from the shipset, unknown without it', () => {
		expect(evaluate(bio, { ...facts, shipKinds: ['bio_ship', 'tiyanki'] })).toBe(true);
		expect(evaluate(bio, { ...facts, shipKinds: ['default_ship'] })).toBe(false);
		expect(evaluate(bio, { ...facts, shipKinds: null })).toBeNull();
	});
});

group('check_variable', () => {
	// as the extractor writes `check_variable = { which = discloud_fixed value >= discloud_team }`
	const test = (which: string, cmp: string, value: string, scope = ''): Trigger => ({
		op: 'and',
		args: [
			{ leaf: `${scope}check_variable.which`, value: which },
			{ leaf: `${scope}check_variable.value`, cmp, value }
		]
	});
	const f: Facts = { ...facts, variables: { cyber_individualist_society: 2, discloud_fixed: 2 } };

	it('reads the pair as one test, its scope in front', () => {
		expect(variableTest(test('discloud_fixed', '>=', 'discloud_team'))).toEqual({
			scope: '',
			which: 'discloud_fixed',
			cmp: '>=',
			value: 'discloud_team'
		});
		expect(variableTest(test('x', '=', '1', 'owner.'))?.scope).toBe('owner');
		expect(describe(test('discloud_fixed', '>=', 'discloud_team'))).toBe(
			'variable discloud_fixed >= discloud_team'
		);
	});

	it('names the variables tested, a number value not', () => {
		expect(testedVariables(test('discloud_fixed', '>=', 'discloud_team'))).toEqual([
			'discloud_fixed',
			'discloud_team'
		]);
		expect(testedVariables(test('discloud_fixed', '=', '0'))).toEqual(['discloud_fixed']);
	});

	it('compares our variables, a missing one 0, against a number or another variable', () => {
		expect(
			evaluate(test('cyber_individualist_society', '>=', 'cyber_collectivist_society'), f)
		).toBe(true);
		expect(
			evaluate(test('cyber_individualist_society', '>', 'cyber_collectivist_society'), f)
		).toBe(true);
		expect(evaluate(test('discloud_fixed', '=', '0'), f)).toBe(false);
		expect(evaluate(test('discloud_team', '=', '0'), f)).toBe(true);
	});

	it('is unknown without our variables, or in another scope', () => {
		expect(evaluate(test('discloud_fixed', '=', '2'), { ...facts, variables: null })).toBeNull();
		expect(evaluate(test('discloud_fixed', '=', '2', 'owner.'), f)).toBeNull();
	});
});
