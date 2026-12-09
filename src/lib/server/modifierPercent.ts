// The game's own "show as a %" flag per modifier (data DB `modifier_label.percent`: the
// `percentage` of common/scripted_modifiers; extractor of 2026-12-09). Absent where the game sets
// none (its engine modifiers) or the data DB predates the column: `formatModifierValue` then
// decides by the key's pattern. Copied in the planner (`src/lib/server/db/percent.ts`).

type Rows = <T>(sql: string) => T[];

/** modifier key → shown as a %, for the keys the game says it of. */
export function percentFlags(rows: Rows): Map<string, boolean> {
	const cols = rows<{ name: string }>('PRAGMA table_info(modifier_label)');
	if (!cols.some((c) => c.name === 'percent')) return new Map();
	return new Map(
		rows<{ modifier_key: string; percent: number }>(
			'SELECT modifier_key, percent FROM modifier_label WHERE percent IS NOT NULL'
		).map((r) => [r.modifier_key, r.percent === 1])
	);
}
