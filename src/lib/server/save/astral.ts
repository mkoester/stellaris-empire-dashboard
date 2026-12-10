import type { AstralReading, AstralRift, RelicsHeld } from '#lib/types.ts';
import type { RawSave } from '../save.ts';
import { isYes, items, list, num, numOrNull, type Raw, strOrNull } from './values.ts';

// the save's "none" for a country id
const NOBODY = new Set([4294967295, -1]);

/**
 * Our astral rifts and astral actions (docs/save-format.md, "Astral rifts and actions"):
 * `country.astral_rifts` (completed rifts, what unlocks actions),
 * `country.astral_actions_usage_states_array.<action> = { unlockable unlocked usages
 * next_usable_date }`, the top-level `astral_rifts.rifts.<id>` that we explore (`explorer`; `owner` is the empire whose space holds
 * it) or that wait for an explorer and we know of, and
 * `astral_rifts.astral_rifts_explored.<country> = { "<type>" … }`. Empty for an empire without
 * Astral Planes content (null in a snapshot means read before READER 95).
 */
export function astral(raw: Pick<RawSave, 'country' | 'countryId' | 'astralRifts'>): AstralReading {
	const states: Record<string, Raw> = raw.country?.astral_actions_usage_states_array ?? {};
	const actions = Object.entries(states).map(([key, a]) => ({
		key,
		unlocked: a?.unlocked === undefined ? null : isYes(a.unlocked),
		usages: numOrNull(a?.usages),
		nextUsable: strOrNull(a?.next_usable_date)
	}));
	const rifts: AstralRift[] = Object.entries((raw.astralRifts?.rifts ?? {}) as Record<string, Raw>)
		// ours, or waiting for an explorer and known to us (`interactable_by`; `explorable_by` is
		// every empire with the Rift Sphere, wherever the rift is)
		.filter(
			([, r]) =>
				r &&
				typeof r === 'object' &&
				(Number(r.explorer) === raw.countryId ||
					(r.status === 'waiting_for_explorer' && list(r.interactable_by).includes(raw.countryId)))
		)
		.map(([id, r]) => ({
			id: Number(id),
			type: String(r.type ?? ''),
			status: String(r.status ?? ''),
			owner: NOBODY.has(Number(r.owner)) ? null : numOrNull(r.owner),
			systemId: numOrNull(r.coordinate?.origin),
			difficulty: numOrNull(r.difficulty),
			clues: numOrNull(r.clues),
			daysLeft: numOrNull(r.days_left),
			fleet: numOrNull(r.explorer_fleet),
			leader: numOrNull(r.leader),
			event: strOrNull(r.event?.event_id),
			log: items(r.log)
				.filter((l) => l && typeof l === 'object')
				.map((l) => ({
					date: String(l.date ?? ''),
					clues: num(l.clues),
					roll: num(l.roll),
					bonus: num(l.bonus),
					difficulty: num(l.difficulty)
				}))
		}));
	const explored = items(raw.astralRifts?.astral_rifts_explored?.[String(raw.countryId)]).map(
		String
	);
	return { completed: num(raw.country?.astral_rifts), actions, rifts, explored };
}

/** The relics we hold: `country.relics = { "r_…" }`, `last_activated_relic`, `last_received_relic`. */
export function relics(raw: Pick<RawSave, 'country'>): RelicsHeld {
	return {
		held: items(raw.country?.relics).map(String),
		lastActivated: strOrNull(raw.country?.last_activated_relic),
		lastReceived: strOrNull(raw.country?.last_received_relic)
	};
}
