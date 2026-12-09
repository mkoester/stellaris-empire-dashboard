import { pretty } from './format.ts';
import { gameYear, type Series } from './series.ts';
import { formatModifierValue, modifierLabel } from './modifiers.ts';
import type {
	GameData,
	PactKind,
	PatronAccord,
	PatronRelation,
	Shroud,
	Snapshot
} from './types.ts';

// The Shroud panel: what the game's Shroud screen shows of each contacted patron. Pure.

export type DeedRow = { key: string; name: string; title: string; weight: number };
export type PatronCard = {
	key: string;
	name: string;
	color: string | null;
	standing: number; // the game's "65 / 1000"
	contacted: boolean; // false: shown by the cheat only
	major: boolean; // one of the four on the axes (`major_patron`): the game's big quadrants
	calling: {
		name: string;
		tier: number;
		reward: number | null;
		start: string | null;
		completed: boolean;
		requirement: string | null; // what this tier asks: "Establish a Research Agreement."
		options: PactOptions | null; // a pact calling's: whom a new pact would count with
		pactCalling: boolean; // counts a first pact (`PACT_OF_CALLING`), whether hints show or not
	} | null;
	positive: DeedRow[]; // its deeds: towards it
	negative: DeedRow[]; // the opposite patron's deeds: away from it
	accords: (PatronAccord & { title: string })[];
	covenant: string | null;
	covenantDesc: string | null;
	preferred: boolean;
};

/**
 * The callings whose pact counts only with an empire we never had that pact with
 * (`events/shroud_events.txt`, `diplomacy_complex_po`: shroud.10360–10380 set
 * `establish_<pact>_with_<id>` on the accepting side and skip a pair where either side has it;
 * 4.6.2). A renewed research agreement counts nothing (Roaming Cybergang 2282.06: the Cradle of
 * Souls' Calling of Secrets stayed open after one with an empire it had in 2259).
 */
export const PACT_OF_CALLING: Record<string, PactKind> = {
	calling_establish_commercial_pact: 'commercial',
	calling_establish_defensive_pact: 'defensive',
	calling_establish_migration_treaty: 'migration',
	calling_establish_research_agreement: 'research'
};

/** Whom a pact calling would count with, by name; null names: the save was read before READER 94. */
/**
 * Whom a pact calling would count with: `candidates` null when the save was read before READER 94;
 * each with what stands in the way now (`why` empty: could be signed now, ≈). `federation`: members
 * holding the pact through it; `never`: empires the game never lets sign it with us.
 */
export type PactOptions = {
	candidates: { name: string; why: string[] }[] | null;
	federation: number;
	never: number;
};

/** The pacts tab's judgement of one empire (`pactCheck()`); null: not one it knows. */
export type PactJudge = (id: number) => { never: boolean; held: boolean; why: string[] } | null;

/**
 * The empires a new pact would count with: the save's `pactsOpen` less our federation's members
 * where the federation holds that pact for them (a research or trade federation's agreements and
 * pacts, free migration; every member is an ally, which holds a defensive pact). Federation
 * members of the screenshot 2026-12-09: Bloomwrought, a research federation member, lists us
 * under research agreements while neither relation says `research_agreement=yes`. Pure.
 */
export function pactOptions(
	kind: PactKind,
	s: Shroud,
	snap: Pick<Snapshot, 'relations' | 'federation'>,
	judge: PactJudge = () => null
): PactOptions {
	const open = s.pactsOpen?.[kind];
	const f = snap.federation;
	const viaFederation =
		f &&
		(kind === 'defensive' ||
			(kind === 'research' && f.settings?.researchAgreement) ||
			(kind === 'commercial' && f.settings?.commercialPact) ||
			(kind === 'migration' && f.settings?.freeMigration))
			? new Set(f.members)
			: new Set<number>();
	if (!open) return { candidates: null, federation: 0, never: 0 };
	const name = (id: number) =>
		(snap.relations ?? []).find((r) => r.countryId === id)?.name ?? 'unknown empire';
	const outside = open.filter((id) => !viaFederation.has(id));
	const judged = outside.map((id) => ({ id, j: judge(id) }));
	return {
		candidates: judged
			.filter(({ j }) => !j?.never && !j?.held)
			.map(({ id, j }) => ({ name: name(id), why: j?.why ?? [] }))
			// the ones open now first, then by name
			.sort((a, b) => a.why.length - b.why.length || a.name.localeCompare(b.name)),
		federation: open.length - outside.length,
		never: judged.filter(({ j }) => j?.never).length
	};
}

const capitalize = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const days = (n: number) => (n % 360 === 0 ? `${n / 360} years` : `${n} days`);

/** An accord's tooltip: its kind, what it does, what it costs and how often. Pure. */
export function accordTitle(a: PatronAccord): string {
	const cost = Object.entries(a.cost ?? {})
		.map(([k, v]) => `${v} ${capitalize(pretty(k.replace(/^sr_/, '')))}`)
		.join(', ');
	return [
		a.kind === 'active' ? 'Active accord: used on demand' : 'Passive accord: always in effect',
		...(a.modifiers ?? []).map((m) => `${modifierLabel(m)}: ${formatModifierValue(m)}`),
		...(a.description ? [a.description] : []),
		...(cost ? [`Cost: ${cost}`] : []),
		...(a.cooldown
			? [
					`Cooldown: ${days(a.cooldown)}${a.firstCooldown && a.firstCooldown !== a.cooldown ? `, the first ${days(a.firstCooldown)} after the covenant` : ''}`
				]
			: [])
	].join('\n');
}

/** A patron's standing: the month-start attunement towards it × 1000 (the game's screen). */
export const standing = (monthStart: { x: number; y: number }, p: { x: number; y: number }) =>
	Math.round(1000 * (monthStart.x * p.x + monthStart.y * p.y));

/**
 * Where a patron sits on the compass, clockwise from north (y up, as the game's screen draws it):
 * 0 north, 90 east, 180 south, 270 west; the centre's great patrons last (the user, 2026-12-09).
 */
export const clockwise = (p: { x: number; y: number }) =>
	p.x === 0 && p.y === 0 ? 360 : ((Math.atan2(p.x, p.y) * 180) / Math.PI + 360) % 360;

/** The patron across the circle: its deeds count against this one. */
export const opposite = (all: PatronRelation[], p: PatronRelation) =>
	all.find((o) => o !== p && o.x === -p.x && o.y === -p.y && (p.x !== 0 || p.y !== 0)) ?? null;

/**
 * A deed's tooltip: what the game counts (its patron objective's text), and how far each time
 * moves our attunement — towards the deed's patron, which for the opposite patron's deeds is away
 * from this one. The weight is the base; attunement bonuses raise it (an agenda's +40 %: the
 * game's "Voting +14" for a base 10, 2026-12-09). Pure.
 */
export function deedTitle(
	d: GameData['shroud']['deeds'][string] | undefined,
	patron: string,
	other: string | null
): string {
	const w = d?.attunement ?? 0;
	return [
		d?.requirement ? `Counts: ${d.requirement}` : null,
		d?.description ?? null,
		other
			? `A deed of ${other}, across the Shroud: each time it moves our attunement ${w} towards ${other}, away from ${patron} (base).`
			: `Each time: +${w} attunement towards ${patron} (base, before bonuses).`
	]
		.filter((x) => x !== null)
		.join('\n');
}

const deedRows = (
	keys: string[],
	data: GameData['shroud'],
	sign: 1 | -1,
	patron: string,
	other: string | null
): DeedRow[] =>
	keys
		.map((k) => ({
			key: k,
			name: data.deeds[k]?.name ?? k,
			title: deedTitle(data.deeds[k], patron, sign < 0 ? other : null),
			weight: sign * (data.deeds[k]?.attunement ?? 0)
		}))
		.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

/** What ⚙ shows of the Shroud: hints (`shroudHints`, a spoiler), every patron (`shroudAll`, a cheat). */
export type ShroudShown = { hints: boolean; all: boolean };

/**
 * The contacted patrons, as the game lists them — the others only with `all`. A pact calling's
 * options are a hint: only with `hints`.
 */
export function patronCards(
	s: Shroud,
	data: GameData['shroud'],
	snap: Pick<Snapshot, 'relations' | 'federation'> = { relations: [], federation: null },
	shown: ShroudShown = { hints: false, all: false },
	judgeOf: (kind: PactKind) => PactJudge = () => () => null
): PatronCard[] {
	return s.patrons
		.filter((p) => shown.all || p.contact === 'completed')
		.toSorted((a, b) => clockwise(a) - clockwise(b))
		.map((p) => {
			const info = data.patrons[p.patron];
			const calling = p.calling && data.callings[p.calling.key];
			const across = opposite(s.patrons, p);
			return {
				key: p.patron,
				name: info?.name ?? p.patron,
				color: info?.color ?? null,
				standing: standing(s.monthStart, p),
				contacted: p.contact === 'completed',
				major: info?.category === 'major_patron',
				calling: p.calling
					? {
							name: calling?.name ?? p.calling.key,
							tier: p.calling.tier,
							reward: calling?.tiers[p.calling.tier] ?? null,
							start: p.calling.start,
							completed: p.calling.completed,
							requirement: calling?.requirements?.[p.calling.tier] ?? null,
							pactCalling: p.calling.key in PACT_OF_CALLING,
							options:
								shown.hints && p.calling.key in PACT_OF_CALLING
									? pactOptions(
											PACT_OF_CALLING[p.calling.key],
											s,
											snap,
											judgeOf(PACT_OF_CALLING[p.calling.key])
										)
									: null
						}
					: null,
				positive: deedRows(p.deeds, data, 1, info?.name ?? p.patron, null),
				negative: deedRows(
					across?.deeds ?? [],
					data,
					-1,
					info?.name ?? p.patron,
					across ? (data.patrons[across.patron]?.name ?? across.patron) : null
				),
				accords: (info?.accords ?? []).map((a) => ({ ...a, title: accordTitle(a) })),
				covenant: info?.covenant ?? null,
				covenantDesc: info?.covenantDesc ?? null,
				preferred: s.preferred === p.patron
			};
		});
}

// ── History: what changed between two saves of the branch ─────────────────────────────────

export type ShroudEventKind = 'access' | 'delve' | 'contact' | 'calling' | 'preferred' | 'deeds';
export type ShroudEvent = { date: string; kind: ShroudEventKind; text: string };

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

/**
 * Each contacted patron's standing over the branch's saves, a line per patron (its name), null
 * before contact: the game's "−244 / 1000", month-start attunement towards it. Pure.
 */
export function standingSeries(snaps: Snapshot[], data: GameData['shroud']): Series {
	const saves = snaps.filter((s) => s.kind === 'save' && s.shroud);
	const known = [
		...new Set(
			saves.flatMap((s) =>
				(s.shroud?.patrons ?? []).filter((p) => p.contact === 'completed').map((p) => p.patron)
			)
		)
	];
	return {
		x: saves.map((s) => gameYear(s.date)),
		lines: Object.fromEntries(
			known.map((k) => [
				data.patrons[k]?.name ?? k,
				saves.map((s) => {
					const p = s.shroud?.patrons.find((x) => x.patron === k && x.contact === 'completed');
					return p && s.shroud ? standing(s.shroud.monthStart, p) : null;
				})
			])
		)
	};
}

/**
 * Our attunement's way through the Shroud: its place at each of the branch's saves, oldest first,
 * a point repeated by the next save dropped (the compass's optional path, the user's gimmick,
 * 2026-12-09). Pure.
 */
export function attunementPath(snaps: Snapshot[]): { x: number; y: number }[] {
	return snaps
		.flatMap((s) => (s.kind === 'save' && s.shroud ? [s.shroud.attunement] : []))
		.filter((p, i, all) => i === 0 || p.x !== all[i - 1].x || p.y !== all[i - 1].y);
}
