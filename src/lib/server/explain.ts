import { DatabaseSync } from 'node:sqlite';
import { pretty } from '#lib/format.ts';
import { repeatableLimit, techCard, unlockLine, type TechUnlock } from '#lib/techCard.ts';
import { describe, parseTrigger, type Trigger } from '#lib/triggers.ts';
import type { CardVariants } from '#lib/empireCards.ts';
import type { Explanation, Modifier } from '#lib/types.ts';
import { percentFlags } from './modifierPercent.ts';

// Popup texts for traits, edicts, council agendas, policy options, techs, jobs, buildings, colony designations and the empire's civics, origin,
// authority, ethics and government type, from the extraction's SQLite:
// descriptions, modifiers (labelled via modifier_label) and a few facts. Loaded once at start,
// keyed `<kind>:<key>` (e.g. `edict:fortify_the_border`).

// what a card shows only for some empires rides along; pages read `cardsForEmpire()`'s
// (`#lib/empireCards.ts`, through `getExplanations()`)
export type Explanations = Record<string, Explanation & CardVariants>;

/** "costs 2 trait points" / "gives 1 trait point" (negative traits refund points). */
export const traitCost = (cost: number) =>
	`${cost > 0 ? 'costs' : 'gives'} ${Math.abs(cost)} trait point${Math.abs(cost) === 1 ? '' : 's'}`;

/** A relic passive's condition, as the extractor writes it ("is_machine_empire = yes", parts
 * joined by ", "), as a trigger; null where it is more than such tests (an OR, a NOT): kept. */
export function relicCondition(text: string | null): Trigger | null {
	if (!text) return null;
	const parts = text.split(', ').map((p) => /^(\w+) = (\w+)$/.exec(p));
	if (parts.some((m) => !m)) return null;
	const leaves = parts.map((m) => ({ leaf: m![1], value: m![2] }));
	return leaves.length === 1 ? leaves[0] : { op: 'and', args: leaves };
}

export function loadExplanations(file: string): Explanations {
	const db = new DatabaseSync(file, { readOnly: true });
	try {
		const rows = <T>(sql: string) => db.prepare(sql).all() as T[];
		const labels = new Map(
			rows<{ modifier_key: string; label: string; positive_is_good: number }>(
				'SELECT modifier_key, label, positive_is_good FROM modifier_label'
			).map((r) => [r.modifier_key, r])
		);
		const pct = percentFlags(rows);
		const modifier = (key: string, value: number): Modifier => ({
			key,
			value,
			label: labels.get(key)?.label ?? null,
			positiveIsGood: (labels.get(key)?.positive_is_good ?? 1) === 1,
			percent: pct.get(key) ?? null
		});
		// a row's `when_json`, where the query has one: a triggered modifier's condition
		const grouped = (sql: string) => {
			const out = new Map<string, Modifier[]>();
			for (const r of rows<{
				owner: string;
				key: string;
				value: number;
				when_json?: string | null;
			}>(sql)) {
				const when = parseTrigger(r.when_json ?? null);
				out.set(r.owner, [
					...(out.get(r.owner) ?? []),
					{ ...modifier(r.key, r.value), ...(when && { when }) }
				]);
			}
			return out;
		};
		const out: Explanations = {};

		const traitMods = grouped(
			'SELECT trait_key AS owner, modifier_key AS key, modifier_value AS value FROM trait_modifier ORDER BY sort_order'
		);
		for (const t of rows<{
			key: string;
			cost: number | null;
			description: string | null;
			effect: string | null;
		}>('SELECT key, cost, description, effect FROM trait'))
			out[`trait:${t.key}`] = {
				title: pretty(t.key.replace(/^trait_(pc_)?/, '')),
				description: t.description,
				modifiers: traitMods.get(t.key) ?? [],
				text: t.effect,
				facts: t.cost ? [traitCost(t.cost)] : []
			};

		// Edicts and agendas keep their modifiers in tradition_modifier (owner_key = key; an
		// agenda's finish modifier under `<key>#finish`), a triggered one with its condition
		// (`potential_json`: ap_wanderlust's −10 % leader upkeep once a category is completed)
		const ownedMods = grouped(
			'SELECT owner_key AS owner, modifier_key AS key, modifier_value AS value, potential_json AS when_json FROM tradition_modifier ORDER BY sort_order'
		);
		for (const e of rows<{
			key: string;
			name: string | null;
			description: string | null;
			tooltip: string | null;
			length: number | null;
		}>('SELECT key, name, description, tooltip, length FROM edict'))
			out[`edict:${e.key}`] = {
				title: e.name ?? pretty(e.key),
				description: e.description,
				modifiers: ownedMods.get(e.key) ?? [],
				text: e.tooltip,
				facts: [
					e.length === -1
						? 'perpetual, until cancelled'
						: `lasts ${Math.round((e.length ?? 0) / 360)} years`
				]
			};
		// Policy options keep theirs there too (owner_key = option key).
		for (const o of rows<{ key: string; name: string | null; description: string | null }>(
			'SELECT key, name, description FROM policy_option'
		))
			out[`policy:${o.key}`] = {
				title: o.name ?? pretty(o.key),
				description: o.description,
				modifiers: ownedMods.get(o.key) ?? [],
				text: null,
				facts: []
			};
		for (const a of rows<{
			key: string;
			name: string | null;
			description: string | null;
			effect_tooltip: string | null;
			cost: number | null;
			finish_days: number | null;
		}>('SELECT key, name, description, effect_tooltip, cost, finish_days FROM council_agenda')) {
			const finish = ownedMods.get(`${a.key}#finish`);
			out[`agenda:${a.key}`] = {
				title: a.name ?? pretty(a.key),
				description: a.description,
				modifiers: ownedMods.get(a.key) ?? [],
				text: a.effect_tooltip,
				after: finish
					? {
							label: `after launch, for ${Math.round((a.finish_days ?? 0) / 360)} years`,
							modifiers: finish
						}
					: undefined,
				facts: a.cost ? [`needs ${a.cost.toLocaleString('en')} agenda progress (base)`] : []
			};
		}

		// Static modifiers a save puts on the empire (events, agendas, …): `modifier:<key>`.
		const staticMods = grouped(
			'SELECT static_key AS owner, modifier_key AS key, modifier_value AS value FROM static_modifier_modifier ORDER BY sort_order'
		);
		for (const m of rows<{
			key: string;
			name: string | null;
			description: string | null;
			tooltip: string | null;
		}>('SELECT key, name, description, tooltip FROM static_modifier'))
			out[`modifier:${m.key}`] = {
				title: m.name ?? pretty(m.key),
				description: m.description,
				modifiers: staticMods.get(m.key) ?? [],
				text: m.tooltip,
				// flavour beside what comes with it (the Starship Graveyard beside its deposit)
				facts: staticMods.has(m.key) || m.tooltip ? [] : ['no effect of its own']
			};

		// Grand Archive specimens (extractor 0.1.23): `specimen:<key>`, what it gives on display
		if (
			rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'specimen_resource'")
				.length
		) {
			const specimenMods = grouped(
				'SELECT specimen_key AS owner, modifier_key AS key, modifier_value AS value FROM specimen_modifier ORDER BY sort_order'
			);
			const conditional = new Set(
				rows<{ specimen_key: string }>(
					'SELECT DISTINCT specimen_key FROM specimen_modifier WHERE condition IS NOT NULL'
				).map((r) => r.specimen_key)
			);
			const produces = new Map<string, string[]>();
			for (const r of rows<{ specimen_key: string; resource: string; amount: number }>(
				'SELECT specimen_key, resource, amount FROM specimen_resource ORDER BY sort_order'
			))
				produces.set(r.specimen_key, [
					...(produces.get(r.specimen_key) ?? []),
					`${r.amount > 0 ? '+' : ''}${r.amount} ${pretty(r.resource)} a month`
				]);
			for (const s of rows<{
				key: string;
				name: string | null;
				category: string | null;
				rarity: string | null;
			}>('SELECT key, name, category, rarity FROM specimen'))
				out[`specimen:${s.key}`] = {
					title: s.name || pretty(s.key),
					description: null,
					modifiers: specimenMods.get(s.key) ?? [],
					text: null,
					facts: [
						`specimen: ${[s.category, s.rarity]
							.filter(Boolean)
							.map((x) => pretty(x!))
							.join(' · ')}`,
						...(produces.get(s.key) ?? []),
						...(conditional.has(s.key) ? ['some effects only under a condition'] : []),
						'while on display in a Grand Archive exhibit'
					]
				};
		}

		// subject specialisation perks (extractor 0.1.16): what the subject and what the overlord get
		if (
			rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'specialist_perk'")
				.length
		)
			for (const r of rows<{
				key: string;
				name: string | null;
				description: string | null;
				main_perk: number;
				subject_json: string | null;
				overlord_json: string | null;
			}>(
				'SELECT key, name, description, main_perk, subject_json, overlord_json FROM specialist_perk'
			)) {
				const mods = (j: string | null) =>
					Object.entries(j ? (JSON.parse(j) as Record<string, number>) : {}).map(([k, v]) =>
						modifier(k, v)
					);
				const overlord = mods(r.overlord_json);
				out[`specialistperk:${r.key}`] = {
					title: r.name ?? pretty(r.key),
					description: r.description,
					modifiers: mods(r.subject_json),
					text: null,
					...(overlord.length ? { after: { label: 'for the overlord', modifiers: overlord } } : {}),
					facts: [r.main_perk ? 'the level’s main perk' : ''].filter(Boolean)
				};
			}

		// Galactic Community resolutions: `resolution:<key>`. Their effects are the static modifier
		// of the same key (4.5.2: `modifier = { <its key> = 1 }`).
		for (const r of rows<{
			key: string;
			name: string | null;
			description: string | null;
			category: string | null;
			grp: string | null;
			level: number | null;
			target: number;
			cost: number | null;
		}>(
			`SELECT r.key, r.name, r.description, c.name AS category, g.name AS grp, r.level, r.target,
			        r.influence_cost AS cost
			 FROM resolution r LEFT JOIN resolution_category c ON c.key = r.category_key
			 LEFT JOIN resolution_group g ON g.key = c.group_key`
		))
			out[`resolution:${r.key}`] = {
				title: r.name ?? pretty(r.key),
				description: r.description,
				modifiers: staticMods.get(r.key) ?? [],
				text: null,
				facts: [
					[r.grp, r.category].filter(Boolean).join(' · '),
					r.level !== null ? `level ${r.level}` : '',
					r.target ? 'names a target empire' : '',
					r.cost !== null ? `proposing costs ${r.cost} influence` : ''
				].filter(Boolean)
			};

		// Deposits — planet features and blockers: `deposit:<key>`, with what they produce and what
		// clearing a blocker takes.
		const depositMods = grouped(
			'SELECT deposit_key AS owner, modifier_key AS key, modifier_value AS value FROM deposit_modifier'
		);
		const depositRes = new Map<string, { kind: string; resource: string; amount: number }[]>();
		for (const r of rows<{ owner: string; kind: string; resource: string; amount: number }>(
			'SELECT deposit_key AS owner, kind, resource, amount FROM deposit_resource'
		))
			depositRes.set(r.owner, [...(depositRes.get(r.owner) ?? []), r]);
		for (const d of rows<{
			key: string;
			name: string | null;
			is_blocker: number;
			clear_time: number | null;
		}>('SELECT key, name, is_blocker, clear_time FROM deposit')) {
			const res = depositRes.get(d.key) ?? [];
			const amounts = (kind: string) =>
				res
					.filter((r) => r.kind === kind)
					.map((r) => `${r.amount} ${pretty(r.resource)}`)
					.join(', ');
			out[`deposit:${d.key}`] = {
				title: (d.name ?? pretty(d.key)).replace(/^Blocker /, ''),
				description: null,
				modifiers: depositMods.get(d.key) ?? [],
				text: null,
				facts: [
					...(amounts('produces') ? [`produces ${amounts('produces')} per month`] : []),
					...(d.is_blocker
						? [`blocker: clearing takes ${d.clear_time ?? '?'} days and ${amounts('cost') || '?'}`]
						: [])
				]
			};
		}

		// Relics (extractor 0.1.29, table `relic`): `relic:<key>`, every relic, not only a
		// precursor's — an event's reward (C.A.R.E.'s Defragmentor). Its passives by condition on
		// the empire (`modifiersWhen`), its triumph as `after`.
		if (rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'relic'").length) {
			const passive = new Map<string, { modifiers: Modifier[]; when: Trigger | null }[]>();
			for (const r of rows<{ owner: string; key: string; value: number; cond: string | null }>(
				'SELECT relic_key AS owner, modifier_key AS key, modifier_value AS value, condition AS cond FROM relic_modifier ORDER BY sort_order'
			)) {
				const groups = passive.get(r.owner) ?? passive.set(r.owner, []).get(r.owner)!;
				const when = relicCondition(r.cond);
				const g = groups.find((x) => JSON.stringify(x.when) === JSON.stringify(when));
				if (g) g.modifiers.push(modifier(r.key, r.value));
				else groups.push({ modifiers: [modifier(r.key, r.value)], when });
			}
			const active = grouped(
				'SELECT relic_key AS owner, modifier_key AS key, modifier_value AS value FROM relic_active_modifier ORDER BY sort_order'
			);
			const texts = new Map<string, string[]>();
			for (const r of rows<{ owner: string; text: string; cond: string | null }>(
				'SELECT relic_key AS owner, text, condition AS cond FROM relic_passive_text ORDER BY sort_order'
			))
				texts.set(r.owner, [
					...(texts.get(r.owner) ?? []),
					r.cond ? `${r.text} (if ${r.cond})` : r.text
				]);
			for (const r of rows<{
				key: string;
				name: string | null;
				description: string | null;
				active_effect: string | null;
				active_detail: string | null;
				triumph_cooldown_days: number | null;
			}>(
				'SELECT key, name, description, active_effect, active_detail, triumph_cooldown_days FROM relic'
			)) {
				const groups = passive.get(r.key);
				const triumph = active.get(r.key) ?? [];
				const days = r.triumph_cooldown_days;
				out[`relic:${r.key}`] = {
					title: r.name ?? pretty(r.key),
					description: r.description,
					modifiers: groups?.flatMap((g) => g.modifiers) ?? [],
					...(groups?.some((g) => g.when) ? { modifiersWhen: groups } : {}),
					text: [...(texts.get(r.key) ?? []), r.active_effect].filter(Boolean).join('\n') || null,
					...(triumph.length
						? {
								after: {
									label: `Triumph${r.active_detail ? ` (${r.active_detail.replace(/\.$/, '').toLowerCase()})` : ''}`,
									modifiers: triumph
								}
							}
						: {}),
					facts: [
						'relic',
						...(days
							? [`triumph cooldown ${days % 360 ? `${days} days` : `${days / 360} years`}`]
							: [])
					]
				};
			}
		}

		// Buildings: what they cost, use and make, their jobs, their modifiers (planet-wide unless
		// marked) and the civics or origins that unlock them (data DB `building_unlock`).
		const buildingMods = new Map<string, Modifier[]>();
		for (const r of rows<{ owner: string; scope: string; key: string; value: number }>(
			'SELECT building_key AS owner, scope, modifier_key AS key, value FROM building_modifier ORDER BY sort_order'
		)) {
			const m = modifier(r.key, r.value);
			buildingMods.set(r.owner, [
				...(buildingMods.get(r.owner) ?? []),
				r.scope === 'planet' ? m : { ...m, label: `${m.label ?? pretty(m.key)} (${r.scope})` }
			]);
		}
		const buildingRes = rows<{
			building_key: string;
			kind: string;
			resource: string;
			amount: number;
		}>('SELECT building_key, kind, resource, amount FROM building_resource ORDER BY sort_order');
		const buildingJobs = rows<{ building_key: string; job: string; amount: number }>(
			'SELECT building_key, job, amount FROM building_job ORDER BY sort_order'
		);
		const unlockNames = new Map(
			rows<{ key: string; name: string | null }>(
				'SELECT key, name FROM civic UNION ALL SELECT key, name FROM origin'
			).map((r) => [r.key, r.name ?? r.key])
		);
		const buildingUnlocks = rows<{ owner_key: string; building_key: string }>(
			'SELECT owner_key, building_key FROM building_unlock'
		);
		// starbase modules and buildings (waystation modules among them): what they do at the
		// station, in the system and — a waystation's — along its whole wayline (scope
		// `waystation_network_*`, 4.5.4 common/starbase_modules/00_example.txt); a data DB before
		// extractor 2026-11-09 has none of it
		if (
			rows(
				"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'starbase_part_modifier'"
			).length
		) {
			const partMods = new Map<string, { scope: string; m: Modifier }[]>();
			for (const r of rows<{ key: string; scope: string; modifier_key: string; value: number }>(
				'SELECT key, scope, modifier_key, value FROM starbase_part_modifier WHERE trigger_json IS NULL ORDER BY key, sort_order'
			))
				partMods.set(r.key, [
					...(partMods.get(r.key) ?? []),
					{ scope: r.scope, m: modifier(r.modifier_key, r.value) }
				]);
			const partRes = rows<{ key: string; kind: string; resource: string; amount: number }>(
				'SELECT key, kind, resource, amount FROM starbase_module_resource'
			);
			for (const p of rows<{ key: string; name: string | null }>(
				'SELECT key, name FROM starbase_part'
			)) {
				const mods = partMods.get(p.key) ?? [];
				const res = (kind: string) =>
					partRes
						.filter((r) => r.key === p.key && r.kind === kind)
						.map((r) => `${r.amount} ${pretty(r.resource)}`)
						.join(', ');
				const wayline = mods.filter((x) => x.scope.startsWith('waystation_network'));
				out[`module:${p.key}`] = {
					costOf: { source: 'module', key: p.key },
					title: p.name ?? pretty(p.key),
					description: null,
					modifiers: mods.filter((x) => !x.scope.startsWith('waystation_network')).map((x) => x.m),
					text: null,
					...(wayline.length && {
						after: { label: 'along the whole wayline', modifiers: wayline.map((x) => x.m) }
					}),
					facts: [
						...(res('cost') ? [`costs ${res('cost')}`] : []),
						...(res('upkeep') ? [`upkeep ${res('upkeep')} per month`] : [])
					]
				};
			}
		}
		for (const b of rows<{ key: string; name: string | null; description: string | null }>(
			'SELECT key, name, description FROM building'
		)) {
			const res = (kind: string) =>
				buildingRes
					.filter((r) => r.building_key === b.key && r.kind === kind)
					.map((r) => `${r.amount} ${pretty(r.resource)}`)
					.join(', ');
			const jobs = buildingJobs
				.filter((j) => j.building_key === b.key)
				// a job amount is workforce: 100 = one job (workspace AGENTS.md)
				.map((j) => `${j.amount / 100} ${pretty(j.job)}`)
				.join(', ');
			const by = buildingUnlocks
				.filter((u) => u.building_key === b.key)
				.map((u) => unlockNames.get(u.owner_key) ?? u.owner_key);
			out[`building:${b.key}`] = {
				costOf: { source: 'building', key: b.key },
				title: b.name ?? pretty(b.key),
				description: b.description,
				modifiers: buildingMods.get(b.key) ?? [],
				text: null,
				facts: [
					...(res('cost') ? [`costs ${res('cost')}`] : []),
					...(res('upkeep') ? [`upkeep ${res('upkeep')} per month`] : []),
					...(res('produces') ? [`produces ${res('produces')} per month`] : []),
					...(jobs ? [`jobs: ${jobs}`] : []),
					...(by.length ? [`unlocked by ${by.join(' or ')}`] : [])
				]
			};
		}

		const techMods = grouped(
			'SELECT tech_key AS owner, modifier_key AS key, modifier_value AS value FROM technology_modifier ORDER BY sort_order'
		);
		// the research card's lines (`#lib/techCard.ts`, as the planner shows them); a data DB from
		// an extractor before 2026-11-06 has no `technology_unlock`: no unlock lines then
		const techs = rows<{
			key: string;
			label: string | null;
			description: string | null;
			area: string;
			tier: number | null;
			cost: number | null;
			prerequisites_json: string | null;
			prerequisites_any_json: string | null;
			is_rare: number | null;
			is_dangerous: number | null;
		}>(
			`SELECT t.key, t.label, t.description, t.area, t.tier, t.cost, r.prerequisites_json,
			        r.prerequisites_any_json, r.is_rare, r.is_dangerous
			 FROM technology t LEFT JOIN technology_requirement r ON r.tech_key = t.key`
		);
		const techName = new Map(techs.map((t) => [t.key, t.label ?? pretty(t.key)]));
		const nameOf = (k: string) => techName.get(k) ?? pretty(k);
		const techUnlocks = new Map<string, (TechUnlock & { when: Trigger | null })[]>();
		if (
			db
				.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'technology_unlock'")
				.get()
		) {
			// `condition_json`: the card lists it only for some empires (extractor 2026-11-27)
			const conditioned = (
				db.prepare('PRAGMA table_info(technology_unlock)').all() as { name: string }[]
			).some((c) => c.name === 'condition_json');
			for (const u of rows<TechUnlock & { tech_key: string; condition_json: string | null }>(
				`SELECT tech_key, kind, label, detail, ${conditioned ? 'condition_json' : 'NULL AS condition_json'} FROM technology_unlock ORDER BY tech_key, sort_order`
			))
				(techUnlocks.get(u.tech_key) ?? techUnlocks.set(u.tech_key, []).get(u.tech_key)!).push({
					...u,
					when: parseTrigger(u.condition_json)
				});
		}
		const needs = new Map(
			techs.map((t) => [t.key, JSON.parse(t.prerequisites_json ?? '[]') as string[]])
		);
		const leadsTo = new Map<string, string[]>();
		for (const [k, list] of needs)
			for (const p of list) (leadsTo.get(p) ?? leadsTo.set(p, []).get(p)!).push(nameOf(k));
		for (const t of techs) {
			const card = techCard({
				area: t.area,
				tier: t.tier,
				cost: t.cost,
				rare: t.is_rare === 1,
				dangerous: t.is_dangerous === 1,
				unlocks: techUnlocks.get(t.key) ?? [],
				needs: (needs.get(t.key) ?? []).map(nameOf),
				needsAny: (JSON.parse(t.prerequisites_any_json ?? '[]') as string[][]).map((g) =>
					g.map(nameOf)
				),
				leadsTo: (leadsTo.get(t.key) ?? []).sort()
			});
			const lines = (techUnlocks.get(t.key) ?? []).flatMap((u) => {
				const line = unlockLine(u);
				return line === null ? [] : [{ line, when: u.when }];
			});
			out[`tech:${t.key}`] = {
				title: t.label ?? pretty(t.key),
				description: t.description,
				modifiers: techMods.get(t.key) ?? [],
				text: card.unlocks.length ? card.unlocks.join('\n') : null,
				facts: card.facts,
				...(lines.some((l) => l.when) && { lines })
			};
		}
		// repeatable techs (not in `technology`): what each level gives, and how often it repeats
		const repeatMods = grouped(
			'SELECT tech_key AS owner, modifier_key AS key, modifier_value AS value FROM tech_repeatable_modifier ORDER BY sort_order'
		);
		for (const t of rows<{
			key: string;
			label: string | null;
			description: string | null;
			area: string;
			levels: number | null;
		}>('SELECT key, label, description, area, levels FROM tech_repeatable'))
			out[`tech:${t.key}`] = {
				title: t.label ?? pretty(t.key),
				description: t.description,
				modifiers: repeatMods.get(t.key) ?? [],
				text: null,
				facts: [t.area, repeatableLimit(t.levels).fact]
			};

		// Traditions and ascension perks: modifiers in tradition_modifier (owner_key = key).
		for (const t of rows<{
			key: string;
			name: string | null;
			description: string | null;
			tooltip: string | null;
		}>('SELECT key, name, description, tooltip FROM tradition'))
			out[`tradition:${t.key}`] = {
				title: t.name ?? pretty(t.key),
				description: t.description,
				modifiers: ownedMods.get(t.key) ?? [],
				text: t.tooltip,
				facts: []
			};
		for (const p of rows<{
			key: string;
			name: string | null;
			description: string | null;
			tooltip: string | null;
		}>('SELECT key, name, description, tooltip FROM ascension_perk'))
			out[`perk:${p.key}`] = {
				title: p.name ?? pretty(p.key),
				description: p.description,
				modifiers: ownedMods.get(p.key) ?? [],
				text: p.tooltip,
				facts: []
			};
		// their swaps (#lib/swaps.ts), under `<kind>:<swap id>`: the swap's name and text, its
		// own modifiers or, inheriting, the owner's — never the owner's text (Mastery of
		// Nature's "Unlocks Decision" is not a nomad's)
		for (const s of rows<{
			id: string;
			owner_key: string;
			name: string | null;
			description: string | null;
			tooltip: string | null;
			inherit_effects: number;
		}>('SELECT id, owner_key, name, description, tooltip, inherit_effects FROM tradition_swap')) {
			const kind = out[`perk:${s.owner_key}`] ? 'perk' : 'tradition';
			const owner = out[`${kind}:${s.owner_key}`];
			if (!owner) continue;
			const inherit = s.inherit_effects === 1;
			out[`${kind}:${s.id}`] = {
				title: s.name ?? owner.title,
				description: s.description ?? owner.description,
				modifiers: inherit ? owner.modifiers : (ownedMods.get(s.id) ?? []),
				text: s.tooltip ?? (inherit ? owner.text : null),
				facts: []
			};
		}

		const jobMods = grouped(
			'SELECT job_key AS owner, modifier AS key, value FROM job_modifier ORDER BY sort_order'
		);
		for (const j of rows<{
			key: string;
			name: string | null;
			category: string | null;
			description: string | null;
		}>('SELECT key, name, category, description FROM job'))
			out[`job:${j.key}`] = {
				title: j.name ?? pretty(j.key),
				description: j.description,
				modifiers: jobMods.get(j.key) ?? [],
				text: null,
				facts: j.category ? [j.category] : []
			};

		// The empire's identity — civics, origin, authority, ethics, government type — after the
		// planner's civics/origins/government/ethics pages (same tables). A civic's or origin's
		// `description` is the game's effects tooltip, so it goes to `text`.
		const listed = (sql: string) => {
			const out = new Map<string, string[]>();
			for (const r of rows<{ owner: string; item: string }>(sql))
				out.set(r.owner, [...(out.get(r.owner) ?? []), r.item]);
			return out;
		};
		// one line per replaced job; variants for other empire types in brackets
		const swaps = new Map<string, string[]>();
		for (const [owner, pairs] of listed(
			`SELECT source_key AS owner, coalesce(base_name, base_job) || '|' || coalesce(swapped_name, swapped_job) AS item
			 FROM job_swap ORDER BY sort_order`
		)) {
			const byBase = new Map<string, string[]>();
			for (const [base, to] of pairs.map((p) => p.split('|')))
				byBase.set(base, [...(byBase.get(base) ?? []), to]);
			swaps.set(
				owner,
				[...byBase].map(
					([base, [to, ...or]]) => `${base} → ${to}${or.length ? ` (or ${or.join(', ')})` : ''}`
				)
			);
		}
		const unlocks = listed(
			`SELECT DISTINCT u.owner_key AS owner, coalesce(b.name, u.building_key) AS item
			 FROM building_unlock u LEFT JOIN building b ON b.key = u.building_key ORDER BY item`
		);
		const traits = listed('SELECT owner_key AS owner, trait_key AS item FROM granted_trait');
		const choiceFacts = (key: string) => [
			...(swaps.get(key) ?? []).map((s) => `job: ${s}`),
			...(unlocks.get(key) ?? []).map((b) => `unlocks ${b}`),
			...(traits.get(key) ?? []).map(
				(t) => `grants trait ${pretty(t.replace(/^trait_(pc_)?/, ''))}`
			)
		];
		// the Shroud's "Add Attunement" (on every civic) after the real effects
		const attunementLast = (mods: Modifier[]) => [
			...mods.filter((m) => !m.key.includes('attunement')),
			...mods.filter((m) => m.key.includes('attunement'))
		];

		const civicMods = grouped(
			'SELECT civic_key AS owner, modifier_key AS key, modifier_value AS value FROM civic_modifier ORDER BY sort_order'
		);
		const seatMods = grouped(
			'SELECT position_key AS owner, modifier_key AS key, modifier_value AS value FROM council_position_modifier ORDER BY sort_order'
		);
		const seats = new Map(
			rows<{
				key: string;
				civic_key: string;
				name: string | null;
				leader_classes: string | null;
				effect: string | null;
			}>(
				'SELECT key, civic_key, name, leader_classes, effect FROM council_position WHERE civic_key IS NOT NULL'
			).map((s) => [s.civic_key, s])
		);
		// Leader traits: `ltrait:<key>`, each modifier labelled with where it applies and, a
		// triggered one, when. `*`: a data DB older than `potential_json` (extractor 0.1.5) has none.
		const traitRows = rows<{
			trait_key: string;
			scope: string;
			modifier_key: string;
			modifier_value: number;
			potential_json?: string | null;
		}>('SELECT * FROM leader_trait_modifier ORDER BY sort_order');
		const ltraitMods = new Map<string, Modifier[]>();
		for (const r of traitRows) {
			const m = modifier(r.modifier_key, r.modifier_value);
			const when = parseTrigger(r.potential_json ?? null);
			const where = ` (${r.scope}${when ? `, if ${describe(when)}` : ''})`;
			ltraitMods.set(r.trait_key, [
				...(ltraitMods.get(r.trait_key) ?? []),
				{ ...m, label: `${m.label ?? pretty(r.modifier_key)}${where}` }
			]);
		}
		// and what each gives in one place, flat (not per level): `ltrait-<scope>:<key>` — the game's
		// trait documentation: councilor "to country if leader is on the Council", planet / sector
		// while governing, fleet / army while commanding, modifier "to scope leader is assigned to",
		// self "to the leader itself"
		const scopeMods = new Map<string, Modifier[]>();
		for (const r of traitRows) {
			const id = `ltrait-${r.scope}:${r.trait_key}`;
			const when = parseTrigger(r.potential_json ?? null);
			scopeMods.set(id, [
				...(scopeMods.get(id) ?? []),
				{ ...modifier(r.modifier_key, r.modifier_value), ...(when && { when }) }
			]);
		}
		for (const [id, mods] of scopeMods)
			out[id] = { title: id, description: null, modifiers: mods, text: null, facts: [] };
		for (const t of rows<{
			key: string;
			name: string | null;
			description: string | null;
			leader_classes: string | null;
		}>('SELECT key, name, description, leader_classes FROM leader_trait'))
			out[`ltrait:${t.key}`] = {
				title: t.name ?? pretty(t.key),
				description: t.description,
				modifiers: ltraitMods.get(t.key) ?? [],
				text: null,
				facts: t.leader_classes ? [`for: ${t.leader_classes.replaceAll(',', ', ')}`] : []
			};
		// Every council seat: `seat:<key>`, modifiers per leader level (the government tab scales them).
		for (const p of rows<{
			key: string;
			name: string | null;
			description: string | null;
			leader_classes: string | null;
			effect: string | null;
		}>('SELECT key, name, description, leader_classes, effect FROM council_position'))
			out[`seat:${p.key}`] = {
				title: p.name ?? pretty(p.key),
				description: p.description,
				modifiers: seatMods.get(p.key) ?? [],
				text: p.effect,
				facts: [
					'modifiers per leader level',
					...(p.leader_classes ? [`for: ${p.leader_classes.replaceAll(',', ', ')}`] : [])
				]
			};
		for (const c of rows<{
			key: string;
			name: string | null;
			description: string | null;
			locked: number;
		}>('SELECT key, name, description, locked FROM civic')) {
			const seat = seats.get(c.key);
			const seatName = seat
				? `${seat.name ?? pretty(seat.key)}${seat.leader_classes ? ` (${seat.leader_classes.replaceAll(',', ', ')})` : ''}`
				: '';
			out[`civic:${c.key}`] = {
				title: c.name ?? pretty(c.key),
				description: null,
				modifiers: attunementLast(civicMods.get(c.key) ?? []),
				text:
					[c.description, seat?.effect && `Council seat ${seatName}: ${seat.effect}`]
						.filter(Boolean)
						.join('\n') || null,
				after:
					seat && seatMods.get(seat.key)
						? {
								label: `council seat ${seatName}, per leader level`,
								modifiers: seatMods.get(seat.key)!
							}
						: undefined,
				facts: [
					...(seat && !seatMods.get(seat.key) && !seat.effect ? [`council seat ${seatName}`] : []),
					...choiceFacts(c.key),
					...(c.locked ? ['cannot be changed after game start'] : [])
				]
			};
		}

		const planetNames = new Map(
			rows<{ key: string; name: string | null }>('SELECT key, name FROM planet_class').map((p) => [
				p.key,
				p.name
			])
		);
		const originMods = grouped(
			'SELECT origin_key AS owner, modifier_key AS key, modifier_value AS value FROM origin_modifier ORDER BY sort_order'
		);
		for (const o of rows<{
			key: string;
			name: string | null;
			description: string | null;
			starting_colony: string | null;
		}>('SELECT key, name, description, starting_colony FROM origin'))
			out[`origin:${o.key}`] = {
				title: o.name ?? pretty(o.key),
				description: null,
				modifiers: attunementLast(originMods.get(o.key) ?? []),
				text: o.description,
				facts: [
					...(o.starting_colony
						? [`starts on ${planetNames.get(o.starting_colony) ?? pretty(o.starting_colony)}`]
						: []),
					...choiceFacts(o.key)
				]
			};

		const authorityMods = grouped(
			'SELECT authority_key AS owner, modifier_key AS key, modifier_value AS value FROM authority_modifier ORDER BY sort_order'
		);
		for (const a of rows<{ key: string; name: string | null; description: string | null }>(
			'SELECT key, name, description FROM authority'
		))
			out[`authority:${a.key}`] = {
				title: a.name ?? pretty(a.key),
				description: a.description,
				modifiers: authorityMods.get(a.key) ?? [],
				text: null,
				facts: []
			};

		const ethicMods = grouped(
			'SELECT ethic_key AS owner, modifier_key AS key, modifier_value AS value FROM ethic_modifier ORDER BY sort_order'
		);
		const implications = listed(
			`SELECT t.ethic_key AS owner, coalesce(l.label, t.tag) AS item
			 FROM ethic_tag t LEFT JOIN ethic_tag_label l ON l.tag = t.tag ORDER BY t.sort_order`
		);
		const forbids = listed(
			`SELECT ethic_key AS owner, coalesce(option_label, option_key) AS item
			 FROM ethic_policy_restriction ORDER BY policy_key, option_key`
		);
		for (const e of rows<{ key: string; label: string | null }>('SELECT key, label FROM ethic'))
			out[`ethic:${e.key}`] = {
				title: e.label ?? pretty(e.key.replace(/^ethic_/, '')),
				description: null,
				modifiers: ethicMods.get(e.key) ?? [],
				text: (implications.get(e.key) ?? []).join('\n') || null,
				facts: forbids.get(e.key) ? [`forbids policies: ${forbids.get(e.key)!.join(', ')}`] : []
			};

		for (const g of rows<{ key: string; name: string | null }>(
			'SELECT key, name FROM government_type'
		))
			out[`gov:${g.key}`] = {
				title: g.name ?? pretty(g.key.replace(/^gov_/, '')),
				description: null,
				modifiers: [],
				text: 'The game names the government after its authority, ethics and civics.',
				facts: []
			};
		// Colony designations: what each specialises in, and the job bonus it grants.
		const designationMods = grouped(
			'SELECT colony_type_key AS owner, modifier AS key, value FROM colony_type_modifier ORDER BY sort_order'
		);
		for (const c of rows<{ key: string; name: string | null; description: string | null }>(
			'SELECT key, name, description FROM colony_type'
		))
			out[`designation:${c.key}`] = {
				title: c.name ?? pretty(c.key.replace(/^col_/, '')),
				description: c.description,
				modifiers: designationMods.get(c.key) ?? [],
				text: null,
				facts: []
			};
		// Species rights: the game's tooltip, and the modifiers each grants its pops unconditionally.
		const rightMods = grouped(
			'SELECT right_key AS owner, modifier AS key, value FROM species_right_modifier ORDER BY sort_order'
		);
		for (const r of rows<{ key: string; name: string | null; description: string | null }>(
			'SELECT key, name, description FROM species_right'
		))
			out[`right:${r.key}`] = {
				title: r.name ?? pretty(r.key),
				description: r.description,
				modifiers: rightMods.get(r.key) ?? [],
				text: null,
				facts: []
			};
		return out;
	} finally {
		db.close();
	}
}

/** The explanations a page needs, for the `<kind>:<key>` ids it shows. */
export const pick = <T>(all: Record<string, T>, ids: string[]): Record<string, T> =>
	Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]]));
