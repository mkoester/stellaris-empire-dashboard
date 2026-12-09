import { colorOf } from './colors.ts';
import { fmt, pretty } from './format.ts';
import { describe, evaluate, testedVariables, type Facts, type Trigger } from './triggers.ts';
import type { Resources } from './types.ts';

// What anomalies, special projects and dig-site chapters lead to: the effect trees of the data
// DB's `outcome` table (stellaris-data-extraction `extractor/outcomes.py` documents the node
// kinds), the markers that say what kind of outcome it is, and their text. Pure.

type Named = { k: string; name: string | null };
// w_if: a conditional branch's weight while its conditions hold (data DBs since the outcome tree).
// `c`: the condition on our empire (data DBs since 2026-11-17), read by `resolve()`, which drops it
// and marks `off` what this empire cannot get (`why`: the condition, readable).
// d: the condition as written, any scope, for display (data DBs since 2026-11-26); head: both read
// against this empire (`resolve()`)
export type Branch = {
	w: number;
	cond: boolean;
	w_if?: number;
	c?: Trigger;
	d?: Trigger;
	head?: IfHead;
	off?: boolean;
	e: OutcomeNode[];
};
export type Option = {
	name: string | null;
	cond: boolean;
	// the indices of the event's `option` blocks it stands for, where alike ones were merged (data
	// DBs since 2026-11-29); elsewhere its place is its index (`pickedOption()`)
	n?: number[];
	c?: Trigger;
	d?: Trigger;
	head?: IfHead;
	off?: boolean;
	why?: string;
	e: OutcomeNode[];
};
export type OutcomeNode =
	| { t: 'res'; r: string; n: number; scaled?: boolean }
	| { t: 'months'; r: string; n?: number; min?: number; max?: number }
	| ({ t: 'tech'; p?: number } & Named)
	// remove: remove_modifier / remove_deposit / remove_trait (data DBs since 2026-11-29)
	| ({ t: 'modifier'; days?: number; remove?: boolean } & Named)
	| ({ t: 'project'; sub?: OutcomeNode[] } & Named)
	| ({ t: 'deposit' | 'trait'; remove?: boolean } & Named)
	| ({ t: 'option' | 'relic' | 'pc' | 'megastructure' } & Named)
	// what an effect changes by name, and the world around (data DBs since 2026-11-29)
	| ({ t: 'building' | 'district' | 'zone' | 'tradition' | 'ethic' } & Named)
	| ({ t: 'civic'; remove?: boolean } & Named)
	| { t: 'government'; authority?: Named } // no authority: a random one
	// set_owner: a planet or ship (`what`, by its scope's name) changes hands; `target` as written
	| { t: 'owner'; to: 'us' | 'other' | '?'; what?: 'planet' | 'ship'; target?: string }
	// create_pop_group: `n` its size or the game's default, ± `random`; whose species where it says
	| { t: 'pops'; n?: number; random?: number; species?: 'ours' | 'other' }
	| { t: 'army'; mine: boolean; n: number }
	| { t: 'planet_size' | 'trust'; n: number }
	| { t: 'hostile'; war?: boolean } // a faction-type country attacks you; war: declare_war
	| { t: 'country' | 'contact' | 'kill_pops' }
	| ({ t: 'specimen'; cat?: string } & Named) // cat: its category (`withSpecimens()`)
	| { t: 'clear_deposits' | 'leader' | 'kill_leader' | 'destroy' }
	// the traits `modify_species` adds and removes (data DBs since 2026-11-29; before: neither)
	| { t: 'species'; add?: Named[]; remove?: Named[] }
	// a random species trait with `tag`, not `not`, from `traits` (cost < 0: a negative one); the
	// game leaves out what the species cannot take (data DBs since 2026-11-29)
	| { t: 'trait_tag'; tag: string; not?: string; traits: (Named & { cost?: number })[] }
	| ({ t: 'opinion' } & Named) // add_opinion_modifier, whoever's of whom
	| { t: 'xp'; n: number }
	| { t: 'fleet'; mine: boolean }
	| { t: 'note'; text: string }
	| { t: 'random'; b: Branch[] }
	| {
			t: 'if';
			b: OutcomeNode[][];
			else: boolean;
			c?: (Trigger | null)[];
			// each branch's limit as written, whatever its scope (data DBs since 2026-11-26): text only
			d?: (Trigger | null)[];
			taken?: (boolean | null)[];
			heads?: (IfHead | null)[]; // `resolve()`: each branch's condition, readable
	  }
	| {
			t: 'event';
			id: string;
			title: string | null;
			delay?: number;
			c?: Trigger;
			off?: boolean;
			why?: string;
			e: OutcomeNode[];
			o: Option[];
	  }
	| { t: 'later'; days: number; e: OutcomeNode[] }
	| { t: 'ref'; id: string; title: string | null; shared?: boolean }
	| { t: 'chapter'; n: number; difficulty: number | null; e: OutcomeNode[] };

/** An `if` branch's condition, readable: `ours` when it asks something of our empire (`c`), else
 * it is the planet's, the ship's or the event's (`d`); `now` what it says for us today, where
 * the chain may still change it (a flag, a tech). */
export type IfHead = {
	why: string;
	ours: boolean;
	now: boolean | null;
	parts?: CondPart[];
	vars?: HeldVariable[]; // the variables it tests, where the save holds them
};
/** A variable a condition tests, as the save holds it now, and whose it is ("you", an empire). */
export type HeldVariable = { name: string; value: number; owner: string };
/** One part of a condition on our empire (an `and`'s), with what it says today. */
export type CondPart = { text: string; now: boolean | null };

const OPAQUE = 'a test of the ship, its leader or the planet';
const FOREIGN =
	'a condition on the planet, the ship or the event, not on your empire: the save does not answer it here';

/**
 * A condition, readable: the text from `d` (as written, every scope opened) or else `c`; whether
 * `c` asks it of our empire; with facts, what it and each of its parts say today (`evaluate()`:
 * the chain may still change that).
 */
export function condHead(
	c: Trigger | null | undefined,
	d: Trigger | null | undefined,
	f: Facts | null = null,
	names: Record<string, string> = {}
): IfHead | null {
	const shown = d ?? c;
	if (!shown) return null;
	const why = describe(shown, names);
	const held = f ? heldVariables(shown, f) : [];
	const vars = held.length ? { vars: held } : {};
	if (!c) return { why, ours: false, now: null, ...vars };
	const args = 'op' in c && c.op === 'and' ? c.args : [c];
	const parts =
		f && args.length > 1
			? args.map((a) => ({
					text: 'leaf' in a && a.leaf === 'complex' ? OPAQUE : describe(a, names),
					now: evaluate(a, f)
				}))
			: undefined;
	return { why, ours: true, now: f ? evaluate(c, f) : null, ...(parts ? { parts } : {}), ...vars };
}

/** The variables `t` tests that the save holds: ours (a missing one 0, as the game reads it) and
 * those of our federation and its members (`Facts.heldVariables`). */
function heldVariables(t: Trigger, f: Facts): HeldVariable[] {
	const names = [...new Set(testedVariables(t))];
	const others = (f.heldVariables ?? []).filter((v) => names.includes(v.name));
	const ours = f.variables
		? names.flatMap((n) =>
				n in f.variables! || !others.some((v) => v.name === n)
					? [{ name: n, value: f.variables![n] ?? 0, owner: 'you' }]
					: []
			)
		: [];
	return [...ours, ...others];
}

/** The variables of a condition as the save holds them: "in the save, Mishar Pact’s: discloud_fixed 2, …". */
export function heldNote(vars: HeldVariable[] | undefined): string {
	if (!vars?.length) return '';
	const by = new Map<string, string[]>();
	for (const v of vars) by.set(v.owner, [...(by.get(v.owner) ?? []), `${v.name} ${fmt(v.value)}`]);
	return `in the save, ${[...by].map(([o, l]) => `${o === 'you' ? 'yours' : `${o}’s`}: ${l.join(', ')}`).join('; ')}`;
}

/** Every variable name an outcome tree's conditions test: what the save reader keeps. */
export function conditionVariables(trees: OutcomeNode[][]): string[] {
	const names = new Set<string>();
	const cond = (t: Trigger | null | undefined) =>
		t && testedVariables(t).forEach((n) => names.add(n));
	const walk = (x: unknown): void => {
		if (Array.isArray(x)) return x.forEach(walk);
		if (!x || typeof x !== 'object') return;
		for (const [k, v] of Object.entries(x))
			if (k === 'c' || k === 'd')
				(Array.isArray(v) ? (v as (Trigger | null)[]) : [v as Trigger]).forEach(cond);
			else walk(v);
	};
	trees.forEach(walk);
	return [...names].sort();
}

/** What a condition says for us now, after its text, and its parts on hover. */
export function condNote(h: IfHead): { note: string; title: string } {
	const held = heldNote(h.vars);
	if (!held) return condNoteOf(h);
	const n = condNoteOf(h);
	const title = `${n.title}\nthe variables it tests, as the save holds them now: the chain may still change them`;
	return { note: n.note ? `${n.note.slice(0, -1)}; ${held})` : ` (${held})`, title };
}

function condNoteOf(h: IfHead): { note: string; title: string } {
	if (!h.ours) return { note: ' (not your empire’s)', title: FOREIGN };
	const p = h.parts;
	const list = p
		? `\n${p.map((x) => `${x.now === true ? '✓' : x.now === false ? '✗' : '?'} ${x.text}`).join('\n')}`
		: '';
	const title = `a condition on your empire, as it stands now: the chain may still change it${list}`;
	if (h.now === true) return { note: ' (holds now)', title };
	if (h.now === false) {
		const no = p?.filter((x) => x.now === false) ?? [];
		return {
			note:
				no.length && p && p.length > 1
					? ` (not now: ${no.map((x) => x.text).join('; ')})`
					: ' (not now)',
			title
		};
	}
	const known = p?.filter((x) => x.now !== null) ?? [];
	return {
		note:
			p && known.length
				? ` (now ${known.length} of ${p.length} parts known, all holding; open: ${p
						.filter((x) => x.now === null)
						.map((x) => x.text)
						.join('; ')})`
				: '',
		title
	};
}

/** A branch's or option's condition: as `resolve()` read it, else from its raw `c` / `d`. */
export const headOf = (x: { head?: IfHead; c?: Trigger; d?: Trigger }) =>
	x.head ?? condHead(x.c, x.d);

export type Marker = 'fixed' | 'random' | 'choice' | 'depends' | 'project' | 'later' | 'risk';

export const MARKERS: Record<Marker, { label: string; title: string; color: string }> = {
	fixed: {
		label: 'known',
		title: 'One outcome: no chance, no choice, nothing depending on your empire',
		color: '#1baf7a'
	},
	random: { label: 'random', title: 'Chance decides between outcomes', color: '#a855f7' },
	choice: { label: 'choice', title: 'You pick between options on the way', color: '#3b82f6' },
	depends: {
		label: 'depends',
		title: 'What happens depends on your empire, the scientist or the planet',
		color: '#eda100'
	},
	project: {
		label: 'project',
		title: 'Leads on to a further special project (its outcome is included)',
		color: '#64748b'
	},
	later: { label: 'later', title: 'Something pays off a year or more later', color: '#0ea5e9' },
	risk: {
		label: 'risk',
		title:
			'Can cost a leader, a ship or resources, give a negative trait, or bring a fleet that is not yours (in some branch)',
		color: '#e34948'
	}
};
const ORDER: Marker[] = ['fixed', 'random', 'choice', 'depends', 'project', 'later', 'risk'];

/** Project nodes with their project's own tree as `sub`, recursively; a project seen higher up
 * stays bare (the game's chains can loop back). */
export function withProjects(
	tree: OutcomeNode[],
	projects: Record<string, OutcomeNode[]>,
	seen: ReadonlySet<string> = new Set()
): OutcomeNode[] {
	const go = (list: OutcomeNode[], seen: ReadonlySet<string>): OutcomeNode[] =>
		list.map((n) => {
			switch (n.t) {
				case 'project': {
					const sub = projects[n.k];
					return sub && !seen.has(n.k)
						? { ...n, sub: go(sub, new Set([...seen, n.k])) }
						: { ...n, sub: undefined };
				}
				case 'random':
					return { ...n, b: n.b.map((b) => ({ ...b, e: go(b.e, seen) })) };
				case 'if':
					return { ...n, b: n.b.map((b) => go(b, seen)) };
				case 'event':
					return { ...n, e: go(n.e, seen), o: n.o.map((o) => ({ ...o, e: go(o.e, seen) })) };
				case 'later':
				case 'chapter':
					return { ...n, e: go(n.e, seen) };
				default:
					return n;
			}
		});
	return go(tree, seen);
}

/**
 * Refs to an event with its own row (a choice event, data DBs since 2026-11-29) replaced by that
 * row's event, `depth` levels deep: a choice leading to a choice shows both. An event seen higher
 * up stays a ref (the game's chains loop back), and so does one deeper than `depth`.
 */
export function withEvents(
	tree: OutcomeNode[],
	events: Record<string, OutcomeNode[]>,
	depth = 2,
	seen: ReadonlySet<string> = new Set()
): OutcomeNode[] {
	const go = (list: OutcomeNode[], seen: ReadonlySet<string>, left: number): OutcomeNode[] =>
		list.map((n): OutcomeNode => {
			switch (n.t) {
				case 'ref': {
					const row = events[n.id]?.[0];
					return row?.t === 'event' && !n.shared && left > 0 && !seen.has(n.id)
						? go([row], new Set([...seen, n.id]), left - 1)[0]
						: n;
				}
				case 'random':
					return { ...n, b: n.b.map((b) => ({ ...b, e: go(b.e, seen, left) })) };
				case 'if':
					return { ...n, b: n.b.map((b) => go(b, seen, left)) };
				case 'event': {
					const inner = new Set([...seen, n.id]);
					return {
						...n,
						e: go(n.e, inner, left),
						o: n.o.map((o) => ({ ...o, e: go(o.e, inner, left) }))
					};
				}
				case 'later':
				case 'chapter':
					return { ...n, e: go(n.e, seen, left) };
				default:
					return n;
			}
		});
	return go(tree, seen, depth);
}

/**
 * A window with one option and the title of the window before it spliced into that one: the
 * game's conversations (C.A.R.E., ancrel.2062–2067) open the same titled window several times, and
 * each heading would only repeat it. A window with a condition, a delay or a choice stays.
 */
export function sameWindows(tree: OutcomeNode[], title: string | null = null): OutcomeNode[] {
	const go = (list: OutcomeNode[], title: string | null): OutcomeNode[] =>
		list.flatMap((n): OutcomeNode[] => {
			switch (n.t) {
				case 'event': {
					const inner = (l: OutcomeNode[]) => go(l, n.title);
					if (
						title !== null &&
						n.title === title &&
						!n.c &&
						!n.delay &&
						n.o.length <= 1 &&
						!n.o.some((o) => o.cond)
					)
						return [...inner(n.e), ...n.o.flatMap((o) => inner(o.e))];
					return [{ ...n, e: inner(n.e), o: n.o.map((o) => ({ ...o, e: inner(o.e) })) }];
				}
				case 'random':
					return [{ ...n, b: n.b.map((b) => ({ ...b, e: go(b.e, title) })) }];
				case 'if':
					return [{ ...n, b: n.b.map((b) => go(b, title)) }];
				case 'later':
				case 'chapter':
					return [{ ...n, e: go(n.e, title) }];
				case 'project':
					// a project's window is its own: its title starts afresh
					return [n.sub ? { ...n, sub: go(n.sub, null) } : n];
				default:
					return [n];
			}
		});
	return go(tree, title);
}

/** Specimen nodes with their category (`cat`), from the data DB's specimens. */
export function withSpecimens(tree: OutcomeNode[], cats: Record<string, string>): OutcomeNode[] {
	const go = (list: OutcomeNode[]): OutcomeNode[] =>
		list.map((n): OutcomeNode => {
			switch (n.t) {
				case 'specimen':
					return cats[n.k] ? { ...n, cat: cats[n.k] } : n;
				case 'project':
					return n.sub ? { ...n, sub: go(n.sub) } : n;
				case 'random':
					return { ...n, b: n.b.map((b) => ({ ...b, e: go(b.e) })) };
				case 'if':
					return { ...n, b: n.b.map(go) };
				case 'event':
					return { ...n, e: go(n.e), o: n.o.map((o) => ({ ...o, e: go(o.e) })) };
				case 'later':
				case 'chapter':
					return { ...n, e: go(n.e) };
				default:
					return n;
			}
		});
	return go(tree);
}

// Conditions whose answer stays as it is through an event chain: what the empire is. Anything
// else (a flag, a tech, a modifier) the chain itself may bring, so its absence now is no answer.
const STABLE = new Set([
	'always',
	'has_ethic',
	'has_civic',
	'has_valid_civic',
	'has_origin',
	'has_authority',
	'has_government',
	'host_has_dlc',
	'is_country_type',
	'is_gestalt',
	'is_machine_empire',
	'is_hive_empire',
	'is_individual_machine',
	'is_megacorp',
	'is_homicidal',
	'is_nomadic',
	'is_wilderness_empire',
	'is_democratic_authority',
	'is_oligarchic_authority',
	'is_imperial_authority',
	'is_dictatorial_authority'
]);
const ETHIC =
	/^is_(fanatic_)?[a-z]+ist$|^is_xeno(phile|phobe)$|^is_egalitarian$|^is_authoritarian$/;

/** Whether a condition holds for this empire through the chain: `evaluate()`, except that a
 * condition the chain may still bring about (a flag, a tech) is unknown while it is false. */
export function holds(t: Trigger, f: Facts): boolean | null {
	if ('leaf' in t) {
		const v = evaluate(t, f);
		return v === false && !STABLE.has(t.leaf) && !ETHIC.test(t.leaf) ? null : v;
	}
	const vals = t.args.map((a) => holds(a, f));
	const all = vals.includes(false) ? false : vals.includes(null) ? null : true;
	if (t.op === 'not') return all === null ? null : !all;
	if (t.op === 'and') return all;
	return vals.includes(true) ? true : vals.includes(null) ? null : false;
}

/** A tree read against this empire: options and events it cannot get `off` (with `why`),
 * a conditional branch's weight settled where its condition is known, an `if` chain's `taken`
 * branches. The conditions are dropped; without them (an older data DB) nothing changes. */
export function resolve(
	tree: OutcomeNode[],
	f: Facts,
	names: Record<string, string> = {}
): OutcomeNode[] {
	const gate = <T extends { c?: Trigger; d?: Trigger }>(x: T, withHead = false) => {
		const { c, d, ...rest } = x;
		const h = withHead ? condHead(c, d, f, names) : null;
		const shown = h ? { ...rest, head: h } : rest;
		if (!c) return shown;
		return holds(c, f) === false ? { ...shown, off: true, why: describe(c, names) } : shown;
	};
	const go = (list: OutcomeNode[]): OutcomeNode[] =>
		list.map((n): OutcomeNode => {
			switch (n.t) {
				case 'event':
					return {
						...gate(n),
						e: go(n.e),
						o: n.o.map((o) => ({ ...gate(o, o.cond), e: go(o.e) }))
					};
				case 'random':
					return {
						...n,
						b: n.b.map((b) => {
							const { c, d, ...rest } = b;
							const ok = c ? holds(c, f) : null;
							const settled =
								ok === null ? rest : { w: ok ? (b.w_if ?? b.w) : b.w, cond: false, e: rest.e };
							const h = settled.cond ? condHead(c, d, f, names) : null;
							return {
								...settled,
								e: go(b.e),
								...(h ? { head: h } : {}),
								...(settled.w === 0 && !settled.cond ? { off: true } : {})
							};
						})
					};
				case 'if': {
					const { c, d, ...rest } = n;
					const own = n.b.map((_, i) => {
						const lim = c?.[i];
						if (lim) return holds(lim, f);
						return n.else && i === n.b.length - 1 ? true : null; // else: holds if reached
					});
					// a branch is taken when every earlier one is not and its own limit holds
					const taken: (boolean | null)[] = [];
					let reached: boolean | null = true;
					for (const v of own) {
						taken.push(reached === false || v === false ? false : reached && v ? true : null);
						reached = reached === false || v === true ? false : v === null ? null : reached;
					}
					const heads = n.b.map((_, i) => condHead(c?.[i], d?.[i], f, names));
					return {
						...rest,
						b: n.b.map(go),
						...(c ? { taken } : {}),
						...(heads.some(Boolean) ? { heads } : {})
					};
				}
				case 'later':
				case 'chapter':
					return { ...n, e: go(n.e) };
				case 'project':
					return n.sub ? { ...n, sub: go(n.sub) } : n;
				default:
					return n;
			}
		});
	return go(tree);
}

/** A resolved tree with what this empire cannot get left out: `off` events, options and branches,
 * the `if` branches not taken, a settled branch or taken `if` branch in its node's place. */
export function prune(tree: OutcomeNode[]): OutcomeNode[] {
	const go = (list: OutcomeNode[]): OutcomeNode[] =>
		list.flatMap((n): OutcomeNode[] => {
			switch (n.t) {
				case 'event':
					return n.off
						? []
						: [
								{
									...n,
									e: go(n.e),
									o: n.o.filter((o) => !o.off).map((o) => ({ ...o, e: go(o.e) }))
								}
							];
				case 'random': {
					const b = n.b.filter((x) => !x.off).map((x) => ({ ...x, e: go(x.e) }));
					if (b.length === 1 && !b[0].cond) return b[0].e;
					return b.some((x) => x.e.length) ? [{ ...n, b }] : [];
				}
				case 'if': {
					const t = n.taken;
					const at = t?.indexOf(true) ?? -1;
					if (at >= 0) return go(n.b[at]);
					if (!t) return [{ ...n, b: n.b.map(go) }];
					const keep = n.b.map((_, i) => i).filter((i) => t[i] !== false);
					if (!keep.some((i) => n.b[i].length)) return [];
					return [
						{
							...n,
							b: keep.map((i) => go(n.b[i])),
							taken: keep.map((i) => t[i]),
							...(n.heads ? { heads: keep.map((i) => n.heads![i]) } : {}),
							else: n.else && keep.includes(n.b.length - 1)
						}
					];
				}
				case 'later':
				case 'chapter':
					return [{ ...n, e: go(n.e) }];
				case 'project':
					return [n.sub ? { ...n, sub: go(n.sub) } : n];
				default:
					return [n];
			}
		});
	return go(tree);
}

/** Every node of a tree, depth first, into projects' `sub`. */
export function* nodes(list: OutcomeNode[]): Generator<OutcomeNode> {
	for (const n of list) {
		yield n;
		switch (n.t) {
			case 'random':
				for (const b of n.b) yield* nodes(b.e);
				break;
			case 'if':
				for (const b of n.b) yield* nodes(b);
				break;
			case 'event':
				yield* nodes(n.e);
				for (const o of n.o) yield* nodes(o.e);
				break;
			case 'later':
			case 'chapter':
				yield* nodes(n.e);
				break;
			case 'project':
				if (n.sub) yield* nodes(n.sub);
				break;
			default:
				break;
		}
	}
}

/** Whether an event lets the player pick: two options open to one empire — every unconditional
 * option, and the conditional ones counted as one (they are mostly variants: a Devouring Swarm's
 * "Eat the orb." beside "Study the orb."). */
export const isChoice = (o: Option[]) =>
	o.filter((x) => !x.cond).length + (o.some((x) => x.cond) ? 1 : 0) >= 2;

/** What kind of outcome a tree is, in display order. `fixed` only without chance, choice or a
 * condition anywhere — the projects it leads to included. */
export function markers(tree: OutcomeNode[]): Marker[] {
	const found = new Set<Marker>();
	for (const n of nodes(tree)) {
		switch (n.t) {
			case 'random':
				if (n.b.length > 1) found.add('random');
				if (n.b.some((b) => b.cond)) found.add('depends');
				break;
			case 'if':
				found.add('depends');
				break;
			case 'event':
				if (isChoice(n.o)) found.add('choice');
				if (n.o.some((o) => o.cond)) found.add('depends');
				if ((n.delay ?? 0) >= 360) found.add('later');
				break;
			case 'later':
				found.add('later');
				break;
			case 'project':
				found.add('project');
				break;
			case 'kill_leader':
			case 'destroy':
				found.add('risk');
				break;
			case 'fleet':
			case 'army':
				if (!n.mine) found.add('risk');
				break;
			case 'owner':
				if (n.to === 'other') found.add('risk');
				break;
			case 'hostile':
			case 'kill_pops':
				found.add('risk');
				break;
			case 'res':
				if (n.n < 0) found.add('risk');
				break;
			case 'trait_tag': // drawn at random, possibly a negative trait
				if (n.traits.length !== 1) found.add('random');
				if (n.traits.some((t) => (t.cost ?? 0) < 0)) found.add('risk');
				break;
			default:
				break;
		}
	}
	if (!found.has('random') && !found.has('choice') && !found.has('depends')) found.add('fixed');
	return ORDER.filter((m) => found.has(m));
}

type If = Extract<OutcomeNode, { t: 'if' }>;

/** An option's condition after its name: " (if …)" with what it says now, or " (if available)". */
export function optionCond(o: Option): string {
	const h = headOf(o);
	return h ? ` (if ${h.why})${condNote(h).note}` : ' (if available)';
}

/** Two `if`s in a row, each one branch without else, whose conditions are exact opposites (a
 * truth table over their tests, up to 10 of them): one `if` with an else — or, where both give
 * the same, what they give. The Star Crazy project's "is it the crazy science officer, or not". */
export function mergeComplements(tree: OutcomeNode[]): OutcomeNode[] {
	const cond = (n: If) => n.d?.[0] ?? n.c?.[0] ?? null;
	const single = (n: OutcomeNode): n is If =>
		n.t === 'if' && n.b.length === 1 && !n.else && cond(n) !== null;
	const go = (list: OutcomeNode[]): OutcomeNode[] => {
		const out: OutcomeNode[] = [];
		for (let i = 0; i < list.length; i++) {
			const a = deep(list[i]);
			const b = list[i + 1] && deep(list[i + 1]);
			if (b && single(a) && single(b) && opposite(cond(a)!, cond(b)!)) {
				i++;
				if (JSON.stringify(a.b[0]) === JSON.stringify(b.b[0])) out.push(...a.b[0]);
				else
					out.push({
						t: 'if',
						b: [a.b[0], b.b[0]],
						else: true,
						...(a.c ? { c: [a.c[0], null] } : {}),
						...(a.d ? { d: [a.d[0], null] } : {})
					});
			} else out.push(a);
		}
		return out;
	};
	const deep = (n: OutcomeNode): OutcomeNode => {
		switch (n.t) {
			case 'random':
				return { ...n, b: n.b.map((x) => ({ ...x, e: go(x.e) })) };
			case 'if':
				return { ...n, b: n.b.map(go) };
			case 'event':
				return { ...n, e: go(n.e), o: n.o.map((o) => ({ ...o, e: go(o.e) })) };
			case 'later':
			case 'chapter':
				return { ...n, e: go(n.e) };
			case 'project':
				return n.sub ? { ...n, sub: go(n.sub) } : n;
			default:
				return n;
		}
	};
	return go(tree);
}

/** Whether two conditions are each other's opposite whatever their tests say. */
export function opposite(a: Trigger, b: Trigger): boolean {
	const keys = new Set<string>();
	const collect = (t: Trigger) =>
		'leaf' in t ? keys.add(JSON.stringify(t)) : t.args.forEach(collect);
	collect(a);
	collect(b);
	const list = [...keys];
	if (list.length > 10) return false;
	const at = (t: Trigger, v: Map<string, boolean>): boolean => {
		if ('leaf' in t) return v.get(JSON.stringify(t))!;
		const vals = t.args.map((x) => at(x, v));
		if (t.op === 'not') return !vals.every(Boolean);
		return t.op === 'and' ? vals.every(Boolean) : vals.some(Boolean);
	};
	for (let m = 0; m < 1 << list.length; m++) {
		const v = new Map(list.map((k, i) => [k, (m & (1 << i)) !== 0]));
		if (at(a, v) === at(b, v)) return false;
	}
	return true;
}

/**
 * The heading of an `if` chain's branch `i`: its condition where the data has one (`heads` from
 * `resolve()`, else the raw `c` / `d`), `note` after it (what it says for us now, or whose
 * condition it is), `title` the hover text. Without a condition: "depending on …".
 */
export function ifHead(n: If, i: number): { label: string; note: string; title: string } {
	const last = i === n.b.length - 1;
	// one branch, no else: what is beside it comes either way (`otherwiseNothing()`)
	const only = n.b.length === 1 && !n.else ? 'only ' : '';
	if (n.taken?.[i] === true)
		return { label: 'for your empire:', note: '', title: n.heads?.[i]?.why ?? '' };
	if (n.else && last) return { label: 'otherwise:', note: '', title: 'when no branch above holds' };
	const h = n.heads?.[i] ?? condHead(n.c?.[i], n.d?.[i]);
	if (!h)
		return {
			label: only
				? 'only on a condition of the planet, ship or empire:'
				: i === 0
					? 'depending on the planet, ship or empire:'
					: 'or:',
			note: '',
			title: 'a condition the data does not make readable'
		};
	return { label: `${only}if ${h.why}:`, ...condNote(h) };
}

/** Whether an `if` chain ends in "otherwise: nothing": several branches and no else. One branch
 * says "only if" instead — "otherwise: nothing" under it read as if the effects beside it were
 * the alternative (the user's question 2026-11-29, C.A.R.E.'s relic beside its modifier). */
export const otherwiseNothing = (n: If) => !n.else && n.b.length > 1;

/** How likely each branch of a random node is: percentages when no branch has conditions, else
 * the weights — a conditional one's while its conditions hold (the Mineral Cluster's outcomes
 * are 0, or 1 for a scientist without the trait one gives). */
export function branchLabels(b: Branch[]): string[] {
	if (!b.some((x) => x.cond)) {
		const total = b.reduce((s, x) => s + x.w, 0);
		return b.map((x) => (total > 0 ? `${Math.round((x.w / total) * 100)} %` : 'by chance'));
	}
	return b.map((x) =>
		!x.cond
			? `weight ${fmt(x.w)}`
			: x.w_if === undefined
				? `if ${headOf(x)?.why ?? 'conditions hold'}`
				: `weight ${fmt(x.w_if)} if ${headOf(x)?.why ?? 'conditions hold'}${x.w !== x.w_if ? `, else ${fmt(x.w)}` : ''}`
	);
}

const resource = (r: string) => pretty(r);
const name = (n: Named) => n.name ?? pretty(n.k);
// a species trait without its text: its key without `trait_`, as the species tab shows it
const traitName = (n: Named) => n.name ?? pretty(n.k.replace(/^trait_/, ''));
const pct = (p: number) => `${fmt(p * 100)} %`;
const NO_MAX = 100000; // the game's "no maximum" for months of income

/** A duration in days, as the game counts them (360 a year). */
export function duration(days: number): string {
	if (days < 0) return 'permanent';
	if (days >= 360) return `${fmt(days / 360)} year${days === 360 ? '' : 's'}`;
	if (days >= 30) return `${fmt(days / 30)} month${days === 30 ? '' : 's'}`;
	return `${days} day${days === 1 ? '' : 's'}`;
}

type Months = Extract<OutcomeNode, { t: 'months' }>;

/**
 * What a months-of-income reward comes to at this gross monthly income: months × income (a loss
 * counts as none), within its min and max; null when the months or the income are unknown.
 */
export function monthsNow(n: Months, income: Resources | null | undefined): number | null {
	const per = income?.[n.r];
	if (per === undefined || n.n === undefined) return null;
	return Math.min(Math.max(n.n * Math.max(per, 0), n.min ?? 0), n.max ?? Infinity);
}

/**
 * What rewards come to for this empire now, for the ≈ after them: `income` its gross monthly
 * income; `tech(key)` the tech's cost at our current cost factors, its field and what we research
 * in that field a month — null for a tech researched or unknown.
 */
export type Now = {
	income: Resources | null;
	tech?: (key: string) => { cost: number; area: string; perMonth: number | null } | null;
	mark?: (key: string) => TechMark | null;
};

/**
 * Where a tech stands for this empire, for a tech reward or research option (`techFlags()`): its
 * area, researched, already a permanent research option (`Snapshot.techPermanent`), and the plan's
 * goal on it — wanted ones' prerequisites included, their note "needed for …".
 */
export type TechMark = {
	area: string | null;
	researched: boolean;
	permanent: boolean;
	plan: { stance: 'want' | 'later' | 'avoid'; note: string } | null;
};

type TechNow = ReturnType<NonNullable<Now['tech']>>;
/** `Now` as data, for a page: the techs looked up beforehand. */
export type NowTable = {
	income: Resources | null;
	techs: Record<string, TechNow>;
	marks?: Record<string, TechMark | null>;
};

/** The techs these trees give progress in or offer, looked up once, for a page (a function does
 * not serialise). */
export function nowTable(now: Now, trees: OutcomeNode[][]): NowTable {
	const techs: Record<string, TechNow> = {};
	const marks: Record<string, TechMark | null> = {};
	for (const tree of trees)
		for (const n of nodes(tree)) {
			if (n.t === 'tech' && n.p !== undefined && !(n.k in techs))
				techs[n.k] = now.tech?.(n.k) ?? null;
			if ((n.t === 'tech' || n.t === 'option') && !(n.k in marks))
				marks[n.k] = now.mark?.(n.k) ?? null;
		}
	return { income: now.income, techs, marks };
}

export const fromTable = (t: NowTable): Now => ({
	income: t.income,
	tech: (k) => t.techs[k] ?? null,
	mark: (k) => t.marks?.[k] ?? null
});

/** A small labelled chip: a tech's standing, or a kind of reward. */
export type Flag = { label: string; color: string; title: string; ref?: string }; // ref: its popup

const GREY = '#8a8f98';

/**
 * A tech's standing as chips, for what an outcome does with it: `option` a research option,
 * `progress` progress in it, `grant` the tech itself. Researched outranks the rest; a permanent
 * option makes a further one useless; the plan says whether it is wanted (or needed for a wanted
 * one), later or avoided.
 */
export function techMarkFlags(m: TechMark, kind: 'option' | 'progress' | 'grant'): Flag[] {
	if (m.researched)
		return [
			{
				label: 'researched',
				color: GREY,
				title: {
					option: 'already researched: the option is of no use',
					progress: 'already researched: the progress is lost',
					grant: 'already researched'
				}[kind]
			}
		];
	const out: Flag[] = [];
	if (m.permanent)
		out.push(
			kind === 'option'
				? {
						label: 'already an option',
						color: GREY,
						title: 'already a permanent research option: this adds nothing'
					}
				: {
						label: 'permanent option',
						color: '#3b82f6',
						title: 'already a permanent research option: you can pick it at any time'
					}
		);
	const p = m.plan;
	if (p) {
		const note = p.note ? `: ${p.note}` : '';
		const needed = p.note.startsWith('needed for');
		out.push(
			p.stance === 'avoid'
				? { label: 'avoided', color: '#e34948', title: `your plan avoids this tech${note}` }
				: p.stance === 'later'
					? { label: 'planned later', color: '#0ea5e9', title: `in your plan, for later${note}` }
					: {
							label: needed ? 'helps your plan' : 'planned',
							color: '#1baf7a',
							title: `in your plan${note}`
						}
		);
	}
	return out;
}

/** A tech reward's or research option's standing (`techMarkFlags()`), or none. */
export function techFlags(n: OutcomeNode, now?: Now | null): Flag[] {
	if (n.t !== 'tech' && n.t !== 'option') return [];
	const m = now?.mark?.(n.k);
	if (!m) return [];
	if (n.t === 'option') return techMarkFlags(m, 'option');
	return techMarkFlags(m, 'p' in n && n.p !== undefined ? 'progress' : 'grant');
}

const AREAS = ['physics', 'society', 'engineering'];

/**
 * What kinds of reward a pruned tree holds, as badges in a fixed order: research by field (points,
 * months of research income, tech progress, a tech), research options, resources, then fleet,
 * leader (offered: only behind a choice's option; granted), leader experience, traits and the
 * rest. Losses are not rewards (the `risk` marker says so).
 */
export function rewardBadges(tree: OutcomeNode[], now?: Now | null): Flag[] {
	const areas = new Set<string>();
	const resources = new Set<string>();
	const traits = new Map<string, string>(); // name → key
	const other = new Set<string>();
	let options = 0;
	let xp = 0;
	let leader: 'offered' | 'granted' | null = null;
	const areaOf = (k: string) => now?.mark?.(k)?.area ?? now?.tech?.(k)?.area ?? null;
	const walk = (list: OutcomeNode[], picked: boolean) => {
		for (const n of list) {
			switch (n.t) {
				case 'res':
				case 'months': {
					if (n.t === 'res' && n.n <= 0) break;
					const area = n.r.replace(/_research$/, '');
					if (AREAS.includes(area)) areas.add(area);
					else resources.add(n.r);
					break;
				}
				case 'tech': {
					const a = areaOf(n.k);
					if (a) areas.add(a);
					break;
				}
				case 'option':
					options++;
					break;
				case 'xp':
					xp += n.n;
					break;
				case 'trait':
					if (!n.remove) traits.set(n.name ?? pretty(n.k), n.k);
					break;
				case 'leader':
					leader = picked && leader !== 'granted' ? 'offered' : 'granted';
					break;
				case 'fleet':
					if (n.mine) other.add('fleet');
					break;
				case 'deposit':
				case 'modifier':
					if (!n.remove) other.add(n.t);
					break;
				case 'pops':
				case 'relic':
				case 'specimen':
				case 'megastructure':
				case 'pc':
				case 'building':
				case 'tradition':
					other.add(n.t);
					break;
				case 'army':
					if (n.mine) other.add('army');
					break;
				case 'owner':
					if (n.to === 'us') other.add('planet');
					break;
				case 'event': {
					walk(n.e, picked);
					const pick = isChoice(n.o);
					for (const o of n.o) walk(o.e, picked || pick);
					break;
				}
				case 'random':
					for (const b of n.b) walk(b.e, picked);
					break;
				case 'if':
					for (const b of n.b) walk(b, picked);
					break;
				case 'later':
				case 'chapter':
					walk(n.e, picked);
					break;
				case 'project':
					if (n.sub) walk(n.sub, picked);
					break;
				default:
					break;
			}
		}
	};
	walk(tree, false);
	const out: Flag[] = AREAS.filter((a) => areas.has(a)).map((a) => ({
		label: a,
		color: colorOf(`${a}_research`) ?? GREY,
		title: `${a} research: points, months of income, or tech progress`
	}));
	if (options)
		out.push({
			label: 'research option',
			color: '#2f8fe0',
			title: 'a tech offered as research option'
		});
	for (const r of resources)
		out.push({ label: pretty(r), color: colorOf(r) ?? GREY, title: `${pretty(r)}: a resource` });
	if (other.has('fleet'))
		out.push({ label: 'fleet', color: '#4f94b5', title: 'a fleet joins you' });
	const l = leader as 'offered' | 'granted' | null; // TS narrows the closure's writes away
	if (l)
		out.push({
			label: `leader ${l}`,
			color: colorOf('leader') ?? GREY,
			title:
				l === 'offered'
					? 'a new leader, if you pick the option that brings one'
					: 'a new leader, on some path without a choice'
		});
	if (xp > 0)
		out.push({
			label: 'leader xp',
			color: '#6b7280',
			title: 'experience for the leader involved (the scientist, mostly)'
		});
	if (traits.size)
		out.push({
			label: traits.size === 1 ? `trait ${[...traits.keys()][0]}` : `${traits.size} traits`,
			color: '#a855f7',
			title: `leader trait${traits.size === 1 ? '' : 's'}: ${[...traits.keys()].join(', ')}`,
			...(traits.size === 1 ? { ref: `ltrait:${[...traits.values()][0]}` } : {})
		});
	const OTHER: Record<string, string> = {
		pops: 'new pops',
		relic: 'relic',
		specimen: 'specimen',
		deposit: 'deposit',
		modifier: 'modifier',
		megastructure: 'megastructure',
		pc: 'planet changes',
		building: 'building',
		tradition: 'tradition',
		army: 'armies',
		planet: 'a planet becomes yours'
	};
	for (const [k, label] of Object.entries(OTHER))
		if (other.has(k)) out.push({ label, color: GREY, title: label });
	return out;
}

/**
 * A tech progress reward as research: its share of the tech's cost, and the days our own research
 * in its field takes to make that much; null without the data.
 */
export function techNow(n: Extract<OutcomeNode, { t: 'tech' }>, now?: Now | null) {
	const t = n.p !== undefined ? now?.tech?.(n.k) : null;
	if (!t || n.p === undefined) return null;
	const points = n.p * t.cost;
	return { points, area: t.area, days: t.perMonth ? (points / t.perMonth) * 30 : null };
}

/**
 * A months-of-income reward in three parts, for the frontier to grey the bounds: the reward, what
 * it comes to now (" ≈ +540 now", an estimate on this month's income, '' without one) and the
 * bounds (" (min 30)", or '').
 */
export function monthsParts(n: Months, now?: Now | null) {
	const income = now?.income;
	const bounds = [
		n.min !== undefined ? `min ${fmt(n.min)}` : null,
		n.max !== undefined && n.max < NO_MAX ? `max ${fmt(n.max)}` : null
	].filter(Boolean);
	const amount = monthsNow(n, income);
	return {
		main: `${n.n !== undefined ? `${n.n} months of` : 'months of'} ${resource(n.r)} income`,
		now: amount === null ? '' : ` ≈ +${fmt(Math.round(amount))} now`,
		bounds: bounds.length ? ` (${bounds.join(', ')})` : ''
	};
}

/** " ≈ 312 physics, 2.5 months of ours": a tech progress reward as research now, or ''. */
export function techNowText(n: Extract<OutcomeNode, { t: 'tech' }>, now?: Now | null): string {
	const t = techNow(n, now);
	if (!t) return '';
	const days = t.days !== null ? `, ${duration(Math.max(1, Math.round(t.days)))} of ours` : '';
	return ` ≈ ${fmt(Math.round(t.points))} ${t.area}${days}`;
}

/**
 * One effect as a line, or null for nodes with structure (events, branches) or nothing to say;
 * `now` adds what a months-of-income or tech progress reward comes to for us now (≈).
 */
export function effectText(n: OutcomeNode, now?: Now | null): string | null {
	switch (n.t) {
		case 'res':
			return `${n.n > 0 ? '+' : ''}${fmt(n.n)} ${resource(n.r)}${n.scaled ? ' (scaled)' : ''}`;
		case 'months': {
			const m = monthsParts(n, now);
			return `${m.main}${m.now}${m.bounds}`;
		}
		case 'tech':
			return n.p !== undefined
				? `+${pct(n.p)} ${name(n)}${techNowText(n, now)}`
				: `tech ${name(n)}`;
		case 'option':
			return `${name(n)} as research option`;
		case 'deposit':
			return n.remove ? `deposit ${name(n)} removed` : `deposit ${name(n)}`;
		case 'clear_deposits':
			return 'the planet’s deposits removed';
		case 'modifier':
			return n.remove
				? `modifier ${name(n)} removed`
				: `modifier ${name(n)}${n.days !== undefined ? ` (${duration(n.days)})` : ''}`;
		case 'trait':
			return n.remove ? `trait ${name(n)} removed` : `trait ${name(n)}`;
		case 'building':
		case 'district':
		case 'zone':
		case 'tradition':
			return `${n.t} ${name(n)}`;
		case 'ethic':
			return `ethics shift to ${name(n)}`;
		case 'civic':
			return n.remove ? `civic ${name(n)} removed` : `civic ${name(n)}`;
		case 'government':
			return n.authority
				? `government becomes ${name(n.authority)}`
				: 'the government changes at random';
		case 'owner': {
			const it = n.what ? `the ${n.what}` : 'it';
			return n.to === 'us'
				? `${it} becomes yours`
				: n.to === 'other'
					? `${it} goes to another empire`
					: `${it} changes owner`;
		}
		case 'army':
			return `${n.n} ${n.n === 1 ? 'army' : 'armies'}${n.mine ? ' join you' : ' (not yours)'}`;
		case 'country':
			return 'a new empire appears';
		case 'hostile':
			return n.war ? 'war is declared' : 'a faction turns hostile to you';
		case 'contact':
			return 'communications established';
		case 'kill_pops':
			return 'pops die';
		case 'planet_size':
			return `planet size ${n.n > 0 ? '+' : ''}${fmt(n.n)}`;
		case 'trust':
			return `${n.n > 0 ? '+' : ''}${fmt(n.n)} trust`;
		case 'xp':
			return `+${fmt(n.n)} leader experience`;
		case 'specimen':
			return `specimen ${name(n)}${n.cat ? ` (${pretty(n.cat)})` : ''}`;
		case 'relic':
			return `relic ${name(n)}`;
		case 'pc':
			return `planet becomes ${name(n)}`;
		case 'megastructure':
			return `megastructure ${name(n)}`;
		case 'project':
			return `special project ${name(n)}`;
		case 'leader':
			return 'a new leader';
		case 'pops': {
			const of =
				n.species === 'ours'
					? ' of your species'
					: n.species === 'other'
						? ' of another species'
						: '';
			return n.n === undefined
				? `new pops${of}`
				: `${fmt(n.n)}${n.random ? ` ± ${fmt(n.random)}` : ''} new pops${of}`;
		}
		case 'species': {
			const parts = [
				...(n.add ?? []).map((t) => `+${traitName(t)}`),
				...(n.remove ?? []).map((t) => `−${traitName(t)}`)
			];
			return parts.length ? `species traits ${parts.join(', ')}` : 'species modified';
		}
		case 'trait_tag':
			return `a random ${n.tag} trait${n.traits.length ? ` (one of ${n.traits.map(traitName).join(', ')})` : ''}`;
		case 'opinion':
			return `opinion ${name(n)}`;
		case 'kill_leader':
			return 'a leader dies';
		case 'destroy':
			return 'a ship or fleet is destroyed';
		case 'fleet':
			return n.mine ? 'a fleet joins you' : 'a fleet appears (not yours)';
		case 'note':
			return n.text;
		case 'ref':
			return n.title ? `→ ${n.title}` : `→ ${n.id}`;
		default:
			return null;
	}
}

/** What a line means, on hover, where its text alone leaves it open: who gets a planet, how
 * many pops, who turns hostile. */
export function effectTitle(n: OutcomeNode): string | null {
	switch (n.t) {
		case 'owner': {
			const t = n.target?.replace(/^event_target:/, '');
			return n.to === 'us'
				? 'set_owner: the owner becomes your empire'
				: `set_owner = ${n.target ?? '?'}: ${
						n.to === 'other'
							? `the event’s “${pretty(t ?? '')}”, a country the chain made or picked`
							: 'whose it becomes depends on the chain of scopes'
					}`;
		}
		case 'pops':
			return n.n === undefined
				? 'create_pop_group: how many is set while the event runs'
				: `create_pop_group: a group of ${fmt(n.n)} pops${n.random ? `, ± ${fmt(n.random)} at random` : ''}, on the planet the event names${n.species === 'other' ? ' — not your species: the event’s own' : ''}`;
		case 'hostile':
			return n.war
				? 'declare_war: a country the event names declares war'
				: 'set_faction_hostility: a faction-type country (often one the event made) attacks you';
		default:
			return null;
	}
}

/** Popup reference of an effect's name (`tech:<key>`, …) where the dashboard has a card. */
export function effectRef(n: OutcomeNode): string | null {
	switch (n.t) {
		case 'tech':
		case 'option':
			return `tech:${n.k}`;
		case 'modifier':
			return `modifier:${n.k}`;
		case 'trait':
			return `ltrait:${n.k}`;
		case 'deposit':
			return `deposit:${n.k}`;
		case 'specimen':
			return `specimen:${n.k}`;
		case 'relic':
			return `relic:${n.k}`;
		case 'building':
			return `building:${n.k}`;
		case 'tradition':
			return `tradition:${n.k}`;
		case 'civic':
			return `civic:${n.k}`;
		case 'ethic':
			return `ethic:${n.k}`;
		default:
			return null;
	}
}

/** A list with a research option and progress on the same tech folded into the progress line
 * ("+10 % Gravitic Sensors, as research option"), and shared side events left out. */
export function displayList(list: OutcomeNode[]): OutcomeNode[] {
	const progressed = new Set(list.flatMap((n) => (n.t === 'tech' ? [n.k] : [])));
	return list.filter(
		(n) => !(n.t === 'option' && progressed.has(n.k)) && !(n.t === 'ref' && n.shared)
	);
}

/** A reward in the one-line summary: its text, its popup (`effectRef()`) and its node. */
export type Reward = { text: string; ref: string | null; n: OutcomeNode };

/** The distinct rewards anywhere in a tree — the one-line summary. */
export function rewards(tree: OutcomeNode[], now?: Now | null): Reward[] {
	const out: Reward[] = [];
	for (const n of nodes(tree)) {
		if (n.t === 'note' || n.t === 'ref' || n.t === 'project') continue;
		const t = effectText(n, now);
		if (t && !out.some((r) => r.text === t)) out.push({ text: t, ref: effectRef(n), n });
	}
	return out;
}

/** A piece of text, painted: in a colour, or `lgate` for the L-Gate badge's violet. */
export type Segment = { s: string; color?: string; lgate?: boolean };
type Paint = { word: string; color: string };

/** What to paint in an effect's text: its resource in the resource's colour, a tech's name in
 * its area's. */
export function paints(n: OutcomeNode, now?: Now | null): Paint[] {
	switch (n.t) {
		case 'res':
		case 'months': {
			const color = colorOf(n.r);
			return color ? [{ word: resource(n.r), color }] : [];
		}
		case 'tech':
		case 'option': {
			const area = now?.mark?.(n.k)?.area ?? now?.tech?.(n.k)?.area;
			const color = area ? colorOf(`${area}_research`) : undefined;
			return color ? [{ word: name(n), color }] : [];
		}
		default:
			return [];
	}
}

/** A text cut into segments: each word of `marks` at its first occurrence in its colour, and
 * every "L-Gate" marked `lgate`. */
export function segments(text: string, marks: Paint[] = []): Segment[] {
	const cut = (list: Segment[], word: string, as: Omit<Segment, 's'>, all: boolean) => {
		let found = false;
		return list.flatMap((g): Segment[] => {
			if (g.color || g.lgate || (found && !all)) return [g];
			const out: Segment[] = [];
			let rest = g.s;
			for (let i = rest.indexOf(word); i >= 0 && !(found && !all); i = rest.indexOf(word)) {
				if (i > 0) out.push({ s: rest.slice(0, i) });
				out.push({ s: word, ...as });
				rest = rest.slice(i + word.length);
				found = true;
			}
			if (rest) out.push({ s: rest });
			return out;
		});
	};
	let out: Segment[] = [{ s: text }];
	for (const m of marks) if (m.word) out = cut(out, m.word, { color: m.color }, false);
	return cut(out, 'L-Gate', { lgate: true }, true);
}

const MAX_LINES = 40;

/** A tree as indented plain text with its markers first — for tooltips (`title`), where markup
 * cannot go. Long trees are cut after MAX_LINES lines. */
export function outcomeText(
	tree: OutcomeNode[],
	chapter: number | null = null,
	now?: Now | null
): string {
	const lines: string[] = [
		markers(tree)
			.map((m) => MARKERS[m].label)
			.join(' · ')
	];
	const add = (depth: number, text: string) => lines.push(`${'  '.repeat(depth)}${text}`);
	const list = (l: OutcomeNode[], depth: number) => {
		for (const n of displayList(l)) node(n, depth);
	};
	const node = (n: OutcomeNode, depth: number) => {
		switch (n.t) {
			case 'event': {
				add(depth, `${n.title ?? n.id}${n.delay ? ` (after ${duration(n.delay)})` : ''}`);
				list(n.e, depth + 1);
				const pick = isChoice(n.o);
				for (const o of n.o) {
					if (pick || o.e.length) {
						if (pick || o.cond)
							add(depth + 1, `${pick ? '▸ ' : ''}“${o.name ?? '…'}”${o.cond ? optionCond(o) : ''}`);
						list(o.e, depth + (pick || o.cond ? 2 : 1));
					}
				}
				break;
			}
			case 'random': {
				const c = branchLabels(n.b);
				n.b.forEach((b, i) => {
					add(depth, `${c[i]}:${b.e.length ? '' : ' nothing'}`);
					list(b.e, depth + 1);
				});
				break;
			}
			case 'if':
				n.b.forEach((b, i) => {
					const h = ifHead(n, i);
					add(depth, `${h.label}${h.note}${b.length ? '' : ' nothing'}`);
					list(b, depth + 1);
				});
				if (otherwiseNothing(n)) add(depth, 'otherwise: nothing');
				break;
			case 'later':
				add(depth, `after ${duration(n.days)}:`);
				list(n.e, depth + 1);
				break;
			case 'chapter':
				add(
					depth,
					`Chapter ${n.n}${n.difficulty !== null ? ` (difficulty ${n.difficulty})` : ''}${chapter === n.n ? ' ← next' : ''}`
				);
				list(n.e, depth + 1);
				break;
			case 'project':
				add(depth, `→ ${effectText(n)}`);
				if (n.sub) list(n.sub, depth + 1);
				break;
			default: {
				const t = effectText(n, now);
				const flags = techFlags(n, now).map((f) => ` [${f.label}]`);
				if (t) add(depth, `${t}${flags.join('')}`);
			}
		}
	};
	list(tree, 0);
	return lines.length > MAX_LINES + 1
		? [...lines.slice(0, MAX_LINES), '  …'].join('\n')
		: lines.join('\n');
}

/** Whether a choice event's tree changes a species in some option: a trait added or removed
 * (`modify_species`) or drawn at random (`trait_tag`). */
export function changesSpecies(tree: OutcomeNode[]): boolean {
	const root = tree[0];
	if (root?.t !== 'event') return false;
	return root.o.some((o) =>
		[...nodes(o.e)].some(
			(n) => n.t === 'trait_tag' || (n.t === 'species' && !!(n.add?.length || n.remove?.length))
		)
	);
}

/** The choice events that change a species, one entry per title (the game repeats an event per
 * variant: Synthesized Society five times), by title; `ids` in key order. */
export function speciesChoices(
	trees: Record<string, OutcomeNode[]>
): { title: string; ids: string[] }[] {
	const by = new Map<string, string[]>();
	for (const [id, tree] of Object.entries(trees).sort(([a], [b]) => a.localeCompare(b))) {
		if (!changesSpecies(tree)) continue;
		const root = tree[0];
		const title = (root.t === 'event' ? root.title : null) ?? id;
		by.set(title, [...(by.get(title) ?? []), id]);
	}
	return [...by]
		.map(([title, ids]) => ({ title, ids }))
		.sort((a, b) => a.title.localeCompare(b.title));
}
