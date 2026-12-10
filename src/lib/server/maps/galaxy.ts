import {
	anomalyKey,
	contactDone,
	digSiteDone,
	firstSeen,
	mapMarkers,
	contractMarkers,
	tracked
} from '#lib/mapLayers.ts';
import { riftMarkers } from '#lib/astral.ts';
import type { GameData, Snapshot } from '#lib/types.ts';
import { nomadic } from '#lib/planner/kinds.ts';
import { diplomacyView } from '#lib/diplomacy.ts';
import { modName } from '#lib/modContent.ts';
import { modeData } from '#lib/mapModes.ts';
import { canForecast, stormsSeen } from '#lib/storms.ts';
import { entryDetail, firstEntries } from '#lib/systemEvents.ts';
import { discovered, mapView } from '#lib/situations.ts';
import { getExplanations, getGameData } from '#lib/server/app.ts';
import { pick } from '#lib/server/explain.ts';
import type { branch } from '#lib/server/branch.ts';
import { campaignGalaxy, capitalId, reveal, territoriesOf } from '#lib/server/mapSystems.ts';
import { display } from '#lib/server/settings.ts';
import { mergeSightings } from '#lib/territories.ts';
import { plannedSystems } from '#lib/server/planner.ts';
import { contractsAt } from '#lib/server/contracts.ts';
import { outcomeNow, outcomeTips } from '#lib/server/outcomes.ts';
import { outlook, withPastVisits } from '#lib/wanderlust.ts';

// The galaxy as the empire has discovered it, in parts the map tab and the maps tab share: the
// systems and borders, the country modes' intel, claims, storms, and what was found (markers).
// The maps tab reads only the parts of the modes switched on.

type Branch = NonNullable<ReturnType<typeof branch>>;

/** What every part reads: the branch's latest galaxy and what of it may be shown. */
export function galaxyContext(b: Branch) {
	const { snaps } = b;
	const data = getGameData();
	const s = snaps.findLast((x) => x.firstContacts !== null);
	const g = s ? (campaignGalaxy(s.campaign)?.systems ?? []) : [];
	const contactSites = (s?.firstContacts ?? []).map((c) => c.systemId);
	// Wanderlust's targets once we have the perk; every one, revealed, with the spoiler; the
	// visits of every save, as a completed category clears its own
	const wanderlust = withPastVisits(snaps.map((x) => x.wanderlust));
	const shown = display(); // once: it reads the profile and every node, `spoiled` runs per system
	const allTargets = wanderlust !== null && shown.wanderlustAll;
	return { b, snaps, data, s, g, contactSites, wanderlust, shown, allTargets };
}
export type GalaxyContext = ReturnType<typeof galaxyContext>;

/** The systems and borders every map draws. */
export function galaxyBase(c: GalaxyContext) {
	const capital = capitalId(c.snaps);
	return {
		seenAt: c.s?.date ?? null,
		systems: mapView(c.g, { ...reveal(c.snaps), wanderlust: c.allTargets }, c.contactSites).map(
			(x) => ({ ...x, capital: x.id === capital })
		),
		territories: territoriesOf(c.snaps)
	};
}

/**
 * The country modes (#lib/mapModes.ts): what our intel shows of each empire, as the diplomacy
 * tab has it (nothing hidden leaves the server), and the AI attitudes' names.
 */
export function countryModes(c: GalaxyContext) {
	const { snaps, data, shown } = c;
	const modes = modeData(
		diplomacyView(snaps, data.flagColors, shown.diplomacyAll),
		snaps.findLast((x) => x.relations)?.relations ?? [],
		snaps.findLast((x) => x.aiIntel)?.aiIntel ?? []
	);
	// the authorities and ethics our intel shows (badges), named, with the ethics' popups
	const govs = [modes?.government, ...(modes?.countries ?? []).map((x) => x.government)];
	const keys = [
		...new Set(
			govs.flatMap((gv) => (gv ? [...gv.value.ethics, gv.value.authority ?? []].flat() : []))
		)
	];
	return {
		modes,
		attitudes: Object.fromEntries(
			Object.entries(data.attitudes).map(([k, v]) => [k, { name: v.name }])
		),
		names: Object.fromEntries(keys.map((k) => [k, data.identityNames[k] ?? k])),
		axes: data.ethicAxes,
		explain: pick(
			getExplanations(),
			keys.filter((k) => k in data.ethicAxes).map((k) => `ethic:${k}`)
		)
	};
}

/** The claims we know. */
export const claimsOf = (c: GalaxyContext) => c.snaps.findLast((x) => x.claims)?.claims ?? [];

/** Every storm; its path only with storm movement intel (#lib/storms.ts). */
export function stormsOf(c: GalaxyContext) {
	const at = c.snaps.findLast((x) => x.storms);
	if (!at) return null;
	const forecast = canForecast(at.progress?.researched ?? []);
	return { date: at.date, forecast, list: stormsSeen(at.storms ?? [], forecast) };
}

/** Wanderlust's progress and, per category, what is found and finishable (#lib/wanderlust.ts). */
export const wanderlustOf = (c: GalaxyContext) => ({
	wanderlust: c.wanderlust,
	wanderlustOutlook: c.wanderlust && outlook(c.wanderlust, c.g)
});

/** Astral rifts (#lib/astral.ts `riftMarkers`), with who may enter them as the newest save tells. */
function rifts(saves: Snapshot[], data: Pick<GameData, 'astralRifts'>) {
	const s = saves.at(-1);
	if (!s) return [];
	const relations = s.relations ?? [];
	const talking = new Map(
		relations.filter((x) => x.communications).map((x) => [x.countryId, x.name])
	);
	return riftMarkers(
		saves,
		{
			id: s.countryId ?? -1,
			nomadic: nomadic(s),
			origin: s.origin,
			researchPartners: new Set(
				relations.filter((x) => x.agreements.includes('research_agreement')).map((x) => x.countryId)
			)
		},
		data.astralRifts,
		(id) => talking.get(id ?? -1) ?? 'unknown empire'
	);
}

/**
 * What the empire found, as markers by layer (#lib/mapLayers.ts): first contacts, stations seen,
 * anomalies, dig sites, special projects, wormholes, gateways, megastructures and their ruins,
 * Wanderlust targets, entry popups, contracts, astral rifts and the planner's goals.
 */
export function foundMarkers(c: GalaxyContext) {
	const { b, snaps, data, g, contactSites, wanderlust, shown, allTargets } = c;
	const spoiled = (x: (typeof g)[number]) =>
		!x.visited &&
		!x.owned &&
		((shown.lgates && x.lgate) || (allTargets && (x.wanderlust?.length ?? 0) > 0));
	const entries = firstEntries(
		snaps.map((x) => ({ entries: x.entryEvents, flags: x.countryFlags }))
	);
	const entriesStart = snaps.findIndex((x) => x.entryEvents);
	// everything the branch's saves listed, the resolved with the save that first showed it so
	const saves = snaps.filter((x) => x.kind === 'save');
	const along = <T, K>(
		list: (x: (typeof saves)[number]) => T[] | null | undefined,
		key: (t: T) => K,
		isDone?: (t: T) => boolean
	) =>
		tracked(
			saves.map((x) => ({ date: x.date, list: list(x) })),
			key,
			isDone
		);
	return mapMarkers({
		// what was discovered only: a marker's place is never a spoiler
		galaxy: [
			...new Map(
				[...discovered(g, { whole: false, stars: false }, contactSites), ...g.filter(spoiled)].map(
					(x) => [x.id, x]
				)
			).values()
		],
		wanderlust: wanderlust && { progress: wanderlust, all: allTargets },
		// entry popups (#lib/systemEvents.ts): the start of the first one's text
		entries: entries.map((e) => ({
			...e,
			seen: { date: snaps[e.at].date, by: e.at === entriesStart },
			detail: entryDetail(data.entryEvents.find((x) => x.id === e.events[0]?.id)?.description)
		})),
		contacts: along(
			(x) => x.firstContacts,
			(f) => f.id,
			contactDone
		),
		anomalies: along((x) => x.anomalies, anomalyKey),
		digSites: along(
			(x) => x.digSites,
			(d) => d.id,
			(d) => digSiteDone(d.chapter, data.digSiteTypes[d.type]?.stages ?? null)
		),
		projects: along(
			(x) => x.specialProjects,
			(p) => p.id
		).map((p) => ({
			...p,
			name: modName(data, p.key, data.projects[p.key]?.name)
		})),
		names: data.modText,
		anomalyNames: Object.fromEntries(
			Object.entries(data.anomalyCategories).map(([k, v]) => [k, v.name])
		),
		seen: mergeSightings(snaps),
		// when the saves first show each thing, and how hard an anomaly is (its category's level)
		firstSeen: firstSeen(saves),
		anomalyLevels: Object.fromEntries(
			Object.entries(data.anomalyCategories).map(([k, v]) => [k, v.level])
		),
		digSiteNames: Object.fromEntries(
			Object.entries(data.digSiteTypes).map(([k, v]) => [k, v.name])
		),
		tips: outcomeTips(data, shown, outcomeNow(saves.at(-1), data))
	})
		.concat(contractMarkers(contractsAt(snaps, shown).rows))
		.concat(rifts(saves, data))
		.concat(
			// the planner's goals at this node, one marker per system
			Object.entries(plannedSystems(snaps, b.tip)).map(([id, goals]) => ({
				layer: 'planned' as const,
				systemId: Number(id),
				label: goals.join('; '),
				detail: `${goals.length} goal${goals.length === 1 ? '' : 's'} in the planner`,
				done: false // goals still to do: they never fold away as found & done
			}))
		)
		.map((m, id) => ({ ...m, id }));
}
