import { Jomini } from 'jomini';
import { describe, expect, it } from 'vitest';
import { fillEmptyValues, isEmptyValueError } from './emptyValues.ts';

const bytes = (s: string) => new TextEncoder().encode(s);
const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe('fillEmptyValues', () => {
	it('fills every key with nothing after its `=`, and names the keys', () => {
		const r = fillEmptyValues(bytes('a={ b= }\nc={ "d"=\n}\ne={ f=1 g={ } }\nh={ b=}'));
		expect(text(r.text)).toBe('a={ b="" }\nc={ "d"=""\n}\ne={ f=1 g={ } }\nh={ b=""}');
		expect(r.keys).toEqual(['b', '"d"']);
		expect(r.count).toBe(3);
	});
	it('leaves quoted text alone, escaped quotes included', () => {
		const s = 'name="a= } \\" = }" x=1';
		expect(text(fillEmptyValues(bytes(s)).text)).toBe(s);
	});
	it('hands back the same bytes when there is nothing to fill', () => {
		const b = bytes('a={ b=c }');
		expect(fillEmptyValues(b)).toEqual({ text: b, keys: [], count: 0 });
	});
	it('turns what jomini refuses into what it reads', async () => {
		const j = await Jomini.initialize();
		const valid = bytes('a={ b= c=1 }'); // jomini reads it: b = c=1
		const refused = (() => {
			try {
				j.parseText(bytes('a={ b= }'));
				return null;
			} catch (e) {
				return e;
			}
		})();
		expect(isEmptyValueError(refused)).toBe(true);
		expect(j.parseText(fillEmptyValues(bytes('a={ b= }')).text)).toEqual({ a: { b: '' } });
		expect(isEmptyValueError(new Error('something else'))).toBe(false);
		expect(fillEmptyValues(valid).count).toBe(0);
	});
});
