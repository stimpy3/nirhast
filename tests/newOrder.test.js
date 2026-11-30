import { describe, it, expect } from 'vitest';
import { createInitialState, customerSends, cookSays, noReply, tick } from '../src/core/store.js';

// 9:10 pm: inside the last 30 minutes before the 9:30 pm closing time.
const NIGHT = new Date(2026, 10, 30, 21, 10, 0).getTime();
const fresh = () => ({ ...createInitialState(), menuSetOn: new Date(NIGHT).toDateString() });
const says = (effects) => effects.filter((e) => e.type === 'say').map((e) => e.text);
const ASK = 'Sharma ji, 2 thali, 1 pm. Yes?';

describe('a new order is read aloud at once', () => {
  it('while the closing question is still waiting for an answer', () => {
    const open = tick(fresh(), NIGHT);
    expect(open.state.dialog.kind).toBe('closing');
    const r = customerSends(open.state, 'c1', '2 thali 1 baje', NIGHT + 3000);
    expect(says(r.effects)).toContain(ASK);
    // "haan" now confirms the order; it must not stop new orders
    const yes = cookSays(r.state, 'haan', NIGHT + 6000);
    expect(yes.state.orders[0].status).toBe('confirmed');
    expect(yes.state.ordersPaused).toBeFalsy();
    // the closing question comes back afterwards
    expect(says(tick(yes.state, NIGHT + 30000).effects).join(' ')).toMatch(/Stop new orders/);
  });

  it('during the 2-minute quiet after an ignored question', () => {
    let r = tick(fresh(), NIGHT);
    r = noReply(r.state, NIGHT + 6000);
    r = noReply(r.state, NIGHT + 12000);
    r = customerSends(r.state, 'c1', '2 thali 1 baje', NIGHT + 20000);
    expect(says(r.effects)).toContain(ASK);
  });

  it('but not in quiet mode', () => {
    const quiet = { ...fresh(), quietUntil: NIGHT + 600000 };
    const r = customerSends(quiet, 'c1', '2 thali 1 baje', NIGHT);
    expect(says(r.effects)).toEqual([]);
  });
});
