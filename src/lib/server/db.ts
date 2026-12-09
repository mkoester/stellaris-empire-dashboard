import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { path, place, splice } from '#lib/timeline.ts';
import { upgrade } from '#lib/upgrade.ts';
import type { PlanEvent, PlanOp } from '#lib/planner/replay.ts';
import type {
	GalaxySystem,
	ModInfo,
	ModVersionSeen,
	Resources,
	Snapshot,
	SourceKind,
	TimelineNode
} from '#lib/types.ts';

// The dashboard's own store: the save graph plus one snapshot per node. It is **history, not a
// cache**: the game keeps only its last few autosaves, so most snapshots can no longer be rebuilt.
// - A new snapshot field needs a default in `upgrade()` (#lib/upgrade.ts), which brings stored
//   snapshots up to date on read, and a `READER` bump (save.ts): `save_file` remembers which reader
//   read each save on disk, and a save is read again only when that changed.
// - The tables change only by a step appended to MIGRATIONS (`migrate`), never by dropping them.
//   A new DB is built the same way: the 0.1.0 tables, then every step.
// - The galaxy (`Snapshot.galaxy`: every system with its bodies) and the lists as if all were
//   surveyed (`Snapshot.surveyedAll`) are not stored per node (~1.6 MB at 2207.03.10): `galaxy`
//   keeps each campaign's latest reading, the snapshots go without them.

// The version is SQLite's `user_version`. 0.1.0 kept it as `state.schema` = '15'.
const BASE = 15;

/**
 * MIGRATIONS[i] brings the tables from version BASE + i to BASE + i + 1. Append only: a released
 * step has run on players' DBs, so it is never edited or removed.
 */
export const MIGRATIONS: ((db: Db) => void)[] = [
	// 16: each campaign numbers its own nodes (`seq`, the timeline's "#"; the user's ask
	// 2026-10-30), the existing ones in the order they were recorded. `id` stays global: links
	// (`?node=`) and the stored parents keep using it.
	(db) =>
		db.exec(`
			ALTER TABLE node ADD COLUMN seq INTEGER;
			UPDATE node SET seq = (SELECT count(*) FROM node m WHERE m.campaign = node.campaign AND m.id <= node.id);
			CREATE INDEX node_campaign_seq ON node (campaign, seq);
		`),
	// 17: the planner's goals (#lib/planner/replay.ts; the user's ask 2026-10-31), as a log of
	// changes, each made at the node the page showed: the plan at a node is the replay of the
	// changes along its path, so a reload's branch gets a plan of its own.
	(db) =>
		db.exec(`
			CREATE TABLE plan_event (
				id INTEGER PRIMARY KEY,
				campaign TEXT NOT NULL,
				node_id INTEGER NOT NULL REFERENCES node(id),
				at TEXT NOT NULL,
				goal TEXT NOT NULL,
				op TEXT NOT NULL,
				json TEXT NOT NULL
			);
			CREATE INDEX plan_event_campaign ON plan_event (campaign, id);
		`),
	// 18: indexes for the queries every page runs. A campaign's latest save (`campaignName`,
	// `campaignRows`, `campaignMods`, `campaignDifficulty`) sorted in a temp B-tree after
	// json_extract on each of its snapshots (~185 ms each for 267 nodes, 2026-11-15); with
	// (campaign, kind, id) it reads one. `campaignIronman` found no match only after parsing every
	// snapshot (~186 ms); its expression index answers from the index (0.03 ms).
	(db) =>
		db.exec(`
			CREATE INDEX node_campaign_kind ON node (campaign, kind, id);
			CREATE INDEX snapshot_ironman ON snapshot (json_extract(json, '$.galaxySetup.ironman'));
		`)
];

export const VERSION = BASE + MIGRATIONS.length;

/**
 * The lowest version whose code can still use a DB at `VERSION`; stored in the DB (`state`
 * `opensFrom`) whenever this build opens one. A dashboard that finds a newer DB opens it as it is,
 * without migrating, if that DB's `opensFrom` is not above its own version, and refuses it
 * otherwise. Release lines share a player's DB (`develop` and `maint/<game X.Y>`, RELEASE.md).
 * A step keeps it where older code still works on the DB: new tables, indexes, nullable columns
 * whose NULL (in the rows older code writes) the newer code reads right. Any other step raises it
 * to the version it brings, and older code refuses the DB from then on.
 */
export const OPENS_FROM = 18;

export type Db = DatabaseSync;

export function openDb(file: string, steps = MIGRATIONS, opensFrom = OPENS_FROM): Db {
	const db = new DatabaseSync(file);
	db.exec('PRAGMA journal_mode = WAL');
	migrate(db, file, steps, opensFrom);
	return db;
}

/** Runs `f` in one transaction: all of its writes, or (when it throws) none. */
export function transaction<T>(db: Db, f: () => T): T {
	db.exec('BEGIN');
	try {
		const out = f();
		db.exec('COMMIT');
		return out;
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

/**
 * The tables of 0.1.0 (version 15), where every DB starts. Builds before it added tables to
 * version 15 without a bump (a DB of 2026-10-18 lacks `save_file`), so a version-15 DB gets the
 * ones it is missing.
 */
function createBase(db: Db) {
	db.exec(`
		CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
		CREATE TABLE IF NOT EXISTS setting (key TEXT PRIMARY KEY, json TEXT NOT NULL);
		CREATE TABLE IF NOT EXISTS node (
			id          INTEGER PRIMARY KEY,
			kind        TEXT NOT NULL,
			campaign    TEXT NOT NULL,
			date        TEXT NOT NULL,
			fingerprint TEXT NOT NULL,
			parent_id   INTEGER REFERENCES node(id),
			ambiguous   INTEGER NOT NULL DEFAULT 0,
			source      TEXT NOT NULL,
			observed_at TEXT NOT NULL,
			UNIQUE (campaign, fingerprint)
		);
		CREATE TABLE IF NOT EXISTS snapshot (
			node_id INTEGER PRIMARY KEY REFERENCES node(id),
			json    TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS mod_version (
			name      TEXT NOT NULL,
			version   TEXT,
			supported TEXT,
			updated   TEXT,
			seen_at   TEXT NOT NULL,
			game_date TEXT
		);
		CREATE TABLE IF NOT EXISTS galaxy (
			campaign TEXT PRIMARY KEY,
			date     TEXT NOT NULL,
			json     TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS save_file (
			path    TEXT PRIMARY KEY,
			version TEXT NOT NULL,
			reader  TEXT NOT NULL
		);
	`);
}

/** The DB's version: `user_version`, else 0.1.0's `state.schema`, else 0 for a new DB. */
function versionOf(db: Db): number {
	const v = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
	if (v) return v;
	const hasState = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'state'").get();
	if (!hasState) return 0;
	const row = db.prepare("SELECT value FROM state WHERE key = 'schema'").get() as
		{ value: string } | undefined;
	return row ? Number(row.value) : 0;
}

/** The lowest version a DB says can open it (`OPENS_FROM` of the build that wrote it), or null. */
function opensFromOf(db: Db): number | null {
	const hasState = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'state'").get();
	if (!hasState) return null;
	const row = db.prepare("SELECT value FROM state WHERE key = 'opensFrom'").get() as
		{ value: string } | undefined;
	return row ? Number(row.value) : null;
}

/**
 * Brings the tables to the current version, each step in its own transaction, after a copy of the
 * DB beside it (`dashboard.v15.sqlite`), and stores `opensFrom`. A DB of a newer dashboard is used
 * as it is when its `opensFrom` allows this version (`OPENS_FROM`), else refused, as is one of a
 * development build before 0.1.0, rather than drop the history it holds.
 */
export function migrate(db: Db, file: string, steps = MIGRATIONS, opensFrom = OPENS_FROM) {
	const latest = BASE + steps.length;
	const v = versionOf(db);
	if (v > latest) {
		const floor = opensFromOf(db);
		if (floor !== null && floor <= latest) return; // newer, and it says this version can use it
		throw new Error(
			`${file} was written by a newer dashboard (version ${v}, this one knows up to ${latest}): start the newer one`
		);
	}
	if (v !== 0 && v < BASE)
		throw new Error(`${file} is from a development build before 0.1.0 (version ${v})`);
	const inTransaction = (to: number, f: () => void) =>
		transaction(db, () => {
			f();
			db.exec(`PRAGMA user_version = ${to}`);
		});
	if (v <= BASE)
		inTransaction(BASE, () => {
			createBase(db);
			db.exec("DELETE FROM state WHERE key = 'schema'");
		});
	if (v !== 0 && v < latest && file !== ':memory:') {
		const copy = file.replace(/(\.sqlite)?$/, `.v${v}.sqlite`);
		if (!existsSync(copy)) db.prepare('VACUUM INTO ?').run(copy);
	}
	for (let i = Math.max(v, BASE); i < latest; i++) inTransaction(i + 1, () => steps[i - BASE](db));
	db.prepare("INSERT OR REPLACE INTO state (key, value) VALUES ('opensFrom', ?)").run(
		String(opensFrom)
	);
}

/** A stored setting, or undefined when never set. */
export function getSetting(db: Db, key: string): unknown {
	const row = db.prepare('SELECT json FROM setting WHERE key = ?').get(key) as
		{ json: string } | undefined;
	return row ? JSON.parse(row.json) : undefined;
}

export function setSetting(db: Db, key: string, value: unknown) {
	db.prepare('INSERT OR REPLACE INTO setting (key, json) VALUES (?, ?)').run(
		key,
		JSON.stringify(value)
	);
}

type NodeRow = {
	id: number;
	kind: SourceKind;
	campaign: string;
	date: string;
	fingerprint: string;
	parent_id: number | null;
	ambiguous: number;
	seq: number | null;
};

const toNode = (r: NodeRow): TimelineNode => ({
	id: r.id,
	kind: r.kind,
	campaign: r.campaign,
	date: r.date,
	fingerprint: r.fingerprint,
	parentId: r.parent_id,
	ambiguous: r.ambiguous === 1,
	seq: r.seq ?? r.id
});

export function nodes(db: Db): TimelineNode[] {
	return (db.prepare('SELECT * FROM node ORDER BY id').all() as NodeRow[]).map(toNode);
}

/** One node, undefined for an unknown id (or one that is no id: `NaN` from a missing `?node=`). */
export function nodeById(db: Db, id: number | null): TimelineNode | undefined {
	if (id === null || !Number.isInteger(id)) return undefined;
	const row = db.prepare('SELECT * FROM node WHERE id = ?').get(id) as NodeRow | undefined;
	return row && toNode(row);
}

/** A node as people read it: its campaign and its number there ("#17 of roamingkorinth_…"). */
export function nodeLabel(db: Db, id: number): string {
	const row = db.prepare('SELECT campaign, seq FROM node WHERE id = ?').get(id) as
		{ campaign: string; seq: number | null } | undefined;
	return row ? `#${row.seq ?? id} of ${row.campaign}` : `id ${id}`;
}

export function headId(db: Db): number | null {
	const row = db.prepare("SELECT value FROM state WHERE key = 'head'").get() as
		{ value: string } | undefined;
	return row ? Number(row.value) : null;
}

/** The campaign currently being played, i.e. the head's; null before the first observation. */
export function headCampaign(db: Db): string | null {
	return nodeById(db, headId(db))?.campaign ?? null;
}

/** The campaign's node observed last (where the player left it), or null for an unknown one. */
export function lastNode(db: Db, campaign: string): number | null {
	const row = db.prepare('SELECT max(id) AS id FROM node WHERE campaign = ?').get(campaign) as {
		id: number | null;
	};
	return row.id;
}

/**
 * Forgets a campaign's history: its nodes, snapshots, galaxy and plan, and the head if it was there.
 * `save_file` keeps its rows, so saves still on disk are not read back in; the next new save of
 * the campaign starts it afresh.
 */
export function deleteCampaign(db: Db, campaign: string) {
	transaction(db, () => {
		if (headCampaign(db) === campaign) db.exec("DELETE FROM state WHERE key = 'head'");
		db.prepare(
			'DELETE FROM snapshot WHERE node_id IN (SELECT id FROM node WHERE campaign = ?)'
		).run(campaign);
		db.prepare('DELETE FROM plan_event WHERE campaign = ?').run(campaign);
		db.prepare('DELETE FROM node WHERE campaign = ?').run(campaign);
		db.prepare('DELETE FROM galaxy WHERE campaign = ?').run(campaign);
	});
	if (parsed.get(db)?.campaign === campaign) parsed.delete(db);
}

/** The game date of the campaign's latest save (game.log months not counted), null before one. */
export function latestSaveDate(db: Db, campaign: string): string | null {
	const row = db
		.prepare(`SELECT date FROM node WHERE campaign = ? AND kind = 'save' ORDER BY id DESC LIMIT 1`)
		.get(campaign) as { date: string } | undefined;
	return row?.date ?? null;
}

/**
 * The mods active in the campaign's latest save (`Snapshot.mods`, names), null before a save or
 * from a reading without them.
 */
export function campaignMods(db: Db, campaign: string): string[] | null {
	const row = db
		.prepare(
			`SELECT json_extract(s.json, '$.mods') AS m FROM node n
			JOIN snapshot s ON s.node_id = n.id
			WHERE n.campaign = ? AND n.kind = 'save' ORDER BY n.id DESC LIMIT 1`
		)
		.get(campaign) as { m: string | null } | undefined;
	try {
		const mods = row?.m ? JSON.parse(row.m) : null;
		return Array.isArray(mods) ? mods.filter((n) => typeof n === 'string') : null;
	} catch {
		return null;
	}
}

/** The difficulty of the campaign's latest save (`admiral`), null before READER 32 or a save. */
export function campaignDifficulty(
	db: Db,
	campaign: string
): { difficulty: string; scale: string | null } | null {
	const row = db
		.prepare(
			`SELECT json_extract(s.json, '$.progress.costSettings.difficulty') AS d,
			  json_extract(s.json, '$.progress.costSettings.techDifficultyScale') AS scale FROM node n
			JOIN snapshot s ON s.node_id = n.id
			WHERE n.campaign = ? AND n.kind = 'save' ORDER BY n.id DESC LIMIT 1`
		)
		.get(campaign) as { d: string | null; scale: string | null } | undefined;
	return row?.d ? { difficulty: row.d, scale: row.scale ?? null } : null;
}

// The two scans below parse every snapshot of the campaign when no row matches (~100 ms for 106
// saves), and `display()` runs them on each call — once per body in some loops: the planner's
// waystation suggestions took ~15 min on Roaming Korinth (8155 bodies, 2026-11-06). The answer is
// kept until this connection writes anything (`total_changes()`, raw SQL included).
const scans = new WeakMap<Db, { changes: number; values: Map<string, boolean> }>();
function cachedScan(db: Db, key: string, scan: () => boolean): boolean {
	const changes = (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
	let c = scans.get(db);
	if (!c || c.changes !== changes) scans.set(db, (c = { changes, values: new Map() }));
	let v = c.values.get(key);
	if (v === undefined) c.values.set(key, (v = scan()));
	return v;
}

/**
 * Whether the campaign is a multiplayer game: any of its readings says so, and it stays so — a
 * multiplayer save loaded in single player, or a month without the mod, does not undo it.
 */
export function campaignMultiplayer(db: Db, campaign: string): boolean {
	return cachedScan(
		db,
		`multiplayer:${campaign}`,
		() =>
			db
				.prepare(
					`SELECT 1 FROM node n JOIN snapshot s ON s.node_id = n.id
				WHERE n.campaign = ? AND json_extract(s.json, '$.multiplayer') = 1
				  AND (json_extract(s.json, '$.players') IS NOT NULL
				       OR json_extract(s.json, '$.kind') = 'log') LIMIT 1`
				)
				.get(campaign) !== undefined
	);
}

/**
 * Whether the campaign is an Ironman game: any save's `galaxy` block says `ironman=yes` (UNE 2's
 * Ironman save, 2026-11-06; every other save holds `ironman=no`). Read from `Snapshot.galaxySetup`
 * (READER 42), so no field of its own.
 */
export function campaignIronman(db: Db, campaign: string): boolean {
	return cachedScan(
		db,
		`ironman:${campaign}`,
		() =>
			db
				// `+n.campaign`: the planner would take the campaign's index and parse each snapshot;
				// this way it starts from `snapshot_ironman` (migration 18), which holds the expression
				.prepare(
					`SELECT 1 FROM snapshot s JOIN node n ON n.id = s.node_id
				WHERE +n.campaign = ? AND json_extract(s.json, '$.galaxySetup.ironman') IN ('yes', 1)
				LIMIT 1`
				)
				.get(campaign) !== undefined
	);
}

/** The empire's name in the campaign's latest save ('' before one; game.log nodes carry none). */
export function campaignName(db: Db, campaign: string): string {
	const row = db
		.prepare(
			`SELECT json_extract(s.json, '$.empireName') AS name FROM node n
			JOIN snapshot s ON s.node_id = n.id
			WHERE n.campaign = ? AND n.kind = 'save' ORDER BY n.id DESC LIMIT 1`
		)
		.get(campaign) as { name: string | null } | undefined;
	return row?.name ?? '';
}

function setHeadTo(db: Db, id: number) {
	db.prepare("INSERT OR REPLACE INTO state (key, value) VALUES ('head', ?)").run(String(id));
}

function snapshotOf(db: Db, nodeId: number): Snapshot {
	const row = db.prepare('SELECT json FROM snapshot WHERE node_id = ?').get(nodeId) as {
		json: string;
	};
	return upgrade(JSON.parse(row.json));
}

// Parsed snapshots, kept across requests. Every page reads its branch's whole history, several
// times (the layout's tabs too): parsed anew, a 940-node branch of late-game snapshots took 5.6 s
// and 1.4 GB per parse (roamingcybergang at 2264, 2026-12-06). Kept for one campaign at a time,
// frozen because requests share them, and forgotten per node where `store()` writes one.
// `NEWEST_ONLY` fields are read only from the branch's newest snapshot that has them (`findLast`,
// the last save, `latestOf()`): the cache keeps them there alone, the older copies hold null —
// `expansion` was 1.2 of a late snapshot's 2 MB (4870 surveyed planets). A new reader of one of
// them across history takes it out of the list.
const NEWEST_ONLY = ['expansion', 'aiIntel'] as const;
type NewestOnly = (typeof NEWEST_ONLY)[number];
/** Fully parsed snapshots kept beside the slim ones: a branch's newest, and a few viewed nodes'. */
const FULL_KEPT = 4;

type Slim = { snap: Snapshot; has: NewestOnly[] };
type Parsed = { campaign: string; slim: Map<number, Slim>; full: Map<number, Snapshot> };
const parsed = new WeakMap<Db, Parsed>();

function parsedOf(db: Db, campaign: string): Parsed {
	let p = parsed.get(db);
	if (p?.campaign !== campaign)
		parsed.set(db, (p = { campaign, slim: new Map(), full: new Map() }));
	return p;
}

/** Freezes a parsed snapshot through and through: a page that writes into it throws. */
function deepFreeze<T>(value: T): T {
	if (value && typeof value === 'object' && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const v of Object.values(value)) deepFreeze(v);
	}
	return value;
}

function slimOf(db: Db, p: Parsed, nodeId: number): Slim {
	let c = p.slim.get(nodeId);
	if (!c) {
		const s = p.full.get(nodeId) ?? snapshotOf(db, nodeId);
		const has = NEWEST_ONLY.filter((k) => s[k] !== null && s[k] !== undefined);
		const snap = has.length
			? deepFreeze({ ...s, ...Object.fromEntries(has.map((k) => [k, null])) })
			: deepFreeze(s);
		p.slim.set(nodeId, (c = { snap, has }));
	}
	return c;
}

function fullOf(db: Db, p: Parsed, nodeId: number): Snapshot {
	let s = p.full.get(nodeId);
	if (s)
		p.full.delete(nodeId); // to the end: used last
	else {
		const slim = p.slim.get(nodeId);
		s = slim && !slim.has.length ? slim.snap : deepFreeze(snapshotOf(db, nodeId));
	}
	p.full.set(nodeId, s);
	for (const old of p.full.keys()) {
		if (p.full.size <= FULL_KEPT) break;
		p.full.delete(old);
	}
	return s;
}

/** A node's snapshot was written: its parsed copies go. */
function forget(db: Db, nodeId: number) {
	const p = parsed.get(db);
	p?.slim.delete(nodeId);
	p?.full.delete(nodeId);
}

export type Recorded = {
	nodeId: number;
	isNew: boolean;
	/** Resources whose mod-reported net income disagrees with the save's balance (merges only). */
	mismatches: string[];
};

/**
 * Adds an observation to the graph (or recognises it, or merges it) and makes it the head. With
 * `at`, it is placed as if `at` were the head, and the head stays: catching up on a campaign that
 * is not being played.
 */
export function record(
	db: Db,
	snap: Snapshot,
	source: string,
	loadedFrom: number | null = null,
	at?: number | null
): Recorded {
	const placement = place(nodes(db), at === undefined ? headId(db) : at, snap, loadedFrom);
	const setHead = (id: number) => at === undefined && setHeadTo(db, id);
	// every case writes several rows (the node, its snapshot, the galaxy, the head): all or none
	return transaction(db, () => {
		if (placement.kind === 'duplicate') {
			// Seen before: a save read by a newer dashboard has more fields — keep the fresh reading.
			if (snap.kind === 'save')
				store(db, placement.nodeId, withLogFields(snap, snapshotOf(db, placement.nodeId)));
			setHead(placement.nodeId);
			return { nodeId: placement.nodeId, isNew: false, mismatches: [] };
		}
		if (placement.kind === 'merge') {
			const existing = snapshotOf(db, placement.nodeId);
			const [save, log] = snap.kind === 'save' ? [snap, existing] : [existing, snap];
			db.prepare("UPDATE node SET kind = 'save', fingerprint = ?, source = ? WHERE id = ?").run(
				save.fingerprint,
				snap.kind === 'save' ? source : sourceOf(db, placement.nodeId),
				placement.nodeId
			);
			store(db, placement.nodeId, withLogFields(save, log));
			setHead(placement.nodeId);
			return {
				nodeId: placement.nodeId,
				isNew: false,
				mismatches: compareBalances(log.balance, save.balance)
			};
		}

		const { lastInsertRowid } = db
			.prepare(
				`INSERT INTO node (kind, campaign, date, fingerprint, parent_id, ambiguous, source, observed_at, seq)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?,
				   (SELECT coalesce(max(seq), 0) + 1 FROM node WHERE campaign = ?))`
			)
			.run(
				snap.kind,
				snap.campaign,
				snap.date,
				snap.fingerprint,
				placement.parentId,
				placement.ambiguous ? 1 : 0,
				source,
				new Date().toISOString(),
				snap.campaign
			);
		const nodeId = Number(lastInsertRowid);
		store(db, nodeId, snap);
		setHead(nodeId);
		return { nodeId, isNew: true, mismatches: [] };
	});
}

/**
 * The node a save of the campaign's past is spliced in before (`splice()`): the head where the
 * campaign is played, else where the player left it (the highest id read from the game folder),
 * else, for a campaign known only from an archive, its latest date.
 */
function archiveTip(all: TimelineNode[], head: number | null, campaign: string): number | null {
	const mine = all.filter((n) => n.campaign === campaign);
	if (mine.some((n) => n.id === head)) return head;
	const observed = mine.filter((n) => n.id > 0);
	if (observed.length) return Math.max(...observed.map((n) => n.id));
	const latest = mine.reduce<TimelineNode | undefined>(
		(best, n) => (!best || n.date > best.date ? n : best),
		undefined
	);
	return latest?.id ?? null;
}

/**
 * Adds a save of the campaign's past, read from an archive (Pdx-Unlimiter's storage), into its
 * history: spliced into the path to the campaign's tip by date (`splice()`), never moving the
 * head. Its id is below every other node's, so the queries that take the highest id for the
 * newest observation never pick it; `seq` counts down from 0 the same way. A save already in the
 * graph is left alone (the caller re-reads it with `refresh()` when its reader is stale).
 */
export function backfill(db: Db, snap: Snapshot, source: string): Recorded {
	const all = nodes(db);
	const s = splice(all, archiveTip(all, headId(db), snap.campaign), snap);
	if (s.kind === 'duplicate') return { nodeId: s.nodeId, isNew: false, mismatches: [] };
	return transaction(db, () => {
		const { id } = db.prepare('SELECT min(coalesce(min(id), 0), 0) - 1 AS id FROM node').get() as {
			id: number;
		};
		db.prepare(
			`INSERT INTO node (id, kind, campaign, date, fingerprint, parent_id, ambiguous, source, observed_at, seq)
			 VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?,
			   (SELECT min(coalesce(min(seq), 1), 1) - 1 FROM node WHERE campaign = ?))`
		).run(
			id,
			snap.kind,
			snap.campaign,
			snap.date,
			snap.fingerprint,
			s.parentId,
			source,
			new Date().toISOString(),
			snap.campaign
		);
		if (s.followerId !== null)
			db.prepare('UPDATE node SET parent_id = ? WHERE id = ?').run(id, s.followerId);
		store(db, id, snap);
		return { nodeId: id, isNew: true, mismatches: [] };
	});
}

/** The node of the campaign with this fingerprint, if any. */
export function nodeByFingerprint(db: Db, campaign: string, fingerprint: string): number | null {
	const row = db
		.prepare('SELECT id FROM node WHERE campaign = ? AND fingerprint = ?')
		.get(campaign, fingerprint) as { id: number } | undefined;
	return row?.id ?? null;
}

/** The campaign that holds a save with this fingerprint, if any (the newest observation's). */
export function campaignOfFingerprint(db: Db, fingerprint: string): string | null {
	const row = db
		.prepare('SELECT campaign FROM node WHERE fingerprint = ? ORDER BY id DESC LIMIT 1')
		.get(fingerprint) as { campaign: string } | undefined;
	return row?.campaign ?? null;
}

/**
 * The dashboard campaign an archive's campaign was tied to (`state` row `archive:<key>`), once
 * and for good: a deleted campaign's later saves come back under the same name, as the game
 * folder's do.
 */
export function archiveCampaign(db: Db, key: string): string | null {
	const row = db.prepare('SELECT value FROM state WHERE key = ?').get(`archive:${key}`) as
		{ value: string } | undefined;
	return row?.value ?? null;
}

export function setArchiveCampaign(db: Db, key: string, campaign: string) {
	db.prepare('INSERT OR REPLACE INTO state (key, value) VALUES (?, ?)').run(
		`archive:${key}`,
		campaign
	);
}

/**
 * Replaces the stored reading of a save seen before, without moving the head (a re-read by a newer
 * reader is no observation). A save not in the graph was read before and its campaign deleted
 * since (`deleteCampaign`): it stays out, null.
 */
export function refresh(db: Db, snap: Snapshot): Recorded | null {
	const row = db
		.prepare('SELECT id FROM node WHERE campaign = ? AND fingerprint = ?')
		.get(snap.campaign, snap.fingerprint) as { id: number } | undefined;
	if (!row) return null;
	transaction(db, () => store(db, row.id, withLogFields(snap, snapshotOf(db, row.id))));
	return { nodeId: row.id, isNew: false, mismatches: [] };
}

/** A save's reading with what only the mod's log knows (events, daily stockpiles) kept from `log`. */
export function withLogFields(save: Snapshot, log: Snapshot): Snapshot {
	return {
		...save,
		timelineId: save.timelineId ?? log.timelineId,
		previousTimelineId: save.previousTimelineId ?? log.previousTimelineId,
		logEvents: save.logEvents ?? log.logEvents,
		ticks: save.ticks ?? log.ticks,
		multiplayer: save.multiplayer || fromMod(log),
		players: save.players
	};
}

/**
 * Whether a stored reading's `multiplayer` came from the mod's monthly line: a log month's, or a
 * save's whose own player count could not say so (below 2). A reading from before READER 56 has no
 * count — its flag may be the old one-account rule's (the native build names the account in single
 * player), so a re-read drops it.
 */
const fromMod = (s: Snapshot) =>
	s.multiplayer && (s.kind === 'log' || (typeof s.players === 'number' && s.players < 2));

/**
 * The node of a loaded save, from the mod's `load` line: of the campaign's nodes in the month with
 * that timeline id, the latest not after the load's date (the save itself, if it was read). Six
 * random digits repeat across a long campaign, but hardly within one month's window.
 */
export function loadedNode(db: Db, campaign: string, date: string, id: number): number | null {
	const row = db
		.prepare(
			`SELECT n.id FROM node n JOIN snapshot s ON s.node_id = n.id
			WHERE n.campaign = ? AND n.date <= ? AND json_extract(s.json, '$.timelineId') = ?
			ORDER BY n.date DESC, n.id DESC LIMIT 1`
		)
		.get(campaign, date, id) as { id: number } | undefined;
	return row?.id ?? null;
}

/** A save file as last read: its `mtime:size` and the reader that read it. */
export type ReadFile = { version: string; reader: string };

/** The save files read so far, by path below the save folder. */
export function readFiles(db: Db): Map<string, ReadFile> {
	const rows = db.prepare('SELECT path, version, reader FROM save_file').all() as ({
		path: string;
	} & ReadFile)[];
	return new Map(rows.map((r) => [r.path, { version: r.version, reader: r.reader }]));
}

export function noteFile(db: Db, path: string, file: ReadFile) {
	db.prepare('INSERT OR REPLACE INTO save_file (path, version, reader) VALUES (?, ?, ?)').run(
		path,
		file.version,
		file.reader
	);
}

/**
 * Stores a node's snapshot. Its galaxy (and the lists as if all were surveyed) go to the
 * campaign's `galaxy` row instead, if it is the latest. Call within a `transaction`.
 */
function store(db: Db, nodeId: number, snap: Snapshot) {
	if (snap.galaxy) {
		const row = db.prepare('SELECT date FROM galaxy WHERE campaign = ?').get(snap.campaign) as
			{ date: string } | undefined;
		if (!row || row.date <= snap.date)
			db.prepare('INSERT OR REPLACE INTO galaxy (campaign, date, json) VALUES (?, ?, ?)').run(
				snap.campaign,
				snap.date,
				JSON.stringify({ systems: snap.galaxy, surveyedAll: snap.surveyedAll })
			);
	}
	db.prepare('INSERT OR REPLACE INTO snapshot (node_id, json) VALUES (?, ?)').run(
		nodeId,
		JSON.stringify({ ...snap, galaxy: null, surveyedAll: null })
	);
	forget(db, nodeId);
}

/** The campaign's galaxy as last read (its date), or null before the first save that has one. */
export function galaxyOf(
	db: Db,
	campaign: string
): { date: string; systems: GalaxySystem[]; surveyedAll: Snapshot['surveyedAll'] } | null {
	const row = db.prepare('SELECT date, json FROM galaxy WHERE campaign = ?').get(campaign) as
		{ date: string; json: string } | undefined;
	if (!row) return null;
	const v = JSON.parse(row.json);
	// rows before 2026-10-18 hold the systems alone
	return Array.isArray(v)
		? { date: row.date, systems: v, surveyedAll: null }
		: { date: row.date, systems: v.systems, surveyedAll: v.surveyedAll ?? null };
}

/**
 * Notes each installed mod's version and update time, when they differ from its last note (or it
 * is new), with the time of this start and the game date of the head: the mods tab's updates.
 */
export function noteModVersions(db: Db, mods: ModInfo[], seenAt: string, gameDate: string | null) {
	const last = db.prepare(
		'SELECT version, supported, updated FROM mod_version WHERE name = ? ORDER BY seen_at DESC LIMIT 1'
	);
	const add = db.prepare(
		'INSERT INTO mod_version (name, version, supported, updated, seen_at, game_date) VALUES (?, ?, ?, ?, ?, ?)'
	);
	for (const m of mods) {
		const prev = last.get(m.name) as
			{ version: string | null; supported: string | null; updated: string | null } | undefined;
		if (
			!prev ||
			prev.version !== m.version ||
			prev.supported !== m.supportedVersion ||
			prev.updated !== m.updated
		)
			add.run(m.name, m.version, m.supportedVersion, m.updated, seenAt, gameDate);
	}
}

/** Every note of `noteModVersions`, oldest first. */
export function modVersions(db: Db): ModVersionSeen[] {
	return (
		db
			.prepare(
				'SELECT name, version, supported, updated, seen_at, game_date FROM mod_version ORDER BY seen_at'
			)
			.all() as {
			name: string;
			version: string | null;
			supported: string | null;
			updated: string | null;
			seen_at: string;
			game_date: string | null;
		}[]
	).map((r) => ({
		name: r.name,
		version: r.version,
		supportedVersion: r.supported,
		updated: r.updated,
		seenAt: r.seen_at,
		gameDate: r.game_date
	}));
}

function sourceOf(db: Db, nodeId: number): string {
	return (db.prepare('SELECT source FROM node WHERE id = ?').get(nodeId) as { source: string })
		.source;
}

/**
 * The mod reports `export_resource_income_to_variable`, assumed to be net income. Where the save
 * has a balance for the same moment the two must agree; a mismatch means the assumption is wrong.
 */
export function compareBalances(
	fromLog: Resources,
	fromSave: Resources,
	tolerance = 0.05
): string[] {
	return Object.keys(fromSave)
		.filter((k) => k in fromLog && Math.abs(fromLog[k] - fromSave[k]) > tolerance)
		.map((k) => `${k}: mod ${fromLog[k]} vs save ${fromSave[k]}`);
}

/**
 * The branch's newest snapshot from a save at `nodeId` or before it — read alone, for what the
 * layout needs on every page without parsing the whole history.
 */
export function latestSave(db: Db, nodeId: number): Snapshot | null {
	const branch = path(nodes(db), nodeId);
	if (!branch.length) return null;
	const p = parsedOf(db, branch[0].campaign);
	for (const n of branch.reverse())
		if (slimOf(db, p, n.id).snap.kind === 'save') return fullOf(db, p, n.id);
	return null;
}

/**
 * Snapshots root → node: the history of the branch that node is on. Shared and frozen: copy
 * before changing one. The `NEWEST_ONLY` fields are in the newest snapshot that has them only.
 */
export function history(db: Db, nodeId: number): Snapshot[] {
	const branch = path(nodes(db), nodeId);
	if (!branch.length) return [];
	const p = parsedOf(db, branch[0].campaign);
	const slim = branch.map((n) => slimOf(db, p, n.id));
	const snaps = slim.map((c) => c.snap);
	for (const key of NEWEST_ONLY) {
		const i = slim.findLastIndex((c) => c.has.includes(key));
		if (i >= 0) snaps[i] = fullOf(db, p, branch[i].id);
	}
	return snaps;
}

/**
 * Manual correction of a guessed parent. Refuses an unknown node, a parent of another campaign,
 * and a cycle.
 */
export function setParent(db: Db, nodeId: number, parentId: number | null) {
	const node = nodeById(db, nodeId);
	if (!node) throw new Error(`no node ${nodeId}`);
	if (parentId !== null) {
		const parent = nodeById(db, parentId);
		if (!parent) throw new Error(`no node ${parentId}`);
		if (parent.campaign !== node.campaign)
			throw new Error(`node ${parentId} belongs to another campaign`);
		if (path(nodes(db), parentId).some((n) => n.id === nodeId))
			throw new Error(`node ${parentId} descends from ${nodeId}; that would make a cycle`);
	}
	db.prepare('UPDATE node SET parent_id = ?, ambiguous = 0 WHERE id = ?').run(parentId, nodeId);
}

/** The campaign's plan changes, in the order made (#lib/planner/replay.ts replays them). */
export function planEvents(db: Db, campaign: string): PlanEvent[] {
	const rows = db
		.prepare(
			'SELECT id, node_id, at, goal, op, json FROM plan_event WHERE campaign = ? ORDER BY id'
		)
		.all(campaign) as {
		id: number;
		node_id: number;
		at: string;
		goal: string;
		op: string;
		json: string;
	}[];
	return rows.map((r) => ({
		id: r.id,
		nodeId: r.node_id,
		at: r.at,
		goal: r.goal,
		op: r.op as PlanOp,
		data: JSON.parse(r.json)
	}));
}

/** Appends plan changes made at a node, in one transaction; returns their ids. */
export function addPlanEvents(
	db: Db,
	campaign: string,
	nodeId: number,
	changes: { goal: string; op: PlanOp; data: unknown }[],
	at = new Date().toISOString()
): number[] {
	const insert = db.prepare(
		'INSERT INTO plan_event (campaign, node_id, at, goal, op, json) VALUES (?, ?, ?, ?, ?, ?)'
	);
	return transaction(db, () =>
		changes.map((c) =>
			Number(
				insert.run(campaign, nodeId, at, c.goal, c.op, JSON.stringify(c.data ?? {})).lastInsertRowid
			)
		)
	);
}
