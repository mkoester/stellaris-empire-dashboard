import { describe, expect, it } from 'vitest';
import { pactsOpen } from './country.ts';
import type { Raw } from './values.ts';

// Shaped like Roaming Cybergang autosave_2282.07.01 (4.6.2 beta): `country.<id>.flags` holds
// `establish_research_pact_with_<id>=<hour>` on the accepting side, and
// `relations_manager.relation` the pacts that hold now (`research_agreement=yes`, …).
const relation = (country: number, more: Raw = {}) => ({ country, communications: 'yes', ...more });
const countries: Record<string, Raw> = {
	'0': {
		type: 'default',
		flags: { establish_research_pact_with_5: 62959200 },
		relations_manager: {
			relation: [
				relation(5),
				relation(7),
				relation(9, { research_agreement: 'yes' }),
				relation(11),
				relation(13),
				relation(15)
			]
		}
	},
	// we accepted its proposal once
	'5': { type: 'default' },
	// it accepted ours once (16777226 since 2259.04.25)
	'7': { type: 'default', flags: { establish_research_pact_with_0: 63320496 } },
	// holds one now
	'9': { type: 'default' },
	'11': { type: 'default' },
	// a purifier signs nothing
	'13': { type: 'default', government: { civics: ['civic_fanatic_purifiers'] } },
	// C.A.R.E.: not an empire one signs with
	'15': { type: 'mechanocalibrator' },
	// no communications
	'17': { type: 'default' }
};

describe('pactsOpen', () => {
	it('leaves out who had the pact either way, who holds it, purifiers and other countries', () => {
		const open = pactsOpen(countries, 0);
		expect(open.research).toEqual([11]);
		expect(open.commercial).toEqual([5, 7, 9, 11]);
	});
});
