// The Flatpak of the dashboard: its flatpak-builder manifest, AppStream metainfo and desktop file.
// Pure, so it is tested (flatpakManifest.test.mjs); scripts/flatpak.mjs writes them beside a
// `noarch` zip, and the release workflow builds the bundle from them (docs/packaging.md).
//
// It installs the `noarch` zip (scripts/package.mjs: no runtimes) and runs it with Node from the
// SDK extension node26 (copied into /app by its install.sh) and the runtime's Python (3.14 in
// freedesktop 26.08). A bundle on the release page, not Flathub (docs/packaging.md says why).

export const APP_ID = 'io.github.mkoester.StellarisEmpireDashboard';
export const NAME = 'stellaris-empire-dashboard';
export const RUNTIME = '26.08';
export const NODE_EXT = 'node26';
const REPO = `https://github.com/mkoester/${NAME}`;

/**
 * What the sandbox may reach. The network: the browser outside reaches the server, the update
 * check reaches GitHub. Read-only: Steam (native, Debian's `~/.steam`, Flatpak Steam) and the
 * game's user folder. Read-write: the dashboard's own data folder on the host, shared with a zip
 * install (`dataHome()`, server/config.ts). A Steam library elsewhere needs `flatpak override`.
 */
export const FINISH_ARGS = [
	'--share=network',
	'--filesystem=xdg-data/Steam:ro',
	'--filesystem=~/.steam:ro',
	'--filesystem=~/.var/app/com.valvesoftware.Steam:ro',
	'--filesystem=xdg-data/Paradox Interactive/Stellaris:ro',
	`--filesystem=xdg-data/${NAME}:create`
];

const xml = (s) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The manifest (JSON, which flatpak-builder reads like YAML) for the zip at `zip`, a path
 * relative to the manifest. The desktop file, metainfo and icon lie beside the manifest.
 */
export function manifest(zip) {
	if (!/\.zip$/.test(zip)) throw new Error(`not a zip: ${zip}`);
	const lib = `/app/lib/${NAME}`;
	const share = (dir, file) => `install -Dm644 ${file} /app/share/${dir}/${file}`;
	return {
		id: APP_ID,
		runtime: 'org.freedesktop.Platform',
		'runtime-version': RUNTIME,
		sdk: 'org.freedesktop.Sdk',
		'sdk-extensions': [`org.freedesktop.Sdk.Extension.${NODE_EXT}`],
		command: NAME,
		'finish-args': FINISH_ARGS,
		modules: [
			{
				name: 'node',
				buildsystem: 'simple',
				'build-commands': [`/usr/lib/sdk/${NODE_EXT}/install.sh`]
			},
			{
				name: NAME,
				buildsystem: 'simple',
				'build-commands': [
					`mkdir -p ${lib}`,
					`cp -a dashboard/. ${lib}/`,
					`install -Dm755 ${NAME}.sh /app/bin/${NAME}`,
					share('applications', `${APP_ID}.desktop`),
					share('metainfo', `${APP_ID}.metainfo.xml`),
					share('icons/hicolor/scalable/apps', `${APP_ID}.svg`)
				],
				sources: [
					// the zip's top folder is stripped (an archive's default)
					{ type: 'archive', path: zip, dest: 'dashboard' },
					{
						type: 'script',
						'dest-filename': `${NAME}.sh`,
						commands: [`exec /app/node/bin/node ${lib}/launcher.mjs "$@"`]
					},
					{ type: 'file', path: `${APP_ID}.desktop` },
					{ type: 'file', path: `${APP_ID}.metainfo.xml` },
					{ type: 'file', path: `${APP_ID}.svg` }
				]
			}
		]
	};
}

/** The desktop file: a menu entry that starts the server and opens the browser. */
export const desktopFile = () => `[Desktop Entry]
Type=Application
Name=Stellaris Empire Dashboard
GenericName=Game dashboard
Comment=Second screen for a running Stellaris game (unofficial)
Exec=${NAME}
Icon=${APP_ID}
Terminal=false
Categories=Game;
Keywords=Stellaris;Paradox;dashboard;savegame;
`;

/** The AppStream metainfo for `version`, released on `date` (YYYY-MM-DD). */
export function metainfo(version, date) {
	if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) throw new Error(`not a version: ${version}`);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`not a date: ${date}`);
	return `<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>${APP_ID}</id>
  <metadata_license>CC0-1.0</metadata_license>
  <project_license>AGPL-3.0-only</project_license>
  <name>Stellaris Empire Dashboard</name>
  <summary>Second screen for a running Stellaris game (unofficial)</summary>
  <developer id="io.github.mkoester">
    <name>mkoester</name>
  </developer>
  <description>
    <p>
      A second screen for a running Stellaris game: the empire at a glance and its history over
      time, read from the game's autosaves. Loading an older save starts a new branch instead of
      overwriting the history.
    </p>
    <p>
      It runs in the background and opens in your browser; stop it in its Settings. Starting it
      again while it runs just opens the browser.
    </p>
    <p>Unofficial fan project, not affiliated with Paradox Interactive.</p>
  </description>
  <launchable type="desktop-id">${APP_ID}.desktop</launchable>
  <url type="homepage">${REPO}</url>
  <url type="bugtracker">${REPO}/issues</url>
  <url type="vcs-browser">${REPO}</url>
  <content_rating type="oars-1.1"/>
  <releases>
    <release version="${xml(version)}" date="${date}">
      <url type="details">${REPO}/releases/tag/v${xml(version)}</url>
    </release>
  </releases>
</component>
`;
}

/** The version a `noarch` zip's name carries (decorated for an rc), or null. */
export const zipVersion = (file) =>
	new RegExp(`${NAME}-(\\d+\\.\\d+\\.\\d+(?:-[\\w.]+)?)-noarch\\.zip$`).exec(file)?.[1] ?? null;
