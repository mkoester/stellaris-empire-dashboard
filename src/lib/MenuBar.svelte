<script lang="ts">
	import { resolve } from '$app/paths';
	import { afterNavigate } from '$app/navigation';
	import {
		GAME_GROUPS,
		groupActive,
		shownGroups,
		singlePage,
		type MenuGroup,
		type MenuItem,
		type MenuMode
	} from './menu.ts';
	import { isActive, pageUrl, type PageDef } from './sitemap.ts';

	// The tab bar's tabs (⚙ Menu): every tab in a row as ever, or groups that open a menu of their
	// pages and panels — the game's sidebar groups or one's own (`#lib/menu.ts`). The layout keeps
	// what follows the tabs (⚙, game, theme, …).
	let {
		mode,
		groups,
		pages,
		tabs,
		path,
		node,
		label,
		dim,
		hint,
		alerts
	}: {
		mode: MenuMode;
		groups: MenuGroup[];
		pages: readonly PageDef[];
		tabs: { id: string; name: string }[];
		path: string;
		node: string | null;
		/** a page's name as the tab shows it (a nomad's expansion is "roaming") */
		label: (name: string) => string;
		/** why a page has nothing to show yet, or null */
		dim: (name: string) => string | null;
		/** a page's title otherwise */
		hint: (name: string) => string | undefined;
		/** the planner's goals that need attention */
		alerts: number;
	} = $props();

	const href = (path: string, panel?: string) =>
		resolve(...([pageUrl(path, node, panel)] as Parameters<typeof resolve>));
	const tabHref = (id: string) =>
		node ? resolve(`/tab/[id]?node=${node}`, { id }) : resolve('/tab/[id]', { id });
	const itemHref = (i: MenuItem) => (i.tab ? tabHref(i.tab) : href(i.page!.path, i.panel));

	const tab = (active: boolean) =>
		`rounded-t border-b-2 px-3 py-1 ${active ? 'border-blue-500 font-semibold' : 'border-transparent text-gray-500 hover:text-current'}`;

	const shown = $derived(
		mode === 'flat'
			? []
			: shownGroups(mode === 'game' ? GAME_GROUPS : groups, {
					pages: pages.filter((p) => p.menu !== false),
					tabs,
					path
				})
	);
	const hasPlanner = (items: MenuItem[]) => items.some((i) => i.name === 'planner' && !i.panel);
	// a group is dimmed when every page in it is
	const groupDim = (items: MenuItem[]) =>
		items.every((i) => i.page && dim(i.name)) ? 'nothing to show yet in any of these' : null;

	let open = $state<string | null>(null);
	afterNavigate(() => (open = null));
	// A mouse opens a group's menu by hovering it, and closes it a moment after leaving both the
	// button and the menu (the gap between them, or a slip of the hand, keeps it); a touch opens and
	// closes it by tapping.
	let closing = 0;
	function enter(e: PointerEvent, id: string) {
		if (e.pointerType !== 'mouse') return;
		clearTimeout(closing);
		open = id;
	}
	function leave(e: PointerEvent, id: string) {
		if (e.pointerType !== 'mouse') return;
		clearTimeout(closing);
		closing = window.setTimeout(() => open === id && (open = null), 250);
	}
	function outside(e: PointerEvent) {
		if (open && !(e.target as Element).closest('[data-menu]')) open = null;
	}
</script>

<svelte:window onpointerdown={outside} onkeydown={(e) => e.key === 'Escape' && (open = null)} />

{#snippet alert()}
	<span
		class="ml-1 rounded bg-red-600 px-1 text-[11px] font-semibold text-white"
		title="goals no longer possible, or avoided ones that happened"
	>
		⚠ {alerts}
	</span>
{/snippet}

{#if mode === 'flat'}
	{#each tabs as t (t.id)}
		<a class={tab(path === `/tab/${t.id}`)} href={tabHref(t.id)}>{t.name}</a>
	{/each}
	{#each pages.filter((p) => p.menu !== false) as p (p.name)}
		{@const why = dim(p.name)}
		<a
			class="{tab(isActive(p, path))} {why ? 'opacity-50' : ''}"
			href={href(p.path)}
			title={why ? `nothing to show yet: ${why}` : hint(p.name)}
		>
			{label(p.name)}{#if p.name === 'planner' && alerts}{@render alert()}{/if}
		</a>
	{/each}
{:else}
	{#each shown as g (g.id)}
		{@const one = singlePage(g)}
		{#if one}
			{@const why = one.page && dim(one.name)}
			<a
				class="{tab(one.active)} {why ? 'opacity-50' : ''}"
				href={itemHref(one)}
				title={why ? `nothing to show yet: ${why}` : one.page && hint(one.name)}
			>
				<!-- the group's name, if it gave the page one of its own -->
				{g.id !== 'own-tabs' && g.name !== one.name
					? g.name
					: one.page
						? label(one.name)
						: one.name}{#if one.name === 'planner' && alerts}{@render alert()}{/if}
			</a>
		{:else}
			{@const why = groupDim(g.items)}
			<span
				class="relative"
				data-menu
				role="presentation"
				onpointerenter={(e) => enter(e, g.id)}
				onpointerleave={(e) => leave(e, g.id)}
			>
				<button
					type="button"
					class="{tab(groupActive(g, path))} {why ? 'opacity-50' : ''} cursor-pointer"
					aria-haspopup="menu"
					aria-expanded={open === g.id}
					title={why ?? undefined}
					onclick={(e) =>
						(open =
							(e instanceof PointerEvent && e.pointerType === 'mouse') || open !== g.id
								? g.id
								: null)}
				>
					{g.name}{#if g.key}<span class="ml-1 text-[10px] text-gray-400">
							{g.key}
						</span>{/if}{#if hasPlanner(g.items) && alerts}{@render alert()}{/if}
					<span class="text-[10px] text-gray-400">▾</span>
				</button>
				{#if open === g.id}
					<div
						role="menu"
						class="absolute top-full left-0 z-40 mt-px flex min-w-48 flex-col rounded-b border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-800 dark:bg-gray-950"
					>
						{#each g.items as i, n (n)}
							{@const why = i.page && !i.panel ? dim(i.name) : null}
							<a
								role="menuitem"
								class="px-3 py-0.5 whitespace-nowrap hover:bg-gray-100 dark:hover:bg-gray-800 {i.active
									? 'font-semibold'
									: ''} {why ? 'opacity-50' : ''} {i.panel
									? 'pl-6 text-gray-600 dark:text-gray-400'
									: ''}"
								href={itemHref(i)}
								title={why ? `nothing to show yet: ${why}` : undefined}
							>
								<!-- a panel under its own page needs no "on …" -->
								{#if i.panel}{i.panel}{#if g.items[n - 1]?.name !== i.name}<span
											class="ml-1 text-[11px] text-gray-400"
										>
											{`on ${label(i.name)}`}
										</span>{/if}{:else}{i.page
										? label(i.name)
										: i.name}{#if i.name === 'planner' && alerts}{@render alert()}{/if}{/if}
							</a>
						{/each}
					</div>
				{/if}
			</span>
		{/if}
	{/each}
{/if}
