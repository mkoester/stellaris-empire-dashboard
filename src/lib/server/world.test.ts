import { describe, expect, it } from 'vitest';
import {
	body,
	claims,
	digSites,
	specialProjects,
	relations,
	stationsSeen,
	storms,
	eventChains,
	firstContactDefense,
	firstContacts,
	precursorIntel,
	surveyedPlanets,
	wormholeLinks,
	openEvents,
	delayedEvents,
	eventPicks,
	PICKS_KEPT
} from './world.ts';

describe('stationsSeen', () => {
	// shaped like 2207.03.01: fleets in `fleet.<id>.movement_manager.coordinate.origin`, a system's
	// `starbases` (4294967295 = none), the station ship's fleet in its owner's owned_fleets
	const raw = {
		countryId: 0,
		country: { fleets_manager: { owned_fleets: [{ fleet: 1 }, { fleet: 2 }, { fleet: 3 }] } },
		fleets: {
			'1': { movement_manager: { coordinate: { origin: 380 } } }, // Sol, ours
			'2': { movement_manager: { coordinate: { origin: 12 } } }, // Edellimar, no station
			'3': { movement_manager: { coordinate: { origin: 77 } } } // a foreign station
		},
		systems: {
			'380': { starbases: [0] },
			'12': { starbases: [4294967295] },
			'77': { starbases: [5] }
		},
		starbases: { '0': { station: 100 }, '5': { station: 105 } },
		ships: { '100': { fleet: 50 }, '105': { fleet: 55 } },
		fleetOwner: { '50': 0, '55': 16777220 },
		countries: {
			'16777220': {
				name: 'Helvan Assembly',
				type: 'default',
				shipset: 'avian_01',
				ethics: [],
				authority: null,
				civics: [],
				governmentType: null,
				origin: null
			}
		}
	};

	it('records the shipset of other empires’ stations where our fleets are', () => {
		expect(stationsSeen(raw, new Set([380]))).toEqual([
			{ systemId: 77, ownerId: 16777220, shipset: 'avian_01' }
		]);
	});
});

describe('wormholeLinks', () => {
	// two natural wormholes linked to each other, and a gateway (not a wormhole)
	const bypasses = [
		{ id: 6, type: 'wormhole', active: true, system: 10, links: [7] },
		{ id: 7, type: 'wormhole', active: true, system: 20, links: [6] },
		{ id: 8, type: 'gateway', active: false, system: 30, links: [6] }
	];
	it('links both ends of every wormhole pair, gateways left out', () => {
		expect([...wormholeLinks(bypasses)]).toEqual([
			[10, [20]],
			[20, [10]]
		]);
	});
});

describe('relations', () => {
	it('lists the pacts and other yes-flags of each relation as its agreements', () => {
		// 4.5.2, a throwaway game at 2200.05.01 (jomini reads `yes` as true)
		const [r] = relations({
			rivalsOfUs: [16777222],
			countries: { '16777222': { name: 'Karkato Accord' } },
			country: {
				relations_manager: {
					relation: [
						{
							owner: 0,
							country: 16777222,
							contact: true,
							defensive_pact: true,
							embassy: true,
							border_range: 396,
							trust: 50.85,
							communications: true,
							relation_current: 210
						}
					]
				}
			}
		} as never);
		expect(r).toMatchObject({
			name: 'Karkato Accord',
			opinion: 210,
			trust: 50.85,
			borderRange: 396,
			agreements: ['defensive_pact', 'embassy', 'rivals_us']
		});
	});
});

describe('claims', () => {
	// 4.5.2, the throwaway game at 2205.07.16: we claim Rasalas, an AI claims our capital system;
	// a claim between two AIs stays hidden, as in the game
	const raw = {
		countryId: 0,
		countries: { '0': { name: 'UNE' }, '7': { name: 'Blorg' }, '8': { name: 'Tzynn' } } as never,
		systems: {
			'104': {
				name: { key: 'Rasalas' },
				starbases: [5],
				claims: [{ owner: 0, date: '2205.07.01', claims: 1 }]
			},
			'1': { name: { key: 'Sol' }, claims: [{ owner: 7, date: '2205.07.01', claims: 2 }] },
			'9': { name: { key: 'Vega' }, claims: [{ owner: 8, date: '2205.07.01', claims: 1 }] }
		},
		starbases: { '5': { station: 105 } },
		ships: { '105': { fleet: 55 } },
		fleetOwner: { '55': 7 }
	};

	it('lists ours and those on our systems, with the holder and the strength', () => {
		expect(claims(raw, new Set([1]))).toEqual([
			{
				systemId: 1,
				system: 'Sol',
				holder: null,
				claimant: 'Blorg',
				ours: false,
				claims: 2,
				since: '2205.07.01'
			},
			{
				systemId: 104,
				system: 'Rasalas',
				holder: 'Blorg',
				claimant: 'UNE',
				ours: true,
				claims: 1,
				since: '2205.07.01'
			}
		]);
	});
});

describe('body', () => {
	it('marks a station on a deposit (shaped like 2207.04.02: Mars mined, planet 109 not)', () => {
		const raw = {
			countryId: 0,
			deposits: { '17': { type: 'd_minerals_3' }, '172': { type: 'd_energy_2' } },
			planets: {
				'4': {
					name: { key: 'NAME_Mars' },
					planet_class: 'pc_barren',
					deposits: [17],
					surveyed_by: [0],
					shipclass_orbital_station: 251
				},
				'109': {
					name: { key: 'NAME_X' },
					planet_class: 'pc_barren',
					deposits: [172],
					surveyed_by: 0
				}
			}
		};
		expect(body(raw, 4)).toMatchObject({
			deposits: ['d_minerals_3'],
			surveyed: true,
			station: true
		});
		expect(body(raw, 109)).toMatchObject({
			deposits: ['d_energy_2'],
			surveyed: true,
			station: false
		});
	});
	it('counts the home system surveyed: listed in surveyed_deposit_holders, not in surveyed_by', () => {
		const raw = {
			countryId: 0,
			deposits: { '2': { type: 'd_minerals_2' } },
			planets: { '2': { name: { key: 'NAME_Dutchen' }, planet_class: 'pc_broken', deposits: [2] } },
			country: {
				surveyed_deposit_holders: [
					{ type: 0, id: 2 },
					{ type: 2, id: 7 }
				]
			}
		};
		expect(body(raw, 2)?.surveyed).toBe(false);
		expect(body(raw, 2, surveyedPlanets(raw))?.surveyed).toBe(true);
		expect([...surveyedPlanets(raw)]).toEqual([2]);
	});
});

describe('digSites', () => {
	// shaped like 2226.08.01: 4294967295 = no excavator; another empire's fleet digs at a site we see
	const site = (fleet: number) => ({
		type: 'omnirelic_site',
		location: { type: 'planet', id: 7 },
		clues: 1,
		difficulty: 4,
		days_left: 51.5,
		index: 0,
		excavator_fleet: fleet
	});
	const raw = {
		countryId: 0,
		archSites: { 1: site(4), 2: site(42), 3: site(4294967295) },
		planets: { 7: { coordinate: { origin: 5 } } },
		fleetOwner: { 4: 0, 42: 16777227 }
	};
	it('marks a site excavated only by a fleet of ours', () => {
		expect(digSites(raw as never, new Set([5])).map((d) => [d.id, d.excavating])).toEqual([
			[1, true],
			[2, false],
			[3, false]
		]);
	});
	it('names the empire whose fleet digs, and whether the site shows to us', () => {
		// Roaming Cybergang 2243.08.02: The Broken Gates (site 33) and Tiyanki Grave Mound (site 2,
		// no `visible_to` at all), trimmed
		const raw = {
			countryId: 0,
			archSites: {
				33: {
					location: { type: 2, id: 7 },
					last_excavator_country: 16777225,
					excavator_fleet: 3208,
					type: 'broken_world_digsite',
					index: 0,
					clues: 5,
					last_roll: 5,
					days_left: 4,
					difficulty: 2,
					visible_to: [0, 5, 16777225, 16777234, 16777239, 16777241, 74]
				},
				2: {
					location: { type: 2, id: 7 },
					last_excavator_country: 4294967295,
					excavator_fleet: 4294967295,
					type: 'site_tiyanki_graveyard',
					index: 0,
					clues: 0,
					last_roll: 0,
					days_left: 90,
					difficulty: 3
				}
			},
			planets: { 7: { coordinate: { origin: 5 } } },
			fleetOwner: { 3208: 16777225 }
		};
		expect(
			digSites(raw as never, new Set([5])).map((d) => [d.id, d.excavatorId, d.visible])
		).toEqual([
			[2, null, false],
			[33, 16777225, true]
		]);
	});
});

describe('specialProjects', () => {
	// Roaming Cybergang 2277.10.02 (`country.events.special_project`): Wenkwort's finished in 2233
	// and is still listed, `status=completed`; the contract's is running
	const raw = {
		country: {
			events: {
				special_project: [
					{
						id: 51,
						special_project: 'WENKWORT_PROJECT',
						coordinate: { type: 2, id: 3381 },
						carrier: { type: 'planet', reference: 3381 },
						status: 'completed'
					},
					{
						id: 155,
						special_project: 'CONTRACT_ONBOARD_minerals_RESOURCE_PROJECT',
						status: 'in_progress'
					}
				]
			}
		},
		planets: {}
	} as never;
	it('leaves out a completed project', () => {
		expect(specialProjects(raw).map((p) => p.key)).toEqual([
			'CONTRACT_ONBOARD_minerals_RESOURCE_PROJECT'
		]);
	});
});

describe('storms', () => {
	it('reads a storm, its name, the systems it covers and the path ahead', () => {
		// Roaming Cybergang 2226.08.01, trimmed; `2=none` is a storm gone
		const raw = {
			countryId: 16777234,
			storms: {
				'1': {
					type: 'magnetic_storm',
					storm_current_path_index: 2,
					speed: 0.02,
					storm_days_till_next_system: 2438,
					cluster: { objects: [27, 598, 800] },
					name: { key: 'HUM1_CHR_Shibbala' },
					prefix: { key: 'STORM_PREFIX_7' },
					path: [534, 609, 800, 598, 196],
					affected_country_ids: [16777234, 36]
				},
				'2': 'none'
			}
		};
		expect(storms(raw)).toEqual([
			{
				id: 1,
				type: 'magnetic_storm',
				name: 'Hurricane Shibbala',
				systems: [27, 598, 800],
				path: [598, 196],
				daysToNext: 2438,
				speed: 0.02,
				affectsUs: true
			}
		]);
		expect(storms({ ...raw, countryId: 0 })[0].affectsUs).toBe(false);
	});
});

describe('eventChains', () => {
	it('reads running chains with their counters and the completed ones', () => {
		// in the country's `events` block (Roaming Cybergang 2231.08.01, 4.6; 2205.05.16, 4.5.4):
		// l_cluster_chain without a counter (0 clues)
		const country = {
			events: {
				event_chain: [
					{ event_chain: 'l_cluster_chain', scope: { type: 'country', id: 0 } },
					{ event_chain: 'cybrex_chain', counter: { cybrex_artifacts: 3 } }
				],
				completed_event_chain: [
					'nomad_checklist_chain',
					'contract_colony_startup_chain',
					'contract_colony_startup_chain'
				]
			}
		};
		expect(eventChains({ country })).toEqual({
			active: [
				{ key: 'l_cluster_chain', counters: {} },
				{ key: 'cybrex_chain', counters: { cybrex_artifacts: 3 } }
			],
			completed: ['nomad_checklist_chain', 'contract_colony_startup_chain']
		});
		expect(eventChains({ country: {} })).toEqual({ active: [], completed: [] });
		// not on the country itself: where the reader wrongly looked until READER 81
		expect(eventChains({ country: country.events }).active).toEqual([]);
	});
});

describe('openEvents', () => {
	// Roaming Cybergang 2240.01.01_mod (4.6.1): the Growth Splinter's Genetic Entertainment, as
	// jomini parses the top-level block (one window: an object, not a list)
	const block = {
		id: 1726,
		event: 'bio.3220',
		date: '2242.04.01',
		scope: {
			type: 'country',
			id: 0,
			opener_id: 4294967295,
			random: [0, 1028726716],
			random_allowed: true,
			from: {
				type: 'country',
				id: 0,
				opener_id: 4294967295,
				random: [0, 3907820609],
				random_allowed: true,
				from: {
					type: 'country',
					id: 0,
					opener_id: 4294967295,
					random: [0, 3919248221],
					random_allowed: true,
					saved_event_target: [
						{ type: 'country', id: 34, opener_id: 4294967295, name: 'FallenEmpireTaskOrigin' },
						{ type: 'species', id: 16777224, opener_id: 4294967295, name: 'boring_species' }
					]
				}
			}
		},
		country: 0
	};
	it('reads our open windows with the targets of their nested scopes', () => {
		expect(openEvents({ playerEvents: [block], countryId: 0 })).toEqual([
			{
				id: 'bio.3220',
				instance: 1726,
				targets: [
					{ name: 'FallenEmpireTaskOrigin', type: 'country', id: 34 },
					{ name: 'boring_species', type: 'species', id: 16777224 }
				]
			}
		]);
	});
	it("leaves out another player's window", () => {
		expect(openEvents({ playerEvents: [{ ...block, country: 3 }], countryId: 0 })).toEqual([]);
		expect(openEvents({ playerEvents: [], countryId: 0 })).toEqual([]);
	});
});

describe('delayedEvents', () => {
	// Roaming Cybergang 2240.01.01_mod (4.6.1), as jomini parses them: the country's
	// standard_event_module (scopes cut to their first level) and planet 293's, an AI's
	const scope = {
		type: 'country',
		id: 0,
		opener_id: 1,
		random: [0, 2222376895],
		random_allowed: true
	};
	const country = {
		modules: {
			standard_event_module: {
				delayed_event: [
					{ event: 'leviathans.315', days: 1062, scope },
					{ event: 'arkship.1', days: 241, scope },
					{ event: 'leviathans.322', days: 36, scope },
					{ event: 'sdash.2', days: 1, scope }
				]
			}
		}
	};
	const theirs = {
		owner: 16777236,
		delayed_event: { event: 'cstorms.1705', days: 26, scope: { type: 'planet', id: 293 } }
	};
	it("reads ours, soonest first, without the dashboard mod's own", () => {
		expect(delayedEvents({ country, countryId: 0, planets: { '293': theirs } })).toEqual([
			{ id: 'leviathans.322', days: 36, planetId: null },
			{ id: 'arkship.1', days: 241, planetId: null },
			{ id: 'leviathans.315', days: 1062, planetId: null }
		]);
	});
	it('and those on our planets', () => {
		expect(delayedEvents({ country: {}, countryId: 16777236, planets: { '293': theirs } })).toEqual(
			[{ id: 'cstorms.1705', days: 26, planetId: 293 }]
		);
	});
});

describe('eventPicks', () => {
	// open_player_event_selection_history.selected, Roaming Cybergang 2240.01.01_mod: 850 entries,
	// windows 524 to 1725; -22 an option code of older ones
	const history = [
		{ player_event: 525, human: -1, option: 0 },
		{ player_event: 690, human: -1, option: -22 },
		{ player_event: 1723, human: 1, option: 0 },
		{ player_event: 1725, human: 1, option: 15 }
	];
	it(`keeps the newest ${PICKS_KEPT} windows' choices`, () => {
		expect(eventPicks({ lastEventId: 1726, eventHistory: history })).toEqual({
			last: 1726,
			picks: [
				{ instance: 1723, option: 0, human: 1 },
				{ instance: 1725, option: 15, human: 1 }
			]
		});
		expect(eventPicks({ lastEventId: null, eventHistory: history })).toBeNull();
	});
});

describe('precursorIntel', () => {
	it('reads the disabled precursors, their systems and every empire’s chains', () => {
		// Roaming Cybergang 2226.08.01: only the Cybrex on, 92 systems flagged precursor_5
		const raw = {
			galaxy: { disabled_precursors: ['precursor_3', 'precursor_baol_1', 'precursor_1'] },
			systems: {
				'12': { flags: { precursor_5: 62808000, precursor_system: 62808000, hostile_system: 1 } },
				'13': { flags: { precursor_5: 62808000 } },
				'14': { flags: {} }
			},
			countryBlocks: {
				'0': {
					name: { key: 'Roaming Cybergang' },
					events: { event_chain: [{ event_chain: 'l_cluster_chain' }] }
				},
				'16777229': {
					name: { key: 'Barcalid Collective' },
					events: {
						event_chain: { event_chain: 'cybrex_chain', counter: { cybrex_artifacts: 2 } },
						completed_event_chain: ['nomad_checklist_chain']
					}
				}
			}
		};
		expect(precursorIntel(raw)).toEqual({
			disabled: ['precursor_3', 'precursor_baol_1', 'precursor_1'],
			systems: { precursor_5: [12, 13] },
			chains: [
				{
					countryId: 16777229,
					country: 'Barcalid Collective',
					key: 'cybrex_chain',
					counters: { cybrex_artifacts: 2 },
					done: false
				}
			]
		});
	});
});

describe('firstContacts', () => {
	// shaped like 2228.04.01 (roamingcybergang): the game showed Caravaneers 5 and Artisan Troupe 3
	const raw = {
		countryId: 0,
		leaders: {},
		firstContacts: {
			'274': {
				owner: 0,
				country: 49,
				location: 716,
				difficulty: 3,
				clues: 0,
				status: 'in_progress'
			},
			'275': {
				owner: 0,
				country: 43,
				location: 138,
				difficulty: 3,
				clues: 0,
				status: 'in_progress'
			},
			'1': { owner: 7, country: 0, difficulty: 7 } // someone else's contact with us
		},
		countryBlocks: {
			'49': {
				active_policies: [{ policy: 'first_contact_protocol', selected: 'first_contact_cautious' }]
			},
			'43': {
				active_policies: [{ policy: 'first_contact_protocol', selected: 'first_contact_proactive' }]
			}
		}
	};

	it("gives the difficulty the game shows: the stage's plus a cautious country's 2", () => {
		expect(
			firstContacts(raw).map((c) => [c.countryId, c.difficulty, c.defense, c.defenseExact])
		).toEqual([
			[49, 5, 2, false],
			[43, 3, 0, false]
		]);
	});

	it("takes the companion mod's export of the game's own sum (0.16.0), a missing one as 0", () => {
		const withMod = {
			...raw,
			country: { variables: { sdash_fcd_on: 1 } },
			countryBlocks: {
				'49': { ...raw.countryBlocks['49'], variables: { sdash_fcd: 4 } },
				'43': raw.countryBlocks['43'] // 0: the save leaves the variable out
			}
		};
		expect(
			firstContacts(withMod).map((c) => [c.countryId, c.difficulty, c.defense, c.defenseExact])
		).toEqual([
			[49, 7, 4, true],
			[43, 3, 0, true]
		]);
	});

	it('adds 2 for a xenophobe, fanatic or not (2228.04.09: Gimel 11, Gamma and Epsilon 7)', () => {
		const gimel = {
			ethos: { ethics: ['ethic_fanatic_xenophobe', 'ethic_pacifist'] },
			variables: { sdash_fcd: 2 } // the cautious protocol, as the mod exported it
		};
		expect(firstContactDefense(gimel, true)).toEqual({
			defense: 4,
			exact: true,
			parts: [
				{ label: 'their first contact modifiers', value: 2 },
				{ label: 'xenophobe', value: 2 }
			]
		});
		const gamma = { ethos: { ethics: ['ethic_xenophobe', 'ethic_fanatic_militarist'] } };
		expect(firstContactDefense(gamma, true).defense).toBe(2);
		expect(firstContactDefense({ ethos: { ethics: ['ethic_xenophile'] } }, true).defense).toBe(0);
	});

	it('adds nothing for a country without the policy, or unknown', () => {
		expect(firstContactDefense({ active_policies: [] }, false)).toEqual({
			defense: 0,
			exact: false,
			parts: []
		});
		expect(firstContactDefense(undefined, false)).toEqual({ defense: 0, exact: false, parts: [] });
	});
});
