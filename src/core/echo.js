// Echo guard: the mic can pick up the app's own voice (speaker → room → mic), especially with the browser's
// built-in speech recognition. If what was "heard" right after the app spoke is the app's own line, it is
// the app hearing itself, not the cook. Often the cook's real answer arrives glued to that echo
// ("sharma ji 2 thali 1 pm yes ... haan"), so we cut off only the echoed part and keep what she said.

export const ECHO_WINDOW_MS = 6000; // how long after the app spoke an echo can still arrive
const MIN_WORDS = 2;                // an echo is at least two of the app's words in a row
const MIN_SHARE = 0.6;              // or: at least 60% of the heard words were in the app's line

const words = (t) => String(t || '')
  .toLowerCase()
  .normalize('NFC')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .split(/\s+/)
  .filter(Boolean);

// recent: [{ text, at }] lines the app spoke, newest last. now: current time (ms).
// Returns { echo: false } when the words are the cook's, or { echo: true, rest } where `rest` is what is
// left after removing the echoed part ('' = nothing left, ignore it).
export function stripEcho(heard, recent, now) {
  const h = words(heard);
  if (h.length < MIN_WORDS) return { echo: false };
  for (const line of [...(recent || [])].reverse()) {
    if (!line || now - line.at > ECHO_WINDOW_MS) continue;
    const said = words(line.text);
    // 1. The heard text starts with the app's line (in order, words may be skipped): cut that part off.
    let j = 0; let used = 0;
    for (const w of h) {
      const at = said.indexOf(w, j);
      if (at === -1) break;
      j = at + 1; used += 1;
    }
    if (used >= MIN_WORDS) return { echo: true, rest: h.slice(used).join(' ') };
    // 2. Mostly the app's words, in any order: all of it is echo.
    const set = new Set(said);
    if (h.filter((w) => set.has(w)).length / h.length >= MIN_SHARE) return { echo: true, rest: '' };
  }
  return { echo: false };
}

export function isEcho(heard, recent, now) {
  const r = stripEcho(heard, recent, now);
  return r.echo && !r.rest;
}
