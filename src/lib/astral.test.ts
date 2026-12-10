import { describe, expect, it } from 'vitest';
import {
	actionState,
	affordable,
	astralVariables,
	costNow,
	riftAccess,
	riftMarkers
} from './astral.ts';
import type { AstralActionDef, AstralCost, AstralRift } from './types.ts';

// shaped like the data DB's rows for 4.6.2 (common/astral_actions/astral_planes_actions.txt)
const scaled = (base: number, increase: number, variable: string, max: number) => ({
	value: 'scaled_astral_action_cost',
	base,
	increase,
	variable,
	max
});
const BOOST: AstralCost[] = [
	{
		resources: { astral_threads: 1 },
		scaled: scaled(500, 50, 'astral_boost_usage_count', 1000),
		when: null
	}
];
const FLASH_FORGE: AstralCost[] = [
	{ resources: { influence: 50 }, scaled: null, when: null },
	{
		resources: { astral_threads: 1 },
		scaled: scaled(500, 50, 'flash_forge_usage_count', 1000),
		when: null
	}
];
const SIPHON: AstralCost[] = [
	{
		resources: { astral_threads: 700 },
		scaled: null,
		when: { variable: 'astral_siphon_unlocked', op: '<=', value: 0 }
	},
	{
		resources: { astral_threads: 800 },
		scaled: null,
		when: { variable: 'astral_siphon_unlocked', op: '=', value: 1 }
	},
	{
		resources: { astral_threads: 900 },
		scaled: null,
		when: { variable: 'astral_siphon_unlocked', op: '>=', value: 2 }
	}
];
const LATERAL: AstralCost[] = [
	{
		resources: { astral_threads: 1 },
		scaled: {
			...scaled(1000, 100, 'lateral_artifacting_usage_count', 2000),
			value: 'lateral_artifacting_cost',
			base_days: 3600
		},
		when: null
	}
];

describe('costNow', () => {
	it('scales with uses, up to the max', () => {
		expect(costNow({ costs: BOOST }, {}, null)).toEqual({ astral_threads: 500 });
		expect(costNow({ costs: BOOST }, { astral_boost_usage_count: 3 }, null)).toEqual({
			astral_threads: 650
		});
		expect(costNow({ costs: BOOST }, { astral_boost_usage_count: 30 }, null)).toEqual({
			astral_threads: 1000
		});
	});
	it('pays every block whose condition holds', () => {
		expect(costNow({ costs: FLASH_FORGE }, {}, null)).toEqual({
			influence: 50,
			astral_threads: 500
		});
		expect(costNow({ costs: SIPHON }, {}, null)).toEqual({ astral_threads: 700 });
		expect(costNow({ costs: SIPHON }, { astral_siphon_unlocked: 1 }, null)).toEqual({
			astral_threads: 800
		});
		expect(costNow({ costs: SIPHON }, { astral_siphon_unlocked: 4 }, null)).toEqual({
			astral_threads: 900
		});
	});
	it('scales Lateral Artifacting by the triumph cooldown left, rounded up', () => {
		expect(costNow({ costs: LATERAL }, {}, 1130)).toEqual({ astral_threads: 314 });
		expect(costNow({ costs: LATERAL }, {}, null)).toEqual({ astral_threads: 0 });
	});
	it('is unknown behind a condition the save cannot answer', () => {
		const c: AstralCost[] = [
			{ resources: { unity: 1 }, scaled: null, when: { leaf: 'is_nomadic', value: 'yes' } }
		];
		expect(costNow({ costs: c }, {}, null)).toBeNull();
	});
});

describe('actionState', () => {
	const a = { unlockThreshold: 2 };
	it('is locked below the threshold', () => {
		expect(actionState(a, undefined, 1, '2289.01.01')).toEqual({ kind: 'locked', needs: 2 });
	});
	it('cools down until the engine date', () => {
		const use = { key: 'x', unlocked: true, usages: -1, nextUsable: '2289.02.01' };
		expect(actionState(a, use, 5, '2289.01.01')).toEqual({
			kind: 'cooldown',
			until: '2289.02.01',
			days: 30
		});
		expect(actionState(a, use, 5, '2289.02.01')).toEqual({ kind: 'ready' });
	});
	it('is used up at no uses left', () => {
		expect(
			actionState(a, { key: 'x', unlocked: true, usages: 0, nextUsable: null }, 5, '2289.01.01')
		).toEqual({ kind: 'used up' });
	});
});

describe('astralVariables', () => {
	it('lists the counters and checks the costs read', () => {
		const def = (costs: AstralCost[]) => ({ costs }) as AstralActionDef;
		expect(astralVariables([def(BOOST), def(SIPHON), def(FLASH_FORGE)])).toEqual([
			'astral_boost_usage_count',
			'astral_siphon_unlocked',
			'flash_forge_usage_count'
		]);
	});
});

describe('affordable', () => {
	it('needs every resource', () => {
		expect(
			affordable({ influence: 50, astral_threads: 500 }, { influence: 60, astral_threads: 499 })
		).toBe(false);
		expect(affordable({ astral_threads: 500 }, { astral_threads: 650 })).toBe(true);
	});
});

describe('riftAccess', () => {
	const nomad = { id: 0, nomadic: true, origin: null, researchPartners: new Set([16777233]) };
	it('lets a nomad into unclaimed space and its research partners’ space only', () => {
		expect(riftAccess(null, nomad).ok).toBe(true);
		expect(riftAccess(16777233, nomad)).toEqual({
			ok: true,
			why: 'research agreement with the owner'
		});
		expect(riftAccess(40, nomad)).toEqual({
			ok: false,
			why: 'needs a research agreement with the owner'
		});
	});
	it('keeps a settled empire inside its borders, a Riftworld origin in unclaimed space too', () => {
		const settled = { ...nomad, nomadic: false };
		expect(riftAccess(0, settled).ok).toBe(true);
		expect(riftAccess(null, settled).ok).toBe(false);
		expect(riftAccess(null, { ...settled, origin: 'origin_riftworld' }).ok).toBe(true);
		expect(riftAccess(16777233, { ...settled, origin: 'origin_riftworld' }).ok).toBe(false);
	});
});

describe('riftMarkers', () => {
	const rift = (id: number, status: string, more: Partial<AstralRift> = {}): AstralRift => ({
		id,
		type: '',
		status,
		owner: null,
		systemId: 100 + id,
		difficulty: 0,
		clues: 0,
		daysLeft: 0,
		fleet: null,
		leader: null,
		event: null,
		log: [],
		...more
	});
	const reading = (rifts: AstralRift[]) => ({ completed: 0, actions: [], rifts, explored: [] });
	const us = { id: 0, nomadic: true, origin: null, researchPartners: new Set<number>() };
	const names = {
		tower: { key: 'tower', name: 'The Tower', randomized: true, settledOnly: false, relic: null }
	};
	it('dates each rift from the history, done once finished', () => {
		const saves = [
			{ date: '2289.01.01', astral: null },
			{
				date: '2289.02.01',
				astral: reading([rift(1, 'in_progress', { type: 'tower', clues: 2, difficulty: 5 })])
			},
			{
				date: '2289.03.01',
				astral: reading([
					rift(1, 'finished', { type: 'tower' }),
					rift(2, 'waiting_for_explorer', { owner: 40 })
				])
			}
		];
		const m = riftMarkers(saves, us, names, () => 'Rimmock');
		expect(m.map((x) => [x.label, x.systemId, x.done, x.doneAt, x.seen?.date])).toEqual([
			['The Tower', 101, true, '2289.03.01', '2289.02.01'],
			['Astral Rift (not entered)', 102, false, null, '2289.03.01']
		]);
		expect(m[1].detail).toBe(
			'astral rift waiting for an explorer, in Rimmock’s space: closed to us (needs a research agreement with the owner)'
		);
	});
	it('is empty before any reading', () => {
		expect(riftMarkers([{ date: '2289.01.01', astral: null }], us, names, () => '')).toEqual([]);
	});
});
