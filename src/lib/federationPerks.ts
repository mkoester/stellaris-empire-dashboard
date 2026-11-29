import type { EffectSource } from './effects.ts';
import type { FederationPerk, PerkScope } from './federationData.ts';
import { describe, evaluate, type Facts } from './triggers.ts';
import type { Explanation } from './types.ts';

// A federation's perks with what they do (data DB `federation_perk_modifier`), by whom each
// modifier applies to, and what of it reaches us: the members' part always, the president's
// while we hold the presidency. The federation's own part and the delegates' (each delegate — the
// game's word for an envoy assigned to it — in the
// federation, whoever sent it) are shown, not summed.

export const SCOPE_LABEL: Record<PerkScope, string> = {
	members: 'every member',
	leader: 'the president',
	federation: 'the federation',
	envoy: 'each delegate'
};
const ORDER: PerkScope[] = ['members', 'leader', 'federation', 'envoy'];

export type PerkGroup = { scope: PerkScope; label: string; effects: Explanation };
export type PerkRow = {
	key: string;
	name: string;
	level: number;
	groups: PerkGroup[]; // empty: the game's text is all there is (`text`)
	text: string | null;
};

const explanation = (title: string, p: FederationPerk, scope: PerkScope): Explanation => ({
	title,
	description: null,
	modifiers: p.modifiers.filter((m) => m.scope === scope).map(({ scope: _, ...m }) => m),
	text: null,
	facts: []
});

/** The perks in the order held, each with its modifiers grouped by whom they apply to. */
export function perkRows(
	keys: string[],
	perks: Record<string, FederationPerk>,
	levelOf: (key: string) => number
): PerkRow[] {
	return keys.map((key) => {
		const p = perks[key];
		const name = p?.name ?? key;
		return {
			key,
			name,
			level: levelOf(key),
			groups: p
				? ORDER.filter((sc) => p.modifiers.some((m) => m.scope === sc)).map((scope) => ({
						scope,
						label: SCOPE_LABEL[scope],
						effects: explanation(name, p, scope)
					}))
				: [],
			text: p?.effect ?? null
		};
	});
}

/** A triggered modifier's condition, readable ("if crisis"); '' for a plain one. */
export const conditionOf = (when: Parameters<typeof describe>[0] | undefined) =>
	when ? `if ${describe(when)}` : '';

/**
 * What of the perks applies to us, as sources for `totalEffects()`: the members' modifiers, and
 * the president's while we are it. A triggered one counts when its condition holds for us;
 * one the save cannot decide is left out.
 */
export function ourPerkSources(
	keys: string[],
	perks: Record<string, FederationPerk>,
	president: boolean,
	f: Facts
): EffectSource[] {
	return keys.flatMap((key) => {
		const p = perks[key];
		if (!p) return [];
		const modifiers = p.modifiers
			.filter((m) => m.scope === 'members' || (president && m.scope === 'leader'))
			.filter((m) => !m.when || evaluate(m.when, f) === true)
			.map(({ scope: _, ...m }) => m);
		return modifiers.length ? [{ name: p.name, modifiers }] : [];
	});
}
