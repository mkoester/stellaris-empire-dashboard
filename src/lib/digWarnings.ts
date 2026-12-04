// Dig sites whose system costs something to enter, which the game says only on arrival: shown
// behind the dig-site spoiler switch (`digSiteSpoilers`), keyed by site type.
const WARNINGS: Record<string, string> = {
	// the hive fallen empire's home system (`fallen_hive_last_thought`), events bio.3000 and
	// bio.3005 (events/biogenesis_events.txt, 4.6); they fire only while all three fragments exist
	last_thought_site:
		'Entering its system angers the three hive fallen empire fragments. The first fleet in is warned and may leave. At a later entry (none for 180 days after the last demand) they demand that it gets out: leave, and the fleet flies home; refuse, and each fragment takes −200 opinion of us, and the Primal Mind guarding the system turns hostile.'
};

export const digWarning = (type: string): string | null => WARNINGS[type] ?? null;
