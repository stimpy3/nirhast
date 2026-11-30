import { describe, it, expect } from 'vitest';
import { createInitialState, customerSends, cookSays, noReply, tick, needsYou, askNow } from '../src/core/store.js';

const T0 = new Date(2026, 10, 30, 12, 0, 0).getTime();
const min = (m) => m * 60 * 1000;
// Menu already set today, so the morning menu question doesn't get in the way.
const fresh = () => ({ ...createInitialState(), menuSetOn: new Date(T0).toDateString() });
const says = (effects) => effects.filter((e) => e.type === 'say').map((e) => e.text);

// The cook stays silent twice: the order is left on the buttons.
function leftOnButtons() {
  let r = customerSends(fresh(), 'c1', '2 thali 1 baje', T0);
  r = noReply(r.state, T0 + 6000);
  r = noReply(r.state, T0 + 12000);
  return r;
}

describe('"Needs you": unanswered items and timed reminders', () => {
  it('an order left on the buttons is listed, with how long it has waited', () => {
    const r = leftOnButtons();
    const items = needsYou(r.state, T0 + min(7));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'order', name: 'Sharma', waitMin: 7 });
  });

  it('no reminder before 10 minutes; at 10 minutes it says how long and asks again', () => {
    let r = leftOnButtons();
    let t = tick(r.state, T0 + min(5));
    expect(says(t.effects)).toEqual([]);
    t = tick(r.state, T0 + min(15));
    expect(says(t.effects)).toEqual([
      "Sharma ji's order has been waiting 15 minutes for your answer.",
      'Sharma ji, 2 thali, 1 pm. Yes?',
    ]);
    expect(t.state.orders[0].status).toBe('awaiting');
    // answered now: it leaves the list
    r = cookSays(t.state, 'haan', T0 + min(15) + 3000);
    expect(needsYou(r.state, T0 + min(16))).toHaveLength(0);
  });

  it('reminds at most once every 10 minutes', () => {
    let r = leftOnButtons();
    r = tick(r.state, T0 + min(15));           // reminder 1
    r = noReply(r.state, T0 + min(15) + 6000);
    r = noReply(r.state, T0 + min(15) + 12000); // silent again: back on the buttons
    expect(says(tick(r.state, T0 + min(20)).effects)).toEqual([]);
    expect(says(tick(r.state, T0 + min(26)).effects)[0]).toMatch(/waiting 26 minutes/);
  });

  it('quiet mode silences reminders', () => {
    let r = leftOnButtons();
    r = cookSays(r.state, 'abhi mat bolo 30 minute', T0 + min(1));
    expect(says(tick(r.state, T0 + min(15)).effects)).toEqual([]);
  });

  it('a customer question the cook skipped waits for the reminder instead of being asked again at once', () => {
    let r = customerSends(fresh(), 'c2', 'kal delivery jaldi ho sakti hai?', T0);
    r = noReply(r.state, T0 + 6000);
    r = noReply(r.state, T0 + 12000);
    expect(r.state.dialog).toBe(null);
    expect(r.state.ownerQueue[0].status).toBe('waiting');
    expect(needsYou(r.state, T0 + min(3))[0]).toMatchObject({ kind: 'question', name: 'Gupta' });
    const t = tick(r.state, T0 + min(12));
    expect(says(t.effects)[0]).toBe('Gupta ji asked 12 minutes ago and is still waiting.');
  });

  it('tapping an item asks it right away', () => {
    const r = leftOnButtons();
    const o = r.state.orders[0];
    const t = askNow(r.state, 'order', o.id, T0 + min(3));
    expect(says(t.effects)).toEqual([
      "Sharma ji's order has been waiting 3 minutes for your answer.",
      'Sharma ji, 2 thali, 1 pm. Yes?',
    ]);
  });

  it('after she ignores an order, it stays quiet for 2 minutes instead of reading the next one', () => {
    let r = customerSends(fresh(), 'c1', '2 thali 1 baje', T0);
    r = customerSends(r.state, 'c2', '1 thali 2 baje', T0 + 1000);   // a second order waits
    r = noReply(r.state, T0 + 6000);
    r = noReply(r.state, T0 + 12000);                                  // silent twice
    expect(says(r.effects)).toEqual(['Okay, I have kept it in Needs you.']);
    expect(r.state.dialog).toBe(null);
    expect(says(tick(r.state, T0 + min(1)).effects)).toEqual([]);      // still quiet
    expect(says(tick(r.state, T0 + min(3)).effects)[0]).toMatch(/Gupta ji/); // then the next order
  });

  it('an old order is not reminded the moment it is left: 10 minutes after she ignored it', () => {
    let r = customerSends(fresh(), 'c1', '2 thali 1 baje', T0);
    r = noReply(r.state, T0 + min(30));
    r = noReply(r.state, T0 + min(30) + 6000);                       // left at ~30 min
    expect(says(tick(r.state, T0 + min(33)).effects)).toEqual([]);
    expect(says(tick(r.state, T0 + min(41)).effects)[0]).toMatch(/waiting 41 minutes/);
  });

  it('loop guard: the same order is read out at most 4 times in 2 minutes, then it goes quiet', () => {
    let r = customerSends(fresh(), 'c1', '2 thali 1 baje', T0);   // ask 1
    const spoken = [...says(r.effects)];
    for (let i = 1; i <= 6; i++) {                                 // "corrections" keep coming (e.g. its own echo)
      r = cookSays(r.state, String(2 + i), T0 + i * 5000);
      spoken.push(...says(r.effects));
    }
    const asks = spoken.filter((x) => /^Sharma ji, \d+ thali/.test(x)).length;
    expect(asks).toBeLessThanOrEqual(4);
    expect(r.state.dialog).toBe(null);
    expect(r.state.orders[0].status).toBe('pending');
    expect(says(tick(r.state, T0 + 40000).effects)).toEqual([]);   // and it stays quiet
  });
});

describe('"Needs you" in quiet mode', () => {
  it('lists new orders and questions without saying anything', () => {
    const quiet = { ...fresh(), quietUntil: T0 + min(10) };
    let r = customerSends(quiet, 'c1', '2 thali 1 baje', T0);
    expect(says(r.effects)).toEqual([]);
    r = customerSends(r.state, 'c2', 'kal delivery jaldi ho sakti hai?', T0 + 1000);
    expect(says(r.effects)).toEqual([]);
    expect(needsYou(r.state, T0 + min(2)).map((x) => x.kind)).toEqual(['order', 'question']);
  });

  it('does not list the order that is being asked right now', () => {
    const r = customerSends(fresh(), 'c1', '2 thali 1 baje', T0);
    expect(needsYou(r.state, T0 + 1000)).toEqual([]);
  });
});
