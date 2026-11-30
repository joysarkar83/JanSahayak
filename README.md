# JanSahayak

Voice-first web application and Chrome Manifest V3 extension that helps Indian citizens discover and apply for government welfare schemes across 17 languages and 14 scripts, built with an Ivory & Obsidian theme, light/dark mode toggle, and interactive 3D scenes.

## Project Structure

- **`client/`** — React 18 + Vite + Tailwind CSS + Framer Motion + Three.js (`@react-three/fiber` / `@react-three/drei`) frontend:
  - `/` — Interactive dashboard featuring a floating pill navigation bar (theme switch + searchable 14-script language picker + profile/auth), dynamic background, tappable Hero 3D Mic Orb (launches `/chat`), and three alternating 3D interactive sections.
  - `/chat` — Hands-free voice assistant (`AudioWorklet` 16 kHz PCM + VAD) with past conversation & draft history, live form checklist, and English-normalized Master Profile Card.
  - `/settings` — Edit saved profile fields and preferred language/script.
  - `/helper/:draftId` — Field-by-field copy & read-aloud helper in official portal order.
  - `/login`, `/signup` — JWT authentication pages.
- **`server/`** — Node.js + Express + Mongoose backend:
  - Free Indian-language STT (`POST /api/voice/transcribe` via Sarvam AI `saaras:v3` → Groq Whisper → Gemini multimodal audio fallback)
  - Sarvam Bulbul v3 TTS proxy with memory LRU & disk cache (`POST /api/tts`)
  - Stateful dialogue manager (`POST /api/chat/turn`, `POST /api/chat/reprompt`) & persona composer (`server/services/persona.js`)
  - Deterministic scheme eligibility matcher (`POST /api/schemes/match`), conversation persistence (`/api/conversations`), and draft storage (`/api/drafts`)
  - Production static SPA serving from `client/dist` when built
- **`extension/`** — Chrome Manifest V3 extension (`content.js`, `fieldMap.json`, `popup.*`) with scored input matching, iframe support, React/Angular input dispatching, fuzzy `<select>` matching, and safety filters (strictly skips CAPTCHA, OTP, password, and final submit buttons).
- **`scripts/`** — Utility scripts such as `scripts/translate-i18n.mjs` for regional locale generation.
- **`Dockerfile` & `docker-compose.yml`** — Multi-stage production container build and MongoDB orchestration.

### Language & Translation Notes

- Supported codes: `en`, `hinglish`, `hi`, `mr`, `hne`, `bn`, `as`, `gu`, `pa`, `kn`, `ml`, `mni`, `or`, `sat`, `ur` (RTL), `te`, `ta`.
- Hand-written bundles: `en`, `hi`, `hinglish`. Other regional language JSON files in `client/src/i18n/` were generated with `scripts/translate-i18n.mjs` and are **machine-translated — native speaker review is recommended**.
- User profile cards and saved form drafts are always stored in **English** so portal autofill works reliably regardless of UI language.

---

## Prerequisites

- **Option 1 (Docker):** Docker Engine & Docker Compose v2
- **Option 2 (Local Node):** **Node.js 20+** (tested on Node 22 / 26) and **MongoDB** (local `mongodb://127.0.0.1:27017/jansahayak` or MongoDB Atlas)
- **API Keys:**
  - `LLM_API_KEY` (e.g., Google AI Studio Gemini key; also supports audio STT fallback)
  - `GROQ_API_KEY` (optional: free fallback LLM & `whisper-large-v3-turbo` STT)
  - `SARVAM_API_KEY` (optional: `saaras:v3` STT & `bulbul:v3` Indian-language TTS)

---

## 1. Configure Environment Variables

Create a root `.env` file from `.env.example` before launching (never commit `.env`):

```bash
cp .env.example .env
```

Key variables in `.env`:

| Variable | Description | Default / Example |
|---|---|---|
| `PORT` | Backend server port | `5000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/jansahayak` |
| `JWT_SECRET` | Secret key for signing auth tokens | Long random string |
| `LLM_API_KEY` | Primary Gemini / OpenAI-compatible key | Required for LLM NLU & replies |
| `LLM_MODEL` | Primary Gemini model | `gemini-flash-lite-latest` |
| `LLM_FALLBACK_MODELS` | Comma-separated fallback Gemini models | `gemini-3.5-flash-lite,gemini-3.1-flash-lite` |
| `GROQ_API_KEY` | Groq API key for LLM fallback & Whisper STT | Optional (`gsk_...`) |
| `GROQ_LLM_MODEL` | Groq fallback chat model | `llama-3.3-70b-versatile` |
| `GROQ_STT_MODEL` | Groq Whisper STT model | `whisper-large-v3-turbo` |
| `SARVAM_API_KEY` | Sarvam AI key for STT & Bulbul TTS | Optional (`sk_...`) |
| `SARVAM_STT_MODEL` | Sarvam STT model | `saaras:v3` |
| `SARVAM_TTS_MODEL` | Sarvam TTS model | `bulbul:v3` |
| `SARVAM_SPEAKER` | Bulbul v3 voice (`priya`, `ritu`, `shruti`, `shreya`, `kavya`, `suhani`) | `priya` |
| `VITE_API_URL` | Optional API base URL (omit when using Vite proxy or single-container mode) | `""` |

---

## 2. Launching with Docker (Recommended)

### Full Stack (App + MongoDB)

Starts out of the box with **zero `.env` file and zero secret keys** required (main screen, scheme directory, auth, and deterministic flows run immediately; AI/neural voice endpoints show a `"key not set"` notice until keys are added):

```bash
docker compose up --build
```

- Builds the React frontend and Node backend inside a multi-stage `node:22-alpine` image.
- Starts MongoDB 7 (`mongo_data` persistent volume) and the JanSahayak server (`tts_cache` persistent volume).
- Seeds the government schemes automatically on startup.
- Open **`http://localhost:5000`** in Chrome or Edge.

To run detached or stop later:

```bash
docker compose up --build -d
docker compose down
```

### Standalone App Container (External / Atlas MongoDB)

Set `MONGODB_URI` in `.env` (for example, your MongoDB Atlas URI or `host.docker.internal`), then run:

```bash
docker build -t jansahayak .
docker run -d --name jansahayak -p 5000:5000 --env-file .env jansahayak
```

Health check endpoint: `GET http://localhost:5000/api/health`.

---

## 3. Launching Locally (Without Docker)

### Development Mode (Hot Reload)

Start the backend in terminal 1:

```bash
cd server
npm install
npm test        # Runs automated unit tests (dialogue, prefill, LLM fallback, persona, TTS, extension)
npm run seed    # Optional: seeds schemes (also runs automatically on startup)
npm run dev     # Starts API on http://localhost:5000
```

Start the frontend in terminal 2:

```bash
cd client
npm install
npm run dev     # Starts Vite dev server on http://localhost:5173 (proxies /api -> :5000)
```

Open **`http://localhost:5173`** in **Chrome** or **Edge**.

### Production Single-Server Mode (Local Node)

Build the frontend bundle and serve everything from Express on port `5000`:

```bash
cd client && npm install && npm run build
cd ../server && npm install --omit=dev && npm start
```

Open **`http://localhost:5000`**.

---

## 4. Loading the Chrome Extension (`/extension`)

1. Open `chrome://extensions/` in Chrome or Edge.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the JanSahayak extension icon, connect to `http://localhost:5000` (or your deployed URL), log in, navigate to a government scheme application form, and click **Fill**.

---

## 5. Notes & Troubleshooting

- **Microphone permissions:** Browser `AudioWorklet` / `getUserMedia` requires a secure context — always open via `http://localhost:...`, `http://127.0.0.1:...`, or `https://`.
- **Re-generating translations:** Run `node scripts/translate-i18n.mjs` from the repo root (use `--force` to overwrite existing locale files).
- **Keeping secrets safe:** `.env`, `node_modules/`, `client/dist/`, `server/.cache/`, and `.vscode/` are excluded in `.gitignore` and `.dockerignore` and should never be pushed to version control.
