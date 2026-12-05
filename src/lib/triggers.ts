import { nameOf, pretty } from './format.ts';

// The extraction's normalised triggers (`*_json` columns: `{ op: and|or|not, args }` or
// `{ leaf, value, cmp? }`), read against what a save tells about the empire. Three-valued: a
// condition the save cannot answer (num_rivals, a scope like `any_neighbor_country`) is null,
// "unknown", and so is everything that hangs on it — never guessed as true or false.

export type Trigger =
	| { op: 'and' | 'or' | 'not'; args: Trigger[] }
	| { leaf: string; value: string; cmp?: string; which?: string }; // which: relative_power's `who`

/** `relative_power`'s steps, weakest first: how strong `who` is against the scope's empire. */
export const POWER_STEPS = ['pathetic', 'inferior', 'equivalent', 'superior', 'overwhelming'];

/** What the save tells about the empire, for the leaves we can answer. */
export type Facts = {
	countryType: string | null;
	government: string[]; // civics, ethics and authority
	origin: string | null;
	governmentType: string | null;
	dlcs: string[] | null;
	policyFlags: string[];
	countryFlags: string[];
	traditions: string[];
	perks: string[];
	techs: string[];
	atWar: boolean | null;
	situations: number | null; // running situations
	nomadic: boolean | null; // runs situation_nomad_economy (#lib/aiTrade.ts)
	// parameter-free scripted triggers (data DB), looked into when a leaf is one of them
	scripted?: Record<string, Trigger | null>;
	traits?: string[]; // the species' traits, where a trigger is in a species' scope (rights)
	leaderTraits?: string[]; // every trait of the empire's leaders
	edicts?: string[] | null; // active
	factions?: string[] | null; // the types of our factions
	federation?: boolean | null; // in a federation
	subject?: boolean | null; // has an overlord
	electionType?: string | null; // our authority's: democratic, oligarchic, none
	// what ethic attraction reasons look into (#lib/ethicSources.ts; null: not read)
	councilEthics?: string[] | null; // the ruler's and councilors' ethics
	governorEthics?: string[] | null;
	livingStandards?: string[] | null; // of our species
	speciesTraits?: string[] | null; // of our species
	roboticSpecies?: boolean | null; // a robotic species among ours
	// `is_individual_machine`: the founder species a machine (archetype MACHINE), not a gestalt
	individualMachine?: boolean | null;
	usesFood?: boolean | null; // `country_uses_food`: food among the monthly expenses
	jobs?: string[] | null; // worked by at least one pop
	otherOrganicSpecies?: boolean | null; // more than one organic species
	allOrganicFullCitizenship?: boolean | null;
	enslavedOrganicSpecies?: boolean | null;
	// the Galactic Community, for what resolutions test (#lib/proposable.ts)
	activeResolutions?: string[] | null; // in force (`galactic_community.passed`)
	globalFlags?: string[] | null;
	eventChains?: string[] | null; // running in our situation log (`has_event_chain`)
	galcomFormed?: boolean | null;
	galcomYears?: number | null; // whole years since the Galactic Community formed
	// `uses_ship_category`: the ship kinds our shipset builds (`bio_ship` for Biogenesis)
	shipKinds?: string[] | null;
	galcomMember?: boolean | null;
	// a federation (#lib/federationVotes.ts): the voter's, answered in its `federation` scope
	federationLaws?: string[] | null; // in force
	federationType?: string | null;
	federationLevel?: number | null;
	federationCohesion?: number | null;
	federationCohesionGrowth?: number | null; // per month
	federationFlags?: string[] | null;
	modifiers?: string[] | null; // timed modifiers in this scope (`has_modifier`)
	federationLeader?: boolean | null; // `is_federation_leader`: the president
	aiPersonality?: string | null;
	subjectCount?: number | null; // `subjects`: how many subjects the empire has
	// `relative_power = { who = <scope> value … }`: the step of that scope's empire against this one
	relativePower?: Record<string, string | null>;
	// the scopes a dotted leaf opens (`from.has_ai_personality`, `federation.federation_cohesion`)
	scopes?: Record<string, Facts>;
	// the scope's variables that outcome conditions test (`Snapshot.conditionVariables`), a missing
	// one 0 as in the game; null: not read
	variables?: Record<string, number> | null;
	// the same variables of our federation and its other members, for display only (a condition
	// the extractor cannot place in a scope: the Dismembered Cloud's coordinator)
	heldVariables?: { name: string; value: number; owner: string }[];
};

/** A `check_variable = { which value }` as the extractor writes it: an `and` of a `.which` and a
 * `.value` leaf, with the scope they share in front (`owner.`, `event_target:x.`, or none). */
export type VariableTest = { scope: string; which: string; cmp: string; value: string };

export function variableTest(t: Trigger): VariableTest | null {
	if (!('op' in t) || t.op !== 'and' || t.args.length !== 2) return null;
	const [a, b] = t.args;
	if (!('leaf' in a) || !('leaf' in b)) return null;
	const m = /^(.*?)check_variable\.which$/.exec(a.leaf);
	if (!m || b.leaf !== `${m[1]}check_variable.value`) return null;
	return { scope: m[1].replace(/\.$/, ''), which: a.value, cmp: b.cmp ?? '=', value: b.value };
}

/** Every variable name an outcome condition tests (`which`, and a `value` that names one). */
export function testedVariables(t: Trigger | null): string[] {
	if (!t) return [];
	const v = variableTest(t);
	if (v) return [v.which, ...(/^[a-z_][a-z0-9_]*$/.test(v.value) ? [v.value] : [])];
	return 'op' in t ? t.args.flatMap(testedVariables) : [];
}

/** A variable test against the scope's variables: null when they are unread or it is scoped. */
function variableHolds(v: VariableTest, f: Facts): boolean | null {
	const vars = f.variables;
	if (v.scope || !vars) return null;
	const num = (x: string) => (/^-?[\d.]+$/.test(x) ? Number(x) : (vars[x] ?? 0));
	return ordered(num(v.which), v.cmp, num(v.value));
}

const ETHICS =
	/^is_(fanatic_)?(pacifist|militarist|xenophile|xenophobe|egalitarian|authoritarian|spiritualist|materialist)$/;

const HOMICIDAL = [
	'civic_fanatic_purifiers',
	'civic_machine_terminator',
	'civic_hive_devouring_swarm',
	'civic_scorched_earth',
	'civic_hive_scorched_earth'
]; // is_homicidal (4.5.2 scripted_triggers/00_scripted_triggers.txt) without the menace perk

/** One condition's truth, or null when the save cannot tell. */
function leaf(name: string, value: string, f: Facts): boolean | null {
	const has = (list: string[] | null) => (list === null ? null : list.includes(value));
	const yes = (v: boolean | null) => (v === null ? null : value === 'no' ? !v : v);
	const auth = (a: string) => f.government.includes(a);
	switch (name) {
		case 'always':
			return value === 'yes';
		case 'has_trait':
			return f.traits ? f.traits.includes(value) : null;
		case 'has_owned_leader_trait':
			// the extraction's form of `any_owned_leader = { has_trait = X }` (enclave seats)
			return f.leaderTraits ? f.leaderTraits.includes(value) : null;
		case 'is_country_type':
			return f.countryType === null ? null : f.countryType === value;
		case 'has_ethic':
		case 'has_civic':
		case 'has_valid_civic':
		case 'has_authority':
			return has(f.government);
		case 'has_origin':
			return f.origin === null ? null : f.origin === value;
		case 'has_government':
			return f.governmentType === null ? null : f.governmentType === value;
		case 'host_has_dlc':
			return has(f.dlcs);
		case 'has_policy_flag':
			return has(f.policyFlags);
		case 'has_country_flag':
			return has(f.countryFlags);
		case 'has_tradition':
			return has(f.traditions);
		case 'has_active_tradition':
			// also a swap's own key (`tr_cybernetics_augmentation_centers`), which a save never
			// lists: held is true, otherwise unknown
			return f.traditions?.includes(value) ? true : null;
		case 'has_ascension_perk':
			return has(f.perks);
		case 'has_technology':
			return has(f.techs);
		case 'other_organic_species':
			return yes(f.otherOrganicSpecies ?? null);
		case 'all_organic_full_citizenship':
			return yes(f.allOrganicFullCitizenship ?? null);
		case 'enslaved_organic_species':
			return yes(f.enslavedOrganicSpecies ?? null);
		case 'council_leader_ethic':
			return has(f.councilEthics ?? null);
		case 'governor_ethic':
			return has(f.governorEthics ?? null);
		case 'assigned_jobs':
			return has(f.jobs ?? null);
		case 'has_living_standard':
		case 'species_has_living_standard':
			return has(f.livingStandards ?? null);
		case 'species_has_trait':
			return has(f.speciesTraits ?? null);
		case 'species_is_robotic':
			return yes(f.roboticSpecies ?? null);
		case 'has_election_type':
			return f.electionType == null ? null : f.electionType === value;
		case 'has_edict':
			return has(f.edicts ?? null);
		case 'has_faction':
			return has(f.factions ?? null);
		case 'has_federation':
			return yes(f.federation ?? null);
		case 'has_federation_law':
			return has(f.federationLaws ?? null);
		case 'has_federation_type':
			return f.federationType == null ? null : f.federationType === value;
		case 'has_federation_flag':
			return has(f.federationFlags ?? null);
		case 'has_modifier':
			return has(f.modifiers ?? null);
		case 'is_federation_leader':
			return yes(f.federationLeader ?? null);
		case 'subjects':
			return f.subjectCount == null ? null : f.subjectCount === Number(value);
		case 'has_ai_personality':
			return f.aiPersonality == null ? null : f.aiPersonality === value;
		case 'is_subject':
			return yes(f.subject ?? null);
		case 'exists':
			// `this` is the country itself (`country_uses_bio_ships`: exists = this)
			return value === 'overlord' ? (f.subject ?? null) : value === 'this' ? true : null;
		case 'uses_ship_category':
			return f.shipKinds ? f.shipKinds.includes(value) : null;
		case 'is_at_war':
			return yes(f.atWar);
		case 'is_gestalt':
			return yes(auth('auth_machine_intelligence') || auth('auth_hive_mind'));
		// scripted triggers whose bodies a save cannot answer as written (`founder_species = {…}`,
		// `resource_expenses_compare`), answered from what it says
		case 'is_individual_machine':
			return yes(f.individualMachine ?? null);
		case 'country_uses_food':
			return yes(f.usesFood ?? null);
		case 'is_machine_empire':
			return yes(auth('auth_machine_intelligence'));
		case 'is_hive_empire':
			return yes(auth('auth_hive_mind'));
		case 'is_democratic_authority':
		case 'is_oligarchic_authority':
		case 'is_imperial_authority':
		case 'is_dictatorial_authority':
			// 4.5.2 scripted_triggers/00_scripted_triggers.txt: has_authority = auth_<kind>
			return yes(auth(`auth_${name.slice(3, -'_authority'.length)}`));
		case 'is_megacorp':
			return yes(auth('auth_corporate'));
		case 'is_homicidal':
			return yes(HOMICIDAL.some(auth));
		case 'is_diplomatic':
			// 4.5.2 scripted_triggers: not homicidal, not Inward Perfection
			return yes(!HOMICIDAL.some(auth) && !auth('civic_inwards_perfection'));
		case 'is_wilderness_empire':
			return yes(f.origin === null ? null : f.origin === 'origin_wilderness');
		case 'is_nomadic':
			// built into the game; a nomad runs the nomad economy situation — the origin misses
			// most (2212.06.01: six such empires, one Nomads origin)
			return yes(f.nomadic);
		case 'is_active_resolution':
			return f.activeResolutions ? f.activeResolutions.includes(value) : null;
		case 'has_global_flag':
			return f.globalFlags ? f.globalFlags.includes(value) : null;
		case 'has_event_chain':
			return f.eventChains ? f.eventChains.includes(value) : null;
		case 'is_galactic_community_formed':
			return yes(f.galcomFormed ?? null);
		case 'is_galactic_community_member':
			return yes(f.galcomMember ?? null);
		case 'is_galactic_council_established':
			return yes(council(f));
		// custodian, emperor and council seats come with the council (4.5.2: the council forms
		// first, `galactic_council_formed`); before it, none exists — after it, the save's fields
		// for them are not known yet
		case 'is_part_of_galactic_council':
		case 'is_galactic_custodian':
		case 'has_galactic_custodian':
		case 'is_galactic_emperor':
		case 'has_galactic_emperor':
			return council(f) === false ? value === 'no' : null;
		case 'any_situation':
			// a scope we cannot look into — but with no situation running, none matches
			return f.situations === 0 ? value === 'no' : null;
		default: {
			// is_<ethic> (any tier), is_fanatic_<ethic> (fanatic or, 4.6, absolute):
			// scripted_triggers/00_scripted_triggers.txt
			const e = ETHICS.exec(name);
			if (!e) return scripted(name, value, f);
			const fanatic =
				f.government.includes(`ethic_fanatic_${e[2]}`) ||
				f.government.includes(`ethic_absolute_${e[2]}`);
			return yes(e[1] ? fanatic : fanatic || f.government.includes(`ethic_${e[2]}`));
		}
	}
}

/** A numeric condition (`num_x > 2`), where the save gives the number; else unknown. */
function compare(name: string, cmp: string, value: number, f: Facts): boolean | null {
	const n =
		name === 'is_years_since_community_formation'
			? (f.galcomYears ?? null)
			: name === 'num_ascension_perks'
				? (f.perks?.length ?? null)
				: name === 'num_tradition_categories'
					? (f.traditions?.filter((t) => t.endsWith('_adopt')).length ?? null)
					: name === 'subjects'
						? (f.subjectCount ?? null)
						: name === 'federation_cohesion'
							? (f.federationCohesion ?? null)
							: name === 'federation_cohesion_growth'
								? (f.federationCohesionGrowth ?? null)
								: name === 'federation_level'
									? (f.federationLevel ?? null)
									: null;
	return n === null ? null : ordered(n, cmp, value);
}

function ordered(n: number, cmp: string, value: number): boolean | null {
	if (Number.isNaN(value)) return null;
	switch (cmp) {
		case '>':
			return n > value;
		case '>=':
			return n >= value;
		case '<':
			return n < value;
		case '<=':
			return n <= value;
		default:
			return n === value;
	}
}

const council = (f: Facts) =>
	f.globalFlags ? f.globalFlags.includes('galactic_council_formed') : null;

// scripted triggers being looked into, so one that (indirectly) calls itself stays unknown
const inside = new Set<string>();

/** `some_scripted_trigger = yes|no`, by its body; null when it is none or calls itself. */
function scripted(name: string, value: string, f: Facts): boolean | null {
	const body = f.scripted?.[name];
	if (body === undefined || (value !== 'yes' && value !== 'no') || inside.has(name)) return null;
	inside.add(name);
	try {
		const v = evaluate(body, f);
		return v === null ? null : value === 'no' ? !v : v;
	} finally {
		inside.delete(name);
	}
}

/** Whether `t` holds for the empire: true, false, or null if the save cannot tell. */
export function evaluate(t: Trigger | null, f: Facts): boolean | null {
	if (t === null) return true;
	if ('leaf' in t) {
		const dot = t.leaf.indexOf('.');
		if (dot > 0) {
			// a test in another scope: answered there when we know it, else unknown
			const inner = f.scopes?.[t.leaf.slice(0, dot)];
			return inner ? evaluate({ ...t, leaf: t.leaf.slice(dot + 1) }, inner) : null;
		}
		if (t.leaf === 'relative_power') {
			const step = f.relativePower?.[t.which ?? ''] ?? null;
			const [a, b] = [POWER_STEPS.indexOf(step ?? ''), POWER_STEPS.indexOf(t.value)];
			return a < 0 || b < 0 ? null : ordered(a, t.cmp ?? '=', b);
		}
		return t.cmp ? compare(t.leaf, t.cmp, Number(t.value), f) : leaf(t.leaf, t.value, f);
	}
	const v = variableTest(t);
	if (v) return variableHolds(v, f);
	const vals = t.args.map((a) => evaluate(a, f));
	if (t.op === 'not') {
		// a `not` of several conditions negates their conjunction (NOT = { a b })
		const all = vals.includes(false) ? false : vals.includes(null) ? null : true;
		return all === null ? null : !all;
	}
	if (t.op === 'and') return vals.includes(false) ? false : vals.includes(null) ? null : true;
	return vals.includes(true) ? true : vals.includes(null) ? null : false;
}

// a test in a scope the extractor opened for display (`leader.has_trait`): whose it is
const SCOPES: Record<string, string> = {
	leader: 'the leader',
	from: 'the planet or site', // an anomaly's planet, a dig site's site
	any_system: 'any system',
	any_country: 'any empire',
	any_owned_planet: 'any planet of ours',
	solar_system: 'the system',
	planet: 'the planet',
	space_owner: 'the system’s owner',
	capital_scope: 'our capital',
	ship: 'the ship',
	fleet: 'the fleet'
};
const scopeName = (k: string) => SCOPES[k.toLowerCase()] ?? pretty(k);

/** A short readable form: "policy flag unrestricted wars or policy flag liberation wars". */
export function describe(t: Trigger | null, names: Record<string, string> = {}): string {
	if (t === null) return 'always';
	if ('leaf' in t) {
		const dot = t.leaf.lastIndexOf('.');
		if (dot > 0)
			return `${t.leaf.slice(0, dot).split('.').map(scopeName).join(' → ')}: ${describe({ ...t, leaf: t.leaf.slice(dot + 1) }, names)}`;
		const what = pretty(t.leaf.replace(/^(has|is)_/, ''));
		if (t.value === 'scope') return `${what} (…)`;
		if (t.cmp) return `${what} ${t.cmp} ${t.value}`;
		if (t.value === 'yes') return what;
		if (t.value === 'no') return `not ${what}`;
		return `${what} ${nameOf(names, t.value)}`;
	}
	const v = variableTest(t);
	if (v) {
		const where = v.scope ? `${v.scope.split('.').map(scopeName).join(' → ')}: ` : '';
		return `${where}variable ${v.which} ${v.cmp} ${v.value}`;
	}
	const parts = t.args.map((a) => {
		const s = describe(a, names);
		return 'op' in a && a.op !== 'not' && a.args.length > 1 ? `(${s})` : s;
	});
	if (t.op === 'not') return `not ${parts.length > 1 ? `(${parts.join(' and ')})` : parts[0]}`;
	return parts.join(t.op === 'and' ? ' and ' : ' or ');
}

export const parseTrigger = (json: string | null): Trigger | null =>
	json ? (JSON.parse(json) as Trigger) : null;
