import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Physical cores, which Node does not report: `os.cpus()` and `os.availableParallelism()` count
// hardware threads (16 on an 8-core Ryzen with SMT). Read once, from what each OS offers; null
// where that fails.

const SYS_CPU = '/sys/devices/system/cpu';

/** The cores among Linux's per-thread sibling lists (`core_cpus_list`): one list per core. */
export const coresOfSiblings = (lists: string[]): number =>
	new Set(lists.map((l) => l.trim()).filter(Boolean)).size;

function linuxCores(): number | null {
	const lists: string[] = [];
	for (const cpu of readdirSync(SYS_CPU).filter((d) => /^cpu\d+$/.test(d))) {
		const topology = join(SYS_CPU, cpu, 'topology');
		for (const file of ['core_cpus_list', 'thread_siblings_list']) {
			try {
				lists.push(readFileSync(join(topology, file), 'utf8'));
				break;
			} catch {
				// an older kernel names it `thread_siblings_list`
			}
		}
	}
	return lists.length ? coresOfSiblings(lists) : null;
}

const command = (cmd: string, args: string[]) => {
	const n = Number(execFileSync(cmd, args, { encoding: 'utf8', timeout: 5000 }).trim());
	return Number.isInteger(n) && n > 0 ? n : null;
};

function readCores(platform: string): number | null {
	try {
		if (platform === 'linux') return linuxCores();
		if (platform === 'darwin') return command('sysctl', ['-n', 'hw.physicalcpu']);
		if (platform === 'win32')
			return command('powershell.exe', [
				'-NoProfile',
				'-Command',
				'(Get-CimInstance Win32_Processor | Measure-Object -Property NumberOfCores -Sum).Sum'
			]);
	} catch {
		// unknown
	}
	return null;
}

let cached: number | null | undefined;

/** The machine's physical cores, or null when the OS does not say. */
export function physicalCores(): number | null {
	if (cached === undefined) cached = readCores(process.platform); // null too is an answer
	return cached;
}
