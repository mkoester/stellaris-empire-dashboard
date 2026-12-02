import { describe, expect, it } from 'vitest';
import { noarchUrl, portfile, portfileVersion } from './macportsPortfile.mjs';

const SUM = { rmd160: 'c'.repeat(40), sha256: 'd'.repeat(64), size: 1234567 };

describe('MacPorts Portfile', () => {
	it('fetches the release’s noarch zip, with its checksums', () => {
		const p = portfile('0.2.5', SUM);
		expect(p).toContain('github.setup        mkoester stellaris-empire-dashboard 0.2.5 v\n');
		expect(p).toContain('github.tarball_from releases\n');
		expect(p).toContain('distname            stellaris-empire-dashboard-${version}-noarch\n');
		expect(p).toContain('worksrcdir          stellaris-empire-dashboard-${version}\n');
		expect(noarchUrl('0.2.5')).toBe(
			'https://github.com/mkoester/stellaris-empire-dashboard/releases/download/v0.2.5/stellaris-empire-dashboard-0.2.5-noarch.zip'
		);
		expect(p).toContain(`rmd160  ${SUM.rmd160} \\\n`);
		expect(p).toContain(`sha256  ${SUM.sha256} \\\n`);
		expect(p).toContain(`size    ${SUM.size}\n`);
		expect(portfileVersion(p)).toBe('0.2.5');
	});

	it('runs the launcher with MacPorts’ Node and Python', () => {
		const p = portfile('0.2.5', SUM);
		expect(p).toContain(
			'depends_run         port:nodejs26 \\\n                    port:python314\n'
		);
		expect(p).toContain('puts $fd "export STELLARIS_PYTHON=\\"${prefix}/bin/python3.14\\""');
		expect(p).toContain(
			'puts $fd "exec \\"${prefix}/bin/node\\" \\"${prefix}/libexec/${name}/launcher.mjs\\" \\"\\$@\\""'
		);
		expect(p).toContain('sudo port selfupdate && sudo port upgrade ${name}');
	});

	it('refuses malformed versions and checksums', () => {
		expect(() => portfile('0.2.5-rc.1', SUM)).toThrow();
		expect(() => portfile('0.2.5', { ...SUM, rmd160: 'x' })).toThrow(/RMD-160/);
		expect(() => portfile('0.2.5', { ...SUM, sha256: 'x' })).toThrow(/SHA-256/);
		expect(() => portfile('0.2.5', { ...SUM, size: 0 })).toThrow(/size/);
	});
});
