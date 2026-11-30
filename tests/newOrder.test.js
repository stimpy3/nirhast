import { describe, it, expect } from 'vitest';
import { createInitialState, customerSends, noReply, tick } from '../src/core/store.js';

const NIGHT = new Date(2026, 10, 30, 21, 10, 0).getTime(); // 20 minutes before the 9:30 pm closing time
const fresh = () => ({ ...createInitialState(), menuSetOn: new Date(NIGHT).toDateString() });
const says = (effects) => effects.filter((e) => e.type === 'say').map((e) => e.text);
const ASK = 'Sharma ji, 2 thali, 1 pm. Yes?';

describe('a new order is read aloud at once', () => {
  it('near closing time: no closing question gets in the way', () => {
    const open = tick(fresh(), NIGHT);
    expect(says(open.effects)).toEqual([]);
    const r = customerSends(open.state, 'c1', '2 thali 1 baje', NIGHT + 3000);
    expect(says(r.effects)).toContain(ASK);
  });

  it('during the 2-minute quiet after an ignored order', () => {
    let r = customerSends(fresh(), 'c2', '1 thali 2 baje', NIGHT);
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
