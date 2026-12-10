import { mapFleetGroup, ownOnMap, type OwnOnMap } from '#lib/mapLayers.ts';
import type { Arkship, MapFleetMark } from '#lib/types.ts';
import { getDb } from './app.ts';
import { latestSave } from './db.ts';
import { campaignGalaxy } from './mapSystems.ts';
import { display } from './settings.ts';

export type OwnMap = { own: OwnOnMap; arkships: Arkship[]; fleets: MapFleetMark[] };
let memo: { tip: number; revealForeign: boolean; map: OwnMap | null } | null = null;

/**
 * Our own on every map, at `tip`: stations, ships, colonies' systems and a nomad's arkships, from
 * the branch's latest save (GalaxyMap reads it from the layout's data). Kept per tip: the layout
 * asks on every page.
 */
export function ownMapAt(tip: number | null): OwnMap | null {
	if (tip === null) return null;
	const revealForeign = display().mapFleetIntel;
	if (memo?.tip === tip && memo.revealForeign === revealForeign) return memo.map;
	const s = latestSave(getDb(), tip);
	const fleets: MapFleetMark[] = (s?.mapFleets ?? []).flatMap((f) => {
		const mine = f.ownerId === s?.countryId;
		if (!mine && !revealForeign) return [];
		const group = mapFleetGroup(
			f,
			s?.countryId ?? null,
			s?.subjects?.map((x) => x.countryId) ?? [],
			s?.federation?.members ?? []
		);
		return [{ ...f, group }];
	});
	const map = s
		? {
				own: ownOnMap(s, campaignGalaxy(s.campaign)?.systems ?? null),
				arkships: s.arkships ?? [],
				fleets
			}
		: null;
	memo = { tip, revealForeign, map };
	return map;
}
