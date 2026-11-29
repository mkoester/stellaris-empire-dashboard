import { describe, expect, it } from 'vitest';
import { digAccess, type DigContext } from './digAccess.ts';

// Roaming Cybergang 2243.08.02 (country 0, a nomad without Frontier Archaeology)
const owners: Record<number, number | null> = {
	483: null, // The Last Thought
	782: null, // The Broken Gates, dug by 16777225
	745: 16777234, // Trench World, dug by a fleet of 16777234's
	745.5: 16777233, // Ruined Station's Ajandis: a research agreement (we dug at Scorom, same owner)
	746: 16777240, // Rubiz: our subject Priman Matrix's (Under the Ice begun there 2242.06.01)
	752: 16777240 // Under the Ice: our excavation under way
};
const nomad: DigContext = {
	self: 0,
	ownerOf: (id) => (id === null ? undefined : owners[id]),
	nomadic: true,
	frontierArchaeology: false,
	researchAgreement: (id) => id === 16777233,
	ourSubject: (id) => id === 16777240,
	nameOf: (id) => (id === 16777225 ? 'another empire' : `#${id}`)
};
const site = (systemId: number, excavatorId: number | null = null, visible = true) => ({
	systemId,
	excavatorId,
	visible
});

describe('digAccess', () => {
	it('lets a nomad dig in unowned space', () => {
		expect(digAccess(site(483), false, nomad)).toEqual({ ok: true, reason: null });
	});
	it('says when another empire is digging', () => {
		expect(digAccess(site(782, 16777225), false, nomad)).toEqual({
			ok: false,
			reason: 'being excavated by another empire'
		});
	});
	it('closes another empire’s space to a nomad without the tradition or an agreement', () => {
		expect(digAccess(site(745), false, nomad).ok).toBe(false);
	});
	it('opens the space of an empire we hold a research agreement with', () => {
		expect(digAccess(site(745.5), false, nomad).ok).toBe(true);
	});
	it('opens our subject’s space, as seen in the save', () => {
		expect(digAccess(site(746), false, nomad).ok).toBe(true);
	});
	it('opens owned space to a nomad with Frontier Archaeology', () => {
		expect(digAccess(site(745), false, { ...nomad, frontierArchaeology: true }).ok).toBe(true);
	});
	it('keeps our own excavation available wherever it is', () => {
		expect(digAccess(site(752, 0), false, nomad).ok).toBe(true);
	});
	it('needs Frontier Archaeology for a settled empire outside its borders', () => {
		const settled = { ...nomad, nomadic: false };
		expect(digAccess(site(483), false, settled).ok).toBe(false);
		expect(digAccess(site(483), false, { ...settled, frontierArchaeology: true }).ok).toBe(true);
	});
	it('drops excavated sites and sites not shown to us', () => {
		expect(digAccess(site(483), true, nomad)).toEqual({ ok: false, reason: 'excavated' });
		expect(digAccess(site(483, null, false), false, nomad).ok).toBe(false);
	});
	it('reads an older snapshot (no visibility, no excavator) by the rule alone', () => {
		expect(digAccess({ systemId: 483 }, false, nomad).ok).toBe(true);
	});
});
