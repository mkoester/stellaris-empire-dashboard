import { describe, expect, it } from 'vitest';
import { buildIndex, fold, score, search, type SearchItem } from './search.ts';
import { PAGES } from './sitemap.ts';

const index = buildIndex(PAGES, [{ id: 't1', name: 'Economy' }]);
const names = (hits: SearchItem[]) =>
	hits.map((h) => (h.kind === 'page' ? `page:${h.name}` : `panel:${h.panel}@${h.name}`));

describe('fold', () => {
	it('drops case, accents and punctuation', () => {
		expect(fold("Pops' Éthics — now")).toBe('pops ethics now');
	});
});

describe('score', () => {
	it('ranks a start over a word start over anywhere', () => {
		expect(score('Policies', ['pol'])).toBe(3);
		expect(score('Council agendas', ['agen'])).toBe(2);
		expect(score('Shipyards', ['yard'])).toBe(1);
		expect(score('Shipyards', ['yard', 'x'])).toBe(0);
	});
});

describe('search', () => {
	it('lists pages before panels, best match first', () => {
		const hits = names(search(index, 'pol'));
		expect(hits[0]).toBe('panel:Policies@government');
		const e = names(search(index, 'ethics'));
		expect(e[0]).toBe('page:ethics');
		expect(e.indexOf('page:ethics')).toBeLessThan(e.indexOf("panel:Our pops' ethics@ethics"));
	});
	it('finds a panel by its page and title together', () => {
		expect(names(search(index, 'government council'))).toContain('panel:Council@government');
	});
	it('finds custom tabs and settings panels', () => {
		expect(names(search(index, 'econ'))[0]).toBe('page:Economy');
		expect(names(search(index, 'folders'))).toEqual(['panel:Folders@settings']);
	});
	it('finds nothing for an empty query, and stops at the limit', () => {
		expect(search(index, '  ')).toEqual([]);
		expect(search(index, 'e', 5)).toHaveLength(5);
	});
});
