import { kindOf, type ContactKind } from '#lib/contacts.ts';
import { wanderlustCategories } from '#lib/wanderlust.ts';
import { highwaySystem, unclaimable } from '#lib/highway.ts';
import type { Bypass } from '#lib/galaxyGraph.ts';
import type {
	AnomalyInfo,
	Body,
	Claim,
	CountryInfo,
	DigSite,
	DiploCountry,
	FirstContact,
	GalaxySystem,
	ProjectInfo,
	Relation,
	SituationInfo,
	StationSighting,
	Storm,
	EventChains,
	OpenEvent,
	DelayedEvent,
	EventPicks,
	PrecursorIntel,
	HistoryReading
} from '#lib/types.ts';
import {
	displayName,
	items,
	leaderName,
	list,
	nomadCountries,
	num,
	numOrNull,
	sectorBySystem,
	strOrNull,
	type RawSave
} from './save.ts';
import { flagDate } from './save/values.ts';

// What the empire knows of the galaxy and of the others: systems, the empires it met, first
// contacts, situations, anomalies, special projects, dig sites. Pure, from the gamestate parts in
// RawSave. Paths are in docs/save-format.md.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

const NONE = 4294967295; // the save's "no id"
const idOrNull = (v: Raw) => (typeof v === 'number' && v !== NONE ? v : null);

/** Stars among the planet classes (4.5.2 common/planet_classes: `star = yes`). */
export const isStarClass = (c: string) =>
	/_star$/.test(c) || c === 'pc_black_hole' || c === 'pc_pulsar';

/**
 * Who owns a system's station: starbases name no owner, their station ship's fleet is in its
 * owner's `fleets_manager.owned_fleets` (`RawSave.fleetOwner`).
 */
export function stationOwner(
	raw: Pick<RawSave, 'starbases' | 'ships' | 'fleetOwner'>,
	system: Raw
): number | null {
	return starbaseOwner(raw, system, false);
}

/**
 * A nomad's waystation is a starbase of the system too, but not its primary one: it claims no
 * space (4.5.4 `every_owned_nonprimary_starbase`). Before READER 60 the owner of a system with only
 * a waystation read as the nomad — 33 systems of `roamingcybergang` 2213.08 listed `4294967295`
 * (no primary starbase) before the waystation.
 */
export const isWaystation = (sb: Raw) => String(sb?.level ?? '').includes('waystation');

/** Who owns the waystation in a system (one per system, whoever builds it), or null. */
export function waystationOwner(
	raw: Pick<RawSave, 'starbases' | 'ships' | 'fleetOwner'>,
	system: Raw
): number | null {
	return starbaseOwner(raw, system, true);
}

function starbaseOwner(
	raw: Pick<RawSave, 'starbases' | 'ships' | 'fleetOwner'>,
	system: Raw,
	waystation: boolean
): number | null {
	for (const sb of list(system?.starbases)) {
		const base = raw.starbases[String(sb)];
		if (isWaystation(base) !== waystation) continue;
		const owner = raw.fleetOwner[String(raw.ships[String(base?.station)]?.fleet)];
		if (owner !== undefined) return owner;
	}
	return null;
}

/**
 * The planets we surveyed: `country.surveyed_deposit_holders` (`{ type=0 id=<planet> }`) — every
 * planet `surveyed_by` names, plus the home system's, which the game counts as surveyed without
 * naming us on them (`roamingcybergang` 2213.09.02: 145 = 135 + the 10 bodies of Dar-Hesh;
 * before READER 61 those read as unsurveyed and the waylines tab left Dar-Hesh out).
 */
export function surveyedPlanets(raw: Pick<RawSave, 'country'>): Set<number> {
	return new Set(
		items(raw.country?.surveyed_deposit_holders)
			.filter((h) => num(h?.type) === 0)
			.map((h) => Number(h.id))
	);
}

export function body(
	raw: Pick<RawSave, 'planets' | 'deposits' | 'countryId'>,
	id: number,
	surveyed: Set<number> = new Set()
): Body | null {
	const p = raw.planets[String(id)];
	if (!p || typeof p !== 'object') return null;
	const cls = String(p.planet_class ?? '');
	return {
		id,
		name: displayName(p.name),
		class: cls,
		size: num(p.planet_size),
		star: isStarClass(cls),
		moonOf: idOrNull(p.moon_of),
		ownerId: idOrNull(p.owner),
		colonized: p.colony !== undefined,
		deposits: list(p.deposits)
			.map((d) => raw.deposits[String(d)]?.type)
			.filter((t): t is string => typeof t === 'string' && t !== 'none'),
		anomaly: typeof p.anomaly === 'string' ? p.anomaly : null,
		dist: Math.hypot(num(p.coordinate?.x), num(p.coordinate?.y)),
		surveyed: surveyed.has(id) || list(p.surveyed_by).includes(raw.countryId),
		// a mining or research station orbits it (`shipclass_orbital_station` = the ship's id)
		station: p.shipclass_orbital_station !== undefined
	};
}

/**
 * Every bypass with the system it sits in: on a megastructure (owner type 6: gateways, L-Gates)
 * or a natural wormhole (7).
 */
export function bypassList(
	raw: Partial<Pick<RawSave, 'bypasses' | 'megastructures' | 'naturalWormholes'>>
): Bypass[] {
	const systemOf = (owner: Raw): number | null => {
		const holder =
			num(owner?.type) === 6
				? raw.megastructures?.[String(owner.id)]
				: num(owner?.type) === 7
					? raw.naturalWormholes?.[String(owner.id)]
					: undefined;
		return typeof holder?.coordinate?.origin === 'number' ? holder.coordinate.origin : null;
	};
	return Object.entries(raw.bypasses ?? {})
		.filter(([, b]) => b && typeof b === 'object')
		.map(([id, b]) => ({
			id: Number(id),
			type: String(b.type),
			active: b.active === true || b.active === 'yes',
			system: systemOf(b.owner),
			links:
				[b.active_connections, b.connections, b.linked_to].map(list).find((l) => l.length) ?? []
		}));
}

/**
 * Where each system's wormholes lead, every pair, explored or not — what a map may show of them
 * is `mapView`'s choice. Both ends list each other.
 */
export function wormholeLinks(bypasses: Bypass[]): Map<number, number[]> {
	const byId = new Map(bypasses.map((b) => [b.id, b]));
	const out = new Map<number, number[]>();
	const add = (a: number, b: number) => {
		if (!(out.get(a) ?? []).includes(b)) out.set(a, [...(out.get(a) ?? []), b]);
	};
	for (const b of bypasses) {
		if (!/wormhole/.test(b.type) || b.system === null) continue;
		for (const id of b.links) {
			const to = byId.get(id)?.system;
			if (to === null || to === undefined || to === b.system) continue;
			add(b.system, to);
			add(to, b.system);
		}
	}
	return out;
}

/** Every system; owner, bodies and megastructures where visited or owned. */
export function galaxy(
	raw: Pick<
		RawSave,
		| 'country'
		| 'countryId'
		| 'systems'
		| 'planets'
		| 'deposits'
		| 'starbases'
		| 'ships'
		| 'fleetOwner'
		| 'megastructures'
		| 'bypasses'
		| 'naturalWormholes'
		| 'sectors'
		| 'globalFlags'
	>,
	own: Set<number>
): GalaxySystem[] {
	const visited = new Set([...list(raw.country?.visited_objects), ...own]);
	const wormholes = wormholeLinks(bypassList(raw));
	// the systems whose lanes the map shows: visited ones and those within hyperlane detection
	// range (2207.03.10: 60 = 41 visited + 10 one jump out + 9 further)
	const lanesKnown = new Set(list(raw.country?.hyperlane_systems));
	const sectorOf = sectorBySystem(raw);
	const megas = new Map<number, string[]>();
	for (const m of Object.values(raw.megastructures)) {
		const at = numOrNull(m?.coordinate?.origin);
		if (at !== null && typeof m?.type === 'string')
			megas.set(at, [...(megas.get(at) ?? []), m.type]);
	}
	// L-Gates link to the L-Cluster's entrance once open for everyone (#lib/galaxyGraph.ts); the
	// cluster's systems only exist from then on (4.5.2 events/distant_stars_events_3.txt, distar.11000)
	const starFlags = (s: Raw) => Object.keys(s?.flags ?? {});
	const entrance = Object.entries(raw.systems)
		.filter(([, s]) => starFlags(s).includes('lcluster1'))
		.map(([id]) => Number(id));
	const open = Object.keys(raw.globalFlags ?? {}).includes('lgates_activated_globally');
	const waystationAt = (s: Raw) => waystationOwner(raw, s);
	const surveyed = surveyedPlanets(raw);
	return Object.entries(raw.systems).flatMap(([key, s]) => {
		if (!s || typeof s !== 'object') return [];
		const id = Number(key);
		const seen = visited.has(id);
		const lgate = (megas.get(id) ?? []).some((t) => /^lgate/.test(t));
		const highway = highwaySystem(starFlags(s), s.variables);
		return [
			{
				id,
				name: displayName(s.name),
				x: num(s.coordinate?.x),
				y: num(s.coordinate?.y),
				star: String(s.star_class ?? ''),
				// a lane can be listed twice (2207.03.10: Iblyria → 236), which a keyed list cannot take
				lanes: [...new Set(items(s.hyperlane).map((l) => Number(l?.to)))].filter((to) => to > id),
				visited: seen,
				owned: own.has(id),
				ownerId: seen ? stationOwner(raw, s) : null,
				...(seen && waystationAt(s) !== null && { waystation: waystationAt(s)! }),
				// every system's bodies: what a map may show of them is surveyView's choice
				bodies: list(s.planet)
					.map((p) => body(raw, p, surveyed))
					.filter((b) => b !== null),
				megastructures: seen ? (megas.get(id) ?? []) : [],
				wormholes: wormholes.get(id) ?? [],
				lanesKnown: lanesKnown.has(id),
				lgate,
				lcluster: starFlags(s).some((f) => f.startsWith('lcluster')),
				...(wanderlustCategories(starFlags(s)).length && {
					wanderlust: wanderlustCategories(starFlags(s))
				}),
				lgateTo: lgate && open ? entrance : [],
				...(highway && { highway }),
				...(unclaimable(starFlags(s)) && { unclaimable: true }),
				sector: own.has(id) ? (sectorOf.get(id) ?? null) : null,
				bypasses: seen
					? list(s.bypasses)
							.map((b) => raw.bypasses[String(b)]?.type)
							.filter((t): t is string => typeof t === 'string')
					: []
			}
		];
	});
}

/**
 * Other empires' stations in the systems our fleets are in at the moment of the save (each fleet's
 * `movement_manager.coordinate.origin`), with the owner's shipset — what we saw being there.
 * Monthly autosaves catch only the fleets present at that moment.
 */
export function stationsSeen(
	raw: Pick<
		RawSave,
		| 'country'
		| 'countryId'
		| 'countries'
		| 'fleets'
		| 'systems'
		| 'starbases'
		| 'ships'
		| 'fleetOwner'
	>,
	own: Set<number>
): StationSighting[] {
	const here = new Set<number>();
	for (const o of items(raw.country?.fleets_manager?.owned_fleets)) {
		const at = idOrNull(raw.fleets[String(o?.fleet)]?.movement_manager?.coordinate?.origin);
		if (at !== null && !own.has(at)) here.add(at);
	}
	return [...here]
		.sort((a, b) => a - b)
		.flatMap((systemId) => {
			const ownerId = stationOwner(raw, raw.systems[String(systemId)]);
			return ownerId === null || ownerId === raw.countryId
				? []
				: [{ systemId, ownerId, shipset: raw.countries[String(ownerId)]?.shipset ?? null }];
		});
}

const RELATION_STATE = ['contact', 'communications', 'hostile'];

/** `country.relations_manager.relation`, one per empire we know. */
export function relations(raw: Pick<RawSave, 'country' | 'countries' | 'rivalsOfUs'>): Relation[] {
	return items(raw.country?.relations_manager?.relation)
		.filter((r) => typeof r?.country === 'number')
		.map((r) => ({
			countryId: r.country,
			name: r.pre_communications_name
				? displayName(r.pre_communications_name)
				: (raw.countries[String(r.country)]?.name ?? String(r.country)),
			contact: r.contact === true || r.contact === 'yes',
			communications: r.communications === true || r.communications === 'yes',
			hostile: r.hostile === true || r.hostile === 'yes',
			opinion: numOrNull(r.relation_current),
			trust: num(r.trust),
			threat: num(r.threat),
			borderRange:
				typeof r.border_range === 'number' && r.border_range < 2147483647 ? r.border_range : null,
			agreements: [
				...Object.entries(r)
					.filter(([k, v]) => (v === true || v === 'yes') && !RELATION_STATE.includes(k))
					.map(([k]) => k),
				// their relation to us, not ours to them
				...(raw.rivalsOfUs.includes(r.country) ? ['rivals_us'] : [])
			]
		}));
}

/** Our intel on each country: `intel_manager.intel = { { <id> { intel stale_intel } } }`. */
export function ourIntel(raw: Pick<RawSave, 'country'>): { countryId: number; intel: number }[] {
	return items(raw.country?.intel_manager?.intel).flatMap((e) =>
		Array.isArray(e) && typeof e[0] === 'number'
			? [{ countryId: e[0], intel: num(e[1]?.intel) }]
			: []
	);
}

// The relation flags the diplomacy tab shows (4.5.2, `relations_manager.relation`); the rest of
// the `=yes` keys are state (contact, communications, borders, …).
const DIPLO_FLAGS = [
	'embassy',
	'research_agreement',
	'commercial_pact',
	'defensive_pact',
	'non_aggression_pledge',
	'guarantee',
	'closed_borders',
	'migration_access',
	'waystation_pact',
	'is_rival'
];
// kinds with relations worth keeping; fauna and pre-FTL civilisations are listed without them
const DIPLOMATIC: ContactKind[] = ['empires', 'fallen', 'enclaves', 'traders', 'marauders'];
const yes = (v: Raw) => v === true || v === 'yes';

/**
 * Every country but the `other` kind, with its relations to the others among them: the truth,
 * whatever we know — `#lib/diplomacy.ts` decides what our intel shows. Federations: top-level
 * `federation.<id> = { name members associates … }`, the country's `federation=<id>` (4.6,
 * Roaming Cybergang 2243.08.02: three, ours among them).
 */
export function diplomacy(
	raw: Pick<RawSave, 'countryBlocks' | 'federations' | 'planets' | 'situations'>
): DiploCountry[] {
	const nomads = nomadCountries(raw.situations);
	// `capital` is a colony id, as a construction item's planet (2214.01.01: ours 0 = planet 3)
	const planetOf = new Map(
		Object.entries(raw.planets).flatMap(([id, p]) =>
			typeof p?.colony === 'number' ? [[p.colony, Number(id)]] : []
		)
	);
	const kept = Object.entries(raw.countryBlocks).filter(
		([, c]) => c && typeof c === 'object' && kindOf(String(c.type ?? '')) !== 'other'
	);
	const diplomatic = new Set(
		kept.filter(([, c]) => DIPLOMATIC.includes(kindOf(String(c.type)))).map(([id]) => Number(id))
	);
	// associate members: listed on the federation (`associates`), not on the country
	const associateOf = new Map(
		Object.entries(raw.federations ?? {}).flatMap(([fid, f]) =>
			items(f?.associates).map((c) => [Number(c), Number(fid)] as const)
		)
	);
	const power = (c: Raw) =>
		typeof c.military_power === 'number' || typeof c.economy_power === 'number'
			? {
					military: numOrNull(c.military_power) ?? 0,
					economy: numOrNull(c.economy_power) ?? 0,
					tech: numOrNull(c.tech_power) ?? 0
				}
			: null;
	return kept.map(([id, c]) => {
		const fed = idOrNull(c.federation);
		return {
			id: Number(id),
			capitalSystem: systemOf(raw, planetOf.get(idOrNull(c.capital) ?? -1) ?? null),
			overlord: idOrNull(c.overlord),
			federation:
				fed === null
					? null
					: displayName(raw.federations[String(fed)]?.name) || `federation ${fed}`,
			federationId: fed,
			associate: associateOf.get(Number(id)) ?? null,
			power: power(c),
			nomadic: nomads.has(Number(id)),
			relations: diplomatic.has(Number(id))
				? items(c.relations_manager?.relation)
						.filter((r) => diplomatic.has(r?.country) && yes(r.communications))
						.map((r) => ({
							countryId: r.country,
							opinion: numOrNull(r.relation_current),
							hostile: yes(r.hostile),
							agreements: DIPLO_FLAGS.filter((f) => yes(r[f]))
						}))
				: []
		};
	});
}

/**
 * What a country adds to the difficulty of first contact with it, part by part:
 * - its `first_contact_defense_add`, summed by the engine. Companion mod 0.16.0 exports the sum
 *   into the country's `sdash_fcd` (left out at 0) and marks the export on ours (`sdash_fcd_on`):
 *   `exact` then. Without it, the cautious protocol's +2 (4.5 `common/policies/00_policies.txt`,
 *   the only source in the game files) — the export read just that for all 7 contacts (2228.06.01).
 * - +2 for a xenophobe, fanatic or not: engine-side, in no game file; fitted on the user's
 *   First Contacts screen (2228.04.09), which it and the modifier match for all 7 contacts —
 *   Gimel (fanatic xenophobe, cautious) 7 + 2 + 2 = 11, Gamma and Epsilon (xenophobe) 5 + 2 = 7.
 */
export function firstContactDefense(
	block: Raw | undefined,
	exported: boolean
): { defense: number; exact: boolean; parts: { label: string; value: number }[] } {
	const cautious = items(block?.active_policies).some(
		(p) => p?.policy === 'first_contact_protocol' && p?.selected === 'first_contact_cautious'
	);
	const modifier = exported
		? { label: 'their first contact modifiers', value: num(block?.variables?.sdash_fcd) }
		: { label: 'cautious protocol', value: cautious ? 2 : 0 };
	const xenophobe = items(block?.ethos?.ethics).some((e) =>
		/^ethic_((fanatic|absolute)_)?xenophobe$/.test(e)
	);
	const parts = [modifier, { label: 'xenophobe', value: xenophobe ? 2 : 0 }].filter(
		(p) => p.value !== 0
	);
	return { defense: parts.reduce((n, p) => n + p.value, 0), exact: exported, parts };
}

/** Our first contacts: `first_contacts.contacts.<id>` with `owner` = us. */
export function firstContacts(
	raw: Pick<RawSave, 'countryId' | 'firstContacts' | 'leaders'> &
		Partial<Pick<RawSave, 'countryBlocks' | 'country'>>
): FirstContact[] {
	const exported = raw.country?.variables?.sdash_fcd_on !== undefined;
	return Object.entries(raw.firstContacts).flatMap(([id, c]) => {
		if (!c || typeof c !== 'object' || c.owner !== raw.countryId) return [];
		const leaderId = idOrNull(c.leader);
		const l = leaderId === null ? undefined : raw.leaders[String(leaderId)];
		const { defense, exact, parts } = firstContactDefense(
			raw.countryBlocks?.[String(num(c.country))],
			exported
		);
		return [
			{
				id: Number(id),
				countryId: num(c.country),
				name: displayName(c.name),
				systemId: num(c.location),
				leaderId,
				leaderName: l && typeof l === 'object' ? leaderName(l.name) : null,
				date: String(c.date ?? ''),
				daysLeft: numOrNull(c.days_left),
				lastRoll: numOrNull(c.last_roll),
				// the stage's plus the country's, as the game's First Contact screen shows it
				// (Caravaneers, cautious: 3 + 2 = 5; Artisan Troupe, proactive: 3; 2228.04)
				difficulty: num(c.difficulty) + defense,
				defense,
				defenseExact: exact,
				defenseParts: parts,
				clues: num(c.clues),
				stage: String(c.stage ?? ''),
				status: String(c.status ?? '')
			}
		];
	});
}

/** The empires we know of: those we have relations with and the owners of visited stations. */
export function knownCountries(
	raw: Pick<RawSave, 'countries'>,
	ids: Iterable<number>
): CountryInfo[] {
	return [...new Set(ids)].flatMap((id) => {
		const c = raw.countries[String(id)];
		return c ? [{ id, ...c }] : [];
	});
}

/** `situations.situations.<id>` of our country. */
export function situations(raw: Pick<RawSave, 'countryId' | 'situations'>): SituationInfo[] {
	return Object.entries(raw.situations).flatMap(([id, s]) =>
		s && typeof s === 'object' && s.country === raw.countryId
			? [
					{
						id: Number(id),
						type: String(s.type),
						progress: num(s.progress),
						monthly: numOrNull(s.last_month_progress),
						approach: strOrNull(s.approach),
						stage: numOrNull(s.stage),
						ends: items(s.stage_durations).map((d) => num(d?.end)),
						flags: s.flags && typeof s.flags === 'object' ? Object.keys(s.flags) : []
					}
				]
			: []
	);
}

const systemOf = (raw: Pick<RawSave, 'planets'>, planetId: number | null) =>
	planetId === null ? null : numOrNull(raw.planets[String(planetId)]?.coordinate?.origin);

/** Anomalies found and not yet researched: `country.events.anomalies` (planet ids). */
export function anomalies(raw: Pick<RawSave, 'country' | 'planets'>): AnomalyInfo[] {
	return list(raw.country?.events?.anomalies).flatMap((planetId) => {
		const p = raw.planets[String(planetId)];
		return typeof p?.anomaly === 'string'
			? [
					{
						planetId,
						planet: displayName(p.name),
						systemId: systemOf(raw, planetId) ?? -1,
						category: p.anomaly
					}
				]
			: [];
	});
}

/**
 * Special projects on offer: `country.events.special_project = { id special_project carrier =
 * { type=planet reference } coordinate = { type=2 id } status }`. The save holds no progress.
 * A finished project can stay listed for decades with `status=completed` (Wenkwort's, done 2233,
 * still there 2277): left out, so it counts as gone, i.e. done (READER 93).
 */
export function specialProjects(raw: Pick<RawSave, 'country' | 'planets'>): ProjectInfo[] {
	return items(raw.country?.events?.special_project)
		.filter((p) => typeof p?.special_project === 'string' && p.status !== 'completed')
		.map((p) => {
			const planetId =
				p.carrier?.type === 'planet'
					? idOrNull(p.carrier.reference)
					: p.coordinate?.type === 2
						? idOrNull(p.coordinate.id)
						: null;
			return { id: num(p.id), key: p.special_project, planetId, systemId: systemOf(raw, planetId) };
		});
}

/** Archaeological sites (`archaeological_sites.sites`) in systems we visited. Excavated: by a
 * fleet of ours — other empires dig at sites we see too (2226.08.01, Roaming Cyber Gang: ten sites
 * with an `excavator_fleet`, one of them ours); `excavatorId` names whose fleet digs, ours or
 * another's. */
export function digSites(
	raw: Pick<RawSave, 'archSites' | 'planets' | 'fleetOwner' | 'countryId'>,
	visited: Set<number>
): DigSite[] {
	return Object.entries(raw.archSites).flatMap(([id, s]) => {
		if (!s || typeof s !== 'object') return [];
		const planetId = num(s.location?.id);
		const systemId = systemOf(raw, planetId);
		if (systemId === null || !visited.has(systemId)) return [];
		return [
			{
				id: Number(id),
				type: String(s.type),
				planetId,
				systemId,
				clues: num(s.clues),
				difficulty: num(s.difficulty),
				daysLeft: numOrNull(s.days_left),
				lastRoll: numOrNull(s.last_roll),
				excavating: ((f) => f !== null && raw.fleetOwner[String(f)] === raw.countryId)(
					idOrNull(s.excavator_fleet)
				),
				chapter: s.index === undefined ? null : num(s.index) + 1,
				excavatorId: ((f) => (f === null ? null : (raw.fleetOwner[String(f)] ?? null)))(
					idOrNull(s.excavator_fleet)
				),
				// `visible_to`: the countries the site shows to; a site without it shows to nobody
				visible: list(s.visible_to).includes(raw.countryId)
			}
		];
	});
}

/** Our event chains (`country.event_chain`, `completed_event_chain`): running ones with their
 * counters (a counter at 0 is absent), the finished ones' keys. */
// A country's chains are in its `events` block, beside its anomalies and special projects (4.5.4
// and 4.6 saves; until READER 81 they were looked for on the country itself and never found).
export function eventChains(raw: Pick<RawSave, 'country'>): EventChains {
	const ev = raw.country?.events;
	return {
		active: items(ev?.event_chain).flatMap((c) =>
			c && typeof c === 'object' && typeof c.event_chain === 'string'
				? [
						{
							key: c.event_chain,
							counters: Object.fromEntries(
								Object.entries(c.counter ?? {}).flatMap(([k, v]) =>
									typeof v === 'number' ? [[k, v]] : []
								)
							)
						}
					]
				: []
		),
		completed: [...new Set(items(ev?.completed_event_chain).map(String))]
	};
}

/** The event windows open for us: top-level `player_event = { id event="bio.3220" scope = { … }
 * country=0 }`, one per window (4.6.1). Its scope nests `from = { … }` scopes, each with its
 * `saved_event_target`s (`{ type=species id=16777224 name="boring_species" }`), kept by id: the
 * page names them under the contact rules (`choiceEvents()`). */
export function openEvents(raw: Pick<RawSave, 'playerEvents' | 'countryId'>): OpenEvent[] {
	return (raw.playerEvents ?? []).flatMap((e) =>
		e && typeof e.event === 'string' && Number(e.country) === raw.countryId
			? [{ id: e.event, instance: num(e.id), targets: scopeTargets(e.scope, []) }]
			: []
	);
}

/** The `saved_event_target`s of a scope and the `from` scopes nested in it, once per name. */
function scopeTargets(scope: Raw, out: OpenEvent['targets']): OpenEvent['targets'] {
	if (!scope || typeof scope !== 'object') return out;
	for (const t of items(scope.saved_event_target))
		if (
			typeof t?.name === 'string' &&
			typeof t?.type === 'string' &&
			typeof t?.id === 'number' &&
			!out.some((x) => x.name === t.name)
		)
			out.push({ name: t.name, type: t.type, id: t.id });
	return scopeTargets(scope.from, out);
}

/** The events scheduled for us: `country.modules.standard_event_module.delayed_event = { event
 * days scope }` per event (Roaming Cybergang 2240.01.01: seven, `leviathans.322` in 36 days), and
 * the same block on each of our planets. The dashboard mod's own `sdash.*` are left out. */
export function delayedEvents(
	raw: Pick<RawSave, 'country' | 'countryId' | 'planets'>
): DelayedEvent[] {
	const read = (block: Raw, planetId: number | null): DelayedEvent[] =>
		items(block).flatMap((d) =>
			d && typeof d.event === 'string' && !d.event.startsWith('sdash.')
				? [{ id: d.event, days: num(d.days), planetId }]
				: []
		);
	return [
		...read(raw.country?.modules?.standard_event_module?.delayed_event, null),
		...Object.entries(raw.planets ?? {}).flatMap(([id, p]) =>
			p &&
			typeof p === 'object' &&
			Number(p.owner) === raw.countryId &&
			p.delayed_event !== undefined
				? read(p.delayed_event, Number(id))
				: []
		)
	].sort((a, b) => a.days - b.days);
}

/** How many of the newest windows' choices a snapshot keeps: a window seen open is answered within
 * months (Roaming Cybergang: about 30 windows a year), and the whole history is 850 entries. */
export const PICKS_KEPT = 60;

/** The newest windows' choices (`open_player_event_selection_history.selected = { { player_event=1725
 * human=1 option=0 } … }`) and the newest window's number (`last_event_id`). */
export function eventPicks(raw: Pick<RawSave, 'lastEventId' | 'eventHistory'>): EventPicks | null {
	if (raw.lastEventId === null) return null;
	const from = raw.lastEventId - PICKS_KEPT;
	return {
		last: raw.lastEventId,
		picks: (raw.eventHistory ?? []).flatMap((h) =>
			h && typeof h.player_event === 'number' && h.player_event > from
				? [{ instance: h.player_event, option: num(h.option), human: num(h.human) }]
				: []
		)
	};
}

// the precursors' star flags and chains (4.5.4 `events/precursor_events.txt`, `common/event_chains`)
const PRECURSOR_FLAG = /^precursor_(\d|[a-z]+_?\d*)$/;
const PRECURSOR_CHAIN =
	/^(vultaum|yuht|first_league|irassian|cybrex|baol|cs_inetian|cs_adAkkaria)_(homeworld_)?chain$/;

/** Everything the save holds on precursors, every empire's included (a cheat: the page decides). */
export function precursorIntel(
	raw: Pick<RawSave, 'galaxy' | 'systems' | 'countryBlocks'>
): PrecursorIntel {
	const systems: Record<string, number[]> = {};
	for (const [id, s] of Object.entries(raw.systems))
		for (const f of Object.keys(s?.flags && typeof s.flags === 'object' ? s.flags : {}))
			if (PRECURSOR_FLAG.test(f) && f !== 'precursor_system') (systems[f] ??= []).push(Number(id));
	const chains = Object.entries(raw.countryBlocks).flatMap(([id, c]) => {
		if (!c || typeof c !== 'object') return [];
		const country = displayName(c.name);
		const running = items(c.events?.event_chain).flatMap((e) =>
			e && typeof e === 'object' && PRECURSOR_CHAIN.test(String(e.event_chain))
				? [
						{
							countryId: Number(id),
							country,
							key: String(e.event_chain),
							counters: Object.fromEntries(
								Object.entries(e.counter ?? {}).flatMap(([k, v]) =>
									typeof v === 'number' ? [[k, v]] : []
								)
							),
							done: false
						}
					]
				: []
		);
		const done = [...new Set(items(c.events?.completed_event_chain).map(String))]
			.filter((k) => PRECURSOR_CHAIN.test(k))
			.map((key) => ({ countryId: Number(id), country, key, counters: {}, done: true }));
		return [...running, ...done];
	});
	return {
		disabled: items(raw.galaxy?.disabled_precursors).map(String),
		systems,
		chains
	};
}

// `STORM_PREFIX_<n>` (4.5.4 cosmic_storms_l_english.yml): "Tempest $NAME$"
const STORM_PREFIX = [
	'Cyclone',
	'Disturbance',
	'Tempest',
	'Storm',
	'Hypercane',
	'Gale',
	'Monsoon',
	'Hurricane',
	'Flux',
	'Maelstrom',
	'Vortex'
];

/** Cosmic storms (`storms.storms.<id>`): where each is and the systems ahead on its path. The game
 * shows every storm; where it goes next only with storm movement intel (the page decides). */
export function storms(raw: Pick<RawSave, 'storms' | 'countryId'>): Storm[] {
	return Object.entries(raw.storms).flatMap(([id, s]) => {
		if (!s || typeof s !== 'object' || typeof s.type !== 'string') return [];
		const name = displayName(s.name);
		const n = /^STORM_PREFIX_(\d+)$/.exec(String(s.prefix?.key ?? ''))?.[1];
		const prefix = n === undefined ? undefined : STORM_PREFIX[Number(n)];
		const path = list(s.path);
		const at = typeof s.storm_current_path_index === 'number' ? s.storm_current_path_index : -1;
		return [
			{
				id: Number(id),
				type: s.type,
				name: prefix ? `${prefix} ${name}` : name,
				systems: list(s.cluster?.objects),
				path: path.slice(at + 1),
				daysToNext: numOrNull(s.storm_days_till_next_system),
				speed: numOrNull(s.speed),
				affectsUs: list(s.affected_country_ids).includes(raw.countryId)
			}
		];
	});
}

/**
 * Our claims, and others' claims on our systems (`galactic_object.<id>.claims`); what AIs claim
 * from each other the game does not show. `own`: our systems.
 */
export function claims(
	raw: Pick<RawSave, 'systems' | 'countryId' | 'countries' | 'starbases' | 'ships' | 'fleetOwner'>,
	own: Set<number>
): Claim[] {
	const name = (id: number) => raw.countries[String(id)]?.name ?? 'unknown empire';
	return Object.entries(raw.systems).flatMap(([id, s]) =>
		items(s?.claims).flatMap((c) => {
			const claimant = Number(c?.owner);
			const ours = claimant === raw.countryId;
			if (!ours && !own.has(Number(id))) return [];
			const holder = stationOwner(raw, s);
			return [
				{
					systemId: Number(id),
					system: displayName(s.name),
					holder: holder === null ? null : name(holder),
					claimant: name(claimant),
					ours,
					claims: num(c?.claims),
					since: strOrNull(c?.date)
				}
			];
		})
	);
}

/**
 * The flags the game sets when a guardian falls (4.5.2): on the victor `killed_guardian`
 * (`events/faction_events.txt`, any `is_guardian_country`), `horror_killed`, `killed_wraith`,
 * `tiyanki_killed`, `killed_hatchling`; global `toxic_god_killed`, `guardians_zanaam_destroyed`.
 * None seen in a save yet.
 */
export const GUARDIAN_COUNTRY_FLAGS = [
	'killed_guardian',
	'horror_killed',
	'killed_wraith',
	'tiyanki_killed',
	'killed_hatchling'
];
export const GUARDIAN_GLOBAL_FLAGS = ['toxic_god_killed', 'guardians_zanaam_destroyed'];

/**
 * Who holds what across the whole galaxy at this save, for the history tab — true whatever we
 * know (the tab decides what to show, `#lib/history.ts`): every system's station owner, every
 * planet colony's owner with its `colonize_date` (before 2200 — homeworlds, pre-FTLs — read as
 * 2200.01.01), the guardian kill flags, and the names of everyone in it.
 */
export function historyReading(
	raw: Pick<
		RawSave,
		'systems' | 'starbases' | 'ships' | 'fleetOwner' | 'planets' | 'countryBlocks' | 'globalFlags'
	>
): HistoryReading {
	const owners: [number, number][] = [];
	for (const [id, s] of Object.entries(raw.systems)) {
		const o = stationOwner(raw, s);
		if (o !== null) owners.push([Number(id), o]);
	}
	const colonies: HistoryReading['colonies'] = [];
	for (const [id, p] of Object.entries(raw.planets)) {
		if (!p || typeof p !== 'object' || p.colony === undefined || p.owner === undefined) continue;
		const d = strOrNull(p.colonize_date);
		colonies.push([
			Number(id),
			Number(p.owner),
			d === null ? null : d < '2200' ? '2200.01.01' : d,
			Number(p.coordinate?.origin ?? -1)
		]);
	}
	const guardians: HistoryReading['guardians'] = [];
	for (const [id, c] of Object.entries(raw.countryBlocks))
		for (const flag of GUARDIAN_COUNTRY_FLAGS)
			if (c?.flags?.[flag] !== undefined)
				guardians.push({ flag, countryId: Number(id), date: flagDate(c.flags[flag]) });
	for (const flag of GUARDIAN_GLOBAL_FLAGS)
		if (raw.globalFlags?.[flag] !== undefined)
			guardians.push({ flag, countryId: null, date: flagDate(raw.globalFlags[flag]) });
	const ids = new Set([...owners.map(([, o]) => o), ...colonies.map(([, o]) => o)]);
	const names: [number, string][] = [...ids].map((id) => [
		id,
		displayName(raw.countryBlocks[String(id)]?.name) || 'unknown empire'
	]);
	return { owners, colonies, guardians, names };
}
