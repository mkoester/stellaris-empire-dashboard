import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';

// Where the dashboard keeps its own files, and which game folders it reads. Environment variables
// win (the dev setup in AGENTS.md), then `config.json` in the app data folder, written by /setup.

/** The folders a player picks; everything else follows from them. */
export type Config = {
	/** the game's install folder (holds `launcher-settings.json`), read by the extraction */
	gameDir?: string;
	/** the game's user folder (holds `save games/`, `logs/`, `mod/`, the launcher's DB) */
	userDir?: string;
	/**
	 * the saves, where not `<userDir>/save games`: Steam Cloud keeps a cloud save in
	 * `Steam/userdata/<id>/281990/remote/save games`, everything else stays in the user folder
	 */
	saveDir?: string;
	/** the companion mod's `game.log`; default `<userDir>/logs/game.log` */
	gameLog?: string;
	/**
	 * Pdx-Unlimiter's Stellaris saves (`<its data folder>/savegames/stellaris`): read after the
	 * start, in the background, into each campaign's past (`pdxu.ts`); unset = none
	 */
	pdxuDir?: string;
	/** Save parsers at once (`watch.ts`): the start, a campaign read again, the archive. */
	parallelWorkers?: number;
	/** false: the packaged launcher opens no browser at start (`release/launcher.mjs`); default true */
	openBrowser?: boolean;
};

export const DEFAULT_PARALLEL_WORKERS = 2;
export const MAX_PARALLELISM = 8;

export function configuredParallelism(config: Config) {
	return { parallelWorkers: bounded(config.parallelWorkers, DEFAULT_PARALLEL_WORKERS) };
}

function bounded(value: number | undefined, fallback: number) {
	return valid(value) ? value! : fallback;
}

const valid = (value: unknown) =>
	Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_PARALLELISM;

/** What in a (hand-edited) config.json is ignored for the defaults, as log lines. */
export function parallelismProblems(config: Config): string[] {
	const used = configuredParallelism(config);
	return (['parallelWorkers'] as const)
		.filter((key) => config[key] !== undefined && !valid(config[key]))
		.map(
			(key) =>
				`config.json: "${key}": ${JSON.stringify(config[key])} is not a whole number from 1 to ${MAX_PARALLELISM}, using ${used[key]}`
		);
}

/** Where the reading settings are changed, for the start's log. */
export const parallelismHint = (appDir: string) =>
	`change it on the dashboard's /setup page ("Save reading performance"), or in ${join(appDir, 'config.json')}: "parallelWorkers", 1 to ${MAX_PARALLELISM}; then restart the dashboard`;

export type Paths = {
	dashboardDb: string;
	saveDir: string;
	/** the user folder: mods, the launcher's DB and `dlc_load.json` (a dev run: the saves' parent) */
	userDir: string;
	/** the extraction's SQLite; unset = extract from `gameDir` */
	dataDb?: string;
	gameDir?: string;
	gameLog?: string;
	/** a save archive read in the background (Pdx-Unlimiter's storage) */
	archiveDir?: string;
};

type Env = Record<string, string | undefined>;

export const APP = 'stellaris-empire-dashboard';

/**
 * The user's data folder on Linux: `$XDG_DATA_HOME`, default `~/.local/share`. In a Flatpak
 * (`FLATPAK_ID`), `XDG_DATA_HOME` is the app's own `~/.var/app/<id>/data`; the host's is
 * `HOST_XDG_DATA_HOME` when the host set one. The Steam and Paradox folders are there, and so is
 * the dashboard's own, which the Flatpak shares with a zip install (docs/packaging.md).
 */
export function dataHome(env: Env, home: string): string {
	const fallback = posix.join(home, '.local', 'share');
	return (env.FLATPAK_ID ? env.HOST_XDG_DATA_HOME : env.XDG_DATA_HOME) || fallback;
}

/**
 * `%APPDATA%\<app>` on Windows, `~/Library/Application Support/<app>` on macOS,
 * `dataHome()/<app>` (`$XDG_DATA_HOME`, default `~/.local/share`) elsewhere.
 */
export function appDataDir(platform: string, env: Env, home: string): string {
	if (platform === 'win32') return join(env.APPDATA || join(home, 'AppData', 'Roaming'), APP);
	if (platform === 'darwin') return join(home, 'Library', 'Application Support', APP);
	return join(dataHome(env, home), APP);
}

export const saveDirOf = (userDir: string) => join(userDir, 'save games');

/** The paths to run with, or null while a folder is still missing (→ /setup). */
export function resolvePaths(env: Env, config: Config, appDir: string): Paths | null {
	const saveDir =
		env.STELLARIS_SAVE_DIR || config.saveDir || (config.userDir && saveDirOf(config.userDir));
	const dataDb = env.STELLARIS_DATA_DB || undefined;
	const gameDir = env.STELLARIS_GAME_DIR || config.gameDir;
	if (!saveDir || (!dataDb && !gameDir)) return null;
	return {
		dashboardDb: env.DASHBOARD_DB || join(appDir, 'dashboard.sqlite'),
		saveDir,
		userDir: (!env.STELLARIS_SAVE_DIR && config.userDir) || dirname(saveDir),
		dataDb,
		gameDir,
		// The companion mod writes to the user folder's game.log: read it whenever the saves come
		// from the user folder /setup picked (only the mod's `SDASH` lines count, so without the mod
		// nothing happens). A dev run's saves come from STELLARIS_SAVE_DIR and its game.log stays
		// opt-in, so it never follows the real game by itself.
		gameLog:
			env.STELLARIS_GAME_LOG ||
			config.gameLog ||
			(!env.STELLARIS_SAVE_DIR && config.userDir
				? join(config.userDir, 'logs', 'game.log')
				: undefined),
		// like game.log: a dev run reads an archive only when given one
		archiveDir: env.PDXU_SAVE_DIR || (!env.STELLARIS_SAVE_DIR && config.pdxuDir) || undefined
	};
}

const configFile = (appDir: string) => join(appDir, 'config.json');

/** The stored config; empty when there is none or it does not parse. */
export function readConfig(appDir: string): Config {
	try {
		const c = JSON.parse(readFileSync(configFile(appDir), 'utf8'));
		return typeof c === 'object' && c !== null ? c : {};
	} catch {
		return {};
	}
}

export function writeConfig(appDir: string, config: Config) {
	mkdirSync(appDir, { recursive: true });
	const tmp = `${configFile(appDir)}.tmp`;
	writeFileSync(tmp, JSON.stringify(config, null, '\t') + '\n');
	renameSync(tmp, configFile(appDir));
}
