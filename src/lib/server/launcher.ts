// The packaged launcher (`release/launcher.mjs`) puts its shutdown on globalThis before it loads
// the app; `vite dev` and the tests have none, so there is nothing to stop there.
const STOP = Symbol.for('stellaris-dashboard.stop');

const launcherStop = () =>
	(globalThis as Record<symbol, unknown>)[STOP] as (() => void) | undefined;

/** Whether the dashboard can be stopped from its own pages (it runs from the launcher). */
export const stoppable = () => typeof launcherStop() === 'function';

/** Stops the dashboard a moment later, once the answer that says so has left. */
export function stopSoon(): void {
	const stop = launcherStop();
	if (stop) setTimeout(stop, 200);
}
