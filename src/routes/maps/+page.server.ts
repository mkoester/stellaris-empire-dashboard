import { error } from '@sveltejs/kit';
import { inChannel, MAPS_MODES } from '#lib/maps/modes.ts';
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

// The maps tab: the galaxy, and the data of each map mode switched on — only those, so a mode
// off costs nothing (#lib/maps/modes.ts). Switching one on stores the view and reloads this.
export function load({ url }) {
	const b = branch(url);
	if (!b) error(404, 'no save yet');
	const { snaps: _snaps, ...rest } = b;
	const view = setting('mapsView');
	const on = (m: keyof typeof MAPS_MODES) => view.on.includes(m);
	const c = galaxyContext(b);
	const countries = inChannel(view.on, 'territory').some((m) => m !== 'empire');
	return {
		...rest,
		view,
		...galaxyBase(c),
		country: countries ? countryModes(c) : null,
		claims: on('claims') ? claimsOf(c) : null,
		storms: on('storms') ? stormsOf(c) : null,
		found: on('found') ? { markers: foundMarkers(c), ...wanderlustOf(c) } : null
	};
}
