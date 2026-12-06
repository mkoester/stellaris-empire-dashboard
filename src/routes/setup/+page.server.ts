import { fail, redirect } from '@sveltejs/kit';
import { configure, setupState, status } from '#lib/server/app.ts';
import { existsSync, statSync } from 'node:fs';
import { stoppable } from '#lib/server/launcher.ts';
import { discover, isCloudDir, isGameDir, isUserDir, sandboxHint } from '#lib/server/locate.ts';
import type { Config } from '#lib/server/config.ts';
import type { Actions } from './$types';

// Picks the game's folders — the install, the user folder and, where the saves are elsewhere
// (Steam Cloud), the saves —: offers what `discover()` finds, takes any typed path that holds
// the game's files, stores them (`config.json`) and starts the dashboard.
export function load() {
	return { ...setupState(), found: discover(), stoppable: stoppable() };
}

export const actions: Actions = {
	default: async ({ request }) => {
		const form = await request.formData();
		const gameDir = String(form.get('gameDir') ?? '').trim();
		const userDir = String(form.get('userDir') ?? '').trim();
		// empty: the user folder's own `save games`
		const saveDir = String(form.get('saveDir') ?? '').trim();
		// empty: no Pdx-Unlimiter history
		const pdxuDir = String(form.get('pdxuDir') ?? '').trim();
		const parallelWorkers = Number(form.get('parallelWorkers'));
		// an unticked checkbox is not in the form
		const openBrowser = form.get('openBrowser') === 'on';
		const isFolder = (d: string) => existsSync(d) && statSync(d).isDirectory();
		const errors = {
			gameDir: isGameDir(gameDir)
				? undefined
				: 'no Stellaris install here (launcher-settings.json and common/)' + sandboxHint(gameDir),
			userDir: isCloudDir(userDir)
				? "this is Steam Cloud's folder, which holds only the saves: pick it under Saves below, and here the user folder (Documents\\Paradox Interactive\\Stellaris), where the game keeps its settings, logs, mods and the launcher's data"
				: isUserDir(userDir)
					? undefined
					: 'no Stellaris user folder here (save games/ or settings.txt)' + sandboxHint(userDir),
			saveDir:
				saveDir && !isFolder(saveDir)
					? "no such folder (the one holding your campaigns' folders)" + sandboxHint(saveDir)
					: undefined,
			pdxuDir:
				pdxuDir && !isFolder(pdxuDir)
					? "no such folder (Pdx-Unlimiter's savegames/stellaris)" + sandboxHint(pdxuDir)
					: undefined,
			parallelWorkers:
				Number.isInteger(parallelWorkers) && parallelWorkers >= 1 && parallelWorkers <= 8
					? undefined
					: 'choose between 1 and 8 save-reading workers'
		};
		if (
			errors.gameDir ||
			errors.userDir ||
			errors.saveDir ||
			errors.pdxuDir ||
			errors.parallelWorkers
		)
			return fail(400, {
				errors,
				gameDir,
				userDir,
				saveDir,
				pdxuDir,
				parallelWorkers,
				openBrowser
			});

		// `parallelCampaigns` (0.2.5-rc): every campaign is read before the start now
		const {
			saveDir: _old,
			pdxuDir: _oldArchive,
			parallelCampaigns: _gone,
			...kept
		} = setupState().config as Config & {
			parallelCampaigns?: number;
		};
		const { restart } = await configure({
			...kept,
			gameDir,
			userDir,
			parallelWorkers,
			openBrowser,
			...(saveDir ? { saveDir } : {}),
			...(pdxuDir ? { pdxuDir } : {})
		});
		if (restart) return { restart: true };
		if (status() !== 'running')
			return fail(500, {
				error: setupState().error,
				gameDir,
				userDir,
				saveDir,
				pdxuDir,
				parallelWorkers,
				openBrowser
			});
		redirect(303, '/');
	}
};
