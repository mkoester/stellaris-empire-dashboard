import { colorOf } from './colors.ts';
import type { Modifier } from './types.ts';

// Modifier display, copied from stellaris-empire-planner `src/lib/civics.ts`
// (isPercentModifier, formatModifierValue, modifierLabel, modifierColor) — keep the two in step.
// Only the colours differ: this page has a light background.

// `trust_growth`: the game prints `country_trust_growth = 0.05` as "5% Trust Growth"
// (`envoy_unity_1_effect`). The game's own flag wins where it has one (`Modifier.percent`, from
// common/scripted_modifiers' `percentage`): 29 of its 155 declarations disagree with the pattern.
function isPercentModifier(key: string): boolean {
	if (key.includes('_mult') || key.endsWith('_perc')) return true;
	return /habitability|_happiness$|_attraction$|_tolerance$|_exp_gain$|research_speed$|survey_speed|_chance_add$|army_health$|weapon_damage$|orbital_bombardment_damage$|_cooldown$|_fee$|storm_repulsion|trust_growth$/.test(
		key
	);
}

/** Percentage families show `value × 100`%, everything else the raw number. */
export function formatModifierValue(mod: Modifier): string {
	const sign = mod.value > 0 ? '+' : '';
	if (mod.percent ?? isPercentModifier(mod.key)) {
		const pct = mod.value * 100;
		const n = Number.isInteger(pct) ? pct : parseFloat(pct.toFixed(2));
		return `${sign}${n}%`;
	}
	const n = Number.isInteger(mod.value) ? mod.value : parseFloat(mod.value.toFixed(2));
	return `${sign}${n}`;
}

export function modifierColor(mod: Modifier): string {
	return mod.value > 0 === mod.positiveIsGood ? 'text-green-600' : 'text-red-600';
}

export function modifierLabel(mod: Modifier): string {
	const label = mod.label?.replace(/\[.*?\]/g, '').trim();
	if (label) return label;
	const key = mod.key.replace(/_(add|mult)(_uninhabitable)?$/, '');
	return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Not part of the planner copy — the dashboard's own.

/**
 * The lines a reader can tell apart: of modifiers that read the same (value, label, colour), the
 * first. The game labels some keys alike — an agenda's `shipsize_civilian_arkship_tier_1/2/3_*`
 * all read "Civilian Arkship …" — and three equal lines say nothing a single one does not.
 */
export function distinctModifiers(list: Modifier[]): Modifier[] {
	const seen = new Set<string>();
	return list.filter((m) => {
		const line = `${formatModifierValue(m)}|${modifierLabel(m)}|${modifierColor(m)}`;
		if (seen.has(line)) return false;
		seen.add(line);
		return true;
	});
}

const RESOURCES =
	/(?:^|_)(energy|minerals|food|alloys|consumer_goods|unity|influence|trade|physics_research|society_research|engineering_research|exotic_gases|rare_crystals|volatile_motes|minor_artifacts|nanites|astral_threads|sr_dark_matter|sr_living_metal|sr_zro)_(?:produces|upkeep|cost)(?:_|$)/;

/**
 * The resource a modifier changes the output, upkeep or cost of (`country_unity_produces_mult`,
 * `planet_jobs_food_produces_mult`), for its colour; null when it names none.
 */
export const modifierResource = (key: string): string | null => RESOURCES.exec(key)?.[1] ?? null;

// What else a modifier label is tinted by: the dashboard's own colours (#lib/colors.ts), the game's
// icons for these being gold like energy (the user's choice, 2026-11-21)
const TOPICS: [RegExp, string][] = [
	[/(?:^|_)amenities(?:_|$)/, 'amenities'],
	[/(?:^|_)stability(?:_|$)/, 'stability'],
	[/(?:^|_)leaders?(?:_|$)/, 'leader']
];

/** The colour key of a modifier's label: its resource's, else its topic's (amenities, …); null. */
export const modifierTintKey = (key: string): string | null =>
	modifierResource(key) ?? TOPICS.find(([re]) => re.test(key))?.[1] ?? null;

/** A modifier's label colour, as everywhere else (unity, research, leaders, …); none. */
export const modifierTint = (key: string): string | undefined => {
	const k = modifierTintKey(key);
	return k ? colorOf(k) : undefined;
};
