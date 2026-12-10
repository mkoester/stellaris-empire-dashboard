import { error } from '@sveltejs/kit';
import { toDays } from '#lib/events.ts';
import { getGameData } from '#lib/server/app.ts';
import { branch } from '#lib/server/branch.ts';

// The game's Relics tab: the relics we hold (their passives and triumph in the `relic:<key>`
// popup), the one last triumphed, and whether a triumph is possible now: every relic shares
// `relic_activation_cooldown`.
export function load({ url }) {
	const b = branch(url);
	if (!b) error(404, 'no save yet');
	const { snaps, ...rest } = b;
	const data = getGameData();
	const s =
		snaps.findLast((x) => x.kind === 'save' && x.relics !== null && x.relics !== undefined) ?? null;
	const r = s?.relics ?? null;
	const cooldown = (s?.countryModifiers ?? []).find((m) => m.key === 'relic_activation_cooldown');
	const until = cooldown?.until ?? null;
	return {
		...rest,
		seenAt: s?.date ?? null,
		known: r !== null,
		relics: (r?.held ?? []).map((key) => ({
			key,
			name: data.identityNames[key] ?? key.replace(/^r_/, '').replace(/_/g, ' '),
			last: key === r?.lastActivated,
			newest: key === r?.lastReceived
		})),
		triumph: until && s ? { until, days: Math.max(0, toDays(until) - toDays(s.date)) } : null
	};
}
