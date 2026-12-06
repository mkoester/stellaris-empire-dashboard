// Starts the packaged dashboard (scripts/package.mjs builds the folder around this file): names
// the bundled extractor and its Python, serves the app on a free local port and opens the
// browser. start.bat / start.command / start.sh run it with the bundled Node. `--lan` also serves other devices
// on the local network (a tablet as the second screen). `--no-browser`, or `openBrowser: false` in
// config.json (/setup), starts it without opening the browser — but not while /setup has to be
// seen. Started while one already runs, it only opens the browser on that one: a menu entry
// (package managers) has no window to find it by. It listens before the app has loaded — which
// reads every new save first, up to minutes (docs/database.md) —, so a second start finds it
// meanwhile, and shows a page that says what the start is doing until the app answers.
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
	if (!server) return; // not listening yet: stopped once the app has loaded, below
	server.close(() => process.emit('sveltekit:shutdown'));
	server.closeAllConnections(); // open pages hold an event stream that never goes idle
}
// the app's Stop button (Settings, `#lib/server/launcher.ts`)
globalThis[Symbol.for('stellaris-dashboard.stop')] = () => shutdown();
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', ...(win ? ['SIGBREAK'] : [])])
	process.on(signal, shutdown);

const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Every request until the app has loaded: a page that says what the start is doing (the app's
 * `startNote()`, hooks.server.ts) and reloads itself; anything else — the event stream of a tab
 * left open, a form — a 503 the browser tries again.
 */
function starting(req, res) {
	const note = globalThis[Symbol.for('stellaris-dashboard.startNote')]?.() ?? 'starting';
	const head = { 'retry-after': '2', 'cache-control': 'no-store' };
	if (req.method !== 'GET' || !(req.headers.accept ?? '').includes('text/html'))
		return void res
			.writeHead(503, { ...head, 'content-type': 'text/plain; charset=utf-8' })
			.end(`starting: ${note}\n`);
	res.writeHead(503, { ...head, 'content-type': 'text/html; charset=utf-8' }).end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="2">
<meta name="color-scheme" content="light dark"><title>Starting … — Stellaris Empire Dashboard</title></head>
<body style="font-family: system-ui, sans-serif; margin: 3rem">
<h1 style="font-size: 1.4rem">The Stellaris Empire Dashboard is starting</h1>
<p>${esc(note)} …</p>
<p style="opacity: 0.6">It reads every save that is new since its last start before it opens. This page reloads by itself.</p>
</body></html>
`);
}

/** adapter-node's handler, once the app has loaded (and read its saves) */
let app = null;

/** Listens at once: the launcher's mark, then the starting page, then the app. */
async function listenNow() {
	server = createServer((req, res) => {
		if (req.url === MARK) return void res.writeHead(200, { 'content-type': 'text/plain' }).end(APP);
		if (!app) return starting(req, res);
		req.headers[PROTO] = 'http';
		app(req, res);
	});
	return listen(server, BASE_PORT, lan ? '0.0.0.0' : '127.0.0.1');
}

/** The app has loaded: warm it up, say where it is, open the browser. */
async function serve(port) {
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
		// 5 s: a start reading saves on the main thread (one worker) answers late, not never
		const text = await fetch(new URL(MARK, url), { signal: AbortSignal.timeout(5000) })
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

console.log('Starting the Stellaris Empire Dashboard …');
const port = await listenNow();
console.log(`It opens at http://127.0.0.1:${port}/ once it has read the new saves.`);
// the app starts (game data, saves) while the handler module loads
const { handler } = await import(pathToFileURL(join(here, 'app', 'handler.js')).href);
if (stopping) process.emit('sveltekit:shutdown');
else {
	app = handler;
	await serve(port);
}
