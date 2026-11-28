<script lang="ts">
	import {
		copyGameGroups,
		MENU_MODES,
		type MenuEntry,
		type MenuGroup,
		type MenuMode
	} from './menu.ts';
	import { PAGES } from './sitemap.ts';

	// ⚙ Menu: the tab bar's shape, and the editor for one's own groups (`#lib/menu.ts`). Every
	// change is saved at once through `save` (the settings page's `act`).
	let {
		mode,
		groups,
		tabs,
		save
	}: {
		mode: MenuMode;
		groups: MenuGroup[];
		tabs: { id: string; name: string }[];
		save: (patch: { menuMode?: MenuMode; menuGroups?: MenuGroup[] }) => void;
	} = $props();

	// what an entry can be: a page, one of its panels, or a custom tab — `page|panel` or `tab|id`
	const choices = $derived([
		...PAGES.filter((p) => p.menu !== false).flatMap((p) => [
			{ value: `page|${p.name}`, label: p.name },
			...p.panels.map((panel) => ({
				value: `page|${p.name}|${panel}`,
				label: `  ${p.name} › ${panel}`
			}))
		]),
		...tabs.map((t) => ({ value: `tab|${t.id}`, label: `own tab: ${t.name}` }))
	]);
	const entryOf = (value: string): MenuEntry => {
		const [kind, a, b] = value.split('|');
		return kind === 'tab' ? { tab: a } : b ? { page: a, panel: b } : { page: a };
	};
	const entryLabel = (e: MenuEntry) =>
		'tab' in e
			? `own tab: ${tabs.find((t) => t.id === e.tab)?.name ?? '(deleted)'}`
			: e.panel
				? `${e.page} › ${e.panel}`
				: e.page;

	const setGroups = (f: (gs: MenuGroup[]) => void) => {
		const next = structuredClone($state.snapshot(groups)) as MenuGroup[];
		f(next);
		save({ menuGroups: next });
	};
	const move = <T,>(list: T[], i: number, by: number) => {
		const j = i + by;
		if (j < 0 || j >= list.length) return;
		[list[i], list[j]] = [list[j], list[i]];
	};
	const addGroup = () =>
		setGroups((gs) =>
			gs.push({ id: crypto.randomUUID().slice(0, 8), name: 'new group', entries: [] })
		);
	const resetGroups = () => {
		if (confirm('Replace your groups with a copy of the game’s?'))
			save({ menuGroups: copyGameGroups() });
	};
	const button = 'rounded border px-1 text-xs disabled:opacity-30';
</script>

<p class="mb-1 text-gray-500">
	How the tab bar shows the tabs. Grouped, a group opens a menu of its pages and of single panels on
	them; a page or panel may stand in as many groups as you like. A group of one page is a plain tab.
</p>
{#each Object.entries(MENU_MODES) as [m, text] (m)}
	<label class="block">
		<input
			type="radio"
			name="menu-mode"
			checked={mode === m}
			onchange={() => save({ menuMode: m as MenuMode })}
		/>
		{text}
	</label>
{/each}

{#if mode === 'custom'}
	<div class="mt-2 flex flex-col gap-3">
		{#each groups as g, gi (g.id)}
			<div class="rounded border border-gray-300 p-2 dark:border-gray-700">
				<div class="flex flex-wrap items-center gap-1">
					<input
						class="rounded border border-gray-300 bg-transparent px-1 font-semibold dark:border-gray-700"
						value={g.name}
						aria-label="group name"
						onchange={(e) => {
							const name = e.currentTarget.value;
							setGroups((gs) => (gs[gi].name = name));
						}}
					/>
					<button
						class={button}
						disabled={gi === 0}
						onclick={() => setGroups((gs) => move(gs, gi, -1))}
					>
						↑
					</button>
					<button
						class={button}
						disabled={gi === groups.length - 1}
						onclick={() => setGroups((gs) => move(gs, gi, 1))}
					>
						↓
					</button>
					<button
						class="{button} text-red-600"
						onclick={() => setGroups((gs) => gs.splice(gi, 1))}
						title="delete this group"
					>
						delete
					</button>
				</div>
				<ul class="mt-1 ml-2">
					{#each g.entries as e, ei (ei)}
						<li class="flex items-center gap-1">
							<span class="flex-1">{entryLabel(e)}</span>
							<button
								class={button}
								disabled={ei === 0}
								onclick={() => setGroups((gs) => move(gs[gi].entries, ei, -1))}
							>
								↑
							</button>
							<button
								class={button}
								disabled={ei === g.entries.length - 1}
								onclick={() => setGroups((gs) => move(gs[gi].entries, ei, 1))}
							>
								↓
							</button>
							<button
								class="{button} text-red-600"
								onclick={() => setGroups((gs) => gs[gi].entries.splice(ei, 1))}
								title="remove from this group"
							>
								×
							</button>
						</li>
					{/each}
				</ul>
				<select
					class="mt-1 rounded border border-gray-300 bg-transparent text-sm dark:border-gray-700"
					aria-label="add a page or panel"
					value=""
					onchange={(e) => {
						const v = e.currentTarget.value;
						e.currentTarget.value = '';
						if (v) setGroups((gs) => gs[gi].entries.push(entryOf(v)));
					}}
				>
					<option value="">+ add a page or panel …</option>
					{#each choices as c (c.value)}<option value={c.value}>{c.label}</option>{/each}
				</select>
			</div>
		{/each}
		<div class="flex gap-2">
			<button class="rounded border px-2" onclick={addGroup}>+ group</button>
			<button class="rounded border px-2" onclick={resetGroups}>start again from the game’s</button>
		</div>
	</div>
{/if}
