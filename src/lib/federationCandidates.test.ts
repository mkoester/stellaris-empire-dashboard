import { describe, expect, it } from 'vitest';
import type { Offer } from './federationAccept.ts';
import {
	areaStep,
	associateChance,
	authorityMatch,
	ethicMatch,
	inviteChance,
	knows,
	surelyUnavailable,
	withoutAdvice,
	type Standing
} from './federationCandidates.ts';

const free: Standing = { ourFederation: true, federation: null, associateOf: null, overlord: null };
const offer = (total: number, possible: boolean | null): Offer => ({
	terms: [{ label: 'base', value: total }],
	total,
	open: [],
	possible
});
const rules = { superior: 1.5, overwhelming: 3, fleet: 1, economy: 1, tech: 1 };

describe('inviteChance', () => {
	it('takes the offer where nothing in its standing bars it', () => {
		expect(inviteChance(free, offer(12, true))).toMatchObject({ possible: true, why: null });
	});
	it('bars an empire already in a federation', () => {
		expect(
			inviteChance({ ...free, federation: 'Pact of Fellnoll' }, offer(50, true))
		).toMatchObject({ possible: false, why: 'already in Pact of Fellnoll', offer: null });
	});
	it('leaves a member’s subject to its overlord, and our own subject to us', () => {
		const lord = { name: 'Thembolon Accord', member: true, us: false };
		expect(inviteChance({ ...free, overlord: lord }, offer(9, true)).why).toBe(
			'subject of Thembolon Accord: only its overlord can invite it'
		);
		expect(
			inviteChance({ ...free, overlord: { ...lord, us: true } }, offer(9, true)).possible
		).toBe(true);
	});
	it('says why the game’s conditions fail (civics, trust, embassy)', () => {
		expect(inviteChance(free, offer(-40, false)).why).toMatch(/Inward Perfection/);
	});
});

describe('associateChance', () => {
	it('needs a federation of ours, and does not apply without one', () => {
		expect(associateChance({ ...free, ourFederation: false }, offer(0, true))).toMatchObject({
			applies: false,
			possible: null
		});
	});
	it('bars our associate and a member of any federation', () => {
		expect(associateChance({ ...free, associateOf: 'ours' }, offer(0, true)).possible).toBe(false);
		expect(associateChance({ ...free, federation: 'X' }, offer(0, true)).possible).toBe(false);
	});
});

describe('surelyUnavailable', () => {
	it('hides only what is impossible for certain', () => {
		const no = inviteChance({ ...free, federation: 'X' }, null);
		const maybe = inviteChance(free, offer(5, null));
		const notOurs = associateChance({ ...free, ourFederation: false }, null);
		expect(surelyUnavailable([no, associateChance({ ...free, federation: 'X' }, null)])).toBe(true);
		expect(surelyUnavailable([no, maybe])).toBe(false);
		// without a federation of ours only the first offer counts
		expect(surelyUnavailable([no, notOurs])).toBe(true);
		expect(surelyUnavailable([maybe, notOurs])).toBe(false);
	});
});

describe('withoutAdvice', () => {
	it('drops the acceptance and the game’s verdict, keeps what diplomacy intel shows', () => {
		expect(withoutAdvice(inviteChance(free, offer(30, false)), true)).toMatchObject({
			possible: null,
			offer: null,
			why: null
		});
		const inFed = inviteChance({ ...free, federation: 'X' }, null);
		expect(withoutAdvice(inFed, true).possible).toBe(false);
		expect(withoutAdvice(inFed, false).possible).toBeNull();
	});
});

describe('areaStep', () => {
	const ours = { military: 100, economy: 100, tech: 100 };
	it('words their power in one area against ours', () => {
		const theirs = { military: 400, economy: 100, tech: 20 };
		expect(areaStep(theirs, ours, rules, 'military')).toBe('overwhelming');
		expect(areaStep(theirs, ours, rules, 'economy')).toBe('equivalent');
		expect(areaStep(theirs, ours, rules, 'tech')).toBe('pathetic');
	});
	it('is unknown without either side', () => {
		expect(areaStep(null, ours, rules, 'tech')).toBeNull();
	});
});

describe('knows', () => {
	it('opens government at intel 10, diplomacy at 20, economy at 30', () => {
		expect([9, 10].map((i) => knows(i, 'government'))).toEqual([false, true]);
		expect([19, 20].map((i) => knows(i, 'diplomacy'))).toEqual([false, true]);
		expect([29, 30].map((i) => knows(i, 'economy'))).toEqual([false, true]);
	});
});

describe('ethicMatch', () => {
	// shaped like the data DB's ethic axes: −2 fanatic … +2 fanatic, gestalt its own axis
	const axes = {
		ethic_fanatic_xenophile: { axis: 'xen', pos: 2 },
		ethic_xenophile: { axis: 'xen', pos: 1 },
		ethic_xenophobe: { axis: 'xen', pos: -1 },
		ethic_militarist: { axis: 'mil', pos: -1 },
		ethic_gestalt_consciousness: { axis: 'hive', pos: 0 }
	} as never;
	const ours = ['ethic_fanatic_xenophile', 'ethic_militarist'];
	it('marks an ethic we hold, our pole at another strength, and the opposite pole', () => {
		expect(ethicMatch('ethic_militarist', ours, axes)).toBe('same');
		expect(ethicMatch('ethic_xenophile', ours, axes)).toBe('near');
		expect(ethicMatch('ethic_xenophobe', ours, axes)).toBe('opposed');
		expect(ethicMatch('ethic_gestalt_consciousness', ours, axes)).toBeNull();
	});
});

describe('authorityMatch', () => {
	it('marks ours, and a gestalt beside a non-gestalt', () => {
		expect(authorityMatch('auth_democratic', 'auth_democratic')).toBe('same');
		expect(authorityMatch('auth_hive_mind', 'auth_democratic')).toBe('apart');
		expect(authorityMatch('auth_hive_mind', 'auth_machine_intelligence')).toBeNull();
		expect(authorityMatch('auth_oligarchic', 'auth_democratic')).toBeNull();
	});
});
