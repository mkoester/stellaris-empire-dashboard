import type { FederationData } from './federationData.ts';
import { pretty } from './format.ts';
import type { Federation } from './types.ts';

// What changed in our federation between two saves, for the milestones (`federation` kind) and
// the federation tab's history: a law in force changed (a vote passed), a category's cooldown
// began with its law unchanged (≈ a vote failed: the game starts the cooldown on every vote,
// FEDERATION_VOTE_RESUBMIT_DELAY aside — an assumption, docs/open-points.md), the presidency
// changed hands, a level gained or lost with its perks, members and associates joining or
// leaving, and joining or leaving a federation. `nameOf` names only empires we talk to. Pure.

export type FedChange = {
	what: 'law' | 'vote-failed' | 'president' | 'level' | 'member' | 'federation';
	label: string;
	on?: string; // the day it happened, where the save tells (a presidency: `last_succession_date`)
};

const COOLDOWN = /^federation_law_category_(.+)_cooldown$/;

export function federationChanges(
	a: Federation,
	b: Federation,
	fd: Pick<FederationData, 'laws' | 'categories' | 'perks'>,
	nameOf: (id: number) => string
): FedChange[] {
	if (a.id !== b.id)
		return [{ what: 'federation', label: `federation: now in ${b.name} (left ${a.name})` }];
	const law = (k: string) => fd.laws[k]?.name ?? pretty(k);
	const category = (k: string) => fd.categories[k]?.name ?? pretty(k.replace(/^law_category_/, ''));
	const out: FedChange[] = [];
	for (const [cat, now] of Object.entries(b.laws)) {
		const before = a.laws[cat];
		if (before !== undefined && before !== now)
			out.push({
				what: 'law',
				label: `federation law passed: ${category(cat)}: ${law(before)} → ${law(now)}`
			});
	}
	const cooling = (f: Federation) =>
		new Map(
			f.cooldowns.flatMap((c) => {
				const m = COOLDOWN.exec(c.modifier);
				return m ? [[`law_category_${m[1]}`, c.until] as const] : [];
			})
		);
	const [ca, cb] = [cooling(a), cooling(b)];
	for (const [cat, until] of cb)
		if (ca.get(cat) !== until && a.laws[cat] === b.laws[cat])
			out.push({
				what: 'vote-failed',
				label: `≈ federation vote failed: ${category(cat)} (stays ${law(b.laws[cat] ?? '?')})`
			});
	if (a.president !== b.president)
		out.push({
			what: 'president',
			label: `federation president: ${nameOf(b.president)}`,
			...(b.succession.last && b.succession.last !== a.succession.last
				? { on: b.succession.last }
				: {})
		});
	if (a.level !== b.level) {
		const gained = b.perks.filter((p) => !a.perks.includes(p)).map((p) => fd.perks[p]?.name ?? p);
		out.push({
			what: 'level',
			label: `federation level ${b.level}${gained.length ? `: ${gained.join(', ')}` : ''}`
		});
	}
	const joined = (x: number[], y: number[]) => y.filter((id) => !x.includes(id));
	for (const id of joined(a.members, b.members))
		out.push({ what: 'member', label: `federation member joined: ${nameOf(id)}` });
	for (const id of joined(b.members, a.members))
		out.push({ what: 'member', label: `federation member left: ${nameOf(id)}` });
	for (const id of joined(a.associates, b.associates))
		out.push({ what: 'member', label: `federation associate joined: ${nameOf(id)}` });
	for (const id of joined(b.associates, a.associates))
		out.push({ what: 'member', label: `federation associate left: ${nameOf(id)}` });
	return out;
}
