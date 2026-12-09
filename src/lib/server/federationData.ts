import { NO_FEDERATION_DATA, type FederationData, type PerkScope } from '#lib/federationData.ts';
import { pretty } from '#lib/format.ts';
import { parseTrigger } from '#lib/triggers.ts';
import { percentFlags } from './modifierPercent.ts';

type Rows = <T>(sql: string) => T[];

const hasTable = (rows: Rows, t: string) =>
	rows(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${t}'`).length > 0;
const columnsOf = (rows: Rows, t: string) =>
	new Set(rows<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name));
const json = <T>(v: string | null): T | null => (v ? (JSON.parse(v) as T) : null);

/**
 * Federation types, laws and perks (extractor 0.1.3), and how an AI weighs them and the
 * diplomatic actions (extractor 2026-11-29): what an older data DB lacks reads as unknown (null).
 */
export function federationData(rows: Rows): FederationData {
	if (!hasTable(rows, 'federation_law') || !hasTable(rows, 'federation_type'))
		return NO_FEDERATION_DATA;
	// a column an older data DB lacks is selected as NULL
	const col = (c: string, cols: Set<string>) => (cols.has(c) ? c : `NULL AS ${c}`);
	const lawCols = columnsOf(rows, 'federation_law');
	const typeCols = columnsOf(rows, 'federation_type');
	const out: FederationData = { types: {}, categories: {}, laws: {}, perks: {}, actions: {} };

	for (const r of rows<{
		key: string;
		name: string | null;
		allow_json: string | null;
		ai: string | null;
	}>(
		`SELECT key, name, allow_json, ${typeCols.has('ai_weight_json') ? 'ai_weight_json' : 'NULL'} AS ai
		   FROM federation_type ORDER BY sort_order`
	))
		out.types[r.key] = {
			name: r.name ?? r.key,
			allow: parseTrigger(r.allow_json),
			aiWeight: json(r.ai),
			levels: []
		};
	for (const r of rows<{
		type_key: string;
		level: number;
		experience: number | null;
		perk_key: string;
	}>(
		'SELECT type_key, level, experience, perk_key FROM federation_type_perk ORDER BY type_key, sort_order'
	)) {
		const levels = out.types[r.type_key]?.levels;
		if (!levels) continue;
		const at = levels.find((l) => l.level === r.level);
		if (at) at.perks.push(r.perk_key);
		else levels.push({ level: r.level, experience: r.experience, perks: [r.perk_key] });
	}
	for (const r of rows<{ key: string; name: string | null; effect: string | null }>(
		'SELECT key, name, effect FROM federation_perk ORDER BY sort_order'
	))
		out.perks[r.key] = { name: r.name ?? r.key, effect: r.effect, modifiers: [] };
	const pct = percentFlags(rows);
	if (hasTable(rows, 'federation_perk_modifier'))
		for (const r of rows<{
			perk_key: string;
			scope: PerkScope;
			modifier_key: string;
			modifier_value: number;
			potential_json: string | null;
			label: string | null;
			positive_is_good: number | null;
		}>(
			`SELECT m.perk_key, m.scope, m.modifier_key, m.modifier_value, m.potential_json, l.label, l.positive_is_good
			 FROM federation_perk_modifier m LEFT JOIN modifier_label l ON l.modifier_key = m.modifier_key
			 ORDER BY m.perk_key, m.sort_order`
		)) {
			const when = parseTrigger(r.potential_json);
			out.perks[r.perk_key]?.modifiers.push({
				key: r.modifier_key,
				value: r.modifier_value,
				label: r.label,
				positiveIsGood: (r.positive_is_good ?? 1) === 1,
				percent: pct.get(r.modifier_key) ?? null,
				scope: r.scope,
				...(when && { when })
			});
		}
	for (const r of rows<{ key: string; name: string | null }>(
		'SELECT key, name FROM federation_law_category ORDER BY sort_order'
	))
		// 4.6.1 names neither pact category: their key, readable
		out.categories[r.key] = {
			name: r.name || pretty(r.key.replace(/^law_category_/, '')),
			laws: []
		};
	for (const r of rows<{
		key: string;
		category_key: string;
		name: string | null;
		description: string | null;
		potential_json: string | null;
		allow_json: string | null;
		types_json: string | null;
		required_centralization: number | null;
		unlocks_centralization: number | null;
		cohesion_growth: number | null;
		enact_cohesion: number | null;
		ai_weight_json: string | null;
	}>(
		`SELECT key, category_key, name, description, potential_json, allow_json, types_json,
		        required_centralization, cohesion_growth,
		        ${col('unlocks_centralization', lawCols)}, ${col('enact_cohesion', lawCols)},
		        ${col('ai_weight_json', lawCols)}
		   FROM federation_law ORDER BY sort_order`
	)) {
		out.laws[r.key] = {
			name: r.name ?? r.key,
			description: r.description,
			category: r.category_key,
			potential: parseTrigger(r.potential_json),
			allow: parseTrigger(r.allow_json),
			types: json(r.types_json),
			requiredCentralization: r.required_centralization,
			unlocksCentralization: r.unlocks_centralization,
			cohesionGrowth: r.cohesion_growth,
			enactCohesion: r.enact_cohesion,
			aiWeight: json(r.ai_weight_json)
		};
		out.categories[r.category_key]?.laws.push(r.key);
	}
	for (const k of Object.keys(out.categories))
		if (!out.categories[k].laws.length) delete out.categories[k];

	if (hasTable(rows, 'diplomatic_action'))
		for (const r of rows<{
			key: string;
			ai_acceptance_base: number | null;
			requires_alliance_vote: number | null;
			requires_unanimous_vote: number | null;
			requires_actor_federation_leader: number | null;
			possible_json: string | null;
			ai_acceptance_json: string | null;
		}>(
			`SELECT key, ai_acceptance_base, requires_alliance_vote, requires_unanimous_vote,
			        requires_actor_federation_leader, possible_json, ai_acceptance_json
			   FROM diplomatic_action ORDER BY sort_order`
		)) {
			const flag = (v: number | null) => (v === null ? null : v === 1);
			out.actions[r.key] = {
				base: r.ai_acceptance_base,
				allianceVote: flag(r.requires_alliance_vote),
				unanimous: flag(r.requires_unanimous_vote),
				presidentOnly: flag(r.requires_actor_federation_leader),
				possible: parseTrigger(r.possible_json),
				aiAcceptance: json(r.ai_acceptance_json)
			};
		}
	return out;
}
