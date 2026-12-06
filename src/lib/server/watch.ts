import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, dirname, join, relative, sep, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import {
	headCampaign,
	lastNode,
	noteFile,
	readFiles,
	record,
	refresh,
	type Db,
	type Recorded
} from './db.ts';
import { NO_READING_DATA, readSave, toSnapshot, type ReadingData } from './save.ts';
import { isCurrentReading, LINE_READER } from './readerLine.ts';
import type { Snapshot } from '#lib/types.ts';

// Ingests saves from the game's `save games/` folder, then each save as it is written. The
// campaign is the save's folder name, e.g. `yastundevourers_-569978727`.
//
// `save_file` remembers each file's version and the reader that read it, so a start reads only
// what is new, changed, or read by an older reader — all of it before `watchSaves` resolves, and so
// before the server listens: the head campaign first (with an empty DB the campaign of the newest
// save), then the others, the most recently played first, each oldest first, so the graph is built
// in play order. Only this start uses the parse workers (`parallelWorkers`): a page served while
// they read waited ~1.5 s (docs/testing.md). Afterwards the workers stop and the poll loop reads
// each new save on the main thread. The DB is written on this thread only, in each campaign's save
// order. A save of another campaign, or one read again, is no observation of the game: it leaves
// the head alone.
//
// Polls rather than using fs.watch: the folder holds a handful of files, and polling behaves the
// same on every platform (fs.watch's recursive mode differs between FSEvents and inotify, and
// failed with EMFILE under the macOS sandbox). A file counts as written once its size and mtime
// are unchanged for one poll interval.

export type Ingested = Recorded & { file: string };

async function readSnapshot(
	root: string,
	file: string,
	prepare?: (campaign: string) => ReadingData | Promise<ReadingData>,
	workers?: SaveWorkers
) {
	const campaign = campaignOf(root, file);
	const data = (await prepare?.(campaign)) ?? NO_READING_DATA;
	if (workers) {
		try {
			return await workers.read(file, campaign, data);
		} catch (error) {
			if (!(error instanceof WorkerThreadFailure)) throw error;
		}
	}
	return toSnapshot(await readSave(await readFile(file), data, file), campaign, data);
}

/** A parse started ahead of its DB turn: settled, so it never rejects unhandled while it waits. */
type Parsed = Promise<{ ok: true; snapshot: Snapshot } | { ok: false; error: unknown }>;

const settle = (p: Promise<Snapshot>): Parsed =>
	p.then(
		(snapshot) => ({ ok: true as const, snapshot }),
		(error: unknown) => ({ ok: false as const, error })
	);

async function unsettle(parsed: Parsed): Promise<Snapshot> {
	const r = await parsed;
	if (r.ok) return r.snapshot;
	throw r.error;
}

class WorkerThreadFailure extends Error {}

type ParsedTask = {
	id: number;
	file: string;
	campaign: string;
	data: ReadingData;
	resolve: (s: Snapshot) => void;
	reject: (e: unknown) => void;
};

class SaveWorkers {
	#workers: { worker: Worker; busy: boolean }[] = [];
	#queue: ParsedTask[] = [];
	#pending = new Map<number, ParsedTask>();
	#id = 0;
	#idle: (() => void)[] = [];
	#failure?: WorkerThreadFailure;
	#stopping = false;
	ready: Promise<void>;
	constructor(count: number, path: URL | string) {
		this.ready = Promise.all(
			Array.from(
				{ length: count },
				() =>
					new Promise<void>((resolveReady, rejectReady) => {
						const worker = new Worker(path);
						let ready = false;
						worker.on('message', (message) => {
							if (message.ready) {
								ready = true;
								resolveReady();
								return;
							}
							const task = this.#pending.get(message.id);
							if (!task) return;
							this.#pending.delete(message.id);
							const slot = this.#workers.find((w) => w.worker === worker);
							if (slot) slot.busy = false;
							if (message.ok) task.resolve(message.snapshot);
							else task.reject(new Error(message.error));
							this.#dispatch();
							this.#settleIdle();
						});
						worker.on('error', (error) => {
							if (!ready) rejectReady(error);
							this.#fail(error instanceof Error ? error : new Error(String(error)));
						});
						// an exit without an error event would otherwise leave its task waiting forever
						worker.on('exit', (code) => {
							const error = new Error(`a save-reading worker exited (code ${code})`);
							if (!ready) rejectReady(error);
							if (!this.#stopping) this.#fail(error);
						});
						this.#workers.push({ worker, busy: false });
					})
			)
		).then(() => {});
	}
	read(file: string, campaign: string, data: ReadingData) {
		return new Promise<Snapshot>((resolveTask, reject) => {
			if (this.#failure) return reject(this.#failure);
			const task = { id: ++this.#id, file, campaign, data, resolve: resolveTask, reject };
			this.#queue.push(task);
			this.#dispatch();
		});
	}
	#dispatch() {
		for (const slot of this.#workers) {
			if (slot.busy || !this.#queue.length) continue;
			const task = this.#queue.shift()!;
			slot.busy = true;
			this.#pending.set(task.id, task);
			try {
				slot.worker.postMessage({
					id: task.id,
					file: task.file,
					campaign: task.campaign,
					data: task.data
				});
			} catch (error) {
				this.#pending.delete(task.id);
				slot.busy = false;
				task.reject(error);
			}
			this.#dispatch();
		}
	}
	/** Workers are in use: none failed, so reads are not falling back to the main thread. */
	get active() {
		return !this.#failure;
	}
	#fail(error: Error) {
		if (!this.#failure && !this.#stopping)
			console.warn(
				`save-reading workers stopped; reading on the main thread now: ${error.message}`
			);
		const failure = (this.#failure ??= new WorkerThreadFailure(error.message));
		for (const slot of this.#workers) slot.busy = false;
		for (const task of this.#pending.values()) task.reject(failure);
		this.#pending.clear();
		for (const task of this.#queue.splice(0)) task.reject(failure);
		for (const { worker } of this.#workers) void worker.terminate();
		this.#settleIdle();
	}
	disable(error: unknown) {
		this.#fail(error instanceof Error ? error : new Error(String(error)));
	}
	#settleIdle() {
		if (this.#queue.length || this.#pending.size) return;
		for (const done of this.#idle.splice(0)) done();
	}
	async stop() {
		if (this.#queue.length || this.#pending.size)
			await new Promise<void>((resolveIdle) => this.#idle.push(resolveIdle));
		this.#stopping = true;
		await Promise.all(this.#workers.map(({ worker }) => worker.terminate()));
	}
}

export function campaignOf(root: string, file: string): string {
	return relative(root, dirname(file)).split(sep)[0] || basename(dirname(file));
}

type Seen = Map<string, string>; // file → "mtime:size"

async function scan(root: string): Promise<Seen> {
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	const files = entries
		.filter((e) => e.isFile() && e.name.endsWith('.sav'))
		.map((e) => join(e.parentPath, e.name));
	const stats = await Promise.all(files.map(async (f) => [f, await stat(f)] as const));
	stats.sort((a, b) => a[1].mtimeMs - b[1].mtimeMs);
	return new Map(stats.map(([f, s]) => [f, `${s.mtimeMs}:${s.size}`]));
}

export type WatchOptions = {
	onIngest: (r: Ingested) => void;
	onError: (file: string, e: unknown) => void;
	/** A save read from the backlog: again by a newer reader, or late. */
	onRefresh?: (r: Ingested) => void;
	/** The node of a save just loaded in game, if known: a new save goes below it. Asked once per save. */
	loadedFrom?: () => number | null;
	/**
	 * Identifies the reader, per campaign (it holds the campaign's game data); a save read by
	 * another is read again. Default `LINE_READER` (`readerLine.ts`).
	 */
	reader?: string | ((campaign: string) => string);
	/**
	 * Called before a save of the campaign is read: gives the game data to read
	 * it with (and may extract it first). `reader` is asked after it. Without it (tests) saves are
	 * read with no game data.
	 */
	prepare?: (campaign: string) => ReadingData | Promise<ReadingData>;
	intervalMs?: number;
	retries?: number; // a file that keeps failing to parse is reported after this many tries
	/** Parse workers for the start's reading (1 = the main thread). */
	parallelWorkers?: number;
	/** What reads the start's saves, once the workers are up: parse workers (0 = the main thread). */
	onReading?: (r: { workers: number }) => void;
	/** The start's reading so far: every `PROGRESS_EVERY` saves, and the last. */
	onProgress?: (read: number, total: number) => void;
};

const PROGRESS_EVERY = 10;

export type Watcher = {
	/** Stops watching; resolves once the save being read (if any) is stored. */
	stop: () => Promise<void>;
	/** The campaigns with saves on disk, as of the last scan. */
	onDisk: () => Set<string>;
	/**
	 * Reads the campaign's saves again that another reader read (its game data changed); resolves
	 * with how many.
	 */
	reread: (campaign: string) => Promise<number>;
};

/** A save left to the backlog: new or changed since it was read, or read by an older reader. */
type Todo = { file: string; version: string; stale: boolean };

/** Starts ingesting; resolves once every save of the start is read. */
export async function watchSaves(db: Db, root: string, opts: WatchOptions): Promise<Watcher> {
	const { intervalMs = 2000, retries = 3 } = opts;
	const workerCount = Math.max(1, Math.min(opts.parallelWorkers ?? 1, availableParallelism()));
	const workerPath = import.meta.url.endsWith('.ts')
		? resolve(process.cwd(), 'build/server/chunks/save-worker.mjs')
		: new URL('./save-worker.mjs', import.meta.url);
	let workers = workerCount > 1 ? new SaveWorkers(workerCount, workerPath) : undefined;
	await workers?.ready.catch(async (error: unknown) => {
		workers!.disable(error); // logs that reads fall back to the main thread
		await workers!.stop();
	});
	// Parses started ahead of their DB turn (`readAll`): enough to keep every worker busy, few
	// enough that parsed snapshots do not pile up waiting. One on the main thread.
	let ahead = workers?.active ? workerCount * 2 : 1;
	opts.onReading?.({ workers: workers?.active ? workerCount : 0 });
	const readerOf = (campaign: string) =>
		typeof opts.reader === 'function' ? opts.reader(campaign) : (opts.reader ?? LINE_READER);
	const done: Seen = new Map(); // last version ingested (or given up on, or left to the backlog)
	const pending: Seen = new Map(); // version seen last tick, not yet ingested
	const failures = new Map<string, number>();
	const backlog = new Map<string, Todo[]>(); // campaign → its saves to read, oldest first
	const cursor = new Map<string, number | null>(); // campaign → its node read last from the backlog
	let disk = new Set<string>();

	// Every DB mutation takes this queue; parser workers never receive the database connection.
	let lock = Promise.resolve();
	const exclusive = <T>(f: () => Promise<T>): Promise<T> => {
		const run = lock.then(f);
		lock = run.then(
			() => {},
			() => {}
		);
		return run;
	};

	const scanned = async () => {
		const files = await scan(root);
		disk = new Set([...files.keys()].map((f) => campaignOf(root, f)));
		return files;
	};

	const parse = (file: string): Parsed => settle(readSnapshot(root, file, opts.prepare, workers));
	// backlog saves being parsed ahead of their turn; whoever reads the save takes its parse
	const inflight = new Map<Todo, Parsed>();
	const prefetch = (todos: Todo[]) => {
		for (const t of todos) if (!inflight.has(t)) inflight.set(t, parse(t.file));
	};

	// a save of the head campaign at the start, or one the game just wrote: an observation
	const ingest = async (file: string, version: string, parsed: Parsed = parse(file)) => {
		try {
			const campaign = campaignOf(root, file);
			const snap = await unsettle(parsed);
			const r = record(db, snap, relative(root, file), opts.loadedFrom?.() ?? null);
			noteFile(db, relative(root, file), { version, reader: readerOf(campaign) });
			opts.onIngest({ ...r, file });
			done.set(file, version);
			failures.delete(file);
		} catch (e) {
			const n = (failures.get(file) ?? 0) + 1;
			failures.set(file, n);
			if (n >= retries) {
				opts.onError(file, e);
				done.set(file, version);
				failures.delete(file);
			}
		}
	};

	// A save of the backlog is complete (it held still since the last run, or it is reported at
	// once — another try would fail the same). A re-read replaces the stored reading; a late save
	// goes after the campaign's node read last, as if that were the head.
	const readLate = async (campaign: string, t: Todo) => {
		const parsed = inflight.get(t);
		inflight.delete(t);
		if (done.get(t.file) !== t.version) return false; // changed since: the poll loop records it
		const source = relative(root, t.file);
		try {
			const snap = await unsettle(parsed ?? parse(t.file));
			const at = cursor.has(campaign) ? cursor.get(campaign)! : lastNode(db, campaign);
			const r = t.stale ? refresh(db, snap) : record(db, snap, source, null, at);
			noteFile(db, source, { version: t.version, reader: readerOf(campaign) });
			if (r) {
				cursor.set(campaign, r.nodeId);
				opts.onRefresh?.({ ...r, file: t.file });
			}
		} catch (e) {
			opts.onError(t.file, e);
		}
		return true;
	};

	/** The campaign's backlog, now; within `exclusive` already (or at the start, alone). */
	const readAll = async (campaign: string, each = () => {}) => {
		const todo = backlog.get(campaign) ?? [];
		backlog.delete(campaign);
		let n = 0;
		for (const [i, t] of todo.entries()) {
			prefetch(todo.slice(i, i + ahead));
			if (await readLate(campaign, t)) n++;
			each();
		}
		return n;
	};

	const known = readFiles(db);
	const files = await scanned();
	const newest = [...files.keys()].at(-1);
	const first = headCampaign(db) ?? (newest ? campaignOf(root, newest) : null);
	const headQueue: Todo[] = []; // the head campaign's new or changed saves: observations
	for (const [file, version] of files) {
		const k = known.get(relative(root, file));
		const campaign = campaignOf(root, file);
		if (k?.version === version && isCurrentReading(k.reader, readerOf(campaign)))
			done.set(file, version);
		else if (campaign === first && k?.version !== version)
			headQueue.push({ file, version, stale: false });
		else {
			done.set(file, version);
			backlog.set(campaign, [
				...(backlog.get(campaign) ?? []),
				{ file, version, stale: k?.version === version }
			]);
		}
	}
	// The head campaign first (what it read late goes after what it observed), then the others,
	// most recently played first: in mtime order, a campaign's last file decides.
	const played = [...new Set([...files.keys()].reverse().map((f) => campaignOf(root, f)))];
	const order = first === null ? played : [first, ...played.filter((c) => c !== first)];
	const total = headQueue.length + [...backlog.values()].reduce((n, q) => n + q.length, 0);
	let read = 0;
	const step = () => {
		read++;
		if (read % PROGRESS_EVERY === 0 || read === total) opts.onProgress?.(read, total);
	};
	for (const [i, t] of headQueue.entries()) {
		prefetch(headQueue.slice(i, i + ahead));
		const parsed = inflight.get(t);
		inflight.delete(t);
		await ingest(t.file, t.version, parsed);
		step();
	}
	for (const c of order) await readAll(c, step);
	// From here on a save at a time, as the game writes it: on the main thread.
	await workers?.stop();
	workers = undefined;
	ahead = 1;
	// Files that failed get their remaining tries through the poll loop.
	for (const file of failures.keys()) pending.set(file, '');

	let busy = false;
	const timer = setInterval(() => {
		if (busy) return;
		busy = true;
		exclusive(async () => {
			for (const [file, version] of await scanned()) {
				if (done.get(file) === version) continue;
				if (pending.get(file) !== version) {
					pending.set(file, version);
					continue;
				}
				// a campaign played again: what came before goes first
				await readAll(campaignOf(root, file));
				await ingest(file, version);
			}
		})
			.catch((e) => opts.onError(root, e))
			.finally(() => (busy = false));
	}, intervalMs);

	// The campaign's saves on disk, read and unchanged since, that another reader read: to the
	// backlog as re-reads (a save still to be read is in the backlog or the poll loop already).
	const reread = (campaign: string) =>
		exclusive(async () => {
			const known = readFiles(db);
			const queued = new Set((backlog.get(campaign) ?? []).map((t) => t.file));
			const stale: Todo[] = [];
			for (const [file, version] of await scanned()) {
				if (campaignOf(root, file) !== campaign || queued.has(file)) continue;
				const k = known.get(relative(root, file));
				if (
					done.get(file) === version &&
					k?.version === version &&
					!isCurrentReading(k.reader, readerOf(campaign))
				)
					stale.push({ file, version, stale: true });
			}
			backlog.set(campaign, [...(backlog.get(campaign) ?? []), ...stale]);
			return readAll(campaign);
		});

	return {
		stop: () => {
			clearInterval(timer);
			return lock;
		},
		onDisk: () => disk,
		reread
	};
}
