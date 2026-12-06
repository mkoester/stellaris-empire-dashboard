import type { SourceKind, TimelineNode } from './types.ts';

// The save graph. Every observed state is a node; loading an older save makes the next
// observation a child of an older node, i.e. a branch. Pure functions over the node list.

export type Observation = { kind: SourceKind; campaign: string; date: string; fingerprint: string };

export type Placement =
	| { kind: 'duplicate'; nodeId: number }
	| { kind: 'merge'; nodeId: number }
	| { kind: 'child'; parentId: number | null; ambiguous: boolean };

/**
 * Where a new observation goes, given the campaign's nodes and the current head.
 * `loadedFrom` is the node of the save the player is known to have loaded, if anything says so.
 */
export function place(
	nodes: TimelineNode[],
	headId: number | null,
	obs: Observation,
	loadedFrom: number | null = null
): Placement {
	const same = nodes.find((n) => n.fingerprint === obs.fingerprint && n.campaign === obs.campaign);
	if (same) return { kind: 'duplicate', nodeId: same.id };

	// A save just loaded comes first: the head is then the left branch's tip, and its date may well
	// be the loaded branch's next month (head 08.01, 07.01 loaded, next month 08.01 again) — merging
	// put that month on the left branch (2026-10-25).
	if (loadedFrom !== null) return { kind: 'child', parentId: loadedFrom, ambiguous: false };

	const head = nodes.find((n) => n.id === headId && n.campaign === obs.campaign);
	// The mod's monthly line and the autosave describe the same moment from two sources — one node,
	// or the second would look like a reload.
	if (head && head.date === obs.date && head.kind !== obs.kind) {
		return { kind: 'merge', nodeId: head.id };
	}
	if (!head) {
		// First observation of this campaign, or a switch from another one: attach to its newest
		// earlier node, if any — the player continued that campaign from somewhere.
		const prior = latestBefore(nodes, obs);
		return { kind: 'child', parentId: prior?.id ?? null, ambiguous: false };
	}
	// Later, or the same day as the head: the game went on (a manual save after the autosave of the
	// same date is a later state of that day, not a reload).
	if (obs.date >= head.date) return { kind: 'child', parentId: head.id, ambiguous: false };

	// Time went backwards: the player loaded an older save. Prefer a node on the current branch,
	// but nothing here proves which save it was — flag it so the UI can offer a correction.
	const onBranch = new Set(path(nodes, head.id).map((n) => n.id));
	const candidates = nodes.filter((n) => n.campaign === obs.campaign && n.date < obs.date);
	const pick = latest(candidates.filter((n) => onBranch.has(n.id))) ?? latest(candidates) ?? null;
	return { kind: 'child', parentId: pick?.id ?? null, ambiguous: true };
}

export type Splice =
	| { kind: 'duplicate'; nodeId: number }
	| { kind: 'insert'; parentId: number | null; followerId: number | null };

/**
 * Where a save of the campaign's past goes (a save archive's history, read after the fact): into
 * the path root → `tipId`, after its last node dated on or before the save, and before the node
 * that followed it there, which is then re-parented onto the new one. Nothing else moves, and the
 * order such saves are read in does not change the chain they build. Without a tip (nothing of
 * the campaign yet) the save is a root.
 */
export function splice(nodes: TimelineNode[], tipId: number | null, obs: Observation): Splice {
	const same = nodes.find((n) => n.fingerprint === obs.fingerprint && n.campaign === obs.campaign);
	if (same) return { kind: 'duplicate', nodeId: same.id };
	const main = tipId === null ? [] : path(nodes, tipId).filter((n) => n.campaign === obs.campaign);
	const i = main.findLastIndex((n) => n.date <= obs.date);
	const follower = main[i + 1];
	return {
		kind: 'insert',
		parentId: i < 0 ? null : main[i].id,
		followerId: follower && follower.date > obs.date ? follower.id : null
	};
}

/** Root → node, following parent links. */
export function path(nodes: TimelineNode[], nodeId: number): TimelineNode[] {
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const out: TimelineNode[] = [];
	const seen = new Set<number>();
	// ids may be negative (history read late, `splice`): no id stands for "no parent"
	for (
		let n = byId.get(nodeId);
		n && !seen.has(n.id);
		n = n.parentId === null ? undefined : byId.get(n.parentId)
	) {
		seen.add(n.id);
		out.push(n);
	}
	return out.reverse();
}

function latestBefore(nodes: TimelineNode[], obs: Observation) {
	return latest(nodes.filter((n) => n.campaign === obs.campaign && n.date < obs.date));
}

// Game dates are zero-padded "YYYY.MM.DD", so string order is date order.
function latest(nodes: TimelineNode[]): TimelineNode | undefined {
	return nodes.reduce<TimelineNode | undefined>(
		(best, n) =>
			!best || n.date > best.date || (n.date === best.date && n.id > best.id) ? n : best,
		undefined
	);
}

export type CampaignTip = { campaign: string; tip: number; date: string };

/**
 * One entry per campaign with the node a switch to it shows: the head for the campaign being
 * played, else the one observed last (where the player left it). Most recently observed first.
 */
export function campaignTips(nodes: TimelineNode[], headId: number | null): CampaignTip[] {
	const last = new Map<string, TimelineNode>();
	for (const n of nodes)
		if (n.id > (last.get(n.campaign)?.id ?? -Infinity)) last.set(n.campaign, n);
	const head = nodes.find((n) => n.id === headId);
	return [...last.values()]
		.sort((a, b) => b.id - a.id)
		.map((n) => (n.campaign === head?.campaign ? head : n))
		.map((n) => ({ campaign: n.campaign, tip: n.id, date: n.date }));
}
