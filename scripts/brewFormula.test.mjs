import { describe, expect, it } from 'vitest';
import { assetUrl, formula, formulaVersion, isLater, releaseVersion } from './brewFormula.mjs';

const SHA = { noarch: 'a'.repeat(64), 'macos-arm64': 'b'.repeat(64), 'macos-x64': 'c'.repeat(64) };

describe('brew formula', () => {
	const rb = formula('0.2.5', SHA);

	it('takes brew’s Node and Python on Apple silicon with macOS 15+, the bundled zip elsewhere', () => {
		expect(rb).toContain(
			`    if Hardware::CPU.arm? && MacOS.version >= :sequoia
      url "${assetUrl('0.2.5', 'noarch')}"
      sha256 "${SHA.noarch}"
      depends_on "node"
      depends_on "python@3.14"
    elsif Hardware::CPU.arm?
      url "${assetUrl('0.2.5', 'macos-arm64')}"
      sha256 "${SHA['macos-arm64']}"
    else
      url "${assetUrl('0.2.5', 'macos-x64')}"
      sha256 "${SHA['macos-x64']}"
    end`
		);
		expect(assetUrl('0.2.5', 'noarch')).toMatch(
			/\/download\/v0\.2\.5\/stellaris-empire-dashboard-0\.2\.5-noarch\.zip$/
		);
		expect(formulaVersion(rb)).toBe('0.2.5');
	});

	it('keeps url and sha256 out of on_arm / on_intel, which brew’s style check refuses', () => {
		expect(rb).not.toMatch(/on_arm|on_intel/);
	});

	it('runs whichever Node and Python the install got', () => {
		expect(rb).toContain(
			'node = bundled ? libexec/"node/bin/node" : Formula["node"].opt_bin/"node"'
		);
		expect(rb).toContain(
			'bundled ? libexec/"python/bin/python3" : Formula["python@3.14"].opt_bin/"python3.14"'
		);
		expect(rb).toContain(
			'export STELLARIS_DASHBOARD_UPGRADE="brew upgrade stellaris-empire-dashboard"'
		);
	});

	it('refuses prereleases and a missing or malformed hash', () => {
		expect(releaseVersion('v0.2.5')).toBe('0.2.5');
		expect(releaseVersion('0.2.5-rc.1')).toBeNull();
		expect(releaseVersion('v0.2.5-beta.2')).toBeNull();
		expect(() => formula('0.2.5-rc.1', SHA)).toThrow();
		expect(() => formula('0.2.5', { ...SHA, noarch: undefined })).toThrow(/noarch/);
		expect(() => formula('0.2.5', { ...SHA, 'macos-x64': 'abc' })).toThrow(/macos-x64/);
	});

	it('orders versions numerically, so a maint release never takes the formula back', () => {
		expect(isLater('0.2.10', '0.2.9')).toBe(true);
		expect(isLater('0.1.36', '0.2.5')).toBe(false);
		expect(isLater('0.2.5', '0.2.5')).toBe(false);
	});
});
