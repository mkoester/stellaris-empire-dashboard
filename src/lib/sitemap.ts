import { headingId } from './pageNav.ts';
import type { PanelId } from './settings.ts';

// Every page the dashboard has, with the titles of the panels it shows: the one list the tab bar,
// the grouped menus and the search read (`#lib/menu.ts`, `#lib/search.ts`). Pure.
// **A new tab goes here**, in the tab bar's order; **a new panel's title into its page's
// `panels`** — `sitemap.test.ts` fails on a heading of a page that is missing here. Titles are
// the static ones only: a panel named after something of the game (a species, an ideology) is
// not indexed.

/** Pages the layout shows only when its data says so (`+layout.server.ts`). */
export type PageCondition = 'slaveMarket' | 'tradeoffs' | 'highway';

export type PageDef = {
	/** the tab's name: the key of `data.empty`, menu entries and the window title */
	name: string;
	/** its route */
	path: string;
	/** the `h2` titles its panels show, in the page's order */
	panels: readonly string[];
	/** shown only when the layout data's flag of that name is on */
	when?: PageCondition;
	/** active on every path below it too (`/colony/[id]`) */
	prefix?: true;
	/** reached by its own link (⚙), not a tab: found by the search, left out of the menus */
	menu?: false;
};

/** The `all` tab's panel titles, by panel id (null: the panel has no heading). */
export const ALL_PANEL_TITLES: Record<PanelId, string | null> = {
	header: null,
	resources: null,
	upcoming: 'Upcoming',
	recommendations: 'Recommendations',
	'chart-empire-size': 'Empire size',
	'chart-pops': 'Pops',
	'chart-score': 'Score and power',
	'chart-agenda': 'Council agenda',
	'chart-research': 'Research per month',
	'chart-balance': 'Net per month',
	'chart-stockpile': 'Stockpile',
	'chart-income': 'Income per month',
	colonies: 'Colonies',
	events: 'Events',
	jobs: 'Jobs',
	'pop-resources': "Pops' resources per month",
	score: 'Score',
	leaders: 'Leaders',
	ships: 'Ships',
	edicts: 'Edicts',
	modifiers: 'Empire modifiers',
	blockers: 'Blockers to clear',
	sectors: 'Sectors',
	migration: 'Migration',
	automation: 'Automation',
	government: 'Government',
	traditions: 'Traditions',
	'fleet-movement': 'Fleets underway',
	'civilian-ships': 'Civilian ships',
	starbases: 'Starbases',
	waylines: 'Waylines',
	shipyards: 'Shipyards',
	'research-tiers': 'Research tiers',
	species: 'Species',
	expansion: 'Expansion',
	'events-resolved': 'Events resolved',
	'events-upcoming': 'Upcoming events (cheat)'
};

export const PAGES: readonly PageDef[] = [
	{
		name: 'all',
		path: '/',
		panels: Object.values(ALL_PANEL_TITLES).filter((t): t is string => t !== null)
	},
	{
		name: 'planner',
		path: '/planner',
		panels: [
			'Next up',
			'Plan',
			'Add a goal',
			'Parked',
			'History',
			'From other branches',
			'Shortcuts',
			'Potential goals'
		]
	},
	{ name: 'maps', path: '/maps', panels: ['Maps', 'Empires', 'Claims', 'Storms', 'Found'] },
	{ name: 'colonies', path: '/colonies', panels: ['Where district automation pays most'] },
	{
		name: 'colony',
		path: '/colony',
		prefix: true,
		panels: [
			'Planet',
			'Districts',
			'Build queue',
			'Jobs',
			'Resources per month',
			'Automation',
			'Pops by species',
			'Amenities, happiness and stability',
			'Room above the stability cap',
			'What-ifs',
			'Distribute Luxury Goods'
		]
	},
	{ name: 'map', path: '/map', panels: ['Found', 'Discovered galaxy'] },
	{ name: 'history', path: '/history', panels: [] },
	{ name: 'migration', path: '/migration', panels: ['Over time', 'Matrix', 'Map', 'Monthly flow'] },
	{
		name: 'expansion',
		path: '/expansion',
		panels: ['Expansion', 'Settle down', 'Waystations', 'Your waylines', 'Unlicensed waystations']
	},
	{ name: 'growth', path: '/growth', panels: ['Projection', 'Growth per colony'] },
	{
		name: 'jobs',
		path: '/jobs',
		panels: [
			'Job output bonuses and how they stack',
			'How well each colony works its jobs',
			'What a unit costs us'
		]
	},
	{ name: 'bonuses', path: '/bonuses', panels: [] },
	{ name: 'produce', path: '/produce', panels: ['Values without a market price'] },
	{
		name: 'systems',
		path: '/systems',
		panels: ['Our systems', 'What we know', 'Per month now', 'Paid once']
	},
	{ name: 'fleets', path: '/fleets', panels: ['Military fleets', 'Ship designs'] },
	{
		name: 'starbases',
		path: '/starbases',
		panels: ['Our starbases', 'Shipyards', 'Starbase planner']
	},
	{
		name: 'trade',
		path: '/trade',
		panels: [
			'Empires we talk to',
			'Trader enclaves',
			'Who would trade what',
			'What a resource costs in trade',
			'What a gift buys',
			'Specimens',
			'What they need and have to spare'
		]
	},
	{ name: 'influence', path: '/influence', panels: ['Where influence can go'] },
	{ name: 'trade deals', path: '/deals', panels: ['Running', 'Ended'] },
	{ name: 'market', path: '/market', panels: [] },
	{
		name: 'slave market',
		path: '/slaves',
		when: 'slaveMarket',
		panels: ['For sale now', 'Offered before', 'Sales']
	},
	{ name: 'resources', path: '/resources', panels: [] },
	{
		name: 'trade-offs',
		path: '/tradeoffs',
		when: 'tradeoffs',
		panels: [
			'Upcoming techs, traditions and perks',
			'Your own changes',
			'Weights',
			'Ranked by payback'
		]
	},
	{ name: 'events', path: '/events', panels: [] },
	{
		name: 'government',
		path: '/government',
		panels: ['Government', 'Council', 'Council agendas', 'Policies', 'Edicts']
	},
	{
		name: 'ethics',
		path: '/ethics',
		panels: [
			"Our pops' ethics",
			'Where they live',
			'Factions',
			'What draws pops to each ethic',
			'Governing ethics in the galaxy'
		]
	},
	{ name: 'ideologies', path: '/ideologies', panels: [] },
	{
		name: 'frontier',
		path: '/frontier',
		panels: [
			'First contacts',
			'Still to gain',
			'Stations seen',
			'Situations',
			'L-Gate',
			'Precursors',
			'Events',
			'Anomalies',
			'Dig sites',
			'Special projects',
			'First contact map'
		]
	},
	{ name: 'relics', path: '/relics', panels: ['Relics held'] },
	{ name: 'archive', path: '/archive', panels: ['What the archive gives', 'Storage'] },
	{
		name: 'astral',
		path: '/astral',
		panels: ['Astral actions', 'Astral rifts we explore', 'Astral rift types']
	},
	{ name: 'shroud', path: '/shroud', panels: ['Attunement', 'Standing', 'History'] },
	{ name: 'focus', path: '/focus', panels: ['Rewards'] },
	{
		name: 'traditions',
		path: '/traditions',
		panels: ['Adopted trees', 'Other trees', 'Ascension perks']
	},
	{ name: 'ambitions', path: '/ambitions', panels: ['Ambitions this empire could take'] },
	{
		name: 'tech',
		path: '/tech',
		panels: [
			'Researching',
			'Tech tree',
			'Research bonuses and how they stack',
			'Research tiers',
			'Offered over time'
		]
	},
	{ name: 'leaders', path: '/leaders', panels: ['Leader modifiers from the empire'] },
	{ name: 'species', path: '/species', panels: ['Choices that change a species'] },
	{
		name: 'contacts',
		path: '/contacts',
		panels: ['Relations', 'Wars', 'Fleet combats', 'Claims', 'Subjects']
	},
	{ name: 'contracts', path: '/contracts', panels: [] },
	{
		name: 'highway',
		path: '/highway',
		when: 'highway',
		panels: [
			'Our gate',
			'Gate techs',
			'In the Galactic Community',
			'The story',
			'The ring',
			'Express links',
			'What others know about the ring',
			'Terms'
		]
	},
	{
		name: 'galcom',
		path: '/galcom',
		panels: ['In force', 'Our diplomatic weight', 'Proposed', 'Proposable']
	},
	{
		name: 'federation',
		path: '/federation',
		panels: [
			'Our federation',
			'Members',
			'Perks',
			'Laws',
			'Laws: votes and treaties',
			'History',
			'Candidates',
			'Federation types'
		]
	},
	{
		name: 'diplomacy',
		path: '/diplomacy',
		panels: ['Relations graph', 'Matrix', 'Empires', 'Ethics changes seen', 'Wars']
	},
	{
		name: 'pacts',
		path: '/pacts',
		panels: ['Pacts to offer', 'Our species abroad', 'Other pacts']
	},
	{
		name: 'subjects',
		path: '/subjects',
		panels: [
			'Subject agreements',
			'Our branch offices and holdings',
			'On our colonies',
			'Branch office planner'
		]
	},
	{ name: 'megastructures', path: '/megastructures', panels: [] },
	{ name: 'galaxy', path: '/galaxy', panels: [] },
	{ name: 'mods', path: '/mods', panels: ['Changes', 'Updates'] },
	{ name: 'dlc', path: '/dlc', panels: ['Changes'] },
	{
		name: 'about',
		path: '/about',
		panels: ['Why this exists', 'Known limitations', 'Thanks', 'Licence']
	},
	{
		name: 'settings',
		path: '/settings',
		menu: false,
		panels: [
			'Profiles',
			'Menu',
			'Spoilers and cheats',
			'Display',
			'Map rings and quadrants',
			'Pops charts',
			'Planner: mean income',
			'Games',
			'Updates',
			'Folders',
			'Stop'
		]
	}
];

export const pageByName = (name: string) => PAGES.find((p) => p.name === name);

/** The layout data's flags that switch pages on. */
export type PageFlags = Record<PageCondition, boolean>;

/** The pages this campaign shows: the conditional ones only while their flag is on. */
export const pagesShown = (flags: PageFlags) =>
	PAGES.filter((p) => p.when === undefined || flags[p.when]);

/** Whether `path` is the page's. */
export const isActive = (p: PageDef, path: string) =>
	p.prefix ? path === p.path || path.startsWith(`${p.path}/`) : path === p.path;

/**
 * The page's address — its route, the branch shown (`?node=`), and a panel's heading as the
 * fragment, the id `PageNav` gives it (`#lib/pageNav.ts`) — as `resolve()` takes it.
 */
export function pageUrl(path: string, node: string | null, panel?: string): string {
	const query = node ? `?node=${node}` : '';
	const hash = panel ? `#${headingId(panel, () => false)}` : '';
	return `${path}${query}${hash}`;
}
