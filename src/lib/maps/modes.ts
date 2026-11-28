import { MAP_LAYERS, type MapLayer } from '../mapLayers.ts';
import { MODE_INFO, type MapMode } from '../mapModes.ts';
import type { Territory } from '../territories.ts';

// The maps tab: several map modes on one map (the user's ask 2026-11-28). Each mode colours
// territories (`territory`), colours stars (`system`), or draws marks and lines (`overlay`). Two
// modes may colour the same thing: the first switched on fills it, the second colours its outline
// (a territory's border, a ring around the star); a third waits until one is off. Overlays
// combine without limit. **A new map mode goes into `MAPS_MODES`**, its data into
// `src/routes/maps/+page.server.ts` (read only while it is on). Pure.

export type Channel = 'territory' | 'system' | 'overlay';

type ModeDef = {
	label: string;
	note: string;
	channel: Channel;
	/** the tab whose map it comes from */
	source: string;
	/** its own table beside or below the map, in `wide + table` a tab of its own */
	table?: string;
};

const country = (m: MapMode): ModeDef => ({
	label: MODE_INFO[m].label,
	note: MODE_INFO[m].note,
	channel: MODE_INFO[m].kind === 'country' ? 'territory' : 'system',
	source: 'map'
});

export const MAPS_MODES = {
	empire: { ...country('empire'), note: 'each empire in its map colour: the simple map' },
	union: { ...country('union'), table: 'empires' },
	diplomatic: { ...country('diplomatic'), table: 'empires' },
	opinion: { ...country('opinion'), table: 'empires' },
	intel: { ...country('intel'), table: 'empires' },
	attitude: { ...country('attitude'), table: 'empires' },
	trust: { ...country('trust'), table: 'empires' },
	threat: { ...country('threat'), table: 'empires' },
	freshness: { ...country('freshness'), table: 'empires' },
	claims: { ...country('claims'), table: 'claims' },
	storms: { ...country('storms'), table: 'storms' },
	found: {
		label: 'found',
		note: 'what the empire found: first contacts, anomalies, dig sites, special projects, wormholes, megastructures, … (pick which below)',
		channel: 'overlay',
		source: 'map',
		table: 'found'
	}
} as const satisfies Record<string, ModeDef>;
export type ModeId = keyof typeof MAPS_MODES;
export const MODE_IDS = Object.keys(MAPS_MODES) as ModeId[];
export const modeInfo = (id: ModeId): ModeDef => MAPS_MODES[id];

/** The tables beside the map, by their tab name. */
export const TABLE_LABELS: Record<string, string> = {
	empires: 'empires',
	claims: 'claims',
	storms: 'storms',
	found: 'found'
};

/** How many modes may colour one thing: a fill and an outline. */
const PER_CHANNEL = 2;

/** What the maps tab shows (a profile setting): the modes on, in the order switched on. */
export type MapsView = { on: ModeId[]; hidden: MapLayer[] };
export const DEFAULT_MAPS_VIEW: MapsView = { on: ['empire'], hidden: [] };

/** Modes known and at most two per colouring channel, in order; the found layers hidden. */
export function parseMapsView(v: unknown): MapsView {
	const o = (v ?? {}) as { on?: unknown; hidden?: unknown };
	const on: ModeId[] = [];
	for (const m of Array.isArray(o.on) ? o.on : DEFAULT_MAPS_VIEW.on)
		if (MODE_IDS.includes(m) && !on.includes(m) && !blocked(on, m)) on.push(m);
	const hidden = Array.isArray(o.hidden)
		? MAP_LAYERS.filter((l) => (o.hidden as unknown[]).includes(l))
		: [];
	return { on, hidden };
}

/** The modes on in one channel, in order: the first fills, the second outlines. */
export const inChannel = (on: readonly ModeId[], c: Channel) =>
	on.filter((m) => MAPS_MODES[m].channel === c);

/** Why `m` cannot be switched on now, or null. */
export function blocked(on: readonly ModeId[], m: ModeId): string | null {
	const c = MAPS_MODES[m].channel;
	if (c === 'overlay' || on.includes(m)) return null;
	const there = inChannel(on, c);
	if (there.length < PER_CHANNEL) return null;
	const what = c === 'territory' ? 'territories' : 'stars';
	return `${there.map((x) => MAPS_MODES[x].label).join(' and ')} already colour the ${what} (fill and outline): switch one off first`;
}

/** Switched on (at the end: an outline if a fill is there) or off. */
export function toggle(on: readonly ModeId[], m: ModeId): ModeId[] {
	if (on.includes(m)) return on.filter((x) => x !== m);
	return blocked(on, m) ? [...on] : [...on, m];
}

/** The channel's fill and outline change places. */
export function swap(on: readonly ModeId[], c: Channel): ModeId[] {
	const [a, b] = inChannel(on, c);
	if (!b) return [...on];
	return on.map((m) => (m === a ? b : m === b ? a : m));
}

/** "fill" or "outline": what a mode that is on colours. */
export function role(on: readonly ModeId[], m: ModeId): 'fill' | 'outline' | null {
	const c = MAPS_MODES[m].channel;
	if (c === 'overlay' || !on.includes(m)) return null;
	return inChannel(on, c)[0] === m ? 'fill' : 'outline';
}

/**
 * "Empire X — opinion of us +40" → "opinion of us +40": what a recoloured territory says; the
 * empire mode, which changes nothing, "its map colour".
 */
const whyOf = (t: Territory, base: Territory | undefined) =>
	!base
		? t.label
		: t.label === base.label
			? 'its map colour'
			: t.label.startsWith(`${base.label} — `)
				? t.label.slice(base.label.length + 3)
				: t.label;

/**
 * The territories as two modes colour them: the fill's colour and look, the outline's colour as
 * the border; each says both whys. `base`: the territories as read, to name them.
 */
export function combineTerritories(
	fill: Territory[],
	outline: Territory[] | null,
	base: Territory[]
): Territory[] {
	if (!outline) return fill;
	const byKey = new Map(outline.map((t) => [t.key, t]));
	const named = new Map(base.map((t) => [t.key, t]));
	return fill.map((t) => {
		const o = byKey.get(t.key);
		if (!o) return t;
		const b = named.get(t.key);
		const label = `${b?.label ?? t.key} — ${whyOf(t, b)}; outline: ${whyOf(o, b)}`;
		return { ...t, outline: o.color, label, parts: undefined };
	});
}

/** Two system colourings: the first fills, the second rings; their hover texts joined. */
export function combineSystems(
	fill: { fill: Record<number, string>; titles: Record<number, string> } | null,
	ring: { fill: Record<number, string>; titles: Record<number, string> } | null
) {
	const titles: Record<number, string> = { ...fill?.titles };
	for (const [id, text] of Object.entries(ring?.titles ?? {})) {
		const k = Number(id);
		titles[k] = titles[k] ? `${titles[k]}; ${text}` : text;
	}
	return { fill: fill?.fill ?? {}, ring: ring?.fill ?? {}, titles };
}

/** The tables the modes on have, in their order: the tabs beside the map. */
export const tablesOf = (on: readonly ModeId[]) => [
	...new Set(on.flatMap((m) => modeInfo(m).table ?? []))
];
