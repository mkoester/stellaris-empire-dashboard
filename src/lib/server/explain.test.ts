import { describe, expect, it } from 'vitest';
import { relicCondition } from './explain.ts';

describe('relicCondition', () => {
	it('reads the extractor’s tests, and keeps what it cannot', () => {
		expect(relicCondition('is_machine_empire = yes')).toEqual({
			leaf: 'is_machine_empire',
			value: 'yes'
		});
		expect(relicCondition('is_wilderness_empire = no, is_nomadic = no')).toEqual({
			op: 'and',
			args: [
				{ leaf: 'is_wilderness_empire', value: 'no' },
				{ leaf: 'is_nomadic', value: 'no' }
			]
		});
		// data DB relic_modifier, 4.6.1 beta: an OR and a cut-off NOT
		expect(relicCondition('(is_machine_empire = yes OR is_wilderness_empire = yes)')).toBeNull();
		expect(relicCondition('is_nomadic = yes, NOT')).toBeNull();
		expect(relicCondition(null)).toBeNull();
	});
});
