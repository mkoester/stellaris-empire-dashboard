import { execFileSync } from 'node:child_process';
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	renameSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	archiveCampaign,
	deleteCampaign,
	headCampaign,
	headId,
	history,
	nodes,
	noteFile,
	openDb,
	readFiles
} from './db.ts';
import { campaignOf, watchSaves, type Ingested } from './watch.ts';
import { NO_READING_DATA, readSave, type ReadingData } from './save.ts';
import { sortableDate } from './pdxu.ts';

// A tiny but real save: zip of meta + gamestate in the game's text format, parsed by jomini.
function writeSave(
	dir: string,
	name: string,
	date: string,
	randomCount: number,
	energy: number,
	country = ''
) {
	const work = mkdtempSync(join(tmpdir(), 'sav-'));
	writeFileSync(join(work, 'meta'), `name="Test Empire"\ndate="${date}"\n`);
	writeFileSync(
		join(work, 'gamestate'),
		`date="${date}"\ntick=1\nrandom_count=${randomCount}\nplayer={ { name="me" country=0 } }\n` +
			`country={ 0={ ${country} num_sapient_pops=100 controlled_colonies={ 0 }\n` +
			`  modules={ standard_economy_module={ resources={ energy=${energy} } } } } }\n` +
			`colony={ 0={ num_sapient_pops=100 final_designation="col_capital" } }\n`
	);
	const tmp = join(work, 'out.sav');
	execFileSync('zip', ['-q', tmp, 'meta', 'gamestate'], { cwd: work });
	renameSync(tmp, join(dir, name)); // atomic, like a finished save
	return join(dir, name);
}

const until = async (cond: () => boolean, ms = 5000) => {
	for (const end = Date.now() + ms; !cond();) {
		if (Date.now() > end) throw new Error('timed out');
		await new Promise((r) => setTimeout(r, 25));
	}
};

describe('campaignOf', () => {
	it('is the first folder below the save root', () => {
		expect(campaignOf('/s', '/s/empire_1/autosave_2200.sav')).toBe('empire_1');
	});
});

describe('watchSaves', () => {
	it('names prescripted empires with the game data it is handed, whatever was read before', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		// the countries are named while the file is read
		const file = writeSave(root, 'a.sav', '2200.01.01', 1, 10, 'name={ key="PRESCRIPTED_x" }');
		const named = { prescriptedNames: { PRESCRIPTED_x: 'United Nations of X' }, entryEvents: [] };
		const name = async (data: ReadingData) =>
			(await readSave(readFileSync(file), data)).countries['0'].name;
		expect(await name(named)).toBe('United Nations of X');
		expect(await name(NO_READING_DATA)).not.toBe('United Nations of X');
		expect(await name(named)).toBe('United Nations of X');
	});

	it('backfills existing saves in mtime order, then ingests new ones as they appear', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		const camp = join(root, 'empire_1');
		mkdirSync(camp);
		const older = writeSave(camp, 'b.sav', '2200.01.01', 1, 10);
		const newer = writeSave(camp, 'a.sav', '2201.01.01', 2, 20);
		utimesSync(older, 1000, 1000);
		utimesSync(newer, 2000, 2000); // name order would be wrong; mtime order is right

		const db = openDb(':memory:');
		const seen: Ingested[] = [];
		const errors: unknown[] = [];
		const { stop } = await watchSaves(db, root, {
			onIngest: (r) => seen.push(r),
			onError: (_f, e) => errors.push(e),
			intervalMs: 50,
			parallelWorkers: 2
		});
		try {
			expect(nodes(db).map((n) => n.date)).toEqual(['2200.01.01', '2201.01.01']);

			writeSave(camp, 'autosave_2202.sav', '2202.01.01', 3, 30);
			await until(() => seen.length === 3);
			const head = seen[2].nodeId;
			expect(history(db, head).map((s) => s.stockpile.energy)).toEqual([10, 20, 30]);
			expect(errors).toEqual([]);
		} finally {
			await stop();
		}
	});

	it('ingests a save that was incomplete at first', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		const camp = join(root, 'empire_1');
		mkdirSync(camp);
		const db = openDb(':memory:');
		const errors: string[] = [];
		const { stop } = await watchSaves(db, root, {
			onIngest: () => {},
			onError: (f) => errors.push(f),
			intervalMs: 20,
			retries: 50
		});
		try {
			writeFileSync(join(camp, 'autosave.sav'), 'PK half written');
			await new Promise((r) => setTimeout(r, 100)); // a few failed attempts
			expect(nodes(db)).toEqual([]);
			writeSave(camp, 'autosave.sav', '2200.01.01', 1, 10);
			await until(() => nodes(db).length === 1);
			expect(errors).toEqual([]);
		} finally {
			await stop();
		}
	});

	it('reports a save that never becomes valid, once', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		mkdirSync(join(root, 'empire_1'));
		const db = openDb(':memory:');
		const errors: string[] = [];
		const { stop } = await watchSaves(db, root, {
			onIngest: () => {},
			onError: (f) => errors.push(f),
			intervalMs: 20,
			retries: 2
		});
		try {
			writeFileSync(join(root, 'empire_1', 'broken.sav'), 'not a zip');
			await until(() => errors.length === 1);
			await new Promise((r) => setTimeout(r, 100)); // further polls must stay quiet
			expect(errors).toHaveLength(1);
			expect(nodes(db)).toEqual([]);
		} finally {
			await stop();
		}
	});

	it('reads at start only what changed since the last run', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		const camp = join(root, 'empire_1');
		mkdirSync(camp);
		const a = writeSave(camp, 'a.sav', '2200.01.01', 1, 10);
		writeSave(camp, 'b.sav', '2201.01.01', 2, 20);
		const db = openDb(':memory:');
		const run = async () => {
			const seen: string[] = [];
			const w = await watchSaves(db, root, {
				onIngest: (r) => seen.push(r.file),
				onError: (_f, e) => {
					throw e;
				},
				reader: 'r1'
			});
			await w.stop();
			return seen;
		};
		expect(await run()).toHaveLength(2);
		expect(await run()).toEqual([]);
		utimesSync(a, 5000, 5000); // the control: a changed file is read again
		expect(await run()).toEqual([a]);
	});

	it('re-reads saves of an older reader at the start, the head campaign first, as no observation', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		mkdirSync(join(root, 'empire_1'));
		mkdirSync(join(root, 'empire_2'));
		const old = writeSave(join(root, 'empire_1'), 'a.sav', '2200.01.01', 1, 10);
		const played = writeSave(join(root, 'empire_2'), 'b.sav', '2230.01.01', 2, 20);
		utimesSync(old, 1000, 1000);
		utimesSync(played, 2000, 2000);
		const db = openDb(':memory:');
		const quiet = { onIngest: () => {}, onError: () => {} };
		const w1 = await watchSaves(db, root, { ...quiet, reader: 'r1' });
		await w1.stop();
		const head = headId(db);

		const reread: string[] = [];
		const ingested: string[] = [];
		const w = await watchSaves(db, root, {
			...quiet,
			onIngest: (r) => ingested.push(r.file),
			onRefresh: (r) => reread.push(r.file),
			reader: 'r2'
		});
		try {
			expect(ingested).toEqual([]);
			expect(reread).toEqual([played, old]);
			expect(headId(db)).toBe(head); // a re-read is no observation
		} finally {
			await w.stop();
		}
	});

	it('leaves a newer line’s readings alone on an older line, and re-reads an older line’s', async () => {
		// develop (4.6) and maint/4.5 share the player's DB after a rollback (`readerLine.ts`)
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		mkdirSync(join(root, 'empire_1'));
		mkdirSync(join(root, 'empire_2'));
		const old = writeSave(join(root, 'empire_1'), 'a.sav', '2200.01.01', 1, 10);
		const played = writeSave(join(root, 'empire_2'), 'b.sav', '2230.01.01', 2, 20);
		utimesSync(old, 1000, 1000);
		utimesSync(played, 2000, 2000);
		const db = openDb(':memory:');
		const quiet = { onIngest: () => {}, onError: () => {} };
		const run = async (reader: string) => {
			const reread: string[] = [];
			const w = await watchSaves(db, root, {
				...quiet,
				onRefresh: (r) => reread.push(r.file),
				reader
			});
			await w.stop();
			return reread.sort();
		};
		const w1 = await watchSaves(db, root, { ...quiet, reader: '4.6/85:data' });
		await w1.stop();

		// maint/4.5 at the same number: another reader, but a newer line's reading stays
		expect(await run('4.5/85:data')).toEqual([]);
		expect(await run('4.5/90:data')).toEqual([]);
		// the control: the newer line itself re-reads a reading of its own older reader
		expect(await run('4.6/86:data')).toEqual([old, played].sort());
		// and once maint/4.5 read them (stored as the older line's), develop reads them again
		expect(await run('4.5/86:data')).toEqual([]);
		readFiles(db).forEach((f, path) => noteFile(db, path, { ...f, reader: '4.5/86:data' }));
		expect(await run('4.6/86:data')).toEqual([old, played].sort());
	});

	it('reads one campaign again once its reader changes (new game data), with that data', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		mkdirSync(join(root, 'empire_1'));
		mkdirSync(join(root, 'empire_2'));
		const a = writeSave(join(root, 'empire_1'), 'a.sav', '2200.01.01', 1, 10);
		const b = writeSave(join(root, 'empire_2'), 'b.sav', '2230.01.01', 2, 20);
		utimesSync(a, 1000, 1000);
		utimesSync(b, 2000, 2000);
		const db = openDb(':memory:');
		const data: Record<string, string> = { empire_1: 'vanilla', empire_2: 'vanilla' };
		const prepared: string[] = [];
		const reread: string[] = [];
		const w = await watchSaves(db, root, {
			onIngest: () => {},
			onError: () => {},
			onRefresh: (r) => reread.push(r.file),
			reader: (c) => `r1:${data[c]}`,
			prepare: (c) => {
				prepared.push(`${c}:${data[c]}`);
				return NO_READING_DATA;
			}
		});
		try {
			expect(prepared).toEqual(['empire_2:vanilla', 'empire_1:vanilla']);
			expect(reread).toEqual([a]); // empire_1 at the start, after the head campaign
			reread.length = 0;
			expect(await w.reread('empire_1')).toBe(0); // nothing changed

			data.empire_1 = 'modded';
			expect(await w.reread('empire_1')).toBe(1);
			expect(reread).toEqual([a]);
			expect(prepared.at(-1)).toBe('empire_1:modded');
			expect(await w.reread('empire_1')).toBe(0); // read with it now
			expect(await w.reread('empire_2')).toBe(0); // another campaign's data is unchanged
		} finally {
			await w.stop();
		}
	});
});

describe('starting with several campaigns', () => {
	// three campaigns, `played` last, each with two saves
	function setup() {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		const files: Record<string, string[]> = {};
		let t = 1000;
		for (const [c, year] of [
			['oldest', 2200],
			['played', 2300],
			['middle', 2250]
		] as const) {
			mkdirSync(join(root, c));
			files[c] = [1, 2].map((m) => {
				const f = writeSave(join(root, c), `${m}.sav`, `${year}.0${m}.01`, year + m, m);
				utimesSync(f, (t += 10), t);
				return f;
			});
		}
		// `played` holds the newest save, `middle` the next
		utimesSync(files.played[1], 5000, 5000);
		return { root, files };
	}
	const quiet = {
		onIngest: () => {},
		onError: (_f: string, e: unknown) => {
			throw e;
		}
	};
	const campaigns = (db: ReturnType<typeof openDb>) => [
		...new Set(nodes(db).map((n) => n.campaign))
	];

	it("reads every campaign before it resolves: the newest save's first, then by last play", async () => {
		const { root } = setup();
		const db = openDb(':memory:');
		const late: string[] = [];
		const progress: [number, number][] = [];
		const w = await watchSaves(db, root, {
			...quiet,
			onRefresh: (r) => late.push(campaignOf(root, r.file)),
			onProgress: (read, total) => progress.push([read, total]),
			intervalMs: 50,
			parallelWorkers: 2
		});
		try {
			expect(campaigns(db)).toEqual(['played', 'middle', 'oldest']);
			expect(late).toEqual(['middle', 'middle', 'oldest', 'oldest']);
			expect(progress).toEqual([[6, 6]]); // every tenth save, and the last
			expect(headCampaign(db)).toBe('played'); // the others are no observation
			const middle = nodes(db).filter((n) => n.campaign === 'middle');
			expect(middle.map((n) => n.parentId)).toEqual([null, middle[0].id]);
			expect(w.onDisk()).toEqual(new Set(['oldest', 'played', 'middle']));
		} finally {
			await w.stop();
		}
	});

	it('reads the head campaign first at a later start, even when another holds newer saves', async () => {
		const { root } = setup();
		const db = openDb(':memory:');
		const w1 = await watchSaves(db, root, quiet);
		await w1.stop();
		const before = nodes(db).length;
		expect(headCampaign(db)).toBe('played');
		// meanwhile the player went on in `oldest`, then in `played`, then in `middle`
		for (const [c, at] of [
			['oldest', 6000],
			['played', 7000],
			['middle', 8000]
		] as const) {
			writeSave(join(root, c), 'new.sav', '2400.01.01', at, 9);
			utimesSync(join(root, c, 'new.sav'), at, at);
		}
		const order: string[] = [];
		const w = await watchSaves(db, root, {
			...quiet,
			onIngest: (r) => order.push(campaignOf(root, r.file)),
			onRefresh: (r) => order.push(campaignOf(root, r.file))
		});
		try {
			expect(order).toEqual(['played', 'middle', 'oldest']);
			expect(nodes(db).length).toBe(before + 3);
			expect(headCampaign(db)).toBe('played');
		} finally {
			await w.stop();
		}
	});

	it('reads a save of another campaign written after the start as an observation, in order', async () => {
		const { root } = setup();
		const db = openDb(':memory:');
		const seen: Ingested[] = [];
		const w = await watchSaves(db, root, {
			...quiet,
			onIngest: (r) => seen.push(r),
			intervalMs: 20,
			parallelWorkers: 2 // the start's workers are gone: read on the main thread
		});
		try {
			writeSave(join(root, 'oldest'), '3.sav', '2200.03.01', 2203, 3);
			await until(() => seen.some((r) => r.file.endsWith('3.sav')));
			const oldest = nodes(db).filter((n) => n.campaign === 'oldest');
			expect(oldest.map((n) => n.date)).toEqual(['2200.01.01', '2200.02.01', '2200.03.01']);
			expect(oldest.map((n) => n.parentId)).toEqual([null, oldest[0].id, oldest[1].id]);
			expect(headCampaign(db)).toBe('oldest'); // a live save is an observation
		} finally {
			await w.stop();
		}
	});

	it('survives a broken save of the head campaign while an earlier one is still being read', async () => {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		const camp = join(root, 'empire_1');
		mkdirSync(camp);
		const good = writeSave(camp, '1.sav', '2200.01.01', 1, 10);
		utimesSync(good, 1000, 1000);
		for (const [i, name] of ['2.sav', '3.sav'].entries()) {
			writeFileSync(join(camp, name), 'not a zip');
			utimesSync(join(camp, name), 2000 + i, 2000 + i);
		}
		const db = openDb(':memory:');
		const errors: string[] = [];
		let first = true;
		const w = await watchSaves(db, root, {
			onIngest: () => {},
			onError: (f) => errors.push(f),
			retries: 1,
			parallelWorkers: 2,
			// the good save's reading is still waiting when the broken ones fail
			prepare: async () => {
				if (first) {
					first = false;
					await new Promise((r) => setTimeout(r, 200));
				}
				return NO_READING_DATA;
			}
		});
		try {
			expect(nodes(db).map((n) => n.date)).toEqual(['2200.01.01']);
			expect(errors.map((f) => f.split('/').at(-1)).sort()).toEqual(['2.sav', '3.sav']);
		} finally {
			await w.stop();
		}
	});

	it('does not read a deleted campaign back in, not even for a newer reader', async () => {
		const { root } = setup();
		const db = openDb(':memory:');
		const w1 = await watchSaves(db, root, { ...quiet, reader: 'r1' });
		await w1.stop();
		deleteCampaign(db, 'oldest');
		const w = await watchSaves(db, root, { ...quiet, reader: 'r2' });
		try {
			expect(campaigns(db).sort()).toEqual(['middle', 'played']);
		} finally {
			await w.stop();
		}
	});
});

describe('a save archive (Pdx-Unlimiter)', () => {
	// `<root>/<campaign uuid>/campaign.json` + `<entry uuid>/savegame.sav`, as pdx_unlimiter keeps it
	function writeArchive(
		root: string,
		uuid: string,
		entries: [entry: string, date: string, randomCount: number, energy: number][]
	) {
		mkdirSync(join(root, uuid), { recursive: true });
		for (const [entry, date, rc, energy] of entries) {
			mkdirSync(join(root, uuid, entry), { recursive: true });
			// the save holds the game's date; campaign.json may write it unpadded
			writeSave(join(root, uuid, entry), 'savegame.sav', sortableDate(date)!, rc, energy);
		}
		writeFileSync(
			join(root, uuid, 'campaign.json'),
			JSON.stringify({ entries: entries.map(([uuid, date]) => ({ uuid, date })) })
		);
	}
	const quiet = { onIngest: () => {}, onError: (f: string, e: unknown) => console.error(f, e) };

	function setup() {
		const root = mkdtempSync(join(tmpdir(), 'saves-'));
		const archive = mkdtempSync(join(tmpdir(), 'pdxu-'));
		mkdirSync(join(root, 'empire_1'));
		writeSave(join(root, 'empire_1'), 'autosave_2203.01.01.sav', '2203.01.01', 30, 3);
		writeArchive(archive, 'u1', [
			['e1', '2201.1.1', 10, 1],
			['e3', '2203.1.1', 30, 3], // the game folder's autosave, imported
			['e2', '2202.1.1', 20, 2]
		]);
		return { root, archive, db: openDb(':memory:') };
	}

	it('reads it after the start, into the matching campaign’s past, recognising what it holds', async () => {
		const { root, archive, db } = setup();
		const totals: number[] = [];
		const late: string[] = [];
		const w = await watchSaves(db, root, {
			...quiet,
			archiveDir: archive,
			onProgress: (_, total) => totals.push(total),
			onRefresh: (r) => late.push(`${r.campaign} ${r.isNew}`)
		});
		try {
			expect(totals).toEqual([1]); // the start counts the game folder alone
			await w.archived();
			expect(archiveCampaign(db, 'pdxu:u1')).toBe('empire_1');
			expect(late).toEqual(['empire_1 true', 'empire_1 true']); // e3 is held: not parsed
			expect(history(db, headId(db)!).map((s) => s.stockpile.energy)).toEqual([1, 2, 3]);
			expect(nodes(db).filter((n) => n.ambiguous)).toEqual([]);
			expect([...readFiles(db).keys()].sort()).toEqual([
				'empire_1/autosave_2203.01.01.sav',
				'pdxu/u1/e1',
				'pdxu/u1/e2',
				'pdxu/u1/e3'
			]);
			expect(w.onDisk()).toEqual(new Set(['empire_1']));
		} finally {
			await w.stop();
		}
	});

	it('parses it in a worker of its own when the reading uses workers', async () => {
		const { root, archive, db } = setup();
		const reading: number[] = [];
		const w = await watchSaves(db, root, {
			...quiet,
			archiveDir: archive,
			parallelWorkers: 2,
			onReading: (r) => reading.push(r.workers)
		});
		try {
			await w.archived();
			expect(reading).toEqual([2]);
			expect(history(db, headId(db)!).map((s) => s.stockpile.energy)).toEqual([1, 2, 3]);
		} finally {
			await w.stop();
		}
	});

	it('reads nothing again at the next start; a new reader re-reads it in the background', async () => {
		const { root, archive, db } = setup();
		const w1 = await watchSaves(db, root, { ...quiet, archiveDir: archive, reader: 'r1' });
		await w1.archived();
		await w1.stop();

		const again: string[] = [];
		const w2 = await watchSaves(db, root, {
			...quiet,
			archiveDir: archive,
			reader: 'r1',
			onRefresh: (r) => again.push(r.file)
		});
		await w2.archived();
		await w2.stop();
		expect(again).toEqual([]);

		const reread: string[] = [];
		const w3 = await watchSaves(db, root, {
			...quiet,
			archiveDir: archive,
			reader: 'r2',
			onRefresh: (r) => reread.push(r.file.replace(archive, ''))
		});
		try {
			await w3.archived();
			// the game folder's save at the start, then the archive's, newest first, as re-reads
			expect(reread).toEqual([
				join(root, 'empire_1', 'autosave_2203.01.01.sav').replace(archive, ''),
				join('/u1', 'e3', 'savegame.sav'),
				join('/u1', 'e2', 'savegame.sav'),
				join('/u1', 'e1', 'savegame.sav')
			]);
			expect(nodes(db)).toHaveLength(3);
		} finally {
			await w3.stop();
		}
	});

	it('picks up what it imports while the dashboard runs', async () => {
		const { root, archive, db } = setup();
		const w = await watchSaves(db, root, { ...quiet, archiveDir: archive, archiveIntervalMs: 50 });
		try {
			await w.archived();
			writeArchive(archive, 'u1', [
				['e1', '2201.1.1', 10, 1],
				['e3', '2203.1.1', 30, 3],
				['e2', '2202.1.1', 20, 2],
				['e0', '2200.1.1', 5, 0]
			]);
			await until(() => nodes(db).length === 4);
			expect(history(db, headId(db)!).map((s) => s.stockpile.energy)).toEqual([0, 1, 2, 3]);
		} finally {
			await w.stop();
		}
	});

	it('keeps a campaign none of whose saves were read as its own', async () => {
		const { root, archive, db } = setup();
		writeArchive(archive, 'u2', [
			['f1', '2300.1.1', 900, 9],
			['f2', '2301.1.1', 901, 8]
		]);
		const w = await watchSaves(db, root, { ...quiet, archiveDir: archive });
		try {
			await w.archived();
			expect(archiveCampaign(db, 'pdxu:u2')).toBe('pdxu_u2');
			const mine = nodes(db).filter((n) => n.campaign === 'pdxu_u2');
			expect(mine.map((n) => [n.date, n.parentId === null])).toEqual([
				['2300.01.01', true],
				['2301.01.01', false]
			]);
			expect(headCampaign(db)).toBe('empire_1');
			expect(w.onDisk()).toEqual(new Set(['empire_1', 'pdxu_u2']));
		} finally {
			await w.stop();
		}
	});
});
