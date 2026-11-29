import type { DigSite } from './types.ts';

// Whether we may excavate a dig site now, and why not. The game's rule is
// `can_excavate_outside_borders` (common/game_rules/00_rules.txt, 4.6): outside our borders only
// with Frontier Archaeology or as a nomad, and then in unowned space; a nomad also in an owned
// system with Frontier Archaeology (it upsets the owner) or a research agreement with its owner.
// Checked against Roaming Cybergang (a nomad without the tradition; the user, 2026-11-29), every
// excavation of ours (`completed` names us) by the save it began in: in unowned space (five), in
// Thembolon Accord's space under a research agreement (2234.05, 2240.02), and in our subject
// Priman Matrix's space without one (Under the Ice, begun 2242.06.01, a subject since 2240.05):
// a subject's space is open too, which the rule does not say. The game's Findings list is not
// the list of what may be dug: in 2243.08.02 it left out a site in Thembolon Accord's space.

export type DigAccess = {
	ok: boolean | null; // null: the rule and the game disagree, or the save cannot tell
	reason: string | null; // why not, or what is uncertain
};

export type DigContext = {
	self: number;
	ownerOf: (systemId: number | null) => number | null | undefined; // undefined: not known
	nomadic: boolean;
	frontierArchaeology: boolean; // tr_archivism_frontier_archaeology
	researchAgreement: (countryId: number) => boolean;
	ourSubject: (countryId: number) => boolean;
	nameOf: (countryId: number) => string; // "another empire" unless we talk to it
};

export const FRONTIER_ARCHAEOLOGY = 'tr_archivism_frontier_archaeology';

export function digAccess(
	d: Pick<DigSite, 'systemId' | 'excavatorId' | 'visible'>,
	done: boolean,
	c: DigContext
): DigAccess {
	if (done) return { ok: false, reason: 'excavated' };
	if (d.visible === false) return { ok: false, reason: 'not shown to us' };
	if (d.excavatorId === c.self) return { ok: true, reason: null };
	if (d.excavatorId != null)
		return { ok: false, reason: `being excavated by ${c.nameOf(d.excavatorId)}` };
	const owner = c.ownerOf(d.systemId);
	if (owner === c.self) return { ok: true, reason: null };
	if (owner === undefined) return { ok: null, reason: 'whose space it is in is unknown' };
	if (owner === null)
		return c.nomadic || c.frontierArchaeology
			? { ok: true, reason: null }
			: { ok: false, reason: 'outside our borders: needs Frontier Archaeology' };
	const space = `in ${c.nameOf(owner)}'s space`;
	if (c.nomadic && c.frontierArchaeology)
		return { ok: true, reason: `${space}: allowed by Frontier Archaeology, upsets the owner` };
	if (c.nomadic && c.researchAgreement(owner))
		return { ok: true, reason: `${space}: our research agreement allows it` };
	if (c.nomadic && c.ourSubject(owner))
		return { ok: true, reason: `${space}, our subject: seen allowed (not in the game's rule)` };
	return {
		ok: false,
		reason: c.nomadic
			? `${space}: needs Frontier Archaeology or a research agreement with it`
			: `${space}`
	};
}
