import { error } from '@sveltejs/kit';
import { getGameData } from '#lib/server/app.ts';
import { branch } from '#lib/server/branch.ts';
import { display } from '#lib/server/settings.ts';
import { xExtent } from '#lib/series.ts';
import { pactCheck, pactParties } from '#lib/pactAdvice.ts';
import type { PactKind, Snapshot } from '#lib/types.ts';
import {
	attunementPath,
	type PactJudge,
	patronCards,
	shroudHistory,
	standingSeries
} from '#lib/shroud.ts';

// The Shroud as the game's screen shows it: our attunement, the patrons we have contact with.
export function load({ url }) {
	const b = branch(url);
	if (!b) error(404, 'no save yet');
	const { snaps, ...rest } = b;
	const s = snaps.findLast((x) => x.kind === 'save');
	const shown = display(); // once per request
	const view = { hints: shown.shroudHints, all: shown.shroudAll };
	const shroud = s?.shroud ?? null;
	return {
		...rest,
		seenAt: s?.date ?? null,
		shroud,
		cards: shroud && s ? patronCards(shroud, getGameData().shroud, s, view, judgeOf(s)) : [],
		history: shroudHistory(snaps, getGameData().shroud),
		standings: standingSeries(snaps, getGameData().shroud),
		// the chart's colour per line: the patron's own
		standingColors: Object.fromEntries(
			Object.values(getGameData().shroud.patrons).flatMap((p) =>
				p.color ? [[p.name, p.color]] : []
			)
		),
		xExtent: xExtent(snaps),
		path: attunementPath(snaps),
		// the compass marks only patrons we know, at their place
		known: shroud
			? shroud.patrons
					.filter((p) => view.all || p.contact === 'completed')
					.map((p) => ({
						key: p.patron,
						x: p.x,
						y: p.y,
						color: getGameData().shroud.patrons[p.patron]?.color ?? null
					}))
			: []
	};
}

/**
 * The pacts tab's judgement for the two pacts it models (research agreements, commercial pacts:
 * `#lib/pactAdvice.ts`): never possible, held already, or what stands in the way — trust,
 * an embassy, an acceptance the AI would turn down. A defensive pact: only that a subject signs
 * none. A migration treaty: nothing (its action asks no independence).
 */
function judgeOf(s: Snapshot): (kind: PactKind) => PactJudge {
	if (s.countryId === null) return () => () => null;
	const { us, others } = pactParties(s, s.countryId);
	const data = getGameData();
	return (kind) =>
		kind === 'research' || kind === 'commercial'
			? (id) => {
					const o = others.find((x) => x.countryId === id);
					return o ? pactCheck(kind, o, us, data) : null;
				}
			: kind === 'defensive'
				? // `action_form_defensive_pact` leaves both independence rules at their default, yes
					(id) => {
						const o = others.find((x) => x.countryId === id);
						return o?.subject
							? { never: false, held: false, why: ['a subject: makes no pacts of its own'] }
							: null;
					}
				: () => null;
}
