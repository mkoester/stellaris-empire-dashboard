import { addGameDays } from '#lib/series.ts';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { loadGameData } from './gamedata.ts';
import { flagDate } from './save/values.ts';
import {
	arkships,
	conditionVariablesOf,
	capitalSystem,
	ethics,
	list,
	storageMax,
	budgetSources,
	buildQueue,
	construction,
	orbitalStations,
	techKept,
	techQueued,
	intelOf,
	nomadCountries,
	traderEnclaveKind,
	countryIds,
	colonyGrowth,
	colonyJobs,
	colonyDistricts,
	displayName,
	NO_READING_DATA,
	withNames,
	speciesName,
	envoys,
	knownSystems,
	migration,
	migrationPartners,
	megaShipyards,
	stations,
	expansion,
	habitatSites,
	hops,
	logisticShips,
	mapFleets,
	militaryFleets,
	shipDesigns,
	sectorBySystem,
	sectors,
	speciesInfo,
	speciesByEmpire,
	slaveMarket,
	speciesRights,
	planetBudget,
	shipCounts,
	strata,
	countryModifiers,
	cooldowns,
	timedFlags,
	market,
	marketOrders,
	progress,
	readSave,
	playerCount,
	subjects,
	sumSources,
	galacticCommunity,
	ourFederation,
	factions,
	combats,
	toSnapshot,
	tradeDeals,
	contracts,
	wars,
	wanderlust,
	systemEntries,
	leaderPool,
	type RawSave
} from './save.ts';

const raw: RawSave = {
	date: '2210.03.01',
	tick: 3700,
	randomCount: 123,
	countryId: 0,
	empireName: 'Yastun Devourers',
	meta: { version: 'Cygnus v4.5.2', dlcs: ['Utopia'], mods: [] },
	councilPositions: {},
	countries: {},
	countryBlocks: {},
	federations: {},
	fleetOwner: {},
	firstContacts: {},
	situations: {},
	archSites: {},
	storms: {},
	focusCards: {},
	endGameStart: 150,
	galaxy: { technology: 1.25, traditions: 1 },
	// colony 7's governor, skill 2 (level 1 + bonus 1) as Peshnab's at 2203.02.01
	leaders: { '5': { level: 1, bonus_skill_level: 1 } },
	monthlyTrades: undefined,
	market: undefined,
	popJobs: {},
	popGroups: {},
	slaveMarket: undefined,
	fleets: {},
	ships: {},
	shipDesigns: {},
	automationResources: undefined,
	systems: {},
	sectors: {},
	speciesDb: {},
	wars: {},
	tradeDeals: {},
	missions: {},
	contractIds: undefined,
	playerPortals: [],
	agreements: {},
	loyalty: {},
	rivalsOfUs: [],
	galcom: undefined,
	resolutions: {},
	popFactions: {},
	patronRelations: {},
	exhibits: {},
	astralRifts: {},
	ideologies: {},
	playerEvents: [],
	lastEventId: null,
	eventHistory: [],
	tenets: {},
	aiIntel: [],
	traderEnclaves: [],
	starbases: {},
	megastructures: {},
	bypasses: {},
	naturalWormholes: {},
	globalFlags: {},
	players: 1,
	countryNames: {},
	// as in the 2201.06.01 save: a city district with a filled Government Zone and an empty one
	districtsDb: {
		'1': { type: 'district_city', level: 3, zones: [0, 1] },
		'2': { type: 'district_generator', level: 2, zones: 4294967295 },
		'3': { type: 'district_mining', level: 0 },
		'4': { type: 'district_farming', level: 1 }
	},
	zones: {
		'0': { type: 'zone_default', buildings: [0, 2] },
		'1': { type: 'zone_research_unity' }
	},
	zoneSlots: {},
	buildings: {
		'0': { type: 'building_capital', position: 0 },
		'2': { type: 'building_holo_theatres' }
	},
	country: {
		num_sapient_pops: 5000,
		empire_size: 50,
		starbase_capacity: 5,
		starbase_capacity_used: 1,
		used_naval_capacity: 15,
		controlled_colonies: [7, 9],
		modules: { standard_economy_module: { resources: { energy: 1200, minerals: 300 } } },
		budget: {
			current_month: {
				income: { planet_jobs: { energy: 10, food: 2 }, trade_policy: { energy: 5 } },
				expenses: { ships: { energy: 4, alloys: 1 } },
				balance: { planet_jobs: { energy: 6 } },
				// automatic market trades, as in the 2200.04.01 save (game top bar: energy +38 = 118 − 80)
				trade_income: { monthly_trades: { minerals: 42 } },
				trade_expenses: { monthly_trades: { energy: 80 } },
				trade_balance: { monthly_trades: { energy: -80, minerals: 42 } }
			}
		}
	},
	colonies: {
		'7': {
			num_sapient_pops: 4800,
			employable_pops: 4800,
			civilian: 1500,
			stability: 75.2,
			districts: [1, 2, 3],
			final_designation: 'col_capital',
			ascension_tier: 1,
			governor: 5
		},
		'9': { num_sapient_pops: 200, districts: 4 }
	},
	planets: {
		'21': { colony: 7, owner: 0, build_queue: 2, name: { key: 'SPEC_Dar-Hesh_planet' } },
		'22': { owner: 0 },
		'23': 'none'
	},
	// Shapes as in a 4.5.2 save (2200.04.01, AI empires' queues).
	construction: {
		queue_mgr: { queues: { '2': { owner: 0, type: 'planet', items: [5, 4] }, '3': { owner: 0 } } },
		item_mgr: {
			items: {
				'4': {
					queue: 2,
					progress: 90,
					progress_needed: 120,
					buildable_clear_deposit_blocker: { deposit: 443, planet: 21 }
				},
				'5': {
					queue: 2,
					progress: 83,
					progress_needed: 600,
					buildable_district: { district: 'district_city', planet: 21 }
				}
			}
		}
	},
	deposits: { '443': { type: 'd_decrepit_dwellings' } }
};

describe('playerCount', () => {
	it('counts the players, whatever their names', () => {
		expect(playerCount([{ name: 'unknown', country: 0 }])).toBe(1);
		expect(playerCount({ name: 'unknown', country: 0 })).toBe(1);
		expect(playerCount(undefined)).toBe(0);
		// UNE 6 (native Linux build, single player, 2026-11-12): the account, one player
		expect(playerCount([{ name: 'MirkoMachine', country: 0 }])).toBe(1);
		expect(
			playerCount([
				{ name: 'unknown', country: 0 },
				{ name: 'MirkoMachine', country: 0 }
			])
		).toBe(2);
	});
});

describe('toSnapshot', () => {
	const s = toSnapshot(raw, 'camp', NO_READING_DATA);

	it('takes identity from date, tick and RNG counter', () => {
		expect(s).toMatchObject({ campaign: 'camp', date: '2210.03.01', fingerprint: '3700:123' });
	});

	it('dates the end game from the galaxy setting, and leaves it unknown when absent', () => {
		expect(s.endGameYear).toBe(2350);
		expect(
			toSnapshot({ ...raw, endGameStart: null }, 'camp', NO_READING_DATA).endGameYear
		).toBeNull();
	});

	it('reads stockpile and sums budget sources per resource', () => {
		expect(s.stockpile).toEqual({ energy: 1200, minerals: 300 });
		expect(s.income).toEqual({ energy: 15, food: 2, minerals: 42 });
		expect(s.expenses).toEqual({ energy: 84, alloys: 1 });
		expect(s.balance).toEqual({ energy: -74, minerals: 42 });
		expect(s.pops).toBe(5000);
	});

	it('reads the top-bar counters', () => {
		expect(s).toMatchObject({ empireSize: 50, starbases: { used: 1, capacity: 5 }, navalUsed: 15 });
		expect(s.navalMax).toBeNull(); // without companion mod 0.6.0
	});

	it('reads the Edict Fund companion mod 0.14.0 exports (sdash_ef_add, sdash_ef_mult)', () => {
		expect(s.edictFund).toBeNull();
		const withMod = { ...raw, country: { ...raw.country, variables: { sdash_ef_add: 65 } } };
		expect(toSnapshot(withMod, 'camp', NO_READING_DATA).edictFund).toEqual({ add: 65, mult: 0 });
	});

	it('reads the naval capacity companion mod 0.6.0 exports (sdash_nc)', () => {
		const withMod = { ...raw, country: { ...raw.country, variables: { sdash_nc: 40 } } };
		expect(toSnapshot(withMod, 'camp', NO_READING_DATA).navalMax).toBe(40);
	});

	it('reads the stability companion mod 0.8.0 exports on each colony (sdash_stab_*)', () => {
		const id = Object.keys(raw.colonies)[0];
		const withMod = {
			...raw,
			colonies: {
				...raw.colonies,
				[id]: { ...raw.colonies[id], variables: { sdash_stab_add: 32.6, sdash_stab_mult: 0.1 } }
			}
		};
		const c = toSnapshot(withMod, 'camp', NO_READING_DATA).colonies.find(
			(x) => x.stabilityAdd != null
		);
		expect(c).toMatchObject({ stabilityAdd: 32.6, stabilityMult: 0.1 });
	});

	it('lists controlled colonies, joined to their planet when there is one', () => {
		expect(s.colonies).toEqual([
			{
				planetId: 21,
				name: 'Dar-Hesh',
				designation: 'col_capital',
				colonizing: false,
				growth: null,
				pops: 4800,
				employed: 3300,
				civilians: 1500,
				stability: 75.2,
				freeHousing: 0,
				housing: null,
				housingUsed: null,
				freeAmenities: 0,
				amenities: null,
				amenitiesUsage: null,
				crime: null,
				stabilityAdd: null, // without companion mod 0.8.0
				stabilityMult: null,
				ascensionTier: 1,
				governorSkill: 2,
				planetClass: '',
				planetSize: 0,
				deposits: [],
				planet: { deposits: [], modifiers: [] },
				timedFlags: [],
				flags: [],
				districts: 5,
				districtList: [
					{
						type: 'district_city',
						built: 3,
						zones: [
							{ type: 'zone_default', buildings: ['building_capital', 'building_holo_theatres'] },
							{ type: 'zone_research_unity', buildings: [] }
						]
					},
					{ type: 'district_generator', built: 2, zones: [] },
					{ type: 'district_mining', built: 0, zones: [] }
				],
				buildQueue: [
					{ kind: 'district', name: 'district_city', progress: 83, needed: 600 },
					{ kind: 'clear_deposit_blocker', name: 'd_decrepit_dwellings', progress: 90, needed: 120 }
				],
				buildSlots: 1,
				jobs: [],
				openJobs: 0,
				strata: [],
				happiness: null,
				approval: null,
				habitability: null,
				speciesHabitability: {},
				speciesPops: {},
				sector: null,
				automation: { enabled: false, settings: [] },
				produces: {},
				upkeep: {}
			},
			expect.objectContaining({ planetId: -1, name: 'colony 9', districts: 1, buildQueue: [] })
		]);
	});
});

describe('buildQueue', () => {
	it('is empty for a queue without items or an unknown queue', () => {
		expect(buildQueue(raw, 3)).toEqual([]);
		expect(buildQueue(raw, 99)).toEqual([]);
	});
});

describe('progress', () => {
	// Shapes as in the 2200.04.01 save of the UNE 3 campaign.
	const country = {
		tech_status: {
			physics_queue: [{ progress: 42.79314, technology: 'tech_physics_1', date: '2200.01.01' }],
			society_queue: [{ progress: 56.56, technology: 'tech_planetary_unification' }],
			technology: ['tech_corvettes', 'tech_starbase_1'],
			level: [1, 1]
		},
		government: { council_agenda: 'agenda_unlock_slot', council_agenda_progress: 126 },
		next_election: '2210.01.01'
	};

	it('reads current research, agenda, election and the galaxy cost settings', () => {
		const galaxy = {
			...raw.galaxy,
			difficulty: 'admiral',
			technology_difficulty_scale: 'scaling_normal'
		};
		expect(progress({ country, galaxy })).toEqual({
			research: [
				{ area: 'physics', tech: 'tech_physics_1', progress: 42.79314 },
				{ area: 'society', tech: 'tech_planetary_unification', progress: 56.56 }
			],
			researched: ['tech_corvettes', 'tech_starbase_1'],
			agenda: { key: 'agenda_unlock_slot', progress: 126 },
			traditionsTaken: 0,
			nextElection: '2210.01.01',
			costSettings: {
				technology: 1.25,
				traditions: 1,
				difficulty: 'admiral',
				techDifficultyScale: 'scaling_normal'
			}
		});
	});

	it('has no agenda and default sliders when the save has none', () => {
		expect(progress({ country: {}, galaxy: undefined })).toMatchObject({
			research: [],
			agenda: null,
			nextElection: null,
			costSettings: { technology: 1, traditions: 1 }
		});
	});
});

describe('marketOrders', () => {
	it("lists the country's standing orders", () => {
		const trades = [
			{ trade_data: { trade_type: 'market_sell', resource: 'energy', country: 0 }, amount: 80 },
			{ trade_data: { trade_type: 'market_buy', resource: 'minerals', country: 0 }, amount: 42 },
			{ trade_data: { trade_type: 'market_buy', resource: 'food', country: 5 }, amount: 10 }
		];
		expect(marketOrders(trades, 0)).toEqual([
			{ kind: 'sell', resource: 'energy', amount: 80 },
			{ kind: 'buy', resource: 'minerals', amount: 42 }
		]);
		expect(marketOrders(undefined, 0)).toEqual([]);
	});
});

describe('countryModifiers', () => {
	it('dates the timed ones, −1 is permanent (shape of the 4.0.1 save at 2312)', () => {
		const country = {
			timed_modifier: {
				items: [
					{ modifier: 'galactic_market_founder', days: -1 },
					{ modifier: 'celebrate_diversity', days: 3535 }
				]
			}
		};
		expect(countryModifiers({ country, date: '2312.01.01' })).toEqual([
			{ key: 'galactic_market_founder', until: null },
			{ key: 'celebrate_diversity', until: '2321.10.26' }
		]);
		expect(
			countryModifiers({
				country: { timed_modifier: { items: { modifier: 'x', days: -1 } } },
				date: '2200.01.01'
			})
		).toEqual([{ key: 'x', until: null }]);
	});
});

describe('timedFlags', () => {
	it('ends a timed flag after its days left; plain flags never end (2203.10.01)', () => {
		const flags = {
			first_contact_flag: 62808000,
			superior_colonies_can_be_boosted: { flag_date: 62808000, flag_days: 2250 },
			sdash_tick_alive: { flag_date: 62840400, flag_days: 3 }
		};
		expect(timedFlags(flags, '2203.10.01')).toEqual([
			{ key: 'superior_colonies_can_be_boosted', until: '2210.01.01' },
			{ key: 'sdash_tick_alive', until: '2203.10.04' }
		]);
		expect(timedFlags(undefined, '2203.10.01')).toEqual([]);
	});
});

describe('cooldowns', () => {
	it('keeps dates still ahead; "0.01.01" means never set', () => {
		const country = {
			government_date: '2220.07.21',
			focus: { next_dismiss_date: '0.01.01', priority: { next_change_date: '2203.12.01' } }
		};
		expect(cooldowns({ country, date: '2203.10.01' })).toEqual({
			reform: '2220.07.21',
			focusDismiss: null,
			focusChange: '2203.12.01',
			capital: null,
			rights: [],
			insults: []
		});
		expect(
			cooldowns({ country: { government_date: '2200.01.01' }, date: '2203.10.01' }).reform
		).toBe(null);
	});

	it('capital, species rights and insults, as the throwaway game’s 2202.08.01 save holds them', () => {
		// the game's tooltips the same day: "not possible to move capital until 2212.07.01", "we
		// will be able to change it again on 2212.05.01", insult again "on 2202.06.01"
		const country = {
			capital_date: '2212.07.01',
			modules: {
				standard_species_rights_module: {
					primary: [
						{
							species_index: 1,
							last_changed_value: 'living_standard',
							last_changed_citizenship_type: '0.01.01',
							last_changed_living_standard: '2212.05.01'
						}
					]
				}
			},
			ai: {
				last_diplo_actions: [
					{ country: 11, action: 'action_insult', creation_date: '2202.05.01' },
					{ country: 12, action: 'action_insult', creation_date: '2202.04.01' }
				]
			}
		};
		const c = cooldowns({
			country,
			date: '2202.05.15',
			speciesDb: { '1': { name: { key: 'SPEC_Human' } } },
			countryBlocks: { '11': { name: { key: 'Cevellian Punishers' } } }
		});
		expect(c.capital).toBe('2212.07.01');
		expect(c.rights).toEqual([
			{ species: expect.any(String), right: 'living standard', until: '2212.05.01' }
		]);
		expect(c.insults).toEqual([{ country: 'Cevellian Punishers', until: '2202.06.01' }]);
	});
});

describe('market', () => {
	// internal_market_fluctuations as in the 2207.03.10 save, as jomini returns repeated keys
	const internal = {
		country: [0, 1, 2],
		resources: [{ energy: -15.92241, minerals: 0.67149 }, { alloys: 9.78464 }, []]
	};

	it("reads the country's internal market, the basic five at 0 unless moved", () => {
		expect(
			market({ countryId: 0, country: {}, market: { internal_market_fluctuations: internal } })
		).toEqual({
			galactic: false,
			fluctuations: { energy: -15.92241, minerals: 0.67149, food: 0, consumer_goods: 0, alloys: 0 }
		});
		// an empty block, and a country missing from the list
		expect(
			market({ countryId: 2, country: {}, market: { internal_market_fluctuations: internal } })
				.fluctuations.energy
		).toBe(0);
		expect(market({ countryId: 9, country: {}, market: {} }).fluctuations.alloys).toBe(0);
	});

	it('reads a single country, which jomini returns unlisted', () => {
		const one = { country: 0, resources: { food: 2 } };
		expect(
			market({ countryId: 0, country: {}, market: { internal_market_fluctuations: one } })
				.fluctuations.food
		).toBe(2);
	});

	it('reads the galactic market once the country has access, by resource index', () => {
		const galactic = market({
			countryId: 0,
			country: { flags: { has_market_access: 62900000 } },
			market: {
				fluctuations: [-10, 5, 0, 0, 0, 0, 0, 0, 0, 20, 0, 3],
				galactic_market_resources: [1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0],
				internal_market_fluctuations: internal
			}
		});
		expect(galactic).toEqual({
			galactic: true,
			fluctuations: { energy: -10, minerals: 5, food: 0, consumer_goods: 20, alloys: 0 }
		});
	});
});

describe('colonyJobs', () => {
	// Shapes as in the 2200.04.01 save (Earth's pop_jobs).
	const popJobs = {
		'299': {
			type: 'civilian',
			workforce: 1906,
			max_workforce: -1,
			pop_groups: [{ pop_group: 1, amount: 1907 }]
		},
		'300': { type: 'servant', workforce: -1, max_workforce: -1, pop_groups: [{}] },
		'326': {
			type: 'farmer',
			workforce: 800,
			max_workforce: 800,
			pop_groups: [{ pop_group: 1, amount: 800 }]
		},
		'327': {
			type: 'miner',
			workforce: 300,
			max_workforce: 400,
			pop_groups: { pop_group: 1, amount: 300 }
		}
	};

	it('lists worked jobs, skips placeholders and sums open positions', () => {
		expect(colonyJobs(popJobs, [299, 300, 326, 327, 999])).toEqual({
			jobs: [
				{ type: 'civilian', pops: 1907, filled: 1906, positions: null },
				{ type: 'farmer', pops: 800, filled: 800, positions: 800 },
				{ type: 'miner', pops: 300, filled: 300, positions: 400 }
			],
			openJobs: 100
		});
	});

	it('keeps the automated workforce, part of the filled one (READER 54)', () => {
		// 4.5.4 save 2200.01.01: technicians on a fully automated colony; -1 on placeholders
		const jobs = {
			'1': {
				type: 'technician',
				automated_workforce: 1199,
				workforce: 1200,
				max_workforce: 1200,
				pop_groups: { pop_group: 1, amount: 1 }
			},
			'2': { type: 'farmer', automated_workforce: -1, workforce: 400, max_workforce: 400 }
		};
		expect(colonyJobs(jobs, [1, 2]).jobs).toEqual([
			{ type: 'technician', pops: 1, filled: 1200, positions: 1200, automated: 1199 },
			{ type: 'farmer', pops: 0, filled: 400, positions: 400 }
		]);
	});
});

describe('colonyGrowth', () => {
	it('reads last month by cause, emigration against the colony (Earth, 2204.07)', () => {
		expect(
			colonyGrowth({
				growth_and_size: { month_start_size: 5431, growth: -15 },
				species: {
					key: 2365587457,
					value: {
						categories: {
							key: ['civilian', 'ruler', 'specialist', 'worker'],
							value: [{ growth: -14 }, { growth: 0 }, { growth: -1 }, { growth: 0 }]
						}
					}
				},
				current_month_growth_details: {
					key: ['GROWTH_CAT_EMIGRATION', 'GROWTH_CAT_GROWTH', 'GROWTH_CAT_PROMOTION'],
					value: [18, 3, 0]
				}
			})
		).toEqual({
			net: -15,
			by: { emigration: -18, growth: 3, promotion: 0 },
			byStratum: { civilian: -14, ruler: 0, specialist: -1, worker: 0 }
		});
	});

	it('reads a single detail and a single stratum (the new colony)', () => {
		expect(
			colonyGrowth({
				growth_and_size: { growth: 18 },
				species: { value: { categories: { key: 'worker', value: { growth: 18 } } } },
				current_month_growth_details: { key: 'GROWTH_CAT_IMMIGRATION', value: 18 }
			})
		).toEqual({ net: 18, by: { immigration: 18 }, byStratum: { worker: 18 } });
		expect(colonyGrowth(undefined)).toBeNull();
	});
});

describe('systemEntries', () => {
	// Bir (2205.09.18): the Asteroid Hive guardian's star flags, set at galaxy generation
	const hive = {
		id: 'leviathans.3202',
		title: 'Crystalline Asteroids',
		description: null,
		flags: ['guardians_hive_system'],
		anyFlags: [],
		notFlags: ['hivers_defeated'],
		onceFlag: null
	};
	const raw = (visited: number[]) =>
		({
			countryId: 0,
			country: { visited_objects: visited },
			systems: {
				'61': {
					name: { key: 'Bir' },
					flags: { guardians_hive_system: 62808000, guardian: 62808000 }
				},
				'62': {
					name: { key: 'Elsewhere' },
					flags: { guardians_hive_system: 1, hivers_defeated: 2 }
				},
				'63': { name: { key: 'Quiet' } }
			},
			starbases: {},
			construction: undefined,
			deposits: {},
			shipDesigns: {}
		}) as unknown as Parameters<typeof systemEntries>[0];

	it('lists the systems we entered whose flags fire an entry event', () => {
		expect(systemEntries(raw([61, 62, 63]), [hive])).toEqual([
			{
				systemId: 61,
				system: 'Bir',
				events: [{ id: 'leviathans.3202', title: 'Crystalline Asteroids' }]
			}
		]);
		expect(systemEntries(raw([63]), [hive])).toEqual([]); // not entered: no spoiler
		expect(systemEntries(raw([61]), [])).toBeNull(); // no game data: unknown
	});
});

describe('knownSystems', () => {
	it('lists visited and own systems with the hyperlanes between them, each once', () => {
		const systems = {
			'380': {
				name: { key: 'NAME_Sol' },
				coordinate: { x: -6, y: 279 },
				hyperlane: [{ to: 52 }, { to: 135 }, { to: 9 }]
			},
			'52': {
				name: { key: 'NAME_Alpha_Centauri' },
				coordinate: { x: 11, y: 296 },
				hyperlane: [{ to: 380 }]
			},
			'135': {
				name: { key: 'NAME_Sirius' },
				coordinate: { x: -30, y: 269 },
				hyperlane: { to: 380 }
			},
			'9': { name: { key: 'NAME_Unknown' }, coordinate: { x: 0, y: 0 }, hyperlane: { to: 380 } }
		};
		const r = knownSystems(
			{
				country: { visited_objects: [380, 52], capital: 0 },
				systems,
				planets: { '3': { colony: 0, coordinate: { origin: 380 } } }
			},
			new Set([135])
		);
		expect(r.map((s) => [s.name, s.owned, s.capital, s.lanes])).toEqual([
			['Sol', false, true, []],
			['Alpha Centauri', false, false, [380]],
			['Sirius', true, false, [380]]
		]);
	});
});

describe('capitalSystem', () => {
	// Roaming Korinth 2207.02.01: capital=0 is colony 0, carried by ship 0 at system 563, while
	// planet 0 is the old home star at 532
	const nomad = {
		country: { capital: 0 },
		planets: { '0': { coordinate: { origin: 532 } } },
		colonies: { '0': { carrier: { type: 'ship', reference: 0 } } },
		ships: { '0': { coordinate: { origin: 563 }, fleet: 0 } },
		fleets: { '0': { movement_manager: { coordinate: { origin: 563 } } } }
	};
	it("is a nomad's capital arkship's system, not planet <capital>'s", () => {
		expect(capitalSystem(nomad)).toBe(563);
	});
	it("falls back to the arkship's fleet", () => {
		expect(capitalSystem({ ...nomad, ships: { '0': { fleet: 0 } } })).toBe(563);
	});
	it("is the capital colony's planet: by its carrier, else by the planet naming the colony", () => {
		const planets = {
			'3': { colony: 0, coordinate: { origin: 380 } },
			'0': { coordinate: { origin: 1 } }
		};
		expect(
			capitalSystem({
				country: { capital: 0 },
				planets,
				colonies: { '0': { carrier: { type: 'planet', reference: 3 } } }
			})
		).toBe(380);
		expect(capitalSystem({ country: { capital: 0 }, planets })).toBe(380);
		expect(capitalSystem({ country: {}, planets })).toBeNull();
	});
	it("marks the arkship's system as the capital on the map", () => {
		const systems = {
			'532': { name: { key: 'NAME_Korinth' }, coordinate: { x: 0, y: 0 } },
			'563': { name: { key: 'NAME_Far' }, coordinate: { x: 5, y: 5 } }
		};
		const r = knownSystems(
			{ ...nomad, country: { ...nomad.country, visited_objects: [532, 563] }, systems },
			new Set()
		);
		expect(r.filter((s) => s.capital).map((s) => s.id)).toEqual([563]);
	});
});

describe('arkships', () => {
	it('lists the ships carrying our colonies: size, tier, where, which is the capital', () => {
		const r = arkships({
			country: { capital: 0, controlled_colonies: [0, 5, 7] },
			colonies: {
				'0': { carrier: { type: 'ship', reference: 0 } },
				'5': { carrier: { type: 'planet', reference: 40 } },
				'7': { carrier: { type: 'ship', reference: 9 } }
			},
			ships: {
				'0': {
					name: { key: 'Peshnab' },
					planet_size: 9,
					coordinate: { origin: 563 },
					ship_design_implementation: { design: 1 }
				},
				'9': { name: { key: 'Second' }, fleet: 4, ship_design_implementation: { design: 2 } }
			},
			// a contract's flag (Roaming Cybergang 2225.08.21: `carrying_delegates=63029520`) and
			// one that is no contract's
			fleets: {
				'4': {
					movement_manager: { coordinate: { origin: 80 } },
					flags: { carrying_delegates: 63029520, some_other_flag: 63029496 }
				}
			},
			shipDesigns: {
				'1': { growth_stages: [{ ship_size: 'military_arkship_tier_1' }] },
				'2': { growth_stages: [{ ship_size: 'science_arkship_tier_2' }] }
			}
		});
		expect(r).toEqual([
			{
				shipId: 0,
				colonyId: 0,
				name: 'Peshnab',
				size: 'military_arkship_tier_1',
				tier: 1,
				planetSize: 9,
				systemId: 563,
				capital: true,
				cargo: []
			},
			{
				shipId: 9,
				colonyId: 7,
				name: 'Second',
				size: 'science_arkship_tier_2',
				tier: 2,
				planetSize: 0,
				systemId: 80,
				capital: false,
				cargo: [{ flag: 'carrying_delegates', since: '2225.08.21' }]
			}
		]);
	});
});

describe('flagDate', () => {
	it('reads the hour a flag was set as its day, plain or timed', () => {
		expect(flagDate(62808000)).toBe('2200.01.01');
		expect(flagDate(63029496)).toBe('2225.08.20'); // the pickup planet's flag, set on accepting
		expect(flagDate({ flag_date: 63029520, flag_days: 30 })).toBe('2225.08.21');
		expect(flagDate(1)).toBeNull();
		expect(flagDate('yes')).toBeNull();
	});
});

describe('migration', () => {
	// Shapes as in the 2207.03.10 save, plus a foreign colony through a migration treaty
	// (`migration_access`, seen 2026-10-19).
	const growth = (key: string | string[], value: number | number[], net: number) => ({
		growth_and_size: { growth: net },
		current_month_growth_details: { key, value }
	});
	const raw = {
		countryId: 0,
		// a treaty with 11 (shape assumed); 12 is a stranger whose colonies migrate among themselves
		country: {
			relations_manager: {
				relation: [
					{ owner: 0, country: 11, migration_access: true },
					{ owner: 0, country: 12, contact: true }
				]
			}
		},
		empireName: 'United Nations of Earth 3',
		countryNames: { '11': 'Tiyanki Matriarchy' },
		systems: {
			'380': { name: { key: 'NAME_Sol' }, coordinate: { x: -89, y: 72 } },
			'52': { name: { key: 'NAME_Alpha_Centauri' }, coordinate: { x: -68, y: 72 } },
			'7': { name: { key: 'NAME_Far' }, coordinate: { x: 10, y: 5 } }
		},
		planets: {
			'3': { name: { key: 'NAME_Earth' }, colony: 0, owner: 0, coordinate: { origin: 380 } },
			'159': { name: { key: 'NAME_Prime' }, colony: 33, owner: 0, coordinate: { origin: 52 } },
			'900': { name: { key: 'NAME_Quiet' }, colony: 40, owner: 11, coordinate: { origin: 7 } },
			'901': { name: { key: 'NAME_Busy' }, colony: 41, owner: 11, coordinate: { origin: 7 } },
			'902': { name: { key: 'NAME_Elsewhere' }, colony: 42, owner: 12, coordinate: { origin: 7 } }
		},
		colonies: {
			'0': {
				last_month_growth_data: growth(['GROWTH_CAT_EMIGRATION', 'GROWTH_CAT_GROWTH'], [18, 3], -15)
			},
			'33': { last_month_growth_data: growth('GROWTH_CAT_IMMIGRATION', 18, 18) },
			'40': { last_month_growth_data: growth('GROWTH_CAT_GROWTH', 2, 2) },
			'41': { last_month_growth_data: growth('GROWTH_CAT_IMMIGRATION', 5, 5) },
			'42': { last_month_growth_data: growth('GROWTH_CAT_IMMIGRATION', 9, 9) }
		}
	};

	it('lists own colonies always and foreign ones with migration', () => {
		const rows = migration(raw);
		expect(rows.map((r) => [r.name, r.owner, r.immigration, r.emigration, r.system])).toEqual([
			['Earth', 'United Nations of Earth 3', 0, 18, 'Sol'],
			['Prime', 'United Nations of Earth 3', 18, 0, 'Alpha Centauri'],
			['Busy', 'Tiyanki Matriarchy', 5, 0, 'Far']
		]);
		expect(rows[0]).toMatchObject({ own: true, x: -89, y: 72 });
	});

	it('lists our arkship colonies where the ship is', () => {
		const rows = migration({
			...raw,
			country: { ...raw.country, controlled_colonies: [0, 33, 50] },
			colonies: {
				...raw.colonies,
				'50': {
					carrier: { type: 'ship', reference: 3 },
					last_month_growth_data: growth('GROWTH_CAT_EMIGRATION', 4, -4)
				}
			},
			ships: { '3': { name: { key: 'Ark' }, coordinate: { origin: 52 } } }
		});
		expect(rows.at(-1)).toMatchObject({
			colonyId: 50,
			planetId: -4,
			name: 'Ark',
			own: true,
			system: 'Alpha Centauri',
			x: -68,
			emigration: 4
		});
	});
});

describe('envoys', () => {
	it('counts envoys and those on an assignment', () => {
		const own = [
			{ class: 'envoy' },
			{ class: 'envoy', location: { type: 'first_contact_system', assignment: 'first_contact' } },
			{ class: 'scientist', location: { assignment: 'research' } }
		];
		expect(envoys(own)).toEqual({ used: 1, total: 2 });
	});
});

describe('strata', () => {
	it('sums pop groups per stratum, happiness weighted by size', () => {
		const groups = {
			'1': {
				key: { category: 'civilian', species: 7 },
				size: 1911,
				happiness: 0.95,
				habitability: 1
			},
			'2': {
				key: { category: 'worker', species: 9 },
				size: 1800,
				happiness: 0.5,
				habitability: 0.5
			},
			'3': { key: { category: 'worker' }, size: 200, happiness: 1 },
			'4': { key: { category: 'ruler' }, size: 0, happiness: 1 },
			'5': { key: { category: 'specialist' }, size: 1299 }
		};
		const r = strata(groups, [1, 2, 3, 4, 5, 99]);
		expect(r.strata).toEqual([
			{ category: 'civilian', size: 1911, happiness: 0.95 },
			{ category: 'worker', size: 2000, happiness: 0.55 },
			{ category: 'specialist', size: 1299, happiness: 1 } // left out at 100 %
		]);
		expect(r.happiness).toBeCloseTo((1911 * 0.95 + 2000 * 0.55 + 1299) / 5210);
		expect(r.habitability).toBeCloseTo((1911 + 1800 * 0.5) / 3711);
		expect(r.speciesHabitability).toEqual({ '7': 1, '9': 0.5 });
		// every group with a species, with habitability or not
		expect(r.speciesPops).toEqual({ '7': 1911, '9': 1800 });
		expect(strata({}, []).happiness).toBeNull();
		expect(strata({}, []).habitability).toBeNull();
	});
});

describe('shipCounts', () => {
	it('counts ships by design size, grouped by the fleet class', () => {
		const counts = shipCounts({
			country: { fleets_manager: { owned_fleets: [{ fleet: 0 }, { fleet: 1 }, { fleet: 3 }] } },
			fleets: {
				'0': { ship_class: 'shipclass_starbase', ships: 0 },
				'1': { ship_class: 'shipclass_science_ship', ships: [1] },
				'3': { ship_class: 'shipclass_military', ships: [3, 4, 5] }
			},
			ships: Object.fromEntries(
				[0, 1, 3, 4, 5].map((id) => [
					id,
					{ ship_design_implementation: { design: id === 0 ? 17 : id === 1 ? 20 : 30 } }
				])
			),
			shipDesigns: {
				'17': { growth_stages: [{ ship_size: 'starbase_starport' }] },
				'20': { growth_stages: [{ ship_size: 'science' }] },
				'30': { growth_stages: [{ ship_size: 'corvette' }] }
			}
		});
		expect(counts).toEqual([
			{ group: 'station', size: 'starbase_starport', count: 1 },
			{ group: 'civilian', size: 'science', count: 1 },
			{ group: 'military', size: 'corvette', count: 3 }
		]);
	});
});

describe('planetBudget', () => {
	it('keeps the planet and pop sources with their income and expenses', () => {
		expect(
			planetBudget({
				income: { planet_artisans: { consumer_goods: 47 }, country_base: { energy: 20 } },
				expenses: { planet_artisans: { minerals: 25 }, pop_category_workers: { consumer_goods: 5 } }
			})
		).toEqual([
			{ source: 'planet_artisans', income: { consumer_goods: 47 }, expenses: { minerals: 25 } },
			{ source: 'pop_category_workers', income: {}, expenses: { consumer_goods: 5 } }
		]);
	});
});

describe('budgetSources', () => {
	it("keeps every source, the market's apart", () => {
		expect(
			budgetSources({
				income: { country_base: { energy: 20 }, trade_policy: { trade: 3 } },
				expenses: { ships: { energy: 4 } },
				trade_income: { monthly_trades: { minerals: 42 } },
				trade_expenses: { monthly_trades: { energy: 80 } }
			})
		).toEqual([
			{ source: 'country_base', income: { energy: 20 }, expenses: {} },
			{ source: 'trade_policy', income: { trade: 3 }, expenses: {} },
			{ source: 'ships', income: {}, expenses: { energy: 4 } },
			{ source: 'market:monthly_trades', income: { minerals: 42 }, expenses: { energy: 80 } }
		]);
	});
});

describe('construction', () => {
	it('lists the items we pay for, wherever queued, with cost and place', () => {
		// shapes as in the 2207.04.02 save
		const raw = {
			countryId: 0,
			deposits: {},
			planets: {
				'0': { name: { key: 'NAME_Sol' } },
				'3': { name: { key: 'NAME_Earth' }, colony: 0, coordinate: { origin: 5 } }
			},
			systems: { '5': { name: { key: 'NAME_Sol System' }, starbases: [0] } },
			shipDesigns: {
				'2197': { name: { key: 'Corvette' }, growth_stages: [{ ship_size: 'corvette' }] }
			},
			construction: {
				item_mgr: {
					items: {
						'67108877': {
							queue: 0,
							paying_country: 0,
							resources: { minerals: 500 },
							buildable_district: { district: 'district_city', planet: 0 }
						},
						'23': {
							queue: 3,
							paying_country: 0,
							resources: { alloys: 60 },
							buildable_ship: {
								ship_design_implementation: { design: 2197 },
								orbitable: { starbase: 0 }
							}
						},
						'28': {
							queue: 4210,
							paying_country: 16777221,
							resources: { food: 437.5 },
							buildable_starbase_upgrade: {
								starbase_upgrade: 'starbase_level_starport',
								starbase: 53
							}
						}
					}
				}
			}
		};
		expect(construction(raw)).toEqual([
			{
				id: 23,
				kind: 'ship',
				name: 'corvette',
				design: 'Corvette',
				where: 'Sol System',
				systemId: 5,
				cost: { alloys: 60 }
			},
			{
				id: 67108877,
				kind: 'district',
				name: 'district_city',
				where: 'Earth',
				systemId: 5,
				cost: { minerals: 500 }
			}
		]);
	});
});

describe('intelOf', () => {
	it('reads another empire’s view of us and its economy (2212.03.05 shapes)', () => {
		const c = {
			personality: 'hegemonic_imperialists',
			ai: {
				attitude: [
					{ country: 15, attitude: 'cordial' },
					{ country: 0, attitude: 'loyal' }
				]
			},
			modules: { standard_economy_module: { resources: { energy: 1181.8, alloys: 396.8 } } },
			budget: {
				current_month: {
					income: { country_base: { energy: 20 } },
					balance: { country_base: { energy: 20 }, ships: { energy: -11.8 } }
				}
			}
		};
		const toUs = {
			country: 0,
			relation_current: 293,
			trust: 49.2,
			modifier: { modifier: 'opinion_fellow_galcom_member', value: 50 }
		};
		expect(intelOf(16777219, c, toUs, 0)).toEqual({
			countryId: 16777219,
			nomadic: false,
			personality: 'hegemonic_imperialists',
			attitude: 'loyal',
			opinion: 293,
			trust: 49.2,
			opinionModifiers: [{ key: 'opinion_fellow_galcom_member', value: 50 }],
			stockpile: { energy: 1181.8, alloys: 396.8 },
			net: { energy: 8.2 },
			income: { energy: 20 }
		});
	});
});

describe('intelOf, a pact partner (READER 45)', () => {
	it('reads what its commercial pacts bring it and, for a research partner, the tech gaps', () => {
		const c = {
			tech_status: { technology: ['tech_a', 'tech_b', 'tech_c'] },
			budget: { current_month: { income: { commercial_pacts: { trade: 48.66 } } } }
		};
		expect(intelOf(1, c, {}, 0, false, ['tech_a', 'tech_d'], true)).toMatchObject({
			commercialPactTrade: 48.66,
			techsWeLack: ['tech_b', 'tech_c'],
			theyLackCount: 1,
			techsTheyLack: ['tech_d']
		});
		// anyone else we talk to: what it has, and only how many of ours it lacks (READER 64)
		const other = intelOf(1, c, {}, 0, false, ['tech_a', 'tech_d']);
		expect(other).toMatchObject({ techsWeLack: ['tech_b', 'tech_c'], theyLackCount: 1 });
		expect(other).not.toHaveProperty('techsTheyLack');
		expect(intelOf(1, c, {}, 0)).not.toHaveProperty('techsWeLack');
	});
});

describe('speciesRights', () => {
	it("reads the founder's rights and every other species'", () => {
		// Fangnaur 2200.08 (4.5.3): Cevelli in `primary`, the enslaved Quenti in `species_rights`
		const country = {
			modules: {
				standard_species_rights_module: {
					default: { species_index: 0, citizenship: 'citizenship_slavery' },
					primary: { species_index: 2751463425, citizenship: 'citizenship_full' },
					species_rights: [
						{ species_index: 2, citizenship: 'citizenship_slavery', slavery: 'slavery_normal' }
					]
				}
			}
		};
		expect(speciesRights(country)).toEqual({
			'2751463425': { citizenship: 'citizenship_full' },
			'2': { citizenship: 'citizenship_slavery', slavery: 'slavery_normal' }
		});
	});
});

describe('slaveMarket', () => {
	// Fangnaur 2200.02.09 (4.5.3): our Quenti on sale, their group's `planet` is a colony id
	const raw = {
		slaveMarket: [{ key: 71, value: 100 }],
		popGroups: { '71': { key: { species: 2 }, planet: 0, size: 802 } },
		speciesDb: { '2': { name: { key: 'SPEC_Quenti' } } },
		countryId: 0,
		empireName: 'Enlightened Kingdom of Fangnaur',
		countryBlocks: {
			'0': { controlled_colonies: [0] },
			'5': { controlled_colonies: [9], name: { key: 'Roaming Beldroan' } }
		}
	};
	it('reads each offer with species and seller', () => {
		expect(slaveMarket(raw as never)).toEqual([
			{
				popGroup: 71,
				species: 'Quenti',
				pops: 100,
				groupSize: 802,
				seller: 0,
				sellerName: 'Enlightened Kingdom of Fangnaur'
			}
		]);
	});
	it('names another seller, and reads an empty market', () => {
		const theirs = { ...raw, popGroups: { '71': { ...raw.popGroups['71'], planet: 9 } } };
		expect(slaveMarket(theirs as never)[0]).toMatchObject({
			seller: 5,
			sellerName: 'Roaming Beldroan'
		});
		expect(slaveMarket({ ...raw, slaveMarket: undefined } as never)).toEqual([]);
	});
});

describe('speciesByEmpire', () => {
	it('sums our and our migration partners’ pops by species name (Planetforgers 2214.02 shapes)', () => {
		const raw = {
			countryId: 0,
			country: {
				controlled_colonies: [10],
				founder_species_ref: 1,
				relations_manager: {
					relation: [
						{ country: 5, migration_access: true },
						{ country: 6, commercial_pact: true },
						{ country: 7, communications: true },
						{ country: 8, communications: true }
					]
				}
			},
			countryBlocks: {
				5: { controlled_colonies: [20], founder_species_ref: 3 },
				6: { controlled_colonies: [30], founder_species_ref: 3 },
				7: { controlled_colonies: [40], founder_species_ref: 3 },
				8: { controlled_colonies: [50], founder_species_ref: 3 }
			},
			colonies: {
				10: { pop_groups: [100] },
				20: { pop_groups: [200, 201, 202, 203] },
				40: { pop_groups: [400, 401] },
				50: { pop_groups: [500] }
			},
			popGroups: {
				100: { key: { species: 1 }, size: 5084 },
				200: { key: { species: 3 }, size: 3171 },
				201: { key: { species: 1 }, size: 475 },
				202: { key: { species: 2 }, size: 227 }, // a modified Pyrragthul
				203: { key: { species: 4 }, size: 10 }, // under 1 %
				400: { key: { species: 3 }, size: 3000 },
				401: { key: { species: 1 }, size: 119 }, // our emigrants, no treaty
				500: { key: { species: 3 }, size: 2000 } // none of ours: left out
			},
			speciesDb: {
				1: { name: 'Pyrragthul' },
				2: { name: 'Pyrragthul' },
				3: { name: 'Oklarr' },
				4: { name: 'Few' }
			}
		};
		expect(speciesByEmpire(raw as never)).toEqual([
			{ countryId: 0, founder: 'Pyrragthul', species: [{ name: 'Pyrragthul', pops: 5084 }] },
			{
				countryId: 5,
				founder: 'Oklarr',
				species: [
					{ name: 'Oklarr', pops: 3171 },
					{ name: 'Pyrragthul', pops: 702 }
				]
			},
			{
				countryId: 7,
				founder: 'Oklarr',
				species: [{ name: 'Pyrragthul', pops: 119 }],
				onlyOurs: true
			}
		]);
	});
});

describe('nomadCountries', () => {
	it('names the empires running the nomad economy (2212.06.01 shapes)', () => {
		const situations = {
			10: { country: 1, type: 'situation_nomad_economy', progress: 18708.7 },
			11: { country: 0, type: 'situation_cosmic_storms' },
			12: { country: 7, type: 'situation_nomad_economy' }
		};
		expect(nomadCountries(situations)).toEqual(new Set([1, 7]));
	});
});

describe('storageMax', () => {
	it("companion mod 0.5.0's sdash_m_<res>, by resource; nothing else", () => {
		const vars = {
			sdash_m_energy: 45000,
			sdash_m_alloys: 35000,
			sdash_s_energy: 1200,
			sdash_tl: 123456
		};
		expect(storageMax(vars)).toEqual({ energy: 45000, alloys: 35000 });
	});
	it('null without the mod, or when it exported nothing usable', () => {
		expect(storageMax(undefined)).toBeNull();
		expect(storageMax({ sdash_m_unity: 0 })).toBeNull();
	});
});

describe('traderEnclaveKind', () => {
	it('tells the trader enclaves apart by their flag', () => {
		const flags = { trader_enclave_country: 62808000, trader_enclave_country_1: 62808000 };
		expect(traderEnclaveKind({ type: 'enclave', flags })).toBe(1);
		expect(traderEnclaveKind({ type: 'enclave', flags: { trader_enclave_country_3: 1 } })).toBe(3);
		expect(traderEnclaveKind({ type: 'enclave', flags: { curator_enclave_country: 1 } })).toBe(
			null
		);
		expect(traderEnclaveKind({ type: 'default', flags })).toBe(null);
	});
});

describe('techQueued', () => {
	it('lists every queued tech per field with its progress and start (2212.03.05 shapes)', () => {
		const country = {
			tech_status: {
				physics_queue: [
					{ progress: 753.4, technology: 'tech_basic_science_lab_2', date: '2211.09.02' },
					{ progress: 120, technology: 'tech_sensors_2', date: '2211.01.01' }
				],
				society_queue: { progress: 1315.7, technology: 'tech_volcanic_forge', date: '2210.05.02' }
			}
		};
		expect(techQueued(country)).toEqual([
			{ area: 'physics', tech: 'tech_basic_science_lab_2', progress: 753.4, since: '2211.09.02' },
			{ area: 'physics', tech: 'tech_sensors_2', progress: 120, since: '2211.01.01' },
			{ area: 'society', tech: 'tech_volcanic_forge', progress: 1315.7, since: '2210.05.02' }
		]);
	});
});

describe('techKept', () => {
	it('reads the progress kept by techs switched away from (UNE 4, 2200.01.20)', () => {
		const country = {
			tech_status: {
				stored_techpoints_for_tech: {
					tech_administrative_ai: 13.33826,
					tech_planetary_unification: 16.48826,
					tech_zero: 0
				}
			}
		};
		expect(techKept(country)).toEqual({
			tech_administrative_ai: 13.33826,
			tech_planetary_unification: 16.48826
		});
		expect(techKept({ tech_status: {} })).toEqual({});
	});
});

describe('orbitalStations', () => {
	it('lists the planets a station orbits in our systems, with their deposits', () => {
		const raw = {
			systems: { '5': { planet: [10, 11] }, '6': { planet: [12] } },
			planets: {
				'10': { shipclass_orbital_station: 900, deposits: [1] },
				'11': { deposits: [2] }, // no station
				'12': { shipclass_orbital_station: 901, deposits: [3] } // not our system
			},
			deposits: { '1': { type: 'd_minerals_2' }, '2': { type: 'd_energy_1' }, '3': { type: 'd_x' } }
		};
		expect(orbitalStations(raw, new Set([5]))).toEqual([
			{ systemId: 5, planetId: 10, deposits: ['d_minerals_2'] }
		]);
	});
});

describe('empire overview', () => {
	// Shapes as in the 2200.05.01 save: Sol (380) with Earth (3, owned) and Mars (5).
	const systems = {
		'380': { name: { key: 'NAME_Sol' }, hyperlane: [{ to: 135 }, { to: 52 }], colonies: [3] },
		'135': { name: { key: 'NAME_Sirius' }, hyperlane: [{ to: 380 }, { to: 7 }] },
		'52': { hyperlane: { to: 380 } },
		'7': { name: { key: 'NAME_Far' }, hyperlane: [{ to: 135 }] }
	};
	const planets = {
		'0': {
			name: { key: 'NAME_Sol' },
			planet_class: 'pc_g_star',
			controller: 0,
			coordinate: { origin: 380 }
		},
		'3': {
			planet_class: 'pc_continental',
			colony: 0,
			owner: 0,
			controller: 0,
			coordinate: { origin: 380 }
		},
		'5': {
			name: { key: 'NAME_Mars' },
			planet_class: 'pc_barren',
			planet_size: 13,
			coordinate: { origin: 380 },
			planet_modifier: 'pm_mineral_poor',
			timed_modifier: { items: [{ modifier: 'terraforming_candidate', days: -1 }] },
			deposits: [7, 8]
		},
		'9': {
			name: { key: 'NAME_Faraway' },
			planet_class: 'pc_ocean',
			planet_size: 20,
			coordinate: { origin: 7 }
		},
		'10': { planet_class: 'pc_gas_giant', planet_size: 30, coordinate: { origin: 7 } }
	};

	it('counts hyperlane jumps breadth-first', () => {
		expect(Object.fromEntries(hops(systems, 380))).toEqual({ '380': 0, '135': 1, '52': 1, '7': 2 });
	});

	it('lists surveyed, unowned rocky planets nearest first', () => {
		const country = {
			capital: 0, // a colony id: colony 0 on planet 3
			surveyed_deposit_holders: [0, 3, 5, 9, 10].map((id) => ({ type: 0, id }))
		};
		// as on Earth at 2207.03.10: a blocker hiding a feature
		const deposits = {
			'7': { type: 'd_minerals_3', deposit_holder: { type: 0, id: 5 } },
			'8': { type: 'd_failing_infrastructure_earth', swap_type: 'd_delhi_sprawl' }
		};
		expect(
			expansion({ countryId: 0, country, planets, systems, deposits, date: '2200.05.01' })
		).toEqual([
			{
				planetId: 5,
				name: 'Mars',
				planetClass: 'pc_barren',
				size: 13,
				system: 'Sol',
				jumps: 0,
				beyond: 0,
				via: [],
				shipyard: null,
				modifier: 'pm_mineral_poor',
				candidate: 'terraforming_candidate',
				planet: {
					deposits: [
						{ key: 'd_minerals_3', swap: null },
						{ key: 'd_failing_infrastructure_earth', swap: 'd_delhi_sprawl' }
					],
					modifiers: [{ key: 'terraforming_candidate', until: null }]
				}
			},
			{
				planetId: 9,
				name: 'Faraway',
				planetClass: 'pc_ocean',
				size: 20,
				system: 'Far',
				jumps: 2,
				beyond: 2,
				via: [],
				shipyard: null,
				modifier: null,
				candidate: null,
				planet: { deposits: [], modifiers: [] }
			}
		]);
	});

	it('finds habitat sites with their bodies and surveyed deposits', () => {
		const ps = {
			'0': {
				planet_class: 'pc_g_star',
				controller: 0,
				surveyed_by: 0,
				coordinate: { origin: 380 }
			},
			'5': {
				planet_class: 'pc_barren',
				surveyed_by: [0],
				deposits: [7],
				coordinate: { origin: 380 }
			},
			'6': { planet_class: 'pc_barren', moon_of: 5, coordinate: { origin: 380 } },
			'8': { planet_class: 'pc_ice_asteroid', coordinate: { origin: 380 } },
			'9': { planet_class: 'pc_ocean', surveyed_by: 0, coordinate: { origin: 7 } },
			'10': { planet_class: 'pc_gas_giant', deposits: [8], coordinate: { origin: 7 } },
			'11': {
				planet_class: 'pc_desert',
				controller: 4,
				surveyed_by: 0,
				coordinate: { origin: 135 }
			},
			'12': { planet_class: 'pc_habitat', controller: 0, coordinate: { origin: 52 } }
		};
		const sites = habitatSites({
			countryId: 0,
			country: { capital: 0 },
			planets: ps,
			systems,
			deposits: { '7': { type: 'd_minerals_3' }, '8': { type: 'd_energy_5' } }
		});
		expect(sites.map((x) => [x.system, x.beyond, x.major, x.minor, x.deposits])).toEqual([
			['Sol', 0, 2, 2, ['d_minerals_3']], // the moon and the ice asteroid are minor
			['Far', 2, 2, 0, []] // the gas giant is not surveyed: its deposit is unknown
		]); // Sirius is another empire's, system 52 has a habitat already
	});

	it('counts jumps from the nearest shipyard', () => {
		const country = { capital: 0, surveyed_deposit_holders: [5, 9].map((id) => ({ type: 0, id })) };
		const r = expansion(
			{ countryId: 0, country, planets, systems, deposits: {}, date: '2200.05.01' },
			[7]
		);
		expect(r.map((p) => [p.name, p.shipyard])).toEqual([
			['Mars', 2],
			['Faraway', 0]
		]);
	});

	it('reads sectors with their systems and colonies', () => {
		const r = sectors({
			country: { sectors: { owned: 0 } },
			sectors: { '0': { name: { key: 'NAME_Earth' }, systems: [380], type: 'core_sector' } },
			systems
		});
		expect(r).toEqual([{ name: 'Earth', type: 'core', systems: 1, colonies: 1 }]);
	});

	it('maps systems to their sector', () => {
		const r = sectorBySystem({
			country: { sectors: { owned: [0, 1] } },
			sectors: {
				'0': { name: { key: 'NAME_Earth' }, systems: [380, 52] },
				'1': { name: { key: 'NAME_Cradle' }, systems: 60 }
			}
		});
		expect([...r]).toEqual([
			[380, 'Earth'],
			[52, 'Earth'],
			[60, 'Cradle']
		]);
	});

	it('reads a logistic ship: its cargo and how full it is', () => {
		// Roaming Cybergang 2243.08.02: ship 6753 of fleet 3506 (a constructor-class fleet), trimmed;
		// ship 6754 of fleet 3507 carries nothing and has no `resources`
		const ships = logisticShips({
			planets: {},
			systems,
			country: {
				fleets_manager: { owned_fleets: [{ fleet: 3506 }, { fleet: 3507 }, { fleet: 9 }] }
			},
			fleets: {
				'3506': {
					ship_class: 'shipclass_constructor',
					name: { key: 'NECROID1_SHIP_Stevedore' },
					ships: [6753],
					movement_manager: { coordinate: { origin: 380 } }
				},
				'3507': { ship_class: 'shipclass_constructor', ships: [6754] },
				'9': { ship_class: 'shipclass_military', ships: [10] }
			},
			ships: {
				'6753': {
					fleet: 3506,
					resources: { minerals: 2994.375, volatile_motes: 755.625 },
					variables: { logistic_drop_off_fill: 1 }
				},
				'6754': { fleet: 3507, variables: { logistic_drop_off_fill: 0 } },
				'10': { fleet: 9 }
			}
		});
		expect(ships.map((x) => [x.fleetId, x.cargo, x.fill, x.route.at])).toEqual([
			[3506, { minerals: 2994.375, volatile_motes: 755.625 }, 1, 'Sol'],
			[3507, {}, 0, '']
		]);
	});

	it('names fleets from their %SEQ% template and keeps military ones', () => {
		const fleets = militaryFleets({
			planets: { '2669': { coordinate: { origin: 135 } } },
			systems,
			country: { fleets_manager: { owned_fleets: [{ fleet: 1 }, { fleet: 3 }] } },
			fleets: {
				'1': { ship_class: 'shipclass_science_ship', ships: 1 },
				'3': {
					ship_class: 'shipclass_military',
					ships: [3, 4, 5],
					military_power: 176.625,
					movement_manager: { coordinate: { origin: 380 }, state: 'move_system' },
					current_order: { orbit_planet_order: { orbitable: { planet: 2669 } } },
					name: {
						key: '%SEQ%',
						variables: [
							{ key: 'fmt', value: { key: 'HUMAN1_FLEET' } },
							{ key: 'num', value: { key: '1' } }
						]
					}
				}
			}
		});
		expect(fleets).toEqual([
			{
				fleetId: 3,
				name: '1st Fleet',
				ships: 3,
				power: 176.625,
				route: {
					at: 'Sol',
					systemId: 380, // where it is, for the map (READER 38)
					moving: true,
					stops: [{ system: 'Sirius', jumps: 1, unexplored: true }]
				},
				designs: [] // its ships are not in the fixture (READER 53)
			}
		]);
	});

	it('reads map locations and routes for every mobile fleet (READER 96)', () => {
		expect(
			mapFleets({
				fleetOwner: { '1': 0, '2': 4, '3': 8 },
				countries: Object.fromEntries(
					[
						['0', 'default'],
						['4', 'fallen_empire'],
						['8', 'enclave']
					].map(([id, type]) => [
						id,
						{
							name: id,
							type,
							shipset: null,
							ethics: [],
							authority: null,
							civics: [],
							governmentType: null,
							origin: null
						}
					])
				),
				fleets: {
					'1': {
						ship_class: 'shipclass_military',
						name: { key: 'Own fleet' },
						movement_manager: { coordinate: { origin: 380 } },
						current_order: { orbit_planet_order: { orbitable: { planet: 2669 } } }
					},
					'2': {
						ship_class: 'shipclass_science_ship',
						name: 'Research',
						movement_manager: { coordinate: { origin: 135 } }
					},
					'3': {
						ship_class: 'shipclass_starbase',
						movement_manager: { coordinate: { origin: 135 } }
					}
				},
				planets: { '2669': { coordinate: { origin: 7 } } },
				systems
			})
		).toEqual([
			{
				fleetId: 1,
				ownerId: 0,
				ownerType: 'default',
				name: 'Own fleet',
				kind: 'military',
				systemId: 380,
				path: [135, 7]
			},
			{
				fleetId: 2,
				ownerId: 4,
				ownerType: 'fallen_empire',
				name: 'Research',
				kind: 'science_ship',
				systemId: 135,
				path: []
			}
		]);
	});

	it('lists saved designs and the unofficial ones our ships still use (READER 53)', () => {
		// UNE 6 2208.01.01, shortened: design 35 is no longer saved, its corvettes upgrade to 2451
		const corvette = (role: string) => ({
			name: { key: 'HUMAN1_SHIP_Cheetah' },
			role,
			auto_gen_design: true,
			growth_stages: {
				ship_size: 'corvette',
				section: {
					template: 'CORVETTE_MID_S2PD1',
					slot: 'mid',
					component: [
						{ slot: 'SMALL_GUN_01', template: 'POINT_DEFENCE_1' },
						{ slot: 'SMALL_GUN_02', template: 'SMALL_MASS_DRIVER_1' }
					]
				},
				required_component: ['CORVETTE_FISSION_REACTOR', 'HYPER_DRIVE_1']
			}
		});
		const designs = shipDesigns({
			country: {
				ship_design_collection: { ship_design: [2451, 2453] },
				fleets_manager: { owned_fleets: [{ fleet: 3 }, { fleet: 7 }] }
			},
			fleets: {
				3: { ship_class: 'shipclass_military', ships: [3, 4] },
				7: { ship_class: 'shipclass_starbase', ships: [9] }
			},
			ships: {
				3: { ship_design_implementation: { design: 35, upgrade: 2451 } },
				4: { ship_design_implementation: { design: 35, upgrade: 2451 } },
				9: { ship_design_implementation: { design: 16777216, upgrade: 4294967295 } }
			},
			shipDesigns: {
				35: corvette('gunship'),
				2451: corvette('screen'),
				2453: { name: { key: 'HUMAN1_SHIP_ElDorado' }, growth_stages: { ship_size: 'colonizer' } },
				16777216: { growth_stages: { ship_size: 'starbase_starport' } }
			}
		});
		expect(designs.map((d) => [d.id, d.size, d.saved, d.ships, d.upgradeTo])).toEqual([
			[2451, 'corvette', true, 0, null],
			[2453, 'colonizer', true, 0, null],
			[35, 'corvette', false, 2, 2451]
		]);
		expect(designs[2]).toMatchObject({
			role: 'gunship',
			autoGen: true,
			sections: [
				{
					template: 'CORVETTE_MID_S2PD1',
					slot: 'mid',
					components: [
						{ slot: 'SMALL_GUN_01', template: 'POINT_DEFENCE_1' },
						{ slot: 'SMALL_GUN_02', template: 'SMALL_MASS_DRIVER_1' }
					]
				}
			],
			required: ['CORVETTE_FISSION_REACTOR', 'HYPER_DRIVE_1']
		});
	});

	it('sums pops per species over the colonies and names prescripted species', () => {
		const r = speciesInfo({
			country: { controlled_colonies: 0 },
			colonies: { '0': { pop_groups: [1, 2] } },
			popGroups: {
				'1': { key: { species: 77 }, size: 1911 },
				'2': { key: { species: 77 }, size: 1800 }
			},
			speciesDb: {
				'77': {
					name: { key: 'PRESCRIPTED_species_name_humans1' },
					class: 'HUM',
					traits: { trait: ['trait_organic', 'trait_adaptive'] }
				}
			}
		});
		expect(r).toEqual([
			{
				id: '77',
				name: 'Humans',
				cls: 'HUM',
				traits: ['trait_organic', 'trait_adaptive'],
				pops: 3711
			}
		]);
	});
});

describe('stations', () => {
	// Shapes as in the 2200.12.01 save: the Sol starport with a shipyard, two ships queued.
	const raw = {
		countryId: 0,
		deposits: {},
		systems: {
			'380': { name: { key: 'NAME_Sol' }, starbases: 0 },
			'52': { name: { key: 'NAME_Alpha_Centauri' }, starbases: 42 }
		},
		starbases: {
			'0': {
				level: 'starbase_level_starport',
				modules: { '0': 'shipyard', '1': 'solar_panel_network' },
				buildings: { '0': 'crew_quarters' },
				build_queue: 2,
				shipyard_build_queue: 3
			},
			'9': { level: 'starbase_level_outpost', build_queue: 50 }, // someone else's
			// an outpost of the country's: its queue sits at the station ship (16778307), not at 42
			'42': { level: 'starbase_level_outpost', build_queue: 4195, station: 16778307 }
		},
		shipDesigns: {
			'2009': {
				name: { key: 'HUMAN1_SHIP_Byzantium' },
				growth_stages: [{ ship_size: 'colonizer' }]
			},
			'2197': {
				name: { key: 'S Empty', literal: true },
				growth_stages: [{ ship_size: 'corvette' }]
			}
		},
		construction: {
			queue_mgr: {
				queues: {
					'2': { owner: 0, location: { type: 0, id: 0 }, simultaneous: 1, type: 'starbase' },
					'3': {
						owner: 0,
						location: { type: 0, id: 0 },
						simultaneous: 1,
						type: 'ships',
						items: [7, 8]
					},
					'50': { owner: 4, location: { type: 0, id: 9 }, type: 'starbase' },
					'4195': { owner: 0, location: { type: 0, id: 16778307 }, type: 'starbase' },
					'60': {
						owner: 0,
						location: { type: 5, id: 12 },
						simultaneous: 2,
						type: 'ships',
						items: []
					}
				}
			},
			item_mgr: {
				items: {
					'7': {
						progress: 77,
						progress_needed: 360,
						buildable_colony_ship: { ship_design_implementation: { design: 2009 } }
					},
					'8': {
						progress: 0,
						progress_needed: 60,
						buildable_ship: { ship_design_implementation: { design: 2197 } }
					}
				}
			}
		},
		megastructures: {
			'12': { type: 'mega_shipyard_3', owner: 0, coordinate: { origin: 380 } },
			'13': { type: 'mega_shipyard_1', owner: 4 }
		}
	};

	it('lists own starbases with their queues, the shipyard and its ships named by size and design', () => {
		expect(stations(raw)).toEqual([
			{
				id: 0,
				system: 'Sol',
				systemId: 380,
				level: 'starport',
				modules: ['shipyard', 'solar_panel_network'],
				buildings: ['crew_quarters'],
				queue: [],
				slots: 1,
				shipyard: {
					slots: 1,
					queue: [
						{
							kind: 'colony_ship',
							name: 'colonizer',
							design: 'Byzantium',
							progress: 77,
							needed: 360
						},
						{ kind: 'ship', name: 'corvette', design: 'S Empty', progress: 0, needed: 60 }
					]
				},
				arkship: false
			},
			{
				id: 42,
				system: 'Alpha Centauri',
				systemId: 52,
				level: 'outpost',
				modules: [],
				buildings: [],
				queue: [],
				slots: 1,
				shipyard: null,
				arkship: false,
				stationShip: 16778307 // its station ship: an arkship's is its `Arkship.shipId`
			}
		]);
	});

	it("places a station no system lists (an arkship's) where its station ship is", () => {
		// starbase 42 left out of Alpha Centauri's list: its station ship 900 says where it is
		const moving = (ship: Record<string, unknown>) => ({
			...raw,
			systems: { ...raw.systems, '52': { ...raw.systems['52'], starbases: [] } },
			starbases: { ...raw.starbases, '42': { ...raw.starbases['42'], station: 900 } },
			ships: { '900': ship },
			fleets: { '77': { movement_manager: { coordinate: { origin: 52 } } } }
		});
		const at = (ship: Record<string, unknown>) => stations(moving(ship)).find((x) => x.id === 42);
		// its own coordinate (as the save has it: Roaming Korinth's arkship), else its fleet's
		expect(at({ fleet: 99, coordinate: { x: 67.3, y: -124.4, origin: 52 } })).toMatchObject({
			system: 'Alpha Centauri',
			systemId: 52
		});
		expect(at({ fleet: 77 })).toMatchObject({ systemId: 52 });
	});

	it('gives no shipyard where the shipyard queue is none (4294967295)', () => {
		const ark = {
			...raw,
			starbases: {
				...raw.starbases,
				'0': { ...raw.starbases['0'], shipyard_build_queue: 4294967295 }
			}
		};
		expect(stations(ark).find((x) => x.id === 0)?.shipyard).toBeNull();
	});

	it('lists own mega shipyards, with a ships queue located at them if there is one', () => {
		expect(megaShipyards(raw)).toEqual([
			{ id: 12, type: 'mega_shipyard_3', system: 'Sol', queue: [], slots: 2 }
		]);
	});
});

describe('helpers', () => {
	it('sumSources ignores non-numeric values', () => {
		expect(sumSources({ a: { energy: 1, x: 'no' }, b: { energy: 2 } })).toEqual({ energy: 3 });
		expect(sumSources(undefined)).toEqual({});
	});

	it('displayName resolves templates and strips key decoration', () => {
		expect(displayName({ key: 'NAME_Bunker' })).toBe('Bunker');
		// name-list fleets and armies like ships: the key's tail where no prescripted name says more
		expect(displayName({ key: 'NECROID1_FLEET_Vanguard' })).toBe('Vanguard');
		expect(displayName({ key: 'NECROID1_ARMY_Legion' })).toBe('Legion');
		expect(displayName({ key: 'HUMAN1_PLANET_Hope' })).toBe('Hope');
		expect(
			displayName({
				key: '%ADJECTIVE%',
				variables: [
					{ key: 'adjective', value: { key: 'SPEC_Yastun' } },
					{ key: '1', value: { key: 'Devourers' } }
				]
			})
		).toBe('Yastun Devourers');
		expect(
			displayName({
				key: 'PLANET_NAME_FORMAT',
				variables: [
					{ key: 'PARENT', value: { key: 'NAME_Barnards_Star' } },
					{ key: 'NUMERAL', value: { key: 'I', literal: true } }
				]
			})
		).toBe('Barnards Star I');
		// a ship: name and prefix; the prefix text ("UNS") lives in localisation only
		expect(
			displayName({
				key: 'PREFIX_NAME_FORMAT',
				variables: [
					{ key: 'NAME', value: { key: 'HUMAN1_SHIP_Armstrong' } },
					{ key: 'PREFIX', value: { key: 'PRESCRIPTED_ship_prefix_humans1' } }
				]
			})
		).toBe('Armstrong');
		expect(displayName({ key: 'HUMAN1_CHR_Gabriela' })).toBe('Gabriela');
		// faction names: name parts nested in %ADJ%, the outer part first (2211.07, throwaway game)
		const faction = (outer: string, inner: string) =>
			displayName({
				key: '%ADJ%',
				variables: [
					{ key: '1', value: { key: outer, variables: [{ key: '1', value: { key: inner } }] } }
				]
			});
		expect(faction('Council', 'of_Scientific_Betterment')).toBe('Council of Scientific Betterment');
		expect(faction('Strength_Through_Unity', 'Initiative')).toBe(
			'Strength Through Unity Initiative'
		);
		expect(
			displayName({
				key: 'NEW_COLONY_NAME_1',
				variables: [{ key: 'NAME', value: { key: 'NAME_Alpha_Centauri' } }]
			})
		).toBe('Alpha Centauri Prime');
		// FirstContact-MeaningfulLabels: the contact's name, its type in parentheses (roaming
		// cybergang 2215.03.03)
		expect(
			displayName({
				key: 'fc_label_drones',
				variables: [
					{
						key: 'event_target:fc_label_who.GetName',
						value: { key: 'NAME_Mineral_Extraction_Operation' }
					}
				]
			})
		).toBe('Mineral Extraction Operation (Mining Drones)');
		// a type the dashboard does not know yet: its key
		expect(
			displayName({ key: 'fc_label_newtype', variables: [{ key: 'x', value: { key: 'Foo' } }] })
		).toBe('Foo (newtype)');
	});

	it('fills a modified species’ inline template, prescripted names first', () => {
		// Yorphia 2203.10.01: the machine species and its Shroud-Forged robot offshoot
		withNames({ PRESCRIPTED_species_name_zrobots: 'Yorphid' }, () => {
			expect(speciesName({ key: 'PRESCRIPTED_species_name_zrobots' })).toBe('Yorphid');
			expect(
				speciesName({
					key: '$affix$$base$',
					variables: [
						{ key: 'base', value: { key: 'PRESCRIPTED_species_name_zrobots' } },
						{ key: 'affix', value: { key: 'Trans-' } }
					]
				})
			).toBe('Trans-Yorphid');
			expect(
				displayName({
					key: 'AofB',
					variables: [
						{ key: '1', value: { key: 'Pact' } },
						{ key: '2', value: { key: 'Fellnoll' } }
					]
				})
			).toBe('Pact of Fellnoll');
			expect(
				displayName({
					key: '$base$ $affix$',
					variables: [
						{ key: 'affix', value: { key: 'Variatus' } },
						{ key: 'base', value: { key: 'NAME_Zanthi' } }
					]
				})
			).toBe('Zanthi Variatus');
		});
	});

	it('keeps the parts inside a prescripted name part: a fallen hive’s fragments', () => {
		// roamingcybergang 2226.08.01: the data DB names `Indomitable` "Indomitable"; the game shows
		// "Indomitable Myrran Aggression" (the trade screen, 2026-11-21)
		const fragment = (head: string, noun: string) => ({
			key: '%ADJ%',
			variables: [
				{
					key: '1',
					value: {
						key: head,
						variables: [
							{
								key: '1',
								value: {
									key: '%ADJECTIVE%',
									variables: [
										{ key: 'adjective', value: { key: 'SPEC_Myrran' } },
										{ key: '1', value: { key: noun } }
									]
								}
							}
						]
					}
				}
			]
		});
		withNames(
			{ Indomitable: 'Indomitable', Forgotten: 'Forgotten', Aggression: 'Aggression' },
			() => {
				expect(displayName(fragment('Indomitable', 'Aggression'))).toBe(
					'Indomitable Myrran Aggression'
				);
				expect(displayName(fragment('Indomitable', 'Aspiration'))).toBe(
					'Indomitable Myrran Aspiration'
				);
				expect(displayName(fragment('Forgotten', 'Authority'))).toBe('Forgotten Myrran Authority');
			}
		);
	});

	it('fills a scope command the extractor kept as a placeholder', () => {
		// roamingcybergang 2226.08.01, country 98: the game's "[fotd_country.GetSpeciesName] Commune"
		withNames({ NAME_fotd_seperatists: '$fotd_country.GetSpeciesName$ Commune' }, () => {
			expect(
				displayName({
					key: 'NAME_fotd_seperatists',
					variables: [{ key: 'fotd_country.GetSpeciesName', value: { key: 'SPEC_Fellnoll' } }]
				})
			).toBe('Fellnoll Commune');
		});
	});

	it('fills a prescripted text that is a template itself', () => {
		// data DB of 2026-11-20: `AofB` = "$1$ of $2$" (a contract's issuer, Roaming Cybergang)
		const names = {
			AofB: '$1$ of $2$',
			PRESCRIPTED_species_adjective_humans1: 'Human $1$'
		};
		withNames(names, () => {
			expect(
				displayName({
					key: 'AofB',
					variables: [
						{ key: '1', value: { key: 'Pact' } },
						{ key: '2', value: { key: 'SPEC_Fellnoll_planet' } }
					]
				})
			).toBe('Pact of Fellnoll');
			expect(
				displayName({
					key: '%ADJECTIVE%',
					variables: [
						{ key: 'adjective', value: { key: 'PRESCRIPTED_species_adjective_humans1' } },
						{ key: '1', value: { key: 'Commonwealth' } }
					]
				})
			).toBe('Human Commonwealth');
		});
		expect(speciesName({ key: 'PRESCRIPTED_species_name_humans1' })).toBe('Humans');
	});
});

describe('milestone fields', () => {
	// shapes as in the 2207.03.10 save (agenda cooldowns from an AI empire's government)
	const country = {
		...raw.country,
		ruler: 318767105,
		owned_leaders: [318767105, 129],
		government: {
			type: 'gov_representative_democracy',
			authority: 'auth_democratic',
			civics: ['civic_beacon_of_liberty', 'civic_idealistic_foundation'],
			origin: 'origin_default',
			council_agenda_cooldowns: {
				council_agenda: 'agenda_arkship_engineering_military',
				start_date: '2211.08.01'
			}
		},
		ethos: { ethics: ['ethic_fanatic_egalitarian', 'ethic_xenophile'] },
		active_policies: [
			{ policy: 'diplomatic_stance', selected: 'diplo_stance_expansionist' },
			{ policy: 'war_philosophy', selected: 'unrestricted_wars' }
		],
		last_date_war_lost: '0.01.01'
	};
	const leaders = {
		'318767105': { class: 'official', name: { full_names: { key: 'Ada' } } },
		'129': { class: 'scientist', name: { full_names: { key: 'Bo' } } },
		'184549376': 'none' // a removed leader leaves this behind
	};
	const s = toSnapshot({ ...raw, country, leaders }, 'camp', NO_READING_DATA);

	it('lists all hired leaders and the ruler', () => {
		expect(s.leaderRoster).toEqual([
			{ id: 318767105, class: 'official', name: 'Ada' },
			{ id: 129, class: 'scientist', name: 'Bo' }
		]);
		expect(s.ruler).toEqual({ id: 318767105, name: 'Ada' });
	});

	it('reads agendas on cooldown, policies, government and the last lost war', () => {
		expect(s.agendasDone).toEqual(['agenda_arkship_engineering_military']);
		expect(s.policies).toEqual({
			diplomatic_stance: 'diplo_stance_expansionist',
			war_philosophy: 'unrestricted_wars'
		});
		expect(s.government).toEqual([
			'civic_beacon_of_liberty',
			'civic_idealistic_foundation',
			'ethic_fanatic_egalitarian',
			'ethic_xenophile',
			'auth_democratic'
		]);
		expect(s.governmentType).toBe('gov_representative_democracy');
		expect(s.origin).toBe('origin_default');
		expect(s.warLostDate).toBe('0.01.01');
	});

	// ASSUMED shapes: no war or trade deal seen in a save yet
	const names = { '0': 'UNE', '4': 'Tzynn', '7': 'Blorg' };
	it('reads a war from our side: goals, exhaustion and battles', () => {
		// 4.5.2, a throwaway game at 2201.09.29 (jomini reads `yes` as true); an ended war is `none`
		const w = {
			'0': {
				name: {
					key: 'war_vs_adjectives',
					variables: [
						{ key: '1', value: { key: 'UNE' } },
						{
							key: '2',
							value: {
								key: '%ADJECTIVE%',
								variables: [{ key: 'adjective', value: { key: 'SPEC_Tzynn' } }]
							}
						},
						{ key: '3', value: { key: 'War_of_Subjugation' } }
					]
				},
				start_date: '2200.06.01',
				attackers: [{ call_type: 'primary', country: 0, caller: 4294967295 }],
				defenders: [{ call_type: 'primary', country: 4, caller: 4294967295 }],
				battles: [
					{
						defenders: [0], // we attacked: the lists name each other (see wars())
						attackers: [4],
						system: 303,
						attacker_victory: true,
						date: '2201.09.10',
						attacker_losses: 0,
						defender_losses: 4,
						type: 'ships'
					}
				],
				attacker_war_goal: { type: 'wg_subjugation', war: 0, actor: 0, target: 4, win: true },
				defender_war_goal: { type: 'wg_humiliation', war: 0, actor: 4, target: 0 },
				attacker_war_exhaustion: 0.11025,
				defender_war_exhaustion: 0.0993
			},
			'1': { attackers: [{ country: 4 }], defenders: [{ country: 7 }] },
			'2': 'none'
		};
		const systems = { '303': { name: { key: 'NAME_Aldebaran' } } };
		expect(wars({ wars: w, countryId: 0, countryNames: names, systems })).toEqual([
			{
				id: '0',
				name: 'UNE - Tzynn War of Subjugation',
				start: '2200.06.01',
				enemies: ['Tzynn'],
				allies: [],
				attacker: true,
				goal: 'wg_subjugation',
				enemyGoal: 'wg_humiliation',
				exhaustion: 0.11025,
				enemyExhaustion: 0.0993,
				battles: [
					{ date: '2201.09.10', system: 'Aldebaran', type: 'ships', won: true, lost: 0, killed: 4 }
				]
			}
		]);
		expect(countryIds(w).sort()).toEqual([0, 4, 4, 7]);
	});

	it("reads our factions by support, not other empires' or dissolved ones", () => {
		// 4.5.2, the throwaway game at 2205.08.01 (an AI's factions, given to us here)
		const popFactions = {
			'0': {
				country: 0,
				type: 'cyber_creed_labor',
				name: { key: 'cyber_creed_labor' },
				support_percent: 0.28559,
				faction_approval: 0.45,
				last_month_pops: 173,
				pops_change: 3
			},
			'1': {
				country: 0,
				type: 'cyber_creed_war',
				name: { key: 'cyber_creed_war' },
				support_percent: 0.4,
				faction_approval: 0.6
			},
			'2': { country: 2, type: 'cyber_creed_research', support_percent: 0.9 },
			'3': 'none'
		};
		expect(factions({ popFactions, countryId: 0 })).toEqual([
			{
				type: 'cyber_creed_war',
				name: 'cyber creed war',
				support: 0.4,
				approval: 0.6,
				pops: null,
				change: null
			},
			{
				type: 'cyber_creed_labor',
				name: 'cyber creed labor',
				support: 0.28559,
				approval: 0.45,
				pops: 173,
				change: 3
			}
		]);
	});

	it('reads which buildings the player disabled', () => {
		// 4.5.2, the nomad game's arkship at 2201.05.01 (`buildings.2`: its Holo Theatres)
		const raw = {
			districtsDb: { '11': { type: 'district_ark_city', level: 3, zones: [7] } },
			zones: { '7': { type: 'zone_ark_city', buildings: [1, 2, 4294967295] } },
			buildings: {
				'1': { type: 'building_temple', position: 0 },
				'2': { type: 'building_holo_theatres', disabled: 'yes', position: 1 }
			}
		};
		expect(colonyDistricts(raw, [11]).districtList[0].zones).toEqual([
			{
				type: 'zone_ark_city',
				buildings: ['building_temple', 'building_holo_theatres'],
				disabled: ['building_holo_theatres']
			}
		]);
	});

	it("reads a 4.6 district's zones through its zone slots", () => {
		// 4.6.2, the Roaming Cybergang's arkship at 2259.05.27 (shortened): an empty slot's zone
		// is 4294967295
		const raw = {
			districtsDb: { '0': { type: 'district_ark_city', level: 9, zone_slots: [0, 1, 2] } },
			zoneSlots: {
				'0': { zone_slot: 'slot_city_government', zone: 0 },
				'1': { zone_slot: 'slot_ark_city_01', zone: 1 },
				'2': { zone_slot: 'slot_ark_city_02', zone: 4294967295 }
			},
			zones: {
				'0': { type: 'zone_default', buildings: [825, 1044] },
				'1': { type: 'zone_ark_research_unity', buildings: [866] }
			},
			buildings: {
				'825': { type: 'building_capital', position: 0 },
				'1044': { type: 'building_energy_nexus', position: 1 },
				'866': { type: 'building_research_lab_1', position: 0 }
			}
		};
		expect(colonyDistricts(raw, [0]).districtList[0].zones).toEqual([
			{ type: 'zone_default', buildings: ['building_capital', 'building_energy_nexus'] },
			{ type: 'zone_ark_research_unity', buildings: ['building_research_lab_1'] }
		]);
	});

	it("reads our pops' ethics as the save's lists; a gestalt has none", () => {
		// 4.5.2, the United Nations of Earth at 2202.08.01 (shortened: 17 slots in the save)
		const country = {
			ethics_distribution: [0, 0, 0, 3385, 0, 2135],
			pops_ethics_attraction: [0, 0, 0, 58873.5, 0, 17001.6],
			pops_ethics_change: [0, 0, 0, 76, 0, -45],
			ethics_attraction: [0, 0.75, 0, 4.5, 0, 1],
			pops_ethics_on_colonies: { colony: 27, num_pops: [0, 0, 0, 75], change: [0, 0, 0, 75] }
		};
		expect(ethics(country, new Map([[27, [3, {}]]]))).toEqual({
			pops: [0, 0, 0, 3385, 0, 2135],
			attraction: [0, 0, 0, 58873.5, 0, 17001.6],
			change: [0, 0, 0, 76, 0, -45],
			weight: [0, 0.75, 0, 4.5, 0, 1],
			colonies: [{ planetId: 3, pops: [0, 0, 0, 75], change: [0, 0, 0, 75] }]
		});
		expect(ethics({ type: 'default' }, new Map())).toBeNull();
	});

	it("reads our fleets' last combats, skipping the empty records", () => {
		// 4.5.2, the throwaway game's 2205.11.01 save: our corvettes against the salvagers
		const side = (country_name: string, fleet_name: string, count: number[], lost: number[]) => ({
			country_name,
			fleet_name,
			ship_size_key: ['corvette'],
			ship_size_count: count,
			ship_size_count_lost: lost
		});
		const raw = {
			country: { fleets_manager: { owned_fleets: [{ fleet: 3 }, { fleet: 4 }] } },
			fleets: {
				'3': {
					fleet_stats: {
						combat_stats: {
							fleet: side('UNE', 'Xur Ylunuh', [10], [0]),
							date: '2205.10.14',
							enemy: [side('Unscrupulous Salvagers', 'Salvage Fleet', [3], [2])]
						}
					}
				},
				'4': { fleet_stats: { combat_stats: { fleet: {}, date: '0.01.01' } } }
			}
		};
		expect(combats(raw)).toEqual([
			{
				fleetId: 3,
				fleet: 'Xur Ylunuh',
				date: '2205.10.14',
				enemy: 'Unscrupulous Salvagers',
				enemyFleets: 'Salvage Fleet',
				ships: 10,
				lost: 0,
				enemyShips: 3,
				enemyLost: 2
			}
		]);
	});

	it('reads the Galactic Community: members, the vote and the proposals with our side', () => {
		// 4.5.2, the throwaway game at 2205.07.01 (shortened)
		const raw = {
			countryId: 0,
			date: '2207.01.01',
			countries: { '0': { name: 'UNE' }, '4': { name: 'Tzynn' }, '7': { name: 'Blorg' } } as never,
			// Blorg with companion mod 0.4.0's exported weight, the others estimated from their power
			countryBlocks: {
				'0': { military_power: 1000, economy_power: 400, tech_power: 300 },
				'7': { variables: { sdash_dw: 812.5 } }
			},
			globalFlags: { galactic_market_founded: 1 },
			galcom: {
				members: [4, 0, 7],
				proposed: [2, 3],
				voting: 1,
				passed: [3],
				days: 541,
				election: 180,
				category_timers: { resolution_category_industry: '2213.12.30' },
				community_formed: '2202.01.01'
			},
			resolutions: {
				'1': {
					type: 'resolution_mutualdefense_the_readied_shield',
					country: 7,
					supporters: [7],
					opponents: [4],
					voting: { '4': '2205.05.12' }
				},
				'2': {
					type: 'resolution_divinity_comfort_the_fallen',
					country: 4,
					supporters: [4],
					opponents: [7, 0]
				},
				'3': {
					type: 'resolution_voidworm_eradication',
					country: 7,
					supporters: [7, 0],
					opponents: []
				}
			}
		};
		const g = galacticCommunity(raw);
		expect(g).toMatchObject({
			formed: '2202.01.01',
			members: ['Tzynn', 'UNE', 'Blorg'],
			member: true,
			voting: { id: 1, proposer: 'Blorg', support: ['Blorg'], oppose: ['Tzynn'], ours: null }
		});
		expect(g?.proposed.map((r) => [r.type, r.ours])).toEqual([
			['resolution_divinity_comfort_the_fallen', 'against'],
			['resolution_voidworm_eradication', 'for']
		]);
		expect(g?.passed.map((r) => r.type)).toEqual(['resolution_voidworm_eradication']);
		expect(g?.categoryTimers).toEqual({ resolution_category_industry: '2213.12.30' });
		expect(g?.globalFlags).toEqual(['galactic_market_founded']);
		expect(g?.weights).toEqual({
			UNE: { value: 2.6 * (1000 * 0.025 + 400 * 0.15 + 300 * 0.1), exact: false },
			Tzynn: { value: 0, exact: false },
			Blorg: { value: 812.5, exact: true }
		});
		// 541 days in session: 899 to go, as the game showed ("Senate is in session 899")
		expect(g?.voteEnds).toBe(addGameDays('2207.01.01', 899));
		expect(g?.nextVote).toBeNull();
		// after a vote (2214.01.01): no resolution on the floor, the recess counting down
		const recess = galacticCommunity({
			...raw,
			date: '2214.01.01',
			galcom: { ...raw.galcom, voting: undefined, days: undefined, cooldown: 719 }
		});
		expect(recess?.voteEnds).toBeNull();
		expect(recess?.nextVote).toBe(addGameDays('2214.01.01', 719));
		expect(galacticCommunity({ ...raw, galcom: undefined })).toBeNull();
	});

	it('reads our federation: laws, cohesion, members, cooldowns', () => {
		// 4.6, Roaming Cybergang 2243.08.02 (`federation.1`, abridged: action_settings, the
		// ship designs and the name's variables left out); jomini reads `yes` as true
		const fed1 = {
			name: { key: '%ADJ%' },
			federation_progression: {
				federation_type: 'research_federation',
				experience: 1124.36,
				base_cohesion: 0,
				cohesion: 100,
				laws: {
					law_category_succession_term: 'succession_term_years_40',
					law_category_centralization: 'centralization_minimal',
					law_category_voting_weight: 'vote_weight_equal'
				},
				envoy: [16777862, 83886435],
				levels: 1,
				perks: [{ level: 1, type: 'research_federation_passive' }],
				timed_modifier: {
					items: [{ modifier: 'federation_law_category_succession_term_cooldown', days: 1715 }]
				},
				succession_type: 'rotation',
				succession_term: 'years_40',
				last_succession_date: '2232.02.12',
				flags: { no_federation_fleet: 63085464, enable_federation_cooldowns: 63085464 },
				equal_voting_power: true,
				failed_vote_half_price: false
			},
			members: [0, 16777241],
			associates: [5],
			start_date: '2232.02.12',
			leader: 0
		};
		const raw = {
			countryId: 0,
			date: '2243.08.02',
			federations: { '0': { members: [16777247, 33, 34], leader: 34 }, '1': fed1 }
		};
		expect(ourFederation(raw)).toEqual({
			id: 1,
			name: '%ADJ%',
			type: 'research_federation',
			level: 1,
			experience: 1124.36,
			cohesion: 100,
			laws: {
				law_category_succession_term: 'succession_term_years_40',
				law_category_centralization: 'centralization_minimal',
				law_category_voting_weight: 'vote_weight_equal'
			},
			members: [0, 16777241],
			associates: [5],
			president: 0,
			envoys: 2,
			envoyIds: [16777862, 83886435],
			perks: ['research_federation_passive'],
			flags: ['no_federation_fleet', 'enable_federation_cooldowns'],
			cooldowns: [
				{
					modifier: 'federation_law_category_succession_term_cooldown',
					until: addGameDays('2243.08.02', 1715)
				}
			],
			equalVoting: true,
			failedVoteHalfPrice: false,
			settings: { researchAgreement: false, commercialPact: false, freeMigration: false },
			succession: { type: 'rotation', term: 'years_40', last: '2232.02.12' },
			start: '2232.02.12'
		});
		expect(ourFederation({ ...raw, countryId: 7 })).toBeNull();
	});

	it("reads our subject agreements, either side, with the subject's loyalty", () => {
		// 4.5.2, the same game at 2205.05.17: our protectorate, and an AI's scion we are not part of
		const agreement = (owner: number, target: number, preset: string) => ({
			owner,
			target,
			active_status: 'active',
			date_added: '2205.05.12',
			term_data: {
				agreement_preset: preset,
				discrete_terms: [
					{ key: 'subject_integration', value: 'subject_can_not_be_integrated' },
					{ key: 'protectorate', value: 'subject_is_protectorate' }
				],
				resource_terms: [{ key: 'resource_subsidies_basic', value: 0 }]
			},
			subject_specialization: { level: 0, experience: 0 }
		});
		const raw = {
			agreements: {
				'0': agreement(14, 16777220, 'preset_scion'),
				'1': agreement(0, 4, 'preset_protectorate')
			},
			countryId: 0,
			countries: { '4': { name: 'Tzynn' } } as never,
			loyalty: { '4': -45 },
			// the subject's block as UNE 6's Silicron Sacred Nation had it (2208.02.01, 4.5.4)
			countryBlocks: {
				'4': {
					relations_manager: {
						relation: [{ owner: 4, country: 0, relation_current: 120, trust: 28.5 }]
					},
					is_in_breach_of_any: 'yes',
					active_policies: [
						{ policy: 'diplomatic_stance', selected: 'diplo_stance_expansionist' },
						{ policy: 'fleet_doctrine', selected: 'fleet_doctrine_phalanx' }
					],
					military_power: 251.04687,
					economy_power: 522.20822,
					tech_power: 340,
					fleet_size: 20,
					used_naval_capacity: 20,
					empire_size: 101,
					num_sapient_pops: 6115,
					controlled_colonies: [7, 8, 9],
					victory_rank: 6
				}
			},
			wars: {
				'3': { name: 'Silicron War', attackers: [{ country: 9 }], defenders: [{ country: 4 }] },
				'4': { name: 'Other War', attackers: [{ country: 9 }], defenders: [{ country: 5 }] }
			}
		};
		expect(subjects(raw)).toEqual([
			{
				countryId: 4,
				name: 'Tzynn',
				weAreOverlord: true,
				preset: 'preset_protectorate',
				since: '2205.05.12',
				terms: {
					subject_integration: 'subject_can_not_be_integrated',
					protectorate: 'subject_is_protectorate'
				},
				subsidies: { resource_subsidies_basic: 0 },
				specialistLevel: 0,
				specialistExperience: 0,
				loyalty: -45,
				changed: null,
				firstCooldown: null,
				conversion: null,
				stance: {
					opinion: 120,
					trust: 28.5,
					inBreach: true,
					policies: {
						diplomatic_stance: 'diplo_stance_expansionist',
						fleet_doctrine: 'fleet_doctrine_phalanx'
					},
					wars: ['Silicron War']
				},
				power: {
					military: 251.04687,
					economy: 522.20822,
					tech: 340,
					fleetSize: 20,
					navalUsed: 20,
					empireSize: 101,
					pops: 6115,
					colonies: 3,
					victoryRank: 6
				}
			}
		]);
	});

	it('finds trade deals naming the country and reads both sides', () => {
		// 4.5.2, a throwaway game at 2200.05.01: each side lists what it gives
		const d = {
			'5': {
				first: { country: 0, recipient: 4 },
				second: {
					country: 4,
					recipient: 0,
					monthly_resources: { food: 1, consumer_goods: 1 },
					sensor_link: true
				},
				length: 10,
				date: '2200.03.08'
			},
			'6': { first: { country: 4, recipient: 7 }, second: { country: 7, recipient: 4 } }
		};
		const [deal, ...more] = tradeDeals({ tradeDeals: d, countryId: 0, countryNames: names });
		expect(more).toEqual([]);
		expect(deal).toMatchObject({
			id: '5',
			partner: 'Tzynn',
			start: '2200.03.08',
			years: 10,
			understood: true,
			gives: { monthly: {}, once: {}, other: [] },
			gets: { monthly: { food: 1, consumer_goods: 1 }, once: {}, other: ['sensor_link'] }
		});
		expect(JSON.parse(deal.raw)).toEqual(d['5']);
	});

	it('finds migration treaties by their relation flag', () => {
		// 4.5.2, a throwaway game at 2200.06.01 (jomini reads `yes` as true)
		const country = {
			relations_manager: {
				relation: [
					{ country: 16777219, commercial_pact: true, migration_access: true },
					{ country: 16777224, waystation_pact: true }
				]
			}
		};
		expect([...migrationPartners(country)]).toEqual([16777219]);
	});

	it('keeps a deal it cannot read, everything under gives.other', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const [deal] = tradeDeals({
			tradeDeals: { '1': { parties: [{ country: 0 }, { country: 4 }], energy: 3 } },
			countryId: 0,
			countryNames: names
		});
		expect(deal).toMatchObject({ understood: false, partner: 'Tzynn', years: null });
		expect(deal.gives.once).toEqual({ energy: 3 });
		expect(warn).toHaveBeenCalledOnce();
		warn.mockRestore();
	});
});

// Real save, opt-in: STELLARIS_TEST_SAVE=<path to a .sav>.
const real = process.env.STELLARIS_TEST_SAVE;
describe.skipIf(!real)('real save', () => {
	it('parses into a plausible snapshot', async () => {
		const s = toSnapshot(
			await readSave(readFileSync(real!), NO_READING_DATA),
			'real',
			NO_READING_DATA
		);
		expect(s.date).toMatch(/^\d{4}\.\d{2}\.\d{2}$/);
		expect(s.empireName).not.toBe('');
		expect(Object.keys(s.stockpile).length).toBeGreaterThan(3);
		expect(Object.keys(s.income ?? {}).length).toBeGreaterThan(3);
		expect(s.colonies.length).toBeGreaterThan(0);
		expect(s.endGameYear).toBeGreaterThan(2200);
		expect(s.empireSize).toBeGreaterThan(0);
		expect(s.starbases?.capacity).toBeGreaterThan(0);
		expect(s.progress?.research.length).toBe(3);
		expect(s.envoys?.total).toBeGreaterThan(0);
		expect(Object.values(s.leaders ?? {}).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
		expect(s.ships?.length).toBeGreaterThan(0);
		expect(s.colonies[0].happiness).toBeGreaterThan(0);
		expect(s.colonies[0].sector).not.toBeNull();
		expect(s.colonies[0].habitability).toBeGreaterThan(0);
		expect(s.colonies[0].habitability).toBeLessThanOrEqual(1);
		expect(s.governmentType).toMatch(/^gov_/);
		expect(s.origin).toMatch(/^origin_/);
		expect(s.gameVersion).toMatch(/v\d+\.\d+/);
		expect(s.dlcs?.length).toBeGreaterThan(0);
		expect(s.mods).not.toBeNull();
		expect(s.galaxy?.some((g) => g.owned && g.ownerId === s.countryId)).toBe(true);
		expect(s.firstContacts?.length).toBeGreaterThan(0);
		expect(s.relations?.length).toBeGreaterThan(0);
		expect(s.council?.length).toBeGreaterThan(0);
		expect(s.focus?.rewards.length).toBeGreaterThan(0);
		expect(s.leaderList?.length).toBeGreaterThan(0);
		// the ethic index: our pop groups name their ethics; summed per ethic they must give the
		// same ethics as the country's list read in the data DB's order, and about its counts —
		// the list runs a few pops behind (2214.02.01: materialist 4032 listed, 4042 in the groups)
		if (process.env.STELLARIS_DATA_DB && s.ethics) {
			const order = loadGameData(process.env.STELLARIS_DATA_DB).ethicOrder;
			const raw = await readSave(readFileSync(real!), NO_READING_DATA);
			const named: Record<string, number> = {};
			const ours = list(raw.country?.controlled_colonies).flatMap((c) =>
				list(raw.colonies[String(c)]?.pop_groups)
			);
			for (const id of ours) {
				const g = raw.popGroups[String(id)];
				if (!g?.ethos) continue;
				const keys = Array.isArray(g.ethos.ethics) ? g.ethos.ethics : [g.ethos.ethics];
				const pops = Array.isArray(g.ethos.pops) ? g.ethos.pops : [g.ethos.pops];
				keys.forEach((k: string, i: number) => (named[k] = (named[k] ?? 0) + Number(pops[i])));
			}
			const listed = Object.fromEntries(
				s.ethics.pops.flatMap((v, i) => (v ? [[order[i], v]] : []))
			);
			expect(Object.keys(listed).sort()).toEqual(Object.keys(named).sort());
			for (const [k, v] of Object.entries(named))
				expect(Math.abs(listed[k] - v)).toBeLessThanOrEqual(Math.max(5, v * 0.01));
		}
		console.log(
			JSON.stringify({
				leaders: s.leaders,
				ships: s.ships,
				envoys: s.envoys,
				happiness: s.colonies[0].happiness,
				strata: s.colonies[0].strata,
				automation: s.colonies[0].automation,
				defaults: s.defaultAutomation,
				market: s.market
			})
		);
		console.log(JSON.stringify({ ...s, colonies: s.colonies.slice(0, 3) }, null, 1));
	}, 30_000);
});

describe('wanderlust', () => {
	// shaped like Roaming Korinth 2204.10.01 (4.5.3): the counters as the perk set them, flags in
	// game hours (2200.01.01 = 62808000)
	const raw = (variables: Record<string, number>, flags: Record<string, number> = {}) =>
		({
			date: '2205.03.01',
			countryId: 0,
			country: {
				variables: { energy_storage: 5, ...variables },
				flags: { first_colony_finished: 62808000, ...flags }
			},
			systems: {
				'1': {
					name: { key: 'Sol' },
					flags: { galactic_landmark_system: 62808000 }
				}
			}
		}) as unknown as RawSave;

	it('is null without the perk', () => {
		expect(wanderlust(raw({}))).toBeNull();
	});

	it('reads each category and the systems an arkship counted, dated by the flag', () => {
		const w = wanderlust({
			...raw(
				{ galactic_landmark_system_count: 17, galactic_landmark_system_seen: 1 },
				{ galactic_landmark_completed: 62808000 }
			),
			systems: {
				'1': {
					name: { key: 'Sol' },
					// 2205.02.11: 5 years and 40 days after 2200.01.01, 24 hours a day. The spelling is
					// roamingcybergang 2271.11.01's (4.6.2 beta): `flag@<country>` saved as `flag<id>`
					flags: {
						galactic_landmark_system: 62808000,
						visited_by_nomad0: 62808000 + 1840 * 24,
						visited_by_nomad3: 62808000 // another nomad's visit
					}
				},
				'2': { name: { key: 'Elsewhere' }, flags: { visited_by_nomad3: 62808000 } },
				// country 10's visit: its flag starts with ours, and is not ours
				'3': { name: { key: 'Farther' }, flags: { visited_by_nomad10: 62808000 } }
			}
		} as unknown as RawSave);
		expect(w).toEqual({
			categories: [{ key: 'galactic_landmark', seen: 1, count: 17, done: true }],
			visits: [
				{ systemId: 1, system: 'Sol', date: '2205.02.11', categories: ['galactic_landmark'] }
			],
			complete: false
		});
	});
});

describe('leaderPool', () => {
	it('details the recruitable leaders, aged from their date while the save says 0', () => {
		// Roaming Korinth 2204.10.01 (4.5.3): Lougher Namnden, 33 in the game's Recruitable Leaders
		const raw = {
			date: '2204.10.01',
			country: { modules: { standard_leader_module: { leaders: [272] } } },
			leaders: {
				'272': {
					name: { full_names: { key: 'NECROID1_CHR_Lougher' } },
					class: 'official',
					level: 1,
					bonus_skill_level: 1,
					age: 0,
					date: '2171.01.01',
					date_added: '2200.01.01',
					traits: ['leader_trait_eye_for_talent']
				}
			},
			speciesDb: {},
			councilPositions: {}
		} as unknown as RawSave;
		expect(leaderPool(raw)).toMatchObject([
			{ id: 272, class: 'official', level: 1, bonus: 1, age: 33, added: '2200.01.01' }
		]);
	});
});

describe('contracts', () => {
	// Planetforgers 2214.02.01 (Proton save), trimmed: an offer, an accepted one, an internal one
	// (operator = issuer), a star journal mission (not a contract) and a gap (`21=none`).
	const missions = {
		'1': {
			mission: 'NOMAD_STAR_JOURNAL_BINARY_TRINARY',
			status: 'active',
			operator: 1,
			issuer: 4294967295
		},
		'21': 'none',
		'23': {
			mission: 'contract_colony_startup',
			days_left: 1025,
			location: { type: 4, id: 383 },
			operator: 4294967295,
			issuer: 16777227
		},
		'16777235': {
			mission: 'contract_onboard_physics_research',
			accepted_date: '2213.08.12',
			status: 'active',
			location: { type: 4, id: 303 },
			operator: 1,
			issuer: 16777219
		},
		'16777230': {
			mission: 'contract_eternal_chorus',
			days_left: 1136,
			location: { type: 4, id: 9 },
			operator: 1,
			issuer: 1
		}
	};
	const countryBlocks = {
		'1': { name: { key: 'Korinth' } },
		'16777219': { name: { key: 'Oklarr' } },
		'16777227': { name: { key: 'Vel' } }
	};
	it('reads the listed missions, offers and accepted ones', () => {
		const got = contracts({
			countryId: 1,
			missions,
			countryBlocks,
			contractIds: { available: [23, 16777230, 21], in_progress: [16777235] }
		});
		expect(got).toEqual([
			{
				id: 23,
				key: 'contract_colony_startup',
				issuer: 16777227,
				issuerName: 'Vel',
				operator: null,
				operatorName: null,
				systemId: 383,
				state: 'offered',
				daysLeft: 1025,
				accepted: null,
				pickup: null,
				dropoff: null
			},
			{
				id: 16777230,
				key: 'contract_eternal_chorus',
				issuer: 1,
				issuerName: 'Korinth',
				operator: 1,
				operatorName: 'Korinth',
				systemId: 9,
				state: 'offered',
				daysLeft: 1136,
				accepted: null,
				pickup: null,
				dropoff: null
			},
			{
				id: 16777235,
				key: 'contract_onboard_physics_research',
				issuer: 16777219,
				issuerName: 'Oklarr',
				operator: 1,
				operatorName: 'Korinth',
				systemId: 303,
				state: 'active',
				daysLeft: null,
				accepted: '2213.08.12',
				pickup: null,
				dropoff: null
			}
		]);
	});
	it("marks our transport contracts' pickup and drop-off by their flags with our id", () => {
		// shaped like 2226.08.01: Diplomatic Support of ours (country 0), planets 77 and 348
		const got = contracts({
			countryId: 0,
			missions: {
				'16777228': { mission: 'contract_diplomatic_support', operator: 0, issuer: 5 },
				'16777229': { mission: 'contract_sightseeing_tour', operator: 0, issuer: 5 },
				'16777230': { mission: 'contract_prisoner_disposal', operator: 7, issuer: 5 }
			},
			countryBlocks: {},
			contractIds: { in_progress: [16777228, 16777229, 16777230] },
			planets: {
				'77': { coordinate: { origin: 256 }, flags: { diplomatic_support_pickup_planet0: 1 } },
				'348': { coordinate: { origin: 581 }, flags: { diplomatic_support_dropoff_planet0: 1 } },
				'9': { coordinate: { origin: 12 }, flags: { sightseeing_tour_start0: 1 } },
				'10': { coordinate: { origin: 13 }, flags: { prisoner_disposal_pickup_planet7: 1 } }
			},
			systems: { '40': { flags: { sightseeing_tour_destination_system0: 1 } } }
		});
		expect(got.map((c) => [c.key, c.pickup, c.dropoff])).toEqual([
			['contract_diplomatic_support', 256, 581],
			['contract_sightseeing_tour', 12, 40],
			['contract_prisoner_disposal', null, null] // another operator's
		]);
	});
	it('an empty or missing contracts block is no contract', () => {
		expect(contracts({ countryId: 1, missions, countryBlocks, contractIds: {} })).toEqual([]);
		expect(contracts({ countryId: 1, missions, countryBlocks, contractIds: undefined })).toEqual(
			[]
		);
	});
});

describe('conditionVariablesOf', () => {
	// roamingcybergang 2259.08.11: federation 1's `members`, and the Mishar Pact (5), coordinator of
	// the Dismembered Cloud, with its counters from `country.5.variables`
	const raw = {
		countryId: 0,
		country: { variables: { cyber_individualist_society: 2, num_lcluster_clues: 5, other: 1 } },
		countryBlocks: {
			'5': {
				name: { key: 'Mishar Pact' },
				variables: {
					contract_completed: 3,
					discloud_failed: 0,
					discloud_fixed: 2,
					discloud_progress: 2,
					discloud_team: 4
				}
			},
			'7': { name: { key: 'Elsewhere' }, variables: { discloud_team: 9 } }
		},
		federations: { '1': { members: [0, 16777241, 5, 16777231] } }
	} as unknown as RawSave;

	it('keeps the tested variables of ours and of our federation members, by name', () => {
		expect(
			conditionVariablesOf(raw, [
				'cyber_individualist_society',
				'num_lcluster_clues',
				'discloud_fixed',
				'discloud_team'
			])
		).toEqual([
			{ name: 'cyber_individualist_society', value: 2, scope: 'us' },
			{ name: 'num_lcluster_clues', value: 5, scope: 'us' },
			{ name: 'discloud_fixed', value: 2, scope: 'member', owner: 'Mishar Pact' },
			{ name: 'discloud_team', value: 4, scope: 'member', owner: 'Mishar Pact' }
		]);
	});

	it('reads no other empire outside a federation', () => {
		expect(conditionVariablesOf({ ...raw, federations: {} }, ['discloud_team'])).toEqual([]);
	});
});
