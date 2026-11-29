import { readFile } from 'node:fs/promises';
import { parentPort } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { NO_READING_DATA, readSave, toSnapshot } from '../src/lib/server/save.ts';
import { Jomini } from 'jomini';

await Jomini.initialize();
parentPort.postMessage({ ready: true });

parentPort.on('message', async ({ id, file, campaign }) => {
	try {
		const readStarted = performance.now();
		const bytes = await readFile(file);
		const readMs = performance.now() - readStarted;
		const parseStarted = performance.now();
		const raw = await readSave(bytes, NO_READING_DATA, file);
		const snapshot = toSnapshot(raw, campaign, NO_READING_DATA);
		parentPort.postMessage({
			id,
			ok: true,
			result: { snapshot, readMs, parseMs: performance.now() - parseStarted }
		});
	} catch (error) {
		parentPort.postMessage({
			id,
			ok: false,
			error:
				error instanceof Error ? `${error.name}: ${error.message}\n${error.stack}` : String(error)
		});
	}
});
