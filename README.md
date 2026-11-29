# JanSahayak

Voice-first web application and Chrome extension that helps Indian citizens apply for government schemes by speaking in Hindi, Hinglish, English, or Chhattisgarhi.

## Project Layout

- `/client` — React 18 + Vite + Tailwind + react-router frontend with `AudioWorklet` (16 kHz mono 16-bit PCM WAV) Wispr Flow WebSocket streaming, `speechSynthesis` TTS (`hi-IN` / `en-IN`), and i18n JSON bundles (`hi`, `hinglish`, `en`, `other`).
- `/server` — Node 20 + Express + Mongoose + JWT auth backend, Wispr Flow client-token minting (`POST /api/voice/token`), strict-JSON LLM parsing (`POST /api/chat/parse`), deterministic eligibility matching (`POST /api/schemes/match`), and draft persistence (`/api/drafts`).
- `/extension` — Chrome Manifest V3 extension (plain JS) that fetches the latest draft (`GET /api/drafts/latest`), provides Copy buttons, and autofills matched portal inputs using `fieldMap.json` while outlining unmatched inputs in orange and never touching captcha, OTP, login, or Submit.

## Prerequisites

- **Node.js 20+**
- **MongoDB** running locally or on Atlas
- **Wispr Flow API key** (`WISPR_API_KEY`)
- **LLM API key & model** (`LLM_API_KEY`, `LLM_MODEL`)

## Setup & Run Steps

### 1. Environment Variables

Copy `.env.example` to `.env` in the project root (or inside `/server`):

```bash
cp .env.example .env
```

Fill in `MONGODB_URI`, `JWT_SECRET`, `WISPR_API_KEY`, `LLM_API_KEY`, and `LLM_MODEL`.

### 2. Start the Backend (`/server`)

```bash
cd server
npm install
npm run seed   # Optional: schemes are also auto-seeded on server start
npm run dev
```

The server starts on `http://localhost:5000`.

### 3. Start the Frontend (`/client`)

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173` in Chrome/Edge (microphone access requires `localhost` or HTTPS).

### 4. Load the Chrome Extension (`/extension`)

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the JanSahayak extension icon, log in with your account (`http://localhost:5000`), open a government portal form, and click **Fill**.
