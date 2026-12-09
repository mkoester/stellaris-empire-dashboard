import { describe, expect, it } from 'vitest';
import { opposite, patronCards, shroudChanges, shroudHistory, standing } from './shroud.ts';
import type { GameData, PatronRelation, Shroud, Snapshot } from './types.ts';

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

	it('names a calling tier done, a new deed and the standing moved', () => {
		const after = next(
			{ monthStart: { x: -0.1475, y: -0.165 } },
			{
				calling: { ...composer.calling!, tier: 2 },
				deeds: ['deed_host_new_species', 'deed_uplift_species']
			}
		);
		expect(shroudChanges(shroud, after, '2206.05.01', data).map((e) => e.text)).toEqual([
			'Composer of Strands: Calling of Flight tier 1 done (base reward 100), now tier 2',
			"Composer of Strands's deeds: + Uplifting, − Divining",
			'standing: Composer of Strands 165 (+100)'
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

	it('marks the callings whose pact counts only the first time', () => {
		const card = patronCards(
			next(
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
			data
		)[0];
		expect(card.calling?.firstPactOnly).toBe(true);
		expect(patronCards(shroud, data)[0].calling?.firstPactOnly).toBe(false);
	});
});
