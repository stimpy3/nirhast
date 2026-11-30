// The kitchen voice engine. Pure functions: (state, input, now) -> { state, effects }.
// Rules decide everything (ranking, timers, retries, owner checks).
// Speech recognition only turns sound into text; this file decides what it means.

import { classifyReply, extractNumbers, includesAny, normalize, numberToHindi, parseTime, tokens } from './text.js';
import { line, itemsText, itemName, timeLabel } from './i18n.js';

export const TIMING = {
  listenWindowMs: 6000, // wait up to 6 s for the cook to start replying after a question
  silenceMs: 1000, // a reply ends after 1 s of silence...
  silenceNumberMs: 2000, // ...or 2 s when a number or correction is expected
  undoWindowMs: 15000,
  snoozeMs: 5 * 60 * 1000,
  lateAlertMs: 10 * 60 * 1000,
  closingWarnMs: 30 * 60 * 1000,
  defaultQuietMin: 10,
  remindEveryMs: 10 * 60 * 1000,
  silentHoldMs: 2 * 60 * 1000, // cook ignored a question twice: she is busy, stay quiet this long // "Needs you": remind about unanswered items every 10 minutes
};

const CMD = {
  stop: ['ruko', 'ruk jao', 'stop', 'bas karo', 'chup', 'रुको', 'थांबा', 'thamba'],
  undo: ['wrong undo', 'mistake', 'galat wapas', 'galat', 'wapas', 'undo', 'galti', 'गलत', 'वापस', 'chukla'],
  quiet: ['be quiet', 'quiet please', 'stay quiet', 'dont talk', 'abhi mat bolo', 'mat bolo', 'chup raho', 'shant raho', 'baad mein bolna', 'disturb mat', 'मत बोलो', 'बोलू नका', 'bolu naka'],
  next: ['what next', 'what should i cook', 'what to cook', 'ab kya banaun', 'ab kya banau', 'kya banaun', 'kya banau', 'kya banana hai', 'next kya', 'pehle kya', 'क्या बनाऊं', 'क्या बनाऊँ', 'काय बनवू', 'kay banvu'],
  prep: ['how many thali', 'how many in total', 'total count', 'kitne thali', 'kitni thali', 'kitne tiffin', 'kitna banana', 'prep', 'total kitna', 'कितनी थाली', 'कितने थाली', 'किती थाळी', 'kiti thali'],
  delivered: ['delivered', 'deliver ho gaya', 'deliver kiya', 'de diya', 'de aaya', 'pahuncha', 'pohocha', 'pahunch gaya', 'दे दिया', 'पहुंचा', 'पोहोचलं'],
  cancel: ['cancel', 'radd', 'रद्द', 'कैंसल'],
  refund: ['refund', 'paise wapas', 'रिफंड'],
  price: ['price badlo', 'daam badlo', 'rate badlo', 'price change', 'naya rate', 'daam', 'दाम'],
};

const OWNER_PHRASES = ['neela aasman', 'garam chai', 'meetha aam', 'laal tamatar', 'hara dhaniya', 'thanda paani'];

function customerOf(state, order) {
  return state.customers.find((c) => c.id === order.customerId);
}
function orderById(state, id) {
  return state.orders.find((o) => o.id === id);
}
function promisedMs(order, now) {
  if (!order.promised) return Infinity;
  const d = new Date(now);
  d.setHours(order.promised.hour, order.promised.minute || 0, 0, 0);
  return d.getTime();
}
function closeMs(state, now) {
  const d = new Date(now);
  d.setHours(state.hours.close.hour, state.hours.close.minute || 0, 0, 0);
  return d.getTime();
}
function mainQty(order) {
  return order.items.reduce((s, i) => s + (i.qty || 0), 0);
}

function ctx(prev, now) {
  const state = structuredClone(prev);
  const effects = [];
  const api = {
    state,
    effects,
    now,
    say(text, opts = {}) { effects.push({ type: 'say', text, kind: opts.kind || 'info', orderId: opts.orderId }); },
    listen(expect = 'yesno') { effects.push({ type: 'listen', expect }); },
    t(key, p) { return line(state.lang, key, p); },
    // customer lines use the customer's own language when known, else the app language
    tc(customerId, key, p) { const c = state.customers.find((x) => x.id === customerId); return line(c?.lang || state.lang, key, p); },
    reply(customerId, text) {
      effects.push({ type: 'customerReply', customerId, text });
      state.chats[customerId] = state.chats[customerId] || [];
      state.chats[customerId].push({ from: 'kitchen', text, at: now });
    },
    log(action) { state.log.unshift({ at: now, action, speaker: state.speakingAs }); state.log = state.log.slice(0, 200); },
    done() { return { state, effects }; },
  };
  return api;
}

// ---------- prompts ----------
function confirmPrompt(state, order) {
  const c = customerOf(state, order);
  return line(state.lang, 'confirmAsk', { name: c.name, items: itemsText(state, order.items, state.lang), time: timeLabel(state.lang, order.promised) });
}

// Hard stop against loops: the same order may be read out at most 4 times in 2 minutes, whatever the cause
// (e.g. the mic hearing the app's own voice as a "correction"). Then it waits in "Needs you", quietly.
const MAX_ASKS = 4; const ASK_WINDOW_MS = 2 * 60 * 1000;
function askDialog(k, dialog, line, expect) {
  if (dialog.kind === 'confirm' && dialog.orderId) {
    const log = (k.state.askLog = k.state.askLog || {});
    const recent = (log[dialog.orderId] || []).filter((t) => k.now - t < ASK_WINDOW_MS);
    if (recent.length >= MAX_ASKS) {
      k.state.dialog = { ...dialog, prompt: line, attempts: 0, repeated: true };
      k.log(`Loop guard: ${dialog.orderId} asked ${recent.length} times in 2 min`);
      leaveOnButtons(k, k.now, true);
      return;
    }
    log[dialog.orderId] = [...recent, k.now];
  }
  k.state.dialog = { ...dialog, prompt: line, attempts: dialog.attempts || 0, repeated: false };
  k.say(line, { kind: 'question', orderId: dialog.orderId });
  k.listen(expect);
}

function startConfirm(k, order) {
  askDialog(k, { kind: 'confirm', orderId: order.id, stage: 'confirm' }, confirmPrompt(k.state, order), 'number');
}

// Pick the next thing to ask about, only when nothing else is open and quiet mode is off.
function startNext(k, now) {
  const s = k.state;
  if (s.dialog || s.quietUntil) return;
  // She ignored the last one: give her a break. An order that arrives after that is still read at once.
  const held = Boolean(s.holdUntil && now < s.holdUntil);
  const awaiting = s.orders
    .filter((o) => o.status === 'awaiting' && !(s.snoozed[o.id] && s.snoozed[o.id] > now))
    .filter((o) => !held || o.arrivedAt > s.holdUntil - TIMING.silentHoldMs)
    .sort((a, b) => a.createdAt - b.createdAt);
  if (awaiting.length) { startConfirm(k, awaiting[0]); return; }
  if (held) return;
  const q = s.ownerQueue.find((x) => x.status === 'open');
  if (q) {
    const c = s.customers.find((x) => x.id === q.customerId);
    askDialog(k, { kind: 'ownerQ', questionId: q.id, stage: 'answer' }, k.t('ownerQAsk', { name: c.name, q: (q.cookText || q.text).replace(/\?+$/, '') }), 'free');
  }
}

// An order matters more than the closing question: set that question aside, it is asked again afterwards.
function setAsideClosing(k) {
  if (k.state.dialog?.kind !== 'closing') return;
  k.state.dialog = null;
  k.state.closingWarned = false;
}

// ---------- ladder ----------
function unclear(k, now) {
  const d = k.state.dialog;
  d.attempts += 1;
  if (d.attempts === 1) { k.say(k.t('sayAgain'), { kind: 'question', orderId: d.orderId }); k.listen(d.kind === 'confirm' ? 'number' : 'yesno'); return; }
  if (d.attempts === 2) { k.say(k.t('yesOrNo'), { kind: 'question', orderId: d.orderId }); k.listen('yesno'); return; }
  // 3rd time: stop asking, leave it on screen with buttons
  leaveOnButtons(k, now);
}

// Stop asking: the order waits on screen with Yes / No buttons (and is picked up again later).
// silent = she said nothing at all (busy): also hold all other questions for a while.
function leaveOnButtons(k, now, silent = false) {
  const d = k.state.dialog;
  if (silent) k.state.holdUntil = now + TIMING.silentHoldMs;
  if (d.kind === 'confirm') {
    const o = orderById(k.state, d.orderId);
    if (o) { o.status = 'pending'; o.leftAt = now; }
    k.say(k.t('useButtons'), { kind: 'info', orderId: d.orderId });
  } else {
    if (d.kind === 'ownerQ') { // the question waits in "Needs you" and is reminded later, not asked again now
      const q = k.state.ownerQueue.find((x) => x.id === d.questionId);
      if (q && q.status === 'open') { q.status = 'waiting'; q.leftAt = now; }
    }
    k.say(k.t('askLater'));
  }
  k.state.dialog = null;
  k.log(`Unclear 3 times; left on screen${d.orderId ? ` (${d.orderId})` : ''}`);
  startNext(k, now);
}

// ---------- order actions ----------
function confirmOrder(k, order, now) {
  order.status = 'confirmed';
  order.confirmedAt = now;
  // Save first; only then tell the customer.
  const cl = customerOf(k.state, order)?.lang || k.state.lang;
  k.reply(order.customerId, line(cl, 'cConfirmed', { items: itemsText(k.state, order.items, cl), time: timeLabel(cl, order.promised) }));
  k.state.lastAction = { kind: 'confirm', orderId: order.id, at: now };
  k.say(k.t('saved'), { kind: 'saved', orderId: order.id });
  k.log(`Confirmed ${order.id} (${customerOf(k.state, order).name})`);
}

function declineOrder(k, order, now) {
  order.status = 'declined';
  k.reply(order.customerId, k.tc(order.customerId, 'cDeclined'));
  k.state.lastAction = { kind: 'decline', orderId: order.id, at: now };
  k.say(k.t('declined'), { kind: 'saved', orderId: order.id });
  k.log(`Declined ${order.id}`);
}

function isBigOrder(state, order) {
  const c = customerOf(state, order);
  if (!c?.usual) return false;
  return mainQty(order) > 3 * c.usual.qty;
}

function setQuiet(k, minutes, now) {
  k.state.quietUntil = now + minutes * 60 * 1000;
  k.say(k.t('quietSet', { min: minutes }), { kind: 'saved' });
  k.log(`Quiet mode ${minutes} min`);
}

// ---------- public API ----------
export function onOrderReady(prev, orderId, now) {
  const k = ctx(prev, now);
  k.log(`New order ${orderId}`);
  const o = orderById(k.state, orderId);
  if (o) o.arrivedAt = now;
  setAsideClosing(k);
  startNext(k, now);
  return k.done();
}

export function onOwnerQuestion(prev, questionId, now) {
  const k = ctx(prev, now);
  k.log(`Owner question ${questionId}`);
  startNext(k, now);
  return k.done();
}

export function onOrderChange(prev, orderId, newQty, newTime, now) {
  const k = ctx(prev, now);
  const o = orderById(k.state, orderId);
  if (!o) return k.done();
  if (newQty) o.items = [{ ...o.items[0], qty: newQty }, ...o.items.slice(1)];
  if (newTime) o.promised = newTime;
  o.status = 'awaiting';
  o.changed = true;
  k.log(`Change requested for ${orderId}`);
  o.arrivedAt = now; // changed: she has not heard this version
  setAsideClosing(k);
  startNext(k, now);
  return k.done();
}

export function onButton(prev, orderId, answer, now) {
  const k = ctx(prev, now);
  const o = orderById(k.state, orderId);
  if (!o || !['awaiting', 'pending'].includes(o.status)) return k.done();
  if (k.state.dialog?.orderId === orderId) k.state.dialog = null;
  if (answer === 'yes') confirmOrder(k, o, now); else declineOrder(k, o, now);
  startNext(k, now);
  return k.done();
}

// Nothing was heard in the listening window.
export function onNoReply(prev, now) {
  const k = ctx(prev, now);
  const d = k.state.dialog;
  if (!d) return k.done();
  if (!d.repeated) {
    d.repeated = true;
    k.say(d.prompt, { kind: 'question', orderId: d.orderId });
    k.listen(d.kind === 'confirm' ? 'number' : 'yesno');
    return k.done();
  }
  // Silent twice: she is busy. Don't keep talking; leave it on screen with buttons.
  // (The "Phir boliye" ladder is only for when something unclear was heard.)
  leaveOnButtons(k, now, true);
  return k.done();
}

export function setSpeakingAs(prev, who) {
  return { ...prev, speakingAs: who };
}

// `ruleText` (optional): plain words from the AI label (see intents.js). Commands and answers are read
// from it; the owner phrase check and free answers always use what was really said.
// `extra.answerForCustomer` (optional): the cook's free answer translated into the customer's language.
export function onHeard(prev, rawText, now, ruleText = null, extra = {}) {
  const k = ctx(prev, now);
  const s = k.state;
  const raw = String(rawText || '').trim();
  s.lastHeard = { text: raw, at: now };
  if (!raw) return k.done();
  const d = s.dialog;
  let text = raw;

  // Owner phrase check has priority over everything else
  if (d?.kind === 'phrase') {
    if (normalize(text).includes(normalize(d.phrase))) {
      s.dialog = null;
      doOwnerAction(k, d.action, now);
    } else {
      s.dialog = null;
      k.say(k.t('phraseFail'));
      k.log(`Owner check failed for ${d.action.kind}`);
    }
    startNext(k, now);
    return k.done();
  }

  text = ruleText || raw;

  // ---- commands that work at any time ----
  if (includesAny(text, CMD.stop) && tokens(text).length <= 3) {
    k.effects.push({ type: 'stopSpeaking' });
    k.log('Stopped speaking (ruko)');
    return k.done();
  }
  if (includesAny(text, CMD.undo) && !classifyReplyIsPlainNo(text)) {
    undo(k, now);
    return k.done();
  }
  if (includesAny(text, CMD.quiet)) {
    if (d?.kind === 'confirm' || d?.kind === 'ownerQ') s.dialog = null; // will be asked again after quiet
    const said = extractNumbers(text).map((x) => x.value).find((v) => v > 0 && v <= 120);
    if (said) { setQuiet(k, said, now); return k.done(); } // "5 minute chup raho": no need to ask
    askDialog(k, { kind: 'quiet' }, k.t('quietAsk', { min: TIMING.defaultQuietMin }), 'number');
    return k.done();
  }
  if (includesAny(text, CMD.next)) {
    sayNextDish(k, now);
    return k.done();
  }
  if (includesAny(text, CMD.prep)) {
    sayPrep(k);
    return k.done();
  }
  if (includesAny(text, CMD.delivered)) {
    markDelivered(k, text, now);
    return k.done();
  }
  const ownerKind = includesAny(text, CMD.cancel) ? 'cancel' : includesAny(text, CMD.refund) ? 'refund' : (includesAny(text, CMD.price) && extractNumbers(text).length ? 'price' : null);
  if (ownerKind) {
    requestOwnerAction(k, ownerKind, text, now);
    return k.done();
  }
  if (!d && isMenuCommand(text)) {
    const m = parseMenuCommand(s, text);
    askDialog(k, { kind: 'menu', menu: m }, k.t('menuAsk', { dishes: m.dishes.join(', '), price: m.price }), 'yesno');
    return k.done();
  }

  // ---- answers to the open question ----
  if (!d) {
    // No open question and no command: probably background talk. Show it, do nothing.
    k.effects.push({ type: 'ignored', text: raw });
    return k.done();
  }

  if (d.kind === 'ownerQ' && d.stage === 'answer') {
    d.answer = raw;
    d.answerOut = extra.answerForCustomer || raw; // what the customer receives
    d.stage = 'send';
    askDialog(k, d, k.t('sendAnswer', { a: raw }), 'yesno');
    return k.done();
  }

  const r = classifyReply(text);

  if (d.kind === 'confirm') {
    const o = orderById(s, d.orderId);
    if (!o) { s.dialog = null; startNext(k, now); return k.done(); }
    if (r.kind === 'yes') {
      if (d.stage === 'confirm' && isBigOrder(s, o)) {
        askDialog(k, { ...d, stage: 'sanity', attempts: 0 }, k.t('sanity', { n: mainQty(o) }), 'yesno');
        return k.done();
      }
      s.dialog = null;
      confirmOrder(k, o, now);
    } else if (r.kind === 'no') {
      s.dialog = null;
      declineOrder(k, o, now);
    } else if (r.kind === 'later') {
      s.dialog = null;
      s.snoozed[o.id] = now + TIMING.snoozeMs;
      k.say(k.t('snoozed'));
      k.log(`Snoozed ${o.id} for 5 min`);
    } else if (r.kind === 'correction' && d.stage === 'confirm') {
      o.items = [{ ...o.items[0], qty: r.value }, ...o.items.slice(1)];
      k.log(`Corrected ${o.id} qty to ${r.value}`);
      askDialog(k, { ...d, attempts: 0 }, confirmPrompt(s, o), 'number');
      return k.done();
    } else {
      unclear(k, now);
      return k.done();
    }
    startNext(k, now);
    return k.done();
  }

  if (d.kind === 'quiet') {
    let minutes = null;
    if (r.kind === 'yes') minutes = TIMING.defaultQuietMin;
    else if (r.kind === 'correction') minutes = r.value;
    else if (r.kind === 'no') { s.dialog = null; k.say(k.t('okay')); startNext(k, now); return k.done(); }
    if (!minutes) { unclear(k, now); return k.done(); }
    s.dialog = null;
    setQuiet(k, minutes, now);
    return k.done();
  }

  if (d.kind === 'ownerQ' && d.stage === 'send') {
    const q = s.ownerQueue.find((x) => x.id === d.questionId);
    if (r.kind === 'yes') {
      s.dialog = null;
      q.status = 'answered';
      q.answer = d.answer;
      k.reply(q.customerId, d.answerOut || d.answer);
      k.say(k.t('sent'), { kind: 'saved' });
      k.log(`Answered ${q.id}`);
    } else if (r.kind === 'no') {
      s.dialog = null;
      askDialog(k, { kind: 'ownerQ', questionId: q.id, stage: 'answer' }, k.t('whatToSay'), 'free');
      return k.done();
    } else { unclear(k, now); return k.done(); }
    startNext(k, now);
    return k.done();
  }

  if (d.kind === 'closing') {
    s.dialog = null;
    if (r.kind === 'yes') { s.ordersPaused = true; k.say(k.t('ordersPaused'), { kind: 'saved' }); k.log('Orders paused for the day'); }
    else if (r.kind === 'no') { k.say(k.t('keepOpen')); }
    else { s.dialog = d; unclear(k, now); return k.done(); }
    startNext(k, now);
    return k.done();
  }

  if (d.kind === 'menu') {
    s.dialog = null;
    if (r.kind === 'yes') {
      s.todayDishes = d.menu.dishes;
      const said = d.menu.dishes.map((x) => normalize(x));
      const matched = s.menu.filter((m) => m.id !== 'thali' && m.synonyms.some((syn) => said.includes(normalize(syn))));
      if (matched.length) s.menu.forEach((m) => { if (m.id !== 'thali') m.today = matched.includes(m); });
      const thali = s.menu.find((m) => m.id === 'thali');
      if (thali && d.menu.price) thali.price = d.menu.price;
      s.menuSetOn = new Date(now).toDateString();
      k.say(k.t('menuSaved'), { kind: 'saved' });
      k.log(`Menu set: ${d.menu.dishes.join(', ')}, thali ${d.menu.price}`);
    } else if (r.kind === 'no') { k.say(k.t('sayMenuAgain')); }
    else { s.dialog = d; unclear(k, now); return k.done(); }
    startNext(k, now);
    return k.done();
  }

  return k.done();
}

function classifyReplyIsPlainNo(text) {
  // "galat" alone is undo; but "nahi" is an answer, not undo
  return tokens(text).every((w) => ['nahi', 'na', 'no', 'nako', 'नहीं', 'ना'].includes(w));
}

function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function undo(k, now) {
  const s = k.state;
  const a = s.lastAction;
  if (!a || now - a.at > TIMING.undoWindowMs) {
    k.say(k.t('undoLate'));
    return;
  }
  const o = orderById(s, a.orderId);
  if (a.kind === 'confirm' && o) {
    o.status = 'awaiting';
    k.reply(o.customerId, k.tc(o.customerId, 'cUndoConfirm'));
  } else if (a.kind === 'decline' && o) {
    o.status = 'awaiting';
    k.reply(o.customerId, k.tc(o.customerId, 'cUndoDecline'));
  } else if (a.kind === 'delivered' && o) {
    o.status = 'confirmed';
  }
  s.lastAction = null;
  s.dialog = null;
  k.say(k.t('undone'), { kind: 'saved' });
  k.log(`Undid ${a.kind} ${a.orderId}`);
  startNext(k, now);
}

function sayNextDish(k, now) {
  const s = k.state;
  const open = s.orders.filter((o) => o.status === 'confirmed')
    .sort((a, b) => promisedMs(a, now) - promisedMs(b, now) || mainQty(a) - mainQty(b));
  if (!open.length) { k.say(k.t('noConfirmed')); return; }
  const first = open[0];
  const c = customerOf(s, first);
  const itemId = first.items[0].itemId;
  const total = open.reduce((sum, o) => sum + o.items.filter((i) => i.itemId === itemId).reduce((x, i) => x + i.qty, 0), 0);
  const p = { name: c.name, time: timeLabel(s.lang, first.promised), dish: itemName(s, itemId, s.lang), total, qty: first.items[0].qty };
  k.say(k.t(total > first.items[0].qty ? 'nextBatch' : 'nextOne', p), { kind: 'info', orderId: first.id });
  k.effects.push({ type: 'ranked', orderIds: open.map((o) => o.id) });
}

function sayPrep(k) {
  const s = k.state;
  const todays = s.orders.filter((o) => ['confirmed', 'delivered'].includes(o.status));
  if (!todays.length) { k.say(k.t('noConfirmed')); return; }
  const byItem = {};
  todays.forEach((o) => o.items.forEach((i) => { byItem[i.itemId] = (byItem[i.itemId] || 0) + i.qty; }));
  const parts = Object.entries(byItem).sort((a, b) => b[1] - a[1]).slice(0, 2)
    .map(([id, q]) => `${q} ${itemName(s, id, s.lang)}`);
  const noteCounts = {};
  todays.forEach((o) => (o.notes || []).forEach((n) => { noteCounts[n] = (noteCounts[n] || 0) + mainQty(o); }));
  const notes = Object.entries(noteCounts).slice(0, 1).map(([n, q]) => `${q} ${n}`);
  k.say(`${[...parts, ...notes].join(', ')}.`, { kind: 'info' });
}

function markDelivered(k, text, now) {
  const s = k.state;
  const n = normalize(text);
  const candidates = s.orders.filter((o) => o.status === 'confirmed');
  const match = candidates.find((o) => n.includes(normalize(customerOf(s, o).name)));
  if (!match) { k.say(k.t('whose')); return; }
  match.status = 'delivered';
  match.deliveredAt = now;
  s.lastAction = { kind: 'delivered', orderId: match.id, at: now };
  k.say(k.t('noted'), { kind: 'saved', orderId: match.id });
  k.log(`Delivered ${match.id} (${customerOf(s, match).name})`);
  const c = customerOf(s, match);
  const day = new Date(now).toDateString();
  if (c && c.ratingAskedOn !== day) { // once a day per customer
    c.ratingAskedOn = day;
    c.awaitingRating = true;
    k.reply(c.id, k.tc(c.id, 'cAskRating'));
  }
}

function requestOwnerAction(k, kind, text, now) {
  const s = k.state;
  if (s.speakingAs !== 'owner') {
    k.say(k.t('ownerOnly'));
    k.log(`Blocked ${kind}: not owner`);
    return;
  }
  const n = normalize(text);
  let action = { kind };
  if (kind === 'cancel' || kind === 'refund') {
    const o = s.orders.find((x) => ['awaiting', 'pending', 'confirmed'].includes(x.status) && n.includes(normalize(customerOf(s, x).name)));
    if (!o) { k.say(k.t('whose')); return; }
    action.orderId = o.id;
  } else if (kind === 'price') {
    const item = s.menu.find((m) => m.synonyms.some((syn) => n.includes(normalize(syn))));
    const nums = extractNumbers(text);
    if (!item || !nums.length) { k.say(k.t('priceWhich')); return; }
    action = { kind, itemId: item.id, price: nums[nums.length - 1].value };
  }
  const phrase = OWNER_PHRASES[Math.floor(Math.random() * OWNER_PHRASES.length)];
  s.dialog = { kind: 'phrase', phrase, action, prompt: k.t('sayPhrase'), attempts: 0, repeated: false };
  k.say(k.t('sayPhrase'), { kind: 'question' });
  k.effects.push({ type: 'showPhrase', phrase });
  k.listen('free');
}

function doOwnerAction(k, action, now) {
  const s = k.state;
  if (action.kind === 'cancel') {
    const o = orderById(s, action.orderId);
    o.status = 'cancelled';
    k.reply(o.customerId, k.tc(o.customerId, 'cCancelled'));
    k.say(k.t('cancelled'), { kind: 'saved', orderId: o.id });
    k.log(`Cancelled ${o.id}`);
  } else if (action.kind === 'refund') {
    const o = orderById(s, action.orderId);
    o.refundNoted = true;
    k.say(k.t('refundNoted'), { kind: 'saved', orderId: o.id });
    k.log(`Refund noted for ${o.id} (payments are out of scope)`);
  } else if (action.kind === 'price') {
    const item = s.menu.find((m) => m.id === action.itemId);
    item.price = action.price;
    k.say(k.t('priceSet', { item: itemName(s, item.id, s.lang), price: action.price }), { kind: 'saved' });
    k.log(`Price of ${item.name} set to ${action.price}`);
  }
}

function isMenuCommand(text) {
  const n = normalize(text);
  return /^(aaj|आज)\b/.test(n) && /(thali|थाली)/.test(n) && extractNumbers(text).length > 0;
}

function parseMenuCommand(state, text) {
  const n = normalize(text).replace(/^(aaj|आज)\s+/, '');
  const nums = extractNumbers(text);
  const price = nums.length ? nums[nums.length - 1].value : null;
  const before = n.split(/thali|थाली/)[0];
  const dishes = before.split(/\s+(?:aur|and|और)\s+|\s*,\s*|\s+/).filter((w) => w && !/^\d+$/.test(w)).slice(0, 5);
  return { dishes: dishes.map((w) => w.charAt(0).toUpperCase() + w.slice(1)), price };
}

// Timers: quiet mode ending, snoozes, late alerts, closing warning.
export function tick(prev, now) {
  const k = ctx(prev, now);
  const s = k.state;

  // Late alerts break through quiet mode
  for (const o of s.orders) {
    if (o.status !== 'confirmed' || o.alerted) continue;
    const left = promisedMs(o, now) - now;
    if (left > 0 && left <= TIMING.lateAlertMs) {
      o.alerted = true;
      const mins = Math.max(1, Math.round(left / 60000));
      k.say(k.t('lateAlert', { name: customerOf(s, o).name, min: mins }), { kind: 'alert', orderId: o.id });
      k.log(`Late alert ${o.id}`);
    }
  }

  // Morning: once a day, in the first 2 hours after opening, ask for today's menu (unless it was already set).
  const day = new Date(now).toDateString();
  const openAt = new Date(now); openAt.setHours(s.hours.open.hour, s.hours.open.minute || 0, 0, 0);
  if (s.menuAskedOn !== day && s.menuSetOn !== day && !s.dialog && !s.quietUntil
      && now >= openAt.getTime() && now < openAt.getTime() + 2 * 60 * 60 * 1000) {
    s.menuAskedOn = day;
    if (s.forecastLine) k.say(s.forecastLine, { kind: 'info' }); // "Today: about 22-28 thali..."
    k.say(k.t('menuMorning'), { kind: 'info' });
    k.log('Asked for today\'s menu');
  }

  // "Needs you": every 10 minutes, at a calm moment, remind about the oldest unanswered item, with how long it
  // has waited, and ask it again. Quiet mode and any open question come first.
  if (!s.dialog && !s.quietUntil && !(s.holdUntil && now < s.holdUntil) && now - (s.lastReminderAt || 0) >= TIMING.remindEveryMs) {
    // 10 minutes after she last left it, not after it arrived (old items are not reminded at once)
    const item = needsYou(s, now).find((x) => x.reminder && now - (x.leftAt || x.since) >= TIMING.remindEveryMs);
    if (item) {
      s.lastReminderAt = now;
      reopen(k, item, now);
      return k.done();
    }
  }

  if (s.quietUntil && now >= s.quietUntil) {
    s.quietUntil = null;
    const waiting = s.orders.filter((o) => o.status === 'awaiting').length + s.ownerQueue.filter((q) => q.status === 'open').length;
    k.log('Quiet mode ended');
    if (waiting) k.say(k.t('newWork', { n: waiting }), { kind: 'info' });
  }

  if (!s.closingWarned && !s.ordersPaused && closeMs(s, now) - now <= TIMING.closingWarnMs && closeMs(s, now) > now && !s.dialog && !s.quietUntil
      && !(s.holdUntil && now < s.holdUntil) && !s.orders.some((o) => o.status === 'awaiting' && !(s.snoozed[o.id] > now))) {
    s.closingWarned = true;
    const left = s.orders.filter((o) => ['awaiting', 'pending', 'confirmed'].includes(o.status)).length;
    askDialog(k, { kind: 'closing' }, k.t('closingAsk', { n: left }), 'yesno');
    return k.done();
  }

  startNext(k, now);
  return k.done();
}

// ---------- "Needs you": everything waiting on the cook ----------
// Orders left on the buttons, orders snoozed with "later", and customer questions she has not answered.
// Oldest first. `reminder` = not already being asked automatically (so the 10-minute reminder may bring it back).
export function needsYou(state, now) {
  const items = [];
  for (const o of state.orders) {
    const snoozed = state.snoozed[o.id] && state.snoozed[o.id] > now;
    if (o.status === 'pending' || (o.status === 'awaiting' && snoozed)) {
      const c = customerOf(state, o);
      items.push({ kind: 'order', id: o.id, name: c?.name || '', since: o.createdAt || now, leftAt: o.leftAt, reminder: o.status === 'pending', order: o });
    }
  }
  for (const q of state.ownerQueue) {
    if (q.status !== 'open' && q.status !== 'waiting') continue;
    const c = state.customers.find((x) => x.id === q.customerId);
    items.push({ kind: 'question', id: q.id, name: c?.name || '', since: q.at || now, leftAt: q.leftAt, reminder: q.status === 'waiting', question: q });
  }
  return items
    .map((x) => ({ ...x, waitMin: Math.max(0, Math.floor((now - x.since) / 60000)) }))
    .sort((a, b) => a.since - b.since);
}

// Say how long it has waited, then ask it again (order: confirm; question: ask for the answer).
function reopen(k, item, now) {
  const s = k.state;
  const min = Math.max(1, Math.floor((now - item.since) / 60000));
  if (item.kind === 'order') {
    const o = orderById(s, item.id);
    if (!o) return;
    o.status = 'awaiting'; delete s.snoozed[o.id];
    k.say(k.t('remindOrder', { name: item.name, min }), { kind: 'info', orderId: o.id });
    startConfirm(k, o);
  } else {
    const q = s.ownerQueue.find((x) => x.id === item.id);
    if (!q) return;
    q.status = 'open';
    k.say(k.t('remindQ', { name: item.name, min }), { kind: 'info' });
    askDialog(k, { kind: 'ownerQ', questionId: q.id, stage: 'answer' }, k.t('ownerQAsk', { name: item.name, q: (q.cookText || q.text).replace(/\?+$/, '') }), 'free');
  }
  k.log(`Reminder: ${item.kind} ${item.id} waited ${min} min`);
}

// The cook taps an item in "Needs you": ask it now (if nothing else is being asked).
export function askNow(prev, kind, id, now) {
  const k = ctx(prev, now);
  if (k.state.dialog) return k.done();
  const item = needsYou(k.state, now).find((x) => x.kind === kind && x.id === id);
  if (item) reopen(k, item, now);
  return k.done();
}
