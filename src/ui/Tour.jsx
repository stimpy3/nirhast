// First-visit guided tour (for judges and new users): each step highlights a real part of the screen.
// Shown once (remembered in this browser); the "?" in the top bar replays it. Skip, Back and Esc always work.
// The tour never blocks the app: taps outside the bubble go through, so you can try each step while it is open.
// Text follows the app language (English first; Hindi and Marathi need a native-speaker check).
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const SEEN_KEY = 'nirhast-tour-seen-v1';

// tab: which screen to show; target: CSS selector to highlight (null = centred card, no highlight);
// place: 'top' keeps the bubble at the top of the screen (for steps where you use the page underneath).
export const TOUR_STEPS = [
  { tab: 'kitchen', target: null },
  { tab: 'kitchen', target: '.lang-cards' },
  { tab: 'kitchen', target: '.start-hero .cta-primary, .mic-card' },
  { tab: 'chat', target: '.wa', place: 'top' }, // whole chat lit, bubble at the top: you can type and read replies
  { tab: 'kitchen', target: '.tabbar .tab:nth-child(1)' },
  { tab: 'kitchen', target: '.next-box' },
  { tab: 'kitchen', target: '.bell' },
  { tab: 'analytics', target: '.tabbar .tab:nth-child(3)' },
  { tab: 'owner', target: '.avatar' },
  { tab: 'kitchen', target: null },
];

// [title, body] per step, same order as TOUR_STEPS.
const TEXT = {
  en: [
    ['Welcome to Nirhast', 'A hands-free kitchen assistant: customers order on WhatsApp, the cook answers by voice while she cooks. This 1-minute tour shows how to try it.'],
    ['Pick a language', 'The app speaks and listens in English, Hindi or Marathi. Customers can still write in any of them.'],
    ['Start the kitchen', 'Press Start kitchen and allow the microphone (Chrome or Edge). From then on the cook never needs to touch the phone.'],
    ['Be the customer', 'This chat is an example: you type as the customer and Nirhast replies, like on their normal WhatsApp. "Hi", menu and price questions get an automatic reply, with no cook involved. Once the kitchen is started, complete orders and questions that need her are read out. Tap "2 thali 1 baje" or "menu dikhaiye".'],
    ['Answer by voice', 'Back on Kitchen, Nirhast reads the order aloud: "Sharma ji, 2 thali, 1 pm. Yes?" Say "haan", or "2 nahi, 3" to change it, or tap Yes. The customer gets "Order confirmed" only after it is saved.'],
    ['What to cook first', 'Say "ab kya banaun?" and it tells you what to cook next. Say "abhi mat bolo" for quiet mode.'],
    ['Needs you', 'Anything you did not answer waits here, with how long it has waited. Every 10 minutes Nirhast reminds you once, at a calm moment.'],
    ['Insights for the owner', 'Today’s forecast with its reasoning, the order pipeline, time saved and customer feedback.'],
    ['Setup', 'The profile circle (or the Setup tab) opens the menu, prices and opening hours. The menu is the source of truth for every reply.'],
    ['You’re ready', 'This online version runs without AI keys: the browser’s own voice and speech recognition, and word rules for understanding. The full version (AI understanding, natural Hindi and Marathi voice, translation, real WhatsApp) is shown in our video. Press ? at the top to see this tour again.'],
  ],
  hi: [
    ['निरहस्त में स्वागत है', 'बिना हाथ लगाए चलने वाला किचन सहायक: ग्राहक WhatsApp पर ऑर्डर करते हैं, खाना बनाते हुए आप आवाज़ से जवाब देती हैं। यह 1 मिनट का टूर दिखाएगा कि इसे कैसे आज़माएँ।'],
    ['भाषा चुनिए', 'ऐप अंग्रेज़ी, हिंदी या मराठी में बोलता और सुनता है। ग्राहक इनमें से किसी भी भाषा में लिख सकते हैं।'],
    ['किचन शुरू कीजिए', 'किचन शुरू करने का बटन दबाइए और माइक की अनुमति दीजिए (Chrome या Edge)। इसके बाद फ़ोन छूने की ज़रूरत नहीं।'],
    ['ग्राहक बनिए', 'यह चैट एक उदाहरण है: आप ग्राहक बनकर लिखिए और निरहस्त जवाब देता है, जैसे उनके आम WhatsApp पर। "Hi", मेनू और दाम के सवालों का जवाब अपने-आप जाता है, आपको कुछ नहीं करना। किचन शुरू होने पर पूरे ऑर्डर और ज़रूरी सवाल पढ़कर सुनाए जाते हैं। "2 thali 1 baje" या "menu dikhaiye" दबाइए।'],
    ['आवाज़ से जवाब दीजिए', 'किचन पर निरहस्त ऑर्डर पढ़कर सुनाता है: "शर्मा जी, 2 थाली, 1 बजे। हाँ?" "हाँ" कहिए, बदलने के लिए "2 नहीं, 3" कहिए, या हाँ बटन दबाइए। ग्राहक को "ऑर्डर पक्का" तभी जाता है जब ऑर्डर सेव हो जाए।'],
    ['पहले क्या बनाएँ', '"अब क्या बनाऊँ?" कहिए, वह बताएगा पहले क्या बनाना है। शांत रखने के लिए "अभी मत बोलो" कहिए।'],
    ['आपका इंतज़ार', 'जिसका जवाब आपने नहीं दिया, वह यहाँ रहता है, साथ में कितनी देर से इंतज़ार है। हर 10 मिनट में निरहस्त शांत समय पर एक बार याद दिलाता है।'],
    ['मालिक के लिए जानकारी', 'आज का अनुमान और उसकी वजह, ऑर्डर की स्थिति, बचा हुआ समय और ग्राहकों की राय।'],
    ['सेटअप', 'प्रोफ़ाइल गोला (या सेटअप टैब) मेनू, दाम और खुलने का समय खोलता है। हर जवाब मेनू से ही बनता है।'],
    ['आप तैयार हैं', 'यह ऑनलाइन वर्ज़न बिना AI keys के चलता है: ब्राउज़र की अपनी आवाज़ और सुनने की सुविधा, और समझने के लिए शब्दों के नियम। पूरा वर्ज़न (AI समझ, हिंदी-मराठी में असली आवाज़, अनुवाद, असली WhatsApp) हमारे वीडियो में है। टूर दोबारा देखने के लिए ऊपर ? दबाइए।'],
  ],
  mr: [
    ['निरहस्तमध्ये स्वागत आहे', 'हात न लावता चालणारा किचन सहाय्यक: ग्राहक WhatsApp वर ऑर्डर देतात, स्वयंपाक करताना तुम्ही आवाजाने उत्तर देता. हा 1 मिनिटाचा टूर कसं वापरायचं ते दाखवेल.'],
    ['भाषा निवडा', 'ॲप इंग्रजी, हिंदी किंवा मराठीत बोलतं आणि ऐकतं. ग्राहक यापैकी कोणत्याही भाषेत लिहू शकतात.'],
    ['किचन सुरू करा', 'किचन सुरू करण्याचं बटण दाबा आणि माइकची परवानगी द्या (Chrome किंवा Edge). त्यानंतर फोनला हात लावायची गरज नाही.'],
    ['ग्राहक बना', 'हे चॅट एक उदाहरण आहे: तुम्ही ग्राहक म्हणून लिहा आणि निरहस्त उत्तर देतं, त्यांच्या नेहमीच्या WhatsApp सारखं. "Hi", मेनू आणि किमतीच्या प्रश्नांना आपोआप उत्तर जातं, तुम्हाला काही करावं लागत नाही. किचन सुरू झाल्यावर पूर्ण ऑर्डर आणि महत्त्वाचे प्रश्न वाचून दाखवले जातात. "2 thali 1 baje" किंवा "menu dikhaiye" दाबा.'],
    ['आवाजाने उत्तर द्या', 'किचनवर निरहस्त ऑर्डर वाचून दाखवतं: "शर्मा जी, 2 थाळी, 1 वाजता. हो?" "हो" म्हणा, बदलायला "2 नाही, 3" म्हणा, किंवा हो बटण दाबा. ऑर्डर सेव्ह झाल्यावरच ग्राहकाला "ऑर्डर पक्की" जातं.'],
    ['आधी काय बनवायचं', '"आता काय बनवू?" म्हणा, ते पुढे काय बनवायचं ते सांगेल. शांत ठेवायला "आत्ता बोलू नका" म्हणा.'],
    ['तुमची वाट', 'ज्याचं उत्तर तुम्ही दिलं नाही ते इथे राहतं, किती वेळ वाट पाहतंय तेही. दर 10 मिनिटांनी निरहस्त शांत वेळी एकदा आठवण करून देतं.'],
    ['मालकासाठी माहिती', 'आजचा अंदाज आणि त्याचं कारण, ऑर्डरची स्थिती, वाचलेला वेळ आणि ग्राहकांचा अभिप्राय.'],
    ['सेटअप', 'प्रोफाइल वर्तुळ (किंवा सेटअप टॅब) मेनू, किंमती आणि उघडण्याची वेळ उघडतं. प्रत्येक उत्तर मेनूवरूनच तयार होतं.'],
    ['तुम्ही तयार आहात', 'ही ऑनलाइन आवृत्ती AI keys शिवाय चालते: ब्राउझरचा स्वतःचा आवाज आणि ऐकण्याची सोय, आणि समजण्यासाठी शब्दांचे नियम. पूर्ण आवृत्ती (AI समज, हिंदी-मराठीत नैसर्गिक आवाज, भाषांतर, खरं WhatsApp) आमच्या व्हिडिओत आहे. टूर पुन्हा पाहायला वर ? दाबा.'],
  ],
};

// Last step when the server has the AI keys (e.g. on the team's laptop): no "without keys" note.
const FULL_LAST = {
  en: 'This version runs with AI understanding, natural Hindi and Marathi voice and translation. Press ? at the top to see this tour again.',
  hi: 'यह वर्ज़न AI समझ, हिंदी-मराठी में असली आवाज़ और अनुवाद के साथ चलता है। टूर दोबारा देखने के लिए ऊपर ? दबाइए।',
  mr: 'ही आवृत्ती AI समज, हिंदी-मराठीत नैसर्गिक आवाज आणि भाषांतरासह चालते. टूर पुन्हा पाहायला वर ? दाबा.',
};

const LABELS = {
  en: { hide: 'Hide', resume: 'Continue', tour: 'Tour', of: 'of', skip: 'Skip tour', restart: 'Start over', back: 'Back', next: 'Next', first: 'Show me', done: 'Got it' },
  hi: { hide: 'छिपाएँ', resume: 'जारी रखें', tour: 'टूर', of: '/', skip: 'टूर छोड़ें', restart: 'फिर से शुरू', back: 'पीछे', next: 'आगे', first: 'दिखाइए', done: 'समझ गई' },
  mr: { hide: 'लपवा', resume: 'पुढे चला', tour: 'टूर', of: '/', skip: 'टूर वगळा', restart: 'पुन्हा सुरू', back: 'मागे', next: 'पुढे', first: 'दाखवा', done: 'समजलं' },
};

export function tourSeen() {
  try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
function markSeen() {
  try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode: tour may show again, that's fine */ }
}

const PAD = 8; // space around the highlighted element
const ADVANCE_MS = 1500; // chat step: time to see the reply in the chat before moving on
const SIDE_MIN = 992; // from this window width there is room for the bubble beside the 448px app column

export default function Tour({ open, onClose, setTab, full = false, lang = 'en', askingOrder = null, onScreen }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const [mini, setMini] = useState(false); // tour shrunk to a pill so the page underneath is fully visible
  const nextRef = useRef(null);
  const [wide, setWide] = useState(() => window.innerWidth >= SIDE_MIN);
  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= SIDE_MIN);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const step = TOUR_STEPS[i];
  const last = i === TOUR_STEPS.length - 1;
  const L = LABELS[lang] || LABELS.en;
  const text = TEXT[lang] || TEXT.en;

  // Skip keeps you where you are and remembers the step: "?" continues from there (or "Start over").
  const close = useCallback(() => { markSeen(); onClose(); }, [onClose]);
  const finish = useCallback(() => { markSeen(); setI(0); onClose(); }, [onClose]);
  useEffect(() => { setMini(false); }, [i, open]);

  // Tell the app which screen the open tour step is on (null when closed).
  useEffect(() => { onScreen?.(open ? step.tab : null); }, [open, step, onScreen]);

  // Chat step: when an order placed here reaches the cook (Nirhast asks about it), go on to the next step.
  // An order that was already being asked when the step opened does not count.
  const askedBefore = useRef(null);
  useEffect(() => { askedBefore.current = askingOrder; }, [i, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || step.tab !== 'chat' || !askingOrder || askingOrder === askedBefore.current) return undefined;
    const id = setTimeout(() => setI(i + 1), ADVANCE_MS);
    return () => clearTimeout(id);
  }, [open, i, step, askingOrder]);

  // Switch to the step's screen, then find and measure the element to highlight.
  useLayoutEffect(() => {
    if (!open) return undefined;
    setTab(step.tab);
    let raf = 0; let tries = 0;
    const measure = () => {
      const el = step.target ? document.querySelector(step.target) : null;
      if (step.target && !el && tries++ < 20) { raf = requestAnimationFrame(measure); return; }
      if (!el) { setRect(null); return; }
      if (step.place !== 'top') el.scrollIntoView({ block: 'center', behavior: 'instant' });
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

  if (mini && !wide) {
    return (
      <button className="tour-pill" onClick={() => setMini(false)}>
        {L.tour} {i + 1} {L.of} {TOUR_STEPS.length} · {L.resume}
      </button>
    );
  }

  // Wide screens: beside the app, so it never covers it. Narrow screens: below the highlight if there is room,
  // otherwise above. Centred when nothing is highlighted.
  const side = wide && !!step.target;
  const compact = !side && step.place === 'top';
  const vh = window.innerHeight;
  let bubbleStyle;
  if (side) {
    bubbleStyle = undefined; // placed by .tour-bubble.side
  } else if (step.place === 'top') {
    bubbleStyle = { top: 64 };
  } else if (rect) {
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
      <div className={`tour-bubble ${side ? 'side' : ''} ${compact ? 'compact' : ''}`} style={bubbleStyle}>
        <div className="tour-top">
          <span className="tour-count">{i + 1} {L.of} {TOUR_STEPS.length}</span>
          <span className="tour-top-actions">
            {compact && <button className="tour-skip" onClick={() => setMini(true)}>{L.hide}</button>}
            {i > 0 && <button className="tour-skip" onClick={() => setI(0)}>{L.restart}</button>}
            {!last && <button className="tour-skip" onClick={close}>{L.skip}</button>}
          </span>
        </div>
        <h2 id="tour-title">{text[i][0]}</h2>
        <p id="tour-body">{last && full ? (FULL_LAST[lang] || FULL_LAST.en) : text[i][1]}</p>
        <div className="tour-dots" aria-hidden="true">
          {TOUR_STEPS.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}
        </div>
        <div className="tour-actions">
          {i > 0 && <button className="tour-back" onClick={() => setI(i - 1)}>{L.back}</button>}
          <button ref={nextRef} className="tour-next" onClick={() => (last ? finish() : setI(i + 1))}>
            {last ? L.done : i === 0 ? L.first : L.next}
          </button>
        </div>
      </div>
    </div>
  );
}
