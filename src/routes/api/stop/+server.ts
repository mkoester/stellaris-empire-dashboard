import { error } from '@sveltejs/kit';
import { stopSoon, stoppable } from '#lib/server/launcher.ts';

// Stops the packaged dashboard (Settings → Stop): started from a menu entry it has no window to
// close. Only from the computer it runs on (`guard.ts`).
export function POST() {
	if (!stoppable()) error(404, 'only the packaged dashboard can be stopped from here');
	stopSoon();
	return new Response(null, { status: 204 });
}
