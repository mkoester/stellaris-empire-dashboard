import { error } from '@sveltejs/kit';
import { getExplanations, getGameData } from '#lib/server/app.ts';
import { branch } from '#lib/server/branch.ts';
import { pick } from '#lib/server/explain.ts';
import { traitBudget } from '#lib/species.ts';
import { facts } from '#lib/government.ts';
import { rightRows } from '#lib/rights.ts';
import { livingStandardWhatIfs } from '#lib/server/whatIfs.ts';
import { choiceEvents } from '#lib/server/outcomes.ts';
import { display } from '#lib/server/settings.ts';

// The species with pops in the empire: class, traits, pops, trait budget. Below them the choice
// events that change a species, what their options give behind a spoiler switch.
export function load({ url }) {
	const b = branch(url);
	if (!b) error(404, 'no save yet');
	const { snaps, ...rest } = b;
	const data = getGameData();
	const last = snaps.findLast((s) => s.species !== null);
	// the founder species first, then by pops
	const founder = last?.speciesByEmpire?.find((e) => e.countryId === last.countryId)?.founder;
	const species = [...(last?.species ?? [])].sort(
		(a, b) => Number(b.name === founder) - Number(a.name === founder) || b.pops - a.pops
	);
	const f = last ? facts(last, data.scriptedTriggers, { shipKinds: data.shipKinds }) : null;
	const opts = display();
	return {
		...rest,
		eventSpoilers: opts.eventSpoilers,
		choices: choiceEvents(data, opts, f, last ?? null).species,
		species: species.map((s) => {
			const rights =
				f && last?.speciesRights?.[s.id]
					? rightRows(data.speciesRights, last.speciesRights[s.id], { ...f, traits: s.traits })
					: [];
			const living = rights.find((r) => r.kind === 'living_standard');
			return {
				...s,
				className: data.speciesClasses[s.cls]?.name ?? s.cls,
				budget: traitBudget(s, data),
				rights,
				// ≈ what switching its Living Standards would do now (a spoiler switch in ⚙)
				whatIfs: living
					? livingStandardWhatIfs(b, String(s.id), living.selected, living.options)
					: {}
			};
		}),
		explain: pick(getExplanations(), [
			...species.flatMap((s) => s.traits.map((t) => `trait:${t}`)),
			...data.speciesRights.flatMap((k) => k.options.map((o) => `right:${o.key}`))
		])
	};
}
