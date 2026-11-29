import { describe, expect, it } from 'vitest';
import { offered, targetLabel } from './outcomes.ts';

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
