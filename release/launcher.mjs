// Starts the packaged dashboard (scripts/package.mjs builds the folder around this file): names
// the bundled extractor and its Python, serves the app on a free local port and opens the
// browser. start.bat / start.command / start.sh run it with the bundled Node. `--lan` also serves other devices
// on the local network (a tablet as the second screen). `--no-browser`, or `openBrowser: false` in
// config.json (/setup), starts it without opening the browser — but not while /setup has to be
// seen. Started while one already runs, it only opens the browser on that one: a menu entry
// (package managers) has no window to find it by.
//
// It runs its own HTTP server around adapter-node's handler rather than the adapter's
// `index.js`: without ORIGIN the adapter takes every request for https, and SvelteKit then
// rejects the forms (/setup, /timeline) as cross-site. Here every request is plain http, said so
// in a header the adapter is told to read — whatever host the browser used (127.0.0.1,
// localhost, a LAN address).
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv.includes('--version')) {
	// the version package.mjs wrote (the Homebrew formula's test reads it)
	const app = JSON.parse(readFileSync(join(here, 'app', 'package.json'), 'utf8'));
	console.log(`stellaris-empire-dashboard ${app.version}`);
	process.exit(0);
}
const win = process.platform === 'win32';
const mac = process.platform === 'darwin';
const lan = process.argv.includes('--lan');
const noBrowser = process.argv.includes('--no-browser');
const PROTO = 'x-dashboard-proto';
/** answered by the launcher itself, so a second start can tell a running dashboard */
const MARK = '/.well-known/stellaris-empire-dashboard';
const APP = 'stellaris-empire-dashboard';
const BASE_PORT = Number(process.env.PORT) || 5174;

process.env.PROTOCOL_HEADER = PROTO;
// A package manager's update command, for the update notice (`upgradeCommand()`): Homebrew and
// MacPorts set it in their wrapper, the Windows installer writes upgrade.txt when winget runs it.
try {
	process.env.STELLARIS_DASHBOARD_UPGRADE ||= readFileSync(
		join(here, 'upgrade.txt'),
		'utf8'
	).trim();
} catch {
	// not installed by a package manager
}
process.env.STELLARIS_EXTRACTOR ||= join(here, 'extractor', 'stellaris-extract.py');
// Windows and macOS bring their own Python, Linux uses the system's
process.env.STELLARIS_PYTHON ||= win
	? join(here, 'python', 'python.exe')
	: mac
		? join(here, 'python', 'bin', 'python3')
		: 'python3';

/** Listens on the first free port from `from`. */
async function listen(server, from, host) {
	for (let port = from; port < from + 20; port++) {
		const ok = await new Promise((resolve, reject) => {
			const fail = (e) => (e.code === 'EADDRINUSE' ? resolve(false) : reject(e));
			server.once('error', fail).listen(port, host, () => {
				server.off('error', fail);
				resolve(true);
			});
		});
		if (ok) return port;
	}
	throw new Error(`no free port in ${from}–${from + 19}`);
}

function openBrowser(url) {
	const [cmd, args] = win ? ['cmd', ['/c', 'start', '', url]] : [mac ? 'open' : 'xdg-open', [url]];
	spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true })
		.on('error', () => console.log(`Open ${url} in your browser.`))
		.unref();
}

// Ctrl+C, closing the window (SIGHUP on all three systems) or a kill: stop serving, then let the
// app store the save it is reading and close its DB (`sveltekit:shutdown`, adapter-node's
// event). The process then ends by itself; Windows kills a closed console's process ~10 s later
// anyway, so this gives up after 5. A second Ctrl+C (Ctrl+Break) stops at once; any other
// signal meanwhile is ignored: a logout sends several at once (the terminal's SIGHUP, the
// session's SIGTERM), which must not cut the clean stop short.
let server;
let stopping = false;
function shutdown(signal) {
	if (stopping) {
		if (signal === 'SIGINT' || signal === 'SIGBREAK') process.exit(1);
		return;
	}
	stopping = true;
	console.log('Stopping …');
	setTimeout(() => process.exit(0), 5000).unref();
	if (!server) return; // still starting: stopped once started, below
	server.close(() => process.emit('sveltekit:shutdown'));
	server.closeAllConnections(); // open pages hold an event stream that never goes idle
}
// the app's Stop button (Settings, `#lib/server/launcher.ts`)
globalThis[Symbol.for('stellaris-dashboard.stop')] = () => shutdown();
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', ...(win ? ['SIGBREAK'] : [])])
	process.on(signal, shutdown);

async function serve(handler) {
	server = createServer((req, res) => {
		if (req.url === MARK) return void res.writeHead(200, { 'content-type': 'text/plain' }).end(APP);
		req.headers[PROTO] = 'http';
		handler(req, res);
	});
	const port = await listen(server, BASE_PORT, lan ? '0.0.0.0' : '127.0.0.1');
	const url = `http://127.0.0.1:${port}/`;
	// Warm-up: the first page loads the layout's and the page's code and runs their queries cold
	// (0.36 s, then 0.09 s on a copy of the author's DB, 2026-11-15) — done here before the
	// browser asks, the head campaign's page included. A failure only leaves the first page cold.
	await fetch(url, { signal: AbortSignal.timeout(30_000) })
		.then((r) => r.arrayBuffer())
		.catch(() => {});
	// the app's own bundle names its build and game version (`startVersions()`, hooks.server.ts)
	const versions = globalThis[Symbol.for('stellaris-dashboard.startVersions')]?.();
	console.log(`Stellaris Empire Dashboard${versions ? ` ${versions}` : ''} — ${url}`);
	if (lan) console.log(`Also on this computer's network address, port ${port}.`);
	console.log(
		`${win || mac ? 'Close this window' : 'Press Ctrl+C'} or use Stop in its Settings to stop it.`
	);
	// the app decides (`opensBrowser()`, hooks.server.ts): /setup to be seen, else the setting
	const opens = globalThis[Symbol.for('stellaris-dashboard.opensBrowser')]?.(!noBrowser);
	if (opens ?? !noBrowser) openBrowser(url);
	else
		console.log(
			'Not opening the browser (turned off on /setup, or --no-browser): open the address above.'
		);
}

/** The URL of a dashboard already serving on one of the ports this one would take, else null. */
async function running() {
	for (let port = BASE_PORT; port < BASE_PORT + 20; port++) {
		const url = `http://127.0.0.1:${port}/`;
		const text = await fetch(new URL(MARK, url), { signal: AbortSignal.timeout(1000) })
			.then((r) => (r.ok ? r.text() : ''))
			.catch(() => '');
		if (text === APP) return url;
	}
	return null;
}

const other = await running();
if (other) {
	console.log(`The Stellaris Empire Dashboard already runs — ${other}`);
	if (lan) console.log('Stop it first (Settings → Stop) to start it with --lan.');
	openBrowser(other);
	process.exit(0);
}

// the app starts (game data, saves) while the handler module loads
console.log('Starting the Stellaris Empire Dashboard …');
const { handler } = await import(pathToFileURL(join(here, 'app', 'handler.js')).href);
if (stopping) process.emit('sveltekit:shutdown');
else await serve(handler);
