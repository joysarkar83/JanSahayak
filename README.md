# JanSahayak

Voice-first web application and Chrome extension that helps Indian citizens apply for government schemes by speaking in Hindi, Hinglish, English, or Chhattisgarhi.

## Project Layout

- `/client` — React 18 + Vite + Tailwind + react-router frontend (`/` landing page, `/chat` hands-free voice assistant, `/settings`, `/helper/:draftId`, `/login`, `/signup`). Uses an `AudioWorklet` (16 kHz mono 16-bit PCM WAV) with client-side noise-floor VAD, Wispr Flow WebSocket streaming, silent browser `SpeechRecognition` backup, `speechSynthesis` TTS (`hi-IN` / `en-IN`), and self-hosted `Doto` / `DotGothic16` / `Inter` / `Noto Sans Devanagari` fonts.
- `/server` — Node 20 + Express + Mongoose + JWT auth backend, Wispr Flow client-token minting (`POST /api/voice/token`), server-side dialogue manager (`POST /api/chat/turn`), strict-JSON LLM parsing (`POST /api/chat/parse`), deterministic eligibility matching (`POST /api/schemes/match`), and draft persistence (`/api/drafts`).
- `/extension` — Chrome Manifest V3 extension (plain JS) with scored field matching (`exact word > phrase > substring`), `all_frames` iframe support, React/Angular controlled input support, fuzzy `<select>` matching, Hindi + English `fieldMap.json`, `"pincode"` support (while skipping captcha, OTP, password, login, and submit), orange unmatched outlines, and an on-page status banner.

## Prerequisites

- **Node.js 20+**
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/jansahayak`) or on MongoDB Atlas
- **LLM API key & model** (`LLM_API_KEY`, `LLM_MODEL`)
- **Wispr Flow API key** (`WISPR_API_KEY`, optional — if omitted or unreachable, the voice layer silently falls back to browser `SpeechRecognition`)

## Setup & Run Steps

### 1. Environment Variables

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

Fill in `MONGODB_URI`, `JWT_SECRET`, `LLM_API_KEY`, `LLM_MODEL`, and (if available) `WISPR_API_KEY`.

### 2. Run Automated Tests & Start the Backend (`/server`)

```bash
cd server
npm install
npm test       # Runs 17 dialogue + extension tests via node:test
npm run seed   # Optional: schemes are also auto-seeded on server start
npm run dev
```

The server starts on `http://localhost:5000`.

### 3. Build or Start the Frontend (`/client`)

```bash
cd client
npm install
npm run dev
```

Open **`http://localhost:5173`** in **Chrome** or **Edge** (microphone access requires `localhost` or HTTPS).

### 4. Load the Chrome Extension (`/extension`)

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the JanSahayak extension icon, log in with your account (`http://localhost:5000`), open a government portal form, and click **Fill**.
