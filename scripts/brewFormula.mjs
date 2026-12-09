// The Homebrew formula for the dashboard (tap: github.com/mkoester/homebrew-tap), written by
// scripts/package-managers.mjs at each release. Pure, so it is tested (brewFormula.test.mjs).
//
// Which zip (scripts/package.mjs) depends on the Mac, by where Homebrew has bottles (2026-12-02:
// `node` and `python@3.14` for Apple silicon on macOS 15 and newer only; none for Intel any more):
// - Apple silicon, macOS 15+: the `noarch` zip, run with brew's own `node` and `python@3.14`
//   (the user, 2026-12-02);
// - Apple silicon on macOS 13/14 and every Intel Mac: the macOS zip with its own Node and Python,
//   since brew would compile both there, for hours on an old Mac.
// The choice is a Ruby `if` inside `on_macos`: Homebrew's style check refuses `url` and `sha256`
// inside `on_arm` / `on_intel` (rubocops/components_order.rb). A formula's download is not
// quarantined, so no Gatekeeper exception and no notarization.

export const REPO = 'mkoester/stellaris-empire-dashboard';
export const NAME = 'stellaris-empire-dashboard';
export const PYTHON = '3.14';
/** the zips a formula names: brew's runtimes, then the bundled ones by arch */
export const ASSETS = ['noarch', 'macos-arm64', 'macos-x64'];

/** A release asset (`noarch`, `macos-arm64`, `macos-x64`). */
export const assetUrl = (version, asset) =>
	`https://github.com/${REPO}/releases/download/v${version}/${NAME}-${version}-${asset}.zip`;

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

/** The formula for `version`, `sha256` holding each asset's hash. */
export function formula(version, sha256) {
	if (!releaseVersion(version)) throw new Error(`not a release version: ${version}`);
	for (const asset of ASSETS)
		if (!/^[0-9a-f]{64}$/.test(sha256[asset] ?? ''))
			throw new Error(`not a SHA-256 for ${asset}: ${sha256[asset]}`);
	const zip = (asset, indent) =>
		`${indent}url "${assetUrl(version, asset)}"\n${indent}sha256 "${sha256[asset]}"`;
	const py = `python@${PYTHON}`;
	return `# Written by ${NAME}'s scripts/package-managers.mjs at each release: change it there.
class StellarisEmpireDashboard < Formula
  desc "Second-screen dashboard for a running Stellaris game (unofficial fan project)"
  homepage "https://github.com/${REPO}"
  version "${version}"
  license "AGPL-3.0-only"

  # Homebrew's own Node and Python where it has bottles for them (Apple silicon, macOS 15+);
  # elsewhere the zip that brings both, so nothing is compiled
  on_macos do
    if Hardware::CPU.arm? && MacOS.version >= :sequoia
${zip('noarch', '      ')}
      depends_on "node"
      depends_on "${py}"
    elsif Hardware::CPU.arm?
${zip('macos-arm64', '      ')}
    else
${zip('macos-x64', '      ')}
    end
  end

  depends_on :macos

  def install
    bundled = (buildpath/"node").exist?
    libexec.install Dir["*"]
    node = bundled ? libexec/"node/bin/node" : Formula["node"].opt_bin/"node"
    (bin/"${NAME}").write <<~SH
      #!/bin/sh
      export STELLARIS_PYTHON="#{dashboard_python}"
      export STELLARIS_DASHBOARD_UPGRADE="brew upgrade ${NAME}"
      exec "#{node}" "#{libexec}/launcher.mjs" "$@"
    SH
  end

  def dashboard_python
    bundled = (libexec/"python/bin/python3").exist?
    bundled ? libexec/"python/bin/python3" : Formula["${py}"].opt_bin/"python${PYTHON}"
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
    system dashboard_python, libexec/"extractor/stellaris-extract.py", "--help"
  end
end
`;
}
