import { isActive, pageByName, type PageDef } from './sitemap.ts';

// The tab bar's three shapes (⚙ Menu, a profile setting): every tab in a row (`flat`), grouped as
// the game's sidebar groups its windows (`game`, F1–F10), or in groups of one's own (`custom`).
// A group's entry is a page, a panel of a page, or a custom tab; any of them may stand in as many
// groups as one likes. Pure.

export const MENU_MODES = {
	flat: 'every tab in a row',
	game: "grouped as the game's sidebar (F1–F10)",
	custom: 'groups of your own'
} as const;
export type MenuMode = keyof typeof MENU_MODES;

/** A page (`panel`: one of its panels' titles), or a custom tab by id. */
export type MenuEntry = { page: string; panel?: string } | { tab: string };
/** A group: its name, and its hotkey in the game (game groups only). */
export type MenuGroup = { id: string; name: string; key?: string; entries: MenuEntry[] };

const p = (page: string, panel?: string): MenuEntry => (panel ? { page, panel } : { page });

/**
 * The game's sidebar, top to bottom, as 4.6 shows it (the user's screenshot 2026-11-28,
 * `docs/vanilla-behaviour.md`): F1–F10, then the windows without a key. Our pages go where the
 * game shows the same thing; those it has no window for go under `dashboard`. `all`,
 * `planner` and `maps` stand alone: a group of one page is a plain link.
 */
export const GAME_GROUPS: readonly MenuGroup[] = [
	{ id: 'all', name: 'all', entries: [p('all')] },
	{ id: 'planner', name: 'planner', entries: [p('planner')] },
	{ id: 'maps', name: 'maps', entries: [p('maps')] },
	{
		id: 'situation-log',
		name: 'Situation Log',
		key: 'F1',
		entries: [
			p('events'),
			p('focus'),
			p('frontier'),
			p('frontier', 'Situations'),
			p('frontier', 'Special projects'),
			p('frontier', 'Dig sites'),
			p('frontier', 'Anomalies'),
			p('relics'),
			p('archive'),
			p('astral')
		]
	},
	{
		id: 'government',
		name: 'Government',
		key: 'F2',
		entries: [
			p('government'),
			p('government', 'Council'),
			p('government', 'Council agendas'),
			p('government', 'Policies'),
			p('government', 'Edicts'),
			p('ethics'),
			p('ethics', 'Factions'),
			p('ideologies'),
			p('influence')
		]
	},
	{
		id: 'society',
		name: 'Society Management',
		key: 'F3',
		entries: [p('traditions'), p('traditions', 'Ascension perks'), p('ambitions')]
	},
	{
		id: 'technology',
		name: 'Technology',
		key: 'F4',
		entries: [
			p('tech'),
			p('tech', 'Tech tree'),
			p('tech', 'Research bonuses and how they stack'),
			p('trade-offs')
		]
	},
	{
		id: 'leaders',
		name: 'Leaders',
		key: 'F5',
		entries: [p('leaders'), p('government', 'Council'), p('all', 'Leaders')]
	},
	{
		id: 'species',
		name: 'Species',
		key: 'F6',
		entries: [
			p('species'),
			p('ethics', "Our pops' ethics"),
			p('migration'),
			p('pacts', 'Our species abroad'),
			p('slave market')
		]
	},
	{
		id: 'colonies',
		name: 'Colonies and Sectors',
		key: 'F7',
		entries: [
			p('colonies'),
			p('colony'),
			p('all', 'Sectors'),
			p('growth'),
			p('jobs'),
			p('bonuses'),
			p('produce'),
			p('resources')
		]
	},
	{
		id: 'expansion',
		name: 'Expansion Planner',
		key: 'F8',
		entries: [
			p('expansion'),
			p('map'),
			p('systems'),
			p('starbases', 'Starbase planner'),
			p('megastructures')
		]
	},
	{
		id: 'fleets',
		name: 'Fleet Management',
		key: 'F9',
		entries: [
			p('fleets'),
			p('fleets', 'Ship designs'),
			p('starbases'),
			p('all', 'Fleets underway'),
			p('all', 'Civilian ships')
		]
	},
	{
		id: 'contacts',
		name: 'Contacts',
		key: 'F10',
		entries: [
			p('contacts'),
			p('diplomacy'),
			p('pacts'),
			p('subjects'),
			p('galcom'),
			p('federation'),
			p('contracts'),
			p('highway'),
			// the game shows the Shroud in Contacts (the user, 2026-12-09)
			p('shroud'),
			p('history')
		]
	},
	{
		id: 'discoveries',
		name: 'Discoveries',
		entries: [
			p('frontier', 'Still to gain'),
			p('frontier', 'Precursors'),
			p('relics'),
			p('archive'),
			p('astral')
		]
	},
	{ id: 'claims', name: 'Claims', entries: [p('contacts', 'Claims'), p('systems')] },
	{
		id: 'market',
		name: 'Market',
		entries: [p('market'), p('trade'), p('trade deals'), p('slave market')]
	},
	{
		id: 'dashboard',
		name: 'dashboard',
		entries: [p('galaxy'), p('mods'), p('dlc'), p('about')]
	}
];

const ID = /^[\w-]{1,40}$/;

/** One entry if well-formed and naming a known page and panel (custom tabs: any id). */
function parseEntry(v: unknown): MenuEntry | null {
	const o = v as { page?: unknown; panel?: unknown; tab?: unknown } | null;
	if (typeof o?.tab === 'string') return ID.test(o.tab) ? { tab: o.tab } : null;
	if (typeof o?.page !== 'string') return null;
	const page = pageByName(o.page);
	if (!page || page.menu === false) return null;
	if (o.panel === undefined) return { page: page.name };
	return typeof o.panel === 'string' && page.panels.includes(o.panel)
		? { page: page.name, panel: o.panel }
		: null;
}

export const parseMenuMode = (v: unknown): MenuMode | null =>
	typeof v === 'string' && v in MENU_MODES ? (v as MenuMode) : null;

/**
 * The groups if `v` is a list of them; names trimmed, entries of pages or panels that no longer
 * exist dropped (a renamed panel), a group with a repeated id refused.
 */
export function parseMenuGroups(v: unknown): MenuGroup[] | null {
	if (!Array.isArray(v)) return null;
	const out: MenuGroup[] = [];
	for (const g of v) {
		if (typeof g?.id !== 'string' || !ID.test(g.id) || out.some((o) => o.id === g.id)) return null;
		if (typeof g.name !== 'string' || !Array.isArray(g.entries)) return null;
		out.push({
			id: g.id,
			name: g.name.trim().slice(0, 40) || 'group',
			...(typeof g.key === 'string' && /^F\d{1,2}$/.test(g.key) ? { key: g.key } : {}),
			entries: g.entries.map(parseEntry).filter((e: MenuEntry | null): e is MenuEntry => !!e)
		});
	}
	return out;
}

/** An editable copy of the game's groups: where one's own groups start. */
export const copyGameGroups = (): MenuGroup[] => structuredClone([...GAME_GROUPS]) as MenuGroup[];

/** An entry as the menu shows it. */
export type MenuItem = {
	/** the page's tab name, or the custom tab's */
	name: string;
	/** a panel's title, shown under its page */
	panel?: string;
	page?: PageDef;
	tab?: string;
	active: boolean;
};
export type ShownGroup = { id: string; name: string; key?: string; items: MenuItem[] };

/** What the menu works with: the pages this campaign shows, the custom tabs, the path open. */
export type MenuContext = {
	pages: readonly PageDef[];
	tabs: { id: string; name: string }[];
	path: string;
};

/**
 * The groups as shown: entries whose page is not shown now (the slave market where nobody sells)
 * or whose custom tab is gone left out, then empty groups; custom tabs no group names go into a
 * last group of their own. A page entry is active on its page, a panel entry never (its page is).
 */
export function shownGroups(groups: readonly MenuGroup[], c: MenuContext): ShownGroup[] {
	const item = (e: MenuEntry): MenuItem | null => {
		if ('tab' in e) {
			const t = c.tabs.find((x) => x.id === e.tab);
			return t ? { name: t.name, tab: t.id, active: c.path === `/tab/${t.id}` } : null;
		}
		const page = c.pages.find((x) => x.name === e.page);
		if (!page) return null;
		return e.panel
			? { name: page.name, panel: e.panel, page, active: false }
			: { name: page.name, page, active: isActive(page, c.path) };
	};
	const shown = groups
		.map((g) => ({
			id: g.id,
			name: g.name,
			...(g.key ? { key: g.key } : {}),
			items: g.entries.map(item).filter((i): i is MenuItem => i !== null)
		}))
		.filter((g) => g.items.length);
	const named = new Set(
		groups.flatMap((g) => g.entries.flatMap((e) => ('tab' in e ? [e.tab] : [])))
	);
	const loose = c.tabs.filter((t) => !named.has(t.id));
	if (loose.length)
		shown.push({
			id: 'own-tabs',
			name: 'own tabs',
			items: loose.map((t) => ({ name: t.name, tab: t.id, active: c.path === `/tab/${t.id}` }))
		});
	return shown;
}

/** Whether the group holds the page open: its button is marked like an active tab. */
export const groupActive = (g: ShownGroup, path: string) =>
	g.items.some((i) => i.active || (i.page !== undefined && i.panel && isActive(i.page, path)));

/** A group of one whole page is a plain link, not a menu. */
export const singlePage = (g: ShownGroup) =>
	g.items.length === 1 && !g.items[0].panel ? g.items[0] : null;
