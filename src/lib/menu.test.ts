import { describe, expect, it } from 'vitest';
import {
	GAME_GROUPS,
	groupActive,
	parseMenuGroups,
	parseMenuMode,
	shownGroups,
	singlePage
} from './menu.ts';
import { PAGES, pageByName, pagesShown } from './sitemap.ts';

const all = { slaveMarket: true, tradeoffs: true, highway: true };

describe('GAME_GROUPS', () => {
	it('names only pages and panels that exist', () => {
		expect(parseMenuGroups(GAME_GROUPS)).toEqual(GAME_GROUPS);
	});
	it('holds every tab at least once', () => {
		const named = new Set(GAME_GROUPS.flatMap((g) => g.entries.map((e) => 'page' in e && e.page)));
		expect(PAGES.filter((p) => p.menu !== false && !named.has(p.name)).map((p) => p.name)).toEqual(
			[]
		);
	});
	it('keys F1 to F10 in order', () => {
		expect(GAME_GROUPS.flatMap((g) => (g.key ? [g.key] : []))).toEqual(
			Array.from({ length: 10 }, (_, i) => `F${i + 1}`)
		);
	});
});

describe('parseMenuGroups', () => {
	it('drops entries of pages or panels that are gone', () => {
		expect(
			parseMenuGroups([
				{
					id: 'g',
					name: ' mine ',
					entries: [
						{ page: 'tech' },
						{ page: 'nope' },
						{ page: 'government', panel: 'Policies' },
						{ page: 'government', panel: 'Gone' },
						{ page: 'settings' },
						{ tab: 'ab12' }
					]
				}
			])
		).toEqual([
			{
				id: 'g',
				name: 'mine',
				entries: [{ page: 'tech' }, { page: 'government', panel: 'Policies' }, { tab: 'ab12' }]
			}
		]);
	});
	it('refuses what is no list of groups', () => {
		expect(parseMenuGroups({})).toBeNull();
		expect(
			parseMenuGroups([
				{ id: 'a', name: 'x', entries: [] },
				{ id: 'a', name: 'y', entries: [] }
			])
		).toBeNull();
	});
	it('reads the mode', () => {
		expect(parseMenuMode('game')).toBe('game');
		expect(parseMenuMode('other')).toBeNull();
	});
});

describe('shownGroups', () => {
	const ctx = (path: string, flags = all) => ({
		pages: pagesShown(flags),
		tabs: [{ id: 't1', name: 'my tab' }],
		path
	});

	it('leaves out pages not shown, then groups left empty', () => {
		const groups = [
			{ id: 'a', name: 'a', entries: [{ page: 'slave market' }] },
			{ id: 'b', name: 'b', entries: [{ page: 'slave market' }, { page: 'market' }] }
		];
		const shown = shownGroups(groups, ctx('/', { ...all, slaveMarket: false }));
		expect(shown.map((g) => [g.id, g.items.map((i) => i.name)])).toEqual([
			['b', ['market']],
			['own-tabs', ['my tab']]
		]);
	});

	it('keeps a custom tab a group names out of the last group', () => {
		const shown = shownGroups([{ id: 'a', name: 'a', entries: [{ tab: 't1' }] }], ctx('/tab/t1'));
		expect(shown).toEqual([
			{ id: 'a', name: 'a', items: [{ name: 'my tab', tab: 't1', active: true }] }
		]);
	});

	it('marks the group of the page open, by its page or a panel on it', () => {
		const [g] = shownGroups(
			[
				{
					id: 'l',
					name: 'Leaders',
					entries: [{ page: 'leaders' }, { page: 'government', panel: 'Council' }]
				}
			],
			ctx('/government')
		);
		expect(g.items.map((i) => i.active)).toEqual([false, false]);
		expect(groupActive(g, '/government')).toBe(true);
		expect(groupActive(g, '/tech')).toBe(false);
	});

	it('makes a group of one page a plain link', () => {
		const [one, panel] = shownGroups(
			[
				{ id: 'a', name: 'all', entries: [{ page: 'all' }] },
				{ id: 'b', name: 'b', entries: [{ page: 'government', panel: 'Council' }] }
			],
			ctx('/')
		);
		expect(singlePage(one)).toMatchObject({ name: 'all', active: true });
		expect(singlePage(panel)).toBeNull();
	});

	it('marks a colony page active below its path', () => {
		const [g] = shownGroups(
			[{ id: 'c', name: 'c', entries: [{ page: 'colony' }] }],
			ctx('/colony/5')
		);
		expect(g.items[0].active).toBe(true);
		expect(pageByName('colony')?.prefix).toBe(true);
	});
});
