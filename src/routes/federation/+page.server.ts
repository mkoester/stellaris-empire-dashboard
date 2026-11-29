import { error } from '@sveltejs/kit';
import { getGameData } from '#lib/server/app.ts';
import { branch } from '#lib/server/branch.ts';
import { federationView } from '#lib/server/federation.ts';
import { display } from '#lib/server/settings.ts';

// Our federation: its state, members and laws — each law with where it stands and how the
// members would vote (≈, #lib/federationVotes.ts; the game's law screen lists supporters and
// opposition) —, the federation types, and with the `federationAdvice` spoiler whom we could
// invite, form one with or ask to join, ranked by how they would take it (#lib/federationAccept.ts).
// Only names, terms and verdicts leave the server.
export function load({ url }) {
	const b = branch(url);
	if (!b) error(404, 'no save yet');
	const { snaps, ...rest } = b;
	const save = snaps.findLast((x) => x.kind === 'save') ?? null;
	const advice = display().federationAdvice;
	const view = save ? federationView(save, getGameData()) : null;
	return {
		...rest,
		seenAt: save?.date ?? null,
		advice,
		view: view && { ...view, offers: advice ? view.offers : [] },
		offerCount: view?.offers.length ?? 0
	};
}
