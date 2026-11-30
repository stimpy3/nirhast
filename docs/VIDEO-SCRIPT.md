# 3-minute demo video — script version 1

Goal: show what makes Nirhast **different**, working live, in under 3:00. Common features (menu, prices) get seconds;
the differentiators get the time. Every scene shows the product working, not slides.

## Before you record (10 minutes)
- Chrome on the laptop, `http://localhost:8080`, keys in `.env` (Groq + Sarvam; WhatsApp if the branch is merged).
- The guided tour does not pop up on your laptop (it has keys); it only opens by itself on the live link and in Docker without keys. The **?** button opens it if you want to show it.
- **Reset the demo** (`?demo=1` → Demo tools → Reset), then reload without `?demo=1` so no demo tools show.
- Phone: WhatsApp open on the chat with the kitchen number. If using Twilio, send `join although-theory` again first
  (it lasts 72 hours).
- After the last reload, set closing time to **11:59 pm** in **Setup** if recording in the evening, or the closing
  warning interrupts.
- Quiet room, laptop mic close to you. Screen recorder at 1080p (OBS or Windows Game Bar: Win+Alt+R).
- Record the phone with a second phone, or mirror it on screen (Windows "Phone Link").
- **No phone?** Use the Chat tab instead of WhatsApp in every scene; it runs exactly the same rules.
- Speak the lines in **bold quotes** out loud to the app. Lines in *italics* are your voiceover.

## The script

| Time | Screen | What you do / say |
|---|---|---|
| **0:00–0:15** Hook | Kitchen screen, orb | *"This is a home tiffin kitchen in Mumbai. Orders come on WhatsApp — right in the lunch rush, when her hands are in the dough. Nirhast lets her run the business without touching the phone."* |
| **0:15–0:35** Different #6 + #4: stays on WhatsApp, answers routine questions itself | Phone (or Chat tab) | Send `menu dikhaiye` → Hindi menu comes back in seconds. Send `paneer hai aaj?` → "Sorry, no paneer today" + menu. *"Customers stay on WhatsApp. Routine questions never reach the cook — she isn't disturbed at all."* Point at **Saved today** going up. |
| **0:35–1:05** Different #2: never guesses | Phone, then Kitchen | Send `2 thali 1 baje` from a **new** number (or a customer without address). Nirhast asks the *customer*: "Please send your address." Reply with an address. *"Only complete orders reach the kitchen. Missing details are asked to the customer — never guessed."* |
| **1:05–1:35** Different #1: hands never touch the phone | Kitchen (Start kitchen pressed) | Nirhast reads aloud: "Riya ji, 2 thali, 1 pm. Yes?" Say **"2 nahi, 3"** → it reads back 3. Say **"haan"**. Cut to phone: "Order confirmed: 3 thali…" *"No button, no wake word. She corrects with one phrase, and the customer hears 'confirmed' only after it's saved."* |
| **1:35–1:50** Different #2: noise is never a yes | Kitchen | Make a noise or mumble → "Phir boliye". Mumble again → "Haan ya nahi boliye" → big buttons appear. *"Noise never counts as yes."* (Optional: say **"galat, wapas"** to show undo.) |
| **1:50–2:15** Different #5: runs the kitchen | Kitchen | Say **"ab kya banaun?"** → it says what to cook first. Say **"aaj kitne thali?"** → prep count. Say **"abhi mat bolo"** → "10 minute?" → quiet. *"It tells her what to cook first, how much to prep — and stays quiet when she asks."* |
| **2:15–2:40** Different #3: speaks like Mumbai kitchens | Kitchen language → **मराठी**; phone in English | Customer sends `Can you deliver to Bandra tomorrow?` → the cook hears it **in Marathi**. Answer in Marathi, e.g. **"हो, उद्या येईल"**. Phone shows her words + English translation. *"Hindi, Marathi, English, mixed — the customer and the cook each use their own language."* |
| **2:40–2:52** Different #5: forecast | Insights tab | Show **Today's forecast** and the bars (read the numbers on screen). *"Every morning it tells her how many thalis to expect, from the same weekday over the last four weeks."* |
| **2:52–3:00** Close | Kitchen | *"Rules decide, the AI only sorts — so it never invents a price or a promise. Nirhast: the business keeps running while she cooks."* |

## Optional extra line (only if there are seconds left)
At the close, before the last sentence: *"Next, we're tackling the hardest part of Indian voice AI: mid-sentence
code-switching and a noisy kitchen — so it ignores the pressure cooker, not the cook."* (Details: deck slide 15.)

## If something goes wrong while recording
- Mic mishears → just say it again; if it keeps failing, tap the Yes/No buttons (they are part of the design: the
  error ladder ends in buttons).
- A reply is slow → keep talking over it in the edit, or cut the wait.
- Don't chase perfection: two clean takes per scene, then stitch them (YouTube's editor or Clipchamp, built into Windows).

## Upload
- YouTube → **Unlisted** (or Public), **under 3:00**. Title: "Nirhast — hands-free WhatsApp orders for home kitchens (SayLess)".
- Check the link opens in a private window before submitting. Vimeo / Google Drive links are rejected.
