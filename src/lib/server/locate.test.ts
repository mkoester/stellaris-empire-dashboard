import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	sandboxHint,
	buildOf,
	cloudSaveGuesses,
	discover,
	isCloudDir,
	expandEnv,
	folderKey,
	gameDirGuesses,
	parseRegQuery,
	parseVdf,
	pdxuDirGuesses,
	branchOf,
	steamLibraries,
	uniqueBy,
	userDirGuesses,
	type Machine
} from './locate.ts';

// Shape of a real libraryfolders.vdf (Linux, 2026-10-20), paths made generic.
const VDF = `"libraryfolders"
{
	"0"
	{
		"path"		"/home/player/.local/share/Steam"
		"label"		""
		"contentid"		"6941543482284790878"
		"apps"
		{
			"281990"		"123"
		}
	}
	"1"
	{
		"path"		"/mnt/games/SteamLibrary"
		// a comment
		"label"		"games"
	}
}`;

describe('buildOf', () => {
	it("reads the build from launcher-settings.json's version", () => {
		expect(buildOf('Cygnus v4.5.3 (7793)')).toBe('7793'); // the 4.5.3 open beta, 2026-10-31
		expect(buildOf('Cygnus v4.5.2 (9776)')).toBe('9776');
		expect(buildOf('Cygnus v4.5.2')).toBeNull();
		expect(buildOf(null)).toBeNull();
	});
});

const MANIFEST_BETA = `"AppState"
{
	"appid"		"281990"
	"UserConfig"
	{
		"language"		"english"
		"BetaKey"		"stellaris_test"
	}
	"MountedConfig"
	{
		"language"		"english"
		"BetaKey"		"stellaris_test"
	}
}`;

describe('branchOf', () => {
	it("reads the installed branch from MountedConfig's BetaKey", () =>
		expect(branchOf(parseVdf(MANIFEST_BETA))).toBe('stellaris_test'));
	it('takes MountedConfig over UserConfig, which is only the choice before Steam updates', () =>
		expect(
			branchOf(
				parseVdf(
					'"AppState" { "UserConfig" { "BetaKey" "stellaris_test" } "MountedConfig" { "language" "english" } }'
				)
			)
		).toBe('public'));
	it('is public without a BetaKey or with an empty one', () => {
		expect(branchOf(parseVdf('"AppState" { "MountedConfig" { "language" "english" } }'))).toBe(
			'public'
		);
		expect(branchOf(parseVdf('"AppState" { "MountedConfig" { "BetaKey" "" } }'))).toBe('public');
		expect(branchOf(parseVdf('"AppState" { "appid" "281990" }'))).toBe('public');
	});
});

describe('parseVdf', () => {
	it('reads nested blocks and lists the libraries', () => {
		const vdf = parseVdf(VDF);
		expect(steamLibraries(vdf)).toEqual([
			'/home/player/.local/share/Steam',
			'/mnt/games/SteamLibrary'
		]);
		const first = (vdf.libraryfolders as Record<string, Record<string, unknown>>)['0'];
		expect(first.apps).toEqual({ '281990': '123' });
	});
	it('unescapes Windows paths', () => {
		const vdf = parseVdf('"libraryfolders" { "0" { "path" "D:\\\\SteamLibrary" } }');
		expect(steamLibraries(vdf)).toEqual(['D:\\SteamLibrary']);
	});
	it('is empty for something else', () => expect(steamLibraries(parseVdf('"x" { }'))).toEqual([]));
});

describe('registry values', () => {
	const out =
		'\r\nHKEY_CURRENT_USER\\Software\\Valve\\Steam\r\n    SteamPath    REG_SZ    c:/program files (x86)/steam\r\n\r\n';
	it('parses reg query output', () => {
		expect(parseRegQuery(out)).toEqual([
			{
				key: 'HKEY_CURRENT_USER\\Software\\Valve\\Steam',
				name: 'SteamPath',
				value: 'c:/program files (x86)/steam'
			}
		]);
	});
	it('expands %VAR% case-insensitively and keeps unknown ones', () => {
		expect(expandEnv('%USERPROFILE%\\Documents', { UserProfile: 'C:\\Users\\a' })).toBe(
			'C:\\Users\\a\\Documents'
		);
		expect(expandEnv('%NOPE%\\x', {})).toBe('%NOPE%\\x');
	});
});

const win = (values: Record<string, string>, folders: Record<string, string[]> = {}) => {
	const m: Machine = {
		platform: 'win32',
		home: 'C:\\Users\\a',
		env: { USERPROFILE: 'C:\\Users\\a' },
		reg: (key) => values[key] ?? null
	};
	return { m, list: (dir: string) => folders[dir] ?? [] };
};

describe('one entry per folder', () => {
	const same = (d: string) => d;
	// Windows 2026-10-25: /setup listed Steam's folder twice, once from the registry in lowercase
	const steam: [string, string][] = [
		['c:\\program files (x86)\\steam', 'Steam'],
		['C:\\Program Files (x86)\\Steam', 'Steam']
	];
	it('folds case and separators on Windows', () => {
		expect(folderKey('win32', 'c:/program files (x86)/steam', same)).toBe(
			folderKey('win32', 'C:\\Program Files (x86)\\Steam', same)
		);
		expect(uniqueBy('win32', steam, same)).toHaveLength(1);
	});
	it('keeps both on Linux, where case counts', () =>
		expect(
			uniqueBy(
				'linux',
				[
					['/a/Steam', 'x'],
					['/a/steam', 'x']
				],
				same
			)
		).toHaveLength(2));
});

describe('Windows guesses', () => {
	it('takes GOG install paths from the registry', () => {
		const { m } = win({
			'HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games':
				'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\GOG.com\\Games\\1508702879\n    path    REG_SZ    E:\\Games\\Stellaris\n' +
				'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\GOG.com\\Games\\1\n    path    REG_SZ    E:\\Games\\Other\n'
		});
		const guesses = gameDirGuesses(m, ['D:\\SteamLibrary']);
		expect(guesses[0]).toEqual(['D:\\SteamLibrary\\steamapps\\common\\Stellaris', 'Steam']);
		expect(guesses).toContainEqual(['E:\\Games\\Stellaris', 'GOG']);
		expect(guesses.map(([d]) => d)).not.toContain('E:\\Games\\Other');
		expect(guesses).toContainEqual(['C:\\XboxGames\\Stellaris\\Content', 'Microsoft Store']);
	});
	it('follows a redirected Documents folder', () => {
		const { m, list } = win(
			{
				'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders':
					'    Personal    REG_EXPAND_SZ    %USERPROFILE%\\OneDrive - Work\\Dokumente\n'
			},
			{
				'C:\\Users\\a\\OneDrive - Work\\Dokumente\\Paradox Interactive': [
					'Stellaris',
					'Hearts of Iron IV'
				]
			}
		);
		expect(userDirGuesses(m, [], list)).toEqual([
			['C:\\Users\\a\\OneDrive - Work\\Dokumente\\Paradox Interactive\\Stellaris', 'Windows']
		]);
	});
});

describe('discover (Linux): the game run by Flatpak Steam', () => {
	it("offers its user folder in Flatpak Steam's data", () => {
		const home = mkdtempSync(join(tmpdir(), 'home-'));
		const user = join(
			home,
			'.var/app/com.valvesoftware.Steam/.local/share/Paradox Interactive/Stellaris'
		);
		mkdirSync(join(user, 'save games', 'c'), { recursive: true });
		writeFileSync(join(user, 'save games', 'c', 'a.sav'), '');
		const { users } = discover({ platform: 'linux', home, env: {}, reg: () => null });
		expect(users.map((u) => [u.dir, u.source, u.saves])).toEqual([[user, 'Flatpak Steam', 1]]);
	});
});

describe('discover (Linux)', () => {
	const home = mkdtempSync(join(tmpdir(), 'home-'));
	const mk = (dir: string, files: Record<string, string> = {}) => {
		mkdirSync(dir, { recursive: true });
		for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
	};
	const steam = join(home, '.local', 'share', 'Steam');
	const lib2 = join(home, 'lib2');
	mk(join(steam, 'steamapps'), {
		'libraryfolders.vdf': `"libraryfolders" { "0" { "path" "${steam}" } "1" { "path" "${lib2}" } }`
	});
	const game = join(lib2, 'steamapps', 'common', 'Stellaris');
	mk(game, { 'launcher-settings.json': '{ "rawVersion": "v4.5.2" }' });
	mk(join(game, 'common'));
	// on the open beta (the manifest's config blocks as Steam wrote them, 2026-11-28)
	mk(join(lib2, 'steamapps'), { 'appmanifest_281990.acf': MANIFEST_BETA });
	const native = join(home, '.local', 'share', 'Paradox Interactive', 'Stellaris');
	const proton = join(
		lib2,
		'steamapps/compatdata/281990/pfx/drive_c/users/steamuser/Documents/Paradox Interactive/Stellaris'
	);
	mk(join(native, 'save games', 'old'), { 'autosave.sav': '' });
	mk(join(proton, 'save games', 'new'), { 'a.sav': '', 'b.sav': '' });
	// Steam Cloud: one account with cloud saves, one without any
	const cloud = join(steam, 'userdata', '29375300', '281990', 'remote', 'save games');
	mk(join(cloud, 'aurora'), { 'c.sav': '' });
	mk(join(steam, 'userdata', '111', '281990', 'remote', 'save games'));
	utimesSync(join(native, 'save games', 'old', 'autosave.sav'), 1000, 1000);
	// a folder without the game's files is not offered
	mk(join(steam, 'steamapps', 'common', 'Stellaris'));

	it('finds the game in a second library and ranks user folders by newest save', () => {
		const { games, users } = discover({ platform: 'linux', home, env: {}, reg: () => null });
		expect(games).toEqual([
			{ dir: game, source: 'Steam', version: 'v4.5.2', branch: 'stellaris_test' }
		]);
		expect(users.map((u) => [u.dir, u.source, u.saves])).toEqual([
			[proton, 'Proton', 2],
			[native, 'Linux native', 1]
		]);
	});
	it("finds the same from inside a Flatpak, whose XDG_DATA_HOME is the app's own", () => {
		const env = { FLATPAK_ID: 'io.github.x.Y', XDG_DATA_HOME: join(home, '.var/app/x/data') };
		const outside = discover({ platform: 'linux', home, env: {}, reg: () => null });
		const inside = discover({ platform: 'linux', home, env, reg: () => null });
		expect(inside.games).toEqual(outside.games);
		expect(inside.users).toEqual(outside.users);
	});
	it("offers Steam Cloud's save folders that hold saves, never as a user folder", () => {
		const { users, clouds } = discover({ platform: 'linux', home, env: {}, reg: () => null });
		expect(clouds.map((c) => [c.dir, c.source, c.saves])).toEqual([[cloud, 'Steam Cloud', 1]]);
		expect(users.map((u) => u.dir)).not.toContain(join(cloud, '..'));
	});
});

describe('Steam Cloud', () => {
	it('knows its folder, on Windows and elsewhere, and nothing else', () => {
		expect(isCloudDir('C:\\Program Files (x86)\\Steam\\userdata\\1044712669\\281990\\remote')).toBe(
			true
		);
		expect(
			isCloudDir('/home/a/.local/share/Steam/userdata/29375300/281990/remote/save games')
		).toBe(true);
		expect(isCloudDir('C:\\Users\\a\\Documents\\Paradox Interactive\\Stellaris')).toBe(false);
		expect(isCloudDir('/home/a/.local/share/Steam/userdata/1/394360/remote')).toBe(false);
	});
	it('guesses one folder per Steam account', () => {
		const { m, list } = win(
			{
				'HKCU\\Software\\Valve\\Steam': '    SteamPath    REG_SZ    c:/program files (x86)/steam\n'
			},
			{ 'c:\\program files (x86)\\steam\\userdata': ['1044712669'] }
		);
		expect(cloudSaveGuesses(m, list)[0]).toEqual([
			'c:\\program files (x86)\\steam\\userdata\\1044712669\\281990\\remote',
			'Steam Cloud'
		]);
	});
});

describe('discover (macOS)', () => {
	const home = mkdtempSync(join(tmpdir(), 'home-'));
	const steam = join(home, 'Library', 'Application Support', 'Steam');
	const lib2 = join(home, 'lib2');
	mkdirSync(join(steam, 'steamapps'), { recursive: true });
	writeFileSync(
		join(steam, 'steamapps', 'libraryfolders.vdf'),
		`"libraryfolders" { "0" { "path" "${steam}" } "1" { "path" "${lib2}" } }`
	);
	const game = join(lib2, 'steamapps', 'common', 'Stellaris');
	mkdirSync(join(game, 'common'), { recursive: true });
	writeFileSync(join(game, 'launcher-settings.json'), '{ "rawVersion": "v4.5.2" }');
	const user = join(home, 'Documents', 'Paradox Interactive', 'Stellaris');
	mkdirSync(join(user, 'save games', 'c'), { recursive: true });
	writeFileSync(join(user, 'save games', 'c', 'a.sav'), '');
	// Linux's places are not looked at on a Mac
	mkdirSync(join(home, '.local', 'share', 'Paradox Interactive', 'Stellaris', 'save games'), {
		recursive: true
	});

	it("finds Steam's libraries and the user folder in Documents", () => {
		const { games, users } = discover({ platform: 'darwin', home, env: {}, reg: () => null });
		// no Steam manifest beside the library: the branch is unknown
		expect(games).toEqual([{ dir: game, source: 'Steam', version: 'v4.5.2', branch: null }]);
		expect(users.map((u) => [u.dir, u.source, u.saves])).toEqual([[user, 'macOS', 1]]);
	});
});

describe('sandboxHint', () => {
	const env = { FLATPAK_ID: 'io.github.x.Y' };
	it('tells a Flatpak user how to grant a folder it cannot see', () => {
		expect(sandboxHint('/mnt/games/SteamLibrary', env, () => false)).toContain(
			'`flatpak override --user --filesystem=/mnt/games/SteamLibrary:ro io.github.x.Y`'
		);
		expect(sandboxHint("/mnt/Bob's Games", env, () => false)).toContain(
			`--filesystem='/mnt/Bob'\\''s Games':ro`
		);
	});
	it('says nothing outside a Flatpak, for a folder it sees, or for no folder', () => {
		expect(sandboxHint('/mnt/x', {}, () => false)).toBe('');
		expect(sandboxHint('/mnt/x', env, () => true)).toBe('');
		expect(sandboxHint('', env, () => false)).toBe('');
	});
});

describe('Pdx-Unlimiter', () => {
	it('offers its storage where it holds campaigns, the old folder too', () => {
		const home = mkdtempSync(join(tmpdir(), 'home-'));
		const current = join(home, '.local', 'share', 'Pdx-Unlimiter', 'savegames', 'stellaris');
		mkdirSync(join(current, 'c-uuid'), { recursive: true });
		writeFileSync(join(current, 'c-uuid', 'campaign.json'), '{"entries":[]}');
		// the old folder, without a campaign: not offered
		mkdirSync(join(home, '.pdx-unlimiter', 'savegames', 'stellaris'), { recursive: true });
		const { archives } = discover({ platform: 'linux', home, env: {}, reg: () => null });
		expect(archives).toEqual([{ dir: current, source: 'Pdx-Unlimiter', campaigns: 1 }]);
	});
	it('looks in the Documents folder and the old one on Windows, Application Support on macOS', () => {
		const { m } = win({});
		const dirs = pdxuDirGuesses(m).map(([d]) => d);
		expect(dirs[0]).toBe('C:\\Users\\a\\Pdx-Unlimiter\\savegames\\stellaris');
		expect(dirs).toContain('C:\\Users\\a\\Documents\\Pdx-Unlimiter\\savegames\\stellaris');
		const mac = { platform: 'darwin', home: '/Users/a', env: {}, reg: () => null };
		expect(pdxuDirGuesses(mac)[1][0]).toBe(
			'/Users/a/Library/Application Support/Pdx-Unlimiter/savegames/stellaris'
		);
	});
});
