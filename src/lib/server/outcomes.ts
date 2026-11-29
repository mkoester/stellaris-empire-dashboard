import { techCost } from '#lib/events.ts';
import {
	outcomeText,
	mergeComplements,
	resolve,
	sameWindows,
	speciesChoices,
	withEvents,
	withProjects,
	withSpecimens,
	type Now,
	type OutcomeNode,
	type TechMark
} from '#lib/outcomes.ts';
import type { Display } from '#lib/profiles.ts';
import { evaluate, type Facts } from '#lib/triggers.ts';
import type { ChoiceEventView, GameData, OpenEvent, Snapshot } from '#lib/types.ts';
import { addGameDays } from '#lib/series.ts';

// What an anomaly, special project or dig site leads to, behind its spoiler switch: the tree with
// the choice events (`withEvents()`) and projects it leads to filled in, a window repeating the one
// before it folded in (`sameWindows()`), its specimens' categories, two opposite `if`s as one
// (`mergeComplements()`), and the same as tooltip text. Null when switched off or when
// the data DB has no tree (an older extractor).

type Spoilers = Pick<Display, 'anomalySpoilers' | 'projectSpoilers' | 'digSiteSpoilers'> &
	Partial<Pick<Display, 'eventSpoilers'>>;

type Trees = Pick<GameData, 'outcomeTrees'> & Partial<Pick<GameData, 'specimens'>>;

export function outcomeTrees(data: Trees, opts: Spoilers) {
	const t = data.outcomeTrees;
	const cats = Object.fromEntries(
		Object.entries(data.specimens ?? {}).flatMap(([k, s]) => (s.category ? [[k, s.category]] : []))
	);
	const full = (tree: OutcomeNode[] | undefined) =>
		tree?.length
			? mergeComplements(
					sameWindows(withSpecimens(withProjects(withEvents(tree, t.event ?? {}), t.project), cats))
				)
			: null;
	return {
		anomaly: (category: string) => (opts.anomalySpoilers ? full(t.anomaly[category]) : null),
		project: (key: string) => (opts.projectSpoilers ? full(t.project[key]) : null),
		digSite: (type: string) => (opts.digSiteSpoilers ? full(t.dig_site[type]) : null),
		// a choice event by id (`player_event`); an older data DB has none
		event: (id: string) => (opts.eventSpoilers ? full(t.event?.[id]) : null)
	};
}

/**
 * What rewards come to for us now (`Now`), from a save: its gross income, per tech its cost at
 * the save's cost factors with what we research in its field a month (none once researched), and
 * its standing (`TechMark`) — `planned`: the plan's techs (`planSummary().plannedTechs`).
 */
export function outcomeNow(
	save: Pick<Snapshot, 'income' | 'progress' | 'empireSize' | 'techPermanent'> | null | undefined,
	data: Pick<GameData, 'techs' | 'defines'>,
	planned: ReadonlyMap<string, NonNullable<TechMark['plan']>> = new Map()
): Now {
	if (!save) return { income: null };
	const researched = new Set(save.progress?.researched ?? []);
	const permanent = new Set(save.techPermanent ?? []);
	return {
		income: save.income,
		mark: (key) => ({
			area: data.techs[key]?.area ?? null,
			researched: researched.has(key),
			permanent: permanent.has(key),
			plan: planned.get(key) ?? null
		}),
		tech: (key) => {
			const t = data.techs[key];
			const cost = t && !researched.has(key) ? techCost(key, save, data) : null;
			if (!t || cost === null) return null;
			const per = save.income?.[`${t.area}_research`];
			return { cost, area: t.area, perMonth: per && per > 0 ? per : null };
		}
	};
}

/**
 * The same as tooltip texts; `chapter`: a dig site's next chapter, marked. `now`: what months of
 * income and tech progress come to for us now (`outcomeNow()`).
 */
export function outcomeTips(data: Trees, opts: Spoilers, now: Now | null = null) {
	const trees = outcomeTrees(data, opts);
	const text = (tree: OutcomeNode[] | null, chapter: number | null = null) =>
		tree ? outcomeText(tree, chapter, now) : null;
	return {
		anomaly: (category: string) => text(trees.anomaly(category)),
		project: (key: string) => text(trees.project(key)),
		digSite: (type: string, chapter: number | null = null) => text(trees.digSite(type), chapter)
	};
}

/** An open window's options as the game offers them: its `immediate` has run, so the flags its
 * options ask for are set (bio.3220 draws three of fourteen): an option whose condition is false
 * now is not on offer, where elsewhere a chain might still change it (`holds()`). */
export function offered(tree: OutcomeNode[], f: Facts): OutcomeNode[] {
	return tree.map((n) =>
		n.t === 'event' ? { ...n, o: n.o.filter((o) => !o.c || evaluate(o.c, f) !== false) } : n
	);
}

type Namer = Pick<Snapshot, 'countryId' | 'empireName' | 'relations' | 'species'>;

/** An event target's name as a page may show it: us, an empire we have met (by the name we know
 * it by: its real one only with communications), a species living with us; else null. */
export function targetLabel(t: OpenEvent['targets'][number], s: Namer | null): string | null {
	if (!s) return null;
	if (t.type === 'country')
		return t.id === s.countryId
			? s.empireName
			: (s.relations?.find((r) => r.countryId === t.id && r.contact)?.name ?? null);
	if (t.type === 'species') return s.species?.find((x) => x.id === String(t.id))?.name ?? null;
	return null;
}

export function choiceEvents(
	data: Trees & Pick<GameData, 'identityNames'>,
	opts: Spoilers,
	f: Facts | null,
	save: (Namer & Pick<Snapshot, 'openEvents'>) | null
) {
	const trees = outcomeTrees(data, opts);
	const open = save?.openEvents ?? null;
	const view = (id: string, targets: OpenEvent['targets'] = []): ChoiceEventView => {
		const root = data.outcomeTrees.event?.[id]?.[0];
		const isOpen = !!open?.some((e) => e.id === id);
		const full = trees.event(id);
		const tree = isOpen && full && f ? offered(full, f) : full;
		return {
			id,
			title: (root?.t === 'event' ? root.title : null) ?? id,
			targets: targets.map((t) => ({ name: t.name, type: t.type, label: targetLabel(t, save) })),
			open: isOpen,
			tree: tree && f ? resolve(tree, f, data.identityNames) : tree
		};
	};
	return {
		/** the event windows open in the save */
		open: (open ?? []).map((e) => view(e.id, e.targets)),
		/** every choice event that changes a species, one per title: the open variant if one is,
		 * else the first (`variants`: how many the game has) */
		species: speciesChoices(data.outcomeTrees.event ?? {}).map((c) => {
			const shown = c.ids.find((id) => open?.some((e) => e.id === id)) ?? c.ids[0];
			return {
				...view(shown, open?.find((e) => e.id === shown)?.targets ?? []),
				variants: c.ids.length
			};
		})
	};
}

type ViewData = Trees & Pick<GameData, 'identityNames'>;

/** An event by id as a page shows it, its tree read against this empire; `tree` as given (null:
 * behind a switch that is off). */
function eventView(
	data: ViewData,
	f: Facts | null,
	save: Namer | null,
	id: string,
	targets: OpenEvent['targets'],
	tree: OutcomeNode[] | null
): ChoiceEventView {
	const root = data.outcomeTrees.event?.[id]?.[0];
	return {
		id,
		title: (root?.t === 'event' ? root.title : null) ?? id,
		targets: targets.map((t) => ({ name: t.name, type: t.type, label: targetLabel(t, save) })),
		open: false,
		...(root && root.t !== 'event' ? { hidden: true } : {}),
		tree: tree && f ? resolve(tree, f, data.identityNames) : tree
	};
}

/** The option a choice-history index names: the `index`th `option` block of the event, which is
 * the tree's option at that place unless alike options were merged (`n`). */
export function pickedOption(tree: OutcomeNode[] | undefined, index: number): string | null {
	const root = tree?.[0];
	if (root?.t !== 'event' || index < 0) return null;
	const o = root.o.some((x) => x.n) ? root.o.find((x) => x.n?.includes(index)) : root.o[index];
	return o?.name ?? null;
}

export type UpcomingEvent = ChoiceEventView & { days: number; date: string; planet: string | null };

/** The cheat: what the save has scheduled for us (`delayedEvents`), soonest first, each with its
 * date and what it does — every tree shown, whatever the spoiler switches say. */
export function upcomingEvents(
	data: ViewData,
	f: Facts | null,
	save: (Namer & Pick<Snapshot, 'delayedEvents' | 'date' | 'colonies'>) | null
): UpcomingEvent[] {
	const full = outcomeTrees(data, { ...ALL_ON, eventSpoilers: true });
	return (save?.delayedEvents ?? []).map((d) => ({
		...eventView(data, f, save, d.id, [], full.event(d.id)),
		days: d.days,
		date: addGameDays(save!.date, d.days),
		planet:
			d.planetId === null
				? null
				: (save!.colonies?.find((c) => c.planetId === d.planetId)?.name ?? null)
	}));
}

const ALL_ON = { anomalySpoilers: true, projectSpoilers: true, digSiteSpoilers: true };

export type ResolvedEvent = ChoiceEventView & {
	instance: number; // the window's number: an event can have two windows open at one save
	date: string; // the first save that showed it open
	pick: { option: number; name: string | null; human: number } | null; // null: no choice saved yet
};

/**
 * The event windows a save showed open, and what was chosen in each: the event id is known only
 * for a window open at a save (the choice history names windows by number), so `unnamed` counts
 * the choices saved for windows no save showed, since `since` (the first save that read the
 * history). Newest first; their trees behind `eventSpoilers`.
 */
export function resolvedEvents(
	snaps: Pick<Snapshot, 'kind' | 'date' | 'openEvents' | 'eventPicks'>[],
	data: ViewData,
	opts: Spoilers,
	f: Facts | null,
	save: Namer | null
): { rows: ResolvedEvent[]; unnamed: number; since: string | null } {
	const trees = outcomeTrees(data, opts);
	const seen = new Map<number, { id: string; date: string; targets: OpenEvent['targets'] }>();
	const picks = new Map<number, { option: number; human: number }>();
	let since: string | null = null;
	let base = Infinity; // the newest window at that first save: what came after it is counted
	for (const s of snaps) {
		if (s.kind !== 'save') continue;
		for (const e of s.openEvents ?? [])
			if (e.instance > 0 && !seen.has(e.instance))
				seen.set(e.instance, { id: e.id, date: s.date, targets: e.targets });
		if (s.eventPicks) {
			if (since === null) {
				since = s.date;
				base = s.eventPicks.last;
			}
			for (const p of s.eventPicks.picks)
				picks.set(p.instance, { option: p.option, human: p.human });
		}
	}
	const rows = [...seen]
		.sort(([a], [b]) => b - a)
		.map(([instance, e]): ResolvedEvent => {
			const p = picks.get(instance);
			return {
				...eventView(data, f, save, e.id, e.targets, trees.event(e.id)),
				instance,
				date: e.date,
				pick: p ? { ...p, name: pickedOption(data.outcomeTrees.event?.[e.id], p.option) } : null
			};
		});
	const unnamed = [...picks.keys()].filter((i) => i > base && !seen.has(i)).length;
	return { rows, unnamed, since };
}
