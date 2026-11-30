# JanSahayak

Voice-first web application and Chrome extension that helps Indian citizens apply for government schemes by speaking in 17 languages across 14 scripts.

## Project Layout

- `/client` — React 18 + Vite + Tailwind + react-router + Framer Motion frontend (`/` landing page with Three.js audio-reactive orb & 14-script ticker, `/chat` hands-free voice assistant, `/settings`, `/helper/:draftId`, `/login`, `/signup`).
  - **14-script i18n & Self-Hosted Fonts**: English (`en`), Hinglish (`hinglish`), Hindi (`hi`), Marathi (`mr`), Chhattisgarhi (`hne`), Bengali (`bn`), Assamese (`as`), Gujarati (`gu`), Punjabi (`pa`), Kannada (`kn`), Malayalam (`ml`), Manipuri (`mni`), Odia (`or`), Santali (`sat`), Urdu (`ur`, full RTL layout), Telugu (`te`), and Tamil (`ta`). Fonts (`@fontsource/noto-sans-*`, `@fontsource/noto-nastaliq-urdu`) load dynamically per selected script.
  - **Translation Note**: `en`, `hi`, and `hinglish` are hand-written. All other language files generated via `scripts/translate-i18n.mjs` are **machine-translated and require native speaker review**.
  - **Voice Input & Output**: `AudioWorklet` (16 kHz mono 16-bit PCM WAV) with client-side noise-floor VAD, Wispr Flow WebSocket streaming, silent browser `SpeechRecognition` backup, WebAudio sentence-prefetch TTS via backend Sarvam Bulbul v3 (`hi`, `hinglish`, `hne`, `bn`, `ta`, `te`, `gu`, `kn`, `ml`, `mr`, `pa`, `or`, `en`), and safe language-matched browser `speechSynthesis` (or text-only chip) for `as`, `mni`, `sat`, `ur`.
  - **3D & Motion**: Lazy-loaded Three.js shader orb (`three@0.170.0`, `@react-three/fiber@8.18.0`, `@react-three/drei@9.122.0`) gated by `use3DCapable` (falls back cleanly to 2D CSS orb when `hardwareConcurrency <= 4`, `deviceMemory <= 2`, no WebGL, or `prefers-reduced-motion: reduce`).
- `/server` — Node 20 + Express + Mongoose + JWT auth backend, Wispr Flow client-token minting (`POST /api/voice/token`), Sarvam Bulbul v3 TTS proxy with memory LRU + `server/.cache/tts/` disk cache (`POST /api/tts`), server-side dialogue state machine (`POST /api/chat/turn`), Sahayak persona reply composer (`server/services/persona.js`) with grounded Q&A and 2.5s timeout fallback, strict-JSON LLM parsing (`POST /api/chat/parse`), deterministic eligibility matching (`POST /api/schemes/match`), and draft persistence (`/api/drafts`).
- `/extension` — Chrome Manifest V3 extension (plain JS) with scored field matching, `all_frames` iframe support, React/Angular controlled input support, fuzzy `<select>` matching, Hindi + English `fieldMap.json`, `"pincode"` support, orange unmatched outlines, and an on-page status banner.

## Prerequisites

- **Node.js 20+**
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/jansahayak`) or on MongoDB Atlas
- **LLM API key & model** (`LLM_API_KEY`, `LLM_MODEL`)
- **Sarvam AI API key** (`SARVAM_API_KEY`, `SARVAM_TTS_MODEL=bulbul:v3`, `SARVAM_SPEAKER=priya`)
- **Wispr Flow API key** (`WISPR_API_KEY`, optional — if omitted or unreachable, the voice layer silently falls back to browser `SpeechRecognition`)

## Setup & Run Steps

### 1. Environment Variables

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

Fill in `MONGODB_URI`, `JWT_SECRET`, `LLM_API_KEY`, `LLM_MODEL`, `SARVAM_API_KEY`, `SARVAM_TTS_MODEL`, `SARVAM_SPEAKER`, and `WISPR_API_KEY`.

### 2. Regenerate Machine-Translated i18n Bundles (Optional)

```bash
node scripts/translate-i18n.mjs          # generates missing languages
node scripts/translate-i18n.mjs --force  # overwrites existing machine-translated files
```

### 3. Run Automated Tests & Start the Backend (`/server`)

```bash
cd server
npm install
npm test       # Runs dialogue, extension, and persona validator tests via node:test
npm run seed   # Optional: schemes are also auto-seeded on server start
npm run dev
```

The server starts on `http://localhost:5000`.

### 4. Build or Start the Frontend (`/client`)

```bash
cd client
npm install
npm run build  # Verifies production Vite bundle
npm run dev
```

Open **`http://localhost:5173`** in **Chrome** or **Edge** (microphone access requires `localhost` or HTTPS).

### 5. Load the Chrome Extension (`/extension`)

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the JanSahayak extension icon, log in with your account (`http://localhost:5000`), open a government portal form, and click **Fill**.
