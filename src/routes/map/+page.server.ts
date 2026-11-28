import { error } from '@sveltejs/kit';
import { branch } from '#lib/server/branch.ts';
import {
	claimsOf,
	countryModes,
	foundMarkers,
	galaxyBase,
	galaxyContext,
	stormsOf,
	wanderlustOf
} from '#lib/server/maps/galaxy.ts';
import { setting } from '#lib/server/settings.ts';

// The galaxy as the empire has discovered it: borders, first contacts, stations seen, anomalies,
// dig sites, special projects, wormholes, gateways, megastructures and their ruins — each a layer
// the profile's mapFilter can hide — and the map modes' data. The parts are the maps tab's too
// (`#lib/server/maps/galaxy.ts`).
export function load({ url }) {
	const b = branch(url);
	if (!b) error(404, 'no save yet');
	const { snaps: _snaps, ...rest } = b;
	const c = galaxyContext(b);
	return {
		...rest,
		filter: setting('mapFilter'),
		...galaxyBase(c),
		...wanderlustOf(c),
		...countryModes(c),
		claims: claimsOf(c),
		storms: stormsOf(c),
		markers: foundMarkers(c)
	};
}
