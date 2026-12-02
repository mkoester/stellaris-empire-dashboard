import { describe, expect, it } from 'vitest';
import {
	APP_ID,
	desktopFile,
	FINISH_ARGS,
	manifest,
	metainfo,
	zipVersion
} from './flatpakManifest.mjs';

describe('manifest', () => {
	const m = manifest('../stellaris-empire-dashboard-0.2.5-noarch.zip');
	const app = m.modules.at(-1);

	it('runs the zip with the node26 extension, installed into /app first', () => {
		expect(m['sdk-extensions']).toEqual(['org.freedesktop.Sdk.Extension.node26']);
		expect(m.modules[0]['build-commands']).toEqual(['/usr/lib/sdk/node26/install.sh']);
		const script = app.sources.find((s) => s.type === 'script');
		expect(script.commands).toEqual([
			'exec /app/node/bin/node /app/lib/stellaris-empire-dashboard/launcher.mjs "$@"'
		]);
		expect(m.command).toBe('stellaris-empire-dashboard');
		expect(app['build-commands']).toContain(
			'install -Dm755 stellaris-empire-dashboard.sh /app/bin/stellaris-empire-dashboard'
		);
	});

	it('takes the zip by the path given, and installs every file it lists', () => {
		expect(app.sources[0]).toEqual({
			type: 'archive',
			path: '../stellaris-empire-dashboard-0.2.5-noarch.zip',
			dest: 'dashboard'
		});
		for (const f of app.sources.filter((s) => s.type === 'file'))
			expect(app['build-commands'].some((c) => c.startsWith(`install -Dm644 ${f.path} `))).toBe(
				true
			);
		expect(app['build-commands']).toContain(
			`install -Dm644 ${APP_ID}.svg /app/share/icons/hicolor/scalable/apps/${APP_ID}.svg`
		);
	});

	it('reads Steam and the game read-only, and writes only its own data folder', () => {
		expect(m['finish-args']).toBe(FINISH_ARGS);
		const writable = FINISH_ARGS.filter((a) => a.startsWith('--filesystem') && !a.endsWith(':ro'));
		expect(writable).toEqual(['--filesystem=xdg-data/stellaris-empire-dashboard:create']);
		expect(FINISH_ARGS).toContain('--share=network');
	});

	it('refuses what is not a zip', () => {
		expect(() => manifest('x.tar.gz')).toThrow(/not a zip/);
	});
});

describe('metainfo', () => {
	it('names the release, its date and its page', () => {
		const x = metainfo('0.2.5', '2026-12-02');
		expect(x).toContain(`<id>${APP_ID}</id>`);
		expect(x).toContain('<release version="0.2.5" date="2026-12-02">');
		expect(x).toContain('releases/tag/v0.2.5</url>');
		expect(x).toContain(`<launchable type="desktop-id">${APP_ID}.desktop</launchable>`);
		expect(x).toContain('not affiliated with Paradox Interactive');
	});
	it('takes an rc version, and refuses a bad version or date', () => {
		expect(metainfo('0.2.5-rc.1', '2026-12-02')).toContain('version="0.2.5-rc.1"');
		expect(() => metainfo('0.2', '2026-12-02')).toThrow(/version/);
		expect(() => metainfo('0.2.5', '2.12.2026')).toThrow(/date/);
	});
});

it('the desktop file starts the command without a terminal, with the app icon', () => {
	const d = desktopFile();
	expect(d).toMatch(/^Exec=stellaris-empire-dashboard$/m);
	expect(d).toMatch(/^Terminal=false$/m);
	expect(d).toContain(`Icon=${APP_ID}\n`);
});

it("reads the version from a noarch zip's name", () => {
	expect(zipVersion('dist/stellaris-empire-dashboard-0.2.5-noarch.zip')).toBe('0.2.5');
	expect(zipVersion('stellaris-empire-dashboard-0.2.5-rc.1-noarch.zip')).toBe('0.2.5-rc.1');
	expect(zipVersion('stellaris-empire-dashboard-0.2.5-linux-x64.zip')).toBeNull();
});
