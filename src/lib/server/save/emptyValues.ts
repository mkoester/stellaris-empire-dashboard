// A key with nothing after its `=` (`name= }`): jomini refuses the whole save ("encountered '}'
// for object value"). A player's 4.5 saves had such keys, in two campaigns, deep in the gamestate
// (2026-11-28, which key is not known yet). Until it is, a save that fails so is read again with
// each empty value as `""`: `= }` is never valid, so nothing that was there changes. Pure.

const EQ = 0x3d; // =
const CLOSE = 0x7d; // }
const QUOTE = 0x22; // "
const BACKSLASH = 0x5c;
const isSpace = (b: number) => b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d;

/** Whether a parse error is the one an empty value gives. */
export const isEmptyValueError = (e: unknown) =>
	/encountered '\}' for object value/.test(String((e as Error)?.message ?? e));

/**
 * `text` with `""` after every `=` that is followed (spaces aside) by `}`, outside quoted strings,
 * and the keys that had it (each once, at most `max`); the same array when there is none.
 */
export function fillEmptyValues(
	text: Uint8Array,
	max = 10
): { text: Uint8Array; keys: string[]; count: number } {
	const at: number[] = []; // the `=`s to fill after
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const b = text[i];
		if (b === QUOTE && (i === 0 || text[i - 1] !== BACKSLASH)) quoted = !quoted;
		else if (!quoted && b === EQ) {
			let j = i + 1;
			while (j < text.length && isSpace(text[j])) j++;
			if (text[j] === CLOSE) at.push(i);
		}
	}
	if (!at.length) return { text, keys: [], count: 0 };
	const out = new Uint8Array(text.length + 2 * at.length);
	let from = 0;
	let to = 0;
	for (const i of at) {
		out.set(text.subarray(from, i + 1), to);
		to += i + 1 - from;
		out[to++] = QUOTE;
		out[to++] = QUOTE;
		from = i + 1;
	}
	out.set(text.subarray(from), to);
	const keys = [...new Set(at.map((i) => keyBefore(text, i)))].slice(0, max);
	return { text: out, keys, count: at.length };
}

/** The key before the `=` at `i` (`name`, `"name"`), for the log. */
function keyBefore(text: Uint8Array, i: number): string {
	let end = i;
	while (end > 0 && isSpace(text[end - 1])) end--;
	let start = end;
	while (
		start > 0 &&
		!isSpace(text[start - 1]) &&
		text[start - 1] !== 0x7b &&
		text[start - 1] !== CLOSE
	)
		start--;
	return new TextDecoder('latin1').decode(text.subarray(start, end)).slice(0, 60) || '(no key)';
}
