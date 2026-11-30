// Echo guard: the mic can pick up the app's own voice (speaker → room → mic), especially with the browser's
// built-in speech recognition. If what was "heard" right after the app spoke is mostly the app's own line,
// it is the app hearing itself, not the cook, and must be ignored. Otherwise an order read aloud as
// "Sharma ji, 2 thali, 1 pm. Yes?" could confirm itself.

export const ECHO_WINDOW_MS = 6000; // how long after the app spoke an echo can still arrive
const MIN_WORDS = 2;                // single words ("haan", "yes") are real answers; the delay before the mic reopens handles those
const MIN_SHARE = 0.6;              // at least 60% of the heard words were in the app's line

const words = (t) => String(t || '')
  .toLowerCase()
  .normalize('NFC')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .split(/\s+/)
  .filter(Boolean);

// recent: [{ text, at }] lines the app spoke, newest last. now: current time (ms).
export function isEcho(heard, recent, now) {
  const h = words(heard);
  if (h.length < MIN_WORDS) return false;
  for (const line of recent || []) {
    if (!line || now - line.at > ECHO_WINDOW_MS) continue;
    const said = new Set(words(line.text));
    const shared = h.filter((w) => said.has(w)).length;
    if (shared / h.length >= MIN_SHARE) return true;
  }
  return false;
}
