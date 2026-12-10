import { createHash } from 'node:crypto';
import { astralVariables } from '#lib/astral.ts';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { availableParallelism, cpus, freemem, homedir, totalmem } from 'node:os';
import { physicalCores } from './cores.ts';
import { dirname, isAbsolute, join } from 'node:path';
import {
	appDataDir,
	configuredParallelism,
	parallelismHint,
	parallelismProblems,
	readConfig,
	resolvePaths,
	writeConfig,
	type Config
} from './config.ts';
import {
	campaignMods,
	getSetting,
	setSetting,
	headCampaign,
	headId,
	history,
	latestSave,
	loadedNode,
	nodeById,
	noteModVersions,
	openDb,
	record,
	nodeLabel,
	type Db,
	type Recorded
} from './db.ts';
import { campaignModSet, modChanges, trackedMods, type CampaignMods } from '#lib/addons.ts';
import type { GameData, ModInfo, Tick } from '#lib/types.ts';
import { tailLog, toLogSnapshot, type FeedFormat } from './feed.ts';
import { loadDataMods, loadDataVersion, loadGameData } from './gamedata.ts';
import { LINE_READER } from './readerLine.ts';
import { loadExplanations, type Explanations } from './explain.ts';
import { dataStore, type DataStore } from './dataStore.ts';
import { dataDbFor, ensureDataDb, extractorFromEnv, type DataMod } from './extract.ts';
import {
	launcherPlaysets,
	loadModContent,
	loadModDescriptors,
	readLoadOrder,
	type ModContent
} from './mods.ts';
import { withModContent } from '#lib/modContent.ts';
import { Jomini } from 'jomini';
import { currentRequest, requestedNode } from './request.ts';
import { cardsForEmpire } from '#lib/empireCards.ts';
import { updateHours, viewedCampaign } from './settings.ts';
import { scheduleUpdateChecks, stopUpdateChecks } from './updates.ts';
import { watchSaves, type Watcher } from './watch.ts';
import { versionLine } from '#lib/versions.ts';
import { gameNote, RELEASES_PAGE, type GameNote } from '#lib/gameNote.ts';
import { gameVersion, steamBranch } from './locate.ts';

// Process-wide wiring: one database, one save watcher, optionally one game.log reader for the
// companion mod, and one event bus for live updates.
// The folders come from the environment or `config.json` (`config.ts`); while one is missing the
// dashboard waits in `setup` and every page leads to /setup, which writes the config and starts it.
// Without STELLARIS_DATA_DB the game data is extracted from the game folder first (`extract.ts`).

// Kept on globalThis: Vite re-imports this module when a server file changes in dev, and a fresh
// module-level copy would start a second watcher on the same DB (seen: it re-read the saves and
// moved the head back, so the next autosave was filed as a branch) and a second event bus that
// open pages never hear.
type State = {
	updates: EventEmitter;
	starting?: Promise<void>;
	status: 'setup' | 'starting' | 'running';
	/** why the last start failed, shown on /setup */
	error?: string;
	/** what the start is doing, for the launcher's page meanwhile (`startNote()`) */
	startNote?: string;
	/** the save archive's reading in the background (`archiveProgress()`), while under way */
	archive?: { read: number; total: number } | null;
	db?: Db;
	/** the game data per mod set (`dataStore.ts`); each campaign reads its own (`dataOf()`) */
	data?: DataStore<DataMod[], GameDataSet>;
	/** each campaign's mods, resolved once until its saves or the launcher's files change */
	campaignData?: Map<string, CampaignData>;
	/** what each mod set adds beside its data DB (`modContentOf()`), by its mods */
	modContent?: Map<string, ModContent>;
	/** what reading a mod's files needs: the parser, and the game folder for its variables */
	modReader?: { jomini: Jomini; gameDir: string | undefined };
	/** the launcher's files as last seen (`dlc_load.json`, `launcher-v2.sqlite`): mtimes */
	launcherStamp?: string;
	launcherTimer?: ReturnType<typeof setInterval>;
	/** one data set for every campaign, set by a throwaway test instead of starting (docs/testing.md) */
	gameData?: GameData;
	explanations?: Explanations;
	mods?: ModInfo[];
	userDir?: string; // the Stellaris user folder (`Paths.userDir`): mods, launcher, logs
	saveDir?: string;
	watcher?: Watcher;
	/** stops following game.log */
	stopTail?: () => void;
	/** re-reads asked for while the start still reads the head campaign: run once the watcher is up */
	rereadLater?: (() => void)[];
	/** The node of the save the player just loaded (the mod's `load` line), for the next observation. */
	loadedFrom?: number | null;
	/** a game this release was not built for: its version or Steam branch, read at start */
	gameNote?: GameNote | null;
	/** The companion mod writes a log format this build does not read (until a month is read). */
	feedFormat?: FeedFormat;
	/** when the last save or month was recorded, and the last daily tick (ms): which came last */
	recordedAt?: number;
	lastTick?: { date: string; at: number };
	/** the research options the companion mod logged last (0.13.0), for the campaign then played */
	techOptions?: LiveTechOptions;
};

/** The research options on offer on a day, from the companion mod (on the 2nd of each month). */
export type LiveTechOptions = { campaign: string; date: string; techs: string[] };
const g = globalThis as typeof globalThis & { __stellarisDashboard?: State };
const state: State = (g.__stellarisDashboard ??= { updates: new EventEmitter(), status: 'setup' });

export const updates = state.updates;

/** What pages read from one data DB. */
type GameDataSet = {
	gameData: GameData;
	explanations: Explanations;
	/** the game version and build the game data was extracted from */
	dataVersion: string | null;
	/** the mods it was extracted with (`meta.mods`), null when the data DB cannot tell */
	dataMods: string[] | null;
};

/** A campaign's mods and the data DB they make. */
type CampaignData = { set: CampaignMods; mods: DataMod[] };

const loadSet = (file: string): GameDataSet => ({
	gameData: loadGameData(file),
	explanations: loadExplanations(file),
	dataVersion: loadDataVersion(file),
	dataMods: loadDataMods(file)
});

/**
 * The campaign's mods (`campaignModSet()`: its latest save's, in the launcher's order), with
 * absolute folders. A campaign without a save yet (null) takes the launcher's last start.
 */
function campaignData(campaign: string | null): CampaignData {
	const cache = (state.campaignData ??= new Map());
	const key = campaign ?? '';
	let c = cache.get(key);
	if (!c) {
		const userDir = state.userDir ?? '';
		const active = campaign !== null && state.db ? campaignMods(state.db, campaign) : null;
		const remembered =
			campaign !== null && state.db ? getSetting(state.db, orderKey(campaign)) : undefined;
		const set = campaignModSet(
			active,
			state.mods ?? [],
			userDir ? readLoadOrder(userDir) : [],
			userDir ? launcherPlaysets(userDir) : [],
			Array.isArray(remembered) ? remembered : []
		);
		const mods = set.mods.map((m) => ({
			path: isAbsolute(m.path) ? m.path : join(userDir, m.path),
			updated: m.updated
		}));
		cache.set(key, (c = { set, mods }));
	}
	return c;
}

/**
 * The texts and techs a mod set adds (the data DB holds names only for what its tables know):
 * read from the mods' folders once per set, until the launcher's files change.
 */
function modContentOf(mods: DataMod[]): ModContent {
	const cache = (state.modContent ??= new Map());
	const key = JSON.stringify(mods);
	let c = cache.get(key);
	if (!c) {
		const r = state.modReader;
		c = r
			? loadModContent(
					mods.map((m) => m.path),
					r.gameDir,
					r.jomini
				)
			: { text: {}, techs: {} };
		cache.set(key, c);
	}
	return c;
}

const withMods = new WeakMap<GameDataSet, Map<ModContent, GameDataSet>>();

/** A data set with the mod set's texts and techs (`withModContent()`), made once per pair. */
function withModsOf(set: GameDataSet, mods: DataMod[]): GameDataSet {
	const content = modContentOf(mods);
	if (!Object.keys(content.text).length && !Object.keys(content.techs).length) return set;
	let per = withMods.get(set);
	if (!per) withMods.set(set, (per = new Map()));
	let made = per.get(content);
	if (!made) per.set(content, (made = { ...set, gameData: withModContent(set.gameData, content) }));
	return made;
}

/** The setting holding the load order seen while the campaign was played (`rememberOrder()`). */
const orderKey = (campaign: string) => `loadOrder:${campaign}`;

/**
 * A save just written by the running game: if the active playset (`dlc_load.json`) holds exactly
 * its mods, that is the order the game runs with — kept for the campaign, as the launcher rewrites
 * `dlc_load.json` on every later playset edit (2026-11-09: edited after playing, the order lost).
 */
function rememberOrder(campaign: string) {
	if (!state.db || !state.userDir) return;
	const launch = readLoadOrder(state.userDir);
	const set = campaignModSet(campaignMods(state.db, campaign), state.mods ?? [], launch, []);
	if (set.source?.kind !== 'launch') return;
	const before = getSetting(state.db, orderKey(campaign));
	if (JSON.stringify(before) !== JSON.stringify(launch))
		setSetting(state.db, orderKey(campaign), launch);
}

/**
 * The campaign's game data now: its own if extracted (loaded from disk at first use), else the
 * most recently used — while its own is extracted in the background, after which open pages
 * reload and its saves are read again with it (`extractFor()`).
 */
function dataOf(campaign: string | null): GameDataSet {
	if (!state.data) {
		if (state.gameData && state.explanations)
			return {
				gameData: state.gameData,
				explanations: state.explanations,
				dataVersion: null,
				dataMods: null
			};
		throw new Error('dashboard not started');
	}
	const { mods } = campaignData(campaign);
	const own = state.data.get(mods);
	if (own) return withModsOf(own.data, mods);
	extractFor(campaign);
	const latest = state.data.latest();
	if (!latest) throw new Error('dashboard not started');
	return withModsOf(latest.data, mods);
}

/** Extracts the campaign's game data in the background, then reloads pages and reads its saves. */
function extractFor(campaign: string | null) {
	const { mods } = campaignData(campaign);
	if (!state.data || state.data.pending(mods)) return;
	updates.emit('update', 'refreshed'); // open pages show the banner
	state.data
		.ensure(mods)
		.then(() => {
			updates.emit('update', 'refreshed');
			if (campaign !== null)
				return reread(campaign).then((n) => {
					if (n) console.log(`read ${n} saves of ${campaign} again with its game data`);
					updates.emit('update', 'refreshed');
				});
		})
		.catch((e) => console.error(`game data for ${campaign ?? 'new games'}:`, e));
}

// The viewed campaign's data, once per request: pages call the getters many times.
const perRequest = new WeakMap<object, GameDataSet>();
function viewedData(): GameDataSet {
	const event = currentRequest();
	// no request: the head campaign's
	if (!event) return dataOf(state.db ? headCampaign(state.db) : null);
	let d = perRequest.get(event);
	if (!d) perRequest.set(event, (d = dataOf(state.db ? viewedCampaign(state.db) : null)));
	return d;
}

// The cards as the shown node's empire sees them (#lib/empireCards.ts), once per request.
const cardsPerRequest = new WeakMap<object, Explanations>();
export function getExplanations(): Explanations {
	const all = viewedData().explanations;
	const event = currentRequest();
	if (!event || !state.db) return all;
	let cards = cardsPerRequest.get(event);
	if (!cards) {
		const node = nodeById(state.db, requestedNode())?.id ?? headId(state.db);
		const s = node === null ? null : latestSave(state.db, node);
		cardsPerRequest.set(event, (cards = cardsForEmpire(all, viewedData().gameData, s)));
	}
	return cards;
}

/** The game version and build the game data comes from (`Cygnus v4.5.3 (7793)`), null if unknown. */
export const dataVersion = () => viewedData().dataVersion;

/**
 * The packaged launcher's start line (`release/launcher.mjs`): this build and the head campaign's
 * game version. Read once `start()` is done; before the folders are set there is no game data.
 */
export function startVersions(): string {
	let game: string | null = null;
	try {
		game = dataVersion();
	} catch {
		// not started: /setup
	}
	return versionLine(__APP_VERSION__, game);
}

/** The mods the viewed campaign's game data includes ([] none), null when the data DB cannot tell. */
export const dataMods = () => viewedData().dataMods;

export const getGameData = (): GameData => viewedData().gameData;

/**
 * The viewed campaign's mods as the game data takes them: where their order comes from, which
 * have no folder, and whether its own data is still being extracted (pages show the older one).
 */
export function campaignDataState(): {
	source: CampaignMods['source'];
	missing: string[];
	mods: number;
	extracting: boolean;
} | null {
	if (!state.data || !state.db) return null;
	const { set, mods } = campaignData(viewedCampaign(state.db));
	return {
		source: set.source,
		missing: set.missing,
		mods: mods.length,
		extracting: state.data.pending(mods)
	};
}

/** The installed mods' descriptors, read at start. */
export function getMods(): ModInfo[] {
	if (!state.mods) throw new Error('dashboard not started');
	return state.mods;
}

/** The active playset's load order (`dlc_load.json`, rewritten on every playset edit), read on each call. */
export function getLoadOrder(): string[] {
	return state.userDir ? readLoadOrder(state.userDir) : [];
}

export function getDb(): Db {
	if (!state.db) throw new Error('dashboard not started');
	return state.db;
}

/** The save just loaded in game, until the next observation switches to its branch. */
export const pendingLoad = (): number | null => state.loadedFrom ?? null;

/** A log format of the companion mod this build skips, for the layout's banner. */
export const unsupportedFeed = (): FeedFormat | null => state.feedFormat ?? null;

/** Why this game is not the one the release was built for (`#lib/gameNote.ts`), null when it is. */
export const gameWarning = (): GameNote | null => state.gameNote ?? null;

function setFeedFormat(f: FeedFormat | undefined) {
	if (f?.format === state.feedFormat?.format) return;
	state.feedFormat = f;
	if (f) console.warn(`game.log: companion mod log format ${f.format} is not read by this build`);
	updates.emit('update', 'refreshed'); // open pages show or drop the banner
}

/**
 * The game data per mod set: extracted next to the dashboard's data, or a dev run's one data DB
 * for every campaign (`STELLARIS_DATA_DB`, unmodded).
 */
function gameDataStore(gameDir: string, fixed: string | undefined) {
	const extractor = extractorFromEnv(process.env);
	const files = new Map<string, string>(); // reads the game folder once per mod set
	const fileFor = (mods: DataMod[]) => {
		if (fixed) return fixed;
		const key = JSON.stringify(mods);
		let f = files.get(key);
		if (!f) files.set(key, (f = dataDbFor(gameDir, appDir(), extractor, mods).file));
		return f;
	};
	return dataStore<DataMod[], GameDataSet>({
		fileFor,
		exists: existsSync,
		ensure: async (mods) => fixed ?? ensureDataDb(gameDir, appDir(), extractor, console.log, mods),
		load: loadSet
	});
}

/**
 * Who read a campaign's saves: the reader and the campaign's data DB (its file, as the stamp of
 * its content) — another data DB means another reading — and a hash of its mods' texts, which
 * name systems and the like. Before it is extracted: `pending`.
 */
function readerOf(campaign: string): string {
	const { mods } = campaignData(campaign);
	const file = state.data?.get(mods)?.file;
	if (!file || !existsSync(file)) return `${LINE_READER}:pending`;
	const data = statSync(file);
	return `${LINE_READER}:${data.mtimeMs}:${data.size}${textHash(modContentOf(mods).text)}`;
}

/** A new save may name other mods: the campaign's data follows it, its saves read again. */
function modsMayHaveChanged(campaign: string) {
	const before = state.campaignData?.get(campaign);
	state.campaignData?.delete(campaign);
	if (before) follow(campaign, before, `${campaign}'s latest save`);
}

/**
 * The campaign's mods resolved again: on a change its data follows, its saves read again. True
 * when they changed.
 */
function follow(campaign: string, before: CampaignData, why: string): boolean {
	const after = campaignData(campaign);
	if (JSON.stringify(after.mods) === JSON.stringify(before.mods)) return false;
	console.log(`${why}: ${campaign}'s game data follows (${after.mods.length} mods)`);
	if (state.data?.get(after.mods))
		reread(campaign)
			.then(() => updates.emit('update', 'refreshed'))
			.catch((e) => console.error(`reading ${campaign}'s saves again:`, e));
	else extractFor(campaign);
	return true;
}

/**
 * Reads the campaign's saves again with its game data. Asked for while the start still reads (a
 * campaign's first save names its mods), it waits for the watcher.
 */
function reread(campaign: string): Promise<number> {
	if (state.watcher) return state.watcher.reread(campaign);
	return new Promise((resolve, reject) =>
		(state.rereadLater ??= []).push(() => void reread(campaign).then(resolve, reject))
	);
}

/** How often the launcher's files are checked for a playset change. */
const LAUNCHER_POLL_MS = 5000;

const launcherStamp = (userDir: string) =>
	['dlc_load.json', 'launcher-v2.sqlite', 'launcher-v2.sqlite-wal']
		.map((f) => {
			try {
				return statSync(join(userDir, f)).mtimeMs;
			} catch {
				return 0;
			}
		})
		.join(':');

/**
 * The launcher wrote its files — it does at every start and playset edit, and when Steam updated a
 * mod: every campaign's mods are resolved again (the order may come from another playset now).
 * Only what changed is acted on: a mod updated, added or removed (its texts read again, open pages
 * reloaded), a campaign whose mods or order changed (its data extracted, its saves read again).
 * Otherwise nothing happens: before 0.2.5 each write re-read every mod's texts and reloaded every
 * page.
 */
function watchLauncher() {
	if (!state.userDir || !state.saveDir) return;
	const stamp = launcherStamp(state.userDir);
	if (stamp === state.launcherStamp) return;
	state.launcherStamp = stamp;
	const mods = loadModDescriptors(state.userDir);
	const changes = modChanges(state.mods ?? [], mods);
	state.mods = mods;
	if (changes.length) {
		console.log(`launcher: mods changed: ${changes.join(', ')}`);
		state.modContent = new Map(); // an updated mod brings new texts
	}
	const before = new Map(state.campaignData);
	state.campaignData = new Map();
	const why = changes.length ? 'mods changed' : 'launcher playset changed';
	let followed = false;
	for (const [campaign, c] of before)
		if (campaign !== '' && follow(campaign, c, why)) followed = true;
	if (changes.length || followed) updates.emit('update', 'refreshed');
}

function takeLoaded(): number | null {
	const id = state.loadedFrom ?? null;
	state.loadedFrom = null;
	return id;
}

function recorded(r: Recorded, source: string) {
	const label = state.db ? nodeLabel(state.db, r.nodeId) : `id ${r.nodeId}`;
	console.log(`${r.isNew ? 'new ' : 'seen'} node ${label} ← ${source}`);
	for (const m of r.mismatches) console.warn(`mod and save disagree on net income: ${m}`);
	state.recordedAt = Date.now();
	updates.emit('update', r.nodeId);
}

/**
 * The game date of the latest data, in the order it came: the last daily tick of the companion
 * mod when it came after the last save or month, else the head's date (`headDate`). By arrival,
 * not by date: after loading an older save, the older ticks are the latest data.
 */
/**
 * The research options the mod logged last for `campaign`, or null. Memory only: the next autosave
 * holds them too, and a restart before it shows the save's until the next 2nd.
 */
export const liveTechOptions = (campaign: string): LiveTechOptions | null =>
	state.techOptions?.campaign === campaign ? state.techOptions : null;

export function lastDataDate(headDate: string | null): string | null {
	const t = state.lastTick;
	return t && t.at > (state.recordedAt ?? 0) ? t.date : headDate;
}

/** The campaigns with saves on disk; empty before the start. */
export const campaignsOnDisk = (): Set<string> => state.watcher?.onDisk() ?? new Set();

const appDir = () => appDataDir(process.platform, process.env, homedir());

export const status = () => state.status;

/**
 * What a start still under way is doing ("reading saves: 20 of 56"), for the packaged launcher's
 * page meanwhile (`release/launcher.mjs`); null once running or waiting for /setup.
 */
/** How far the background reading of the save archive (Pdx-Unlimiter's) is, null when idle. */
export const archiveProgress = () => state.archive ?? null;

export const startNote = (): string | null =>
	state.status === 'starting' ? (state.startNote ?? 'starting') : null;

/**
 * Whether the packaged launcher opens the browser once it serves (`release/launcher.mjs`): always
 * while the dashboard is not running — the folders are not set, or the start failed: the player
 * has to see /setup —, else when the launcher was not started with `--no-browser` (`asked`) and
 * `config.json`'s `openBrowser` (/setup) is not false.
 */
export const opensBrowser = (asked = true) =>
	state.status !== 'running' || (asked && readConfig(appDir()).openBrowser !== false);

/** What /setup shows: the stored folders and why the last start failed. */
export function setupState() {
	return {
		status: state.status,
		error: state.error,
		appDir: appDir(),
		config: readConfig(appDir()),
		resources: {
			parallelism: availableParallelism(),
			logicalProcessors: cpus().length,
			physicalCores: physicalCores(),
			totalMemory: totalmem(),
			freeMemory: freemem(),
			platform: process.platform
		}
	};
}

/**
 * Stores the folders and starts the dashboard with them. Once running, the new folders apply at
 * the next start (`restart`): the watcher and DB stay as they are.
 */
export async function configure(config: Config): Promise<{ restart: boolean }> {
	writeConfig(appDir(), config);
	if (state.status === 'running') return { restart: true };
	state.starting = undefined;
	state.error = undefined;
	await start();
	return { restart: false };
}

/**
 * Starts once per process; later calls (re-imports, a second init) get the same start-up. A failed
 * start leaves the dashboard in `setup` with the reason, never a crashed server.
 */
export function start(): Promise<void> {
	// once per process: /setup starts again, and Vite re-imports this module
	if (!process.listenerCount('sveltekit:shutdown')) process.once('sveltekit:shutdown', stop);
	return (state.starting ??= run().catch((e: Error) => {
		state.status = 'setup';
		state.error = e.message;
		console.error('cannot start:', e.message);
	}));
}

/**
 * The packaged launcher's shutdown (adapter-node's `sveltekit:shutdown`, emitted once the HTTP
 * server is closed): lets a start-up and the save being read finish, then closes the DB, which
 * folds the WAL back into it. Nothing is left running, so the process ends by itself.
 */
async function stop() {
	await state.starting;
	clearInterval(state.launcherTimer);
	stopUpdateChecks();
	state.stopTail?.();
	await state.watcher?.stop();
	state.db?.close();
	state.db = undefined;
	console.log('stopped');
}

/** `:<hash>` of the mods' texts for the reader key; none without any, so the key stays as it was. */
const textHash = (text: Record<string, string>) =>
	Object.keys(text).length
		? `:${createHash('sha256').update(JSON.stringify(text)).digest('hex').slice(0, 12)}`
		: '';

async function run() {
	const config = readConfig(appDir());
	const paths = resolvePaths(process.env, config, appDir());
	if (!paths) {
		state.status = 'setup';
		console.log('game folders not set yet: open the dashboard to pick them (/setup)');
		return;
	}
	state.status = 'starting';
	state.startNote = 'reading the game data';
	const { dashboardDb: dbFile, saveDir, userDir, gameLog, archiveDir } = paths;
	state.mods = loadModDescriptors(userDir);
	state.userDir = userDir;
	state.saveDir = saveDir;
	state.campaignData = new Map();
	state.modContent = new Map();
	state.gameNote = paths.gameDir
		? gameNote(gameVersion(paths.gameDir), steamBranch(paths.gameDir), __GAME_TARGET__)
		: null;
	if (state.gameNote)
		console.warn(
			state.gameNote.text + (state.gameNote.releases ? ` https://${RELEASES_PAGE}` : '')
		);
	state.modReader = { jomini: await Jomini.initialize(), gameDir: paths.gameDir };
	mkdirSync(dirname(dbFile), { recursive: true });
	const store = (state.db = openDb(dbFile));
	state.data = gameDataStore(paths.gameDir!, paths.dataDb);
	// the head campaign's data before the first page (later ones extract in the background)
	await state.data.ensure(campaignData(headCampaign(store)).mods);
	state.launcherStamp = launcherStamp(state.userDir);
	state.launcherTimer = setInterval(watchLauncher, LAUNCHER_POLL_MS);

	// Snapshots carry names from the data DB (prescripted empires, entry events): each campaign's
	// saves are read with its own data, and read again when that changes (its stamp in `reader`).
	for (const problem of parallelismProblems(config)) console.warn(problem);
	state.watcher = await watchSaves(store, saveDir, {
		...configuredParallelism(config),
		onIngest: (r) => {
			recorded(r, r.file);
			const campaign = r.campaign;
			// written by the running game (a start reads saves written while the dashboard was off)
			if (state.status === 'running') rememberOrder(campaign);
			modsMayHaveChanged(campaign);
		},
		loadedFrom: takeLoaded,
		onRefresh: (r) => {
			console.log(`${r.isNew ? 'late' : 're-read'} node ${nodeLabel(store, r.nodeId)} ← ${r.file}`);
			// a campaign new to the history is read in the background: its first save names its mods
			if (r.isNew) modsMayHaveChanged(r.campaign);
		},
		onError: (file, e) => console.error(`cannot ingest ${file}:`, e),
		prepare: async (campaign) => {
			const { mods } = campaignData(campaign);
			const { gameData } = (await state.data!.ensure(mods)).data;
			// the data DB's names win over a mod's texts; only what reading needs, as it is copied
			// to a parse worker with every save
			return {
				prescriptedNames: { ...modContentOf(mods).text, ...gameData.prescriptedNames },
				entryEvents: gameData.entryEvents,
				// with the counters astral action costs scale by (#lib/astral.ts)
				conditionVariables: [
					...gameData.conditionVariables,
					...astralVariables(gameData.astralActions)
				]
			};
		},
		reader: (campaign) => readerOf(campaign),
		onReading: ({ workers }) => {
			state.startNote = 'reading saves';
			const cores = physicalCores();
			console.log(
				`reading saves: ${workers ? `${workers} parse workers` : 'on the main thread'} (${cores ? `${cores} cores, ` : ''}${cpus().length} threads, ${availableParallelism()} available to Node)`
			);
			console.log(`  ${parallelismHint(appDir())}`);
		},
		onProgress: (read, total) => {
			console.log(`read ${read}/${total} saves`);
			state.startNote = `reading saves: ${read} of ${total}`;
		},
		archiveDir,
		onArchiveCampaign: (uuid, campaign, matched) =>
			console.log(
				`Pdx-Unlimiter campaign ${uuid}: ${matched ? `the history of ${campaign}` : `no save of it read yet, kept as ${campaign}`}`
			),
		onArchive: (read, total) => {
			console.log(`Pdx-Unlimiter history: read ${read}/${total} saves`);
			state.archive = read < total ? { read, total } : null;
			// pages show the months read so far once it is done (or every 100 saves)
			if (read === total || read % 100 === 0) updates.emit('update', 'refreshed');
		}
	});
	console.log('every campaign is up to date');
	for (const later of state.rereadLater?.splice(0) ?? []) later();
	// after the backfill, so the note carries the latest game date
	noteModVersions(
		store,
		trackedMods(state.mods),
		new Date().toISOString(),
		nodeById(store, headId(store))?.date ?? null
	);
	// the head's history parsed before the first page asks (`history()` keeps it)
	const head = headId(store);
	if (head !== null) history(store, head);
	state.status = 'running';
	scheduleUpdateChecks(updateHours());

	if (gameLog) {
		state.stopTail = await tailLog(gameLog, {
			onMonth: (m) => {
				setFeedFormat(undefined);
				// game.log names no campaign; months belong to whatever is being played.
				const campaign = headCampaign(store);
				if (campaign === null) return console.warn(`mod month ${m.date} before any save; skipped`);
				recorded(
					record(store, toLogSnapshot(m, campaign), 'game.log', takeLoaded()),
					`game.log ${m.date}`
				);
			},
			onTick: (t) => {
				state.lastTick = { date: t.date, at: Date.now() };
				updates.emit('tick', t satisfies Tick);
			},
			onTechOptions: (date, techs) => {
				const campaign = headCampaign(store);
				if (campaign === null) return;
				state.techOptions = { campaign, date, techs };
				updates.emit('update', 'refreshed'); // Upcoming and the tech tab show them
			},
			onLoad: (date, id) => {
				state.techOptions = undefined; // the left future's
				const campaign = headCampaign(store);
				state.loadedFrom =
					campaign === null || id === null ? null : loadedNode(store, campaign, date, id);
				console.log(
					`save loaded at ${date}: ${state.loadedFrom === null ? 'unknown node' : `node ${state.loadedFrom}`}`
				);
				// open pages ask whether to show it now (the layout's `loaded`)
				if (state.loadedFrom !== null) updates.emit('loaded');
			},
			onUnsupported: (f) => setFeedFormat({ format: f.format, newer: f.newer }),
			onError: (e) => console.error('game.log:', e)
		});
	}
}
