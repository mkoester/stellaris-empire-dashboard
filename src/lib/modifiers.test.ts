import { describe, expect, it } from 'vitest';
import {
	distinctModifiers,
	formatModifierValue,
	modifierColor,
	modifierLabel,
	modifierResource,
	modifierTintKey
} from './modifiers.ts';

const mod = (key: string, value: number, positiveIsGood = true, label: string | null = null) => ({
	key,
	value,
	positiveIsGood,
	label
});

describe('formatModifierValue', () => {
	it('takes the game’s own percentage flag over the key pattern, either way', () => {
		// common/scripted_modifiers (4.6.2): `percentage = yes` on a ship bonus from soldiers,
		// `percentage = no` on an `_exp_gain` the pattern would make a %
		expect(
			formatModifierValue({ ...mod('weapon_kinetic_from_soldiers', 0.05), percent: true })
		).toBe('+5%');
		expect(
			formatModifierValue({ ...mod('on_fauna_capture_scientist_exp_gain', 50), percent: false })
		).toBe('+50');
		expect(formatModifierValue({ ...mod('pop_happiness', 0.05), percent: null })).toBe('+5%');
	});
	it('trust growth is a % (the game: "5% Trust Growth" for 0.05)', () => {
		expect(formatModifierValue(mod('country_trust_growth', 0.5))).toBe('+50%');
	});
});

describe('modifierResource', () => {
	it('names the resource a modifier changes, or none', () => {
		expect(modifierResource('country_unity_produces_mult')).toBe('unity');
		expect(modifierResource('planet_jobs_consumer_goods_produces_mult')).toBe('consumer_goods');
		expect(modifierResource('country_physics_research_produces_mult')).toBe('physics_research');
		expect(modifierResource('leaders_upkeep_mult')).toBeNull();
		expect(modifierResource('planet_stability_add')).toBeNull();
		expect(modifierResource('energy_weapon_damage_mult')).toBeNull();
	});
});

describe('modifierTintKey', () => {
	it('tints by resource first, then by topic', () => {
		expect(modifierTintKey('country_unity_produces_mult')).toBe('unity');
		expect(modifierTintKey('planet_amenities_add')).toBe('amenities');
		expect(modifierTintKey('planet_amenities_no_happiness_add')).toBe('amenities');
		expect(modifierTintKey('planet_stability_add')).toBe('stability');
		expect(modifierTintKey('leaders_upkeep_mult')).toBe('leader');
		expect(modifierTintKey('species_leader_exp_gain')).toBe('leader');
		expect(modifierTintKey('ship_speed_mult')).toBeNull();
	});
});

describe('modifiers', () => {
	it('formats percentage families as percent, others raw', () => {
		expect(formatModifierValue(mod('starbase_upgrade_speed_mult', 0.5))).toBe('+50%');
		expect(formatModifierValue(mod('country_starbase_capacity_add', 2))).toBe('+2');
		expect(formatModifierValue(mod('planet_crime_add', -25))).toBe('-25');
	});

	it('colours by whether the direction is good', () => {
		expect(modifierColor(mod('planet_crime_add', -25, false))).toBe('text-green-600');
		expect(modifierColor(mod('planet_stability_add', -1))).toBe('text-red-600');
	});

	it('uses the label, minus loc commands, or a readable key', () => {
		expect(modifierLabel(mod('x_add', 1, true, 'Stability [icon]'))).toBe('Stability');
		expect(modifierLabel(mod('planet_crime_add', 1))).toBe('Planet Crime');
	});
});

describe('traitCost', async () => {
	const { traitCost } = await import('./server/explain.ts');
	it('says costs or gives', () => {
		expect(traitCost(2)).toBe('costs 2 trait points');
		expect(traitCost(-1)).toBe('gives 1 trait point');
	});

	it('lists modifiers that read alike once (the arkship tiers of a nomad agenda)', () => {
		const tier = (n: number, value = 0.05) =>
			mod(
				`shipsize_civilian_arkship_tier_${n}_science_survey_speed`,
				value,
				true,
				'Civilian Arkship Survey Speed'
			);
		const list = [tier(1), tier(2), tier(3), tier(1, 0.1)];
		expect(distinctModifiers(list).map((m) => [m.key, m.value])).toEqual([
			['shipsize_civilian_arkship_tier_1_science_survey_speed', 0.05],
			['shipsize_civilian_arkship_tier_1_science_survey_speed', 0.1]
		]);
	});
});
