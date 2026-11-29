import { gameNote, type GameNote } from '#lib/gameNote.ts';
import { getDb } from './app.ts';

let memo: { key: string; version: string | null } | null = null;

/**
 * The game note (`#lib/gameNote.ts`) for `campaign`'s newest save, by the game version in its
 * `meta`: the install's version can read fine while the saves come from another game (a player's
 * Steam Cloud autosave of 2026-11-29 was 4.1.7). Kept per campaign and `head`: the layout asks on
 * every page, and a new save moves the head.
 */
export function saveWarning(campaign: string | null, head: number | null): GameNote | null {
	if (campaign === null) return null;
	const key = `${campaign}|${head}`;
	if (memo?.key !== key) {
		const row = getDb()
			.prepare(
				`SELECT json_extract(s.json, '$.gameVersion') AS v
				FROM node n JOIN snapshot s ON s.node_id = n.id
				WHERE n.campaign = ? AND n.kind = 'save' ORDER BY n.id DESC LIMIT 1`
			)
			.get(campaign) as { v: string | null } | undefined;
		memo = { key, version: row?.v ?? null };
	}
	return gameNote(memo.version, null, __GAME_TARGET__, 'save');
}
