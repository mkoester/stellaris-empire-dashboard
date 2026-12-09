import { describe, expect, it } from 'vitest';
import { pileSum } from '#lib/researchBonuses.ts';
import type { Snapshot } from '#lib/types.ts';
import { agreementLines } from './researchBonuses.ts';

// throwaway Theian Preservers 2200.07: Quantum Computing in progress, Baanthurian Council has it
const s = {
	relations: [
		{ countryId: 5, name: 'Baanthurian Council', agreements: ['embassy', 'research_agreement'] },
		{ countryId: 6, name: 'Other', agreements: ['embassy'] }
	],
	aiIntel: [
		{ countryId: 5, techsWeLack: ['tech_physics_1'] },
		{ countryId: 6, techsWeLack: ['tech_society_1'] }
	],
	progress: {
		research: [
			{ area: 'physics', tech: 'tech_physics_1', progress: 116 },
			{ area: 'society', tech: 'tech_society_1', progress: 112 }
		]
	}
} as unknown as Snapshot;

describe('agreementLines', () => {
	it('+25 % on the tech in progress a research partner has, for that tech only', () => {
		const lines = agreementLines(s);
		expect(lines).toEqual([
			expect.objectContaining({
				name: 'Research agreement (Baanthurian Council)',
				pile: 'speed',
				scope: { kind: 'tech', tech: 'tech_physics_1' },
				value: 0.25
			})
		]);
		expect(pileSum(lines, 'speed', 'physics', { key: 'tech_physics_1' })).toBe(0.25);
		expect(pileSum(lines, 'speed', 'physics', { key: 'tech_other' })).toBe(0);
	});

	// a Research Cooperative at level 2: we (1) with member 7, outside partner 5
	const coop = {
		...s,
		countryId: 1,
		relations: [
			{ countryId: 5, name: 'Baanthurian Council', agreements: ['research_agreement'] },
			{ countryId: 7, name: 'Bloomwrought', agreements: ['embassy'] }
		],
		aiIntel: [
			{ countryId: 5, techsWeLack: ['tech_physics_1', 'tech_society_1'] },
			{ countryId: 7, techsWeLack: ['tech_society_1', 'tech_engineering_1'] }
		],
		progress: {
			research: [
				{ area: 'physics', tech: 'tech_physics_1', progress: 1 },
				{ area: 'society', tech: 'tech_society_1', progress: 1 },
				{ area: 'engineering', tech: 'tech_engineering_1', progress: 1 }
			]
		},
		federation: {
			id: 3,
			members: [1, 7],
			perks: ['research_federation_passive', 'research_share_1'],
			settings: { researchAgreement: true, commercialPact: false, freeMigration: false }
		}
	} as unknown as Snapshot;
	const sharing = (value: number) => ({
		modifiers: [{ key: 'federation_research_sharing_mult', value, scope: 'federation' }]
	});
	const data = {
		federations: {
			perks: {
				research_federation_passive: sharing(0.25),
				research_share_1: sharing(0.05)
			}
		}
	} as never;

	it("a federation member's tech: the federation's sharing, the higher bonus (4.6.2)", () => {
		const lines = agreementLines(coop, data);
		const of = (tech: string) =>
			lines.filter((l) => l.scope.kind === 'tech' && l.scope.tech === tech);
		expect(of('tech_physics_1')).toEqual([
			expect.objectContaining({ name: 'Research agreement (Baanthurian Council)', value: 0.25 })
		]);
		expect(of('tech_society_1')).toEqual([
			expect.objectContaining({ name: 'Federation research sharing (Bloomwrought)', value: 0.3 })
		]);
		expect(of('tech_engineering_1')).toEqual([
			expect.objectContaining({ ref: 'federation:3', value: 0.3 })
		]);
	});

	it('without the perk data, a member still counts as a research partner', () => {
		const lines = agreementLines(coop);
		expect(
			lines.find((l) => l.scope.kind === 'tech' && l.scope.tech === 'tech_engineering_1')
		).toEqual(expect.objectContaining({ name: 'Research agreement (Bloomwrought)', value: 0.25 }));
	});

	it('another federation type: members are partners only under its research pact law', () => {
		const fed = (researchAgreement: boolean) =>
			({
				...coop,
				federation: {
					id: 4,
					members: [1, 7],
					perks: [],
					settings: { researchAgreement, commercialPact: false, freeMigration: false }
				}
			}) as unknown as Snapshot;
		const engineering = (x: Snapshot) =>
			agreementLines(x, data).filter(
				(l) => l.scope.kind === 'tech' && l.scope.tech === 'tech_engineering_1'
			);
		expect(engineering(fed(false))).toEqual([]);
		expect(engineering(fed(true))).toEqual([
			expect.objectContaining({ name: 'Research agreement (Bloomwrought)', value: 0.25 })
		]);
	});
});
