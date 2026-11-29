import { describe, expect, it } from 'vitest';
import { researchSpeed, savedShare } from './researchSpeed.ts';
import type { Snapshot } from './types.ts';

const save = (date: string, progress: number, physics: number, stored = 0) =>
	({
		kind: 'save',
		date,
		income: { physics_research: physics },
		techStored: { physics: stored },
		progress: { research: [{ area: 'physics', tech: 'tech_power_hub_1', progress }] }
	}) as unknown as Snapshot;

describe('researchSpeed', () => {
	// Planetforgers 2213.10 → 11: 131.68 progress on 88.97 physics booked
	it('is the progress gained over the earlier month’s output', () => {
		const r = researchSpeed([save('2213.10.01', 100, 88.97), save('2213.11.01', 231.68, 90)]);
		expect(r.physics.factor).toBeCloseTo(1.48, 3);
	});
	it('reads an area missing from the stored points as none stored', () => {
		const a = { ...save('2201.02.01', 0, 50), techStored: {} } as Snapshot;
		expect(researchSpeed([a, save('2201.03.01', 53.5, 50)]).physics.factor).toBeCloseTo(1.07);
		const old = { ...save('2201.02.01', 0, 50), techStored: null } as Snapshot;
		expect(researchSpeed([old, save('2201.03.01', 53.5, 50)])).toEqual({});
	});
	it('reads an idle area’s stored points growing (UNE 2, 2201.02 → 03)', () => {
		const idle = (date: string, stored: number) =>
			({
				kind: 'save',
				date,
				income: { physics_research: 14.03796 },
				techStored: { physics: stored },
				progress: { research: [] }
			}) as unknown as Snapshot;
		const r = researchSpeed([idle('2201.02.01', 186.01548), idle('2201.03.01', 200.33419)]);
		expect(r.physics).toEqual({ factor: expect.closeTo(1.02, 4), date: '2201.03.01', tech: null });
	});
	it('takes the base output drawn from stored research off the progress (unboosted)', () => {
		// Planetforgers 2214.01 → 02: 2.48 = 1.48 + 1 while points were stored
		const full = researchSpeed([save('2214.01.01', 0, 88.95, 500), save('2214.02.01', 220.61, 88)]);
		expect(full.physics.factor).toBeCloseTo(1.48, 2);
		// Roaming Cyber Gang 2237.09 → 10: 84.41 output, 151.2 stored, +258.30 (84.41 drawn)
		const rcg = researchSpeed([
			save('2237.09.01', 0, 84.41, 151.2),
			save('2237.10.01', 258.3, 84.41)
		]);
		expect(rcg.physics.factor).toBeCloseTo(2.06, 2);
		// less stored than the output: only what is left is drawn (10.01: 66.79 left, +240.68)
		const rest = researchSpeed([
			save('2237.10.01', 258.3, 84.41, 66.79),
			save('2237.11.01', 498.98, 84.41)
		]);
		expect(rest.physics.factor).toBeCloseTo(2.06, 2);
	});
	it('skips gaps and mid-month saves', () => {
		expect(researchSpeed([save('2213.10.01', 0, 50), save('2213.12.01', 150, 50)])).toEqual({});
		expect(researchSpeed([save('2213.10.01', 0, 50), save('2213.10.15', 30, 50)])).toEqual({});
	});
});

describe('savedShare', () => {
	it('shrinks the more speed there already is', () => {
		expect(savedShare(0.25)).toBeCloseTo(0.2);
		expect(savedShare(0.25, 1.48)).toBeCloseTo(0.1445, 4);
	});
});
