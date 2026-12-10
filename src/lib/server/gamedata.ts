import { DatabaseSync } from 'node:sqlite';
import { attractionSources } from '#lib/ethicSources.ts';
import { VARIANT_SOURCES } from '#lib/costs.ts';
import { parseTrigger } from '#lib/triggers.ts';
import { federationData } from './federationData.ts';
import { conditionVariables, type OutcomeNode } from '#lib/outcomes.ts';
import type {
	ActionKind,
	AstralCost,
	CapEffect,
	ContractProject,
	ContractReward,
	ContractType,
	Costs,
	GameData,
	MegaStage,
	OutcomeFlag,
	Resources,
	Specialists,
	Specimen
} from '#lib/types.ts';
import { NO_SHIP_PARTS, type ShipParts } from '#lib/designStats.ts';
import {
	automationBuildingsOf,
	NO_JOB_AUTOMATION,
	type JobAutomation
} from '#lib/jobAutomation.ts';
import type { StarbasePart } from '#lib/starbasePlanner.ts';
import { levelSlots } from '#lib/starbases.ts';
import { percentFlags } from './modifierPercent.ts';

// Names and base costs from stellaris-data-extraction's SQLite (STELLARIS_DATA_DB), read once at
// start. It must match the game version being played — regenerate it after a game update.

/** The game version the data DB was extracted from (`Cygnus v4.5.3 (7793)`), null if it has none. */
export function loadDataVersion(file: string): string | null {
	const db = new DatabaseSync(file, { readOnly: true });
	try {
		const row = db.prepare("SELECT value FROM meta WHERE key = 'game_version'").get() as
			{ value: string } | undefined;
		return row?.value ?? null;
	} catch {
		return null; // no meta table
	} finally {
		db.close();
	}
}

/** The mods the data DB was extracted with (`meta.mods`, names from their `descriptor.mod`); [] for
 * the game's own data, null for a DB from an extractor without mod support. */
export function loadDataMods(file: string): string[] | null {
	const db = new DatabaseSync(file, { readOnly: true });
	try {
		const row = db.prepare("SELECT value FROM meta WHERE key = 'mods'").get() as
			{ value: string } | undefined;
		if (!row) return [];
		const mods = JSON.parse(row.value) as { name?: unknown }[];
		return mods.map((m) => String(m.name ?? ''));
	} catch {
		return null; // no meta table, or unreadable
	} finally {
		db.close();
	}
}

// the leader limits' modifiers: per class, and `leader` for every class
const LEADER_CAP = `modifier_key IN ('country_official_cap_add', 'country_scientist_cap_add',
	'country_commander_cap_add', 'country_leader_cap_add')`;
// … and the recruitment cost's
const LEADER_COST = `modifier_key IN ('leaders_cost_mult', 'leader_officials_cost_mult',
	'leader_scientists_cost_mult', 'leader_commanders_cost_mult')`;

export function loadGameData(file: string): GameData {
	const db = new DatabaseSync(file, { readOnly: true });
	try {
		const rows = <T>(sql: string) => db.prepare(sql).all() as T[];
		// a table's columns: what an older data DB lacks reads as unknown
		const columnsOf = (table: string) =>
			new Set(rows<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name));
		// what an empire may hold that has modifiers `where` picks, as source (`tradition:<key>` —
		// perks, edicts, policies too —, `civic:` — authorities too —, `origin:`, `tech:`,
		// `modifier:`) → `group(modifier key)` → their sum
		const bySource = (where: string, group: (key: string) => string) =>
			rows<{ owner: string; key: string; value: number }>(
				`SELECT 'tradition:' || owner_key AS owner, modifier_key AS key, modifier_value AS value
				   FROM tradition_modifier WHERE potential_json IS NULL AND ${where}
				 UNION ALL SELECT 'civic:' || civic_key, modifier_key, modifier_value FROM civic_modifier WHERE ${where}
				 UNION ALL SELECT 'civic:' || authority_key, modifier_key, modifier_value FROM authority_modifier WHERE ${where}
				 UNION ALL SELECT 'origin:' || origin_key, modifier_key, modifier_value FROM origin_modifier WHERE ${where}
				 UNION ALL SELECT 'tech:' || tech_key, modifier_key, modifier_value FROM technology_modifier WHERE ${where}
				 UNION ALL SELECT 'modifier:' || static_key, modifier_key, modifier_value FROM static_modifier_modifier WHERE ${where}`
			).reduce<Record<string, Record<string, number>>>((out, r) => {
				const g = group(r.key);
				(out[r.owner] ??= {})[g] = (out[r.owner][g] ?? 0) + r.value;
				return out;
			}, {});
		// the extractor of 2026-12-09 adds an active accord's text, cost and cooldowns, and each
		// calling tier's counter text: an older data DB reads them as unknown
		const pct = percentFlags(rows);
		const accordCols = columnsOf('patron_accord');
		const accords = rows<{
			patron_key: string;
			kind: string;
			key: string;
			name: string | null;
			description: string | null;
			cost_json: string | null;
			cooldown: number | null;
			first_cooldown: number | null;
		}>(
			`SELECT patron_key, kind, key, name, ${
				accordCols.has('description')
					? 'description, cost_json, cooldown, first_cooldown'
					: 'NULL AS description, NULL AS cost_json, NULL AS cooldown, NULL AS first_cooldown'
			} FROM patron_accord ORDER BY sort_order`
		);
		const accordMods = rows<{
			accord_key: string;
			modifier_key: string;
			modifier_value: number;
			label: string | null;
			positive_is_good: number | null;
		}>(
			`SELECT a.accord_key, a.modifier_key, a.modifier_value, l.label, l.positive_is_good
			 FROM patron_accord_modifier a LEFT JOIN modifier_label l ON l.modifier_key = a.modifier_key
			 ORDER BY a.accord_key, a.sort_order`
		);
		const tierCols = columnsOf('calling_tier');
		const tiers = rows<{
			calling_key: string;
			tier: number;
			attunement: number | null;
			requirement: string | null;
		}>(
			`SELECT calling_key, tier, attunement, ${
				tierCols.has('requirement') ? 'COALESCE(requirement, trigger_desc)' : 'trigger_desc'
			} AS requirement FROM calling_tier`
		);
		return {
			techs: Object.fromEntries(
				rows<{
					key: string;
					label: string | null;
					cost: number | null;
					area: string;
					tier: number | null;
					category: string | null;
					rare: number | null;
				}>(
					`SELECT t.key, t.label, t.cost, t.area, t.tier, t.category, r.is_rare AS rare
					 FROM technology t LEFT JOIN technology_requirement r ON r.tech_key = t.key`
				).map((r) => [
					r.key,
					{
						name: r.label ?? r.key,
						cost: r.cost,
						area: r.area,
						tier: r.tier,
						category: r.category,
						rare: r.rare === 1
					}
				])
			),
			// repeatable techs are not in `technology`: their names, and the cap (-1 none)
			repeatables: Object.fromEntries(
				rows<{ key: string; label: string | null; area: string; levels: number | null }>(
					'SELECT key, label, area, levels FROM tech_repeatable'
				).map((r) => [r.key, { name: r.label ?? r.key, area: r.area, levels: r.levels }])
			),
			agendas: Object.fromEntries(
				rows<{
					key: string;
					name: string | null;
					cost: number | null;
					unlocked_by_json: string | null;
					potential_json: string | null;
					allow_json: string | null;
					finish_days: number | null;
					cooldown_days: number | null;
				}>(
					'SELECT key, name, cost, unlocked_by_json, potential_json, allow_json, finish_days, cooldown_days FROM council_agenda ORDER BY sort_order'
				).map((r) => [
					r.key,
					{
						name: r.name ?? r.key,
						cost: r.cost,
						unlockedBy: jsonList(r.unlocked_by_json),
						finishDays: r.finish_days,
						cooldownDays: r.cooldown_days,
						potential: parseTrigger(r.potential_json),
						allow: parseTrigger(r.allow_json)
					}
				])
			),
			jobs: Object.fromEntries(
				rows<{
					key: string;
					name: string | null;
					category: string | null;
					budget_source: string | null;
				}>('SELECT key, name, category, budget_source FROM job').map((r) => [
					r.key,
					{ name: r.name ?? r.key, category: r.category, budgetSource: r.budget_source }
				])
			),
			edicts: Object.fromEntries(
				rows<{
					key: string;
					name: string | null;
					category: string | null;
					length: number | null;
					cost_json: string | null;
					potential_json: string | null;
					unlocked_by_json: string | null;
					prerequisites_json: string | null;
				}>(
					'SELECT key, name, category, length, cost_json, potential_json, unlocked_by_json, prerequisites_json FROM edict ORDER BY sort_order'
				).map((r) => [
					r.key,
					{
						name: r.name ?? r.key,
						category: r.category,
						length: r.length,
						cost: r.cost_json ? JSON.parse(r.cost_json) : {},
						potential: parseTrigger(r.potential_json),
						unlockedBy: jsonList(r.unlocked_by_json),
						prerequisites: jsonList(r.prerequisites_json)
					}
				])
			),
			policies: policies(
				rows('SELECT key, name, category FROM policy ORDER BY sort_order'),
				rows(
					'SELECT key, policy_key, name, potential_json, valid_json FROM policy_option ORDER BY sort_order'
				)
			),
			factionTypes: factionTypes(
				rows(
					'SELECT key, name, description, guiding_ethic FROM pop_faction_type ORDER BY sort_order'
				),
				rows(
					'SELECT faction_key, title, unfulfilled_title, description, fulfilled_effect, unfulfilled_effect, potential_json, trigger_json FROM faction_demand ORDER BY faction_key, sort_order'
				)
			),
			traits: Object.fromEntries(
				rows<{ key: string; cost: number | null }>('SELECT key, cost FROM trait').map((r) => [
					r.key,
					{ cost: r.cost }
				])
			),
			speciesClasses: Object.fromEntries(
				rows<{ key: string; label: string | null; archetype: string | null }>(
					'SELECT key, label, archetype FROM species_class'
				).map((r) => [r.key, { name: r.label ?? r.key, archetype: r.archetype }])
			),
			archetypes: Object.fromEntries(
				rows<{ key: string; trait_points: number | null; max_traits: number | null }>(
					'SELECT key, trait_points, max_traits FROM species_archetype'
				).map((r) => [r.key, { points: r.trait_points ?? 0, maxTraits: r.max_traits ?? 0 }])
			),
			// `artificial` (extractor 2026-11-18; an older data DB: the climate `artificial`, which
			// misses the crystal habitat and the warden guardian)
			planetClasses: (() => {
				const hasArtificial = columnsOf('planet_class').has('artificial');
				return Object.fromEntries(
					rows<{
						key: string;
						name: string | null;
						colonizable: number;
						ideal: number;
						is_standard: number;
						climate: string | null;
						artificial: number | null;
					}>(
						`SELECT key, name, colonizable, ideal, is_standard, climate, ${hasArtificial ? 'artificial' : 'NULL AS artificial'} FROM planet_class`
					).map((r) => [
						r.key,
						{
							name: r.name ?? r.key,
							colonizable: r.colonizable === 1,
							ideal: r.ideal === 1,
							standard: r.is_standard === 1,
							climate: r.climate,
							artificial: r.artificial === null ? r.climate === 'artificial' : r.artificial === 1
						}
					])
				);
			})(),
			// Blockers are named "Blocker Sprawling Slums" in the data; the game shows "Sprawling Slums".
			names: Object.fromEntries(
				rows<{ key: string; name: string }>(
					`SELECT key, name FROM building WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM deposit WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM district WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM zone WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM starbase_part WHERE name IS NOT NULL`
				).map((r) => [r.key, r.name.replace(/^Blocker /, '')])
			),
			// the border colour of each district's grid-box icon; districts without one are left out
			districtColors: Object.fromEntries(
				rows<{ key: string; color: string }>(
					'SELECT key, color FROM district WHERE color IS NOT NULL'
				).map((r) => [r.key, r.color])
			),
			habitability: {
				traits: rows<{ trait: string; key: string; value: number }>(
					`SELECT trait_key AS trait, modifier_key AS key, modifier_value AS value FROM trait_modifier
					 WHERE modifier_key LIKE 'pc_%_habitability'
					   OR modifier_key IN ('pop_environment_tolerance', 'habitability_floor_add')`
				).reduce<Record<string, Record<string, number>>>(
					(acc, r) => ({ ...acc, [r.trait]: { ...acc[r.trait], [r.key]: r.value } }),
					{}
				),
				planet: Object.fromEntries(
					rows<{ owner: string; value: number }>(
						`SELECT 'modifier:' || static_key AS owner, modifier_value AS value FROM static_modifier_modifier
						 WHERE modifier_key = 'pop_environment_tolerance'
						 UNION ALL SELECT 'deposit:' || deposit_key, modifier_value FROM deposit_modifier
						 WHERE modifier_key = 'pop_environment_tolerance'`
					).map((r) => [r.owner, r.value])
				)
			},
			habitatEffects: rows<{ owner: string; key: string; value: number }>(
				'SELECT deposit_key AS owner, modifier_key AS key, modifier_value AS value FROM deposit_habitat_modifier'
			).reduce<Record<string, Record<string, number>>>(
				(acc, r) => ({ ...acc, [r.owner]: { ...acc[r.owner], [r.key]: r.value } }),
				{}
			),
			// hidden terms (protectorate, loyalty, …) are not on the game's agreements screen: unnamed
			diploNames: Object.fromEntries(
				rows<{ key: string; name: string }>(
					`SELECT key, name FROM resolution WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM resolution_category WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM agreement_term WHERE name IS NOT NULL AND hidden = 0
					 UNION ALL SELECT key, name FROM agreement_term_value WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM agreement_preset WHERE name IS NOT NULL`
				).map((r) => [r.key, r.name])
			),
			specialists: specialists(rows),
			specimens: specimens(rows),
			...astralData(rows),
			...ideologyData(rows),
			federations: federationData(rows),
			ambitionPaths: ambitionPaths(rows),
			resolutions: Object.fromEntries(
				rows<{
					key: string;
					category_key: string | null;
					level: number | null;
					target: number;
					influence_cost: number | null;
					repeal: number;
					potential_json: string | null;
					allow_json: string | null;
					valid_target_json: string | null;
					ai_weight_json: string | null;
				}>(
					`SELECT key, category_key, level, target, influence_cost, repeal, potential_json,
					        allow_json, valid_target_json, ai_weight_json FROM resolution
					 WHERE category_key IS NOT NULL ORDER BY sort_order`
				).map((r) => [
					r.key,
					{
						category: r.category_key,
						level: r.level,
						target: r.target === 1,
						cost: r.influence_cost,
						repeal: r.repeal === 1,
						potential: parseTrigger(r.potential_json),
						allow: parseTrigger(r.allow_json),
						validTarget: parseTrigger(r.valid_target_json),
						aiWeight: r.ai_weight_json ? JSON.parse(r.ai_weight_json) : null
					}
				])
			),
			// what makes proposing cheaper: traditions (Gravitas) and modifiers (Pioneer Politics)
			resolutionCostMult: Object.fromEntries(
				rows<{ owner: string; value: number }>(
					`SELECT 'tradition:' || owner_key AS owner, modifier_value AS value FROM tradition_modifier
					   WHERE modifier_key = 'resolutions_cost_mult' AND potential_json IS NULL
					 UNION ALL SELECT 'modifier:' || static_key, modifier_value FROM static_modifier_modifier
					   WHERE modifier_key = 'resolutions_cost_mult'`
				).map((r) => [r.owner, r.value])
			),
			resolutionGroups: Object.fromEntries(
				rows<{ key: string; group_key: string }>(
					'SELECT key, group_key FROM resolution_category WHERE group_key IS NOT NULL'
				).map((r) => [r.key, r.group_key])
			),
			resolutionCategories: Object.fromEntries(
				rows<{ key: string; category: string }>(
					'SELECT key, category_key AS category FROM resolution WHERE category_key IS NOT NULL'
				).map((r) => [r.key, r.category])
			),
			shroud: {
				patrons: Object.fromEntries(
					rows<{
						key: string;
						name: string | null;
						category: string | null;
						color: string | null;
						covenant: string | null;
						covenant_desc: string | null;
					}>('SELECT key, name, category, color, covenant, covenant_desc FROM patron').map((p) => [
						p.key,
						{
							name: p.name ?? p.key,
							category: p.category,
							// minor patrons are black in the game files
							color: p.color === '#000000' ? null : p.color,
							covenant: p.covenant,
							covenantDesc: p.covenant_desc,
							accords: accords
								.filter((a) => a.patron_key === p.key)
								.map((a) => ({
									kind: a.kind,
									name: a.name ?? a.key,
									description: a.description,
									cost: a.cost_json ? (JSON.parse(a.cost_json) as Record<string, number>) : {},
									cooldown: a.cooldown,
									firstCooldown: a.first_cooldown,
									// passive accords are keyed by their name in both tables
									modifiers: accordMods
										.filter((m) => m.accord_key === a.key)
										.map((m) => ({
											key: m.modifier_key,
											value: m.modifier_value,
											label: m.label,
											positiveIsGood: (m.positive_is_good ?? 1) === 1,
											percent: pct.get(m.modifier_key) ?? null
										}))
								}))
						}
					])
				),
				callings: Object.fromEntries(
					rows<{ key: string; name: string | null }>('SELECT key, name FROM calling').map((c) => [
						c.key,
						{
							name: c.name ?? c.key,
							tiers: Object.fromEntries(
								tiers.filter((t) => t.calling_key === c.key).map((t) => [t.tier, t.attunement])
							),
							requirements: Object.fromEntries(
								tiers.filter((t) => t.calling_key === c.key).map((t) => [t.tier, t.requirement])
							)
						}
					])
				),
				deeds: Object.fromEntries(
					rows<{
						key: string;
						name: string | null;
						description: string | null;
						requirement: string | null;
						attunement: number | null;
					}>(
						`SELECT key, name, description, ${
							columnsOf('deed').has('requirement') ? 'requirement' : 'NULL AS requirement'
						}, attunement FROM deed`
					).map((d) => [
						d.key,
						{
							name: d.name ?? d.key,
							description: d.description,
							requirement: d.requirement,
							attunement: d.attunement ?? 0
						}
					])
				)
			},
			identityNames: Object.fromEntries(
				rows<{ key: string; name: string }>(
					`SELECT key, name FROM civic WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM origin WHERE name IS NOT NULL
					 UNION ALL SELECT key, name FROM authority WHERE name IS NOT NULL
					 UNION ALL SELECT key, label FROM ethic WHERE label IS NOT NULL
					 UNION ALL SELECT key, name FROM government_type WHERE name IS NOT NULL` +
						// a relic, for an outcome's `has_relic` (extractor 0.1.29; older: precursors' only)
						(rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'relic'").length
							? ' UNION ALL SELECT key, name FROM relic WHERE name IS NOT NULL'
							: ' UNION ALL SELECT relic_key, name FROM precursor_relic WHERE name IS NOT NULL')
				).map((r) => [r.key, r.name])
			),
			dlcs: rows<{
				name: string;
				dlc_key: string | null;
				category: string | null;
				release_date: string | null;
				affects_gameplay: number;
				host_checks: number;
			}>(
				'SELECT name, dlc_key, category, release_date, affects_gameplay, host_checks FROM dlc ORDER BY dlc_key'
			).map((r) => ({
				name: r.name,
				key: r.dlc_key ?? '',
				category: r.category,
				releaseDate: r.release_date,
				gameplay: r.affects_gameplay === 1,
				baseGame: r.affects_gameplay === 1 && r.host_checks === 0
			})),
			// what each situation stage does, by situation and stage index (extractor 2026-11-05;
			// an older data DB has none)
			// each job's output and upkeep per 100 workforce (`job_resource`), the base its bonuses scale
			jobResources: rows<{ job_key: string; kind: string; resource: string; amount: number }>(
				"SELECT job_key, kind, resource, amount FROM job_resource WHERE kind IN ('produces', 'upkeep')"
			).reduce<Record<string, { produces: Resources; upkeep: Resources }>>((out, r) => {
				const j = (out[r.job_key] ??= { produces: {}, upkeep: {} });
				j[r.kind as 'produces' | 'upkeep'][r.resource] = r.amount;
				return out;
			}, {}),
			// economic category → its parent (extractor 2026-11-05; an older data DB has none)
			categoryParents: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'economic_category'"
			).length
				? Object.fromEntries(
						rows<{ key: string; parent: string | null }>(
							'SELECT key, parent FROM economic_category'
						).map((r) => [r.key, r.parent])
					)
				: {},
			eventChains: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'event_chain'"
			).length
				? eventChainsOf(rows('SELECT key, title, category, counters_json FROM event_chain'))
				: {},
			situationStageModifiers: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'situation_stage_modifier'"
			).length
				? rows<{
						situation_key: string;
						idx: number;
						modifier_key: string;
						modifier_value: number;
					}>(
						`SELECT m.situation_key, s.sort_order AS idx, m.modifier_key, m.modifier_value
						 FROM situation_stage_modifier m JOIN situation_stage s
						   ON s.situation_key = m.situation_key AND s.key = m.stage_key
						 ORDER BY m.situation_key, s.sort_order, m.sort_order`
					).reduce<Record<string, Record<number, { key: string; value: number }[]>>>((out, r) => {
						((out[r.situation_key] ??= {})[r.idx] ??= []).push({
							key: r.modifier_key,
							value: r.modifier_value
						});
						return out;
					}, {})
				: {},
			// what stops each situation (data DBs since 2026-11-27; none before)
			situationBlocks: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'situation_block'"
			).length
				? rows<{ situation_key: string; text: string | null; trigger_json: string }>(
						'SELECT situation_key, text, trigger_json FROM situation_block ORDER BY situation_key, sort_order'
					).reduce<NonNullable<GameData['situationBlocks']>>((out, r) => {
						const when = parseTrigger(r.trigger_json);
						if (when) (out[r.situation_key] ??= []).push({ text: r.text, when });
						return out;
					}, {})
				: {},
			situationTypes: situationTypes(
				rows(
					columnsOf('situation').has('permanent')
						? 'SELECT key, name, category, permanent FROM situation'
						: 'SELECT key, name, category, 0 AS permanent FROM situation'
				),
				rows('SELECT situation_key, key, name FROM situation_approach ORDER BY sort_order'),
				rows('SELECT situation_key, key, name FROM situation_stage ORDER BY sort_order')
			),
			projects: Object.fromEntries(
				rows<{
					key: string;
					name: string | null;
					days: number | null;
					cost: number | null;
					department: string | null;
					outcomes_json: string | null;
				}>(
					// cost: data DBs since 2026-11-17
					`SELECT key, name, days, ${
						rows<{ name: string }>('PRAGMA table_info(special_project)').some(
							(c) => c.name === 'cost'
						)
							? 'cost'
							: 'NULL AS cost'
					}, department, outcomes_json FROM special_project`
				).map((r) => [
					r.key,
					{
						name: r.name ?? r.key,
						days: r.days,
						cost: r.cost || null, // 0: a ship's project
						department: r.department,
						outcomes: jsonList(r.outcomes_json)
					}
				])
			),
			actionTimers: actionTimers(
				rows(
					'SELECT timer_kind, timer_key, action_kind, action_key, action_name, role FROM action_timer ORDER BY action_kind, action_key'
				)
			),
			anomalyCategories: Object.fromEntries(
				rows<{
					key: string;
					name: string | null;
					level: number | null;
					outcomes_json: string | null;
				}>('SELECT key, name, level, outcomes_json FROM anomaly_category').map((r) => [
					r.key,
					{ name: r.name ?? r.key, level: r.level, outcomes: jsonList(r.outcomes_json) }
				])
			),
			// an older data DB may lack both tables: outcomes as event titles, dig sites by key then
			...(() => {
				const has = (t: string) =>
					rows(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${t}'`).length > 0;
				const trees: GameData['outcomeTrees'] = {
					anomaly: {},
					project: {},
					dig_site: {},
					event: {}
				};
				const flags: GameData['outcomeFlags'] = { anomaly: {}, project: {}, dig_site: {} };
				// flags_json since the data DB of 2026-11-17: a player's zip may bundle an older one
				const withFlags =
					has('outcome') &&
					rows<{ name: string }>('PRAGMA table_info(outcome)').some((c) => c.name === 'flags_json');
				if (has('outcome'))
					for (const r of rows<{
						kind: string;
						key: string;
						tree_json: string;
						flags_json: string | null;
					}>(
						`SELECT kind, key, tree_json, ${withFlags ? 'flags_json' : 'NULL AS flags_json'} FROM outcome`
					))
						if (r.kind === 'anomaly' || r.kind === 'project' || r.kind === 'dig_site') {
							trees[r.kind][r.key] = JSON.parse(r.tree_json) as OutcomeNode[];
							if (r.flags_json) flags[r.kind][r.key] = JSON.parse(r.flags_json) as OutcomeFlag[];
						} else if (r.kind === 'event')
							// every choice event (data DBs since 2026-11-29): for the save's open one
							trees.event[r.key] = JSON.parse(r.tree_json) as OutcomeNode[];
				return {
					outcomeTrees: trees,
					conditionVariables: conditionVariables(
						Object.values(trees).flatMap((byKey) => Object.values(byKey))
					),
					outcomeFlags: flags,
					digSiteTypes: has('dig_site')
						? Object.fromEntries(
								rows<{ key: string; name: string | null; stages: number }>(
									'SELECT key, name, stages FROM dig_site'
								).map((r) => [r.key, { name: r.name ?? r.key, stages: r.stages }])
							)
						: {}
				};
			})(),
			focus: {
				categories: Object.fromEntries(
					rows<{ key: string; name: string | null }>('SELECT key, name FROM focus_category').map(
						(r) => [r.key, r.name ?? r.key]
					)
				),
				cards: Object.fromEntries(
					rows<{
						key: string;
						category: string | null;
						tier: number | null;
						name: string | null;
						hint: string | null;
						requirement: string | null;
						progress_json: string | null;
					}>(
						'SELECT key, category, tier, name, hint, requirement, progress_json FROM focus_card'
					).map(({ progress_json, ...r }) => [
						r.key,
						{ ...r, name: r.name ?? r.key, gives: jsonList(progress_json) }
					])
				),
				rewards: Object.fromEntries(
					rows<{
						key: string;
						category: string | null;
						cost: number | null;
						options_json: string | null;
					}>('SELECT key, category, cost, options_json FROM focus_reward').map((r) => [
						r.key,
						{ category: r.category, cost: r.cost, options: jsonList(r.options_json) }
					])
				)
			},
			speciesRights: speciesRights(
				rows(
					'SELECT key, kind, name, is_slavery, is_purge, potential_json, allow_json FROM species_right ORDER BY kind_order, sort_order'
				)
			),
			scriptedTriggers: Object.fromEntries(
				rows<{ key: string; trigger_json: string | null }>(
					'SELECT key, trigger_json FROM scripted_trigger'
				).map((r) => [r.key, parseTrigger(r.trigger_json)])
			),
			entryEvents: rows<{
				event_id: string;
				title: string | null;
				description: string | null;
				star_flags_json: string;
				any_star_flags_json: string | null;
				not_star_flags_json: string | null;
				once_flag: string | null;
			}>(
				`SELECT event_id, title, description, star_flags_json, any_star_flags_json,
				        not_star_flags_json, once_flag
				 FROM system_entry_event ORDER BY sort_order`
			).map((r) => ({
				id: r.event_id,
				title: r.title ?? r.event_id,
				description: r.description,
				flags: JSON.parse(r.star_flags_json) as string[],
				anyFlags: r.any_star_flags_json ? (JSON.parse(r.any_star_flags_json) as string[]) : [],
				notFlags: r.not_star_flags_json ? (JSON.parse(r.not_star_flags_json) as string[]) : [],
				onceFlag: r.once_flag
			})),
			prescriptedNames: Object.fromEntries(
				rows<{ key: string; text: string }>('SELECT key, text FROM prescripted_name').map((r) => [
					r.key,
					r.text
				])
			),
			councilorSkill: Object.fromEntries(
				rows<{ owner: string; value: number }>(
					`SELECT 'tradition:' || owner_key AS owner, modifier_value AS value FROM tradition_modifier
					   WHERE modifier_key = 'councilor_skill_add' AND potential_json IS NULL
					 UNION ALL SELECT 'civic:' || civic_key, modifier_value FROM civic_modifier
					   WHERE modifier_key = 'councilor_skill_add'
					 UNION ALL SELECT 'modifier:' || static_key, modifier_value FROM static_modifier_modifier
					   WHERE modifier_key = 'councilor_skill_add'
					 UNION ALL SELECT 'authority:' || authority_key, modifier_value FROM authority_modifier
					   WHERE modifier_key = 'councilor_skill_add'`
				).map((r) => [r.owner, r.value])
			),
			// the Edict Fund's modifiers by source (#lib/edictFund.ts' estimate without the mod)
			edictFund: bySource(
				"modifier_key IN ('country_edict_fund_add', 'country_edict_fund_mult')",
				(k) => (k.endsWith('_mult') ? 'mult' : 'add')
			),
			leaderCap: bySource(LEADER_CAP, (k) => k.replace(/^country_(\w+)_cap_add$/, '$1')),
			// `leaders_cost_mult` (every class: `leader`), `leader_<class>s_cost_mult`
			leaderCost: bySource(LEADER_COST, (k) =>
				k === 'leaders_cost_mult' ? 'leader' : k.replace(/^leader_(\w+)s_cost_mult$/, '$1')
			),
			depositCategories: Object.fromEntries(
				rows<{ key: string; category: string }>(
					'SELECT key, category FROM deposit WHERE category IS NOT NULL'
				).map((r) => [r.key, r.category])
			),
			councilPositions: Object.fromEntries(
				rows<{
					key: string;
					name: string | null;
					civic_key: string | null;
					leader_classes: string | null;
					possible_json: string | null;
				}>(
					'SELECT key, name, civic_key, leader_classes, possible_json FROM council_position ORDER BY sort_order'
				).map((r) => [
					r.key,
					{
						name: r.name ?? r.key,
						civic: r.civic_key,
						classes: r.leader_classes ? r.leader_classes.split(',') : [],
						possible: parseTrigger(r.possible_json)
					}
				])
			),
			capEffects: capEffects(
				rows<{ owner: string; key: string; value: number }>(
					`SELECT 'deposit:' || deposit_key AS owner, modifier_key AS key, modifier_value AS value FROM deposit_modifier
					 UNION ALL SELECT 'modifier:' || static_key, modifier_key, modifier_value FROM static_modifier_modifier
					 UNION ALL SELECT 'building:' || building_key, modifier_key, value FROM building_modifier
					   WHERE scope = 'planet' AND condition IS NULL
					 UNION ALL SELECT 'civic:' || civic_key, modifier_key, modifier_value FROM civic_modifier
					 UNION ALL SELECT 'origin:' || origin_key, modifier_key, modifier_value FROM origin_modifier
					 UNION ALL SELECT 'tradition:' || owner_key, modifier_key, modifier_value FROM tradition_modifier
					   WHERE potential_json IS NULL`
				)
			),
			blockerInfo: blockerInfo(
				rows<{
					key: string;
					category: string | null;
					clear_time: number | null;
					prerequisites: string | null;
				}>('SELECT key, category, clear_time, prerequisites FROM deposit WHERE is_blocker = 1'),
				rows<{ key: string; resource: string; amount: number }>(
					`SELECT deposit_key AS key, resource, amount FROM deposit_resource WHERE kind = 'cost'`
				)
			),
			blockers: rows<{ key: string }>('SELECT key FROM deposit WHERE is_blocker = 1').map(
				(r) => r.key
			),
			traditionTrees: traditionTrees(
				(() => {
					const columns = new Set(
						rows<{ name: string }>('PRAGMA table_info(tradition_category)').map((c) => c.name)
					);
					return rows<{
						key: string;
						name: string | null;
						color: string | null;
						potential_json: string | null;
					}>(
						`SELECT key, name, ${columns.has('color') ? 'color' : 'NULL AS color'}, ${columns.has('potential_json') ? 'potential_json' : 'NULL AS potential_json'} FROM tradition_category`
					);
				})(),
				(() => {
					const columns = new Set(
						rows<{ name: string }>('PRAGMA table_info(tradition)').map((c) => c.name)
					);
					return rows<{
						key: string;
						name: string | null;
						category_key: string;
						role: string;
						possible_json: string | null;
					}>(
						`SELECT key, name, category_key, role, ${columns.has('possible_json') ? 'possible_json' : 'NULL AS possible_json'} FROM tradition ORDER BY sort_order`
					);
				})()
			),
			traditionPrereqs: rows<{ tradition_key: string; requires_key: string }>(
				'SELECT tradition_key, requires_key FROM tradition_prereq ORDER BY tradition_key, requires_key'
			).reduce<Record<string, string[]>>((out, r) => {
				(out[r.tradition_key] ??= []).push(r.requires_key);
				return out;
			}, {}),
			perkTrees: perkTrees(
				rows<{ category_key: string; possible_json: string | null }>(
					"SELECT category_key, possible_json FROM tradition WHERE role = 'adopt'"
				)
			),
			// since extractor 2026-10-31; an older data DB has no such table (unknown then)
			shipKinds: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'graphical_culture'"
			).length
				? Object.fromEntries(
						rows<{ key: string; ship_kinds_json: string }>(
							'SELECT key, ship_kinds_json FROM graphical_culture'
						).map((r) => [r.key, jsonList(r.ship_kinds_json)])
					)
				: {},
			perkRules: Object.fromEntries(
				rows<{ key: string; potential_json: string | null; possible_json: string | null }>(
					'SELECT key, potential_json, possible_json FROM ascension_perk'
				).map((r) => [
					r.key,
					{ potential: parseTrigger(r.potential_json), possible: parseTrigger(r.possible_json) }
				])
			),
			// tradition swaps (#lib/swaps.ts), per owner in the game's order
			traditionSwaps: rows<{
				id: string;
				owner_key: string;
				loc_key: string | null;
				name: string | null;
				trigger_json: string | null;
				inherit_effects: number;
			}>(
				`SELECT id, owner_key, ${columnsOf('tradition_swap').has('loc_key') ? 'loc_key' : 'NULL AS loc_key'}, name, trigger_json, inherit_effects FROM tradition_swap ORDER BY owner_key, sort_order`
			).reduce<GameData['traditionSwaps']>((out, r) => {
				(out[r.owner_key] ??= []).push({
					id: r.id,
					key: r.loc_key,
					name: r.name,
					trigger: parseTrigger(r.trigger_json),
					inherit: r.inherit_effects === 1
				});
				return out;
			}, {}),
			perks: Object.fromEntries(
				rows<{ key: string; name: string | null }>('SELECT key, name FROM ascension_perk').map(
					(r) => [r.key, r.name ?? r.key]
				)
			),
			pathPerks: (() => {
				const hasPathColumn = rows<{ name: string }>('PRAGMA table_info(ascension_perk)').some(
					(c) => c.name === 'is_path'
				);
				return hasPathColumn
					? rows<{ key: string }>('SELECT key FROM ascension_perk WHERE is_path != 0').map(
							(r) => r.key
						)
					: [];
			})(),
			// planet decisions (extractor 2026-11-02; an older data DB has none): the what-ifs
			planetDecisions: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'decision'"
			).length
				? rows<{
						key: string;
						name: string | null;
						cost_json: string | null;
						potential_json: string | null;
						allow_json: string | null;
						adds_json: string | null;
						removes_json: string | null;
					}>(
						'SELECT key, name, cost_json, potential_json, allow_json, adds_json, removes_json FROM decision ORDER BY sort_order'
					).map((r) => ({
						key: r.key,
						name: r.name ?? r.key,
						costs: (
							JSON.parse(r.cost_json ?? '[]') as { when: unknown; cost: Record<string, number> }[]
						).map((t) => ({
							when: t.when ? parseTrigger(JSON.stringify(t.when)) : null,
							cost: t.cost
						})),
						potential: parseTrigger(r.potential_json),
						allow: parseTrigger(r.allow_json),
						adds: JSON.parse(r.adds_json ?? '[]'),
						removes: JSON.parse(r.removes_json ?? '[]')
					}))
				: [],
			// an older data DB may lack the table: contracts by their key then
			contractTypes: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'contract'"
			).length
				? contractTypes(rows, columnsOf)
				: {},
			// an older data DB may lack the table: unnamed then
			precursors: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'precursor'"
			).length
				? Object.fromEntries(
						rows<{ key: string; name: string | null }>('SELECT key, name FROM precursor').map(
							(r) => [r.key, r.name ?? r.key]
						)
					)
				: {},
			setupScenarios: rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'setup_scenario'"
			).length
				? Object.fromEntries(
						rows<{ key: string; defaults_json: string | null }>(
							'SELECT key, defaults_json FROM setup_scenario'
						).map((r) => [r.key, r.defaults_json ? JSON.parse(r.defaults_json) : {}])
					)
				: {},
			flagColors: Object.fromEntries(
				rows<{ key: string; r: number; g: number; b: number }>(
					'SELECT key, r, g, b FROM flag_color'
				).map((c) => [
					c.key,
					`#${[c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
				])
			),
			ethicAxes: Object.fromEntries(
				// from the tier (`cost`: 1 regular, 2 fanatic, 3 absolute) and the pole, not
				// `category_value`, whose scale 4.6 widened (0…4 → 0…6): a player's zip may bundle an
				// older extractor
				rows<{ key: string; category: string | null; cost: number; category_opposite: number }>(
					'SELECT key, category, cost, category_opposite FROM ethic WHERE category IS NOT NULL'
				).map((e) => [
					e.key,
					{
						axis: e.category!,
						pos: e.category === 'hive' ? 0 : (e.category_opposite ? 1 : -1) * e.cost
					}
				])
			),
			ethicOrder: rows<{ key: string }>('SELECT key FROM ethic ORDER BY sort_order').map(
				(r) => r.key
			),
			ethicRules: rows<{
				ethic_key: string;
				kind: 'tag' | 'country';
				description: string | null;
				factor: number | null;
				factor_text: string | null;
				trigger_json: string | null;
				op?: 'factor' | 'add' | null; // extractor 0.1.5+
				per_json?: string | null;
				per_value?: number | null;
			}>(
				// `*`: a data DB from an older extractor has no `op` (its rules are all factors)
				'SELECT * FROM ethic_attraction ORDER BY ethic_key, sort_order'
			).reduce<GameData['ethicRules']>((out, r) => {
				(out[r.ethic_key] ??= []).push({
					kind: r.kind,
					description: r.description,
					op: r.op ?? null,
					per: parseTrigger(r.per_json ?? null),
					perValue: r.per_value ?? null,
					factor: r.factor,
					factorText: r.factor_text,
					trigger: parseTrigger(r.trigger_json)
				});
				return out;
			}, {}),
			attractionSources: attractionSources(
				rows<{ tbl: string; owner: string; modifier: string; value: number; scope: string | null }>(
					`SELECT 'tradition_modifier' AS tbl, owner_key AS owner, modifier_key AS modifier, modifier_value AS value, NULL AS scope FROM tradition_modifier
					 UNION ALL SELECT 'building', building_key, modifier_key, value, scope FROM building_modifier
					 UNION ALL SELECT 'civic', civic_key, modifier_key, modifier_value, NULL FROM civic_modifier
					 UNION ALL SELECT 'origin', origin_key, modifier_key, modifier_value, NULL FROM origin_modifier
					 UNION ALL SELECT 'designation', colony_type_key, modifier, value, NULL FROM colony_type_modifier
					 UNION ALL SELECT 'council', position_key, modifier_key, modifier_value, NULL FROM council_position_modifier
					 UNION ALL SELECT 'leader', trait_key, modifier_key, modifier_value, scope FROM leader_trait_modifier
					 UNION ALL SELECT 'static', static_key, modifier_key, modifier_value, NULL FROM static_modifier_modifier
					 UNION ALL SELECT 'deposit', deposit_key, modifier_key, modifier_value, NULL FROM deposit_modifier
					 UNION ALL SELECT 'relic', relic_key, modifier_key, modifier_value, NULL FROM precursor_relic_active_modifier`
				),
				{
					tradition: rows<{ key: string }>('SELECT key FROM tradition').map((r) => r.key),
					perk: rows<{ key: string }>('SELECT key FROM ascension_perk').map((r) => r.key),
					edict: rows<{ key: string }>('SELECT key FROM edict').map((r) => r.key),
					agenda: rows<{ key: string }>('SELECT key FROM council_agenda').map((r) => r.key),
					policy: rows<{ key: string }>('SELECT key FROM policy_option').map((r) => r.key),
					origin: rows<{ key: string }>('SELECT key FROM origin').map((r) => r.key)
				}
			),
			civicAuthority: rows<{ civic_key: string; kind: string; operator: string; value: string }>(
				`SELECT civic_key, kind, operator, value FROM civic_requirement
				 WHERE kind = 'authority' OR (kind = 'ethic' AND value = 'ethic_gestalt_consciousness')`
			).reduce<GameData['civicAuthority']>((out, r) => {
				const c = (out[r.civic_key] ??= { require: [], forbid: [] });
				const key = r.kind === 'ethic' ? 'gestalt' : r.value;
				(r.operator === 'forbid' ? c.forbid : c.require).push(key);
				return out;
			}, {}),
			buildingUnlocks: rows<{ owner_key: string; building_key: string }>(
				'SELECT owner_key, building_key FROM building_unlock ORDER BY owner_key'
			).reduce<GameData['buildingUnlocks']>(
				(out, r) => ({ ...out, [r.building_key]: [...(out[r.building_key] ?? []), r.owner_key] }),
				{}
			),
			speciesArchetypes: Object.fromEntries(
				rows<{ key: string; archetype: string | null }>(
					'SELECT key, archetype FROM species_class WHERE archetype IS NOT NULL'
				).map((r) => [r.key, r.archetype!])
			),
			electionTypes: Object.fromEntries(
				rows<{ key: string; election_type: string }>(
					'SELECT key, election_type FROM authority'
				).map((r) => [r.key, r.election_type])
			),
			authorities: rows<{ key: string }>('SELECT key FROM authority ORDER BY sort_order').map(
				(r) => r.key
			),
			anomalyLevels: Object.fromEntries(
				rows<{ key: string; level: number | null }>('SELECT key, level FROM anomaly_category').map(
					(r) => [r.key, r.level]
				)
			),
			// before modifiers: districts', ship sizes' (stations, outposts) and buildings' build cost
			// and upkeep; what deposits produce
			costs: {
				district: byKind(rows('SELECT key, kind, resource, amount FROM district_resource')),
				ship: byKind(rows('SELECT key, kind, resource, amount FROM ship_size_resource')),
				building: byKind(
					rows('SELECT building_key AS key, kind, resource, amount FROM building_resource')
				),
				deposit: byKind(
					rows('SELECT deposit_key AS key, kind, resource, amount FROM deposit_resource')
				),
				module: byKind(rows('SELECT key, kind, resource, amount FROM starbase_module_resource')),
				starbaseBuilding: byKind(
					rows('SELECT key, kind, resource, amount FROM starbase_building_resource')
				)
			},
			// a player's zip may bundle an extractor from before 2026-11-27: none of these then
			...(() => {
				const has = (t: string) =>
					rows(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${t}'`).length > 0;
				const costVariants: NonNullable<GameData['costVariants']> = {};
				if (has('resource_variant'))
					for (const r of rows<{
						source: string;
						key: string;
						kind: string;
						block: number;
						resource: string;
						amount: number;
						trigger_json: string | null;
					}>(
						'SELECT source, key, kind, block, resource, amount, trigger_json FROM resource_variant ORDER BY source, key, sort_order'
					)) {
						const src = VARIANT_SOURCES[r.source];
						if (!src || (r.kind !== 'cost' && r.kind !== 'upkeep' && r.kind !== 'produces'))
							continue;
						const table = (costVariants[src] ??= {});
						if (!Object.hasOwn(table, r.key)) table[r.key] = [];
						table[r.key].push({
							kind: r.kind,
							block: r.block,
							resource: r.resource,
							amount: r.amount,
							when: parseTrigger(r.trigger_json)
						});
					}
				const buildingPotential: NonNullable<GameData['buildingPotential']> = {};
				if (columnsOf('building').has('potential_json'))
					for (const r of rows<{ key: string; potential_json: string }>(
						'SELECT key, potential_json FROM building WHERE potential_json IS NOT NULL'
					))
						buildingPotential[r.key] = parseTrigger(r.potential_json)!;
				const stageFlags: NonNullable<GameData['stageFlags']> = {};
				if (has('situation_stage_flag'))
					for (const r of rows<{ situation_key: string; stage: string; flag: string }>(
						`SELECT DISTINCT f.situation_key, coalesce(s.name, f.stage_key) AS stage, f.flag
						 FROM situation_stage_flag f
						 LEFT JOIN situation_stage s ON s.situation_key = f.situation_key AND s.key = f.stage_key
						 ORDER BY f.situation_key, s.sort_order`
					))
						(stageFlags[r.flag] ??= []).push({ situation: r.situation_key, stage: r.stage });
				return { costVariants, buildingPotential, stageFlags };
			})(),
			// jobs (positions, in pops) per district and building, build days, deposit categories
			districtJobs: byKey(rows('SELECT key, job AS name, amount FROM district_job')),
			buildingJobs: byKey(
				rows('SELECT building_key AS key, job AS name, amount FROM building_job')
			),
			buildDays: Object.fromEntries(
				rows<{ key: string; days: number }>('SELECT key, days FROM build_time').map((r) => [
					r.key,
					r.days
				])
			),
			megastructures: megastructureStages(
				rows<{ name: string }>(
					"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'megastructure_resource'"
				).length
					? {
							stages: rows<{ key: string; upgrade_from: string | null }>(
								'SELECT key, upgrade_from FROM megastructure'
							),
							costs: rows<{ key: string; resource: string; ships: string; amount: number }>(
								"SELECT key, resource, ships, amount FROM megastructure_resource WHERE kind = 'cost'"
							)
						}
					: { stages: [], costs: [] }
			),
			depositCategory: Object.fromEntries(
				rows<{ key: string; category: string | null }>('SELECT key, category FROM deposit').map(
					(r) => [r.key, r.category]
				)
			),
			techRequirements: Object.fromEntries(
				rows<{
					tech_key: string;
					prerequisites_json: string;
					prerequisites_any_json: string | null;
					potential_json: string | null;
					is_rare: number;
					is_dangerous: number;
				}>(
					// the OR groups since extractor 2026-10-31; an older data DB has none (read as [])
					`SELECT tech_key, prerequisites_json, ${
						rows<{ name: string }>('PRAGMA table_info(technology_requirement)').some(
							(c) => c.name === 'prerequisites_any_json'
						)
							? 'prerequisites_any_json'
							: 'NULL AS prerequisites_any_json'
					}, potential_json, is_rare, is_dangerous FROM technology_requirement`
				).map((r) => [
					r.tech_key,
					{
						prerequisites: jsonList(r.prerequisites_json),
						anyOf: (JSON.parse(r.prerequisites_any_json ?? '[]') as string[][]).filter(
							(g) => Array.isArray(g) && g.length
						),
						potential: parseTrigger(r.potential_json),
						rare: r.is_rare === 1,
						dangerous: r.is_dangerous === 1
					}
				])
			),
			shipParts: shipParts(rows),
			jobAutomation: jobAutomation(rows),
			starbaseParts: starbaseParts(rows),
			buildingCategory: Object.fromEntries(
				rows<{ key: string; category: string | null }>('SELECT key, category FROM building').map(
					(r) => [r.key, r.category]
				)
			),
			// what the AI makes of a trade: each resource's weight, stockpile target and base storage;
			// personalities' willingness, which attitudes trade, opinion modifiers (the trade tab)
			resourceInfo: Object.fromEntries(
				rows<{
					key: string;
					name: string | null;
					ai_weight: number | null;
					ai_wants: number | null;
					max: number | null;
					tradable: number;
					deficit_trade: number | null;
				}>(
					// the deficit fee since extractor 2026-11-02; an older data DB has none (null)
					`SELECT key, name, ai_weight, ai_wants, max, tradable, ${
						rows<{ name: string }>('PRAGMA table_info(strategic_resource)').some(
							(c) => c.name === 'deficit_trade'
						)
							? 'deficit_trade'
							: 'NULL AS deficit_trade'
					} FROM strategic_resource`
				).map((r) => [
					r.key,
					{
						name: r.name ?? r.key,
						aiWeight: r.ai_weight,
						aiWants: r.ai_wants,
						max: r.max,
						tradable: r.tradable === 1,
						deficitTrade: r.deficit_trade
					}
				])
			),
			// pact acceptance (extractor 2026-11-18; an older data DB has neither: unknown)
			personalities: (() => {
				const has = columnsOf('personality').has('research_agreement_acceptance');
				return Object.fromEntries(
					rows<{
						key: string;
						name: string | null;
						trade_willingness: number | null;
						ra: number | null;
						cp: number | null;
					}>(
						`SELECT key, name, trade_willingness, ${has ? 'research_agreement_acceptance AS ra, commercial_pact_acceptance AS cp' : 'NULL AS ra, NULL AS cp'} FROM personality`
					).map((r) => [
						r.key,
						{
							name: r.name ?? r.key,
							willingness: r.trade_willingness,
							acceptance: has ? { research: r.ra ?? 0, commercial: r.cp ?? 0 } : null
						}
					])
				);
			})(),
			attitudes: (() => {
				const has = columnsOf('attitude').has('alliance');
				return Object.fromEntries(
					rows<{
						key: string;
						name: string | null;
						trade: number;
						alliance: number | null;
						coexist: number | null;
					}>(
						`SELECT key, name, trade, ${has ? 'alliance, coexist' : 'NULL AS alliance, NULL AS coexist'} FROM attitude`
					).map((r) => [
						r.key,
						{
							name: r.name ?? r.key,
							trade: r.trade === 1,
							...(has && { alliance: r.alliance === 1, coexist: r.coexist === 1 })
						}
					])
				);
			})(),
			opinionModifiers: Object.fromEntries(
				rows<{ key: string; name: string | null; max: number | null; decay: number | null }>(
					'SELECT key, name, max, decay FROM opinion_modifier'
				).map((r) => [r.key, { name: r.name ?? r.key, max: r.max, decay: r.decay }])
			),
			// modules and buildings a starbase of each level holds (`starbase_level_starport` →
			// starport): its ship size's capacity (`levelSlots()`), else the level's slot list
			starbaseSlots: (() => {
				const sizes = rows<{ name: string }>('PRAGMA table_info(ship_size)').some(
					(c) => c.name === 'modifiers_json'
				);
				return Object.fromEntries(
					rows<{
						key: string;
						module_slots: number;
						building_slots: number;
						modifiers_json: string | null;
					}>(
						sizes
							? `SELECT l.key, l.module_slots, l.building_slots, s.modifiers_json
								 FROM starbase_level l LEFT JOIN ship_size s ON s.key = l.ship_size`
							: 'SELECT key, module_slots, building_slots, NULL AS modifiers_json FROM starbase_level'
					).map((r) => [
						r.key.replace(/^starbase_level_/, ''),
						levelSlots(
							{ modules: r.module_slots, buildings: r.building_slots },
							r.modifiers_json ? JSON.parse(r.modifiers_json) : null
						)
					])
				);
			})(),
			// what an edict changes while active (its unconditional modifiers; the produce tab)
			edictModifiers: byKey(
				rows(
					`SELECT owner_key AS key, modifier_key AS name, modifier_value AS amount
					   FROM tradition_modifier
					  WHERE potential_json IS NULL AND owner_key IN (SELECT key FROM edict)`
				)
			),
			// what a policy option and a designation change while held (unconditional; the what-ifs)
			policyModifiers: byKey(
				rows(
					`SELECT owner_key AS key, modifier_key AS name, modifier_value AS amount
					   FROM tradition_modifier
					  WHERE potential_json IS NULL AND owner_key IN (SELECT key FROM policy_option)`
				)
			),
			designationModifiers: byKey(
				rows(
					`SELECT colony_type_key AS key, modifier AS name, value AS amount
					   FROM colony_type_modifier`
				)
			),
			// what techs and traditions change in costs, upkeep and output (the trade-offs tab)
			growthModifiers: byKey(
				rows(
					`SELECT 'tech:' || tech_key AS key, modifier_key AS name, modifier_value AS amount
					   FROM technology_modifier
					 UNION ALL SELECT 'tradition:' || owner_key, modifier_key, modifier_value
					   FROM tradition_modifier WHERE potential_json IS NULL`
				).filter((r) =>
					/_cost_mult$|_produces_mult$|^stations_upkeep_mult$/.test((r as { name: string }).name)
				)
			),
			defines: Object.fromEntries(
				rows<{ key: string; value: number }>('SELECT key, value FROM game_define').map((r) => [
					r.key,
					r.value
				])
			)
		};
	} finally {
		db.close();
	}
}

/** `(key, kind, resource, amount)` rows → key → kind (cost, upkeep, produces) → resources. */
export function byKind(rows: unknown[]): Record<string, Costs> {
	const out: Record<string, Costs> = {};
	for (const r of rows as { key: string; kind: string; resource: string; amount: number }[]) {
		// own keys only: the ship size `constructor` would find Object's constructor through `??=`
		if (!Object.hasOwn(out, r.key)) out[r.key] = { cost: {}, upkeep: {}, produces: {} };
		const c = out[r.key];
		if (r.kind === 'cost' || r.kind === 'upkeep' || r.kind === 'produces')
			c[r.kind][r.resource] = r.amount;
	}
	return out;
}

/** The data DB's `megastructure` and `megastructure_resource` rows → stage → MegaStage. */
export function megastructureStages(rows: {
	stages: { key: string; upgrade_from: string | null }[];
	costs: { key: string; resource: string; ships: string; amount: number }[];
}): Record<string, MegaStage> {
	const out: Record<string, MegaStage> = {};
	const stage = (key: string) => {
		if (!Object.hasOwn(out, key)) out[key] = { from: [], cost: {} };
		return out[key];
	};
	for (const r of rows.stages) {
		const st = stage(r.key);
		if (r.upgrade_from) st.from.push(r.upgrade_from);
	}
	for (const r of rows.costs)
		if (r.ships === 'any' || r.ships === 'bio' || r.ships === 'regular')
			(stage(r.key).cost[r.ships] ??= {})[r.resource] = r.amount;
	return out;
}

/** `(key, name, amount)` rows → key → name → amount. */
export function byKey(rows: unknown[]): Record<string, Record<string, number>> {
	const out: Record<string, Record<string, number>> = {};
	for (const r of rows as { key: string; name: string; amount: number }[]) {
		if (!Object.hasOwn(out, r.key)) out[r.key] = {};
		out[r.key][r.name] = r.amount;
	}
	return out;
}

/** Perk → the trees whose adoption names it (any branch of the adopt tradition's `possible`). */
export function perkTrees(
	adopts: { category_key: string; possible_json: string | null }[]
): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	for (const a of adopts)
		for (const m of (a.possible_json ?? '').matchAll(
			/"leaf":"has_ascension_perk","value":"([^"]+)"/g
		))
			if (!(out[m[1]] ??= []).includes(a.category_key)) out[m[1]].push(a.category_key);
	return out;
}

function traditionTrees(
	trees: {
		key: string;
		name: string | null;
		color: string | null;
		potential_json?: string | null;
	}[],
	traditions: {
		key: string;
		name: string | null;
		category_key: string;
		role: string;
		possible_json?: string | null;
	}[]
): GameData['traditionTrees'] {
	return Object.fromEntries(
		trees.map((tree) => [
			tree.key,
			{
				name: tree.name ?? tree.key,
				...(tree.color ? { color: tree.color } : {}),
				potential: parseTrigger(tree.potential_json ?? null),
				adoptPossible: parseTrigger(
					traditions.find((t) => t.category_key === tree.key && t.role === 'adopt')
						?.possible_json ?? null
				),
				...(hasAscensionPath(parseTrigger(tree.potential_json ?? null)) ? { ascension: true } : {}),
				traditions: traditions
					.filter((t) => t.category_key === tree.key)
					.map((t) => ({ key: t.key, name: t.name ?? t.key, role: t.role }))
			}
		])
	);
}

/** A tradition tree is an ascension path when its availability trigger names one. */
type ContractRowDb = {
	key: string;
	name: string | null;
	category: string;
	time_to_accept: number | null;
	time_to_complete: number | null;
	event_chain: string | null;
	steps: number | null;
	reward_json: string | null;
	failed_opinion: number | null;
	operator_techs_json: string | null;
	offer_techs_json: string | null;
	description: string | null;
	location: number | null;
};

/** Contracts by key, with their projects joined by event chain (data DBs since 2026-11-18). */
function contractTypes(
	rows: <T>(sql: string) => T[],
	columnsOf: (table: string) => Set<string>
): Record<string, ContractType> {
	const detailed = columnsOf('contract').has('reward_json');
	const placed = columnsOf('contract').has('location');
	const offers = columnsOf('contract').has('offer_techs_json');
	const list = rows<ContractRowDb>(
		detailed
			? `SELECT key, name, category, time_to_accept, time_to_complete, event_chain, steps, reward_json, failed_opinion, operator_techs_json, ${offers ? 'offer_techs_json' : 'NULL AS offer_techs_json'}, description, ${placed ? 'location' : 'NULL AS location'} FROM contract`
			: 'SELECT key, name, category, time_to_accept, NULL AS time_to_complete, NULL AS event_chain, NULL AS steps, NULL AS reward_json, NULL AS failed_opinion, NULL AS operator_techs_json, NULL AS offer_techs_json, NULL AS description, NULL AS location FROM contract'
	);
	const byChain = new Map<string, ContractProject[]>();
	if (detailed && columnsOf('special_project').has('event_chain'))
		for (const p of rows<{
			key: string;
			name: string | null;
			days: number | null;
			cost: number | null;
			event_chain: string;
			requirements_json: string | null;
			arkship_branches: number;
		}>(
			'SELECT key, name, days, cost, event_chain, requirements_json, arkship_branches FROM special_project WHERE event_chain IS NOT NULL ORDER BY key'
		))
			byChain.set(p.event_chain, [
				...(byChain.get(p.event_chain) ?? []),
				{
					key: p.key,
					name: p.name ?? p.key,
					days: p.days,
					cost: p.cost,
					requirements: p.requirements_json
						? (JSON.parse(p.requirements_json) as Record<string, unknown>)
						: {},
					arkshipBranches: p.arkship_branches === 1
				}
			]);
	return Object.fromEntries(
		list.map((r) => [
			r.key,
			{
				name: r.name ?? r.key,
				category: r.category,
				timeToAccept: r.time_to_accept,
				detailed,
				timeToComplete: r.time_to_complete,
				description: r.description,
				steps: r.steps,
				reward: r.reward_json ? (JSON.parse(r.reward_json) as ContractReward) : null,
				failedOpinion: r.failed_opinion,
				operatorTechs: r.operator_techs_json ? (JSON.parse(r.operator_techs_json) as string[]) : [],
				offerTechs: r.offer_techs_json
					? (JSON.parse(r.offer_techs_json) as string[][])
					: offers
						? []
						: null,
				projects: r.event_chain ? (byChain.get(r.event_chain) ?? []) : [],
				location: r.location === null ? null : r.location === 1,
				eventChain: r.event_chain
			}
		])
	);
}

export function hasAscensionPath(trigger: ReturnType<typeof parseTrigger>): boolean {
	if (!trigger) return false;
	if ('leaf' in trigger) return /^has_\w+_ascension$/.test(trigger.leaf);
	return trigger.args.some(hasAscensionPath);
}

const CAP =
	/^(district_\w+_max_(add|mult)|(planet|planet_non_artificial|pc_\w+)_max_districts_(add|mult))$/;

/** The district cap modifiers among `rows`, grouped by owner. */
export function capEffects(
	rows: { owner: string; key: string; value: number }[]
): Record<string, CapEffect[]> {
	const out: Record<string, CapEffect[]> = {};
	// a tradition's alternative modifier sets are keyed `<tradition>#<n>`
	for (const r of rows)
		if (CAP.test(r.key))
			(out[r.owner.replace(/#\w+$/, '')] ??= []).push({ key: r.key, value: r.value });
	return out;
}

/** Per blocker: clearing days and cost, the techs it needs, natural or not (Ranger Lodge). */
export function blockerInfo(
	blockers: {
		key: string;
		category: string | null;
		clear_time: number | null;
		prerequisites: string | null;
	}[],
	costs: { key: string; resource: string; amount: number }[]
): GameData['blockerInfo'] {
	return Object.fromEntries(
		blockers.map((b) => [
			b.key,
			{
				days: b.clear_time,
				cost: Object.fromEntries(
					costs.filter((c) => c.key === b.key).map((c) => [c.resource, c.amount])
				),
				prerequisites: b.prerequisites ? b.prerequisites.split(',') : [],
				natural: b.category === 'deposit_cat_blockers_natural'
			}
		])
	);
}

const jsonList = <T = string>(json: string | null): T[] => (json ? JSON.parse(json) : []);

/** Situations with their approaches' names. */
/** Event chains by key; `counters_json` [{key, max}], NULL for none. */
export function eventChainsOf(
	chains: {
		key: string;
		title: string | null;
		category: string | null;
		counters_json: string | null;
	}[]
): GameData['eventChains'] {
	return Object.fromEntries(
		chains.map((c) => [
			c.key,
			{
				title: c.title,
				category: c.category,
				counters: c.counters_json
					? (JSON.parse(c.counters_json) as { key: string; max: number | null }[])
					: []
			}
		])
	);
}

export function situationTypes(
	types: { key: string; name: string | null; category: string | null; permanent?: number }[],
	approaches: { situation_key: string; key: string; name: string | null }[],
	stages: { situation_key: string; key: string; name: string | null }[]
): GameData['situationTypes'] {
	return Object.fromEntries(
		types.map((t) => [
			t.key,
			{
				name: t.name ?? t.key,
				category: t.category,
				permanent: !!t.permanent,
				approaches: Object.fromEntries(
					approaches.filter((a) => a.situation_key === t.key).map((a) => [a.key, a.name ?? a.key])
				),
				stages: stages.filter((x) => x.situation_key === t.key).map((x) => x.name ?? x.key)
			}
		])
	);
}

/** Policies with their options, in the game files' order. */
export function policies(
	ps: { key: string; name: string | null; category: string | null }[],
	options: {
		key: string;
		policy_key: string;
		name: string | null;
		potential_json: string | null;
		valid_json: string | null;
	}[]
): GameData['policies'] {
	return ps.map((p) => ({
		key: p.key,
		name: p.name ?? p.key,
		category: p.category,
		options: options
			.filter((o) => o.policy_key === p.key)
			.map((o) => ({
				key: o.key,
				name: o.name ?? o.key,
				potential: parseTrigger(o.potential_json),
				valid: parseTrigger(o.valid_json)
			}))
	}));
}

/** Pop faction types with their demands. */
export function factionTypes(
	types: {
		key: string;
		name: string | null;
		description: string | null;
		guiding_ethic: string | null;
	}[],
	demands: {
		faction_key: string;
		title: string | null;
		unfulfilled_title: string | null;
		description: string | null;
		fulfilled_effect: number | null;
		unfulfilled_effect: number | null;
		potential_json: string | null;
		trigger_json: string | null;
	}[]
): GameData['factionTypes'] {
	return types.map((t) => ({
		key: t.key,
		name: t.name ?? t.key,
		description: t.description,
		ethic: t.guiding_ethic,
		demands: demands
			.filter((d) => d.faction_key === t.key)
			.map((d) => ({
				title: d.title ?? '',
				unfulfilledTitle: d.unfulfilled_title,
				description: d.description,
				fulfilled: d.fulfilled_effect,
				unfulfilled: d.unfulfilled_effect,
				potential: parseTrigger(d.potential_json),
				trigger: parseTrigger(d.trigger_json)
			}))
	}));
}

/** Species rights grouped by kind, kinds and options in the game's order. */
export function speciesRights(
	rights: {
		key: string;
		kind: string;
		name: string | null;
		is_slavery: number;
		is_purge: number;
		potential_json: string | null;
		allow_json: string | null;
	}[]
): GameData['speciesRights'] {
	const kinds = [...new Set(rights.map((r) => r.kind))];
	return kinds.map((kind) => ({
		kind,
		options: rights
			.filter((r) => r.kind === kind)
			.map((r) => ({
				key: r.key,
				name: r.name ?? r.key,
				isSlavery: r.is_slavery === 1,
				isPurge: r.is_purge === 1,
				potential: parseTrigger(r.potential_json),
				allow: parseTrigger(r.allow_json)
			}))
	}));
}

/** Per timer (`modifier:<key>`, `flag:<key>`) the actions it belongs to, from `action_timer`. */
export function actionTimers(
	rows: {
		timer_kind: string;
		timer_key: string;
		action_kind: string;
		action_key: string;
		action_name: string | null;
		role: string;
	}[]
): GameData['actionTimers'] {
	const out: GameData['actionTimers'] = {};
	for (const r of rows)
		(out[`${r.timer_kind}:${r.timer_key}`] ??= []).push({
			kind: r.action_kind as ActionKind,
			key: r.action_key,
			name: r.action_name ?? r.action_key,
			cooldown: r.role === 'cooldown',
			...(r.role === 'bonus' && { bonus: true })
		});
	return out;
}

/**
 * The automation buildings (#lib/jobAutomation.ts: category `pop_assembly`, every modifier a job's
 * automated workforce) and what an automated job costs per stratum;
 * no rates from a data DB without `pop_category_automation` (extractor before 2026-11-12), no
 * techs without `technology_unlock`.
 */
function jobAutomation(rows: <T>(sql: string) => T[]): JobAutomation {
	const has = (t: string) =>
		rows(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${t}'`).length > 0;
	if (!has('building_modifier')) return NO_JOB_AUTOMATION;
	const mods: Record<string, { key: string; value: number }[]> = {};
	for (const r of rows<{ building: string; key: string; value: number }>(
		`SELECT building_key AS building, modifier_key AS key, value FROM building_modifier
		 WHERE scope = 'planet' AND building_key IN (SELECT building_key FROM building_modifier
		   WHERE modifier_key LIKE 'job\\_%\\_automated\\_workforce\\_mult' ESCAPE '\\')
		 -- the game files them as pop assembly; the Master Archive automates specialists too
		 AND building_key IN (SELECT key FROM building WHERE category = 'pop_assembly')
		 ORDER BY sort_order`
	))
		(mods[r.building] ??= []).push({ key: r.key, value: r.value });
	const names = Object.fromEntries(
		rows<{ key: string; name: string | null }>('SELECT key, name FROM building').map((r) => [
			r.key,
			r.name ?? r.key
		])
	);
	const techs: Record<string, string[]> = {};
	if (has('technology_unlock'))
		for (const r of rows<{ tech: string; item: string }>(
			"SELECT tech_key AS tech, item_key AS item FROM technology_unlock WHERE kind = 'building'"
		))
			(techs[r.item] ??= []).push(r.tech);
	const rates: JobAutomation['rates'] = {};
	if (has('pop_category_automation'))
		for (const r of rows<{ category: string; resource: string; amount: number }>(
			'SELECT category, resource, amount FROM pop_category_automation'
		))
			(rates[r.category] ??= {})[r.resource] = r.amount;
	return { buildings: automationBuildingsOf(mods, names, techs), rates };
}

/**
 * Ship sizes, section templates and components with their base stats (the fleets tab's design
 * stats, #lib/designStats.ts); empty from a data DB without the tables (extractor before
 * 2026-11-09 — a player's zip may bundle one).
 */
function shipParts(rows: <T>(sql: string) => T[]): ShipParts {
	const has = (t: string) =>
		rows(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${t}'`).length > 0;
	if (!has('ship_size') || !has('section_template') || !has('component_template'))
		return NO_SHIP_PARTS;
	const json = <T>(s: string | null, empty: T): T => (s ? (JSON.parse(s) as T) : empty);
	type Row = { key: string; modifiers_json: string | null; resources_json: string | null };
	return {
		sizes: Object.fromEntries(
			rows<
				Row & {
					name: string | null;
					class: string | null;
					hitpoints: number | null;
					speed: number | null;
				}
			>(
				'SELECT key, name, class, hitpoints, speed, modifiers_json, resources_json FROM ship_size'
			).map((r) => [
				r.key,
				{
					name: r.name,
					class: r.class,
					hitpoints: r.hitpoints ?? 0,
					speed: r.speed ?? 0,
					modifiers: json(r.modifiers_json, {}),
					resources: json(r.resources_json, {})
				}
			])
		),
		sections: Object.fromEntries(
			rows<Row>('SELECT key, modifiers_json, resources_json FROM section_template').map((r) => [
				r.key,
				{ modifiers: json(r.modifiers_json, {}), resources: json(r.resources_json, {}) }
			])
		),
		components: Object.fromEntries(
			rows<
				Row & {
					name: string | null;
					kind: string;
					size: string | null;
					power: number | null;
					weapon_json: string | null;
				}
			>(
				'SELECT key, name, kind, size, power, modifiers_json, weapon_json, resources_json FROM component_template'
			).map((r) => [
				r.key,
				{
					name: r.name,
					kind: r.kind,
					size: r.size,
					power: r.power ?? 0,
					modifiers: json(r.modifiers_json, {}),
					weapon: json<Record<string, number> | null>(r.weapon_json, null),
					resources: json(r.resources_json, {})
				}
			])
		)
	};
}

/**
 * Starbase modules and buildings with their conditions and modifiers per scope (the starbase
 * planner, #lib/starbasePlanner.ts); empty from a data DB without `starbase_part_modifier`
 * (extractor before 2026-11-09).
 */
function starbaseParts(rows: <T>(sql: string) => T[]): Record<string, StarbasePart> {
	const has = rows(
		"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'starbase_part_modifier'"
	).length;
	if (!has) return {};
	const mods = new Map<string, StarbasePart['modifiers']>();
	for (const r of rows<{
		key: string;
		scope: string;
		modifier_key: string;
		value: number;
		trigger_json: string | null;
	}>(
		'SELECT key, scope, modifier_key, value, trigger_json FROM starbase_part_modifier ORDER BY key, sort_order'
	))
		mods.set(r.key, [
			...(mods.get(r.key) ?? []),
			{ scope: r.scope, key: r.modifier_key, value: r.value, when: parseTrigger(r.trigger_json) }
		]);
	return Object.fromEntries(
		rows<{
			key: string;
			kind: string;
			name: string | null;
			category: string | null;
			potential_json: string | null;
			possible_json: string | null;
		}>('SELECT key, kind, name, category, potential_json, possible_json FROM starbase_part').map(
			(r) => [
				r.key,
				{
					key: r.key,
					kind: r.kind === 'building' ? 'building' : 'module',
					name: r.name ?? r.key,
					category: r.category,
					potential: parseTrigger(r.potential_json),
					possible: parseTrigger(r.possible_json),
					modifiers: mods.get(r.key) ?? []
				}
			]
		)
	);
}

/**
 * Astral actions in the game window's order and astral rift types (extractor 0.2.3's
 * `astral_action`, `astral_rift`): none from an older data DB.
 */
function astralData(
	rows: <T>(sql: string) => T[]
): Pick<GameData, 'astralActions' | 'astralRifts'> {
	const has = (t: string) =>
		rows(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${t}'`).length > 0;
	const json = <T>(s: string | null): T | null => (s ? (JSON.parse(s) as T) : null);
	return {
		astralActions: has('astral_action')
			? rows<{
					key: string;
					name: string | null;
					description: string | null;
					unlock_threshold: number;
					cooldown_days: number | null;
					usages: number | null;
					upgrade: string | null;
					costs_json: string;
					potential_json: string | null;
					allow_json: string | null;
				}>(
					'SELECT key, name, description, unlock_threshold, cooldown_days, usages, upgrade, costs_json, potential_json, allow_json FROM astral_action ORDER BY sort_order'
				).map((r) => ({
					key: r.key,
					name: r.name ?? titleOf(r.key.replace(/^action_/, '')),
					description: r.description,
					unlockThreshold: r.unlock_threshold,
					cooldownDays: r.cooldown_days,
					usages: r.usages,
					upgrade: r.upgrade,
					costs: json<AstralCost[]>(r.costs_json) ?? [],
					potential: parseTrigger(r.potential_json),
					allow: parseTrigger(r.allow_json)
				}))
			: [],
		astralRifts: has('astral_rift')
			? Object.fromEntries(
					rows<{
						key: string;
						name: string | null;
						randomized: number;
						settled_only: number;
						relic: string | null;
					}>(
						'SELECT key, name, randomized, settled_only, relic FROM astral_rift ORDER BY sort_order'
					).map((r) => [
						r.key,
						{
							key: r.key,
							name: r.name ?? titleOf(r.key),
							randomized: r.randomized === 1,
							settledOnly: r.settled_only === 1,
							relic: r.relic
						}
					])
				)
			: {}
	};
}

/** Grand Archive specimens: none from a data DB before the specimen tables. */
function specimens(rows: <T>(sql: string) => T[]): Record<string, Specimen> {
	const pct = percentFlags(rows);
	const has = rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'specimen'");
	if (!has.length) return {};
	const out: Record<string, Specimen> = {};
	for (const r of rows<{
		key: string;
		name: string | null;
		category: string | null;
		rarity: string | null;
		tradable: number;
		sellable: number;
	}>('SELECT key, name, category, rarity, tradable, sellable FROM specimen ORDER BY sort_order'))
		out[r.key] = {
			// extractor 0.1.22's dump read names with quotes inside empty ("Ageless" Miracle Cream)
			name: r.name || titleOf(r.key),
			category: r.category ?? '',
			rarity: r.rarity ?? 'common',
			tradable: r.tradable === 1,
			sellable: r.sellable === 1,
			modifiers: [],
			produces: {}
		};
	for (const m of rows<{
		specimen_key: string;
		modifier_key: string;
		modifier_value: number;
		condition: string | null;
		label: string | null;
		positive_is_good: number | null;
	}>(
		`SELECT s.specimen_key, s.modifier_key, s.modifier_value, s.condition, l.label, l.positive_is_good
		 FROM specimen_modifier s LEFT JOIN modifier_label l ON l.modifier_key = s.modifier_key
		 ORDER BY s.specimen_key, s.sort_order`
	))
		out[m.specimen_key]?.modifiers.push({
			key: m.modifier_key,
			value: m.modifier_value,
			label: m.label,
			positiveIsGood: (m.positive_is_good ?? 1) === 1,
			percent: pct.get(m.modifier_key) ?? null,
			condition: m.condition
		});
	for (const r of rows<{ specimen_key: string; resource: string; amount: number }>(
		'SELECT specimen_key, resource, amount FROM specimen_resource ORDER BY specimen_key, sort_order'
	)) {
		const p = out[r.specimen_key]?.produces;
		if (p) p[r.resource] = (p[r.resource] ?? 0) + r.amount;
	}
	return out;
}

const hasTable = (rows: <T>(sql: string) => T[], t: string) =>
	rows(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${t}'`).length > 0;

/** Ideology types and tenets (extractor 0.1.26): none from an older data DB. */
function ideologyData(rows: <T>(sql: string) => T[]): Pick<GameData, 'ideologyTypes' | 'tenets'> {
	const pct = percentFlags(rows);
	if (!hasTable(rows, 'ideology') || !hasTable(rows, 'tenet'))
		return { ideologyTypes: {}, tenets: {} };
	const ideologyTypes: GameData['ideologyTypes'] = {};
	for (const r of rows<{
		key: string;
		ethic: string | null;
		type_name: string | null;
		faction_name: string | null;
	}>('SELECT key, ethic, type_name, faction_name FROM ideology ORDER BY sort_order'))
		ideologyTypes[r.key] = {
			ethic: r.ethic,
			typeName: r.type_name ?? 'Ideology',
			factionName: r.faction_name
		};
	const tenets: GameData['tenets'] = {};
	for (const r of rows<{ key: string; name: string | null; description: string | null }>(
		'SELECT key, name, description FROM tenet ORDER BY sort_order'
	))
		tenets[r.key] = {
			name: r.name || titleOf(r.key.replace(/^tenet_/, '')),
			description: r.description,
			tiers: {}
		};
	for (const r of rows<{ tenet_key: string; tier: number; effect_text: string | null }>(
		'SELECT tenet_key, tier, effect_text FROM tenet_tier'
	)) {
		const t = tenets[r.tenet_key];
		if (t) t.tiers[r.tier] = { modifiers: t.tiers[r.tier]?.modifiers ?? [], text: r.effect_text };
	}
	for (const m of rows<{
		tenet_key: string;
		tier: number;
		scope: string;
		modifier_key: string;
		modifier_value: number;
		label: string | null;
		positive_is_good: number | null;
	}>(
		`SELECT t.tenet_key, t.tier, t.scope, t.modifier_key, t.modifier_value, l.label, l.positive_is_good
		 FROM tenet_tier_modifier t LEFT JOIN modifier_label l ON l.modifier_key = t.modifier_key
		 ORDER BY t.tenet_key, t.tier, t.sort_order`
	)) {
		const t = tenets[m.tenet_key];
		if (!t) continue;
		(t.tiers[m.tier] ??= { modifiers: [], text: null }).modifiers.push({
			key: m.modifier_key,
			value: m.modifier_value,
			label: m.label,
			positiveIsGood: (m.positive_is_good ?? 1) === 1,
			percent: pct.get(m.modifier_key) ?? null,
			scope: m.scope
		});
	}
	return { ideologyTypes, tenets };
}

/** Ambitions (crisis paths, extractor 0.1.11): none from an older data DB. */
function ambitionPaths(rows: <T>(sql: string) => T[]): GameData['ambitionPaths'] {
	if (!hasTable(rows, 'crisis_path')) return {};
	const json = (v: string | null): string[] => (v ? (JSON.parse(v) as string[]) : []);
	const out: GameData['ambitionPaths'] = {};
	for (const r of rows<{
		key: string;
		name: string | null;
		description: string | null;
		currency: string | null;
	}>('SELECT key, name, description, currency FROM crisis_path ORDER BY sort_order'))
		out[r.key] = {
			key: r.key,
			name: r.name ?? titleOf(r.key),
			description: r.description,
			currency: r.currency,
			perk: null,
			levels: [],
			objectives: []
		};
	for (const r of rows<{ path_key: string; perk_key: string }>(
		'SELECT path_key, perk_key FROM crisis_path_perk'
	)) {
		const p = out[r.path_key];
		if (p) p.perk ??= r.perk_key;
	}
	const perks = new Map<string, string[]>();
	for (const r of rows<{ level_key: string; name: string | null; key: string }>(
		`SELECT lp.level_key, m.name, lp.perk_key AS key FROM crisis_level_perk lp
		 LEFT JOIN menace_perk m ON m.key = lp.perk_key ORDER BY lp.level_key, lp.sort_order`
	))
		perks.set(r.level_key, [...(perks.get(r.level_key) ?? []), r.name ?? titleOf(r.key)]);
	for (const r of rows<{
		path_key: string;
		level: number;
		key: string;
		name: string | null;
		required_currency: number | null;
		requirements_json: string | null;
	}>(
		`SELECT pl.path_key, pl.level, l.key, l.name, l.required_currency, l.requirements_json
		 FROM crisis_path_level pl JOIN crisis_level l ON l.key = pl.level_key ORDER BY pl.path_key, pl.level`
	))
		out[r.path_key]?.levels.push({
			key: r.key,
			name: r.name ?? `Level ${r.level}`,
			level: r.level,
			required: r.required_currency,
			requirements: json(r.requirements_json),
			perks: perks.get(r.key) ?? []
		});
	for (const r of rows<{
		path_key: string;
		key: string;
		name: string | null;
		description: string | null;
		recurring: number;
	}>(
		`SELECT po.path_key, o.key, o.name, o.description, o.recurring
		 FROM crisis_path_objective po JOIN crisis_objective o ON o.key = po.objective_key
		 ORDER BY po.path_key, po.sort_order`
	))
		out[r.path_key]?.objectives.push({
			key: r.key,
			name: r.name ?? titleOf(r.key),
			description: r.description,
			recurring: r.recurring === 1
		});
	return out;
}

const titleOf = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Subject specialisations (extractor 0.1.16): none from an older data DB. */
function specialists(rows: <T>(sql: string) => T[]): Specialists {
	const has = rows(
		"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'specialist_perk'"
	);
	if (!has.length) return { types: {}, perks: {} };
	const json = <T>(v: string | null, empty: T): T => (v ? (JSON.parse(v) as T) : empty);
	const types: Specialists['types'] = {};
	for (const t of rows<{ key: string; name: string | null; preferred_ethic: string | null }>(
		'SELECT key, name, preferred_ethic FROM specialist_type ORDER BY sort_order'
	))
		types[t.key] = { name: t.name ?? t.key, preferredEthic: t.preferred_ethic, levels: [] };
	for (const l of rows<{
		type_key: string;
		level: number;
		xp_next: number | null;
		perks_json: string | null;
	}>('SELECT type_key, level, xp_next, perks_json FROM specialist_level ORDER BY type_key, level'))
		types[l.type_key]?.levels.push({
			level: l.level,
			xpNext: l.xp_next,
			perks: json<string[]>(l.perks_json, [])
		});
	const perks: Specialists['perks'] = {};
	for (const p of rows<{
		key: string;
		name: string | null;
		description: string | null;
		main_perk: number;
		subject_json: string | null;
		overlord_json: string | null;
	}>('SELECT key, name, description, main_perk, subject_json, overlord_json FROM specialist_perk'))
		perks[p.key] = {
			name: p.name ?? p.key,
			description: p.description,
			main: p.main_perk === 1,
			subject: json(p.subject_json, {}),
			overlord: json(p.overlord_json, {})
		};
	return { types, perks };
}
