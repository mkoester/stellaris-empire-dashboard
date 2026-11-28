<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { buildIndex, search, type SearchItem } from './search.ts';
	import { pageUrl, type PageDef } from './sitemap.ts';

	// The search box in the tab bar: pages by name, then panels by title (`#lib/search.ts`). `/` or
	// Ctrl+K focuses it; ↑ ↓ pick a hit, Enter opens it, Esc leaves.
	let {
		pages,
		tabs,
		node,
		label,
		dim
	}: {
		pages: readonly PageDef[];
		tabs: { id: string; name: string }[];
		node: string | null;
		label: (name: string) => string;
		dim: (name: string) => string | null;
	} = $props();

	const index = $derived(buildIndex(pages, tabs));
	let query = $state('');
	let at = $state(0);
	let focused = $state(false);
	let input = $state<HTMLInputElement>();
	const hits = $derived(search(index, query));
	const pageHits = $derived(hits.filter((h) => h.kind === 'page'));
	const panelHits = $derived(hits.filter((h) => h.kind === 'panel'));

	const hrefOf = (h: SearchItem) =>
		h.kind === 'page' && h.tab
			? node
				? resolve(`/tab/[id]?node=${node}`, { id: h.tab })
				: resolve('/tab/[id]', { id: h.tab })
			: resolve(
					...([pageUrl(h.page!.path, node, h.kind === 'panel' ? h.panel : undefined)] as Parameters<
						typeof resolve
					>)
				);

	async function open(h: SearchItem) {
		query = '';
		input?.blur();
		await goto(hrefOf(h));
	}

	function keys(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') at = Math.min(at + 1, hits.length - 1);
		else if (e.key === 'ArrowUp') at = Math.max(at - 1, 0);
		else if (e.key === 'Enter' && hits[at]) void open(hits[at]).catch(console.error);
		else if (e.key === 'Escape') {
			query = '';
			input?.blur();
		} else return;
		e.preventDefault();
	}

	// `/` (outside a field) or Ctrl+K from anywhere
	function global(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		const typing = t.closest('input, textarea, select, [contenteditable]');
		if ((e.key === '/' && !typing) || (e.key === 'k' && (e.ctrlKey || e.metaKey))) {
			e.preventDefault();
			input?.focus();
		}
	}
</script>

<svelte:window onkeydown={global} />

{#snippet hit(h: SearchItem, n: number)}
	{@const why = h.kind === 'page' && h.page ? dim(h.name) : null}
	<a
		role="option"
		aria-selected={n === at}
		class="block px-3 py-0.5 whitespace-nowrap {n === at ? 'bg-gray-100 dark:bg-gray-800' : ''} {why
			? 'opacity-50'
			: ''}"
		href={hrefOf(h)}
		title={why ? `nothing to show yet: ${why}` : undefined}
		onpointerenter={() => (at = n)}
		onpointerdown={(e) => e.preventDefault()}
		onclick={() => (query = '')}
	>
		{#if h.kind === 'panel'}{h.panel}<span class="ml-1 text-[11px] text-gray-400">
				{`on ${label(h.name)}`}
			</span>{:else}{h.page ? label(h.name) : h.name}{#if h.tab}<span
					class="ml-1 text-[11px] text-gray-400"
				>
					own tab
				</span>{/if}{/if}
	</a>
{/snippet}

<span class="relative pb-1">
	<input
		bind:this={input}
		bind:value={query}
		type="search"
		placeholder="search  /"
		aria-label="Search pages and panels"
		class="w-32 rounded border border-gray-300 bg-transparent px-1 text-sm focus:w-56 dark:border-gray-700"
		oninput={() => (at = 0)}
		onkeydown={keys}
		onfocus={() => (focused = true)}
		onblur={() => (focused = false)}
	/>
	{#if focused && query.trim()}
		<div
			role="listbox"
			class="absolute top-full left-0 z-40 mt-1 max-h-[70vh] min-w-64 overflow-y-auto rounded border border-gray-200 bg-white py-1 text-sm shadow-lg dark:border-gray-800 dark:bg-gray-950"
		>
			{#if !hits.length}
				<p class="px-3 text-gray-500">nothing found</p>
			{/if}
			{#if pageHits.length}
				<p class="px-3 text-[11px] text-gray-400 uppercase">pages</p>
				{#each pageHits as h, n (n)}{@render hit(h, n)}{/each}
			{/if}
			{#if panelHits.length}
				<p class="px-3 pt-1 text-[11px] text-gray-400 uppercase">panels</p>
				{#each panelHits as h, n (n)}{@render hit(h, pageHits.length + n)}{/each}
			{/if}
		</div>
	{/if}
</span>
