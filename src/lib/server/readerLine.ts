// Which reading of a save is current when two release lines share one dashboard DB: `develop`
// (the current game) and `maint/<game X.Y>` (an older game, RELEASE.md § Maintenance release).
// A player who rolls the game back switches between them, and both open the same app folder.
//
// Each line numbers its `READER` on its own, so the numbers collide: maint/4.5's 79–85 are other
// readers than develop's 79–85 (the 0.1.35 backport renumbered them, 2026-11-29). So a reader
// key names its line, the game version the build is for: `4.6/89:<data DB stamp>`. And a reading
// by a newer line is kept by an older one: it holds every field the older reader knows (snapshot
// fields are only ever added), and re-reading it with the older reader would drop the rest until
// the newer line read it again. The newer line re-reads an older line's readings as usual.
import { READER } from './save.ts';

/** A build's line: the game version it is built for (`__GAME_TARGET__`, `v4.6.*` → `4.6`). */
export function lineOf(target: string): string {
	const m = /(\d+)\.(\d+)/.exec(target);
	if (!m) throw new Error(`no game version in ${JSON.stringify(target)}`);
	return `${m[1]}.${m[2]}`;
}

/** The reader as stored per save: its line, then the line's own `READER`. */
export const lineReader = (line: string, reader: string) => `${line}/${reader}`;

/** The line a stored reader key names; null for one from before lines (or a test's own). */
export const lineIn = (key: string): string | null => /^(\d+\.\d+)\//.exec(key)?.[1] ?? null;

/** Whether `a` is a later game line than `b` (`4.10` after `4.9`). */
export function laterLine(a: string, b: string): boolean {
	const [x, y] = [a, b].map((l) => l.split('.').map(Number));
	return x[0] !== y[0] ? x[0] > y[0] : x[1] > y[1];
}

/**
 * Whether a save read with `stored` (and unchanged since) needs no new reading by `mine`: the same
 * reader key, or one of a newer line. Without a line on either side, only the same key.
 */
export function isCurrentReading(stored: string, mine: string): boolean {
	if (stored === mine) return true;
	const [theirs, ours] = [lineIn(stored), lineIn(mine)];
	return theirs !== null && ours !== null && laterLine(theirs, ours);
}

/** This build's reader key (before its data DB stamp): its line and `READER`. */
export const LINE_READER = lineReader(lineOf(__GAME_TARGET__), READER);
