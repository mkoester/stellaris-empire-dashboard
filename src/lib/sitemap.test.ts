import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAYOUT } from './settings.ts';
import { ALL_PANEL_TITLES, PAGES, pageUrl } from './sitemap.ts';

// The registry against the pages' sources: every literal panel title (`<Panel title="…">`,
// `<h2>…</h2>`) a route or a component it imports shows is listed, and every listed one exists.
const SRC = resolve(import.meta.dirname, '..');
const LIB = join(SRC, 'lib');
const ROUTES = join(SRC, 'routes');
// routes that are no tab: redirects, the first start, custom tabs, the timeline
const NOT_PAGES = ['api', 'planet', 'setup', 'situations', 'tab', 'timeline'];

const IMPORT = /from\s+['"](#lib\/|\.{1,2}\/)([^'"]+\.svelte)['"]/g;
const TITLE = /<Panel\b[^>]*?\btitle="([^"{]+)"/g;
const H2 = /<h2\b[^>]*>\s*([^<{]+?)\s*<\/h2>/g;

function svelteFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true, recursive: true })
		.filter((e) => e.isFile() && e.name.endsWith('.svelte'))
		.map((e) => join(e.parentPath, e.name));
}

/** The literal headings of `files` and every component they import, transitively. */
function headings(files: string[]): string[] {
	const seen = new Set<string>();
	const walk = (f: string) => {
		if (seen.has(f)) return;
		seen.add(f);
		for (const [, base, rel] of readFileSync(f, 'utf8').matchAll(IMPORT)) {
			const next = base === '#lib/' ? join(LIB, rel) : resolve(dirname(f), base + rel);
			if (existsSync(next)) walk(next);
		}
	};
	files.forEach(walk);
	return [
		...new Set(
			[...seen].flatMap((f) => {
				const t = readFileSync(f, 'utf8');
				return [...t.matchAll(TITLE), ...t.matchAll(H2)].map((m) => m[1].replace(/\s+/g, ' '));
			})
		)
	];
}

const listedFor = (title: string, panels: readonly string[]) =>
	panels.some((p) => title === p || title.startsWith(`${p} `));

describe('PAGES', () => {
	it('has every route that is a tab', () => {
		const dirs = readdirSync(ROUTES, { withFileTypes: true })
			.filter((e) => e.isDirectory() && !e.name.startsWith('.') && !NOT_PAGES.includes(e.name))
			.map((e) => `/${e.name}`);
		const paths = PAGES.map((p) => p.path);
		expect(dirs.filter((d) => !paths.includes(d))).toEqual([]);
		expect(paths.filter((p) => p !== '/' && !dirs.includes(p))).toEqual([]);
	});

	for (const page of PAGES.filter((p) => p.path !== '/')) {
		it(`lists the panels of ${page.name}`, () => {
			const found = headings(svelteFiles(join(ROUTES, page.path.slice(1))));
			expect(found.filter((h) => !listedFor(h, page.panels))).toEqual([]);
			expect(page.panels.filter((p) => !found.some((h) => listedFor(h, [p])))).toEqual([]);
		});
	}

	it("titles every panel of the all tab's layout", () => {
		const ids = LAYOUT.flatMap((g) => g.panels.map((p) => p.id)).sort();
		expect(Object.keys(ALL_PANEL_TITLES).sort()).toEqual(ids);
	});

	it('has unique names', () => {
		expect(new Set(PAGES.map((p) => p.name)).size).toBe(PAGES.length);
	});
});

describe('pageUrl', () => {
	it('keeps the branch and points at a panel by its heading id', () => {
		expect(pageUrl('/government', '12', "Our pops' ethics")).toBe(
			'/government?node=12#sec-our-pops-ethics'
		);
		expect(pageUrl('/', null)).toBe('/');
	});
});
