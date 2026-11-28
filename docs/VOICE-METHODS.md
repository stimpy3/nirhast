# How Nirhast will solve the hard voice problems — methods

The two hardest problems in Indian voice AI are **mid-sentence code-switching** and **noisy audio**, while keeping
speech-to-text fast. A home kitchen has all three. This document proposes *how* we will solve each, with the maths. These are proposed methods: we will build and
test them in the next prototype. "Now" marks the parts already in the current prototype.

Audio is processed in frames of 20 ms (320 samples at 16 kHz), windowed (Hann) and transformed with an FFT, so
for frame t we have energy E_t and power spectrum P_t(f).

---

## 1. Noise: hear the cook, not the kitchen

### 1.1 Remove rumble first
Fans, exhaust and gas burners put most of their energy below ~100 Hz; speech starts at the voice's pitch
(roughly 85–255 Hz). A 2nd-order Butterworth high-pass filter at f_c = 100 Hz removes rumble before anything else:

    H(s) = s² / (s² + √2·ω_c·s + ω_c²),  ω_c = 2π·100

(Web Audio's `BiquadFilterNode`, type "highpass", runs this in the browser at no cost.)

### 1.2 Track the kitchen's own noise level (now)
The background energy is learned continuously while nobody is speaking (exponential moving average):

    N_t = α·N_{t−1} + (1 − α)·E_t,   α = 0.95   (≈ 0.4 s memory)

A frame is a *speech candidate* only if it is clearly above that floor:

    SNR_t = 10·log10(E_t / N_t) > θ_snr      (now: RMS > 3·noise ≈ +9.5 dB)

### 1.3 Loud is not speech — check the *shape* of the sound
Loudness alone lets a cooker whistle, a clang or the TV through. Three cheap features separate them:

1. **Voice-band ratio** (speech energy sits between 300 and 3,400 Hz):

       VBR_t = Σ_{300 ≤ f ≤ 3400} P_t(f) / Σ_f P_t(f)        speech: high

2. **Spectral flatness** (geometric mean ÷ arithmetic mean of the spectrum; 1 = flat noise like a fan or pressure
   hiss, near 0 = a pure tone like a whistle):

       SFM_t = exp( (1/K)·Σ_k ln P_t(k) ) / ( (1/K)·Σ_k P_t(k) )

3. **Tonal persistence** — the pressure-cooker whistle is *one steady high tone*. Speech pitch moves; a whistle
   doesn't. With peak frequency f*_t and peak-to-mean ratio R_t = max P_t / mean P_t in 1–5 kHz:

       whistle if  R_t > 20  and  |f*_t − f*_{t−1}| < 50 Hz  for ≥ 300 ms

   **Clang / utensil drop** = a transient: energy jumps > 10 dB in one frame and falls back to N_t within 150 ms
   (now: anything shorter than 250 ms is ignored).

These combine into a speech probability (logistic model, weights fitted on labelled kitchen clips):

    p_speech,t = σ( w1·SNR_t + w2·VBR_t − w3·SFM_t − w4·whistle_t + b ),   σ(x) = 1 / (1 + e^(−x))

with **hysteresis** so speech isn't chopped: start when p > 0.6 for 3 frames, end when p < 0.4 for the end-of-speech
time τ (section 3). Upgrade path: Silero VAD, a small neural voice-activity detector that runs in the browser.

### 1.4 Clean what is left
For steady noise, Wiener-style spectral subtraction per frequency bin, using the learned noise spectrum N(f):

    G(f) = max( 1 − β·N(f) / P(f),  G_min ),   Ŝ(f) = G(f)·X(f),   β ≈ 1–2,  G_min ≈ 0.1

(G_min stops the "musical noise" artefacts of plain subtraction.) Upgrade path: RNNoise (Valin, 2018), a tiny
recurrent network for real-time noise suppression that runs on a phone CPU. We A/B both against the browser's
built-in `noiseSuppression`.

### 1.5 Never act on words the model invented
Whisper can "hear" words in pure noise. Groq returns, per segment, `no_speech_prob`, `avg_logprob` and
`compression_ratio`. A segment is dropped if:

    no_speech_prob > 0.6  and  avg_logprob < −1.0        (probably not speech)
    or compression_ratio > 2.4                             (repetitive output = hallucination loop)

plus a short block-list of known invented phrases ("thank you for watching", "subscribe"). Confidence passed to
the rules: c_asr = exp(avg_logprob).

### 1.6 Half-duplex (now)
The mic is paused while the app speaks, so Nirhast never hears itself; a short tone tells the cook it is listening.

---

## 2. Code-switching: "do thali, ek bina kanda, by 1 o'clock"

### 2.1 Don't force one language
Whisper is told a language token; forcing "hi" makes it translate or mangle the English and Marathi words.
Two methods:
- **Per-utterance language detection** (no forced token), or
- **A code-mix model:** Sarvam's speech-to-text has a `codemix` mode that keeps English words in English and
  Indic words in native script (e.g. "मेरा phone number है …"), and a streaming endpoint.
The engine is chosen per kitchen by measured accuracy (section 4).

### 2.2 Contextual biasing (now, partly)
Whisper conditions on a text prompt (up to 224 tokens). We fill it with the kitchen's own words — menu items,
customer names — and one mixed-language example sentence, which raises the probability of those exact words and of
mixed-script output:

    prompt = "Thali, dal, kanda bhaji, Sharma ji, Deshmukh ji. Do thali ek baje, bina pyaaz, haan."

### 2.3 Normalise before the rules read it (now: digits and whole-number words; fractions next)
Deterministic, testable steps:
1. Script: Devanagari → Roman transliteration (ITRANS-style), so "हां", "haan" and "ha" meet.
2. Digits: ०–९ → 0–9.
3. Number words in three languages → integers, including fractions: paanch / पांच / five = 5, dedh = 1.5,
   dhai = 2.5, saade teen = 3.5.

### 2.4 Fuzzy matching of dishes and names across accents
After transliteration, a heard word h matches a menu entry m by normalised edit distance:

    sim(h, m) = 1 − Lev(h, m) / max(|h|, |m|),   accept if sim ≥ 0.8

(Jaro-Winkler for short names; a phonetic key so "kanda" ≈ "khanda".)

### 2.5 Use what the app just asked (dialog-state prior)
After "Sharma ji, 2 thali, 1 baje. Haan?" the cook almost certainly says yes, no, a number or "later". Bayes:

    P(intent | heard, state) ∝ P(heard | intent) · P(intent | state)

with P(intent | state) high for the expected intents (e.g. 0.9 shared by yes / no / number / later, 0.1 for
everything else). Act only if the best posterior ≥ 0.6 (now: the same 0.6 confidence bar); otherwise "Phir boliye".
Side effect: **TV and helper chatter** has low likelihood for every expected intent, so it is ignored quietly
instead of triggering an error.

### 2.6 Adapt to each kitchen's accent from corrections
Every correction is a free label: "galat, wapas", or a button tap after a wrong guess, gives a pair
(heard h → meant m). For each heard form h:

    add rule h → m  if  count(h → m) ≥ 3  and  count(h → m) / count(h) ≥ 0.7

and m is added to the biasing prompt. Later, with the cook's consent, accumulated clips fine-tune the speech model
per region (low-rank adapters, LoRA) for Marathi-accented and Bambaiya Hindi.

---

## 3. Latency: reply in about a second

### 3.1 The budget
From the end of the cook's speech to the start of the reply:

    T_reply = T_end + T_upload + T_stt + T_understand + T_voice

Target: **p50 < 1.0 s, p95 < 2.0 s**, measured per stage on every turn.

### 3.2 Adaptive end-of-speech (now, partly)
How long to wait in silence before deciding she is done depends on what we asked:

    τ(state) = 0.6 s for haan / nahi,  1.0 s for free speech,  1.5–2.0 s when a number is expected

(now: 1.0 s and 2.0 s). Short answers stop being made to wait for long ones.

### 3.3 Rules first, AI only when needed
Rules understand "haan", "nahi", "2 nahi, 3" instantly. The AI labeller is called only when the rules are unsure:

    E[T_understand] = (1 − p_rule) · T_llm  ≈ (1 − 0.8) · 0.7 s ≈ 0.14 s     (vs 0.7 s for every turn)

### 3.4 Streaming speech-to-text
Instead of sending the whole clip after she stops, audio frames are streamed over a WebSocket while she speaks
(Sarvam's streaming endpoint; Sarvam states sub-250 ms latency). Then T_stt after the end of speech is only the tail:

    T_stt ≈ t_tail  instead of  t_tail + duration_of_clip / decode_speed + T_upload

### 3.5 Pre-made voice lines (now, partly)
Replies are fixed templates, so the voice audio is cached. With cache hit rate h:

    E[T_voice] = (1 − h) · T_synth      → pre-generate the 20 most common lines at Start, so h → ~0.9

---

## 4. How we will test it in the next prototype (short)
A fixed set of labelled clips — Hindi, Marathi, English and mixed, with fan, cooker whistle, clangs and TV mixed in
at 20, 10 and 5 dB SNR — runs on every change. We report word error rate,

    WER = (S + D + I) / N     (substitutions, deletions, insertions over reference words)

**intent accuracy** (did the rules get yes / no / 3 right — the number that matters for the cook), false "yes" rate
(must be ~0), and p50 / p95 latency per stage. A change ships only if intent accuracy goes up and false "yes" stays at 0.

---

## Sources
- Groq speech-to-text docs (verbose_json: avg_logprob, compression_ratio, no_speech_prob): https://console.groq.com/docs/speech-to-text
- OpenAI transcription reference (logprob < −1, compression ratio > 2.4 as failure signals): https://developers.openai.com/api/reference/python/resources/audio/subresources/transcriptions/methods/create
- Sarvam streaming speech-to-text (codemix mode, WebSocket): https://docs.sarvam.ai/api-reference-docs/speech-to-text/apis/streaming
- Sarvam speech-to-text API overview: https://www.sarvam.ai/apis/speech-to-text
- J.-M. Valin, "A Hybrid DSP/Deep Learning Approach to Real-Time Full-Band Speech Enhancement" (RNNoise), 2018.
- Silero VAD (open-source voice activity detector): https://github.com/snakers4/silero-vad
