import { readFile } from 'node:fs/promises';
import { parentPort } from 'node:worker_threads';
import { Jomini } from 'jomini';
import { readSave, toSnapshot, type ReadingData } from './save.ts';

if (!parentPort) throw new Error('save worker requires a parent port');
await Jomini.initialize();
parentPort.postMessage({ ready: true });
parentPort.on(
	'message',
	async ({
		id,
		file,
		campaign,
		data
	}: {
		id: number;
		file: string;
		campaign: string;
		data: ReadingData;
	}) => {
		try {
			const snapshot = toSnapshot(await readSave(await readFile(file), data, file), campaign, data);
			parentPort!.postMessage({ id, ok: true, snapshot });
		} catch (error) {
			parentPort!.postMessage({
				id,
				ok: false,
				error:
					error instanceof Error ? `${error.name}: ${error.message}\n${error.stack}` : String(error)
			});
		}
	}
);
