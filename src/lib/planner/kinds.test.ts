import { describe, expect, it } from 'vitest';
import { upgrade } from '#lib/upgrade.ts';
import type { Colony, GalaxySystem, GameData, Snapshot } from '#lib/types.ts';
import type { Target } from './replay.ts';
import type { Upcoming } from '#lib/events.ts';
import {
	autoGoals,
	orderFocus,
	rewardLabel,
	tintOf,
	perksNeeded,
	badgeOf,
	orderResearch,
	orderTraditions,
	traditionName,
	ascensionOf,
	uniquePerks,
	suggestionLimit,
	suggestionVisible,
	check,
	dueOf,
	nextTradition,
	share,
	groupOf,
	label,
	unavailable,
	validTarget,
	type LabelCtx,
	type PlanCtx
} from './kinds.ts';

const colony = (planetId: number, extra: Partial<Colony> = {}) =>
	({
		planetId,
		name: `Colony ${planetId}`,
		colonizing: false,
		districtList: [],
		buildQueue: [],
		...extra
	}) as Colony;

const save = (s: Partial<Snapshot> = {}): Snapshot =>
	upgrade({
		kind: 'save',
		campaign: 'c',
		date: '2210.01.01',
		countryId: 0,
		progress: {
			research: [{ area: 'physics', tech: 'tech_b', progress: 10 }],
			researched: ['tech_a'],
			agenda: null,
			traditionsTaken: 0,
			nextElection: null,
			costSettings: { technology: 1, traditions: 1 }
		},
		...s
	});

const system = (id: number, extra: Partial<GalaxySystem> = {}): GalaxySystem => ({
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
	...extra
});

const data = {
	techs: {
		tech_a: { name: 'A', cost: 1, area: 'physics', tier: 1 },
		tech_c: { name: 'C', cost: 1, area: 'physics', tier: 1 }
	},
	techRequirements: {
		tech_c: { prerequisites: [], potential: { never: true }, rare: false, dangerous: false }
	},
	traditionTrees: {},
	perks: {},
	names: { district_city: 'City District' },
	focus: { categories: {}, cards: {}, rewards: {} },
	situationTypes: {},
	eventChains: {},
	identityNames: { auth_democratic: 'Democratic' },
	anomalyCategories: {},
	civicAuthority: { civic_imperial_cult: { require: ['auth_imperial'], forbid: [] } }
} as unknown as PlanCtx['data'];

const ctx = (
	latest: Snapshot,
	galaxy: GalaxySystem[] = [],
	over: Partial<PlanCtx> = {}
): PlanCtx => ({
	latest,
	galaxy,
	data,
	possible: (p) => (p && 'never' in p ? false : true),
	reach: [],
	districtCap: () => ({ cap: 3, blocked: 1 }),
	megaFit: () => false,
	seen: { anomalies: [], digSites: [], situations: [], contacts: [] },
	...over
});
const state = (
	kind: string,
	target: Record<string, string | number>,
	c: PlanCtx,
	checked = false
) => check(kind, target, checked, c).state;

describe('goal checks', () => {
	it('tech: researched, being researched, ruled out for the empire', () => {
		const c = ctx(save());
		expect(state('tech', { tech: 'tech_a' }, c)).toBe('done');
		expect(state('tech', { tech: 'tech_b' }, c)).toBe('progress');
		expect(state('tech', { tech: 'tech_c' }, c)).toBe('blocked');
	});

	it('a building not buildable yet: how to get it, or blocked without a way', () => {
		const c = ctx(save({ colonies: [colony(4)] }), [], {
			buildingNeeds: (b) =>
				b === 'building_augmentation_center'
					? { now: null, ways: ['Cyberization, Stage II'], impossible: false }
					: b === 'building_other_civics'
						? { now: false, ways: [], impossible: true }
						: null
		});
		expect(check('building_any', { building: 'building_augmentation_center' }, false, c)).toEqual({
			state: 'open',
			why: 'comes with Cyberization, Stage II'
		});
		expect(state('building', { planet: 4, building: 'building_other_civics' }, c)).toBe('blocked');
		expect(check('building', { planet: 4, building: 'building_x' }, false, c)).toEqual({
			state: 'open'
		});
	});

	it("outpost: ours by the branch's save; blocked once another empire holds it", () => {
		const s = save({
			knownSystems: [{ id: 1, name: 'S1', x: 0, y: 0, owned: true, capital: false, lanes: [] }]
		});
		const c = ctx(s, [system(1), system(2, { ownerId: 5 }), system(3)]);
		expect(state('outpost', { system: 1 }, c)).toBe('done');
		expect(state('outpost', { system: 2 }, c)).toBe('blocked');
		expect(state('outpost', { system: 3 }, c)).toBe('open');
	});

	it('colony: settling, settled, taken by someone else', () => {
		const galaxy = [
			system(1, {
				bodies: [
					{
						id: 10,
						name: 'P',
						class: 'pc_arid',
						size: 16,
						star: false,
						moonOf: null,
						ownerId: 7,
						colonized: true,
						deposits: [],
						anomaly: null,
						dist: 1
					}
				]
			})
		];
		expect(
			state('colony', { planet: 4 }, ctx(save({ colonies: [colony(4, { colonizing: true })] })))
		).toBe('progress');
		expect(state('colony', { planet: 4 }, ctx(save({ colonies: [colony(4)] })))).toBe('done');
		expect(state('colony', { planet: 10 }, ctx(save(), galaxy))).toBe('blocked');
	});

	it('districts: counted, and blocked when the cap (blockers cleared) is too low', () => {
		const s = save({
			colonies: [colony(4, { districtList: [{ type: 'district_city', built: 2, zones: [] }] })]
		});
		expect(state('district', { planet: 4, district: 'district_city', count: 2 }, ctx(s))).toBe(
			'done'
		);
		expect(state('district', { planet: 4, district: 'district_city', count: 4 }, ctx(s))).toBe(
			'progress'
		);
		expect(state('district', { planet: 4, district: 'district_city', count: 5 }, ctx(s))).toBe(
			'blocked'
		);
	});

	it('anomaly: in progress while listed, done once gone after being seen', () => {
		const listed = save({ anomalies: [{ planetId: 9, planet: 'X', systemId: 1, category: 'a' }] });
		expect(state('anomaly', { planet: 9 }, ctx(listed))).toBe('progress');
		expect(state('anomaly', { planet: 9 }, ctx(save({ anomalies: [] })))).toBe('unknown');
		const seen = { anomalies: [9], digSites: [], situations: [], contacts: [] };
		expect(state('anomaly', { planet: 9 }, ctx(save({ anomalies: [] }), [], { seen }))).toBe(
			'done'
		);
	});

	it('first contact: aborted is blocked, finished done', () => {
		const fc = (status: string) =>
			save({
				firstContacts: [
					{
						id: 1,
						countryId: 3,
						name: 'Them',
						systemId: 1,
						leaderId: null,
						leaderName: null,
						date: '',
						daysLeft: null,
						difficulty: 1,
						clues: 0,
						stage: '1',
						status
					}
				]
			});
		expect(state('contact', { country: 3 }, ctx(fc('aborted')))).toBe('blocked');
		expect(state('contact', { country: 3 }, ctx(fc('finished')))).toBe('done');
		expect(state('contact', { country: 3 }, ctx(fc('in_progress')))).toBe('open');
	});

	it('an arkship visit is done once counted (for an avoid goal: it happened)', () => {
		const s = save({
			wanderlust: {
				categories: [],
				visits: [{ systemId: 5, system: 'S5', date: '2205.01.01', categories: [] }],
				complete: false
			}
		});
		expect(check('wanderlust_visit', { system: 5 }, false, ctx(s))).toEqual({
			state: 'done',
			why: 'counted 2205.01.01'
		});
		expect(state('wanderlust_visit', { system: 6 }, ctx(s))).toBe('open');
		expect(state('wanderlust_visit', { system: 6 }, ctx(save()))).toBe('unknown');
	});

	it('an arkship visit is not needed once its category has its count (the flags then gone)', () => {
		const s = save({
			wanderlust: {
				categories: [
					{ key: 'galactic_landmark', seen: 29, count: 20, done: true },
					{ key: 'enclave', seen: 3, count: 14, done: false }
				],
				visits: [],
				complete: false
			}
		});
		const galaxy = [
			{ id: 78, wanderlust: ['galactic_landmark'] },
			{ id: 79, wanderlust: ['enclave'] }
		];
		const c = { ...ctx(s), galaxy: galaxy as never };
		expect(check('wanderlust_visit', { system: 78 }, false, c)).toEqual({
			state: 'done',
			why: 'not needed: Galactic Landmarks has its count'
		});
		expect(state('wanderlust_visit', { system: 79 }, c)).toBe('open');
	});

	it('a Wanderlust category says what we found to visit, and when it is enough', () => {
		const s = save({
			wanderlust: {
				categories: [{ key: 'enclave', seen: 1, count: 2, done: false }],
				visits: [],
				complete: false
			}
		});
		const g = (n: number) =>
			Array.from({ length: n }, (_, i) => ({ id: i, visited: true, wanderlust: ['enclave'] }));
		const at = (n: number) => ({ ...ctx(s), galaxy: g(n) as never });
		expect(check('wanderlust', { category: 'enclave' }, false, at(1))).toEqual({
			state: 'progress',
			why: '1 of 2, 0 found to visit'
		});
		expect(check('wanderlust', { category: 'enclave' }, false, at(2))?.why).toBe(
			'1 of 2, 1 found to visit: enough to finish'
		);
	});

	it('civic: held, or blocked by an authority it needs', () => {
		const s = save({ government: ['auth_democratic', 'civic_x'] });
		expect(state('identity', { key: 'civic_x' }, ctx(s))).toBe('done');
		expect(state('identity', { key: 'civic_imperial_cult' }, ctx(s))).toBe('blocked');
	});

	it('starbase level: reached, or not yet', () => {
		const st = (level: string) =>
			save({
				stations: [
					{
						id: 1,
						system: 'S1',
						systemId: 1,
						level,
						modules: [],
						buildings: [],
						queue: [],
						slots: 0,
						shipyard: null,
						arkship: false
					}
				]
			});
		expect(state('station_level', { system: 1, level: 'starport' }, ctx(st('starhold')))).toBe(
			'done'
		);
		expect(state('station_level', { system: 1, level: 'citadel' }, ctx(st('starhold')))).toBe(
			'open'
		);
	});

	it('megastructure: built and ours, or blocked when the system does not fit', () => {
		const galaxy = [system(1, { owned: true, megastructures: ['ring_world_2'] }), system(2)];
		expect(
			state('megastructure', { system: 1, structure: 'ring_world' }, ctx(save(), galaxy))
		).toBe('done');
		expect(
			state('megastructure', { system: 2, structure: 'ring_world' }, ctx(save(), galaxy))
		).toBe('blocked');
	});

	it('free goals are ticked off by hand', () => {
		expect(state('free', {}, ctx(save()))).toBe('open');
		expect(state('free', {}, ctx(save()), true)).toBe('done');
	});
});

describe('labels, groups, targets', () => {
	const names: LabelCtx = {
		data,
		system: (id) => `S${id}`,
		planet: (id) => `P${id}`,
		country: (id) => `E${id}`
	};

	it('names goals, the player’s title first', () => {
		expect(label('district', { planet: 4, district: 'district_city', count: 3 }, '', names)).toBe(
			'3 × City District on P4'
		);
		expect(label('outpost', { system: 2 }, 'chokepoint', names)).toBe('chokepoint');
		expect(groupOf('tech')).toBe('research');
		expect(groupOf('nope')).toBe('other');
	});

	it('checks targets against the kind’s fields', () => {
		expect(validTarget('survey', { system: 3 })).toBe(true);
		expect(validTarget('survey', { system: 3, extra: 1 })).toBe(false);
		expect(validTarget('tech', { tech: '' })).toBe(false);
		expect(validTarget('free', {})).toBe(true);
	});
});

describe('nomads', () => {
	const nomad = (extra: Partial<Snapshot> = {}) =>
		save({
			situations: [
				{
					id: 1,
					type: 'situation_nomad_economy',
					progress: 0,
					monthly: null,
					approach: null,
					stage: null
				}
			],
			...extra
		});

	it('build no outposts, but waystations and arkships', () => {
		expect(state('outpost', { system: 3 }, ctx(nomad(), [system(3)]))).toBe('blocked');
		expect(unavailable(nomad())).toEqual(['outpost', 'colony']);
		expect(state('colony', { planet: 4 }, ctx(nomad()))).toBe('blocked');
		expect(unavailable(save())).toEqual(['waystation', 'arkship']);
		expect(state('waystation', { system: 3 }, ctx(save(), [system(3)]))).toBe('blocked');
		expect(state('arkship', { type: 'military', count: 1 }, ctx(save()))).toBe('blocked');
	});

	it('waystation: done once a waystation of ours is there; first survey an unowned system', () => {
		const body = {
			id: 9,
			name: 'P',
			class: 'pc_barren',
			size: 5,
			star: false,
			moonOf: null,
			ownerId: null,
			colonized: false,
			deposits: [],
			anomaly: null,
			dist: 1
		};
		const unsurveyed = [system(3, { bodies: [{ ...body, surveyed: false }] })];
		expect(check('waystation', { system: 3 }, false, ctx(nomad(), unsurveyed))).toEqual({
			state: 'open',
			why: 'survey it first (1 bodies left)'
		});
		const built = nomad({
			stations: [
				{
					id: 1,
					system: 'S3',
					systemId: 3,
					level: 'waystation_1',
					modules: [],
					buildings: [],
					queue: [],
					slots: 0,
					shipyard: null,
					arkship: false
				}
			]
		});
		expect(state('waystation', { system: 3 }, ctx(built, unsurveyed))).toBe('done');
	});

	it('arkships: counted per type over every tier', () => {
		const s = nomad({
			ships: [
				{ group: 'station', size: 'military_arkship_tier_1', count: 1 },
				{ group: 'station', size: 'military_arkship_tier_2', count: 1 }
			]
		});
		expect(state('arkship', { type: 'military', count: 2 }, ctx(s))).toBe('done');
		// not yet buildable: waits on the class's tech (Next up skips it)
		expect(check('arkship', { type: 'science', count: 1 }, false, ctx(s))).toEqual({
			state: 'open',
			why: '0 of 1; needs science arkship',
			waiting: true
		});
		const researched = save().progress!;
		const able = nomad({
			ships: s.ships,
			progress: { ...researched, researched: ['tech_science_arkship'] }
		});
		expect(check('arkship', { type: 'science', count: 1 }, false, ctx(able))).toEqual({
			state: 'open',
			why: '0 of 1'
		});
	});

	it('tech: out of reach waits on what it needs; within reach does not', () => {
		const c = ctx(save());
		expect(check('tech', { tech: 'tech_z' }, false, c).waiting).toBe(true);
		expect(
			check('tech', { tech: 'tech_z' }, false, ctx(save(), [], { reach: ['tech_z'] })).waiting
		).toBeUndefined();
	});
});

describe('autoGoals', () => {
	it('lists every tradition of an adopted tree and each perk taken', () => {
		const trees = {
			traditionTrees: {
				exp: {
					name: 'Expansion',
					traditions: [
						{ key: 'tr_exp_adopt', name: 'A', role: 'adopt' },
						{ key: 'tr_exp_1', name: 'B', role: 'normal' },
						{ key: 'tr_exp_finish', name: 'F', role: 'finish' }
					]
				},
				other: { name: 'Other', traditions: [{ key: 'tr_o_adopt', name: 'O', role: 'adopt' }] }
			}
		};
		const goals = autoGoals(
			save({ traditions: ['tr_exp_adopt'], ascensionPerks: ['ap_x'] }),
			trees
		);
		expect(goals.map((g) => g.id)).toEqual([
			'auto-tr-tr_exp_adopt',
			'auto-tr-tr_exp_1',
			'auto-tr-tr_exp_finish',
			'auto-ap-ap_x'
		]);
		expect(
			state('tradition', { tradition: 'tr_exp_adopt' }, ctx(save({ traditions: ['tr_exp_adopt'] })))
		).toBe('done');
	});
});

describe('traditions in the order the game allows', () => {
	const t = (key: string, role = 'normal') => ({ key, name: key, role });
	const data = {
		traditionTrees: {
			sc: {
				name: 'Statecraft',
				traditions: [
					t('sc_adopt', 'adopt'),
					t('sc_a'),
					t('sc_b'),
					t('sc_c'),
					t('sc_finish', 'finish')
				]
			},
			cy: {
				name: 'Cybernetics',
				traditions: [t('cy_adopt', 'adopt'), t('cy_a'), t('cy_b'), t('cy_finish', 'finish')]
			}
		},
		traditionPrereqs: { sc_b: ['sc_a'] }
	};
	const g = (k: string) => ({ kind: 'tradition', target: { tradition: k } });
	const keys = (list: { target: { tradition?: unknown } }[]) => list.map((x) => x.target.tradition);

	it('auto goals: taken ones as picked, then the rest of the tree', () => {
		const out = autoGoals(save({ traditions: ['sc_adopt', 'sc_c', 'sc_a'] }), data);
		expect(out.map((x) => x.target.tradition)).toEqual([
			'sc_adopt',
			'sc_c',
			'sc_a',
			'sc_b',
			'sc_finish'
		]);
	});

	it('a planned adoption brings its tree; a planned pick its adoption and the picks it needs', () => {
		expect(autoGoals(save(), data, ['cy_adopt']).map((x) => x.target.tradition)).toEqual([
			'cy_a',
			'cy_b',
			'cy_finish'
		]);
		expect(autoGoals(save(), data, ['sc_b']).map((x) => x.target.tradition)).toEqual([
			'sc_adopt',
			'sc_a'
		]);
	});

	it('repairs an order: the finisher last, a pick after what it needs, taken ones first as picked', () => {
		// the user's stored order 2026-10-31: the finisher before a pick
		const stored = ['sc_finish', 'sc_b', 'sc_c', 'sc_a', 'sc_adopt'].map(g);
		expect(keys(orderTraditions(stored, data, []))).toEqual([
			'sc_adopt',
			'sc_c',
			'sc_a',
			'sc_b',
			'sc_finish'
		]);
		// free choices keep the plan's order: sc_c before sc_a as stored
		expect(keys(orderTraditions(['sc_adopt', 'sc_c', 'sc_a', 'sc_b'].map(g), data, []))).toEqual([
			'sc_adopt',
			'sc_c',
			'sc_a',
			'sc_b'
		]);
		expect(
			keys(orderTraditions(['sc_a', 'sc_adopt', 'sc_c'].map(g), data, ['sc_adopt', 'sc_c']))
		).toEqual(['sc_adopt', 'sc_c', 'sc_a']);
	});
});

describe('tradition labels and tier gates', () => {
	it('names a pick with its tree', () => {
		const data = {
			traditionTrees: {
				t: {
					name: 'Expansion',
					traditions: [
						{ key: 'a', name: 'A', role: 'adopt' },
						{ key: 'b', name: 'B', role: 'normal' },
						{ key: 'f', name: 'F', role: 'finish' }
					]
				}
			}
		};
		expect(['a', 'b', 'f'].map((k) => traditionName(k, data))).toEqual([
			'Expansion (adopt)',
			'Expansion: B',
			'Expansion (finished)'
		]);
	});

	it('counts the researched techs of a tier in an area', () => {
		const s = save();
		const c = ctx(s, [], {
			data: {
				...data,
				techs: { tech_a: { name: 'A', cost: 1, area: 'engineering', tier: 3 } }
			} as PlanCtx['data']
		});
		expect(check('tech_tier', { area: 'engineering', tier: 3, count: 6 }, false, c)).toEqual({
			state: 'progress',
			why: '1 of 6, 5 more'
		});
		expect(state('tech_tier', { area: 'engineering', tier: 3, count: 1 }, c)).toBe('done');
	});
});

describe('orderResearch', () => {
	it('puts each goal as early as it can go: techs of a tier before its gate, a tech after what it needs', () => {
		const techs = {
			mega: { name: 'M', cost: 1, area: 'engineering', tier: 3 },
			pre: { name: 'P', cost: 1, area: 'engineering', tier: 1 },
			alt: { name: 'A', cost: 1, area: 'engineering', tier: 1 }
		} as unknown as GameData['techs'];
		const techRequirements = {
			mega: {
				prerequisites: ['pre'],
				anyOf: [['alt', 'x']],
				potential: null,
				rare: false,
				dangerous: false
			}
		} as unknown as GameData['techRequirements'];
		const tech = (t: string) => ({ kind: 'tech', target: { tech: t } as Target });
		const gate = (tier: number) => ({
			kind: 'tech_tier',
			target: { area: 'engineering', tier, count: 6 } as Target
		});
		// the user's stored order 2026-10-31: the tech among its gates, tier 3's gate before tier 2's
		const out = orderResearch([gate(1), tech('mega'), gate(2), tech('alt'), tech('pre')], {
			techs,
			techRequirements
		});
		expect(out.map((g) => g.target.tech ?? `tier ${g.target.tier}`)).toEqual([
			'alt',
			'pre',
			'tier 1',
			'tier 2',
			'mega'
		]);
	});
});

describe('badgeOf', () => {
	it('gives techs and gates their tier, traditions their place in the tree, perks a mark', () => {
		const data = {
			techs: { t: { name: 'T', cost: 1, area: 'physics', tier: 2 } },
			traditionTrees: {
				x: {
					name: 'X',
					traditions: [
						{ key: 'a', name: 'A', role: 'adopt' },
						{ key: 'b', name: 'B', role: 'normal' },
						{ key: 'f', name: 'F', role: 'finish' }
					]
				}
			}
		} as unknown as GameData;
		expect(badgeOf('tech', { tech: 't' }, data)).toBe('T2');
		expect(badgeOf('tech_tier', { area: 'physics', tier: 3, count: 6 }, data)).toBe('T3');
		expect(['a', 'b', 'f'].map((k) => badgeOf('tradition', { tradition: k }, data))).toEqual([
			'adopt',
			'pick',
			'finisher'
		]);
		expect(badgeOf('perk', { perk: 'p' }, data)).toBe('perk');
		expect(badgeOf('outpost', { system: 1 }, data)).toBeNull();
	});
});

describe('ascension markers and suggestion lists', () => {
	const data = {
		traditionTrees: {
			ordinary: {
				name: 'Ordinary',
				traditions: [{ key: 'tr_ordinary', name: 'A', role: 'normal' }]
			},
			path: {
				name: 'Genetics',
				ascension: true,
				traditions: [{ key: 'tr_genetic', name: 'B', role: 'normal' }]
			}
		},
		pathPerks: ['ap_genetic']
	} as unknown as GameData;

	it('marks only path perks and traditions in ascension trees', () => {
		expect(ascensionOf('tradition', { tradition: 'tr_genetic' }, data)).toBe(true);
		expect(ascensionOf('tradition', { tradition: 'tr_ordinary' }, data)).toBe(false);
		expect(ascensionOf('perk', { perk: 'ap_genetic' }, data)).toBe(true);
		expect(ascensionOf('perk', { perk: 'ap_other' }, data)).toBe(false);
	});

	it('deduplicates names and picks the variant with the best-known availability', () => {
		const keys = ['defender', 'other', 'defender_nomads'];
		const names = { defender: 'Defender', other: 'Other', defender_nomads: 'Defender' };
		const availability: Record<string, boolean | null> = {
			defender: false,
			other: null,
			defender_nomads: true
		};
		expect(uniquePerks(keys, names, (key) => availability[key])).toEqual([
			'defender_nomads',
			'other'
		]);
		expect(uniquePerks(keys, names, () => null)).toEqual(['defender', 'other']);
	});

	it('does not cap tradition or perk lists', () => {
		expect(suggestionLimit('tradition')).toBe(Infinity);
		expect(suggestionLimit('perk')).toBe(Infinity);
		expect(suggestionLimit('tech')).toBe(12);
	});

	it('suggests perks only when their potential is not known to be false', () => {
		expect(suggestionVisible('perk', 'blocked')).toBe(false);
		expect(suggestionVisible('perk', 'open')).toBe(true);
		expect(suggestionVisible('perk', 'unknown')).toBe(true);
		expect(suggestionVisible('tech', 'blocked')).toBe(true);
	});
});

describe('perks', () => {
	const possible = {
		op: 'and',
		args: [
			{
				op: 'or',
				args: [
					{ leaf: 'num_ascension_perks', cmp: '>', value: '1' },
					{ leaf: 'has_origin', value: 'origin_cybernetic_creed' }
				]
			}
		]
	} as const;
	const rules = {
		ap_flesh: { potential: null, possible },
		ap_robot: { potential: { leaf: 'never', value: 'yes' }, possible: null }
	};
	const c = (perks: string[]) =>
		ctx(save({ ascensionPerks: perks }), [], {
			data: { ...data, perkRules: rules } as unknown as PlanCtx['data'],
			possible: (t) =>
				t === null
					? true
					: 'leaf' in t && t.leaf === 'never'
						? false
						: 'op' in t
							? perks.length > 1
							: true
		});

	it('may be planned before its conditions hold, with a warning', () => {
		expect(check('perk', { perk: 'ap_flesh' }, false, c(['ap_a']))).toEqual({
			state: 'open',
			why: '⚠ needs 2 ascension perks taken first (1 now)'
		});
		expect(check('perk', { perk: 'ap_flesh' }, false, c(['ap_a', 'ap_b']))).toEqual({
			state: 'open'
		});
		expect(state('perk', { perk: 'ap_robot' }, c([]))).toBe('blocked');
		expect(perksNeeded(possible as never)).toBe(2);
	});
});

describe('focus rewards', () => {
	const focus = {
		categories: { development: 'Development' },
		cards: {
			card_x: {
				category: 'development',
				tier: 1,
				name: 'X',
				hint: null,
				requirement: null,
				gives: [{ category: 'development', amount: 10 }]
			}
		},
		rewards: {
			development_rewards_1: {
				category: 'development',
				cost: 40,
				options: [{ tech: 'tech_a', when: null }]
			},
			development_rewards_2: {
				category: 'development',
				cost: 60,
				options: [{ tech: 'tech_a', when: null }]
			},
			development_rewards_3: {
				category: 'development',
				cost: 80,
				options: [
					{ tech: 'tech_battleships', when: { leaf: 'bio', value: 'no' } },
					{ tech: 'tech_stingers', when: { leaf: 'bio', value: 'yes' } }
				]
			}
		}
	};
	const fdata = {
		...data,
		focus,
		techs: {
			tech_a: { name: 'A' },
			tech_battleships: { name: 'Battleships' },
			tech_stingers: { name: 'Stingers' }
		}
	} as unknown as PlanCtx['data'];
	const at = (current: string, progress: number) =>
		ctx(
			save({
				focus: {
					priority: null,
					cards: [],
					rewards: [{ category: 'development', current, progress }]
				}
			}),
			[],
			{ data: fdata }
		);

	it('is done once its area moved past it, under way while current, else the points still to go', () => {
		expect(
			state('focus_reward', { reward: 'development_rewards_1' }, at('development_rewards_2', 25))
		).toBe('done');
		expect(
			check(
				'focus_reward',
				{ reward: 'development_rewards_2' },
				false,
				at('development_rewards_2', 25)
			)
		).toEqual({ state: 'progress', why: '25 / 60 points', percent: (100 * 25) / 60 });
		expect(
			check(
				'focus_reward',
				{ reward: 'development_rewards_3' },
				false,
				at('development_rewards_2', 25)
			)
		).toEqual({ state: 'open', why: '115 more points' });
	});

	it('is named by the option this empire gets', () => {
		const names = {
			data: fdata,
			system: String,
			planet: String,
			country: String,
			possible: (t: unknown) => (t ? (t as { value: string }).value === 'yes' : true)
		} as unknown as LabelCtx;
		expect(rewardLabel('development_rewards_3', names)).toBe('Development tier 3: Stingers');
	});

	it('badges: the area and points of a task, the area of a reward; rewards in order', () => {
		expect(badgeOf('focus_card', { card: 'card_x' }, fdata as unknown as GameData)).toBe(
			'development +10'
		);
		expect(
			tintOf('focus_reward', { reward: 'development_rewards_2' }, fdata as unknown as GameData)
		).toBe('focus-development');
		const trees = {
			techs: {},
			traditionTrees: {
				tradition_expansion: {
					name: 'Expansion',
					color: '#2db071',
					traditions: [{ key: 'tr_expansion_adopt', name: 'Expansion', role: 'adopt' }]
				},
				tradition_old: { name: 'Old', traditions: [{ key: 'tr_old_1', name: 'x', role: 'pick' }] }
			}
		};
		expect(tintOf('tradition', { tradition: 'tr_expansion_adopt' }, trees)).toBe('#2db071');
		expect(tintOf('tradition', { tradition: 'tr_old_1' }, trees)).toBeNull(); // an older data DB
		const r = (n: number) => ({
			kind: 'focus_reward',
			target: { reward: `development_rewards_${n}` } as Target
		});
		expect(orderFocus([r(3), r(1), r(2)]).map((g) => g.target.reward)).toEqual([
			'development_rewards_1',
			'development_rewards_2',
			'development_rewards_3'
		]);
	});
});

describe('how far a goal has come, and when it is due', () => {
	const percent = (kind: string, target: Target, c: PlanCtx) =>
		check(kind, target, false, c).percent;

	it('share: a percentage below 100, none without a total', () => {
		expect(share(10, 40)).toBe(25);
		expect(share(50, 40)).toBe(100);
		expect(share(-1, 40)).toBe(0);
		expect(share(5, 0)).toBeUndefined();
		expect(share(5, null)).toBeUndefined();
	});

	it("tech: the points of the empire's cost, being researched or kept from before", () => {
		const c = ctx(save({ techKept: { tech_x: 30 } }), [], {
			techCost: () => 40,
			reach: ['tech_x']
		});
		expect(percent('tech', { tech: 'tech_b' }, c)).toBe(25);
		expect(check('tech', { tech: 'tech_x' }, false, c)).toEqual({
			state: 'open',
			why: 'within reach',
			percent: 75
		});
		// nothing yet: no percentage on an open tech, 0 on one being researched
		expect(percent('tech', { tech: 'tech_a2' }, ctx(save(), [], { reach: ['tech_a2'] }))).toBe(
			undefined
		);
		expect(percent('tech', { tech: 'tech_b' }, ctx(save({ techKept: {} })))).toBe(0);
	});

	it('builds: the queued item, on a colony or a starbase; a colony by its settlers', () => {
		const q = (name: string, progress: number) => ({ kind: 'x', name, progress, needed: 200 });
		const s = save({
			colonies: [
				colony(4, {
					buildQueue: [q('district_city', 50), q('building_lab', 150)],
					districtList: [{ type: 'district_city', built: 1, zones: [] }]
				}),
				colony(5, { buildQueue: [q('building_lab', 20)] }),
				colony(6, { colonizing: true, pops: 40 })
			]
		});
		const c = ctx(s);
		expect(check('district', { planet: 4, district: 'district_city', count: 3 }, false, c)).toEqual(
			{
				state: 'progress',
				why: '1 of 3, the next one',
				percent: 25
			}
		);
		expect(percent('building', { planet: 4, building: 'building_lab' }, c)).toBe(75);
		expect(percent('building_any', { building: 'building_lab' }, c)).toBe(75); // the furthest
		expect(percent('colony', { planet: 6 }, c)).toBe(40);
	});

	it('due: the matching upcoming event, the earliest build first', () => {
		const up = [
			{ kind: 'research', ref: 'tech:tech_b', date: '2211.03.01' },
			{ kind: 'construction', what: 'building_lab', planetId: 4, date: '2210.06.01' },
			{ kind: 'construction', what: 'building_lab', planetId: 5, date: '2210.04.01' },
			{ kind: 'colonization', planetId: 6, date: '2210.09.01' }
		] as Upcoming[];
		expect(dueOf('tech', { tech: 'tech_b' }, up)?.date).toBe('2211.03.01');
		expect(dueOf('building', { planet: 4, building: 'building_lab' }, up)?.date).toBe('2210.06.01');
		expect(dueOf('building_any', { building: 'building_lab' }, up)?.date).toBe('2210.04.01');
		expect(dueOf('colony', { planet: 6 }, up)?.date).toBe('2210.09.01');
		expect(dueOf('tech', { tech: 'tech_a' }, up)).toBeNull();
		expect(dueOf('outpost', { system: 1 }, up)).toBeNull();
	});
});

describe('nextTradition', () => {
	const tdata = {
		traditionTrees: {
			tr_x: {
				traditions: [
					{ key: 'tr_x_adopt', role: 'adopt' },
					{ key: 'tr_x_1', role: 'tradition' },
					{ key: 'tr_x_finish', role: 'finish' }
				]
			}
		}
	} as unknown as Pick<GameData, 'traditionTrees'>;
	const r = (
		tradition: string,
		state: 'done' | 'open' | 'unknown' = 'open',
		kind = 'tradition'
	) => ({
		kind,
		target: { tradition },
		state
	});

	it('is the first open adoption or tradition, never a finish', () => {
		expect(nextTradition([r('tr_x_adopt', 'done'), r('tr_x_1')], tdata)).toBe(1);
		expect(nextTradition([r('tr_x_finish'), r('tr_x_1')], tdata)).toBe(1);
		expect(nextTradition([r('p', 'open', 'perk'), r('tr_x_adopt')], tdata)).toBe(1);
	});
	it('-1 with nothing open', () => {
		expect(nextTradition([r('tr_x_adopt', 'done'), r('tr_x_1', 'unknown')], tdata)).toBe(-1);
	});
});

describe('federation goals', () => {
	const fed = {
		id: 1,
		name: 'Union',
		type: 'research_federation',
		level: 1,
		experience: 1124,
		cohesion: 100,
		laws: { law_category_centralization: 'centralization_minimal' },
		members: [0, 7],
		associates: [],
		president: 0,
		envoys: 2,
		perks: [],
		flags: [],
		cooldowns: [],
		equalVoting: true,
		failedVoteHalfPrice: false,
		succession: { type: null, term: null, last: null },
		start: null
	};
	const fdata = {
		...data,
		federations: {
			types: { research_federation: { name: 'Research Cooperative' } },
			categories: {},
			laws: {
				centralization_minimal: { name: 'Minimal', category: 'law_category_centralization' },
				centralization_low: { name: 'Low', category: 'law_category_centralization' },
				vote_weight_diplomatic: { name: 'Diplomatic', category: 'law_category_voting_weight' }
			},
			perks: {},
			actions: {}
		}
	} as unknown as PlanCtx['data'];
	const plan = {
		president: false,
		nextLevel: { level: 2, experience: 3000 },
		laws: {
			centralization_low: { state: 'proposable' as const, outlook: '≈ passes: 2 for, 0 against' },
			vote_weight_diplomatic: { state: 'centralization' as const, needs: 3, outlook: null }
		},
		offers: { 9: { total: 12.4, kind: 'invite' } },
		typeAllowed: { hegemony_federation: false, trade_federation: true }
	};
	const c = (federation: typeof fed | null) =>
		ctx(save({ federation }), [], { data: fdata, federation: plan });

	it('law: in force, proposable with its outlook, waiting for centralization, no federation', () => {
		expect(check('federation_law', { law: 'centralization_minimal' }, false, c(fed)).state).toBe(
			'done'
		);
		expect(check('federation_law', { law: 'centralization_low' }, false, c(fed))).toEqual({
			state: 'open',
			why: '≈ passes: 2 for, 0 against'
		});
		expect(check('federation_law', { law: 'vote_weight_diplomatic' }, false, c(fed))).toEqual({
			state: 'open',
			waiting: true,
			why: 'needs centralization 3'
		});
		expect(check('federation_law', { law: 'centralization_low' }, false, c(null))).toEqual({
			state: 'blocked',
			why: 'not in a federation'
		});
	});

	it('type, level and member', () => {
		expect(state('federation_type', { type: 'research_federation' }, c(fed))).toBe('done');
		expect(state('federation_type', { type: 'hegemony_federation' }, c(fed))).toBe('blocked');
		// not the president: only the president proposes a new type
		expect(state('federation_type', { type: 'trade_federation' }, c(fed))).toBe('blocked');
		expect(state('federation_type', { type: 'trade_federation' }, c(null))).toBe('open');
		expect(check('federation_level', { tier: 2 }, false, c(fed))).toMatchObject({
			state: 'progress'
		});
		expect(state('federation_level', { tier: 1 }, c(fed))).toBe('done');
		expect(state('federation_member', { country: 7 }, c(fed))).toBe('done');
		expect(check('federation_member', { country: 9 }, false, c(fed)).why).toBe(
			'invite them: ≈ +12 acceptance'
		);
		expect(validTarget('federation_level', { tier: 3 })).toBe(true);
		expect(validTarget('federation_law', { law: 'centralization_low' })).toBe(true);
	});
});
