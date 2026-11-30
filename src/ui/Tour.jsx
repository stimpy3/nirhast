// First-visit guided tour (for judges and new users): each step highlights a real part of the screen.
// Shown once (remembered in this browser); the "?" in the top bar replays it. Skip, Back and Esc always work.
// The tour never blocks the app: taps outside the bubble go through, so you can try each step while it is open.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const SEEN_KEY = 'nirhast-tour-seen-v1';

// tab: which screen to show; target: CSS selector to highlight (null = centred card, no highlight).
export const TOUR_STEPS = [
  { tab: 'kitchen', target: null, title: 'Welcome to Nirhast',
    body: 'A hands-free kitchen assistant: customers order on WhatsApp, the cook answers by voice while she cooks. This 1-minute tour shows how to try it.' },
  { tab: 'kitchen', target: '.lang-cards', title: 'Pick a language',
    body: 'The app speaks and listens in English, Hindi or Marathi. Customers can still write in any of them.' },
  { tab: 'kitchen', target: '.start-hero .cta-primary, .mic-card', title: 'Start the kitchen',
    body: 'Press Start kitchen and allow the microphone (Chrome or Edge). From then on the cook never needs to touch the phone.' },
  { tab: 'chat', target: '.wa-chips', title: 'Be the customer',
    body: 'This tab only simulates a customer\'s normal WhatsApp, so you can try Nirhast here. Real customers just message the kitchen from their own WhatsApp. Tap "2 thali 1 baje" (or type your own order, or ask "menu dikhaiye").' },
  { tab: 'kitchen', target: '.tabbar .tab:nth-child(1)', title: 'Answer by voice',
    body: 'Back on Kitchen, Nirhast reads the order aloud: "Sharma ji, 2 thali, 1 pm. Yes?" Say "haan", or "2 nahi, 3" to change it, or tap Yes. The customer gets "Order confirmed" only after it is saved.' },
  { tab: 'kitchen', target: '.next-box', title: 'What to cook first',
    body: 'Say "ab kya banaun?" and it tells you what to cook next. Say "abhi mat bolo" for quiet mode.' },
  { tab: 'analytics', target: '.tabbar .tab:nth-child(3)', title: 'Insights for the owner',
    body: 'Today\'s forecast with its reasoning, the order pipeline, time saved and customer feedback.' },
  { tab: 'owner', target: '.avatar', title: 'Setup',
    body: 'The profile circle (or the Setup tab) opens the menu, prices and opening hours. The menu is the source of truth for every reply.' },
  { tab: 'kitchen', target: null, title: 'You\'re ready',
    body: 'This online version runs without AI keys: the browser\'s own voice and speech recognition, and word rules for understanding. The full version (AI understanding, natural Hindi and Marathi voice, translation, real WhatsApp) is shown in our video. Press ? at the top to see this tour again.' },
];

// Last step when the server has the AI keys (e.g. on the team's laptop): no "without keys" note.
const FULL_LAST = 'This version runs with AI understanding, natural Hindi and Marathi voice and translation. Press ? at the top to see this tour again.';

export function tourSeen() {
  try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
function markSeen() {
  try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode: tour may show again, that's fine */ }
}

const PAD = 8; // space around the highlighted element

export default function Tour({ open, onClose, setTab, full = false }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const nextRef = useRef(null);
  const step = TOUR_STEPS[i];
  const last = i === TOUR_STEPS.length - 1;

  // Skip keeps you where you are and remembers the step: "?" continues from there (or "Start over").
  const close = useCallback(() => { markSeen(); onClose(); }, [onClose]);
  const finish = useCallback(() => { markSeen(); setI(0); onClose(); }, [onClose]);

  // Switch to the step's screen, then find and measure the element to highlight.
  useLayoutEffect(() => {
    if (!open) return undefined;
    setTab(step.tab);
    let raf = 0; let tries = 0;
    const measure = () => {
      const el = step.target ? document.querySelector(step.target) : null;
      if (step.target && !el && tries++ < 20) { raf = requestAnimationFrame(measure); return; }
      if (!el) { setRect(null); return; }
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
    };
    raf = requestAnimationFrame(measure);
    // Re-measure (without scrolling) when the page moves, so the highlight follows the element.
    const follow = () => {
      const el = step.target ? document.querySelector(step.target) : null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
    };
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', follow); window.removeEventListener('scroll', follow); };
  }, [open, i, step, setTab]);

  useEffect(() => { if (open) nextRef.current?.focus(); }, [open, i]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' && !last) setI((v) => v + 1);
      else if (e.key === 'ArrowLeft' && i > 0) setI((v) => v - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, last, i]);

  if (!open) return null;

  // Put the bubble below the highlight if there is room, otherwise above; centred when nothing is highlighted.
  const vh = window.innerHeight;
  let bubbleStyle;
  if (rect) {
    const below = rect.top + rect.height + 12;
    const placeBelow = below + 220 < vh;
    bubbleStyle = placeBelow ? { top: below } : { bottom: vh - rect.top + 12 };
  } else {
    bubbleStyle = { top: '50%', transform: 'translateY(-50%)' };
  }

  return (
    <div className="tour" role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-body">
      {rect
        ? <div className="tour-spot" style={rect} aria-hidden="true" />
        : <div className="tour-dim" aria-hidden="true" />}
      <div className="tour-bubble" style={bubbleStyle}>
        <div className="tour-top">
          <span className="tour-count">{i + 1} of {TOUR_STEPS.length}</span>
          <span className="tour-top-actions">
            {i > 0 && <button className="tour-skip" onClick={() => setI(0)}>Start over</button>}
            {!last && <button className="tour-skip" onClick={close}>Skip tour</button>}
          </span>
        </div>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-body">{last && full ? FULL_LAST : step.body}</p>
        <div className="tour-dots" aria-hidden="true">
          {TOUR_STEPS.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}
        </div>
        <div className="tour-actions">
          {i > 0 && <button className="tour-back" onClick={() => setI(i - 1)}>Back</button>}
          <button ref={nextRef} className="tour-next" onClick={() => (last ? finish() : setI(i + 1))}>
            {last ? 'Got it' : i === 0 ? 'Show me' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
