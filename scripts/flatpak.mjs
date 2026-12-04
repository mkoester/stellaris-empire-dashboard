#!/usr/bin/env node
// Writes what flatpak-builder needs into <out>: the manifest (pointing at the zip), the desktop
// file, the metainfo and the icon. The release workflow runs it on the `noarch` zip it built, then
// builds the bundle; for a local build see docs/packaging.md.
//
//   node scripts/flatpak.mjs --zip <stellaris-empire-dashboard-X.Y.Z-noarch.zip> --out <dir> [--date YYYY-MM-DD]
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_ID, desktopFile, manifest, metainfo, zipVersion } from './flatpakManifest.mjs';

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > 0 ? process.argv[i + 1] : undefined;
};
const [zip, out] = [arg('zip'), arg('out')];
const version = zip && zipVersion(zip);
if (!zip || !out || !version) {
	console.error(
		'usage: node scripts/flatpak.mjs --zip <stellaris-empire-dashboard-X.Y.Z-noarch.zip> --out <dir> [--date YYYY-MM-DD]'
	);
	process.exit(2);
}
const date = arg('date') ?? new Date().toISOString().slice(0, 10);
const repo = join(dirname(fileURLToPath(import.meta.url)), '..');

mkdirSync(out, { recursive: true });
const write = (name, text) => writeFileSync(join(out, name), text);
write(
	`${APP_ID}.json`,
	JSON.stringify(manifest(relative(resolve(out), resolve(zip))), null, 2) + '\n'
);
write(`${APP_ID}.desktop`, desktopFile());
write(`${APP_ID}.metainfo.xml`, metainfo(version, date));
copyFileSync(join(repo, 'src', 'lib', 'assets', 'favicon.svg'), join(out, `${APP_ID}.svg`));
console.log(`${out}/${APP_ID}.json: ${version}`);
