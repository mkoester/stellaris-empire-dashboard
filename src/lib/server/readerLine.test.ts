import { describe, expect, it } from 'vitest';
import { isCurrentReading, laterLine, lineIn, lineOf, lineReader } from './readerLine.ts';

describe('reader lines', () => {
	it('names a build’s line by the game version it is built for', () => {
		expect(lineOf('v4.6.*')).toBe('4.6');
		expect(lineOf('v4.5.*')).toBe('4.5');
		expect(lineOf('v4.10.2')).toBe('4.10');
		expect(() => lineOf('any')).toThrow();
		expect(lineReader('4.6', '89')).toBe('4.6/89');
		expect(lineIn('4.6/89:1764000000000:123')).toBe('4.6');
		expect(lineIn('89:1764000000000:123')).toBeNull();
	});

	it('orders lines numerically', () => {
		expect(laterLine('4.10', '4.9')).toBe(true);
		expect(laterLine('5.0', '4.9')).toBe(true);
		expect(laterLine('4.5', '4.6')).toBe(false);
		expect(laterLine('4.6', '4.6')).toBe(false);
	});

	it('keeps a reading of its own reader and data, and re-reads any other of its line', () => {
		expect(isCurrentReading('4.6/89:1:2', '4.6/89:1:2')).toBe(true);
		expect(isCurrentReading('4.6/88:1:2', '4.6/89:1:2')).toBe(false);
		expect(isCurrentReading('4.6/89:1:2', '4.6/89:3:2')).toBe(false); // other game data
	});

	it('keeps a newer line’s reading on an older line, even under the same number', () => {
		// maint/4.5's 85 is not develop's 85: the line tells them apart
		expect(isCurrentReading('4.6/85:1:2', '4.5/85:1:2')).toBe(true);
		expect(isCurrentReading('4.6/89:9:9', '4.5/85:1:2')).toBe(true);
		expect(isCurrentReading('4.5/85:1:2', '4.6/85:1:2')).toBe(false);
		expect(isCurrentReading('4.5/90:1:2', '4.6/89:1:2')).toBe(false);
	});

	it('re-reads what a build before lines read, on every line', () => {
		expect(isCurrentReading('89:1:2', '4.6/89:1:2')).toBe(false);
		expect(isCurrentReading('85:1:2', '4.5/85:1:2')).toBe(false);
		expect(isCurrentReading('r1', 'r1')).toBe(true); // tests' own keys: as before
		expect(isCurrentReading('r1', 'r2')).toBe(false);
	});
});
