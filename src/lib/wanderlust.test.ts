import { describe, expect, it } from 'vitest';
import { countsFor, outlook, paysAgain, withPastVisits } from './wanderlust.ts';
import type { Wanderlust } from './types.ts';

const cat = (key: string, seen: number, count: number, done = false) => ({
	key,
	seen,
	count,
	done
});
const sys = (wanderlust: string[], visited = true, owned = false) => ({
	wanderlust,
	visited,
	owned
});

describe('countsFor', () => {
	it("is the first flag in the game's order (nomads.4720's else_if chain)", () => {
		expect(countsFor(['space_ecology', 'enclave'])).toBe('enclave');
		expect(countsFor([])).toBeNull();
	});
});

describe('outlook', () => {
	const w = (categories: Wanderlust['categories'], complete = false): Wanderlust => ({
		categories,
		visits: [],
		complete
	});

	it('counts found targets, visited or owned, never the unvisited (a spoiler)', () => {
		const [o] = outlook(w([cat('enclave', 0, 2)]), [
			sys(['enclave']),
			sys(['enclave'], false, true),
			sys(['enclave'], false)
		]);
		expect(o).toMatchObject({ found: 2, open: 2, need: 2, finishable: true });
	});

	it('takes the counted ones off the found, and is not finishable short of the need', () => {
		const [o] = outlook(w([cat('marauder', 1, 4)]), [sys(['marauder']), sys(['marauder'])]);
		expect(o).toMatchObject({ found: 2, open: 1, need: 3, finishable: false });
	});

	it('a system flagged twice counts for its first category only', () => {
		const o = outlook(w([cat('enclave', 0, 1), cat('space_ecology', 0, 1)]), [
			sys(['enclave', 'space_ecology'])
		]);
		expect(o.map((x) => [x.key, x.found])).toEqual([
			['enclave', 1],
			['space_ecology', 0]
		]);
	});

	it('a done category, or the whole chain, needs nothing more', () => {
		expect(outlook(w([cat('precursor', 1, 1, true)]), [])[0]).toMatchObject({
			need: 0,
			finishable: false
		});
		expect(outlook(w([cat('precursor', 0, 1)], true), [])[0].need).toBe(0);
	});
});

describe('withPastVisits', () => {
	const visit = (systemId: number, date: string) => ({
		systemId,
		system: `S${systemId}`,
		date,
		categories: ['galactic_landmark']
	});
	const w = (seen: number, ...visits: ReturnType<typeof visit>[]): Wanderlust => ({
		categories: [cat('galactic_landmark', seen, 20, seen >= 20)],
		visits,
		complete: false
	});

	it('keeps the visits a completed category cleared, at their first count', () => {
		// 2271: Saraklis (78) counted; 2280: the category done, its flags gone, 2 counted again
		const out = withPastVisits([
			null,
			w(18, visit(78, '2271.07.23'), visit(2, '2270.01.01')),
			w(26, visit(2, '2279.03.01'))
		]);
		expect(out?.categories[0]?.seen).toBe(26);
		// Saraklis' flag is gone from the newest save, 2's is back
		expect(out?.visits.map((v) => [v.systemId, v.date, v.cleared ?? false])).toEqual([
			[78, '2271.07.23', true],
			[2, '2270.01.01', false]
		]);
		expect(withPastVisits([null, undefined])).toBeNull();
	});
});

describe('paysAgain', () => {
	const w = (complete: boolean): Wanderlust => ({
		categories: [cat('galactic_landmark', 26, 20, true)],
		visits: [
			{ systemId: 78, system: 'Saraklis', date: '2271.07.23', categories: [], cleared: true },
			{ systemId: 2, system: 'S2', date: '2279.03.01', categories: [] }
		],
		complete
	});

	it('is a counted system whose flag is cleared, until every category is done', () => {
		expect(paysAgain(w(false), 78)).toBe(true);
		expect(paysAgain(w(false), 2)).toBe(false); // flag still set
		expect(paysAgain(w(false), 5)).toBe(false); // never counted
		expect(paysAgain(w(true), 78)).toBe(false); // nomad_exploration_complete ends the event
	});
});
