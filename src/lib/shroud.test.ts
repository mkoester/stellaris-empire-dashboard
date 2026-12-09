import { describe, expect, it } from 'vitest';
import {
	accordTitle,
	attunementPath,
	clockwise,
	deedTitle,
	opposite,
	pactOptions,
	patronCards,
	shroudChanges,
	shroudHistory,
	standing,
	standingSeries
} from './shroud.ts';
import type { Federation, GameData, PatronRelation, Relation, Shroud, Snapshot } from './types.ts';

const rel = (
	patron: string,
	x: number,
	y: number,
	r: Partial<PatronRelation> = {}
): PatronRelation => ({
	patron,
	x,
	y,
	contact: 'none',
	calling: null,
	deeds: [],
	...r
});

// the throwaway game at 2206.04.01: the Composer contacted, the Instrument across from it
const composer = rel('the_composer_of_strands', 0, -1, {
	contact: 'completed',
	calling: { key: 'calling_establish_colony', tier: 1, start: '2205.12.02', completed: false },
	deeds: ['deed_host_new_species', 'deed_pass_divinity_resolution']
});
const instrument = rel('the_instrument_of_desire', 0, 1, {
	deeds: ['deed_establish_trade_agreement', 'deed_pass_industry_resolution', 'deed_uplift_species']
});
const shroud: Shroud = {
	attunement: { x: -0.1175, y: -0.215 },
	monthStart: { x: -0.1475, y: -0.065 },
	lastDelve: '2205.10.01',
	preferred: 'the_instrument_of_desire',
	patrons: [composer, instrument, rel('the_hollow_point', 0.7, 0.7)]
};
const data: GameData['shroud'] = {
	patrons: {
		the_composer_of_strands: {
			name: 'Composer of Strands',
			category: 'major_patron',
			color: '#209b35',
			covenant: 'Covenant of the Composer',
			accords: [{ kind: 'passive', name: 'Growth' }]
		}
	},
	callings: { calling_establish_colony: { name: 'Calling of Flight', tiers: { 1: 100, 2: 200 } } },
	deeds: {
		deed_host_new_species: { name: 'Hosting', attunement: 15 },
		deed_pass_divinity_resolution: { name: 'Divining', attunement: 20 },
		deed_establish_trade_agreement: { name: 'Trading', attunement: 10 },
		deed_pass_industry_resolution: { name: 'Exploiting', attunement: 20 },
		deed_uplift_species: { name: 'Uplifting', attunement: 0.1 }
	}
};

describe('the Shroud', () => {
	it("reads a standing as the game's screen: month-start attunement towards the patron", () => {
		expect(standing(shroud.monthStart, composer)).toBe(65); // the screenshot, 2206.04
	});

	it('finds the patron across the circle', () => {
		expect(opposite(shroud.patrons, composer)).toBe(instrument);
		expect(opposite(shroud.patrons, rel('x', 0, 0))).toBeNull();
	});

	it('shows contacted patrons only, with the calling, its deeds and the opposite ones negative', () => {
		const [card, ...more] = patronCards(shroud, data);
		expect(more).toEqual([]);
		expect(card).toMatchObject({
			name: 'Composer of Strands',
			standing: 65,
			calling: { name: 'Calling of Flight', tier: 1, reward: 100, completed: false },
			covenant: 'Covenant of the Composer',
			preferred: false
		});
		expect(card.positive.map((d) => [d.name, d.weight])).toEqual([
			['Divining', 20],
			['Hosting', 15]
		]);
		expect(card.negative.map((d) => [d.name, d.weight])).toEqual([
			['Exploiting', -20],
			['Trading', -10],
			['Uplifting', -0.1]
		]);
	});
});

describe('the Shroud history', () => {
	const next = (o: Partial<Shroud>, c: Partial<PatronRelation> = {}): Shroud => ({
		...shroud,
		...o,
		patrons: [{ ...composer, ...c }, instrument, rel('the_hollow_point', 0.7, 0.7)]
	});

	it('names a calling tier done and a new deed, not the standing (the chart has it)', () => {
		const after = next(
			{ monthStart: { x: -0.1475, y: -0.165 } },
			{
				calling: { ...composer.calling!, tier: 2 },
				deeds: ['deed_host_new_species', 'deed_uplift_species']
			}
		);
		expect(shroudChanges(shroud, after, '2206.05.01', data).map((e) => e.text)).toEqual([
			'Composer of Strands: Calling of Flight tier 1 done (base reward 100), now tier 2',
			"Composer of Strands's deeds: + Uplifting, − Divining"
		]);
	});

	it('a completed calling, a new contact and a delve', () => {
		const before = next({ lastDelve: null }, { contact: 'none' });
		const after = next(
			{ lastDelve: '2206.01.01' },
			{ calling: { ...composer.calling!, completed: true } }
		);
		expect(shroudChanges(before, after, '2206.02.01', data).map((e) => e.kind)).toEqual([
			'delve',
			'contact',
			'calling'
		]);
		expect(shroudChanges(shroud, after, 'd', data).find((e) => e.kind === 'calling')?.text).toBe(
			'Composer of Strands: Calling of Flight completed (base reward 100)'
		);
	});

	it('says nothing of patrons we do not know, nor of what came before the first save', () => {
		const after = next({}, {});
		after.patrons[1] = { ...instrument, deeds: ['deed_uplift_species'] };
		expect(shroudChanges(shroud, after, 'd', data)).toEqual([]);
		const snap = (date: string, sh: Shroud | null, kind = 'save') =>
			({ date, kind, shroud: sh }) as Snapshot;
		expect(
			shroudHistory(
				[
					snap('2206.01.01', shroud),
					snap('2206.01.15', null, 'log'),
					snap('2206.02.01', next({ lastDelve: '2206.01.20' }))
				],
				data
			)
		).toEqual([{ date: '2206.02.01', kind: 'delve', text: 'delve into the Shroud (2206.01.20)' }]);
	});

	it('a pact calling counts with the empires the save leaves open, less the federation’s', () => {
		const sh: Shroud = {
			...next(
				{},
				{
					calling: {
						key: 'calling_establish_research_agreement',
						tier: 1,
						start: null,
						completed: false
					}
				}
			),
			pactsOpen: { research: [5, 7, 9], commercial: [], defensive: [5], migration: [] }
		};
		const rel = (countryId: number, name: string) => ({ countryId, name }) as Relation;
		const snap = {
			relations: [rel(5, 'Vran'), rel(7, 'Bloom'), rel(9, 'Pyrrag')],
			federation: {
				members: [0, 7],
				settings: { researchAgreement: true, commercialPact: false, freeMigration: false }
			} as Federation
		};
		const hints = { hints: true, all: false };
		const card = patronCards(sh, data, snap, hints)[0];
		expect(card.calling?.options).toEqual({
			candidates: [
				{ name: 'Pyrrag', why: [] },
				{ name: 'Vran', why: [] }
			],
			federation: 1,
			never: 0
		});
		// the pacts tab's judgement: Pyrrag never (Inward Perfection), Vran short of trust
		const judged = patronCards(
			sh,
			data,
			snap,
			hints,
			() => (id) =>
				id === 9
					? { never: true, held: false, why: [] }
					: id === 5
						? { never: false, held: false, why: ['needs 20 trust (has 8)'] }
						: null
		)[0];
		expect(judged.calling?.options).toEqual({
			candidates: [{ name: 'Vran', why: ['needs 20 trust (has 8)'] }],
			federation: 1,
			never: 1
		});
		// a hint: off without the spoiler switch, which the card can still point to
		expect(patronCards(sh, data, snap)[0].calling).toMatchObject({
			options: null,
			pactCalling: true
		});
		expect(patronCards(shroud, data)[0].calling?.pactCalling).toBe(false);
		// an ally holds a defensive pact, whatever the federation's settings
		expect(
			pactOptions('defensive', { ...sh, pactsOpen: { ...sh.pactsOpen!, defensive: [7] } }, snap)
		).toEqual({
			candidates: [],
			federation: 1,
			never: 0
		});
		// read before READER 94: not known
		expect(pactOptions('research', shroud, snap)).toEqual({
			candidates: null,
			federation: 0,
			never: 0
		});
		expect(patronCards(shroud, data)[0].calling?.options).toBeNull();
	});

	it('an accord’s tooltip: what it does, its cost and cooldowns', () => {
		expect(
			accordTitle({
				kind: 'active',
				name: 'Favor',
				description: 'Consume all Favors.',
				cost: { sr_zro: 150 },
				cooldown: 3600,
				firstCooldown: 7200
			})
		).toBe(
			'Active accord: used on demand\nConsume all Favors.\nCost: 150 Zro\nCooldown: 10 years, the first 20 years after the covenant'
		);
		expect(
			accordTitle({
				kind: 'passive',
				name: 'Frenzy',
				modifiers: [
					{ key: 'army_damage_mult', value: 0.5, label: 'Army Damage', positiveIsGood: true }
				]
			})
		).toBe('Passive accord: always in effect\nArmy Damage: +50%');
	});
});

describe('the standing chart', () => {
	it('a line per contacted patron, empty before contact', () => {
		const snap = (date: string, sh: Shroud) => ({ date, kind: 'save', shroud: sh }) as Snapshot;
		const before = { ...shroud, patrons: [{ ...composer, contact: 'none' }, instrument] };
		const series = standingSeries(
			[
				snap('2206.03.01', before),
				snap('2206.04.01', shroud),
				{ date: '2206.04.15', kind: 'log', shroud: null } as unknown as Snapshot
			],
			data
		);
		expect(series.x).toEqual([2206 + 2 / 12, 2206 + 3 / 12]);
		expect(series.lines).toEqual({ 'Composer of Strands': [null, 65] });
	});
});

describe('the Shroud switches and deed tooltips', () => {
	it('every patron only with the cheat, marked as not contacted', () => {
		expect(patronCards(shroud, data).map((c) => c.key)).toEqual(['the_composer_of_strands']);
		const all = patronCards(shroud, data, undefined, { hints: false, all: true });
		expect(all.map((c) => [c.key, c.contacted])).toEqual([
			['the_instrument_of_desire', false],
			['the_hollow_point', false],
			['the_composer_of_strands', true]
		]);
	});

	it('a deed says what counts and where it moves us, its own or the opposite patron’s', () => {
		const d = {
			name: 'Battling',
			requirement: 'Destroy a ship.',
			description: 'Multiplied by the ship size.',
			attunement: 0.5
		};
		expect(deedTitle(d, 'Eater of Worlds', null)).toBe(
			'Counts: Destroy a ship.\nMultiplied by the ship size.\nEach time: +0.5 attunement towards Eater of Worlds (base, before bonuses).'
		);
		expect(deedTitle(d, 'Cradle of Souls', 'Eater of Worlds')).toMatch(
			/moves our attunement 0.5 towards Eater of Worlds, away from Cradle of Souls/
		);
	});
});

describe('the patrons’ order', () => {
	it('clockwise from north as the compass draws them, the centre last', () => {
		const at = (x: number, y: number) => clockwise({ x, y });
		// Instrument (0, 1), the NE minor, Cradle (1, 0), Composer (0, −1), Eater (−1, 0), NW minor
		expect([at(0, 1), at(0.7, 0.7), at(1, 0), at(0, -1), at(-1, 0), at(-0.7, 0.7)]).toEqual([
			0, 45, 90, 180, 270, 315
		]);
		expect(at(0, 0)).toBe(360);
		const all = patronCards(shroud, data, undefined, { hints: false, all: true });
		expect(all.map((c) => c.key)).toEqual([
			'the_instrument_of_desire',
			'the_hollow_point',
			'the_composer_of_strands'
		]);
	});
});

describe('the path through the Shroud', () => {
	it('our attunement at each save, oldest first, a repeat dropped, months from the feed skipped', () => {
		const snap = (kind: string, x: number, y: number) =>
			({ kind, shroud: { ...shroud, attunement: { x, y } } }) as Snapshot;
		expect(
			attunementPath([
				snap('save', 0, 0),
				snap('log', 9, 9),
				snap('save', 0, 0),
				snap('save', 0.1, -0.2)
			])
		).toEqual([
			{ x: 0, y: 0 },
			{ x: 0.1, y: -0.2 }
		]);
	});
});
