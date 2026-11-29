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
import { NO_READING_DATA, READER, readSave, toSnapshot, type ReadingData } from './save.ts';
import type { Snapshot } from '#lib/types.ts';

// Ingests saves from the game's `save games/` folder, then each save as it is written. The
// campaign is the save's folder name, e.g. `yastundevourers_-569978727`.
//
// `save_file` remembers each file's version and the reader that read it, so a start reads only
// what is new, changed, or read by an older reader. Of that, the start reads the head campaign's
// (with an empty DB the campaign of the newest save) before it resolves — oldest first, so the
// graph is built in play order. The other campaigns wait in a backlog that `catchUp` works off in
// the background, most recently played first. Saves remain oldest-first within a campaign; worker
// parsing is bounded and live saves take priority over queued backfill. DB mutations stay on this
// thread and serialized. A campaign viewed (`refreshCampaign`) or played meanwhile is read at once.
// A backlog read is no observation of the game: it leaves the head alone.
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
	workers?: SaveWorkers,
	priority = false
) {
	const campaign = campaignOf(root, file);
	const data = (await prepare?.(campaign)) ?? NO_READING_DATA;
	if (workers) {
		try {
			return await workers.read(file, campaign, data, priority);
		} catch (error) {
			if (!(error instanceof WorkerThreadFailure)) throw error;
		}
	}
	return toSnapshot(await readSave(await readFile(file), data, file), campaign, data);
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
						this.#workers.push({ worker, busy: false });
					})
			)
		).then(() => {});
	}
	read(file: string, campaign: string, data: ReadingData, priority = false) {
		return new Promise<Snapshot>((resolveTask, reject) => {
			if (this.#failure) return reject(this.#failure);
			const task = { id: ++this.#id, file, campaign, data, resolve: resolveTask, reject };
			if (priority) this.#queue.unshift(task);
			else this.#queue.push(task);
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
	#fail(error: Error) {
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
	 * another is read again. Default `READER`.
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
	parallelWorkers?: number;
	parallelCampaigns?: number;
};

export type Watcher = {
	/** Stops watching; resolves once the save being read (if any) is stored. */
	stop: () => Promise<void>;
	/** Reads the campaign's backlog now; resolves with how many saves were read. */
	refreshCampaign: (campaign: string) => Promise<number>;
	/** Works off every campaign's backlog, the most recently played first. */
	catchUp: (onCampaign?: (campaign: string, read: number) => void) => Promise<void>;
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

/** Starts ingesting; resolves once the head campaign is read. */
export async function watchSaves(db: Db, root: string, opts: WatchOptions): Promise<Watcher> {
	const { intervalMs = 2000, retries = 3 } = opts;
	const workerCount = Math.max(1, Math.min(opts.parallelWorkers ?? 1, availableParallelism()));
	const workerPath = import.meta.url.endsWith('.ts')
		? resolve(process.cwd(), 'build/server/chunks/save-worker.mjs')
		: new URL('./save-worker.mjs', import.meta.url);
	const workers = workerCount > 1 ? new SaveWorkers(workerCount, workerPath) : undefined;
	await workers?.ready.catch(async (error: unknown) => {
		workers.disable(error);
		await workers.stop();
		console.warn(`save-reading workers unavailable; reading on the main thread: ${String(error)}`);
	});
	const parallelCampaigns = Math.max(1, opts.parallelCampaigns ?? 1);
	const readerOf = (campaign: string) =>
		typeof opts.reader === 'function' ? opts.reader(campaign) : (opts.reader ?? READER);
	const done: Seen = new Map(); // last version ingested (or given up on, or left to the backlog)
	const pending: Seen = new Map(); // version seen last tick, not yet ingested
	const failures = new Map<string, number>();
	const backlog = new Map<string, Todo[]>(); // campaign → its saves to read, oldest first
	const cursor = new Map<string, number | null>(); // campaign → its node read last from the backlog
	let disk = new Set<string>();
	let stopped = false;
	let catchUpActive: Promise<void> | undefined;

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

	const ingest = async (
		file: string,
		version: string,
		priority = false,
		parsed = readSnapshot(root, file, opts.prepare, workers, priority)
	) => {
		try {
			const campaign = campaignOf(root, file);
			const snap = await parsed;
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
	const readLate = async (campaign: string, t: Todo, parsed?: Promise<Snapshot>) => {
		if (done.get(t.file) !== t.version) return false; // changed since: the poll loop records it
		const source = relative(root, t.file);
		try {
			const snap = await (parsed ?? readSnapshot(root, t.file, opts.prepare, workers));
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

	/** The campaign's backlog, now; within `exclusive` already. */
	const readAll = async (campaign: string) => {
		const todo = backlog.get(campaign) ?? [];
		backlog.delete(campaign);
		let n = 0;
		for (const t of todo) if (await readLate(campaign, t)) n++;
		return n;
	};

	const known = readFiles(db);
	const files = await scanned();
	const newest = [...files.keys()].at(-1);
	const first = headCampaign(db) ?? (newest ? campaignOf(root, newest) : null);
	const headReads: { file: string; version: string; parsed: Promise<Snapshot> }[] = [];
	for (const [file, version] of files) {
		const k = known.get(relative(root, file));
		const campaign = campaignOf(root, file);
		if (k?.version === version && k.reader === readerOf(campaign)) done.set(file, version);
		else if (campaign === first && k?.version !== version)
			headReads.push({ file, version, parsed: readSnapshot(root, file, opts.prepare, workers) });
		else {
			done.set(file, version);
			backlog.set(campaign, [
				...(backlog.get(campaign) ?? []),
				{ file, version, stale: k?.version === version }
			]);
		}
	}
	// Parsing is parallel, but registering each DB turn in save order keeps the campaign graph stable.
	for (const task of headReads)
		await exclusive(() => ingest(task.file, task.version, false, task.parsed));
	// Files that failed get their remaining tries through the poll loop.
	for (const file of failures.keys()) pending.set(file, '');
	if (first !== null) await readAll(first);
	// most recently played first: in mtime order, a campaign's last file decides
	const order = [...new Set([...files.keys()].reverse().map((f) => campaignOf(root, f)))];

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
				await ingest(file, version, true);
			}
		})
			.catch((e) => opts.onError(root, e))
			.finally(() => (busy = false));
	}, intervalMs);

	const refreshCampaign = (campaign: string) =>
		backlog.has(campaign) ? exclusive(() => readAll(campaign)) : Promise.resolve(0);

	const runCatchUp = async (onCampaign?: (campaign: string, read: number) => void) => {
		const campaigns = order.filter((campaign) => backlog.has(campaign));
		for (let i = 0; i < campaigns.length; i += parallelCampaigns) {
			const group = campaigns.slice(i, i + parallelCampaigns);
			const work = group.map((campaign) => ({
				campaign,
				todos: backlog.get(campaign)?.splice(0) ?? [],
				at: 0,
				read: 0
			}));
			let nextCampaign = 0;
			for (const { campaign } of work) backlog.delete(campaign);
			while (!stopped && work.some((c) => c.at < c.todos.length)) {
				const batch: { campaign: string; todo: Todo }[] = [];
				const capacity = workerCount * 2;
				while (batch.length < capacity) {
					let added = false;
					for (let offset = 0; offset < work.length; offset++) {
						const index = (nextCampaign + offset) % work.length;
						const campaign = work[index];
						const todo = campaign.todos[campaign.at++];
						if (!todo) continue;
						batch.push({ campaign: campaign.campaign, todo });
						nextCampaign = (index + 1) % work.length;
						added = true;
						if (batch.length === capacity) break;
					}
					if (!added) break;
				}
				const parsed = batch.map(({ todo }) =>
					readSnapshot(root, todo.file, opts.prepare, workers)
				);
				const settled = await Promise.all(
					parsed.map((task) =>
						task.then(
							(snapshot) => ({ snapshot }),
							(error) => ({ error })
						)
					)
				);
				for (let j = 0; j < batch.length; j++) {
					const result = settled[j];
					const parsedSnapshot =
						'snapshot' in result ? Promise.resolve(result.snapshot) : Promise.reject(result.error);
					const read = await exclusive(() =>
						readLate(batch[j].campaign, batch[j].todo, parsedSnapshot)
					);
					if (read) work.find((c) => c.campaign === batch[j].campaign)!.read++;
				}
			}
			if (stopped) return;
			for (const c of work) onCampaign?.(c.campaign, c.read);
		}
	};
	const catchUp = (onCampaign?: (campaign: string, read: number) => void) => {
		const wrapped = runCatchUp(onCampaign).finally(() => {
			if (catchUpActive === wrapped) catchUpActive = undefined;
		});
		catchUpActive = wrapped;
		return wrapped;
	};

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
				if (done.get(file) === version && k?.version === version && k.reader !== readerOf(campaign))
					stale.push({ file, version, stale: true });
			}
			backlog.set(campaign, [...(backlog.get(campaign) ?? []), ...stale]);
			return readAll(campaign);
		});

	return {
		stop: () => {
			stopped = true;
			clearInterval(timer);
			return lock.then(async () => {
				await catchUpActive;
				await workers?.stop();
			});
		},
		refreshCampaign,
		catchUp,
		onDisk: () => disk,
		reread
	};
}
