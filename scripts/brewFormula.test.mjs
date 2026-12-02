import { describe, expect, it } from 'vitest';
import { assetUrl, formula, formulaVersion, isLater, releaseVersion } from './brewFormula.mjs';

const SHA = { arm64: 'a'.repeat(64), x64: 'b'.repeat(64) };

describe('brew formula', () => {
	it('installs the macOS zip for the Mac’s architecture, with its hash', () => {
		const rb = formula('0.2.5', SHA);
		expect(assetUrl('0.2.5', 'x64')).toMatch(
			/\/download\/v0\.2\.5\/stellaris-empire-dashboard-0\.2\.5-macos-x64\.zip$/
		);
		expect(rb).toContain(
			`  on_arm do\n    url "${assetUrl('0.2.5', 'arm64')}"\n    sha256 "${SHA.arm64}"\n  end`
		);
		expect(rb).toContain(
			`  on_intel do\n    url "${assetUrl('0.2.5', 'x64')}"\n    sha256 "${SHA.x64}"\n  end`
		);
		expect(formulaVersion(rb)).toBe('0.2.5');
	});

	it('runs the bundled Node and Python, depending on no formula', () => {
		const rb = formula('0.2.5', SHA);
		expect(rb).toContain('exec "#{libexec}/node/bin/node" "#{libexec}/launcher.mjs" "$@"');
		expect(rb).toContain('libexec/"python/bin/python3"');
		expect(rb).toContain(
			'export STELLARIS_DASHBOARD_UPGRADE="brew upgrade stellaris-empire-dashboard"'
		);
		expect(rb.match(/depends_on .*/g)).toEqual(['depends_on :macos']);
	});

	it('refuses prereleases and a missing or malformed hash', () => {
		expect(releaseVersion('v0.2.5')).toBe('0.2.5');
		expect(releaseVersion('0.2.5-rc.1')).toBeNull();
		expect(releaseVersion('v0.2.5-beta.2')).toBeNull();
		expect(() => formula('0.2.5-rc.1', SHA)).toThrow();
		expect(() => formula('0.2.5', { arm64: SHA.arm64 })).toThrow(/x64/);
		expect(() => formula('0.2.5', { ...SHA, x64: 'abc' })).toThrow(/x64/);
	});

	it('orders versions numerically, so a maint release never takes the formula back', () => {
		expect(isLater('0.2.10', '0.2.9')).toBe(true);
		expect(isLater('0.1.36', '0.2.5')).toBe(false);
		expect(isLater('0.2.5', '0.2.5')).toBe(false);
	});
});
