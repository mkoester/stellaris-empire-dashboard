import { describe, expect, it } from 'vitest';
import type { Territory } from '../territories.ts';
import {
	blocked,
	combineSystems,
	combineTerritories,
	parseMapsView,
	role,
	swap,
	tablesOf,
	toggle
} from './modes.ts';

const t = (key: string, color: string, label: string): Territory => ({
	key,
	label,
	color,
	guess: false,
	systems: [1]
});

describe('toggle and blocked', () => {
	it('fills with the first, outlines with the second, refuses a third', () => {
		let on = toggle(['empire'], 'opinion');
		expect(on).toEqual(['empire', 'opinion']);
		expect(role(on, 'empire')).toBe('fill');
		expect(role(on, 'opinion')).toBe('outline');
		expect(blocked(on, 'intel')).toMatch(/empire and opinion already colour the territories/);
		expect(toggle(on, 'intel')).toEqual(on);
		on = toggle(on, 'empire');
		expect(role(on, 'opinion')).toBe('fill');
		expect(blocked(on, 'intel')).toBeNull();
	});
	it('counts each channel apart, overlays without limit', () => {
		const on = toggle(toggle(toggle(['empire', 'opinion'], 'claims'), 'storms'), 'found');
		expect(on).toEqual(['empire', 'opinion', 'claims', 'storms', 'found']);
		expect(role(on, 'storms')).toBe('outline');
		expect(role(on, 'found')).toBeNull();
		expect(blocked(on, 'found')).toBeNull();
	});
	it('swaps fill and outline of one channel', () => {
		expect(swap(['empire', 'claims', 'opinion'], 'territory')).toEqual([
			'opinion',
			'claims',
			'empire'
		]);
		expect(swap(['empire'], 'territory')).toEqual(['empire']);
	});
});

describe('parseMapsView', () => {
	it('keeps known modes, two per channel, in order', () => {
		expect(
			parseMapsView({
				on: ['opinion', 'nope', 'intel', 'trust', 'found', 'opinion'],
				hidden: ['anomalies', 'x']
			})
		).toEqual({ on: ['opinion', 'intel', 'found'], hidden: ['anomalies'] });
	});
	it('starts with the simple map', () => {
		expect(parseMapsView(undefined)).toEqual({ on: ['empire'], hidden: [] });
		expect(parseMapsView({ on: [] })).toEqual({ on: [], hidden: [] });
	});
});

describe('combineTerritories', () => {
	const base = [t('country:1', '#111', 'Aa')];
	it('takes the fill, outlines in the second colour, says both whys', () => {
		const [x] = combineTerritories(
			[t('country:1', '#f00', 'Aa — opinion of us +40')],
			[t('country:1', '#0f0', 'Aa — intel 30')],
			base
		);
		expect(x).toMatchObject({
			color: '#f00',
			outline: '#0f0',
			label: 'Aa — opinion of us +40; outline: intel 30'
		});
	});
	it('names the plain empire colouring by its name', () => {
		const [x] = combineTerritories(base, [t('country:1', '#0f0', 'Aa — intel 30')], base);
		expect(x.label).toBe('Aa — its map colour; outline: intel 30');
	});
	it('leaves the fill alone without a second mode', () => {
		expect(combineTerritories(base, null, base)).toBe(base);
	});
});

describe('combineSystems', () => {
	it('fills from the first, rings from the second, joins their hovers', () => {
		expect(
			combineSystems(
				{ fill: { 1: '#a' }, titles: { 1: 'claimed' } },
				{ fill: { 1: '#b', 2: '#c' }, titles: { 1: 'storm', 2: 'storm' } }
			)
		).toEqual({
			fill: { 1: '#a' },
			ring: { 1: '#b', 2: '#c' },
			titles: { 1: 'claimed; storm', 2: 'storm' }
		});
	});
});

describe('tablesOf', () => {
	it('lists each table once, in the order switched on; the simple map has none', () => {
		expect(tablesOf(['empire'])).toEqual([]);
		expect(tablesOf(['opinion', 'found', 'intel', 'claims'])).toEqual([
			'empires',
			'found',
			'claims'
		]);
	});
});
