// The winget manifests for the dashboard (microsoft/winget-pkgs,
// manifests/m/mkoester/StellarisEmpireDashboard/<version>/), written by
// scripts/package-managers.mjs at each release; `wingetcreate submit <folder>` opens the PR.
// Pure, so it is tested (wingetManifests.test.mjs).
//
// winget installs the Inno Setup installer (release/installer.iss) per user, silently, with
// /WINGET=1 so the update notice names `winget upgrade` (upgrade.txt).

export const ID = 'mkoester.StellarisEmpireDashboard';
export const REPO = 'mkoester/stellaris-empire-dashboard';
const MANIFEST_VERSION = '1.10.0';
/** Inno Setup's uninstall key: the AppId of release/installer.iss plus `_is1` */
export const PRODUCT_CODE = '{7CAE3577-EF05-4809-B046-C38E812B7B47}_is1';

export const installerUrl = (version) =>
	`https://github.com/${REPO}/releases/download/v${version}/stellaris-empire-dashboard-${version}-windows-x64-setup.exe`;

const head = (type) =>
	`# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${MANIFEST_VERSION}.schema.json\n`;

/** `{ <file name>: <YAML> }` for `version`, `sha256` the installer's hash. */
export function wingetManifests(version, sha256) {
	if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a release version: ${version}`);
	if (!/^[0-9a-f]{64}$/i.test(sha256)) throw new Error(`not a SHA-256: ${sha256}`);
	const common = `PackageIdentifier: ${ID}\nPackageVersion: ${version}\n`;
	const tail = (type) => `ManifestType: ${type}\nManifestVersion: ${MANIFEST_VERSION}\n`;
	return {
		[`${ID}.yaml`]: `${head('version')}${common}DefaultLocale: en-US\n${tail('version')}`,
		[`${ID}.installer.yaml`]: `${head('installer')}${common}InstallerType: inno
Scope: user
InstallModes:
- interactive
- silent
- silentWithProgress
InstallerSwitches:
  Custom: /WINGET=1
UpgradeBehavior: install
ProductCode: '${PRODUCT_CODE}'
AppsAndFeaturesEntries:
- DisplayName: Stellaris Empire Dashboard
  Publisher: mkoester
  ProductCode: '${PRODUCT_CODE}'
Installers:
- Architecture: x64
  InstallerUrl: ${installerUrl(version)}
  InstallerSha256: ${sha256.toUpperCase()}
${tail('installer')}`,
		[`${ID}.locale.en-US.yaml`]: `${head('defaultLocale')}${common}PackageLocale: en-US
Publisher: mkoester
PublisherUrl: https://github.com/mkoester
PublisherSupportUrl: https://github.com/${REPO}/issues
PackageName: Stellaris Empire Dashboard
PackageUrl: https://github.com/${REPO}
License: AGPL-3.0-only
LicenseUrl: https://github.com/${REPO}/blob/main/LICENSE
ShortDescription: Second-screen dashboard for a running Stellaris game (unofficial fan project).
Description: |-
  A second screen for your running Stellaris game: your empire at a glance and its history over
  time, read from the game's autosaves. Loading an older save starts a new branch instead of
  overwriting your history. Runs locally and opens in your browser.
  Unofficial fan project, not affiliated with Paradox Interactive.
Moniker: stellaris-dashboard
Tags:
- stellaris
- paradox
- dashboard
- game-companion
ReleaseNotesUrl: https://github.com/${REPO}/releases/tag/v${version}
${tail('defaultLocale')}`
	};
}
