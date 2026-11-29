import type { Trigger } from './triggers.ts';
import type { Modifier } from './types.ts';
import type { AiWeight } from './votes.ts';

// What the data DB tells about federations (extraction `federation_*`, `diplomatic_action`):
// types with their level perks, law categories with their laws, and how an AI weighs a law, a
// type and a diplomatic action. Empty from a data DB without the tables; `aiWeight` and the
// cohesion costs null from one before 2026-11-29.

export type FederationLaw = {
	name: string;
	description: string | null;
	category: string;
	potential: Trigger | null; // in the federation's scope
	allow: Trigger | null;
	types: string[] | null; // only for these federation types
	requiredCentralization: number | null;
	unlocksCentralization: number | null; // centralization laws: the level they raise it to
	cohesionGrowth: number | null; // per month while in force
	enactCohesion: number | null; // once, when it passes
	aiWeight: AiWeight | null; // how an AI member votes on it (#lib/federationVotes.ts)
};

export type FederationType = {
	name: string;
	allow: Trigger | null; // who may form it
	aiWeight: AiWeight | null; // how an AI weighs forming or switching to it
	levels: { level: number; experience: number | null; perks: string[] }[];
};

export type DiploAction = {
	base: number | null; // AI_acceptance_base_value
	allianceVote: boolean | null; // the actor's federation votes on it
	unanimous: boolean | null;
	presidentOnly: boolean | null; // requires_actor_federation_leader
	possible: Trigger | null;
	aiAcceptance: AiWeight | null; // the scripted part; the engine adds its own terms
};

/** Whom a perk's modifier applies to (extraction `federation_perk_modifier.scope`). */
export type PerkScope = 'members' | 'federation' | 'leader' | 'envoy';

export type FederationPerk = {
	name: string;
	effect: string | null; // the game's text: custom tooltip plus the modifier lines
	modifiers: (Modifier & { scope: PerkScope })[]; // empty from a data DB before them
};

export type FederationData = {
	types: Record<string, FederationType>;
	categories: Record<string, { name: string; laws: string[] }>; // in the game's order
	laws: Record<string, FederationLaw>;
	perks: Record<string, FederationPerk>;
	actions: Record<string, DiploAction>;
};

export const NO_FEDERATION_DATA: FederationData = {
	types: {},
	categories: {},
	laws: {},
	perks: {},
	actions: {}
};
