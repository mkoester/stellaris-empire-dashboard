import { describe, expect, it } from 'vitest';
import { graph } from './galaxyGraph.ts';
import {
	arkshipNeed,
	aboardOf,
	arkshipKind,
	branchLine,
	contractBonus,
	contractDetail,
	contractLine,
	contractRows,
	contractSystems,
	inRange,
	kindOf,
	parseContractView,
	remoteOf,
	shipsOf,
	type ArkshipStation,
	type ContractContext,
	type DetailContext
} from './contracts.ts';
import type { Arkship, Contract, ContractProject, ContractType } from './types.ts';

// a contract type as an older data DB gives it: no details
const plain = (name: string, category: string, timeToAccept: number | null): ContractType => ({
	name,
	category,
	timeToAccept,
	detailed: false,
	timeToComplete: null,
	description: null,
	steps: null,
	reward: null,
	failedOpinion: null,
	operatorTechs: [],
	offerTechs: null,
	projects: [],
	location: null
});

const c = (o: Partial<Contract> & Pick<Contract, 'id'>): Contract => ({
	key: 'contract_colony_startup',
	issuer: 5,
	issuerName: 'Vel',
	operator: null,
	operatorName: null,
	systemId: 10,
	state: 'offered',
	daysLeft: 100,
	accepted: null,
	pickup: null,
	dropoff: null,
	...o
});

// Shaped like Planetforgers 2214.02.01: we are 0 (settled) or the nomad 1.
const contracts = [
	c({ id: 1 }), // offered by 5, whom the nomad talks to, at system 10
	c({ id: 2, issuer: 6, systemId: 20 }), // offered by 6, unknown to the nomad
	c({ id: 3, issuer: 5, operator: 1, state: 'active', daysLeft: null, accepted: '2213.08.12' }),
	c({
		id: 4,
		issuer: 5,
		operator: 7,
		operatorName: 'Riggan',
		state: 'active',
		daysLeft: null,
		systemId: 30
	}),
	c({ id: 5, issuer: 0, systemId: 40, key: 'contract_raid_planet_small' }),
	c({
		id: 6,
		issuer: 1,
		issuerName: 'Korinth',
		operator: 1,
		operatorName: 'Korinth',
		key: 'contract_eternal_chorus',
		daysLeft: 50
	})
];

const ctx = (o: Partial<ContractContext>): ContractContext => ({
	me: 0,
	nomadic: false,
	talking: new Set([5]),
	jumps: new Map([
		[10, 1],
		[20, 4],
		[30, 0],
		[40, 0]
	]),
	range: 'mine',
	spoilers: false,
	all: false,
	types: {
		contract_colony_startup: plain('Colony Startup', 'diplomacy_contract', 1800),
		contract_raid_planet_small: plain('Raid Planet', 'military_contract', 1800),
		contract_eternal_chorus: plain('Eternal Chorus', 'science_contract_internal', null)
	},
	researched: new Set(),
	...o
});

const ids = (o: Partial<ContractContext>) =>
	contractRows(contracts, ctx(o)).map((r) => [r.id, r.why]);

describe('contractRows', () => {
	describe('nomad', () => {
		const n = { me: 1, nomadic: true };
		it('sees its own and the offers of issuers it talks to', () => {
			expect(ids(n)).toEqual([
				[6, 'mine'],
				[3, 'mine'],
				[1, 'offered']
			]);
		});
		it('spoiler: the offers of issuers it does not talk to', () => {
			expect(ids({ ...n, spoilers: true })).toEqual([
				[6, 'mine'],
				[3, 'mine'],
				[1, 'offered'],
				[2, 'spoiler'],
				[5, 'spoiler']
			]);
		});
		it('an offer whose offer techs we lack is a spoiler, as the game does not offer it', () => {
			const types = {
				...ctx({}).types,
				contract_colony_startup: {
					...plain('Colony Startup', 'diplomacy_contract', 1800),
					offerTechs: [['tech_a', 'tech_b']]
				}
			};
			const why = (researched: string[]) =>
				contractRows(contracts, ctx({ ...n, types, researched: new Set(researched) })).find(
					(r) => r.id === 1
				);
			expect(why([])).toBeUndefined();
			expect(
				contractRows(contracts, ctx({ ...n, types, spoilers: true })).find((r) => r.id === 1)
			).toMatchObject({ why: 'spoiler', unoffered: [['tech_a', 'tech_b']] });
			expect(why(['tech_b'])).toMatchObject({ why: 'offered', unoffered: [] });
		});
		it('cheat: everything, other operators too', () => {
			expect(ids({ ...n, all: true }).map(([id]) => id)).toEqual([6, 3, 1, 2, 5, 4]);
		});
	});
	describe('settled', () => {
		it('sees the contracts it issued', () => {
			expect(ids({})).toEqual([[5, 'mine']]);
		});
		it('spoiler: others’ contracts within the range beyond the border', () => {
			expect(ids({ spoilers: true })).toEqual([
				[5, 'mine'],
				[4, 'spoiler']
			]);
			expect(ids({ spoilers: true, range: '1' }).map(([id]) => id)).toEqual([5, 6, 1, 3, 4]);
			expect(ids({ spoilers: true, range: 'all' })).toHaveLength(6);
		});
		it('cheat: everything', () => {
			expect(ids({ all: true })).toHaveLength(6);
		});
	});
	it('names, kinds and categories from the data DB; a mod’s contract by its key', () => {
		const rows = contractRows(
			[...contracts, c({ id: 7, issuer: 0, key: 'ahw_contract_repair_gate' })],
			ctx({})
		);
		expect(rows.map((r) => [r.name, r.kind, r.internal])).toEqual([
			['Raid Planet', 'military', false],
			['ahw_contract_repair_gate', 'other', false]
		]);
		const all = contractRows(contracts, ctx({ all: true }));
		expect(all.find((r) => r.id === 6)).toMatchObject({ kind: 'science', internal: true });
	});
});

describe('helpers', () => {
	it('kindOf', () => {
		expect(kindOf('crew_resource_contract_special')).toBe('resource');
		expect(kindOf('heirs_military_contract_special')).toBe('military');
		expect(kindOf('fleet')).toBe('other');
		expect(kindOf(null)).toBe('other');
	});
	it('inRange', () => {
		expect(inRange(0, 'mine')).toBe(true);
		expect(inRange(1, 'mine')).toBe(false);
		expect(inRange(3, '3')).toBe(true);
		expect(inRange(null, '10')).toBe(false);
		expect(inRange(null, 'all')).toBe(true);
	});
	it('parseContractView', () => {
		expect(parseContractView({ range: '4' })).toEqual({ range: '4' });
		expect(parseContractView({ range: 'x' })).toEqual({ range: 'mine' });
		expect(parseContractView(null)).toEqual({ range: 'mine' });
	});
	it('contractSystems groups by system', () => {
		const rows = contractRows(contracts, ctx({ all: true }));
		const at10 = contractSystems(rows).find((s) => s.systemId === 10);
		expect(at10?.rows.map((r) => r.id)).toEqual([6, 1, 3]); // all cheats here: by days left
		expect(at10?.kinds).toEqual(['science', 'diplomacy']);
	});
});

describe('contractLine', () => {
	const rows = contractRows(contracts, ctx({ me: 1, nomadic: true, all: true }));
	const line = (id: number) => contractLine(rows.find((r) => r.id === id)!);
	it('says who issued and who took it, and why it shows', () => {
		expect(line(1)).toBe('diplomacy contract by Vel');
		expect(line(4)).toBe('diplomacy contract by Vel, taken by Riggan · cheat');
		expect(line(6)).toBe('internal science contract of Korinth');
	});
});

// Colony Startup as the data DB of 2026-11-18 has it (4.5.x 02_contracts.txt)
const STARTUP: ContractType = {
	...plain('Colony Startup', 'diplomacy_contract', 1800),
	detailed: true,
	description: 'Help {issuer} get this colony in {system} running.',
	steps: 1,
	reward: {
		scaled: [{ trade: 750, resource: 'society_research', amount: 150 }],
		cruise: null,
		fixed: { influence: 50 },
		trust: 5,
		opinion: 50
	},
	failedOpinion: -125,
	operatorTechs: ['tech_x'],
	projects: [
		{
			key: 'CONTRACT_COLONY_STARTUP_PROJECT',
			name: 'Colony Startup',
			days: 180,
			cost: null,
			requirements: { carries_colony: 1 },
			arkshipBranches: true
		}
	],
	location: true
};

const ark = (o: Partial<Arkship>): Arkship => ({
	shipId: 0,
	colonyId: 0,
	name: 'Selborne',
	size: 'military_arkship_tier_1',
	tier: 1,
	planetSize: 9,
	systemId: 1,
	capital: true,
	cargo: [],
	...o
});

describe('aboardOf', () => {
	// as in Roaming Cybergang 2225.08.21: two arkships in the pickup system, Farleigh took them
	const arks = [
		ark({}),
		ark({
			name: 'Farleigh',
			capital: false,
			cargo: [{ flag: 'carrying_delegates', since: '2225.08.21' }]
		})
	];
	const row = (o: Partial<Contract>) =>
		contractRows(
			[c({ id: 1, key: 'contract_diplomatic_support', ...o })],
			ctx({ me: 1, nomadic: true })
		)[0];
	const mine = { operator: 1, operatorName: 'Us', state: 'active' as const };

	it('names the arkship whose fleet carries the contract’s flag', () => {
		expect(aboardOf(row(mine), arks)).toEqual({
			name: 'Farleigh',
			who: 'the delegates',
			since: '2225.08.21'
		});
	});

	it('says nothing before the pickup, for another contract, or one not ours', () => {
		expect(aboardOf(row(mine), [ark({})])).toBeNull();
		expect(aboardOf(row({ ...mine, key: 'contract_prisoner_disposal' }), arks)).toBeNull();
		expect(aboardOf(row({}), arks)).toBeNull(); // an offer
	});
});

describe('contractDetail', () => {
	// lanes 1-2-3-10, and 4 off on its own
	const lanes = graph(
		[
			[1, 2],
			[2, 3],
			[3, 10]
		],
		[]
	);
	const row = contractRows([c({ id: 1 })], ctx({ me: 1, nomadic: true }))[0];
	const dctx = (o: Partial<DetailContext> = {}): DetailContext => ({
		completed: 0,
		researched: new Set(),
		arkshipStations: [],
		arkships: [
			ark({}),
			ark({ name: 'Arden', size: 'science_arkship_tier_2', systemId: 3, capital: false }),
			ark({ name: 'Lost', systemId: 4, capital: false })
		],
		ships: [
			{ name: 'Probe', kind: 'science ship', systemId: 1 },
			{ name: 'Lens', kind: 'science ship', systemId: 2 },
			{ name: 'Guard', kind: 'military fleet', systemId: 10 }
		],
		lanes,
		values: { society_research: 1, influence: 1, trade: 1 },
		systemName: 'Ulmar',
		techName: (k) => `T:${k}`,
		...o
	});

	it('says what to do, what it pays and which arkship is nearest', () => {
		const d = contractDetail(row, STARTUP, dctx());
		expect(d.description).toBe('Help Vel get this colony in Ulmar running.');
		expect(d.reward).toEqual([
			{ resource: 'trade', amount: 750, scaled: true },
			{ resource: 'society_research', amount: 150, scaled: true },
			{ resource: 'influence', amount: 50, scaled: false }
		]);
		expect(d.trade).toBe(950);
		expect(d.projects[0].needs).toEqual(['an arkship']);
		expect(d.ships).toEqual(['arkship']);
		expect(d.needsArkship).toBe(true);
		expect(d.arkshipBranches).toBe(true);
		expect(d.missingTechs).toEqual(['T:tech_x']);
		expect(d.arkships.map((a) => [a.name, a.kind, a.jumps])).toEqual([
			['Arden', 'science', 1],
			['Selborne', 'military', 3],
			['Lost', 'military', null]
		]);
	});

	it('scales the trade and resource by completed contracts, not the fixed influence', () => {
		const d = contractDetail(row, STARTUP, dctx({ completed: 5, researched: new Set(['tech_x']) }));
		expect(d.bonus).toBe(1.5);
		expect(d.reward.map((l) => l.amount)).toEqual([1125, 225, 50]);
		expect(d.missingTechs).toEqual([]);
	});

	it('Scan Debris has no project and needs a science ship, no arkship', () => {
		const scan = { ...row, key: 'contract_scan_debris' };
		const d = contractDetail(scan, { ...STARTUP, projects: [] }, dctx());
		expect(d.ships).toEqual(['science ship']);
		expect(d.needsArkship).toBe(false);
		// the contract is at 10: Lens at 2 is two jumps off, the fleet there does not count
		expect(d.nearest).toEqual({ name: 'Lens', kind: 'science ship', jumps: 2 });
		expect(
			contractDetail(scan, { ...STARTUP, projects: [] }, dctx({ ships: [] })).nearest
		).toBeNull();
	});

	it('the nearest of every able kind: Build Waystation takes an arkship or a construction ship', () => {
		const way = { ...row, key: 'contract_build_waystation' };
		const d = contractDetail(
			way,
			{ ...STARTUP, projects: [] },
			dctx({ ships: [{ name: 'Builder', kind: 'construction ship', systemId: 10 }] })
		);
		expect(d.nearest).toEqual({ name: 'Builder', kind: 'construction ship', jumps: 0 });
	});

	it('Stellar Ignition: the nearest arkship that has the Stellar Igniter, not the nearest one', () => {
		const ignite = { ...row, key: 'contract_stellar_ignition' };
		const ships = [
			ark({ shipId: 1, name: 'Near', systemId: 10 }),
			ark({ shipId: 2, name: 'Far', systemId: 1, capital: false })
		];
		const none = contractDetail(ignite, { ...STARTUP, projects: [] }, dctx({ arkships: ships }));
		expect(none.nearest).toBeNull();
		expect(none.acceptNeeds).toEqual(['an arkship with the Stellar Igniter']);
		const d = contractDetail(
			ignite,
			{ ...STARTUP, projects: [] },
			dctx({
				arkships: ships,
				arkshipStations: [{ ship: 2, modules: ['arkship_stellar_igniter'] }]
			})
		);
		expect(d.nearest).toEqual({ name: 'Far', kind: 'arkship', jumps: 3 });
		expect(d.acceptNeeds).toEqual([]);
		expect(d.arkships.map((a) => [a.name, a.fits])).toEqual([
			['Near', false],
			['Far', true]
		]);
	});

	it('an older data DB: no details, the arkships still placed', () => {
		const d = contractDetail(row, plain('Colony Startup', 'diplomacy_contract', 1800), dctx());
		expect(d.detailed).toBe(false);
		expect(d.reward).toEqual([]);
		expect(d.trade).toBeNull();
		expect(d.arkships[0].jumps).toBe(1);
	});

	it('a second scaled reward is the partial success', () => {
		const raid: ContractType = {
			...STARTUP,
			reward: {
				scaled: [
					{ trade: 12500, resource: 'alloys', amount: 2500 },
					{ trade: 8250, resource: 'alloys', amount: 1650 }
				],
				cruise: null,
				fixed: {},
				trust: 15,
				opinion: 150
			}
		};
		const d = contractDetail(row, raid, dctx());
		expect(d.partial.map((l) => l.amount)).toEqual([8250, 1650]);
	});
});

describe('branchLine', () => {
	it('names what the nearest arkship gives the issuer, and that our reward does not change', () => {
		expect(
			branchLine([{ name: 'Selborne', kind: 'military', capital: true, fits: true, jumps: 3 }])
		).toBe(
			"The issuer's colony gets a bonus by the type of arkship that does it — your reward is the same. Selborne (military): +1 alloys per colonist job."
		);
		expect(branchLine([])).not.toContain('(');
	});
});

describe('contractBonus / arkshipKind', () => {
	it('+10 % per contract completed, 1 to 50', () => {
		expect(contractBonus(null)).toBe(1);
		expect(contractBonus(0)).toBe(1);
		expect(contractBonus(12)).toBeCloseTo(2.2);
		expect(contractBonus(1000)).toBe(50);
	});
	it('the type from the size', () => {
		expect(arkshipKind('military_arkship_champions_forge')).toBe('military');
		expect(arkshipKind('science_arkship_tier_3')).toBe('science');
		expect(arkshipKind('civilian_arkship_tier_1')).toBe('civilian');
	});
});

describe('remoteOf', () => {
	const research: ContractProject = {
		key: 'P',
		name: 'P',
		days: null,
		cost: 750,
		requirements: {},
		arkshipBranches: false
	};
	const ship = { ...research, days: 30, cost: null, requirements: { carries_colony: 1 } };
	const type = (location: boolean | null, projects: ContractProject[]): ContractType => ({
		...plain('x', 'resource_contract', 100),
		detailed: true,
		location,
		projects
	});
	it('remote: research projects only (the onboard ones), no system, or no trip asked', () => {
		expect(remoteOf('contract_onboard_minerals_resource', type(true, [research]))).toBe(true);
		expect(remoteOf('contract_onboard_physics_research', type(false, [research]))).toBe(true);
		expect(remoteOf('contract_join_war', type(true, []))).toBe(true);
	});
	it('at its system: a ship project, or a system and no project (harvest, pest control)', () => {
		expect(remoteOf('contract_colony_startup', type(true, [ship]))).toBe(false);
		expect(remoteOf('contract_harvest_energy', type(true, []))).toBe(false);
		expect(remoteOf('contract_x', type(true, [research, ship]))).toBe(false);
	});
	it('unknown with a data DB before the location column', () => {
		expect(remoteOf('contract_harvest_energy', type(null, []))).toBe(null);
		expect(remoteOf('contract_harvest_energy', undefined)).toBe(null);
	});
});

describe('shipsOf', () => {
	const p = (requirements: Record<string, unknown>) =>
		({ requirements }) as unknown as ContractProject;
	it('names the ships of a project-less contract from the table', () => {
		expect(shipsOf('contract_build_waystation', [])).toEqual(['construction ship', 'arkship']);
		expect(shipsOf('contract_harvest_minerals', [])).toEqual(['construction ship', 'arkship']);
	});
	it('reads the projects’ requirements, each ship once, a leader not counted', () => {
		expect(
			shipsOf('contract_x', [
				p({ carries_colony: 1 }),
				p({ carries_colony: 1, shipclass_science_ship: 1, leader: 'scientist' })
			])
		).toEqual(['arkship', 'science ship']);
	});
	it('knows nothing of a mod’s contract without projects', () => {
		expect(shipsOf('ahw_contract_repair_gate', [])).toEqual([]);
	});
});

describe('arkshipNeed', () => {
	const a = (shipId: number, size: string, tier: number) => ({ shipId, size, tier }) as Arkship;
	const able = (key: string, ships: Arkship[], stations: ArkshipStation[] = []) =>
		arkshipNeed(key, ships, stations)?.able;
	it('Deep Scan: a science arkship of tier 2+, or one with a sensor module', () => {
		const ships = [
			a(1, 'science_arkship_tier_2', 2),
			a(2, 'science_arkship_tier_1', 1),
			a(3, 'military_arkship_tier_1', 1)
		];
		expect(able('contract_deep_scan', ships)).toEqual([1]);
		// the module counts on its own arkship only
		expect(
			able('contract_deep_scan', ships, [{ ship: 3, modules: ['arkship_system_scanner'] }])
		).toEqual([1, 3]);
	});
	it('Stellar Ignition: only the arkship with the Stellar Igniter', () => {
		const ships = [a(1, 'science_arkship_tier_3', 3), a(2, 'civilian_arkship_tier_2', 2)];
		expect(able('contract_stellar_ignition', ships)).toEqual([]);
		expect(
			able('contract_stellar_ignition', ships, [
				{ ship: 1, modules: ['arkship_sensor_array'] },
				{ ship: 2, modules: ['arkship_stellar_igniter'] }
			])
		).toEqual([2]);
	});
	it('any arkship will do for the others', () => {
		expect(arkshipNeed('contract_scan_debris', [], [])).toBeNull();
	});
});
