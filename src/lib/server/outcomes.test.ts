import { describe, expect, it } from 'vitest';
import { offered, pickedOption, resolvedEvents, targetLabel } from './outcomes.ts';
import type { OutcomeNode } from '#lib/outcomes.ts';

describe('targetLabel', () => {
	// an empire we only met is named as we know it; one we never met, and a species not ours, not at all
	const save = {
		countryId: 0,
		empireName: 'Roaming Cybergang',
		relations: [
			{ countryId: 34, name: 'Indomitable Myrran Aspiration', contact: true },
			{ countryId: 7, name: 'Unknown Ships', contact: true },
			{ countryId: 9, name: 'Secret Realm', contact: false }
		],
		species: [{ id: '16777224', name: 'Kilik', cls: 'ART', traits: [], pops: 12 }]
	} as unknown as Parameters<typeof targetLabel>[1];
	const t = (type: string, id: number) => ({ name: 'x', type, id });

	it('names us, empires we met and our species', () => {
		expect(targetLabel(t('country', 0), save)).toBe('Roaming Cybergang');
		expect(targetLabel(t('country', 34), save)).toBe('Indomitable Myrran Aspiration');
		expect(targetLabel(t('country', 7), save)).toBe('Unknown Ships');
		expect(targetLabel(t('species', 16777224), save)).toBe('Kilik');
	});

	it('names nothing else', () => {
		expect(targetLabel(t('country', 9), save)).toBeNull();
		expect(targetLabel(t('country', 12), save)).toBeNull();
		expect(targetLabel(t('species', 5), save)).toBeNull();
		expect(targetLabel(t('planet', 1), save)).toBeNull();
		expect(targetLabel(t('country', 0), null)).toBeNull();
	});
});

describe('offered', () => {
	it("keeps an open window's options whose condition holds or is unknown", () => {
		const f = { countryFlags: ['boring_humanoid_choice'] } as unknown as Parameters<
			typeof offered
		>[1];
		const opt = (name: string, flag?: string) => ({
			name,
			cond: !!flag,
			...(flag ? { c: { leaf: 'has_country_flag', value: flag } } : {}),
			e: []
		});
		const [ev] = offered(
			[
				{
					t: 'event',
					id: 'bio.3220',
					title: 'Genetic Entertainment',
					e: [],
					o: [
						opt('humanoid', 'boring_humanoid_choice'),
						opt('reptilian', 'boring_reptilian_choice'),
						opt('refuse')
					]
				}
			],
			f
		);
		expect(ev.t === 'event' && ev.o.map((o) => o.name)).toEqual(['humanoid', 'refuse']);
	});
});

// bio.3220's options as extracted (16 blocks, no merges) and one with merged alike options
const opt = (name: string, n?: number[]) => ({ name, cond: false, e: [], ...(n ? { n } : {}) });
const genetic: OutcomeNode[] = [
	{
		t: 'event',
		id: 'bio.3220',
		title: 'Genetic Entertainment',
		e: [],
		o: [...Array.from({ length: 15 }, (_, i) => opt(`modification ${i}`)), opt('refuse')]
	}
];

describe('pickedOption', () => {
	it('names the option at the history index', () => {
		expect(pickedOption(genetic, 15)).toBe('refuse');
		expect(pickedOption(genetic, 0)).toBe('modification 0');
		expect(pickedOption(genetic, -22)).toBeNull();
		expect(pickedOption(undefined, 0)).toBeNull();
	});
	it('through merged options by their file indices', () => {
		const merged: OutcomeNode[] = [
			{
				t: 'event',
				id: 'x.1',
				title: 'X',
				e: [],
				o: [opt('Excellent.', [0, 1, 3]), opt('No.', [2])]
			}
		];
		expect(pickedOption(merged, 3)).toBe('Excellent.');
		expect(pickedOption(merged, 2)).toBe('No.');
	});
});

describe('resolvedEvents', () => {
	const data = {
		outcomeTrees: { anomaly: {}, project: {}, dig_site: {}, event: { 'bio.3220': genetic } },
		identityNames: {}
	};
	const opts = {
		anomalySpoilers: false,
		projectSpoilers: false,
		digSiteSpoilers: false,
		eventSpoilers: false
	};
	const snap = (
		date: string,
		last: number,
		open: boolean,
		picks: { instance: number; option: number; human: number }[]
	) => ({
		kind: 'save' as const,
		date,
		openEvents: open ? [{ id: 'bio.3220', instance: 1726, targets: [] }] : [],
		eventPicks: { last, picks }
	});
	it('names a window a save caught open, with the choice a later save holds', () => {
		const r = resolvedEvents(
			[
				// 1720: chosen before the first save read; 1725: after it, in a window no save caught
				snap('2239.12.01', 1724, false, [{ instance: 1720, option: 0, human: 1 }]),
				snap('2240.01.01', 1726, true, [
					{ instance: 1720, option: 0, human: 1 },
					{ instance: 1725, option: 0, human: 1 }
				]),
				snap('2240.02.01', 1726, false, [
					{ instance: 1725, option: 0, human: 1 },
					{ instance: 1726, option: 15, human: 1 }
				])
			],
			data,
			opts,
			null,
			null
		);
		expect(r.rows.map((x) => [x.id, x.date, x.pick?.name])).toEqual([
			['bio.3220', '2240.01.01', 'refuse']
		]);
		expect(r.rows[0].tree).toBeNull(); // behind eventSpoilers
		expect([r.unnamed, r.since]).toEqual([1, '2239.12.01']);
	});
	it('an open window without a choice yet', () => {
		const r = resolvedEvents([snap('2240.01.01', 1726, true, [])], data, opts, null, null);
		expect(r.rows[0].pick).toBeNull();
	});
	it('two windows of one event open at one save are two rows, told apart by instance', () => {
		// action.11 twice at 2232.02.12 (roamingcybergang, 4.6.1 beta): keyed by id + date, the
		// panel threw each_key_duplicate in the browser and the all tab turned into a 500
		const s = {
			...snap('2240.01.01', 1727, false, []),
			openEvents: [
				{ id: 'bio.3220', instance: 1726, targets: [] },
				{ id: 'bio.3220', instance: 1727, targets: [] }
			]
		};
		const r = resolvedEvents([s], data, opts, null, null);
		expect(r.rows.map((x) => [x.id, x.date, x.instance])).toEqual([
			['bio.3220', '2240.01.01', 1727],
			['bio.3220', '2240.01.01', 1726]
		]);
	});
});
