// Which tabs have nothing to show yet along a branch: their names are dimmed in the tab bar, the
// title saying why. Still links — the page explains itself.
import { ambitionsWhy } from './ambitions.ts';
import { ARCHIVE_TECH } from './archive.ts';
import { unoffered, whyOf } from './contracts.ts';
import { isGate } from './mapLayers.ts';
import { ideologiesWhy } from './ideologies.ts';
import { KINDS, MEGA_RULES } from './megastructures.ts';
import { PACT_TYPES } from './pacts.ts';
import { nomadic } from './planner/kinds.ts';
import type { ContractType, GalaxySystem, Snapshot } from './types.ts';

type Fields = Pick<
	Snapshot,
	| 'migration'
	| 'tradeDeals'
	| 'galcom'
	| 'federation'
	| 'shroud'
	| 'relations'
	| 'subjects'
	| 'external'
	| 'branchSites'
	| 'situations'
	| 'firstContacts'
	| 'anomalies'
	| 'specialProjects'
	| 'digSites'
	| 'slaveMarket'
	| 'traditions'
	| 'contracts'
	| 'countryId'
	| 'progress'
	| 'archives'
	| 'astral'
	| 'relics'
	| 'ideologies'
	| 'ambitions'
>;

/**
 * Each check: the tab, why it is empty, whether one snapshot holds its data, and whether that
 * snapshot was read by a reader that knows the field at all (null: an older reader). A tab whose
 * field no snapshot knows is never dimmed — unknown is not empty.
 */
const CHECKS: {
	tab: string;
	why: string;
	known: (s: Fields) => boolean;
	has: (s: Fields, types: Record<string, ContractType>) => boolean;
}[] = [
	{
		tab: 'traditions',
		why: 'no tradition tree adopted yet',
		known: (s) => s.traditions !== null && s.traditions !== undefined,
		has: (s) => (s.traditions ?? []).length > 0
	},
	{
		tab: 'slave market',
		why: 'nothing has been offered on the Slave Market yet',
		known: (s) => s.slaveMarket !== null && s.slaveMarket !== undefined,
		has: (s) => (s.slaveMarket ?? []).length > 0
	},
	{
		tab: 'migration',
		why: 'no pop has migrated into, out of or within your empire yet',
		known: (s) => s.migration !== null && s.migration !== undefined,
		has: (s) => (s.migration ?? []).some((r) => r.own && (r.immigration || r.emigration))
	},
	{
		tab: 'trade deals',
		why: 'no trade deal yet',
		known: (s) => s.tradeDeals !== null && s.tradeDeals !== undefined,
		has: (s) => (s.tradeDeals ?? []).length > 0
	},
	{
		tab: 'contracts',
		why: 'no contract issued, taken or offered to you yet',
		known: (s) => s.contracts !== null && s.contracts !== undefined,
		// what the tab lists without a spoiler or cheat (#lib/contracts.ts): a nomad's offers count
		has: (s, types) => {
			if (s.countryId === null) return false;
			const researched = new Set(s.progress?.researched ?? []);
			const talking = new Set(
				(s.relations ?? []).filter((r) => r.communications).map((r) => r.countryId)
			);
			const isNomad = nomadic(s);
			return (s.contracts ?? []).some((c) => {
				const offerable = !unoffered(types[c.key], researched).length;
				const why = whyOf(c, s.countryId as number, isNomad, talking, false, offerable);
				return why === 'mine' || why === 'offered';
			});
		}
	},
	{
		tab: 'galcom',
		why: 'the Galactic Community has not formed yet',
		// null both before it forms and from an older reader: the relations field tells them apart
		known: (s) => s.relations !== null && s.relations !== undefined,
		has: (s) => !!s.galcom
	},
	{
		tab: 'federation',
		why: 'in no federation, and no empire we talk to yet',
		known: (s) => s.relations !== null && s.relations !== undefined,
		has: (s) => !!s.federation || (s.relations ?? []).some((r) => r.communications)
	},
	{
		tab: 'shroud',
		why: 'the Shroud not breached yet: no patron met',
		known: (s) => s.relations !== null && s.relations !== undefined,
		// every empire has the module and an attunement from the start: data only once it has met a
		// patron (its first delve) — the tab shows no more than a point at (0, 0) before
		has: (s) => (s.shroud?.patrons ?? []).some((p) => p.contact !== 'none')
	},
	{
		tab: 'diplomacy',
		why: 'no contact with another empire yet',
		known: (s) => s.relations !== null && s.relations !== undefined,
		has: (s) => (s.relations ?? []).some((r) => r.contact)
	},
	{
		tab: 'pacts',
		why: 'no pact with another empire yet',
		known: (s) => s.relations !== null && s.relations !== undefined,
		has: (s) =>
			(s.relations ?? []).some((r) => PACT_TYPES.some((t) => r.agreements.includes(t.key)))
	},
	{
		tab: 'subjects',
		why: 'no subject agreement, branch office or holding yet',
		known: (s) => s.external !== null && s.external !== undefined,
		has: (s) => (s.subjects ?? []).length > 0 || (s.external ?? []).length > 0 || !!s.branchSites
	},
	{
		tab: 'archive',
		why: 'Galactic Archivism not researched yet',
		known: (s) => s.progress !== null && s.progress !== undefined,
		// the tech that lets the empire build the Grand Archive (common/megastructures/20_grand_archive.txt)
		has: (s) => (s.progress?.researched ?? []).includes(ARCHIVE_TECH)
	},
	{
		tab: 'relics',
		why: 'no relic held yet',
		known: (s) => s.relics !== null && s.relics !== undefined,
		has: (s) => (s.relics?.held ?? []).length > 0
	},
	{
		tab: 'astral',
		why: 'no astral rift explored and no astral action yet',
		known: (s) => s.astral !== null && s.astral !== undefined,
		has: (s) => s.astral !== null && (s.astral.actions.length > 0 || s.astral.rifts.length > 0)
	},
	// what each tab lists without a spoiler or cheat (#lib/ideologies.ts, #lib/ambitions.ts)
	{
		tab: 'ideologies',
		why: 'no ideology adopted or known yet',
		known: (s) => s.ideologies !== null && s.ideologies !== undefined,
		has: (s) => ideologiesWhy(s.ideologies, s.countryId) === null
	},
	{
		tab: 'ambitions',
		why: 'no ambition taken yet',
		known: (s) => s.ambitions !== null && s.ambitions !== undefined,
		has: (s) => ambitionsWhy(s.ambitions, s.countryId) === null
	},
	{
		tab: 'frontier',
		why: 'no situation, first contact, anomaly, special project or dig site yet',
		known: (s) => s.situations !== null && s.situations !== undefined,
		has: (s) =>
			[s.situations, s.firstContacts, s.anomalies, s.specialProjects, s.digSites].some(
				(l) => (l ?? []).length > 0
			)
	}
];

/** Tab name → why it has nothing to show yet, for the tabs that have not along `history`. */
export function emptyTabs(
	history: Fields[],
	types: Record<string, ContractType> = {} // the data DB's contracts: which the game offers us
): Record<string, string> {
	return Object.fromEntries(
		CHECKS.filter((c) => history.some(c.known) && !history.some((s) => c.has(s, types))).map(
			(c) => [c.tab, c.why]
		)
	);
}

const MEGA_TECHS = KINDS.map((k) => MEGA_RULES[k].tech);

/**
 * The megastructures tab ranks systems from the start; it has something to show once a mega- or
 * kilostructure is found (built or ruined, ours too; gateways and L-Gates are the bypasses') or
 * the tech for one is researched. Null: not empty, or not known — no galaxy and no research read.
 */
export function megastructuresEmpty(
	history: Pick<Snapshot, 'progress'>[],
	systems: Pick<GalaxySystem, 'visited' | 'megastructures'>[] | null
): string | null {
	const researched = history.flatMap((s) => (s.progress ? [s.progress.researched] : []));
	if (!systems && !researched.length) return null;
	const found = (systems ?? []).some((s) => s.visited && s.megastructures.some((t) => !isGate(t)));
	const tech = researched.some((r) => r.some((t) => MEGA_TECHS.includes(t)));
	return found || tech ? null : 'no megastructure found yet, and no tech for one researched';
}
