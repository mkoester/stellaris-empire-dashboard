import { error } from '@sveltejs/kit';
import { getGameData } from '#lib/server/app.ts';
import { branch } from '#lib/server/branch.ts';
import { federationView } from '#lib/server/federation.ts';
import { display } from '#lib/server/settings.ts';
import { surelyUnavailable, withoutAdvice } from '#lib/federationCandidates.ts';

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
	const d = display();
	const advice = d.federationAdvice;
	const view = save
		? federationView(save, getGameData(), {
				size: d.federationNumbers,
				ideologies: d.ideologiesAll
			})
		: null;
	// without the spoiler: what intel shows, no acceptance (#lib/federationCandidates.ts)
	const candidates = (view?.candidates ?? []).map((c) => {
		if (advice) return c;
		const dip = c.federation !== undefined;
		const [first, association] = [c.first, c.association].map((x) => withoutAdvice(x, dip));
		return { ...c, first, association, unavailable: surelyUnavailable([first, association]) };
	});
	return {
		...rest,
		seenAt: save?.date ?? null,
		advice,
		numbers: d.federationNumbers,
		view: view && {
			...view,
			candidates,
			// the same gate as the candidates' first offer
			associates: view.associates.map((a) => ({
				...a,
				invite: candidates.find((c) => c.id === a.id)?.first ?? null
			}))
		}
	};
}
