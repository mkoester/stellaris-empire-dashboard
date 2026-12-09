import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInflateRaw } from 'node:zlib';
import { zipEntryData } from './zip.ts';

// Pdx-Unlimiter's save storage: a copy of every save it imported, often every monthly autosave
// of a campaign — history the game folder's 5 rotating autosaves no longer hold. Its layout
// (pdx_unlimiter `SavegameStorage.java`): `<storage>/<campaign uuid>/campaign.json` lists the
// entries (`uuid`, `date`, …), each `<storage>/<campaign uuid>/<entry uuid>/savegame.sav` the save
// as the game wrote it. `<storage>` is `<data dir>/savegames/stellaris`; the folder the dashboard
// is given (`pdxuDir`).

/** One stored save: `key` names it in `save_file`, `version` is its `mtime:size`. */
export type ArchiveSave = { key: string; file: string; date: string; version: string };
export type ArchiveCampaign = { uuid: string; saves: ArchiveSave[] };

/**
 * A Stellaris date as `YYYY.MM.DD`, zero-padded so that string order is date order, from however
 * Pdx-Unlimiter wrote it; null when it is no date.
 */
export function sortableDate(date: unknown): string | null {
	const m = typeof date === 'string' ? /^(\d+)\D(\d+)\D(\d+)$/.exec(date.trim()) : null;
	if (!m) return null;
	return `${m[1].padStart(4, '0')}.${m[2].padStart(2, '0')}.${m[3].padStart(2, '0')}`;
}

/** The entries a `campaign.json` lists, as `{ uuid, date }`; none when it does not parse. */
export function campaignEntries(json: string): { uuid: string; date: string }[] {
	let node: unknown;
	try {
		node = JSON.parse(json);
	} catch {
		return [];
	}
	const entries = (node as { entries?: unknown })?.entries;
	if (!Array.isArray(entries)) return [];
	return entries.flatMap((e: { uuid?: unknown; date?: unknown }) => {
		const date = sortableDate(e?.date);
		return typeof e?.uuid === 'string' && /^[\w-]+$/.test(e.uuid) && date
			? [{ uuid: e.uuid, date }]
			: [];
	});
}

/** Every campaign in the storage with its saves on disk, each campaign's newest first. */
export async function scanArchive(dir: string): Promise<ArchiveCampaign[]> {
	const out: ArchiveCampaign[] = [];
	for (const d of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
		if (!d.isDirectory()) continue;
		const json = await readFile(join(dir, d.name, 'campaign.json'), 'utf8').catch(() => null);
		if (json === null) continue;
		const saves: ArchiveSave[] = [];
		for (const e of campaignEntries(json)) {
			const file = join(dir, d.name, e.uuid, 'savegame.sav');
			const s = await stat(file).catch(() => null);
			if (s?.isFile())
				saves.push({
					key: `pdxu/${d.name}/${e.uuid}`,
					file,
					date: e.date,
					version: `${s.mtimeMs}:${s.size}`
				});
		}
		saves.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
		if (saves.length) out.push({ uuid: d.name, saves });
	}
	return out;
}

/**
 * A save's fingerprint (`tick:random_count`, as `toSnapshot` makes it) without parsing it: the
 * gamestate inflated as a stream and searched for the two top-level keys, the stream dropped
 * once both are found. ~170 ms for a late-game save against ~2 s for the parse (2026-12-06,
 * roamingcybergang 2264, `random_count` 5.5 million lines down). Null when `random_count` is
 * missing: the caller parses the save instead.
 */
export async function peekFingerprint(file: string): Promise<string | null> {
	const { data, method } = zipEntryData(await readFile(file), 'gamestate');
	const text = method === 0 ? Buffer.from(data).toString('latin1') : null;
	if (text !== null) return fingerprintIn(text);
	return new Promise((resolve, reject) => {
		const inflate = createInflateRaw();
		let tail = '\n';
		let tick: string | null = null;
		inflate.on('data', (chunk: Buffer) => {
			const s = tail + chunk.toString('latin1');
			tick ??= /\ntick=(\d+)\s/.exec(s)?.[1] ?? null;
			const count = /\nrandom_count=(\d+)\s/.exec(s)?.[1];
			if (count !== undefined) {
				inflate.destroy();
				resolve(`${Number(tick ?? 0)}:${Number(count)}`);
			}
			tail = s.slice(-64);
		});
		inflate.on('end', () => resolve(null));
		inflate.on('error', reject);
		inflate.end(data);
	});
}

function fingerprintIn(text: string): string | null {
	const s = `\n${text}`;
	const count = /\nrandom_count=(\d+)\s/.exec(s)?.[1];
	if (count === undefined) return null;
	return `${Number(/\ntick=(\d+)\s/.exec(s)?.[1] ?? 0)}:${Number(count)}`;
}
