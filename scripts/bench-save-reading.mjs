#!/usr/bin/env node
import { availableParallelism } from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve, relative, dirname, sep, basename, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { NO_READING_DATA, readSave, toSnapshot } from '../src/lib/server/save.ts';
import { openDb, record, lastNode } from '../src/lib/server/db.ts';

const fail = (message) => {
	console.error(message);
	process.exitCode = 2;
};

function args(argv) {
	const out = { saves: null, workers: [2, 4], mode: null, resultFile: null };
	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === '--saves') out.saves = argv[++i];
		else if (argv[i] === '--workers')
			out.workers = argv[++i]
				.split(',')
				.map(Number)
				.filter((n) => Number.isInteger(n) && n > 0);
		else if (argv[i] === '--mode') out.mode = Number(argv[++i]);
		else if (argv[i] === '--result-file') out.resultFile = argv[++i];
		else if (argv[i] === '--help') {
			console.log(
				'Usage: node scripts/bench-save-reading.mjs --saves <save games directory> [--workers 2,4]'
			);
			process.exit(0);
		} else throw new Error(`unknown argument: ${argv[i]}`);
	}
	if (!out.saves) throw new Error('--saves is required');
	if (!out.workers.length) throw new Error('--workers must contain a positive worker count');
	if (out.mode !== null && (!Number.isInteger(out.mode) || out.mode < 0))
		throw new Error('--mode is an internal non-negative worker count');
	return { ...out, saves: resolve(out.saves), workers: [...new Set(out.workers)] };
}

function campaignOf(root, file) {
	return relative(root, dirname(file)).split(sep)[0] || basename(dirname(file));
}

async function listSaves(root) {
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	const files = await Promise.all(
		entries
			.filter((entry) => entry.isFile() && entry.name.endsWith('.sav'))
			.map(async (entry) => {
				const file = resolve(entry.parentPath, entry.name);
				const s = await stat(file);
				return { file, version: `${s.mtimeMs}:${s.size}`, mtimeMs: s.mtimeMs };
			})
	);
	files.sort((a, b) => a.mtimeMs - b.mtimeMs || a.file.localeCompare(b.file));
	if (!files.length) throw new Error(`no .sav files found under ${root}`);
	return files;
}

function orderedJobs(root, files) {
	const campaigns = [...new Set(files.map((f) => campaignOf(root, f.file)))];
	const newest = new Map(
		campaigns.map((c) => [
			c,
			Math.max(...files.filter((f) => campaignOf(root, f.file) === c).map((f) => f.mtimeMs))
		])
	);
	// Match startup semantics: newest campaign first, then its saves oldest-first; catch-up
	// campaigns follow in most-recently-played order, each oldest-first.
	campaigns.sort((a, b) => newest.get(b) - newest.get(a));
	const groups = campaigns.map((campaign) => ({
		campaign,
		files: files.filter((f) => campaignOf(root, f.file) === campaign)
	}));
	return { groups, campaigns };
}

class ParseWorkers {
	#workers = [];
	#queue = [];
	#nextId = 1;
	#pending = new Map();
	#activeCampaigns = new Map();
	#maxConcurrentCampaigns = 0;

	constructor(count) {
		this.ready = Promise.all(
			Array.from(
				{ length: count },
				() =>
					new Promise((resolveReady, rejectReady) => {
						const worker = new Worker(new URL('./save-reading-worker.mjs', import.meta.url));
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
							worker.busy = false;
							const active = this.#activeCampaigns.get(task.campaign) ?? 0;
							if (active <= 1) this.#activeCampaigns.delete(task.campaign);
							else this.#activeCampaigns.set(task.campaign, active - 1);
							if (message.ok) task.resolve(message.result);
							else task.reject(new Error(message.error));
							this.#dispatch();
						});
						worker.on('error', (error) => {
							if (!ready) rejectReady(error);
							for (const [id, task] of this.#pending) {
								if (task.worker === worker) {
									this.#pending.delete(id);
									task.reject(error);
								}
							}
						});
						worker.on('exit', (code) => {
							if (!ready && code !== 0)
								rejectReady(new Error(`worker exited during startup (${code})`));
						});
						this.#workers.push(worker);
					})
			)
		);
	}

	run(file, campaign) {
		return new Promise((resolveTask, rejectTask) => {
			this.#queue.push({ file, campaign, resolve: resolveTask, reject: rejectTask });
			this.#dispatch();
		});
	}

	#dispatch() {
		for (const worker of this.#workers) {
			if (worker.busy || !this.#queue.length) continue;
			const task = this.#queue.shift();
			const id = this.#nextId++;
			worker.busy = true;
			task.worker = worker;
			this.#activeCampaigns.set(task.campaign, (this.#activeCampaigns.get(task.campaign) ?? 0) + 1);
			this.#maxConcurrentCampaigns = Math.max(
				this.#maxConcurrentCampaigns,
				this.#activeCampaigns.size
			);
			this.#pending.set(id, task);
			worker.postMessage({ id, file: task.file, campaign: task.campaign });
		}
	}

	get maxConcurrentCampaigns() {
		return this.#maxConcurrentCampaigns;
	}

	async close() {
		await Promise.all(this.#workers.map((worker) => worker.terminate()));
	}
}

async function measuredRun(root, groups, workerCount) {
	const db = openDb(':memory:');
	const hashes = [];
	const counts = new Map();
	const workers = workerCount ? new ParseWorkers(workerCount) : null;
	const initAt = performance.now();
	if (workers) await workers.ready;
	const workerStartupMs = workers ? performance.now() - initAt : 0;
	const rssStart = process.memoryUsage.rss();
	let peakRss = rssStart;
	const sampleTimer = setInterval(() => {
		peakRss = Math.max(peakRss, process.memoryUsage.rss());
	}, 25);
	const started = performance.now();
	let completed = 0;
	let readMs = 0;
	let parseMs = 0;
	let writeMs = 0;
	let signatureMs = 0;
	let headReadyMs = null;
	const campaignReadyMs = {};
	const campaignCursors = new Map();
	const jobs = groups.flatMap((group, groupIndex) =>
		group.files.map((file, groupFileIndex) => ({
			...file,
			campaign: group.campaign,
			groupIndex,
			groupFileIndex,
			groupSize: group.files.length
		}))
	);
	try {
		let nextDispatch = 0;
		let nextWrite = 0;
		const inWindow = workerCount ? workerCount * 2 : 1;
		const pending = new Map();
		const dispatch = () => {
			while (nextDispatch < jobs.length && nextDispatch < nextWrite + inWindow) {
				const index = nextDispatch++;
				const job = jobs[index];
				const parse = workers
					? workers.run(job.file, job.campaign)
					: (async () => {
							const readStarted = performance.now();
							const bytes = await readFile(job.file);
							const localReadMs = performance.now() - readStarted;
							const parseStarted = performance.now();
							const raw = await readSave(bytes, NO_READING_DATA, job.file);
							return {
								snapshot: toSnapshot(raw, job.campaign, NO_READING_DATA),
								readMs: localReadMs,
								parseMs: performance.now() - parseStarted
							};
						})();
				pending.set(
					index,
					parse.then(async (result) => {
						const before = await stat(job.file);
						if (`${before.mtimeMs}:${before.size}` !== job.version)
							throw new Error(`save changed during benchmark: ${job.file}`);
						return result;
					})
				);
			}
		};
		dispatch();
		while (nextWrite < jobs.length) {
			const job = jobs[nextWrite];
			const parsed = await pending.get(nextWrite);
			readMs += parsed.readMs;
			parseMs += parsed.parseMs;
			const source = relative(root, job.file);
			const writeStarted = performance.now();
			const at =
				job.groupIndex === 0
					? undefined
					: campaignCursors.has(job.campaign)
						? campaignCursors.get(job.campaign)
						: lastNode(db, job.campaign);
			const result = record(db, parsed.snapshot, source, null, at);
			writeMs += performance.now() - writeStarted;
			campaignCursors.set(job.campaign, result.nodeId);
			const hashStarted = performance.now();
			hashes.push(createHash('sha256').update(JSON.stringify(parsed.snapshot)).digest('hex'));
			signatureMs += performance.now() - hashStarted;
			counts.set(job.campaign, (counts.get(job.campaign) ?? 0) + 1);
			completed++;
			if (completed % 10 === 0 || completed === jobs.length)
				console.error(`workers=${workerCount ?? 0}: committed ${completed}/${jobs.length}`);
			pending.delete(nextWrite++);
			if (job.groupFileIndex === job.groupSize - 1) {
				campaignReadyMs[job.campaign] = performance.now() - started + workerStartupMs;
				if (job.groupIndex === 0) headReadyMs = campaignReadyMs[job.campaign];
			}
			dispatch();
		}
	} finally {
		clearInterval(sampleTimer);
		if (workers) await workers.close();
	}
	const elapsedMs = performance.now() - started;
	const signature = createHash('sha256').update(hashes.join('\n')).digest('hex');
	const nodes = db.prepare('SELECT count(*) AS n FROM node').get().n;
	db.close();
	return {
		workers: workerCount ?? 0,
		workerStartupMs: Number(workerStartupMs.toFixed(1)),
		elapsedMs: Number((elapsedMs + workerStartupMs).toFixed(1)),
		readMs: Number(readMs.toFixed(1)),
		parseAndSnapshotWorkMs: Number(parseMs.toFixed(1)),
		serializedDbWriteMs: Number(writeMs.toFixed(1)),
		outputComparisonMs: Number(signatureMs.toFixed(1)),
		maxConcurrentCampaigns: workers?.maxConcurrentCampaigns ?? 1,
		headCampaignReadyMs: Number(headReadyMs?.toFixed(1) ?? 0),
		campaignReadyMs: Object.fromEntries(
			Object.entries(campaignReadyMs).map(([c, ms]) => [c, Number(ms.toFixed(1))])
		),
		savesPerSecond: Number((hashes.length / ((elapsedMs + workerStartupMs) / 1000)).toFixed(2)),
		peakRssMiB: Number((peakRss / 1024 / 1024).toFixed(1)),
		readings: hashes.length,
		nodes,
		campaigns: Object.fromEntries(counts),
		snapshotSignature: signature
	};
}

async function livePriorityLatency(root, groups, workerCount) {
	if (groups.length < 2 || groups[0].files.length < 2) return null;
	const db = openDb(':memory:');
	const workers = workerCount ? new ParseWorkers(workerCount) : null;
	if (workers) await workers.ready;
	const parse = async (file, campaign) => {
		if (workers) return workers.run(file.file, campaign);
		const readStarted = performance.now();
		const bytes = await readFile(file.file);
		const readMs = performance.now() - readStarted;
		const parseStarted = performance.now();
		const raw = await readSave(bytes, NO_READING_DATA, file.file);
		return {
			snapshot: toSnapshot(raw, campaign, NO_READING_DATA),
			readMs,
			parseMs: performance.now() - parseStarted
		};
	};
	const commit = (parsed, file, campaign, at) =>
		record(db, parsed.snapshot, relative(root, file.file), null, at);
	try {
		const head = groups[0];
		const seedFile = head.files[0];
		const seed = await parse(seedFile, head.campaign);
		record(db, seed.snapshot, relative(root, seedFile.file));
		const background = groups[1];
		const backgroundFile = background.files[0];
		const backgroundNode = lastNode(db, background.campaign);
		let liveTriggeredAt;
		const trigger = new Promise((resolveTrigger) =>
			setImmediate(() => {
				liveTriggeredAt = performance.now();
				resolveTrigger();
			})
		);
		const backgroundCommit = parse(backgroundFile, background.campaign).then((parsed) =>
			commit(parsed, backgroundFile, background.campaign, backgroundNode)
		);
		await trigger;
		const liveFile = head.files.at(-1);
		const liveCommit = parse(liveFile, head.campaign).then((parsed) =>
			record(db, parsed.snapshot, relative(root, liveFile.file))
		);
		await Promise.all([backgroundCommit, liveCommit]);
		return Number((performance.now() - liveTriggeredAt).toFixed(1));
	} finally {
		if (workers) await workers.close();
		db.close();
	}
}

try {
	const options = args(process.argv.slice(2));
	const files = await listSaves(options.saves);
	const { groups, campaigns } = orderedJobs(options.saves, files);
	if (options.mode !== null) {
		const result = await measuredRun(options.saves, groups, options.mode || null);
		result.liveSaveDispatchToSerializedWriteMs = await livePriorityLatency(
			options.saves,
			groups,
			options.mode || null
		);
		const json = JSON.stringify(result);
		if (options.resultFile) writeFileSync(options.resultFile, json);
		else console.log(json);
	} else {
		const workerCounts = options.workers.filter((count) => count < availableParallelism());
		console.log(
			JSON.stringify(
				{
					root: options.saves,
					logicalCpus: availableParallelism(),
					inputFiles: files.length,
					campaigns,
					writePolicy:
						'main-thread SQLite writes, ordered by the same campaign schedule in every run',
					workerCounts: [0, ...workerCounts]
				},
				null,
				2
			)
		);
		const results = [];
		for (const count of [0, ...workerCounts]) {
			const cacheDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '.cache');
			mkdirSync(cacheDir, { recursive: true });
			const resultFile = join(cacheDir, `save-benchmark-${process.pid}-${count}.json`);
			const run = spawnSync(
				process.execPath,
				[
					'--experimental-strip-types',
					fileURLToPath(import.meta.url),
					'--saves',
					options.saves,
					'--mode',
					String(count),
					'--result-file',
					resultFile
				],
				{ encoding: 'utf8', maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] }
			);
			if (run.error) throw run.error;
			if (run.status !== 0)
				throw new Error(`worker mode ${count} failed (${run.status}): ${run.stdout}`);
			const result = JSON.parse(readFileSync(resultFile, 'utf8'));
			unlinkSync(resultFile);
			results.push(result);
			console.log(JSON.stringify(result));
		}
		const reference = results[0].snapshotSignature;
		if (
			results.some(
				(result) => result.snapshotSignature !== reference || result.nodes !== results[0].nodes
			)
		)
			throw new Error('sequential and worker runs produced different snapshots or node counts');
		console.log('Snapshot signatures and node counts match across all runs.');
	}
} catch (error) {
	fail(error instanceof Error ? (error.stack ?? error.message) : String(error));
}
