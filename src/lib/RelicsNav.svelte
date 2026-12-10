<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	// The game's Relics window has four tabs: Relics, Collection, Vivarium, Astral Actions. Ours
	// are three pages (the vivarium is not read yet, `docs/tabs-galaxy.md`); this row links them.
	const here = $derived(page.url.pathname);
	const node = $derived(page.url.searchParams.get('node'));
</script>

<nav class="mb-3 flex gap-3 text-sm" aria-label="the game's Relics window">
	{#each [{ path: '/relics', name: 'Relics' }, { path: '/archive', name: 'Collection' }, { path: '/astral', name: 'Astral Actions' }] as const as t (t.path)}
		{#if here === t.path}
			<span class="font-semibold">{t.name}</span>
		{:else}
			<a
				class="text-blue-700 hover:underline dark:text-blue-400"
				href={node ? resolve(`${t.path}?node=${node}`) : resolve(t.path)}
			>
				{t.name}
			</a>
		{/if}
	{/each}
</nav>
