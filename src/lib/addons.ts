import type { Dlc, ModInfo, ModVersionSeen } from './types.ts';

// DLCs and mods: the catalogue (data DB, mod descriptors) against what a save has active.
// Their changelog is the `dlc` and `mod` milestones (#lib/milestones.ts).

/** The DLC categories of the game's DLC descriptors, in the order the dlc tab groups them. */
export const DLC_CATEGORIES = [
	{ key: 'expansion', label: 'major expansions' },
	{ key: 'story_pack', label: 'story packs' },
	{ key: 'species_pack', label: 'species packs' },
	{ key: 'content_pack', label: 'content and portrait packs' },
	{ key: null, label: 'other (not installed)' }
] as const;

export type DlcRow = Dlc & { active: boolean | null }; // null: no save says

/**
 * Every known DLC with whether `active` (the save's `required_dlcs`) has it; a DLC the save
 * names but the data DB does not know (a newer game) is added at the end.
 */
export function dlcRows(catalogue: Dlc[], active: string[] | null): DlcRow[] {
	const known = new Set(catalogue.map((d) => d.name));
	const unknown = (active ?? []).filter((n) => !known.has(n));
	return [
		...catalogue.map((d) => ({ ...d, active: active ? active.includes(d.name) : null })),
		...unknown.map((name) => ({
			name,
			key: '',
			category: null,
			releaseDate: null,
			gameplay: true,
			baseGame: false,
			active: true
		}))
	];
}

export type ModRow = ModInfo & {
	active: boolean | null;
	supported: boolean | null;
	order: number | null; // place in the launcher's load order (1 = first), null: not enabled there
};

/** Days from an ISO time to `now` (ms); null when unknown. */
export const ageDays = (iso: string | null, now: number): number | null =>
	iso === null ? null : Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));

/** An age in days, short: "5 d", "3 mo", "2.5 y". */
export function ageLabel(days: number): string {
	if (days < 60) return `${days} d`;
	if (days < 730) return `${Math.round(days / 30.44)} mo`;
	return `${Math.round(days / 36.525) / 10} y`;
}

/** `dlc_load.json`'s `enabled_mods` as descriptor file names (`mod/ugc_1.mod` → `ugc_1.mod`). */
export function loadOrder(json: string): string[] {
	try {
		const mods = JSON.parse(json)?.enabled_mods;
		return Array.isArray(mods)
			? mods.filter((m) => typeof m === 'string').map((m: string) => m.replace(/^mod\//, ''))
			: [];
	} catch {
		return [];
	}
}

/**
 * Every installed mod (descriptor) with whether the save has it active and whether it claims to
 * support `gameVersion`; an active mod without a descriptor is listed by name. The save names
 * mods only, so of two descriptors with one name — a local copy registered next to its Workshop
 * subscription (`link-mod.sh`) — the one in the launcher's load order is the active one, the other
 * not.
 */
export function modRows(
	descriptors: ModInfo[],
	active: string[] | null,
	gameVersion: string | null,
	order: string[] = []
): ModRow[] {
	const place = new Map(order.map((f, i) => [f, i + 1]));
	const known = new Set(descriptors.map((m) => m.name));
	// names the launcher loaded from a particular descriptor
	const loaded = new Set(descriptors.filter((m) => m.file && place.has(m.file)).map((m) => m.name));
	const missing = (active ?? []).filter((n) => !known.has(n));
	return [
		...descriptors,
		...missing.map((name) => ({
			name,
			version: null,
			supportedVersion: null,
			tags: [],
			steamId: null,
			updated: null,
			file: null,
			local: false
		}))
	].map((m) => ({
		...m,
		active: active
			? active.includes(m.name) && !(loaded.has(m.name) && !(m.file && place.has(m.file)))
			: null,
		supported: supports(m.supportedVersion, gameVersion),
		order: (m.file && place.get(m.file)) || null
	}));
}

/**
 * Does a descriptor's `supported_version` ("v4.5.*", "4.5.2", "*") cover the game version
 * ("Cygnus v4.5.2")? Compared part by part, `*` matching the rest; null when either is unknown.
 */
export function supports(supported: string | null, gameVersion: string | null): boolean | null {
	const game = gameVersion?.match(/(\d+(?:\.\d+)*)/)?.[1];
	if (!supported || !game) return null;
	const want = supported.trim().replace(/^v/, '').split('.');
	const have = game.split('.');
	for (const [i, part] of want.entries()) {
		if (part === '*') return true;
		if (part !== (have[i] ?? '0')) return false;
	}
	return true;
}

/**
 * A `mod/*.mod` descriptor: `key="value"` lines and a `tags={ "…" }` block. A dev copy registered
 * next to its published version (`link-mod.sh`) has the same name and workshop id, so the
 * file name is what tells the two apart.
 */
export function parseModDescriptor(text: string, file: string): ModInfo | null {
	const value = (key: string) => text.match(new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, 'm'))?.[1];
	const name = value('name');
	if (!name) return null;
	const tags = text.match(/^\s*tags\s*=\s*\{([^}]*)\}/m)?.[1];
	return {
		name,
		version: value('version') ?? null,
		supportedVersion: value('supported_version') ?? null,
		tags: tags ? [...tags.matchAll(/"([^"]*)"/g)].map((m) => m[1]) : [],
		steamId: value('remote_file_id') ?? null,
		updated: null,
		file,
		local: !/^ugc_\d+\.mod$/.test(file),
		// an older mod comes as a zip (`archive=`), which the extractor unpacks (v0.1.15)
		path: value('path') ?? value('archive') ?? null
	};
}

/**
 * The mods the game data is extracted with: the launcher's load order (`dlc_load.json`), each
 * with its folder (or zip) and update time. Descriptors naming neither are left out.
 */
export function dataModFolders(
	descriptors: ModInfo[],
	order: string[]
): { name: string; path: string; updated: string | null }[] {
	const byFile = new Map(descriptors.map((m) => [m.file, m]));
	return order.flatMap((f) => {
		const m = byFile.get(f);
		return m?.path ? [{ name: m.name, path: m.path, updated: m.updated }] : [];
	});
}

/** A launcher playset (`launcher-v2.sqlite`): its enabled mods' descriptor files in load order. */
export type Playset = { name: string; active: boolean; order: string[] };

/**
 * Where a campaign's load order comes from: the order the dashboard saw while the game ran
 * (`remembered`: `dlc_load.json` at a live save holding exactly its mods), the active playset
 * (`launch`: `dlc_load.json` now — the launcher rewrites it on every playset edit, not only at a
 * game start), a playset (`exact`: holding exactly the save's mods; else the closest one, the mods
 * it lacks appended alphabetically), or a guess (alphabetical) when no playset holds any of them.
 */
export type OrderSource =
	| { kind: 'remembered' }
	| { kind: 'launch' }
	| { kind: 'playset'; name: string; exact: boolean }
	| { kind: 'guessed' };

export type CampaignMods = {
	/** the mods to extract the game data with, in load order */
	mods: { name: string; path: string; updated: string | null }[];
	/** null: no mods */
	source: OrderSource | null;
	/** active in the save, but no installed mod folder of that name */
	missing: string[];
};

/**
 * The mods a campaign's game data is extracted with: those of its latest save (`active`, names;
 * null before a save or from an older reader — then the active playset), in the order remembered
 * from a live save if that held exactly these mods, else of the active playset (`launch`) if it
 * does, else of the playset closest to them (most of them, fewest others, the active one first),
 * else alphabetical. The save names mods only and lists them alphabetically, so the order has to
 * come from the launcher — and a playset edited after playing has lost it, hence `remembered`.
 */
export function campaignModSet(
	active: string[] | null,
	descriptors: ModInfo[],
	launch: string[],
	playsets: Playset[],
	remembered: string[] = []
): CampaignMods {
	const folders = (order: string[]) => dataModFolders(descriptors, order);
	if (active === null) {
		const mods = folders(launch);
		return { mods, source: mods.length ? { kind: 'launch' } : null, missing: [] };
	}
	if (!active.length) return { mods: [], source: null, missing: [] };
	const want = new Set(active);
	const byFile = new Map(descriptors.map((m) => [m.file, m]));
	const nameOf = (f: string) => byFile.get(f)?.name;
	const shared = (order: string[]) => new Set(order.filter((f) => want.has(nameOf(f) ?? '')));
	const withFolder = new Set(descriptors.filter((m) => m.path).map((m) => m.name));
	const missing = active.filter((n) => !withFolder.has(n));
	const exactly = (order: string[]) =>
		shared(order).size === want.size && order.length === want.size;
	if (remembered.length && exactly(remembered))
		return { mods: folders(remembered), source: { kind: 'remembered' }, missing };
	if (exactly(launch)) return { mods: folders(launch), source: { kind: 'launch' }, missing };

	// one descriptor per name: the one the launcher loaded last if any (a dev copy next to its
	// workshop subscription), else the first with a folder
	const pick = (name: string) => {
		const all = descriptors.filter((m) => m.name === name && m.path);
		return all.find((m) => m.file && launch.includes(m.file)) ?? all[0];
	};
	const alphabetical = (names: string[]) =>
		[...names].sort((a, b) => a.localeCompare(b)).flatMap((n) => pick(n)?.file ?? []);

	const best = playsets
		.map((p) => ({ p, has: shared(p.order) }))
		.filter((c) => c.has.size)
		.sort(
			(a, b) =>
				b.has.size - a.has.size ||
				a.p.order.length - a.has.size - (b.p.order.length - b.has.size) ||
				Number(b.p.active) - Number(a.p.active)
		)[0];
	if (!best) return { mods: folders(alphabetical(active)), source: { kind: 'guessed' }, missing };
	const inOrder = best.p.order.filter((f) => best.has.has(f));
	const covered = new Set(inOrder.map(nameOf));
	return {
		mods: folders([...inOrder, ...alphabetical(active.filter((n) => !covered.has(n)))]),
		source: { kind: 'playset', name: best.p.name, exact: exactly(best.p.order) },
		missing
	};
}

/**
 * The save's active mods against those the game data was extracted with: `missing` are active
 * but not in the data (their content shows as raw keys), `extra` in the data but not active.
 * Null when either is unknown. The data names come from each mod folder's `descriptor.mod`.
 */
export function dataModMismatch(
	data: string[] | null,
	active: string[] | null
): { missing: string[]; extra: string[] } | null {
	if (!data || !active) return null;
	return {
		missing: active.filter((n) => !data.includes(n)),
		extra: data.filter((n) => !active.includes(n))
	};
}

/** The launcher's own record of a workshop mod (`launcher-v2.sqlite`, table `mods`). */
export type LauncherMod = { steamId: string; version: string | null; timeUpdated: number | null };

/** Descriptors completed from the launcher: its version where theirs has none, the update time. */
export function withLauncher(descriptors: ModInfo[], launcher: LauncherMod[]): ModInfo[] {
	const bySteam = new Map(launcher.map((l) => [l.steamId, l]));
	return descriptors.map((m) => {
		const l = m.steamId ? bySteam.get(m.steamId) : undefined;
		return {
			...m,
			version: m.version ?? (l?.version || null),
			updated: l?.timeUpdated ? new Date(l.timeUpdated * 1000).toISOString() : null
		};
	});
}

/**
 * What changed between two readings of the installed mods (`loadModDescriptors()`), by mod name:
 * `+name` added, `-name` removed, `name` updated (descriptor or the launcher's update time). Empty:
 * nothing the dashboard reads changed — the launcher rewrites its DB on every start and edit.
 */
export function modChanges(before: ModInfo[], after: ModInfo[]): string[] {
	const key = (m: ModInfo) => `${m.file ?? ''}\u0000${m.path ?? ''}`;
	const old = new Map(before.map((m) => [key(m), m]));
	const now = new Map(after.map((m) => [key(m), m]));
	return [
		...after.flatMap((m) => {
			const o = old.get(key(m));
			if (!o) return [`+${m.name}`];
			return JSON.stringify(o) === JSON.stringify(m) ? [] : [m.name];
		}),
		...before.filter((m) => !now.has(key(m))).map((m) => `-${m.name}`)
	];
}

/**
 * The mods whose versions are noted: a local copy of a mod that also has a workshop descriptor is
 * left out, or the two would take turns as the mod's "latest" version at every start.
 */
export function trackedMods(mods: ModInfo[]): ModInfo[] {
	const workshop = new Set(mods.filter((m) => !m.local).map((m) => m.name));
	return mods.filter((m) => !m.local || !workshop.has(m.name));
}

export type ModVersionChange = {
	name: string;
	from: ModVersionSeen;
	to: ModVersionSeen;
};

/** Updates between consecutive sightings of each mod (a first sighting is no change), newest first. */
export function versionChanges(seen: ModVersionSeen[]): ModVersionChange[] {
	const last = new Map<string, ModVersionSeen>();
	const out: ModVersionChange[] = [];
	for (const s of [...seen].sort((a, b) => a.seenAt.localeCompare(b.seenAt))) {
		const prev = last.get(s.name);
		if (
			prev &&
			(prev.version !== s.version ||
				prev.supportedVersion !== s.supportedVersion ||
				prev.updated !== s.updated)
		)
			out.push({ name: s.name, from: prev, to: s });
		last.set(s.name, s);
	}
	return out.reverse();
}
