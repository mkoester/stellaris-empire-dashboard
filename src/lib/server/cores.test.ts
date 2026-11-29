import { describe, expect, it } from 'vitest';
import { coresOfSiblings, physicalCores } from './cores.ts';

describe('coresOfSiblings', () => {
	it('counts one core per distinct sibling list', () => {
		// 4 cores with 2 threads each, as Linux lists them per thread
		const lists = ['0,4\n', '1,5\n', '2,6\n', '3,7\n', '0,4\n', '1,5\n', '2,6\n', '3,7\n'];
		expect(coresOfSiblings(lists)).toBe(4);
		expect(coresOfSiblings(['0-1\n', '0-1\n', '2-3\n', '2-3\n'])).toBe(2);
		expect(coresOfSiblings(['0\n', '1\n'])).toBe(2); // no SMT
	});
});

describe('physicalCores', () => {
	it('is a positive count or null', () => {
		const n = physicalCores();
		expect(n === null || (Number.isInteger(n) && n > 0)).toBe(true);
	});
});
