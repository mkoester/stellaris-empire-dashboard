import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Snapshot } from '#lib/types.ts';
import { askGone, goneToAsk, keepCampaign } from './campaigns.ts';
import {
	OPENS_FROM,
	addPlanEvents,
	archiveCampaign,
	backfill,
	campaignOfFingerprint,
	campaignIronman,
	campaignMultiplayer,
	campaignName,
	deleteCampaign,
	galaxyOf,
	getSetting,
	headCampaign,
	headId,
	history,
	latestSaveDate,
	lastNode,
	loadedNode,
	nodeById,
	nodes,
	openDb,
	planEvents,
	readFiles,
	record,
	refresh,
	setArchiveCampaign,
	setParent,
	setSetting,
	transaction,
	MIGRATIONS,
	VERSION
} from './db.ts';

const snap = (date: string, fingerprint: string, energy = 0): Snapshot => ({
	kind: 'save',
	campaign: 'c',
	date,
	fingerprint,
	countryId: 0,
	empireName: 'E',
	players: 1,
	pops: 0,
	stockpile: { energy },
	income: {},
	expenses: {},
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
	countryModifiers: null,
	countryTimedFlags: null,
	cooldowns: null,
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
	techQueued: null,
	techPermanent: null,
	techKept: null,
	techStored: null,
	score: null,
	fleets: null,
	designs: null,
	idleLeaders: null,
	traditions: null,
	ascensionPerks: null,
	canDetox: null,
	habitatSites: null,
	habitats: null,
	civilianShips: null,
	edicts: null,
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
	slaveMarket: null,
	slaveTradeBans: null,
	timelineId: null,
	previousTimelineId: null,
	logEvents: null,
	ticks: null
});

describe('db', () => {
	it('records a linear game, then a reload as a branch with its own history', () => {
		const db = openDb(':memory:');
		const a = record(db, snap('2200.01.01', 'a', 1), 't').nodeId;
		const b = record(db, snap('2201.01.01', 'b', 2), 't').nodeId;
		record(db, snap('2202.01.01', 'c', 3), 't');
		// reload of the 2201 save, played on differently
		const d = record(db, snap('2201.06.01', 'd', 9), 't').nodeId;

		expect(headId(db)).toBe(d);
		expect(nodes(db).find((n) => n.id === d)).toMatchObject({ parentId: b, ambiguous: true });
		expect(history(db, d).map((s) => s.stockpile.energy)).toEqual([1, 2, 9]);
		expect(a).toBe(1);
	});

	it('does not duplicate a state seen twice, but moves the head to it', () => {
		const db = openDb(':memory:');
		const a = record(db, snap('2200.01.01', 'a'), 't').nodeId;
		record(db, snap('2201.01.01', 'b'), 't');
		expect(record(db, snap('2200.01.01', 'a'), 't')).toEqual({
			nodeId: a,
			isNew: false,
			mismatches: []
		});
		expect(nodes(db)).toHaveLength(2);
		expect(headId(db)).toBe(a);
	});

	it('lets a guessed parent be corrected, but not into a cycle', () => {
		const db = openDb(':memory:');
		const a = record(db, snap('2200.01.01', 'a'), 't').nodeId;
		const b = record(db, snap('2201.01.01', 'b'), 't').nodeId;
		const c = record(db, snap('2200.06.01', 'c'), 't').nodeId; // guessed parent: a
		setParent(db, c, b);
		expect(nodes(db).find((n) => n.id === c)).toMatchObject({ parentId: b, ambiguous: false });
		expect(() => setParent(db, a, c)).toThrow(/cycle/);
	});

	it('refuses a parent that does not exist or belongs to another campaign', () => {
		const db = openDb(':memory:');
		const a = record(db, snap('2200.01.01', 'a'), 't').nodeId;
		const other = record(db, { ...snap('2200.01.01', 'o'), campaign: 'other' }, 't').nodeId;
		expect(() => setParent(db, a, 999)).toThrow(/no node 999/);
		expect(() => setParent(db, 999, a)).toThrow(/no node 999/);
		expect(() => setParent(db, NaN, a)).toThrow(/no node/);
		expect(() => setParent(db, a, other)).toThrow(/another campaign/);
		expect(nodeById(db, a)?.parentId).toBeNull();
	});

	it('finds a node by its id, and none for what is no id', () => {
		const db = openDb(':memory:');
		const a = record(db, snap('2200.01.01', 'a'), 't').nodeId;
		expect(nodeById(db, a)).toMatchObject({ id: a, campaign: 'c', date: '2200.01.01' });
		for (const id of [999, NaN, 1.5, null]) expect(nodeById(db, id)).toBeUndefined();
	});

	it('undoes every write of a transaction that throws', () => {
		const db = openDb(':memory:');
		expect(() =>
			transaction(db, () => {
				setSetting(db, 'x', 1);
				throw new Error('no');
			})
		).toThrow('no');
		expect(getSetting(db, 'x')).toBeUndefined();
		expect(transaction(db, () => (setSetting(db, 'x', 2), 'done'))).toBe('done');
		expect(getSetting(db, 'x')).toBe(2);
	});

	it("names each campaign after the empire in its latest save, not a game.log node's blank", () => {
		const db = openDb(':memory:');
		record(db, { ...snap('2200.01.01', 'a'), empireName: 'Old name' }, 't');
		record(db, { ...snap('2201.01.01', 'b'), empireName: 'New name' }, 't');
		record(db, { ...snap('2201.02.01', 'l'), kind: 'log', empireName: '' }, 'game.log');
		record(db, { ...snap('2200.01.01', 'x'), campaign: 'other', empireName: 'Other' }, 't');
		expect(campaignName(db, 'c')).toBe('New name');
		expect(campaignName(db, 'other')).toBe('Other');
		expect(campaignName(db, 'unknown')).toBe('');
		// the last save, not the game.log month after it
		expect(latestSaveDate(db, 'c')).toBe('2201.01.01');
		expect(latestSaveDate(db, 'unknown')).toBeNull();
	});
});

describe('history from an archive', () => {
	const other = (s: Snapshot): Snapshot => ({ ...s, campaign: 'o' });
	it('splices older saves in before the observed ones, head and newest observation untouched', () => {
		const db = openDb(':memory:');
		const a = record(db, snap('2203.01.01', 'a', 3), 'a.sav').nodeId;
		const b = record(db, snap('2204.01.01', 'b', 4), 'b.sav').nodeId;
		const late = backfill(db, snap('2202.01.01', 'p2', 2), 'pdxu/2');
		const early = backfill(db, snap('2200.01.01', 'p0', 0), 'pdxu/0');
		const mid = backfill(db, snap('2203.06.01', 'p3', 35), 'pdxu/3');
		expect([late, early, mid].map((r) => r.nodeId)).toEqual([-1, -2, -3]);
		expect(headId(db)).toBe(b);
		expect(lastNode(db, 'c')).toBe(b);
		expect(latestSaveDate(db, 'c')).toBe('2204.01.01');
		expect(history(db, b).map((s) => s.stockpile.energy)).toEqual([0, 2, 3, 35, 4]);
		expect(nodes(db).filter((n) => n.ambiguous)).toEqual([]);
		expect(nodeById(db, a)!.parentId).toBe(-1);
		expect(nodes(db).map((n) => [n.id, n.seq])).toEqual([
			[-3, -2],
			[-2, -1],
			[-1, 0],
			[1, 1],
			[2, 2]
		]);
	});

	it('leaves a save already in the graph alone', () => {
		const db = openDb(':memory:');
		const a = record(db, snap('2203.01.01', 'a', 3), 'a.sav').nodeId;
		expect(backfill(db, snap('2203.01.01', 'a', 99), 'pdxu/a')).toEqual({
			nodeId: a,
			isNew: false,
			mismatches: []
		});
		expect(history(db, a).map((s) => s.stockpile.energy)).toEqual([3]);
	});

	it('splices a campaign not being played along where the player left it', () => {
		const db = openDb(':memory:');
		const o1 = record(db, other(snap('2210.01.01', 'o1', 10)), 'o1.sav').nodeId;
		record(db, snap('2200.01.01', 'a', 1), 'a.sav');
		backfill(db, other(snap('2205.01.01', 'p', 5)), 'pdxu/p');
		expect(history(db, o1).map((s) => s.stockpile.energy)).toEqual([5, 10]);
	});

	it('builds a chain for a campaign known only from the archive', () => {
		const db = openDb(':memory:');
		for (const [d, e] of [
			['2202', 2],
			['2200', 0],
			['2203', 3],
			['2201', 1]
		] as const)
			backfill(db, other(snap(`${d}.01.01`, `p${d}`, e)), `pdxu/${d}`);
		const tip = nodes(db).find((n) => n.date === '2203.01.01')!.id;
		expect(history(db, tip).map((s) => s.stockpile.energy)).toEqual([0, 1, 2, 3]);
		expect(headId(db)).toBeNull();
	});

	it('finds the campaign of a fingerprint, and keeps what an archive campaign was tied to', () => {
		const db = openDb(':memory:');
		record(db, snap('2200.01.01', 'a'), 'a.sav');
		expect(campaignOfFingerprint(db, 'a')).toBe('c');
		expect(campaignOfFingerprint(db, 'zz')).toBeNull();
		expect(archiveCampaign(db, 'pdxu:u1')).toBeNull();
		setArchiveCampaign(db, 'pdxu:u1', 'c');
		expect(archiveCampaign(db, 'pdxu:u1')).toBe('c');
	});
});

describe('galaxy', () => {
	const sys = (name: string) => ({
		id: 1,
		name,
		x: 0,
		y: 0,
		star: 'sc_g',
		lanes: [],
		visited: true,
		owned: true,
		ownerId: 0,
		bodies: [],
		megastructures: []
	});
	it("keeps the campaign's latest galaxy apart, not in each snapshot", () => {
		const db = openDb(':memory:');
		const a = record(db, { ...snap('2201.01.01', 'a'), galaxy: [sys('new')] }, 't').nodeId;
		// a reload of an older save: its galaxy is not the latest
		record(db, { ...snap('2200.06.01', 'b'), galaxy: [sys('old')] }, 't');
		expect(galaxyOf(db, 'c')).toEqual({
			date: '2201.01.01',
			systems: [sys('new')],
			surveyedAll: null
		});
		expect(history(db, a)[0].galaxy).toBeNull();
		expect(galaxyOf(db, 'other')).toBeNull();
	});

	it('keeps the lists as if surveyed with the galaxy, and reads rows from before them', () => {
		const db = openDb(':memory:');
		const surveyedAll = { expansion: [], habitatSites: [] };
		const a = record(db, { ...snap('2201.01.01', 'a'), galaxy: [sys('x')], surveyedAll }, 't');
		expect(galaxyOf(db, 'c')?.surveyedAll).toEqual(surveyedAll);
		expect(history(db, a.nodeId)[0].surveyedAll).toBeNull();
		// a row written before 2026-10-18: the systems alone
		db.prepare("UPDATE galaxy SET json = ? WHERE campaign = 'c'").run(JSON.stringify([sys('y')]));
		expect(galaxyOf(db, 'c')).toEqual({
			date: '2201.01.01',
			systems: [sys('y')],
			surveyedAll: null
		});
	});
});

describe('merging the mod feed with saves', () => {
	const logSnap = (date: string, energy: number, net: number): Snapshot => ({
		...snap(date, `log-${date}-${energy}`, energy),
		kind: 'log',
		pops: null,
		income: null,
		expenses: null,
		balance: { energy: net }
	});
	const saveSnap = (date: string, energy: number, net: number): Snapshot => ({
		...snap(date, `save-${date}`, energy),
		pops: 42,
		balance: { energy: net }
	});

	it('keeps monthly log nodes between saves and folds a same-date save into its log node', () => {
		const db = openDb(':memory:');
		record(db, saveSnap('2200.01.01', 1, 5), 'a.sav');
		record(db, logSnap('2200.02.01', 2, 5), 'game.log');
		const merged = record(db, saveSnap('2200.02.01', 2, 5), 'b.sav');

		expect(merged).toMatchObject({ isNew: false, mismatches: [] });
		expect(nodes(db)).toHaveLength(2);
		expect(nodes(db)[1]).toMatchObject({ kind: 'save', ambiguous: false });
		expect(history(db, merged.nodeId).map((s) => s.pops)).toEqual([42, 42]); // the save won
	});

	it('stores a merge whole or not at all', () => {
		const db = openDb(':memory:');
		record(db, saveSnap('2200.01.01', 1, 5), 'a.sav');
		const log = record(db, logSnap('2200.02.01', 2, 5), 'game.log').nodeId;
		// a reading that cannot be stored (JSON has no BigInt): the node must not turn into a save
		// whose snapshot is still the log's
		const broken = { ...saveSnap('2200.02.01', 2, 5), pops: 1n as unknown as number };
		expect(() => record(db, broken, 'b.sav')).toThrow();
		expect(nodeById(db, log)).toMatchObject({ kind: 'log' });
		expect(history(db, log).at(-1)?.pops).toBeNull();
		expect(headId(db)).toBe(log);
		// and the DB still takes the next reading
		expect(record(db, saveSnap('2200.02.01', 2, 5), 'b.sav').nodeId).toBe(log);
		expect(nodeById(db, log)).toMatchObject({ kind: 'save' });
	});

	it('folds a log line arriving after its autosave, and reports a disagreeing net income', () => {
		const db = openDb(':memory:');
		const saved = record(db, saveSnap('2200.01.01', 1, 5), 'a.sav').nodeId;
		const merged = record(db, logSnap('2200.01.01', 1, 7), 'game.log');
		expect(merged.nodeId).toBe(saved);
		expect(merged.mismatches).toEqual(['energy: mod 7 vs save 5']);
		expect(history(db, saved)[0].pops).toBe(42);
	});

	it('keeps a campaign multiplayer once any reading says so, the log or a save', () => {
		const db = openDb(':memory:');
		record(db, saveSnap('2200.01.01', 1, 5), 'a.sav');
		expect(campaignMultiplayer(db, 'c')).toBe(false);
		// the mod's month says so, the save of the same month does not: the merge keeps it
		record(db, { ...logSnap('2200.02.01', 2, 5), multiplayer: true }, 'game.log');
		record(db, saveSnap('2200.02.01', 2, 5), 'b.sav');
		record(db, saveSnap('2200.03.01', 3, 5), 'c.sav');
		expect(campaignMultiplayer(db, 'c')).toBe(true);
		expect(campaignMultiplayer(db, 'other')).toBe(false);
	});

	it('drops the old rule’s flag on a re-read, keeps the mod’s', () => {
		const db = openDb(':memory:');
		const old = { ...saveSnap('2200.01.01', 1, 5), multiplayer: true } as Partial<Snapshot>;
		delete old.players;
		record(db, old as Snapshot, 'a.sav');
		refresh(db, saveSnap('2200.01.01', 1, 5));
		expect(campaignMultiplayer(db, 'c')).toBe(false);
		record(db, { ...logSnap('2200.02.01', 2, 5), multiplayer: true }, 'game.log');
		record(db, saveSnap('2200.02.01', 2, 5), 'b.sav');
		refresh(db, saveSnap('2200.02.01', 2, 5));
		expect(campaignMultiplayer(db, 'c')).toBe(true);
	});

	it('ignores a reading from before the player count (the old one-account rule)', () => {
		const db = openDb(':memory:');
		const old = { ...saveSnap('2200.01.01', 1, 5), multiplayer: true } as Partial<Snapshot>;
		delete old.players;
		record(db, old as Snapshot, 'a.sav');
		expect(campaignMultiplayer(db, 'c')).toBe(false);
	});

	it('answers anew once a stored reading changes in place (a re-read, no new node)', () => {
		const db = openDb(':memory:');
		const nodeId = record(db, saveSnap('2200.01.01', 1, 5), 'a.sav').nodeId;
		expect(campaignMultiplayer(db, 'c')).toBe(false); // cached
		db.prepare('UPDATE snapshot SET json = json_set(json, ?, 1) WHERE node_id = ?').run(
			'$.multiplayer',
			nodeId
		);
		expect(campaignMultiplayer(db, 'c')).toBe(true);
	});

	it('calls a campaign Ironman once any save says so (`yes` as read, or true)', () => {
		const db = openDb(':memory:');
		record(db, { ...saveSnap('2200.01.01', 1, 5), galaxySetup: { ironman: 'no' } }, 'a.sav');
		expect(campaignIronman(db, 'c')).toBe(false);
		record(db, { ...saveSnap('2200.02.01', 2, 5), galaxySetup: { ironman: 'yes' } }, 'b.sav');
		expect(campaignIronman(db, 'c')).toBe(true);
		expect(campaignIronman(db, 'other')).toBe(false);
		const db2 = openDb(':memory:');
		record(db2, { ...saveSnap('2200.01.01', 1, 5), galaxySetup: { ironman: true } }, 'a.sav');
		expect(campaignIronman(db2, 'c')).toBe(true);
	});

	it("keeps the log's events, daily stockpiles and timeline id through the merge and a re-read", () => {
		const db = openDb(':memory:');
		const events = [{ date: '2200.01.20', kind: 'colony' as const, fields: ['Mars'] }];
		const ticks = [{ date: '2200.01.30', stockpile: { energy: 3 } }];
		const log = { ...logSnap('2200.02.01', 2, 5), timelineId: 123456, logEvents: events, ticks };
		const id = record(db, log, 'game.log').nodeId;
		record(db, saveSnap('2200.02.01', 2, 5), 'b.sav');
		refresh(db, saveSnap('2200.02.01', 2, 5));
		expect(history(db, id)[0]).toMatchObject({
			pops: 42,
			timelineId: 123456,
			logEvents: events,
			ticks
		});
	});
});

describe('loading a save', () => {
	const at = (date: string, fingerprint: string, timelineId: number | null) => ({
		...snap(date, fingerprint),
		timelineId
	});

	it('finds the loaded save by its timeline id, and places what follows below it, not guessed', () => {
		const db = openDb(':memory:');
		const jan = record(db, at('2200.01.01', 'a', 111111), 't').nodeId;
		const mid = record(db, at('2200.01.15', 'b', 111111), 't').nodeId; // a manual save that month
		record(db, at('2200.02.01', 'c', 222222), 't');
		record(db, at('2200.03.01', 'd', 333333), 't');

		expect(loadedNode(db, 'c', '2200.01.15', 111111)).toBe(mid);
		expect(loadedNode(db, 'c', '2200.01.10', 111111)).toBe(jan); // a save the dashboard never read
		expect(loadedNode(db, 'c', '2200.01.15', 999999)).toBeNull();
		expect(loadedNode(db, 'other', '2200.01.15', 111111)).toBeNull();

		const next = record(db, at('2200.02.01', 'e', 444444), 't', jan).nodeId;
		expect(nodes(db).find((n) => n.id === next)).toMatchObject({ parentId: jan, ambiguous: false });
	});
});

describe('migrations', () => {
	const tmpDb = () => join(mkdtempSync(join(tmpdir(), 'db-')), 'dashboard.sqlite');
	const version = (db: DatabaseSync) =>
		(db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
	const addColumn = (db: DatabaseSync) => db.exec('ALTER TABLE node ADD COLUMN note TEXT');
	const addIndex = (db: DatabaseSync) => db.exec('CREATE INDEX node_note ON node (note)');
	// a node as 0.1.0 recorded it (no `seq`)
	const oldNode = (db: DatabaseSync, date: string, fingerprint: string, campaign = 'c') =>
		db
			.prepare(
				`INSERT INTO node (kind, campaign, date, fingerprint, source, observed_at)
				 VALUES ('save', ?, ?, ?, 't', '')`
			)
			.run(campaign, date, fingerprint);
	// the real steps, then a test step after them
	const steps = [...MIGRATIONS, addColumn];

	it('17 adds the plan table to a version-16 DB, after a copy', () => {
		const file = tmpDb();
		const v16 = openDb(file, MIGRATIONS.slice(0, 1));
		oldNode(v16, '2200.01.01', 'a');
		expect(version(v16)).toBe(16);
		v16.close();
		const db = openDb(file, MIGRATIONS.slice(0, 2));
		expect(version(db)).toBe(17);
		expect(existsSync(file.replace('.sqlite', '.v16.sqlite'))).toBe(true);
		addPlanEvents(db, 'c', nodes(db)[0].id, [{ goal: 'g', op: 'remove', data: {} }]);
		expect(planEvents(db, 'c')).toHaveLength(1);
	});

	it('builds a new DB at the current version', () => {
		const db = openDb(':memory:');
		expect(version(db)).toBe(VERSION);
		record(db, snap('2200.01.01', 'a'), 't');
		expect(nodes(db)).toHaveLength(1);
	});

	it("takes over 0.1.0's DB, history and settings kept, after a copy", () => {
		const file = tmpDb();
		// 0.1.0's tables are the base; it marked them in `state`, not in `user_version`
		const base = openDb(file, []);
		oldNode(base, '2200.01.01', 'a');
		setSetting(base, 'theme', 'dark');
		base.exec("INSERT INTO state VALUES ('schema', '15'); PRAGMA user_version = 0;");
		base.close();

		const db = openDb(file);
		expect(version(db)).toBe(VERSION);
		expect(nodes(db)).toHaveLength(1);
		expect(getSetting(db, 'theme')).toBe('dark');
		expect(db.prepare("SELECT 1 FROM state WHERE key = 'schema'").get()).toBeUndefined();
		expect(existsSync(file.replace('.sqlite', '.v15.sqlite'))).toBe(true);
	});

	it('gives a version-15 DB of a build before 0.1.0 the tables it lacks', () => {
		const file = tmpDb();
		const base = openDb(file, []);
		oldNode(base, '2200.01.01', 'a');
		base.exec(
			"DROP TABLE save_file; INSERT INTO state VALUES ('schema', '15'); PRAGMA user_version = 0;"
		);
		base.close();

		const db = openDb(file);
		expect(nodes(db)).toHaveLength(1);
		expect(readFiles(db)).toEqual(new Map());
	});

	it('runs the steps a DB lacks, after a copy of it', () => {
		const file = tmpDb();
		const db = openDb(file);
		record(db, snap('2200.01.01', 'a'), 't');
		db.close();

		const migrated = openDb(file, steps);
		expect(version(migrated)).toBe(VERSION + 1);
		migrated.prepare("UPDATE node SET note = 'x'").run();
		expect(nodes(migrated)).toHaveLength(1);
		migrated.close();
		expect(nodes(openDb(file.replace('.sqlite', `.v${VERSION}.sqlite`)))).toHaveLength(1);
		expect(version(openDb(file, steps))).toBe(VERSION + 1); // and not again
	});

	it('builds a new DB through every step', () => {
		const db = openDb(':memory:', steps);
		expect(version(db)).toBe(VERSION + 1);
		db.prepare("UPDATE node SET note = 'x'").run();
	});

	it('rolls a failing step back and keeps the version', () => {
		const file = tmpDb();
		openDb(file).close();
		const broken = (db: DatabaseSync) => {
			addColumn(db);
			throw new Error('broken step');
		};
		expect(() => openDb(file, [...MIGRATIONS, broken])).toThrow('broken step');
		const db = new DatabaseSync(file);
		expect(version(db)).toBe(VERSION);
		expect(() => db.prepare('SELECT note FROM node').all()).toThrow();
	});

	it('numbers the nodes per campaign, the stored ones by the order they were recorded', () => {
		// a 0.1.0 DB (version 15) holding two campaigns, recorded interleaved
		const file = tmpDb();
		const old = openDb(file, []);
		for (const [date, campaign] of [
			['2200.01.01', 'a'],
			['2200.01.01', 'b'],
			['2200.02.01', 'a'],
			['2200.02.01', 'b']
		])
			oldNode(old, date, `${campaign}${date}`, campaign);
		old.close();

		const db = openDb(file);
		expect(nodes(db).map((n) => `${n.campaign}${n.seq}#${n.id}`)).toEqual([
			'a1#1',
			'b1#2',
			'a2#3',
			'b2#4'
		]);
		record(db, { ...snap('2200.03.01', 'a2200.03.01'), campaign: 'a' }, 't');
		expect(nodes(db).at(-1)).toMatchObject({ campaign: 'a', seq: 3, id: 5 });
	});

	it('refuses a DB of a newer dashboard whose step breaks this one, and leaves it as it is', () => {
		const file = tmpDb();
		const newer = openDb(file, steps, VERSION + 1);
		record(newer, snap('2200.01.01', 'a'), 't');
		newer.close();
		expect(() => openDb(file)).toThrow(/newer dashboard/);
		expect(nodes(openDb(file, steps, VERSION + 1))).toHaveLength(1);
	});

	it('uses a DB of a newer dashboard as it is when that one says this one can', () => {
		// a rollback to maint/<game X.Y> after develop added a step that keeps OPENS_FROM
		const file = tmpDb();
		const newer = openDb(file, steps);
		record(newer, snap('2200.01.01', 'a'), 't');
		newer.close();
		const older = openDb(file);
		expect(version(older)).toBe(VERSION + 1); // not taken back, no copy made
		expect(readdirSync(dirname(file)).filter((f) => f.endsWith('.sqlite'))).toEqual([
			'dashboard.sqlite'
		]);
		record(older, snap('2200.02.01', 'b'), 't'); // and it writes: its rows lack the new column
		older.close();
		const back = openDb(file, steps);
		expect(nodes(back)).toHaveLength(2);
		expect(version(back)).toBe(VERSION + 1);
	});

	it('refuses a newer DB of a build before opensFrom, as before', () => {
		const file = tmpDb();
		const newer = openDb(file, steps);
		newer.exec("DELETE FROM state WHERE key = 'opensFrom'");
		newer.close();
		expect(() => openDb(file)).toThrow(/newer dashboard/);
	});

	it('stores what it can be opened by, raised by a breaking step and never lowered by older code', () => {
		const opensFrom = (db: DatabaseSync) =>
			(db.prepare("SELECT value FROM state WHERE key = 'opensFrom'").get() as { value: string })
				.value;
		const file = tmpDb();
		expect(opensFrom(openDb(file))).toBe(String(OPENS_FROM));
		const raised = openDb(file, [...steps, addIndex], VERSION + 2);
		expect(opensFrom(raised)).toBe(String(VERSION + 2));
		raised.close();
		expect(() => openDb(file, steps)).toThrow(/newer dashboard/); // VERSION + 1 is too old now
		expect(opensFrom(openDb(file, [...steps, addIndex], VERSION + 2))).toBe(String(VERSION + 2));
	});

	it('refuses a development DB from before 0.1.0 instead of dropping it', () => {
		const file = tmpDb();
		const old = new DatabaseSync(file);
		old.exec(`CREATE TABLE state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
			INSERT INTO state VALUES ('schema', '14');`);
		old.close();
		expect(() => openDb(file)).toThrow(/before 0.1.0/);
	});
});

describe('history', () => {
	it('keeps a snapshot an older dashboard stored and reads it in the current shape', () => {
		const db = openDb(':memory:');
		const { nodeId } = record(db, snap('2200.02.01', 'a'), 't');
		// as stored before jobs, market orders etc. existed — its save file long deleted
		const old = {
			kind: 'save',
			campaign: 'c',
			date: '2200.02.01',
			fingerprint: 'a',
			colonies: [{ planetId: 3, name: 'Earth' }]
		};
		db.prepare('UPDATE snapshot SET json = ? WHERE node_id = ?').run(JSON.stringify(old), nodeId);
		const [s] = history(db, nodeId);
		expect(s.marketOrders).toEqual([]);
		expect(s.colonies[0]).toMatchObject({ name: 'Earth', jobs: [], happiness: null });
	});

	it('refreshes the snapshot when a save is read again', () => {
		const db = openDb(':memory:');
		const { nodeId } = record(db, snap('2200.02.01', 'a', 1), 't');
		record(db, snap('2200.02.01', 'a', 7), 't');
		expect(history(db, nodeId)[0].stockpile.energy).toBe(7);
	});
});

describe('refresh', () => {
	it('replaces a stored reading without moving the head', () => {
		const db = openDb(':memory:');
		const first = record(db, snap('2200.01.01', 'a', 1), 's').nodeId;
		const head = record(db, snap('2201.01.01', 'b', 2), 's').nodeId;
		expect(refresh(db, snap('2200.01.01', 'a', 5))?.nodeId).toBe(first);
		expect(headId(db)).toBe(head);
		expect(history(db, head).map((s) => s.stockpile.energy)).toEqual([5, 2]);
	});

	it('leaves out a save not in the graph (its campaign deleted), and the head with it', () => {
		const db = openDb(':memory:');
		const head = record(db, snap('2200.01.01', 'a'), 's').nodeId;
		expect(refresh(db, snap('2200.02.01', 'b'))).toBeNull();
		expect(nodes(db)).toHaveLength(1);
		expect(headId(db)).toBe(head);
	});
});

describe('catching up on another campaign', () => {
	const other = (date: string, fingerprint: string) => ({
		...snap(date, fingerprint),
		campaign: 'o'
	});

	it('places its saves after its own last node and leaves the head where the player is', () => {
		const db = openDb(':memory:');
		const head = record(db, snap('2200.01.01', 'a'), 's').nodeId;
		const o1 = record(db, other('2300.01.01', 'x'), 's', null, lastNode(db, 'o')).nodeId;
		const o2 = record(db, other('2300.02.01', 'y'), 's', null, o1).nodeId;
		expect(headId(db)).toBe(head);
		expect(nodes(db).find((n) => n.id === o1)?.parentId).toBeNull();
		expect(nodes(db).find((n) => n.id === o2)?.parentId).toBe(o1);
		expect(lastNode(db, 'o')).toBe(o2);
	});
});

describe('deleteCampaign', () => {
	it("forgets the campaign's nodes, snapshots and galaxy, and nothing else", () => {
		const db = openDb(':memory:');
		record(db, snap('2200.01.01', 'a'), 's');
		record(db, { ...snap('2300.01.01', 'x'), campaign: 'o', galaxy: [] }, 's');
		expect(headCampaign(db)).toBe('o');
		deleteCampaign(db, 'o');
		expect(nodes(db).map((n) => n.campaign)).toEqual(['c']);
		expect(galaxyOf(db, 'o')).toBeNull();
		expect(db.prepare('SELECT count(*) AS n FROM snapshot').get()).toEqual({ n: 1 });
		expect(headId(db)).toBeNull(); // the head was there
	});

	it("forgets the campaign's plan too", () => {
		const db = openDb(':memory:');
		const c = record(db, snap('2200.01.01', 'a'), 's').nodeId;
		const o = record(db, { ...snap('2300.01.01', 'x'), campaign: 'o' }, 's').nodeId;
		const goal = { kind: 'free', target: {}, polarity: 'want', title: 'x' };
		addPlanEvents(db, 'c', c, [{ goal: 'g1', op: 'add', data: goal }]);
		addPlanEvents(db, 'o', o, [{ goal: 'g2', op: 'add', data: goal }]);
		deleteCampaign(db, 'o');
		expect(planEvents(db, 'o')).toEqual([]);
		expect(planEvents(db, 'c').map((e) => e.goal)).toEqual(['g1']);
	});
});

describe('plan events', () => {
	it('are stored in the order made, with their node, and read back', () => {
		const db = openDb(':memory:');
		const n = record(db, snap('2200.01.01', 'a'), 's').nodeId;
		const ids = addPlanEvents(
			db,
			'c',
			n,
			[
				{ goal: 'g', op: 'add', data: { kind: 'tech', target: { tech: 't' }, polarity: 'want' } },
				{ goal: 'group:research', op: 'order', data: { ids: ['g'] } }
			],
			'2026-10-31T10:00:00.000Z'
		);
		expect(ids).toHaveLength(2);
		expect(planEvents(db, 'c')).toEqual([
			{
				id: ids[0],
				nodeId: n,
				at: '2026-10-31T10:00:00.000Z',
				goal: 'g',
				op: 'add',
				data: { kind: 'tech', target: { tech: 't' }, polarity: 'want' }
			},
			{
				id: ids[1],
				nodeId: n,
				at: '2026-10-31T10:00:00.000Z',
				goal: 'group:research',
				op: 'order',
				data: { ids: ['g'] }
			}
		]);
	});
});

describe('campaigns to ask about', () => {
	const row = (campaign: string, onDisk: boolean) => ({
		campaign,
		name: '',
		date: '2200.01.01',
		nodes: 1,
		onDisk
	});

	it('are those without saves on disk the player has not kept', () => {
		const rows = [row('here', true), row('gone', false), row('kept', false)];
		expect(goneToAsk(rows, ['kept']).map((r) => r.campaign)).toEqual(['gone']);
	});

	it('come from the history, named after the empire, and stop once kept', () => {
		const db = openDb(':memory:');
		record(db, snap('2200.01.01', 'a'), 's');
		record(db, { ...snap('2300.01.01', 'x'), campaign: 'o', empireName: 'Other' }, 's');
		expect(askGone(db, new Set(['c']))).toEqual([
			{ campaign: 'o', name: 'Other', date: '2300.01.01', nodes: 1, onDisk: false }
		]);
		keepCampaign(db, 'o');
		expect(askGone(db, new Set(['c']))).toEqual([]);
	});
});
