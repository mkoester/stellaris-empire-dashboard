import { describe, expect, it } from 'vitest';
import { campaignTips, path, place, splice, type Splice } from './timeline.ts';
import type { SourceKind, TimelineNode } from './types.ts';

const node = (
	id: number,
	date: string,
	parentId: number | null,
	campaign = 'c',
	kind: SourceKind = 'save'
): TimelineNode => ({
	id,
	kind,
	campaign,
	date,
	fingerprint: `f${id}`,
	parentId,
	ambiguous: false,
	seq: id
});
const obs = (date: string, fingerprint = 'new', campaign = 'c', kind: SourceKind = 'save') => ({
	kind,
	campaign,
	date,
	fingerprint
});

// 1 ── 2 ── 3        (main line)
//       └── 4        (branch loaded from 2)
const tree = [
	node(1, '2200.01.01', null),
	node(2, '2201.01.01', 1),
	node(3, '2202.01.01', 2),
	node(4, '2201.06.01', 2)
];

describe('place', () => {
	it('starts a campaign with a root', () => {
		expect(place([], null, obs('2200.01.01'))).toEqual({
			kind: 'child',
			parentId: null,
			ambiguous: false
		});
	});

	it('appends to the head when time moves forward', () => {
		expect(place(tree, 3, obs('2203.01.01'))).toEqual({
			kind: 'child',
			parentId: 3,
			ambiguous: false
		});
	});

	it('recognises an already-seen state, e.g. a manual save of an autosaved moment', () => {
		expect(place(tree, 3, obs('2202.01.01', 'f3'))).toEqual({ kind: 'duplicate', nodeId: 3 });
	});

	it('branches from the newest earlier node on the current branch when time goes back, flagged', () => {
		// head 3, new state at 2201.03 → loaded something ≤ 2201.03 on 1-2-3: node 2.
		expect(place(tree, 3, obs('2201.03.01'))).toEqual({
			kind: 'child',
			parentId: 2,
			ambiguous: true
		});
	});

	it('prefers the current branch over a newer node on another branch', () => {
		// head 3 (branch 1-2-3); node 4 (2201.06) is newer than 2 but on the other branch.
		expect(place(tree, 3, obs('2201.07.01'))).toEqual({
			kind: 'child',
			parentId: 2,
			ambiguous: true
		});
	});

	it('falls back to any branch when the current one has nothing earlier', () => {
		const t = [node(1, '2201.01.01', null), node(2, '2200.06.01', null)];
		expect(place(t, 1, obs('2200.07.01'))).toEqual({ kind: 'child', parentId: 2, ambiguous: true });
	});

	it('continues the head on the same date with a different state (manual save after the autosave)', () => {
		// UNE 3, 2202.05.01: the autosave, then a manual save 46 s later after acting while paused
		expect(place(tree, 3, obs('2202.01.01'))).toEqual({
			kind: 'child',
			parentId: 3,
			ambiguous: false
		});
	});

	it('trusts a known loaded save over the heuristics', () => {
		expect(place(tree, 3, obs('2201.07.01'), 4)).toEqual({
			kind: 'child',
			parentId: 4,
			ambiguous: false
		});
	});

	it('does not merge into the left branch when the loaded one reaches its date again', () => {
		// head 3 (2202.01.01), node 2 loaded, the mod's month 2202.01.01 on the new branch
		expect(place(tree, 3, obs('2202.01.01', 'log-fp', 'c', 'log'), 2)).toEqual({
			kind: 'child',
			parentId: 2,
			ambiguous: false
		});
	});

	it('merges the mod line and the autosave of the same moment into one node', () => {
		const t = [node(1, '2200.01.01', null), node(2, '2200.02.01', 1, 'c', 'log')];
		expect(place(t, 2, obs('2200.02.01', 'save-fp'))).toEqual({ kind: 'merge', nodeId: 2 });
		// the other order: autosave first, mod line second
		expect(place(tree, 3, obs('2202.01.01', 'log-fp', 'c', 'log'))).toEqual({
			kind: 'merge',
			nodeId: 3
		});
	});

	it('does not merge two saves of the same date — the later one is its own node', () => {
		expect(place(tree, 3, obs('2202.01.01', 'other-save'))).toEqual({
			kind: 'child',
			parentId: 3,
			ambiguous: false
		});
	});

	it('keeps campaigns apart', () => {
		expect(place(tree, 3, obs('2203.01.01', 'x', 'other'))).toEqual({
			kind: 'child',
			parentId: null,
			ambiguous: false
		});
	});
});

describe('path', () => {
	it('walks root → node', () => {
		expect(path(tree, 4).map((n) => n.id)).toEqual([1, 2, 4]);
	});

	it('survives a parent cycle from a bad manual correction', () => {
		const t = [node(1, '2200.01.01', 2), node(2, '2201.01.01', 1)];
		expect(path(t, 2).map((n) => n.id)).toEqual([1, 2]);
	});
});

describe('campaignTips', () => {
	// a: 1 ── 2 ── 4 (head, a reload from 2 would also do), b: 3 ── 5
	const nodes = [
		node(1, '2200.01.01', null, 'a'),
		node(2, '2201.01.01', 1, 'a'),
		node(3, '2200.01.01', null, 'b'),
		node(4, '2200.06.01', 1, 'a'),
		node(5, '2200.02.01', 3, 'b')
	];

	it('lists each campaign once, most recently observed first, at its last node', () => {
		expect(campaignTips(nodes, null)).toEqual([
			{ campaign: 'b', tip: 5, date: '2200.02.01' },
			{ campaign: 'a', tip: 4, date: '2200.06.01' }
		]);
	});

	it("takes the head for the campaign being played, even when it is not that campaign's last", () => {
		expect(campaignTips(nodes, 2).find((c) => c.campaign === 'a')).toEqual({
			campaign: 'a',
			tip: 2,
			date: '2201.01.01'
		});
	});

	it('is empty before the first observation', () => {
		expect(campaignTips([], null)).toEqual([]);
	});
});

describe('splice', () => {
	it('goes between the nodes of the path to the tip that bracket its date', () => {
		expect(splice(tree, 3, obs('2201.06.15'))).toEqual({
			kind: 'insert',
			parentId: 2,
			followerId: 3
		});
	});

	it('goes before the root, which it then precedes', () => {
		expect(splice(tree, 3, obs('2199.01.01'))).toEqual({
			kind: 'insert',
			parentId: null,
			followerId: 1
		});
	});

	it('goes after the tip, with nothing to re-parent', () => {
		expect(splice(tree, 3, obs('2203.01.01'))).toEqual({
			kind: 'insert',
			parentId: 3,
			followerId: null
		});
	});

	it('follows the tip’s path, not another branch', () => {
		// 2201.08 lies after 4 (a branch from 2) too; on the path to 3 it goes between 2 and 3
		expect(splice(tree, 3, obs('2201.08.01'))).toEqual({
			kind: 'insert',
			parentId: 2,
			followerId: 3
		});
	});

	it('goes after a node of the same date', () => {
		expect(splice(tree, 3, obs('2201.01.01'))).toEqual({
			kind: 'insert',
			parentId: 2,
			followerId: 3
		});
	});

	it('recognises a save already in the campaign', () => {
		expect(splice(tree, 3, obs('2201.01.01', 'f2'))).toEqual({ kind: 'duplicate', nodeId: 2 });
		expect(splice(tree, 3, obs('2201.01.01', 'f2', 'other'))).toMatchObject({ kind: 'insert' });
	});

	it('starts a campaign without a tip with a root', () => {
		expect(splice([], null, obs('2200.01.01'))).toEqual({
			kind: 'insert',
			parentId: null,
			followerId: null
		});
	});

	// Applies each splice the way `backfill()` does: new ids below every other, the follower moved.
	const build = (
		dates: string[],
		start: TimelineNode[],
		tip: (all: TimelineNode[]) => number | null
	) => {
		let all = start;
		for (const date of dates) {
			const s: Splice = splice(all, tip(all), obs(date, `p${date}`));
			if (s.kind !== 'insert') continue;
			const id = Math.min(0, ...all.map((n) => n.id)) - 1;
			all = [
				...all.map((n) => (n.id === s.followerId ? { ...n, parentId: id } : n)),
				{ ...node(id, date, s.parentId), fingerprint: `p${date}` }
			];
		}
		return all;
	};
	const chain = (all: TimelineNode[], tipId: number) => path(all, tipId).map((n) => n.date);

	it('builds the same chain whatever order the saves are read in', () => {
		const head = [node(1, '2203.01.01', null), node(2, '2204.01.01', 1)];
		const months = ['2200.01.01', '2201.01.01', '2202.01.01', '2203.06.01'];
		const want = [...months.slice(0, 3), '2203.01.01', '2203.06.01', '2204.01.01'];
		for (const order of [
			months,
			[...months].reverse(),
			[months[2], months[0], months[3], months[1]]
		])
			expect(
				chain(
					build(order, head, () => 2),
					2
				)
			).toEqual(want);
	});

	it('builds a chain for a campaign known only from the archive, its latest date the tip', () => {
		const latestTip = (all: TimelineNode[]) =>
			all.length ? all.reduce((a, b) => (b.date > a.date ? b : a)).id : null;
		const months = ['2201.01.01', '2200.01.01', '2203.01.01', '2202.01.01'];
		const all = build(months, [], latestTip);
		expect(chain(all, latestTip(all)!)).toEqual([...months].sort());
	});
});

describe('path and campaignTips with negative ids', () => {
	it('takes a root for a root, though a node -1 exists', () => {
		const all = [
			node(-1, '2199.01.01', null),
			node(1, '2200.01.01', -1),
			node(2, '2201.01.01', null)
		];
		expect(path(all, 2).map((n) => n.id)).toEqual([2]);
		expect(path(all, 1).map((n) => n.id)).toEqual([-1, 1]);
	});

	it('lists a campaign whose nodes all have negative ids', () => {
		expect(
			campaignTips([node(-2, '2200.01.01', null, 'a'), node(-1, '2201.01.01', -2, 'a')], null)
		).toEqual([{ campaign: 'a', tip: -1, date: '2201.01.01' }]);
	});
});
