import { readFileSync } from 'node:fs';
import { Jomini } from 'jomini';
import { describe, expect, it } from 'vitest';
import { astral, relics } from './astral.ts';

// copied from a save: fixtures/astral-2289.06.01.txt names the lines
const raw = (async () => {
	const j = await Jomini.initialize();
	const text = readFileSync(new URL('./fixtures/astral-2289.06.01.txt', import.meta.url));
	const o = j.parseText(text, { typeNarrowing: 'unquoted' });
	return { country: o.country['0'], countryId: 0, astralRifts: o.astral_rifts };
})();

describe('astral', () => {
	it('reads the completed count, the actions and the rifts we explore', async () => {
		const a = astral(await raw);
		expect(a.completed).toBe(4);
		expect(a.actions.find((x) => x.key === 'action_astral_boost')).toEqual({
			key: 'action_astral_boost',
			unlocked: true,
			usages: -1,
			nextUsable: '2284.10.29'
		});
		expect(a.actions.find((x) => x.key === 'action_planar_mastery')).toEqual({
			key: 'action_planar_mastery',
			unlocked: null,
			usages: 1,
			nextUsable: null
		});
		// rift 3 waits for an explorer in country 40's space, known to us (interactable_by)
		expect(a.rifts.map((r) => [r.id, r.owner, r.status, r.systemId])).toEqual([
			[0, 16777233, 'in_progress', 872],
			[3, 40, 'waiting_for_explorer', 117]
		]);
		expect(a.rifts[0]).toMatchObject({
			type: 'tropical_habitat',
			status: 'in_progress',
			difficulty: 5,
			clues: 3,
			daysLeft: 34,
			fleet: 2800,
			event: 'astral_rift.3120'
		});
		expect(a.rifts[0].log).toEqual([
			{ date: '2289.01.05', clues: 1, roll: 1, bonus: 11, difficulty: 5 },
			{ date: '2289.04.05', clues: 2, roll: 4, bonus: 11, difficulty: 5 }
		]);
		expect(a.explored).toContain('tropical_habitat');
		expect(a.explored).toHaveLength(10);
	});

	it('is empty for an empire without astral content', () => {
		expect(astral({ country: {}, countryId: 0, astralRifts: {} })).toEqual({
			completed: 0,
			actions: [],
			rifts: [],
			explored: []
		});
	});
});

describe('relics', () => {
	it('reads the relics held', async () => {
		expect(relics(await raw)).toEqual({
			held: ['r_the_defragmentor', 'r_entangled_relay', 'r_war_forge'],
			lastActivated: 'r_entangled_relay',
			lastReceived: 'r_war_forge'
		});
	});
});
