// The MacPorts Portfile for the dashboard (games/stellaris-empire-dashboard in macports-ports),
// written by scripts/package-managers.mjs at each release. Pure, so it is tested
// (macportsPortfile.test.mjs).
//
// It installs the `noarch` zip (scripts/package.mjs: no runtimes) and runs it with MacPorts' own
// `nodejs26` and `python314`, the MacPorts way (the user, 2026-12-02). Prebuilt on 2026-12-02:
// python314 for Intel on every macOS, nodejs26 for Intel on macOS 15 and 26 only (it compiles on
// Intel 13 and 14), and for Apple silicon throughout.

export const REPO_OWNER = 'mkoester';
export const NAME = 'stellaris-empire-dashboard';
export const NODE_PORT = 'nodejs26';
export const PYTHON = '3.14';

/** The release asset the port installs. */
export const noarchUrl = (version) =>
	`https://github.com/${REPO_OWNER}/${NAME}/releases/download/v${version}/${NAME}-${version}-noarch.zip`;

/** The version a Portfile installs; null when there is none. */
export const portfileVersion = (text) =>
	/^github\.setup\s+\S+\s+\S+\s+(\d+\.\d+\.\d+)\s/m.exec(text)?.[1] ?? null;

/** The Portfile for `version`; `sum` holds the zip's `rmd160`, `sha256` and `size`. */
export function portfile(version, sum) {
	if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a release version: ${version}`);
	if (!/^[0-9a-f]{40}$/.test(sum.rmd160 ?? '')) throw new Error(`not an RMD-160: ${sum.rmd160}`);
	if (!/^[0-9a-f]{64}$/.test(sum.sha256 ?? '')) throw new Error(`not a SHA-256: ${sum.sha256}`);
	if (!Number.isInteger(sum.size) || sum.size <= 0) throw new Error(`not a size: ${sum.size}`);
	const py = PYTHON.replace('.', '');
	return `# -*- coding: utf-8; mode: tcl; tab-width: 4; indent-tabs-mode: nil; c-basic-offset: 4 -*- vim:fenc=utf-8:ft=tcl:et:sw=4:ts=4:sts=4

PortSystem          1.0
PortGroup           github 1.0

github.setup        ${REPO_OWNER} ${NAME} ${version} v
github.tarball_from releases
revision            0

distname            ${NAME}-\${version}-noarch
use_zip             yes
worksrcdir          ${NAME}-\${version}

categories          games
supported_archs     noarch
platforms           {darwin any}
license             AGPL-3
maintainers         {@${REPO_OWNER}} openmaintainer

description         Second-screen dashboard for a running Stellaris game
long_description    A second screen for a running Stellaris game: the empire at a glance \\
                    and its history over time, read from the game's autosaves. \\
                    Loading an older save starts a new branch instead of overwriting \\
                    the history. Unofficial fan project, not affiliated with Paradox Interactive.

checksums           rmd160  ${sum.rmd160} \\
                    sha256  ${sum.sha256} \\
                    size    ${sum.size}

depends_run         port:${NODE_PORT} \\
                    port:python${py}

use_configure       no
build {}

destroot {
    set libexec \${destroot}\${prefix}/libexec/\${name}
    xinstall -d \${libexec}
    copy {*}[glob \${worksrcpath}/*] \${libexec}

    set wrapper \${destroot}\${prefix}/bin/\${name}
    set fd [open \${wrapper} w]
    puts $fd "#!/bin/sh"
    puts $fd "export STELLARIS_PYTHON=\\"\${prefix}/bin/python${PYTHON}\\""
    puts $fd "export STELLARIS_DASHBOARD_UPGRADE=\\"sudo port selfupdate && sudo port upgrade \${name}\\""
    puts $fd "exec \\"\${prefix}/bin/node\\" \\"\${prefix}/libexec/\${name}/launcher.mjs\\" \\"\\$@\\""
    close $fd
    file attributes \${wrapper} -permissions 0755
}

notes "
Start it with: \${name}
It opens in your browser. Stop it with Ctrl+C or in its Settings (Stop).
--lan also serves other devices on your network (a tablet as the second screen).
"
`;
}
