// The Homebrew formula for the dashboard (tap: github.com/mkoester/homebrew-tap), written by
// scripts/package-managers.mjs at each release. Pure, so it is tested (brewFormula.test.mjs).
//
// It installs the macOS zip for the Mac's architecture, which brings its own Node and Python
// (scripts/package.mjs): Homebrew builds no bottles for Intel macOS any more, so depending on
// brew's `node` and `python@3.x` would compile both there (the user, 2026-12-02). A formula's
// download is not quarantined, so no Gatekeeper exception and no notarization.

export const REPO = 'mkoester/stellaris-empire-dashboard';
export const NAME = 'stellaris-empire-dashboard';
/** the Homebrew block per macOS zip */
export const ARCHS = { arm64: 'on_arm', x64: 'on_intel' };

/** The release asset the formula installs on `arch` (`arm64`, `x64`). */
export const assetUrl = (version, arch) =>
	`https://github.com/${REPO}/releases/download/v${version}/${NAME}-${version}-macos-${arch}.zip`;

/** A plain release version (`X.Y.Z`), or null: prereleases and dev builds get no formula. */
export const releaseVersion = (tag) => /^v?(\d+\.\d+\.\d+)$/.exec(tag)?.[1] ?? null;

/** The version a formula installs; null when there is none. */
export const formulaVersion = (text) => /^\s*version "(\d+\.\d+\.\d+)"/m.exec(text)?.[1] ?? null;

/** Whether `a` is a later `X.Y.Z` than `b`. */
export const isLater = (a, b) => {
	const [x, y] = [a, b].map((v) => v.split('.').map(Number));
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
	return false;
};

/** The formula for `version`, `sha256` holding each zip's hash by arch. */
export function formula(version, sha256) {
	if (!releaseVersion(version)) throw new Error(`not a release version: ${version}`);
	for (const arch of Object.keys(ARCHS))
		if (!/^[0-9a-f]{64}$/.test(sha256[arch] ?? ''))
			throw new Error(`not a SHA-256 for ${arch}: ${sha256[arch]}`);
	const zips = Object.entries(ARCHS)
		.map(
			([arch, block]) => `  ${block} do
    url "${assetUrl(version, arch)}"
    sha256 "${sha256[arch]}"
  end`
		)
		.join('\n');
	return `# Written by ${NAME}'s scripts/package-managers.mjs at each release: change it there.
class StellarisEmpireDashboard < Formula
  desc "Second-screen dashboard for a running Stellaris game (unofficial fan project)"
  homepage "https://github.com/${REPO}"
  version "${version}"
  license "AGPL-3.0-only"

${zips}

  # the zips bring their own Node and Python
  depends_on :macos

  def install
    libexec.install Dir["*"]
    (bin/"${NAME}").write <<~SH
      #!/bin/sh
      export STELLARIS_DASHBOARD_UPGRADE="brew upgrade ${NAME}"
      exec "#{libexec}/node/bin/node" "#{libexec}/launcher.mjs" "$@"
    SH
  end

  def caveats
    <<~EOS
      Start it with: ${NAME}
      It opens in your browser. Stop it with Ctrl+C or in its Settings (Stop).
      --lan also serves other devices on your network (a tablet as the second screen).
    EOS
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/${NAME} --version")
    system libexec/"python/bin/python3", libexec/"extractor/stellaris-extract.py", "--help"
  end
end
`;
}
