import { describe, expect, it } from 'vitest';
import { digWarning } from './digWarnings.ts';

describe('digWarning', () => {
	it('warns about The Last Thought only', () => {
		expect(digWarning('last_thought_site')).toMatch(/fallen empire/);
		expect(digWarning('zroni_digsite_1')).toBeNull();
	});
});
