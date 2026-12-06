import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { campaignEntries, peekFingerprint, scanArchive, sortableDate } from './pdxu.ts';
import { NO_READING_DATA, readSave, toSnapshot } from './save.ts';

// A save as the game writes it (zip of meta + gamestate), built with the system `zip`.
function writeSave(file: string, gamestate: string, store = false) {
	const work = mkdtempSync(join(tmpdir(), 'pdxu-sav-'));
	writeFileSync(join(work, 'meta'), 'name="Test Empire"\ndate="2200.01.01"\n');
	writeFileSync(join(work, 'gamestate'), gamestate);
	execFileSync('zip', ['-q', ...(store ? ['-0'] : []), file, 'meta', 'gamestate'], { cwd: work });
	return file;
}

const gamestate = (tick: number, randomCount: number, filler = '') =>
	`version="v4.6.2"\ndate="2200.01.01"\nplayer={ { name="me" country=0 } }\ntick=${tick}\n` +
	`country={ 0={ tick=77 random_count=88 } }\n${filler}random_count=${randomCount}\n`;

const parsed = async (file: string) =>
	toSnapshot(await readSave(readFileSync(file), NO_READING_DATA, file), 'c', NO_READING_DATA)
		.fingerprint;

describe('peekFingerprint', () => {
	const dir = mkdtempSync(join(tmpdir(), 'pdxu-peek-'));

	it('reads what the parse makes of a save, never a nested key', async () => {
		const f = writeSave(join(dir, 'a.sav'), gamestate(4, 123));
		expect(await peekFingerprint(f)).toBe('4:123');
		expect(await peekFingerprint(f)).toBe(await parsed(f));
	});

	it('finds random_count far down the gamestate, across the stream’s chunks', async () => {
		// a block per line, indented as the game writes nested keys, ~6 MB before random_count
		const filler = Array.from(
			{ length: 200_000 },
			(_, i) => `x${i}={\n\trandom_count=${i}\n}\n`
		).join('');
		const f = writeSave(join(dir, 'b.sav'), gamestate(0, 125416580, filler));
		expect(await peekFingerprint(f)).toBe('0:125416580');
		expect(await peekFingerprint(f)).toBe(await parsed(f));
	});

	it('reads a stored (uncompressed) gamestate', async () => {
		expect(await peekFingerprint(writeSave(join(dir, 'c.sav'), gamestate(2, 5), true))).toBe('2:5');
	});

	it('gives null without a top-level random_count, so the caller parses', async () => {
		const f = writeSave(
			join(dir, 'd.sav'),
			'date="2200.01.01"\ntick=3\nx={\n\trandom_count=1\n}\n'
		);
		expect(await peekFingerprint(f)).toBeNull();
	});
});

describe('campaignEntries', () => {
	it('takes each entry’s uuid and date, skipping what is not one', () => {
		const json = JSON.stringify({
			entries: [
				{ uuid: 'e1', date: '2264.2.1', name: 'x', checksum: 'c' },
				{ uuid: 'e2', date: '2200.01.01' },
				{ uuid: '../escape', date: '2200.01.01' },
				{ uuid: 'e3' },
				{ date: '2200.01.01' }
			]
		});
		expect(campaignEntries(json)).toEqual([
			{ uuid: 'e1', date: '2264.02.01' },
			{ uuid: 'e2', date: '2200.01.01' }
		]);
	});

	it('gives none for a file that does not parse', () => {
		expect(campaignEntries('{ half')).toEqual([]);
		expect(campaignEntries('null')).toEqual([]);
	});

	it('pads dates so that string order is date order', () => {
		expect(sortableDate('2264.2.1')).toBe('2264.02.01');
		expect(sortableDate('2200.12.30')).toBe('2200.12.30');
		expect(sortableDate('later')).toBeNull();
	});
});

describe('scanArchive', () => {
	it('lists each campaign’s saves on disk, newest first', async () => {
		const root = mkdtempSync(join(tmpdir(), 'pdxu-store-'));
		const camp = join(root, 'c-uuid');
		for (const e of ['e1', 'e2', 'gone']) mkdirSync(join(camp, e), { recursive: true });
		writeSave(join(camp, 'e1', 'savegame.sav'), gamestate(1, 1));
		writeSave(join(camp, 'e2', 'savegame.sav'), gamestate(1, 2));
		writeFileSync(
			join(camp, 'campaign.json'),
			JSON.stringify({
				entries: [
					{ uuid: 'e1', date: '2200.1.1' },
					{ uuid: 'e2', date: '2201.1.1' },
					{ uuid: 'gone', date: '2202.1.1' }
				]
			})
		);
		mkdirSync(join(root, 'no-json'));
		const scanned = await scanArchive(root);
		expect(scanned.map((c) => c.uuid)).toEqual(['c-uuid']);
		expect(scanned[0].saves.map((s) => [s.key, s.date])).toEqual([
			['pdxu/c-uuid/e2', '2201.01.01'],
			['pdxu/c-uuid/e1', '2200.01.01']
		]);
		expect(scanned[0].saves[0].file).toBe(join(camp, 'e2', 'savegame.sav'));
	});

	it('gives nothing for a folder that is not there', async () => {
		expect(await scanArchive(join(tmpdir(), 'no-such-pdxu-folder'))).toEqual([]);
	});
});
