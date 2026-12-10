import { describe, expect, it } from 'vitest';
import {
	contactDone,
	DEFAULT_MAP_OWN,
	digSiteDone,
	firstSeen,
	fleetIntelSnapshots,
	mapFleetGroup,
	mapMarkers,
	colonySystems,
	mapOwnFromShips,
	ownOnMap,
	parseMapFilter,
	parseMapOwn,
	tracked
} from './mapLayers.ts';
import type { GalaxySystem, Snapshot } from './types.ts';

const sys = (id: number, s: Partial<GalaxySystem> = {}): GalaxySystem => ({
	id,
	name: `S${id}`,
	x: 0,
	y: 0,
	star: 'sc_g',
	lanes: [],
	visited: true,
	owned: false,
	ownerId: null,
	bodies: [],
	megastructures: [],
	bypasses: [],
	...s
});
const none = {
	contacts: [],
	anomalies: [],
	digSites: [],
	projects: [],
	anomalyNames: {},
	seen: []
};

describe('mapMarkers', () => {
	it('sorts structures into gateways, megastructures and ruins', () => {
		// 2207.03.10: Durabbius has a ruined gateway, listed both as megastructure and bypass
		const galaxy = [
			sys(1, { megastructures: ['gateway_ruined'], bypasses: ['gateway'] }),
			sys(2, { megastructures: ['dyson_sphere_permanently_ruined', 'think_tank_4'] }),
			sys(3, { bypasses: ['wormhole'] })
		];
		expect(mapMarkers({ ...none, galaxy }).map((m) => [m.layer, m.systemId, m.label])).toEqual([
			['gateways', 1, 'gateway (ruined)'],
			['ruins', 2, 'dyson sphere (beyond repair)'],
			['megastructures', 2, 'think tank 4'],
			['wormholes', 3, 'wormhole']
		]);
	});

	it("marks Wanderlust's targets where we have been, or every one with the spoiler", () => {
		const progress = {
			categories: [{ key: 'enclave', seen: 1, count: 13, done: false }],
			visits: [{ systemId: 1, system: 'S1', date: '2205.02.11', categories: ['enclave'] }],
			complete: false
		};
		const galaxy = [
			sys(1, { wanderlust: ['enclave'] }),
			sys(2, { wanderlust: ['marauder', 'space_ecology'] }),
			sys(3, { wanderlust: ['precursor'], visited: false }), // not been there: a spoiler
			sys(4)
		];
		const marks = (all: boolean) =>
			mapMarkers({ ...none, galaxy, wanderlust: { progress, all } }).map((m) => [
				m.systemId,
				m.label,
				m.progress
			]);
		expect(marks(false)).toEqual([
			[1, 'Enclave Systems', 'counted 2205.02.11'],
			[2, 'Marauder Systems, Space Ecology', 'not yet by an arkship']
		]);
		expect(marks(true).map(([id]) => id)).toEqual([1, 2, 3]);
		expect(mapMarkers({ ...none, galaxy, wanderlust: null })).toEqual([]); // without the perk
	});

	it('marks a Wanderlust target as not needed once its category has its count', () => {
		const progress = {
			categories: [
				{ key: 'enclave', seen: 29, count: 20, done: false },
				{ key: 'marauder', seen: 1, count: 5, done: false }
			],
			visits: [{ systemId: 1, system: 'S1', date: '2205.02.11', categories: ['enclave'] }],
			complete: false
		};
		const galaxy = [
			sys(1, { wanderlust: ['enclave'] }), // counted: done, not needless
			sys(2, { wanderlust: ['enclave'] }),
			sys(3, { wanderlust: ['marauder'] }),
			sys(4, { wanderlust: ['enclave', 'marauder'] }) // counts for the enclave only
		];
		expect(
			mapMarkers({ ...none, galaxy, wanderlust: { progress, all: false } }).map((m) => [
				m.systemId,
				m.done,
				m.needless ?? false
			])
		).toEqual([
			[1, true, false],
			[2, false, true],
			[3, false, false],
			[4, false, true]
		]);
	});

	it('marks a counted Wanderlust target whose flag is cleared as paying unity again', () => {
		const progress = {
			categories: [{ key: 'galactic_landmark', seen: 26, count: 20, done: true }],
			visits: [
				{ systemId: 1, system: 'S1', date: '2271.07.23', categories: [], cleared: true },
				{ systemId: 2, system: 'S2', date: '2279.03.01', categories: [] }
			],
			complete: false
		};
		const galaxy = [
			sys(1, { wanderlust: ['galactic_landmark'] }),
			sys(2, { wanderlust: ['galactic_landmark'] })
		];
		expect(
			mapMarkers({ ...none, galaxy, wanderlust: { progress, all: false } }).map((m) => [
				m.systemId,
				m.done,
				m.again ?? false,
				m.progress
			])
		).toEqual([
			[1, false, true, 'counted 2271.07.23; its flag cleared since: entering again pays unity'],
			[2, true, false, 'counted 2279.03.01']
		]);
	});

	it('leaves out what lies outside the systems shown', () => {
		const anomalies = [{ planetId: 1, planet: 'P', systemId: 9, category: 'x' }];
		expect(mapMarkers({ ...none, galaxy: [sys(1)], anomalies })).toEqual([]);
	});

	it('tells whether a contact or dig site is worked on, and how far it is', () => {
		const contacts = [
			{
				id: 1,
				countryId: 7,
				name: 'Helvan Assembly',
				systemId: 1,
				leaderId: 4,
				leaderName: 'Envoy',
				date: '2207.01.01',
				daysLeft: 41.5,
				difficulty: 4,
				clues: 3,
				stage: 'first_contact_stage_2',
				status: 'in_progress'
			}
		];
		const [m] = mapMarkers({ ...none, galaxy: [sys(1)], contacts });
		expect([m.ongoing, m.progress]).toEqual([true, 'stage 3, 3 clues, 42 days left']);
	});
});

describe('first seen', () => {
	const snap = (date: string, s: Partial<Snapshot>) => ({ date, ...s }) as Snapshot;
	const anomaly = (planetId: number, category = 'cat') => ({
		planetId,
		planet: `P${planetId}`,
		systemId: 1,
		category
	});
	const dig = (id: number) => ({
		id,
		type: 'site',
		planetId: 9,
		systemId: 1,
		clues: 0,
		difficulty: 4,
		daysLeft: null,
		excavating: false
	});
	const known = (...ids: number[]) =>
		ids.map((id) => ({ id, name: `S${id}`, x: 0, y: 0, owned: false, capital: false, lanes: [] }));
	const history = [
		snap('2205.01.01', {}), // an older reader: none of the fields
		snap('2205.02.01', { anomalies: [anomaly(1)], digSites: [], knownSystems: known(1) }),
		snap('2205.03.01', {
			anomalies: [anomaly(1), anomaly(2)],
			digSites: [dig(7)],
			knownSystems: known(1, 3)
		})
	];

	it('dates each thing by the first save showing it, "by" what the first reading already had', () => {
		const f = firstSeen(history);
		expect(f.anomalies.get('1:cat')).toEqual({ date: '2205.02.01', by: true });
		expect(f.anomalies.get('2:cat')).toEqual({ date: '2205.03.01', by: false });
		// the field's first reading was empty: a site in the next one was found then
		expect(f.digSites.get(7)).toEqual({ date: '2205.03.01', by: false });
		expect(f.systems.get(3)).toEqual({ date: '2205.03.01', by: false });
	});

	it('puts difficulty and the sighting on the markers; a bypass dated by its system’s first visit', () => {
		const m = mapMarkers({
			...none,
			galaxy: [sys(1), sys(3, { bypasses: ['wormhole'] })],
			anomalies: [anomaly(2)],
			digSites: [dig(7)],
			contacts: [
				{
					id: 1,
					countryId: 5,
					name: 'Them',
					systemId: 1,
					leaderId: null,
					leaderName: null,
					date: '2204.11.20',
					daysLeft: null,
					difficulty: 3,
					clues: 0,
					stage: 'x',
					status: 'in_progress'
				}
			],
			firstSeen: firstSeen(history),
			anomalyLevels: { cat: 2 }
		});
		expect(m.map((x) => [x.layer, x.difficulty ?? null, x.seen?.date ?? null])).toEqual([
			['contacts', 3, '2204.11.20'],
			['anomalies', 2, '2205.03.01'],
			['digSites', 4, '2205.03.01'],
			['wormholes', null, '2205.03.01']
		]);
	});
});

describe('found and done', () => {
	const contact = (id: number, countryId: number, status: string) => ({
		id,
		countryId,
		name: `C${id}`,
		systemId: 1,
		leaderId: null,
		leaderName: null,
		date: '2204.01.01',
		daysLeft: null,
		difficulty: 2,
		clues: 0,
		stage: 'x',
		status
	});

	it('tracks what the saves list: gone or done from the first save showing it, open again if back', () => {
		const t = tracked(
			[
				{ date: '2205.01.01', list: null }, // an older reader: tells nothing
				{
					date: '2205.02.01',
					list: [
						{ k: 1, s: 'open' },
						{ k: 2, s: 'open' }
					]
				},
				{
					date: '2205.03.01',
					list: [
						{ k: 2, s: 'done' },
						{ k: 3, s: 'open' }
					]
				},
				{
					date: '2205.04.01',
					list: [
						{ k: 2, s: 'done' },
						{ k: 3, s: 'open' }
					]
				},
				{ date: '2205.05.01', list: null },
				{
					date: '2205.06.01',
					list: [
						{ k: 2, s: 'done' },
						{ k: 4, s: 'open' }
					]
				}
			],
			(x) => x.k,
			(x) => x.s === 'done'
		);
		expect(t.map((x) => [x.k, x.doneAt])).toEqual([
			[1, '2205.03.01'], // gone: resolved
			[2, '2205.03.01'], // listed done, dated by the first save so
			[3, '2205.06.01'],
			[4, null]
		]);
		// a reload's branch can bring a thing back
		const back = tracked(
			[
				{ date: 'a', list: [{ k: 1 }] },
				{ date: 'b', list: [] },
				{ date: 'c', list: [{ k: 1 }] }
			],
			(x) => x.k
		);
		expect(back[0].doneAt).toBeNull();
	});

	it('moves resolved anomalies, finished contacts and their stations, and counted targets to done', () => {
		const m = mapMarkers({
			...none,
			galaxy: [sys(1, { wanderlust: ['enclave'] }), sys(2)],
			contacts: [
				{ ...contact(1, 5, 'finished'), doneAt: '2205.03.01' },
				{ ...contact(2, 6, 'aborted'), doneAt: null },
				contact(3, 7, 'in_progress')
			],
			seen: [
				{ systemId: 1, ownerId: 5, shipset: 'mammalian_01', first: 'x', last: 'x' },
				{ systemId: 2, ownerId: 6, shipset: 'avian_01', first: 'x', last: 'x' }, // aborted: still unnamed
				{ systemId: 2, ownerId: 9, shipset: null, first: 'x', last: 'x' }
			],
			anomalies: [
				{ planetId: 1, planet: 'P1', systemId: 1, category: 'a', doneAt: '2205.04.01' },
				{ planetId: 2, planet: 'P2', systemId: 1, category: 'a' }
			],
			digSites: [
				{
					id: 7,
					type: 'site',
					planetId: 9,
					systemId: 2,
					clues: 0,
					difficulty: 4,
					daysLeft: null,
					excavating: false,
					doneAt: '2205.05.01'
				}
			],
			projects: [{ id: 3, key: 'p', name: 'P', planetId: 1, systemId: 1, doneAt: null }],
			wanderlust: {
				progress: {
					categories: [],
					visits: [{ systemId: 1, system: 'S1', date: '2205.02.11', categories: ['enclave'] }],
					complete: false
				},
				all: false
			}
		});
		expect(m.map((x) => [x.layer, x.label, x.done, x.doneAt ?? null])).toEqual([
			['contacts', 'C1', true, '2205.03.01'],
			['contacts', 'C2', true, null],
			['contacts', 'C3', false, null],
			['stations', 'Mammalian station', true, '2205.03.01'],
			['stations', 'Avian station', false, null],
			['stations', 'unknown station', false, null],
			['anomalies', 'a', true, '2205.04.01'],
			['anomalies', 'a', false, null],
			['digSites', 'site', true, '2205.05.01'],
			['projects', 'P', false, null],
			['wanderlust', 'Enclave Systems', true, '2205.02.11']
		]);
		expect(m.find((x) => x.label === 'C1')?.progress).toBe('finished');
		expect(m.find((x) => x.layer === 'digSites')?.progress).toBe('excavated');
		expect(contactDone({ status: 'in_progress' })).toBe(false);
	});

	it('a dig site is done once its next chapter is past its last', () => {
		expect(digSiteDone(5, 4)).toBe(true); // Star Petal: index 4 of 4 stages
		expect(digSiteDone(4, 5)).toBe(false); // Space Shanty: 3 of 5 done, chapter 4 next
		expect(digSiteDone(4, 4)).toBe(false); // the last chapter still to dig
		expect(digSiteDone(5, null)).toBe(false); // stages unknown: open
		expect(digSiteDone(null, 4)).toBe(false); // before READER 58
	});

	it('an entry popup is done where its structure has a row; a ruin once its system is claimed', () => {
		// Acamar: the Abandoned Gateway popup and the ruined gateway; Bir: a guardian, nothing else
		const entry = (systemId: number, title: string) => ({
			systemId,
			system: `S${systemId}`,
			events: [{ id: 'x', title }],
			detail: 'on first entry'
		});
		const m = mapMarkers({
			...none,
			galaxy: [
				sys(1, { megastructures: ['gateway_ruined'] }),
				sys(2),
				sys(3, { megastructures: ['ring_world_ruined'] }),
				sys(4, { megastructures: ['ring_world_ruined'], ownerId: 8 }),
				sys(5, { megastructures: ['dyson_sphere_permanently_ruined'], owned: true })
			],
			entries: [entry(1, 'Abandoned Gateway'), entry(2, 'Crystalline Asteroids')]
		});
		expect(m.map((x) => [x.layer, x.systemId, x.done])).toEqual([
			['systemEvents', 1, true],
			['systemEvents', 2, false],
			['gateways', 1, false], // a gateway stays: it can be used
			['ruins', 3, false],
			['ruins', 4, true],
			['ruins', 5, true]
		]);
	});
});

describe('parseMapFilter', () => {
	it('keeps known layers only', () => {
		expect(parseMapFilter({ hidden: ['ruins', 'nonsense'] })).toEqual({
			hidden: ['ruins'],
			mode: 'empire'
		});
	});

	it('keeps a known map mode, else empire', () => {
		expect(parseMapFilter({ mode: 'opinion' }).mode).toBe('opinion');
		expect(parseMapFilter({ mode: 'weather' }).mode).toBe('empire');
	});
});

describe('fleetIntelSnapshots', () => {
	it('strips saved foreign-fleet intel from every page payload unless enabled', () => {
		const snapshot = { mapFleets: [{ fleetId: 1 }] } as unknown as Snapshot;
		expect(fleetIntelSnapshots([snapshot], false)[0].mapFleets).toBeNull();
		expect(fleetIntelSnapshots([snapshot], true)).toEqual([snapshot]);
	});
});

describe('mapFleetGroup', () => {
	const group = (ownerId: number | null, ownerType: string | null, kind = 'military') =>
		mapFleetGroup({ ownerId, ownerType, kind }, 0, [1], [2]);
	it('classifies owned ship classes and exclusive foreign ownership groups', () => {
		expect(group(0, 'default', 'constructor')).toBe('construction');
		expect(group(0, 'default', 'science_ship')).toBe('science');
		expect(group(0, 'default')).toBe('military');
		expect(group(0, 'default', 'military_special')).toBe('military');
		expect(group(0, 'default', 'colony_ship')).toBe('otherOwned');
		expect(group(1, 'default')).toBe('vassals');
		expect(group(2, 'default')).toBe('federation');
		expect(group(3, 'fallen_empire')).toBe('enemy');
		expect(group(4, 'enclave')).toBe('neutral');
		expect(group(5, null)).toBe('other');
		expect(group(null, null)).toBe('neutral');
	});
});

describe('parseMapOwn', () => {
	it('keeps booleans, migrates the former fleet switches, and defaults new filters off', () => {
		expect(parseMapOwn({ fleets: true, civilian: true })).toMatchObject({
			colonies: true,
			military: true,
			construction: true,
			science: true,
			otherOwned: true,
			enemy: false,
			battles: false
		});
		expect(parseMapOwn(null)).toEqual(DEFAULT_MAP_OWN);
	});
});

describe('mapOwnFromShips', () => {
	it("takes the old ship picker's choice", () => {
		expect(mapOwnFromShips('all')).toMatchObject({
			colonies: true,
			military: true,
			construction: true,
			science: true,
			otherOwned: true
		});
		expect(mapOwnFromShips('fleets')).toMatchObject({
			colonies: true,
			military: true,
			construction: false
		});
		expect(mapOwnFromShips('civilian')).toMatchObject({
			colonies: true,
			military: false,
			construction: true,
			science: true
		});
		expect(mapOwnFromShips('off')).toEqual(DEFAULT_MAP_OWN);
		expect(mapOwnFromShips(undefined)).toEqual(DEFAULT_MAP_OWN);
	});
});

describe('colonySystems', () => {
	const galaxy = [
		{ id: 1, bodies: [{ id: 10 }, { id: 11 }] },
		{ id: 2, bodies: [{ id: 20 }] },
		{ id: 3, bodies: null }
	] as unknown as GalaxySystem[];

	it("groups colonies by their planet's system", () => {
		expect(
			colonySystems(
				[
					{ planetId: 10, name: 'Earth' },
					{ planetId: 11, name: 'Mars' },
					{ planetId: 20, name: 'Kepler' }
				],
				galaxy
			)
		).toEqual([
			{ systemId: 1, names: ['Earth', 'Mars'] },
			{ systemId: 2, names: ['Kepler'] }
		]);
	});

	it('leaves out arkship colonies and planets the galaxy lacks', () => {
		expect(
			colonySystems(
				[
					{ planetId: -5, name: 'Ark' },
					{ planetId: 99, name: 'Far' }
				],
				galaxy
			)
		).toEqual([]);
		expect(colonySystems([{ planetId: 10, name: 'Earth' }], null)).toEqual([]);
	});
});

describe('ownOnMap', () => {
	const route = (systemId?: number) => ({ at: 'x', moving: false, stops: [], systemId });
	const snap = {
		situations: [{ type: 'situation_nomad_economy' }],
		stations: [
			{ systemId: 1, level: 'waystation_1' },
			{ systemId: 2, level: 'military_arkship_1' },
			{ systemId: null, level: 'waystation_2' }
		],
		orbitalStations: [{ systemId: 3, planetId: 9, deposits: [] }],
		fleets: [{ name: '1st Fleet', ships: 3, power: 10, route: route(4) }],
		civilianShips: [
			{ name: 'Ark', kind: 'constructor', size: 'nomads_constructor', route: route(5) },
			{ name: 'Old', kind: 'science_ship', route: route() }
		]
	} as unknown as Snapshot;

	it("gives a nomad's waystations, every station's system and the ships where they are", () => {
		const o = ownOnMap(snap);
		expect(o.nomad).toBe(true);
		expect(o.waystations).toEqual([1]);
		expect(o.stations).toEqual([1, 2, 3]);
		// a ship read before READER 38 has no system: left out
		expect(o.ships).toEqual([
			{ systemId: 4, kind: 'fleet', name: '1st Fleet' },
			{ systemId: 5, kind: 'civilian', name: 'Ark (Logistic Ship)' }
		]);
		expect(o.colonies).toEqual([]);
	});
});
