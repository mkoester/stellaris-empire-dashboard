import type { GameData, PatronRelation, Shroud, Snapshot } from './types.ts';

// The Shroud panel: what the game's Shroud screen shows of each contacted patron. Pure.

export type DeedRow = { key: string; name: string; weight: number };
export type PatronCard = {
	key: string;
	name: string;
	color: string | null;
	standing: number; // the game's "65 / 1000"
	calling: {
		name: string;
		tier: number;
		reward: number | null;
		start: string | null;
		completed: boolean;
		firstPactOnly: boolean; // `FIRST_PACT_ONLY`
	} | null;
	positive: DeedRow[]; // its deeds: towards it
	negative: DeedRow[]; // the opposite patron's deeds: away from it
	accords: { kind: string; name: string }[];
	covenant: string | null;
	preferred: boolean;
};

/**
 * The callings whose pact counts only with an empire we never had that pact with
 * (`events/shroud_events.txt`, `diplomacy_complex_po`: shroud.10360–10380 set
 * `establish_<pact>_with_<id>` on the accepting side and skip a pair where either side has it;
 * 4.6.2). A renewed research agreement counts nothing (Roaming Cybergang 2282.06: the Cradle of
 * Souls' Calling of Secrets stayed open after one with an empire it had in 2259).
 */
export const FIRST_PACT_ONLY = new Set([
	'calling_establish_commercial_pact',
	'calling_establish_defensive_pact',
	'calling_establish_migration_treaty',
	'calling_establish_research_agreement'
]);

/** A patron's standing: the month-start attunement towards it × 1000 (the game's screen). */
export const standing = (monthStart: { x: number; y: number }, p: { x: number; y: number }) =>
	Math.round(1000 * (monthStart.x * p.x + monthStart.y * p.y));

/** The patron across the circle: its deeds count against this one. */
export const opposite = (all: PatronRelation[], p: PatronRelation) =>
	all.find((o) => o !== p && o.x === -p.x && o.y === -p.y && (p.x !== 0 || p.y !== 0)) ?? null;

const deedRows = (keys: string[], data: GameData['shroud'], sign: 1 | -1): DeedRow[] =>
	keys
		.map((k) => ({
			key: k,
			name: data.deeds[k]?.name ?? k,
			weight: sign * (data.deeds[k]?.attunement ?? 0)
		}))
		.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

/** The contacted patrons, as the game lists them — the others stay hidden. */
export function patronCards(s: Shroud, data: GameData['shroud']): PatronCard[] {
	return s.patrons
		.filter((p) => p.contact === 'completed')
		.map((p) => {
			const info = data.patrons[p.patron];
			const calling = p.calling && data.callings[p.calling.key];
			return {
				key: p.patron,
				name: info?.name ?? p.patron,
				color: info?.color ?? null,
				standing: standing(s.monthStart, p),
				calling: p.calling
					? {
							name: calling?.name ?? p.calling.key,
							tier: p.calling.tier,
							reward: calling?.tiers[p.calling.tier] ?? null,
							start: p.calling.start,
							completed: p.calling.completed,
							firstPactOnly: FIRST_PACT_ONLY.has(p.calling.key)
						}
					: null,
				positive: deedRows(p.deeds, data, 1),
				negative: deedRows(opposite(s.patrons, p)?.deeds ?? [], data, -1),
				accords: info?.accords ?? [],
				covenant: info?.covenant ?? null,
				preferred: s.preferred === p.patron
			};
		});
}

// ── History: what changed between two saves of the branch ─────────────────────────────────

export type ShroudEventKind =
	'access' | 'delve' | 'contact' | 'calling' | 'preferred' | 'deeds' | 'standing';
export type ShroudEvent = { date: string; kind: ShroudEventKind; text: string };

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** What changed in the Shroud from one save to the next, for the patrons we know there. Pure. */
export function shroudChanges(
	before: Shroud | null,
	after: Shroud,
	date: string,
	data: GameData['shroud']
): ShroudEvent[] {
	const ev = (kind: ShroudEventKind, text: string): ShroudEvent => ({ date, kind, text });
	const name = (k: string) => data.patrons[k]?.name ?? k;
	if (!before) return [ev('access', 'first save with access to the Shroud')];
	const was = new Map(before.patrons.map((p) => [p.patron, p]));
	const known = after.patrons.filter((p) => p.contact === 'completed');
	const out: ShroudEvent[] = [];
	if (after.lastDelve && after.lastDelve !== before.lastDelve)
		out.push(ev('delve', `delve into the Shroud (${after.lastDelve})`));
	for (const p of known) {
		const old = was.get(p.patron);
		if (old?.contact !== 'completed') out.push(ev('contact', `contact with ${name(p.patron)}`));
		const c = p.calling;
		const o = old?.calling ?? null;
		const cname = (k: string) => data.callings[k]?.name ?? k;
		const reward = (k: string, tier: number) => data.callings[k]?.tiers[tier] ?? null;
		if (c && (!o || o.key !== c.key || o.start !== c.start))
			out.push(ev('calling', `${name(p.patron)}: new calling ${cname(c.key)}, tier ${c.tier}`));
		else if (c && o && c.tier !== o.tier) {
			const r = reward(o.key, o.tier);
			out.push(
				ev(
					'calling',
					`${name(p.patron)}: ${cname(c.key)} tier ${o.tier} done${r === null ? '' : ` (base reward ${r})`}, now tier ${c.tier}`
				)
			);
		}
		if (c && c.completed && !(o?.completed && o.key === c.key && o.start === c.start)) {
			const r = reward(c.key, c.tier);
			out.push(
				ev(
					'calling',
					`${name(p.patron)}: ${cname(c.key)} completed${r === null ? '' : ` (base reward ${r})`}`
				)
			);
		}
		const gained = p.deeds.filter((d) => !(old?.deeds ?? []).includes(d));
		const lost = (old?.deeds ?? []).filter((d) => !p.deeds.includes(d));
		if (old?.contact === 'completed' && (gained.length || lost.length))
			out.push(
				ev(
					'deeds',
					`${name(p.patron)}'s deeds: ${[
						...gained.map((d) => `+ ${data.deeds[d]?.name ?? d}`),
						...lost.map((d) => `− ${data.deeds[d]?.name ?? d}`)
					].join(', ')}`
				)
			);
	}
	if (after.preferred !== before.preferred && after.preferred)
		out.push(ev('preferred', `preferred patron: ${name(after.preferred)}`));
	const moved = known.flatMap((p) => {
		const now = standing(after.monthStart, p);
		const d = now - standing(before.monthStart, p);
		return d ? [`${name(p.patron)} ${now} (${signed(d)})`] : [];
	});
	if (moved.length) out.push(ev('standing', `standing: ${moved.join(', ')}`));
	return out;
}

/** The branch's Shroud history from its saves: newest save first, each save's changes in order. Pure. */
export function shroudHistory(snaps: Snapshot[], data: GameData['shroud']): ShroudEvent[] {
	const saves = snaps.filter((s) => s.kind === 'save');
	return saves
		.map((s, i) =>
			// the branch's first save says nothing of what came before it
			s.shroud && i > 0 ? shroudChanges(saves[i - 1].shroud, s.shroud, s.date, data) : []
		)
		.reverse()
		.flat();
}
