#!/usr/bin/env node
// Writes the package-manager files for a published release: the Homebrew formula into the tap's
// checkout, the MacPorts Portfile into a macports-ports checkout (games/<name>/Portfile), the
// winget manifests into <dir>/<version>/ (for `wingetcreate submit <dir>/<version>`). Hashes
// the released zips downloaded from GitHub (CI builds them, so a local build's hashes would
// differ). Refuses a prerelease and a version not later than the file's own (a
// maint/<game X.Y> release must not take either back). RELEASE.md, after the release.
//
//   node scripts/package-managers.mjs --version X.Y.Z [--tap <homebrew-tap>] [--macports <macports-ports>]
//                                     [--winget <dir>]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
	ASSETS,
	assetUrl,
	formula,
	formulaVersion,
	isLater,
	releaseVersion
} from './brewFormula.mjs';
import { NAME, noarchUrl, portfile, portfileVersion } from './macportsPortfile.mjs';
import { installerUrl, wingetManifests } from './wingetManifests.mjs';

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > 0 ? process.argv[i + 1] : undefined;
};
const version = releaseVersion(arg('version') ?? '');
const [tap, macports, winget] = [arg('tap'), arg('macports'), arg('winget')];
if (!version || !(tap || macports || winget)) {
	console.error(
		'usage: node scripts/package-managers.mjs --version X.Y.Z [--tap <homebrew-tap>] [--macports <macports-ports>] [--winget <dir>]'
	);
	process.exit(2);
}

async function download(url) {
	console.log(`downloading ${url}`);
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: ${res.status}`);
	return Buffer.from(await res.arrayBuffer());
}
const digest = (algo, bytes) => createHash(algo).update(bytes).digest('hex');

/** Writes `file` from `make()` unless it already holds `version` or a later one. */
async function update(file, read, make) {
	const current = existsSync(file) ? read(readFileSync(file, 'utf8')) : null;
	if (current && !isLater(version, current)) {
		console.error(`${file} already has ${current}; ${version} is not later: left alone`);
		process.exitCode = 1;
		return;
	}
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, await make());
	console.log(`${file}: ${current ?? 'new'} → ${version}`);
}

if (tap)
	await update(join(tap, 'Formula', `${NAME}.rb`), formulaVersion, async () => {
		const sha256 = {};
		for (const asset of ASSETS)
			sha256[asset] = digest('sha256', await download(assetUrl(version, asset)));
		return formula(version, sha256);
	});
if (macports)
	await update(join(macports, 'games', NAME, 'Portfile'), portfileVersion, async () => {
		const zip = await download(noarchUrl(version));
		return portfile(version, {
			rmd160: digest('ripemd160', zip),
			sha256: digest('sha256', zip),
			size: zip.length
		});
	});
if (winget) {
	const dir = join(winget, version);
	mkdirSync(dir, { recursive: true });
	const sha256 = digest('sha256', await download(installerUrl(version)));
	for (const [name, text] of Object.entries(wingetManifests(version, sha256)))
		writeFileSync(join(dir, name), text);
	console.log(`${dir}: winget manifests for ${version}`);
}
