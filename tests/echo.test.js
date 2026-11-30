import { describe, it, expect } from 'vitest';
import { isEcho, stripEcho, ECHO_WINDOW_MS } from '../src/core/echo.js';

const T = 1_000_000;
const said = [{ text: 'Sharma ji, 2 thali, 1 pm. Yes?', at: T }];

describe('echo guard (the app must not hear itself)', () => {
  it('ignores the app\'s own order announcement picked up by the mic', () => {
    expect(isEcho('Sharma ji 2 thali 1 pm yes', said, T + 1500)).toBe(true);
    expect(isEcho('sharma ji 2 thali', said, T + 800)).toBe(true);
  });

  it('keeps real answers from the cook', () => {
    expect(isEcho('haan', said, T + 1500)).toBe(false);               // one word: a real answer
    expect(isEcho('yes', said, T + 1500)).toBe(false);
    expect(isEcho('2 nahi 3', said, T + 1500)).toBe(false);           // mostly new words
    expect(isEcho('ab kya banaun', said, T + 1500)).toBe(false);
  });

  it('only looks at lines spoken in the last few seconds', () => {
    expect(isEcho('Sharma ji 2 thali 1 pm yes', said, T + ECHO_WINDOW_MS + 1)).toBe(false);
  });

  it('keeps the cook\'s answer when it arrives glued to the echo', () => {
    expect(stripEcho('Sharma ji 2 thali 1 pm yes haan', said, T + 1500)).toEqual({ echo: true, rest: 'haan' });
    expect(stripEcho('Sharma ji 2 thali 1 pm yes 2 nahi 3', said, T + 1500)).toEqual({ echo: true, rest: '2 nahi 3' });
    expect(stripEcho('Sharma ji 2 thali 1 pm yes', said, T + 1500)).toEqual({ echo: true, rest: '' });
    expect(stripEcho('haan', said, T + 1500)).toEqual({ echo: false });
  });

  it('works for Hindi lines too', () => {
    const hi = [{ text: 'शर्मा जी, 2 थाली, 1 बजे। हाँ?', at: T }];
    expect(isEcho('शर्मा जी 2 थाली 1 बजे', hi, T + 1000)).toBe(true);
    expect(isEcho('हाँ', hi, T + 1000)).toBe(false);
  });
});
