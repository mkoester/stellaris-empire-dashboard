import type { PageDef } from './sitemap.ts';

// The search box (`SearchBox.svelte`): our own index of every page's name and its panels' titles
// (`#lib/sitemap.ts`), and the custom tabs. Page hits come first, then panel hits. Pure.

export type SearchItem =
	| { kind: 'page'; name: string; page?: PageDef; tab?: string }
	| { kind: 'panel'; name: string; panel: string; page: PageDef };

/** Every page (custom tabs as pages), then every panel, in the registry's order. */
export function buildIndex(
	pages: readonly PageDef[],
	tabs: { id: string; name: string }[]
): SearchItem[] {
	return [
		...tabs.map((t): SearchItem => ({ kind: 'page', name: t.name, tab: t.id })),
		...pages.map((page): SearchItem => ({ kind: 'page', name: page.name, page })),
		...pages.flatMap((page) =>
			page.panels.map((panel): SearchItem => ({ kind: 'panel', name: page.name, panel, page }))
		)
	];
}

/** Lower case, accents and punctuation gone: "Pops' ethics" → "pops ethics". */
export const fold = (s: string) =>
	s
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/**
 * How well `text` matches every word of the query: 3 when the text starts with the query, 2 when
 * each word starts a word of it, 1 when each word is somewhere in it, 0 when one is missing.
 */
export function score(text: string, words: string[]): number {
	const t = fold(text);
	if (!words.length || words.some((w) => !t.includes(w))) return 0;
	if (t.startsWith(words.join(' '))) return 3;
	const starts = t.split(' ');
	return words.every((w) => starts.some((s) => s.startsWith(w))) ? 2 : 1;
}

/**
 * The hits for `query`: pages by their name, then panels by their title (or by title and page
 * name together: "government policies"), each part best match first, at most `limit` in all.
 */
export function search(index: SearchItem[], query: string, limit = 20): SearchItem[] {
	const words = fold(query).split(' ').filter(Boolean);
	if (!words.length) return [];
	const rank = (kind: SearchItem['kind']) =>
		index
			.map((item, i) => {
				const s =
					item.kind === 'page'
						? score(item.name, words)
						: Math.max(score(item.panel, words), score(`${item.name} ${item.panel}`, words) && 1);
				return { item, i, s };
			})
			.filter((r) => r.item.kind === kind && r.s > 0)
			.sort((a, b) => b.s - a.s || a.i - b.i)
			.map((r) => r.item);
	return [...rank('page'), ...rank('panel')].slice(0, limit);
}
