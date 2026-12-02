import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ID, installerUrl, PRODUCT_CODE, wingetManifests } from './wingetManifests.mjs';

const SHA = 'ab'.repeat(32);

describe('winget manifests', () => {
	const files = wingetManifests('0.2.5', SHA);
	const installer = files[`${ID}.installer.yaml`];

	it('writes the version, installer and default-locale manifests of one version', () => {
		expect(Object.keys(files).sort()).toEqual(
			[`${ID}.installer.yaml`, `${ID}.locale.en-US.yaml`, `${ID}.yaml`].sort()
		);
		for (const text of Object.values(files)) {
			expect(text).toContain(`PackageIdentifier: ${ID}\nPackageVersion: 0.2.5\n`);
			expect(text).toMatch(/ManifestVersion: 1\.10\.0\n$/);
		}
	});

	it('installs the release’s Inno Setup installer per user, marked as winget’s', () => {
		expect(installer).toContain('InstallerType: inno\nScope: user\n');
		expect(installer).toContain('  Custom: /WINGET=1\n');
		expect(installer).toContain(`  InstallerUrl: ${installerUrl('0.2.5')}\n`);
		expect(installerUrl('0.2.5')).toMatch(
			/\/download\/v0\.2\.5\/stellaris-empire-dashboard-0\.2\.5-windows-x64-setup\.exe$/
		);
		expect(installer).toContain(`  InstallerSha256: ${SHA.toUpperCase()}\n`);
	});

	it('names the installer’s own AppId as the product code', () => {
		const iss = readFileSync(new URL('../release/installer.iss', import.meta.url), 'utf8');
		const appId = /^AppId=\{(\{[0-9A-F-]{36}\})$/m.exec(iss)?.[1];
		expect(`${appId}_is1`).toBe(PRODUCT_CODE);
		expect(installer).toContain(`ProductCode: '${PRODUCT_CODE}'`);
	});

	it('knows the winget switch the installer reads, and the update command it writes', () => {
		const iss = readFileSync(new URL('../release/installer.iss', import.meta.url), 'utf8');
		expect(iss).toContain("ExpandConstant('{param:WINGET|0}') = '1'");
		const upgrade = readFileSync(new URL('../release/upgrade-winget.txt', import.meta.url), 'utf8');
		expect(upgrade.trim()).toBe(`winget upgrade ${ID}`);
	});

	it('refuses prereleases and a malformed hash', () => {
		expect(() => wingetManifests('0.2.5-rc.1', SHA)).toThrow();
		expect(() => wingetManifests('0.2.5', 'abc')).toThrow();
	});
});
