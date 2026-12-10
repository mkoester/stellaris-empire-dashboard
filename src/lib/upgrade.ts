import type { Colony, Snapshot, TradeDeal, War } from './types.ts';

// Snapshots stored by an older dashboard lack the fields added since. The game deletes old
// autosaves, so those snapshots cannot be rebuilt from the files: they are kept and brought up to
// the current shape on read, with what is not known as null or empty.
// A new Snapshot or Colony field needs its default here — no table change (`MIGRATIONS` in db.ts).

const SNAPSHOT: Omit<Snapshot, 'kind' | 'campaign' | 'date' | 'fingerprint' | 'empireName'> = {
	countryId: null,
	pops: null,
	players: null,
	stockpile: {},
	income: null,
	expenses: null,
	balance: {},
	colonies: [],
	endGameYear: null,
	empireSize: null,
	starbases: null,
	navalUsed: null,
	navalMax: null,
	edictFund: null,
	envoys: null,
	marketOrders: [],
	market: null,
	leaders: null,
	ships: null,
	defaultAutomation: null,
	automationBlocked: null,
	planetBudget: null,
	budget: null,
	construction: null,
	orbitalStations: null,
	aiIntel: null,
	storageMax: null,
	traderEnclaves: null,
	score: null,
	fleets: null,
	mapFleets: null,
	designs: null,
	idleLeaders: null,
	traditions: null,
	ascensionPerks: null,
	canDetox: null,
	habitatSites: null,
	habitats: null,
	civilianShips: null,
	edicts: null,
	countryModifiers: null,
	countryTimedFlags: null,
	cooldowns: null,
	species: null,
	speciesByEmpire: null,
	sectors: null,
	expansion: null,
	stations: null,
	arkships: null,
	migration: null,
	knownSystems: null,
	megaShipyards: null,
	progress: null,
	leaderRoster: null,
	ruler: null,
	agendasDone: null,
	policies: null,
	government: null,
	governmentType: null,
	origin: null,
	wars: null,
	subjects: null,
	galcom: null,
	federation: null,
	claims: null,
	factions: null,
	ethics: null,
	combats: null,
	shroud: null,
	warLostDate: null,
	tradeDeals: null,
	contracts: null,
	contractsCompleted: null,
	highway: null,
	gameVersion: null,
	dlcs: null,
	mods: null,
	countryType: null,
	policyFlags: null,
	countryFlags: null,
	conditionVariables: null,
	council: null,
	councilSlots: null,
	edictTimes: null,
	galaxy: null,
	countries: null,
	relations: null,
	intel: null,
	diplomacy: null,
	allWars: null,
	firstContacts: null,
	situations: null,
	anomalies: null,
	specialProjects: null,
	digSites: null,
	storms: null,
	eventChains: null,
	openEvents: null,
	delayedEvents: null,
	eventPicks: null,
	precursorIntel: null,
	archives: null,
	astral: null,
	relics: null,
	ideologies: null,
	ambitions: null,
	stationsSeen: null,
	surveyedAll: null,
	focus: null,
	techOptions: null,
	techQueued: null,
	techPermanent: null,
	techKept: null,
	techStored: null,
	leaderList: null,
	leaderPool: null,
	wanderlust: null,
	entryEvents: null,
	founderClass: null,
	shipset: null,
	galaxySetup: null,
	multiplayer: false,
	external: null,
	branchSites: null,
	history: null,
	speciesRights: null,
	timelineId: null,
	previousTimelineId: null,
	logEvents: null,
	slaveMarket: null,
	slaveTradeBans: null,
	ticks: null
};

const COLONY: Omit<Colony, 'planetId' | 'name'> = {
	designation: '',
	colonizing: false,
	growth: null,
	pops: 0,
	employed: 0,
	civilians: 0,
	stability: 0,
	freeHousing: 0,
	housing: null,
	housingUsed: null,
	freeAmenities: 0,
	districts: 0,
	districtList: [],
	planetClass: '',
	planetSize: 0,
	deposits: [],
	buildQueue: [],
	buildSlots: 1,
	jobs: [],
	openJobs: 0,
	strata: [],
	happiness: null,
	habitability: null,
	speciesHabitability: {},
	speciesPops: {},
	sector: null,
	automation: { enabled: false, settings: [] },
	produces: {},
	upkeep: {},
	planet: null,
	timedFlags: []
};

// what a war stored before 2026-10-19 lacks
const WAR: Omit<War, 'id' | 'name' | 'start' | 'enemies'> = {
	allies: [],
	attacker: null,
	goal: null,
	enemyGoal: null,
	exhaustion: null,
	enemyExhaustion: null,
	battles: []
};

export function upgrade(
	stored: Partial<Snapshot> & Pick<Snapshot, 'kind' | 'campaign' | 'date'>
): Snapshot {
	const s = { fingerprint: '', empireName: '', ...SNAPSHOT, ...stored } as Snapshot;
	return {
		...s,
		colonies: s.colonies.map((c) => ({ ...COLONY, ...c })),
		progress: s.progress && { ...s.progress, researched: s.progress.researched ?? [] },
		expansion:
			s.expansion &&
			s.expansion.map((p) => ({ ...p, candidate: p.candidate ?? null, planet: p.planet ?? null })),
		knownSystems:
			s.knownSystems && s.knownSystems.map((k) => ({ ...k, capital: k.capital ?? false })),
		tradeDeals: s.tradeDeals && s.tradeDeals.map(upgradeDeal),
		aiIntel:
			s.aiIntel &&
			s.aiIntel.map((a) => ({ ...a, nomadic: a.nomadic ?? false, income: a.income ?? {} })),
		wars: s.wars && s.wars.map((w) => ({ ...WAR, ...w })),
		factions: s.factions && s.factions.map((f) => ({ ...f, change: f.change ?? null })),
		galcom: s.galcom && {
			...s.galcom,
			passed: s.galcom.passed ?? [],
			voteEnds: s.galcom.voteEnds ?? null,
			nextVote: s.galcom.nextVote ?? null,
			weights: s.galcom.weights ?? {},
			categoryTimers: s.galcom.categoryTimers ?? {},
			globalFlags: s.galcom.globalFlags ?? []
		},
		relations: s.relations && s.relations.map((r) => ({ ...r, agreements: r.agreements ?? [] })),
		arkships: s.arkships && s.arkships.map((a) => ({ ...a, cargo: a.cargo ?? [] })),
		contracts:
			s.contracts &&
			s.contracts.map((c) => ({ ...c, pickup: c.pickup ?? null, dropoff: c.dropoff ?? null })),
		subjects:
			s.subjects &&
			s.subjects.map((x) => ({
				...x,
				changed: x.changed ?? null,
				firstCooldown: x.firstCooldown ?? null,
				conversion: x.conversion ?? null,
				stance: x.stance ?? null,
				power: x.power ?? null
			})),
		// stored as plain keys for a day (2026-10-17), without the end date
		countryModifiers:
			s.countryModifiers &&
			s.countryModifiers.map((m) => (typeof m === 'string' ? { key: m, until: null } : m))
	};
}

// Deals were stored as `{ id, partner, items }` (a one-line summary) before they had sides.
function upgradeDeal(d: TradeDeal | { id: string; partner: string; items: string }): TradeDeal {
	if ('gives' in d) return d;
	const empty = { monthly: {}, once: {}, other: [] };
	return {
		id: d.id,
		partner: d.partner,
		start: null,
		years: null,
		gives: { ...empty, other: [d.items] },
		gets: empty,
		understood: false,
		raw: ''
	};
}
