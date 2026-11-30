# JanSahayak

Voice-first web application and Chrome extension that helps Indian citizens apply for government schemes by speaking in 17 languages across 14 scripts.

## Project Layout

- `/client` — React 18 + Vite + Tailwind + react-router + Framer Motion frontend (`/` interactive dashboard with shared single-`<Canvas>` multi-`<View>` Three.js 3D components per section, `/chat` hands-free voice assistant with conversation history & Master Profile Card, `/settings`, `/helper/:draftId`, `/login`, `/signup`).
  - **14-Script i18n & Global Language Sync**: English (`en`), Hinglish (`hinglish`), Hindi (`hi`), Marathi (`mr`), Chhattisgarhi (`hne`), Bengali (`bn`), Assamese (`as`), Gujarati (`gu`), Punjabi (`pa`), Kannada (`kn`), Malayalam (`ml`), Manipuri (`mni`), Odia (`or`), Santali (`sat`), Urdu (`ur`, full RTL layout), Telugu (`te`), and Tamil (`ta`). Selecting a language from the navbar dropdown updates the entire website, Noto script fonts, RTL/LTR direction, and chat turns immediately, while stored user profile and form draft cards remain normalized in **English only**.
  - **Translation Note**: `en`, `hi`, and `hinglish` are hand-written. All other language files generated via `scripts/translate-i18n.mjs` are **machine-translated and require native speaker review**.
  - **Free Indian-Language Voice Input & Output**: `AudioWorklet` (16 kHz mono 16-bit PCM WAV) with client-side noise-floor VAD posts utterances to `POST /api/voice/transcribe` (Sarvam AI `saaras:v3` → Groq Whisper free tier → Google Gemini audio multimodal free tier) with automatic browser `SpeechRecognition` fallback. Output uses WebAudio sentence-prefetch TTS via backend Sarvam Bulbul v3 (`hi`, `hinglish`, `hne`, `bn`, `ta`, `te`, `gu`, `kn`, `ml`, `mr`, `pa`, `or`, `en`) and safe exact-language browser voices (or text-only chip) for `as`, `mni`, `sat`, `ur`.
  - **Smart Pre-Fill Confirmation & Conversation History**: Every conversation persists to MongoDB along with its formed `Draft`, while `User.profile` accumulates the latest verified English details across all conversations. When selecting a scheme, JanSahayak asks confirmation **only** for pre-saved profile fields required by that scheme; any corrections immediately update both the draft and the Master Profile Card.
  - **3D & Motion**: Shared WebGL `<Canvas>` + `@react-three/drei` `<View>` renders the tappable Hero 3D Orb (which launches `/chat`), Schemes Crystal, How-It-Works Torus Knot, and 14-Script Polyhedron Globe, gated by `use3DCapable` (clean 2D fallback when `hardwareConcurrency <= 4`, `deviceMemory <= 2`, no WebGL, or `prefers-reduced-motion: reduce`).
- `/server` — Node 20 + Express + Mongoose + JWT auth backend: free Indian STT (`POST /api/voice/transcribe`), conversation & draft history (`GET/POST /api/conversations`), Sarvam Bulbul v3 TTS proxy with memory LRU + `server/.cache/tts/` cache (`POST /api/tts`), server-side dialogue state machine (`POST /api/chat/turn`, `POST /api/chat/reprompt`), Sahayak persona composer (`server/services/persona.js`), deterministic eligibility matching (`POST /api/schemes/match`), and draft persistence (`/api/drafts`).
- `/extension` — Chrome Manifest V3 extension (plain JS) with scored field matching, `all_frames` iframe support, React/Angular controlled input support, fuzzy `<select>` matching, Hindi + English `fieldMap.json`, `"pincode"` support, orange unmatched outlines, and an on-page status banner.

## Prerequisites

- **Node.js 20+**
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/jansahayak`) or on MongoDB Atlas
- **LLM API key & model** (`LLM_API_KEY`, `LLM_MODEL` — e.g. free Google AI Studio Gemini key; also powers free audio STT fallback)
- **Sarvam AI API key** (`SARVAM_API_KEY`, `SARVAM_TTS_MODEL=bulbul:v3`, `SARVAM_SPEAKER=priya` — optional; free starter credits cover `saaras:v3` STT & Bulbul v3 TTS)

## Setup & Run Steps

### 1. Environment Variables

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

Fill in `MONGODB_URI`, `JWT_SECRET`, `LLM_API_KEY`, `LLM_MODEL`, and optionally `SARVAM_API_KEY` / `GROQ_API_KEY`.

### 2. Run Automated Tests & Start the Backend (`/server`)

```bash
cd server
npm install
npm test       # Runs 28 dialogue, prefill confirmation, extension, and persona tests
npm run seed   # Optional: schemes are also auto-seeded on server start
npm run dev
```

The server starts on `http://localhost:5000`.

### 3. Build or Start the Frontend (`/client`)

```bash
cd client
npm install
npm run build  # Verifies production Vite bundle
npm run dev
```

Open **`http://localhost:5173`** in **Chrome** or **Edge** (microphone access requires `localhost` or HTTPS).

### 4. Load the Chrome Extension (`/extension`)

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the JanSahayak extension icon, log in with your account (`http://localhost:5000`), open a government portal form, and click **Fill**.
