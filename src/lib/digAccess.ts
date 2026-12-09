import type { DigSite, Snapshot } from './types.ts';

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
	tip?: string; // what the reason means, on hover
	// the owner a research agreement would open the site with: we are a nomad, it is in the space
	// of an empire we talk to
	agreementWith?: number;
};

export type DigContext = {
	self: number;
	ownerOf: (systemId: number | null) => number | null | undefined; // undefined: not known
	nomadic: boolean;
	frontierArchaeology: boolean; // tr_archivism_frontier_archaeology
	researchAgreement: (countryId: number) => boolean;
	ourSubject: (countryId: number) => boolean;
	nameOf: (countryId: number) => string; // "another empire" unless we talk to it
	contact: (countryId: number) => boolean; // we have communications with it
};

export const FRONTIER_ARCHAEOLOGY = 'tr_archivism_frontier_archaeology';
// the tradition, for a tooltip on its name (common/traditions/00_archivism.txt, 4.6)
export const FRONTIER_ARCHAEOLOGY_TIP =
	'A tradition of the Archivism tree, after Xeno-Paleontology. Our science ships may excavate in unowned systems; a nomad’s, in any system, which upsets the owner. Also +35% science ship speed and −50% science ship upkeep.';
// `visible_to` without us: most site types show to an empire with at least low intel on the
// system, or inside its borders (`default_site_visible_trigger`)
const NOT_SHOWN_TIP =
	'The game has not revealed this site to us: it is not in our Findings list, and our ships cannot excavate it. Most sites show once we have at least low intel on their system, or once it lies inside our borders.';

export function digAccess(
	d: Pick<DigSite, 'systemId' | 'excavatorId' | 'visible'>,
	done: boolean,
	c: DigContext
): DigAccess {
	if (done) return { ok: false, reason: 'excavated' };
	if (d.visible === false)
		return { ok: false, reason: 'not revealed to us yet', tip: NOT_SHOWN_TIP };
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
	return c.nomadic
		? {
				ok: false,
				reason: `${space}: needs Frontier Archaeology or a research agreement with it`,
				...(c.contact(owner) && { agreementWith: owner })
			}
		: { ok: false, reason: `${space}` };
}

/**
 * Our side of the rule, from the latest save: the systems' owners (`ownerOf`, from the campaign's
 * galaxy: visited systems only), our research agreements and subjects, names only of empires we
 * talk to.
 */
export function digContextOf(
	save: Pick<Snapshot, 'countryId' | 'relations' | 'traditions' | 'subjects'> | null,
	ownerOf: Map<number, number | null>,
	nomadic: boolean
): DigContext {
	const relation = new Map((save?.relations ?? []).map((r) => [r.countryId, r]));
	return {
		self: save?.countryId ?? -1,
		ownerOf: (id) => (id === null ? undefined : ownerOf.get(id)),
		nomadic,
		frontierArchaeology: (save?.traditions ?? []).includes(FRONTIER_ARCHAEOLOGY),
		researchAgreement: (id) => relation.get(id)?.agreements.includes('research_agreement') ?? false,
		ourSubject: (id) => (save?.subjects ?? []).some((x) => x.countryId === id && x.weAreOverlord),
		nameOf: (id) => {
			const r = relation.get(id);
			return r?.communications ? r.name : 'another empire';
		},
		contact: (id) => relation.get(id)?.communications ?? false
	};
}
