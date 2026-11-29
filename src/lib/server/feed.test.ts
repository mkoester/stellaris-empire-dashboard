import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assembler, monthFingerprint, parseLine, tailLog, type Month } from './feed.ts';

const prefix = '[21:55:30][effect_impl.cpp:1234]: ';

describe('parseLine', () => {
	it('reads a resource line behind game.log’s prefix', () => {
		expect(parseLine(`${prefix}SDASH|1|2201.03.01|energy|1200.5|-3.25`)).toEqual({
			kind: 'resource',
			date: '2201.03.01',
			resource: 'energy',
			stockpile: 1200.5,
			income: -3.25
		});
	});

	it('reads the end marker and pads unpadded dates', () => {
		expect(parseLine('SDASH|1|2201.3.1|end')).toEqual({ kind: 'end', date: '2201.03.01' });
	});

	it('ignores unrelated lines', () => {
		expect(parseLine(`${prefix}2132 defines loaded`)).toBeNull();
	});

	it('refuses formatted numbers rather than misreading them', () => {
		expect(() => parseLine('SDASH|1|2201.03.01|energy|1.2K|3')).toThrow(/malformed/);
	});

	it('refuses an unknown date format and a format that is no number', () => {
		expect(() => parseLine('SDASH|1|1 March 2201|end')).toThrow(/date format/);
		expect(() => parseLine('SDASH|x|2201.03.01|end')).toThrow(/malformed/);
	});

	it('skips a format it does not read, whatever the line holds, and says which side is ahead', () => {
		expect(parseLine('SDASH|4|2201.03.01|anything|new')).toEqual({
			kind: 'unsupported',
			format: 4,
			newer: true
		});
		expect(parseLine('SDASH|0|not a date')).toEqual({
			kind: 'unsupported',
			format: 0,
			newer: false
		});
	});

	it('reads the format 2 lines', () => {
		expect(parseLine('SDASH|2|2201.03.01|energy|10|1')).toMatchObject({ kind: 'resource' });
		expect(parseLine('SDASH|2|2201.03.01|timeline|482913|7')).toEqual({
			kind: 'timeline',
			date: '2201.03.01',
			id: 482913,
			previous: 7
		});
		expect(parseLine('SDASH|2|2201.03.05|tick|energy|12.5')).toEqual({
			kind: 'tick',
			date: '2201.03.05',
			resource: 'energy',
			stockpile: 12.5
		});
		expect(parseLine('SDASH|2|2201.03.05|tick-end')).toEqual({
			kind: 'tick-end',
			date: '2201.03.05'
		});
		expect(parseLine('SDASH|2|2201.03.05|load|482913')).toEqual({
			kind: 'load',
			date: '2201.03.05',
			id: 482913
		});
		expect(parseLine('SDASH|2|2201.03.05|load|0')).toMatchObject({ id: null });
		expect(parseLine('SDASH|2|2201.03.07|event|combat|Us|1st Fleet|Them|Raiders|Sol')).toEqual({
			kind: 'event',
			event: {
				date: '2201.03.07',
				kind: 'combat',
				fields: ['Us', '1st Fleet', 'Them', 'Raiders', 'Sol']
			}
		});
	});

	it('reads format 3: format 2 behind a run id', () => {
		// as mod 0.7.0 logs them; the run id only keeps a replayed date's lines from being dropped
		expect(parseLine('SDASH|3|2202.08.01|314159|end')).toEqual({ kind: 'end', date: '2202.08.01' });
		expect(parseLine('SDASH|3|2202.08.01|314159|energy|4208.46|182.38')).toEqual({
			kind: 'resource',
			date: '2202.08.01',
			resource: 'energy',
			stockpile: 4208.46,
			income: 182.38
		});
		expect(parseLine('SDASH|3|2202.07.01|314159|load|579488')).toEqual({
			kind: 'load',
			date: '2202.07.01',
			id: 579488
		});
		expect(parseLine('SDASH|3|2202.07.02|314159|tick-end')).toEqual({
			kind: 'tick-end',
			date: '2202.07.02'
		});
		expect(() => parseLine('SDASH|3|2202.08.01|314159')).toThrow(/malformed/);
	});

	it('reads the spending events, the edict without a field', () => {
		expect(parseLine('SDASH|2|2201.03.07|event|district-queued|Earth')).toEqual({
			kind: 'event',
			event: { date: '2201.03.07', kind: 'district-queued', fields: ['Earth'] }
		});
		expect(parseLine('SDASH|2|2201.03.07|event|edict')).toEqual({
			kind: 'event',
			event: { date: '2201.03.07', kind: 'edict', fields: [] }
		});
	});

	it('reads a Slave Market sale (mod 0.12.0)', () => {
		// as logged in Fangnaur 2200.07.01 (4.5.3): species, pops, buyer, seller
		expect(
			parseLine(
				'[11:25:05][effect_impl.cpp:22232]: [2200.7.1] Log effect, file: events/sdash_events.txt line: 533. SDASH|2|2200.07.01|event|slave-sold|Quenti|100|Roaming Beldroan|Enlightened Kingdom of Fangnaur'
			)
		).toEqual({
			kind: 'event',
			event: {
				date: '2200.07.01',
				kind: 'slave-sold',
				fields: ['Quenti', '100', 'Roaming Beldroan', 'Enlightened Kingdom of Fangnaur']
			}
		});
	});

	it('reads a resettlement (mod 0.16.0)', () => {
		// from, to, pops, species — the line sdash.31 writes
		expect(parseLine('SDASH|2|2228.03.14|event|resettled|Earth|Mars|3|Human')).toEqual({
			kind: 'event',
			event: {
				date: '2228.03.14',
				kind: 'resettled',
				fields: ['Earth', 'Mars', '3', 'Human']
			}
		});
	});

	it('reads a federation law vote (mod 0.16.2)', () => {
		// passed | failed, the proposer — the lines sdash.32 and .33 write
		expect(parseLine('SDASH|2|2240.01.07|event|fed-vote|failed|Slerpanoran Hegemony')).toEqual({
			kind: 'event',
			event: {
				date: '2240.01.07',
				kind: 'fed-vote',
				fields: ['failed', 'Slerpanoran Hegemony']
			}
		});
	});

	it('skips a newer mod\'s event kinds, refuses wrong field counts (a "|" in a name)', () => {
		expect(parseLine('SDASH|2|2201.03.07|event|nonsense|x')).toBeNull();
		expect(() => parseLine('SDASH|2|2201.03.07|event|colony-jobs|New|Hope|1|2|3')).toThrow(
			/malformed/
		);
		expect(() => parseLine('SDASH|2|2201.03.07|event|colony|New|Hope')).toThrow(/malformed/);
		expect(() => parseLine('SDASH|2|2201.03.07|tick|energy|')).toThrow(/malformed/);
	});
});

describe('assembler', () => {
	it('returns a month only at its end marker, even with other months interleaved', () => {
		const add = assembler();
		expect(add(parseLine('SDASH|1|2201.03.01|energy|10|1')!)).toBeNull();
		expect(add(parseLine('SDASH|1|2201.04.01|energy|11|1')!)).toBeNull();
		expect(add(parseLine('SDASH|1|2201.03.01|alloys|5|-2')!)).toBeNull();
		expect(add(parseLine('SDASH|1|2201.03.01|end')!)).toEqual({
			kind: 'month',
			month: {
				date: '2201.03.01',
				stockpile: { energy: 10, alloys: 5 },
				balance: { energy: 1, alloys: -2 },
				timelineId: null,
				previousTimelineId: null,
				events: [],
				ticks: [],
				multiplayer: false
			}
		});
	});

	const feed = (add: ReturnType<typeof assembler>, lines: string) =>
		lines
			.trim()
			.split('\n')
			.map((l) => add(parseLine(l.trim())!))
			.filter((o) => o !== null);

	it('reports each day at once and hands days and events to the month that completes next', () => {
		const add = assembler();
		const out = feed(
			add,
			`SDASH|2|2201.02.29|tick|energy|4
			SDASH|2|2201.02.29|tick-end
			SDASH|2|2201.02.30|event|colony|Mars
			SDASH|2|2201.03.01|timeline|222222|111111
			SDASH|2|2201.03.01|energy|5|1
			SDASH|2|2201.03.01|end`
		);
		expect(out[0]).toEqual({
			kind: 'tick',
			tick: { date: '2201.02.29', stockpile: { energy: 4 } }
		});
		expect(out[1]).toMatchObject({
			kind: 'month',
			month: {
				timelineId: 222222,
				previousTimelineId: 111111,
				events: [{ date: '2201.02.30', kind: 'colony', fields: ['Mars'] }],
				ticks: [{ date: '2201.02.29', stockpile: { energy: 4 } }]
			}
		});
	});

	it('files a colony’s changed jobs and pops (mod 0.9.0) with its day, live and in the month', () => {
		const add = assembler();
		const out = feed(
			add,
			`SDASH|3|2205.10.04|455928|tick|energy|4
			SDASH|2|2205.10.04|event|colony-jobs|Peshnab the Faithful|391|0|5701
			SDASH|2|2205.10.04|event|colony-jobs|Mars|0|12|300
			SDASH|3|2205.10.04|455928|tick-end
			SDASH|3|2205.10.05|455928|tick-end
			SDASH|3|2205.11.01|455928|energy|5|1
			SDASH|3|2205.11.01|455928|end`
		);
		const day = {
			'Peshnab the Faithful': { openJobs: 391, unemployed: 0, pops: 5701 },
			Mars: { openJobs: 0, unemployed: 12, pops: 300 }
		};
		expect(out[0]).toEqual({
			kind: 'tick',
			tick: { date: '2205.10.04', stockpile: { energy: 4 }, colonies: day }
		});
		// a day without changes has no colonies; neither is an event of the month
		expect(out[1]).toEqual({ kind: 'tick', tick: { date: '2205.10.05', stockpile: {} } });
		expect(out[2]).toMatchObject({ kind: 'month', month: { events: [] } });
		expect((out[2] as { month: Month }).month.ticks[0].colonies).toEqual(day);
	});

	it('marks the month after a multiplayer line (mod 0.11.0), and only that one', () => {
		const add = assembler();
		const out = feed(
			add,
			`SDASH|2|2201.03.01|event|multiplayer
			SDASH|3|2201.03.01|7|energy|5|1
			SDASH|3|2201.03.01|7|end
			SDASH|3|2201.04.01|7|energy|6|1
			SDASH|3|2201.04.01|7|end`
		);
		expect(out.map((o) => (o as { month: Month }).month.multiplayer)).toEqual([true, false]);
		expect((out[0] as { month: Month }).month.events).toEqual([]);
		expect(() => parseLine('SDASH|2|2201.03.01|event|multiplayer|1')).toThrow(/malformed/);
	});

	it('gives the research options of a day once its end line comes (mod 0.13.0)', () => {
		const add = assembler();
		const out = feed(
			add,
			`SDASH|3|2201.03.02|7|event|tech-option|tech_lasers_1
			SDASH|3|2201.03.02|7|event|tech-option|tech_space_mining_1
			SDASH|3|2201.03.02|7|event|tech-options-end
			SDASH|3|2201.04.02|7|event|tech-options-end
			SDASH|3|2201.05.01|7|energy|6|1
			SDASH|3|2201.05.01|7|end`
		);
		expect(out[0]).toEqual({
			kind: 'tech-options',
			date: '2201.03.02',
			techs: ['tech_lasers_1', 'tech_space_mining_1']
		});
		// none on offer is a list too; neither is an event of the month
		expect(out[1]).toEqual({ kind: 'tech-options', date: '2201.04.02', techs: [] });
		expect((out[2] as { month: Month }).month.events).toEqual([]);
		expect(() => parseLine('SDASH|3|2201.03.02|7|event|tech-option')).toThrow(/malformed/);
	});

	it('keeps no half list of research options over a load', () => {
		const add = assembler();
		const out = feed(
			add,
			`SDASH|3|2201.03.02|7|event|tech-option|tech_lasers_1
			SDASH|3|2201.03.02|8|load|0
			SDASH|3|2201.03.02|8|event|tech-option|tech_space_mining_1
			SDASH|3|2201.03.02|8|event|tech-options-end`
		);
		expect(out.at(-1)).toEqual({
			kind: 'tech-options',
			date: '2201.03.02',
			techs: ['tech_space_mining_1']
		});
	});

	it('drops what happened after the last month once a save is loaded: that future was left', () => {
		const add = assembler();
		const out = feed(
			add,
			`SDASH|2|2201.03.10|event|colony|Mars
			SDASH|2|2201.03.10|tick|energy|9
			SDASH|2|2201.03.10|tick-end
			SDASH|2|2201.03.15|energy|9|1
			SDASH|2|2201.02.20|load|111111
			SDASH|2|2201.03.01|energy|5|1
			SDASH|2|2201.03.01|end`
		);
		expect(out[1]).toEqual({ kind: 'load', date: '2201.02.20', id: 111111 });
		expect(out[2]).toMatchObject({
			kind: 'month',
			month: { events: [], ticks: [], stockpile: { energy: 5 } }
		});
	});
});

describe('monthFingerprint', () => {
	const m = (energy: number): Month => ({
		date: '2201.03.01',
		stockpile: { energy },
		balance: {},
		timelineId: null,
		previousTimelineId: null,
		events: [],
		ticks: [],
		multiplayer: false
	});
	it('differs between branches with different stockpiles at the same date', () => {
		expect(monthFingerprint(m(1))).not.toBe(monthFingerprint(m(2)));
		expect(monthFingerprint(m(1))).toBe(monthFingerprint(m(1)));
	});
});

describe('tailLog', () => {
	const until = async (cond: () => boolean) => {
		for (const end = Date.now() + 3000; !cond();) {
			if (Date.now() > end) throw new Error('timed out');
			await new Promise((r) => setTimeout(r, 20));
		}
	};

	it('skips what was there before, follows appends, and restarts after the game recreates the file', async () => {
		const file = join(mkdtempSync(join(tmpdir(), 'log-')), 'game.log');
		writeFileSync(
			file,
			`${prefix}SDASH|1|2200.01.01|energy|1|1\n${prefix}SDASH|1|2200.01.01|end\n`
		);
		const months: Month[] = [];
		const errors: unknown[] = [];
		const stop = await tailLog(file, {
			onMonth: (m) => months.push(m),
			onError: (e) => errors.push(e),
			intervalMs: 20
		});
		try {
			// a line split across two writes must still be read whole
			appendFileSync(file, `${prefix}SDASH|1|2200.02.01|ener`);
			await new Promise((r) => setTimeout(r, 60));
			appendFileSync(file, `gy|2|1\n${prefix}SDASH|1|2200.02.01|end\n`);
			await until(() => months.length === 1);
			expect(months[0]).toMatchObject({
				date: '2200.02.01',
				stockpile: { energy: 2 },
				balance: { energy: 1 }
			});

			writeFileSync(
				file,
				`${prefix}SDASH|1|2200.01.01|energy|7|1\n${prefix}SDASH|1|2200.01.01|end\n`
			);
			await until(() => months.length === 2);
			expect(months[1].stockpile).toEqual({ energy: 7 });
			expect(errors).toEqual([]);
		} finally {
			stop();
		}
	});

	it('reads on past a newer mod’s lines, reporting them instead of failing', async () => {
		const file = join(mkdtempSync(join(tmpdir(), 'log-')), 'game.log');
		writeFileSync(file, '');
		const months: Month[] = [];
		const unsupported: unknown[] = [];
		const errors: unknown[] = [];
		const stop = await tailLog(file, {
			onMonth: (m) => months.push(m),
			onUnsupported: (f) => unsupported.push(f),
			onError: (e) => errors.push(e),
			intervalMs: 20
		});
		try {
			appendFileSync(
				file,
				[
					'SDASH|9|2200.02.01|run|energy|5|1|whatever',
					'SDASH|9|2200.02.01|run|end',
					'SDASH|3|2200.02.01|77|energy|5|1',
					'SDASH|3|2200.02.01|77|end',
					''
				].join('\n')
			);
			await until(() => months.length === 1);
			expect(months[0].stockpile).toEqual({ energy: 5 });
			expect(unsupported).toEqual([
				{ kind: 'unsupported', format: 9, newer: true },
				{ kind: 'unsupported', format: 9, newer: true }
			]);
			expect(errors).toEqual([]);
		} finally {
			stop();
		}
	});
});
