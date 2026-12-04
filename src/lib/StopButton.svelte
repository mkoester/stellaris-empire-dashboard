<script lang="ts">
	import { resolve } from '$app/paths';

	// Stops the packaged dashboard (`/api/stop`): started from a menu entry, it has no window to close.
	let stopped = $state(false);
	let failure = $state('');
	const stop = async () => {
		failure = '';
		const r = await fetch(resolve('/api/stop'), { method: 'POST' }).catch(() => null);
		if (r?.ok) stopped = true;
		else failure = r ? `${r.status} ${await r.text()}` : 'no answer';
	};
</script>

{#if stopped}
	<p>The dashboard has stopped. You can close this tab; start it again from its menu entry.</p>
{:else}
	<p class="mb-1 text-gray-500">Ends the dashboard. Only possible on the computer it runs on.</p>
	<button class="rounded border border-gray-300 px-2 dark:border-gray-700" onclick={stop}>
		stop the dashboard
	</button>
	{#if failure}<p class="mt-2 text-red-600">Not stopped: {failure}</p>{/if}
{/if}
