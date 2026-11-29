import { describe, expect, it } from 'vitest';
import { federationChanges } from './federationHistory.ts';
import type { Federation } from './types.ts';

// shaped like Roaming Cybergang's Research Cooperative (2232.02.12 … 2243.08.02)
const fed = (f: Partial<Federation> = {}): Federation => ({
	id: 3,
	name: 'Research Cooperative',
	type: 'research_federation',
	level: 1,
	experience: 0,
	cohesion: 100,
	laws: { law_category_succession_term: 'succession_term_years_20' },
	members: [0, 16777241],
	associates: [],
	president: 0,
	envoys: 2,
	perks: ['research_federation_passive'],
	flags: [],
	cooldowns: [],
	equalVoting: true,
	failedVoteHalfPrice: false,
	succession: { type: 'rotation', term: 'years_20', last: '2232.02.12' },
	start: '2232.02.12',
	...f
});
const fd = {
	laws: {
		succession_term_years_20: { name: '20 Years' },
		succession_term_years_40: { name: '40 Years' }
	},
	categories: { law_category_succession_term: { name: 'Succession Term', laws: [] } },
	perks: { federation_fleet_size_1: { name: 'Fleet Size', effect: null, modifiers: [] } }
} as never;
const names = (id: number) => (id === 0 ? 'us' : id === 5 ? 'Misharan Pact' : 'an empire');
const labels = (a: Federation, b: Federation) =>
	federationChanges(a, b, fd, names).map((c) => c.label);

describe('federationChanges', () => {
	it('names a passed vote by its law, old and new', () => {
		const cooled = {
			laws: { law_category_succession_term: 'succession_term_years_40' },
			cooldowns: [
				{ modifier: 'federation_law_category_succession_term_cooldown', until: '2248.05.07' }
			]
		};
		expect(labels(fed(), fed(cooled))).toEqual([
			'federation law passed: Succession Term: 20 Years → 40 Years'
		]);
	});
	it('reads a cooldown begun with the law unchanged as ≈ a failed vote', () => {
		const cooled = {
			cooldowns: [
				{ modifier: 'federation_law_category_succession_term_cooldown', until: '2248.05.07' }
			]
		};
		expect(labels(fed(), fed(cooled))).toEqual([
			'≈ federation vote failed: Succession Term (stays 20 Years)'
		]);
		// a cooldown running on is nothing new
		expect(labels(fed(cooled), fed(cooled))).toEqual([]);
	});
	it('dates a new president to the succession', () => {
		const next = fed({
			president: 16777241,
			succession: { type: 'rotation', term: 'years_20', last: '2252.01.30' }
		});
		expect(federationChanges(fed(), next, fd, names)).toEqual([
			{ what: 'president', label: 'federation president: an empire', on: '2252.01.30' }
		]);
	});
	it('lists a level with its new perks, and members and associates coming and going', () => {
		const later = fed({
			level: 2,
			perks: ['research_federation_passive', 'federation_fleet_size_1'],
			members: [0],
			associates: [5]
		});
		expect(labels(fed(), later)).toEqual([
			'federation level 2: Fleet Size',
			'federation member left: an empire',
			'federation associate joined: Misharan Pact'
		]);
	});
	it('says when we are in another federation, and nothing else then', () => {
		expect(labels(fed(), fed({ id: 4, name: 'Galactic Union', level: 3 }))).toEqual([
			'federation: now in Galactic Union (left Research Cooperative)'
		]);
	});
});
