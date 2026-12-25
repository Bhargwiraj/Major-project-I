# SignBridge — AI-Powered Sign Language Communication & Video Calling Platform

SignBridge is a full-stack accessibility and communication web application built for live demonstration (MCA Final-Year Examination). It combines real-time MediaPipe 21-point hand landmark gesture recognition, automatic sentence generation, verified three-language translation (English, Hindi, Spanish), Text-to-Speech, Speech-to-Text captions, and real one-to-one WebRTC video calling.

> **Honest Academic Scope:** SignBridge recognizes **15 tested predefined demonstration gestures** (11 one-hand poses and 4 two-hand poses) using real-time MediaPipe 21-landmark geometry (`Open Palm`, `Joined Palms`, `Thumbs Up`, `Thumbs Down`, `OK Sign`, `Index Finger Up`, `I Love You Hand Shape`, `Double Thumbs Up`, `Closed Fist`, `Call Me Sign`, `Double Closed Fist`, `Three Fingers Up`, `Pinky Finger Up`, `Victory Sign`, `Double Victory Sign`). Remaining conversational phrases across all 6 categories (65 verified phrases total) are provided as quick-select buttons. It does not falsely claim complete continuous Indian Sign Language (ISL) grammar coverage.

---

## 1. Project Structure

```text
SignBridge_Final/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app + CORS + MediaPipe startup warmup
│   │   ├── config.py               # Environment settings
│   │   ├── models/
│   │   │   └── schemas.py          # Pydantic request/response schemas
│   │   ├── routers/
│   │   │   ├── health.py           # GET /api/health
│   │   │   ├── gesture.py          # POST /api/gesture/recognize, classify-landmarks, supported
│   │   │   ├── translate.py        # POST /api/translate, GET /api/translate/phrasebook
│   │   │   ├── rooms.py            # POST /api/rooms, GET /api/rooms/{room_id}
│   │   │   └── ws.py               # WS /ws/gesture & WS /ws/room/{room_id}
│   │   ├── services/
│   │   │   ├── gesture_classifier.py   # Geometric 21-landmark classifier
│   │   │   ├── mediapipe_detector.py   # OpenCV + MediaPipe HandLandmarker wrapper
│   │   │   ├── translation_service.py  # Verified EN/HI/ES phrasebook + optional API
│   │   │   └── room_manager.py         # In-memory 1-to-1 WebRTC room registry
│   │   └── utils/
│   │       └── mediapipe_bootstrap.py  # Safe MediaPipe import guard
│   ├── models/
│   │   └── hand_landmarker.task    # Official MediaPipe HandLandmarker model
│   ├── tests/
│   │   ├── test_gesture_classifier.py
│   │   ├── test_translation.py
│   │   └── test_api_and_ws.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/             # Layout sidebar, LanguageSelector, StatusBadge
│   │   ├── constants/              # Predefined gestures, verified phrases, languages
│   │   ├── context/                # AppContext (language, backend health, history, active room)
│   │   ├── hooks/                  # useGestureRecognizer, useWebRTCMeeting, useSpeechToText
│   │   ├── pages/                  # All 7 pages (Landing, Dashboard, Recognize, Translate, Meeting, History, About)
│   │   ├── services/               # REST/WS API client + Web Speech synthesis helpers
│   │   └── tests/                  # Vitest + React Testing Library suite
│   ├── package.json
│   ├── vite.config.js
│   └── .env.example
└── README.md
```

---

## 2. Supported Camera Gestures (15 Tested Poses) & 6-Category Library

Configuration file: `backend/app/data/gesture_library.json` (mirrored in `frontend/src/constants/gestures.js`).

| Hand Gesture | Hands | Category | English | Hindi | Spanish |
|---|---|---|---|---|---|
| Open Palm | 1-Hand | Greetings | Hello! | नमस्ते! | ¡Hola! |
| Joined Palms (Namaste) | 2-Hand | Greetings | Welcome! | स्वागत है! | ¡Bienvenido! |
| Thumbs Up | 1-Hand | Daily Communication | I am fine. | मैं ठीक हूँ। | Estoy bien. |
| Thumbs Down | 1-Hand | Daily Communication | No, thank you. | नहीं, धन्यवाद। | No, gracias. |
| OK Sign | 1-Hand | Daily Communication | Okay. | ठीक है। | Está bien. |
| Index Finger Up | 1-Hand | Daily Communication | Wait. | रुकिए। | Espera. |
| I Love You Hand Shape | 1-Hand | Emotions | I love you. | मैं तुमसे प्यार करता/करती हूँ। | Te quiero. |
| Double Thumbs Up | 2-Hand | Emotions | I am happy. | मैं खुश हूँ। | Estoy feliz. |
| Closed Fist | 1-Hand | Help and Emergency | I need help. | मुझे मदद चाहिए। | Necesito ayuda. |
| Call Me Sign | 1-Hand | Help and Emergency | Call someone. | किसी को बुलाओ। | Llama a alguien. |
| Double Closed Fist | 2-Hand | Help and Emergency | Emergency! | आपातकाल! | ¡Emergencia! |
| Three Fingers Up (W) | 1-Hand | Everyday Needs | I need water. | मुझे पानी चाहिए। | Necesito agua. |
| Pinky Finger Up | 1-Hand | Everyday Needs | Where is the bathroom? | बाथरूम कहाँ है? | ¿Dónde está el baño? |
| Victory Sign | 1-Hand | Social Communication | Thank you! | धन्यवाद! | ¡Gracias! |
| Double Victory Sign | 2-Hand | Social Communication | Congratulations! | बधाई हो! | ¡Felicidades! |

In addition, **50 quick-select phrases** (65 total across Greetings, Daily Communication, Emotions, Help and Emergency, Everyday Needs, and Social Communication) are available in the Quick Phrase Library and 6-way `From Language → To Language` translator.

---

## 3. Windows Installation & Setup Commands

### Prerequisites
- **Python 3.11 – 3.13**
- **Node.js 20+ & npm**
- **Google Chrome** or **Microsoft Edge** (recommended for WebRTC & Web Speech APIs)

### Step A — Backend Setup (Terminal 1)

```powershell
cd "SignBridge_Final\backend"
copy .env.example .env
python -m pip install -r requirements.txt
```

> **Note for Windows Smart App Control / WDAC:** If `pip.exe` is blocked by policy, always use `python -m pip ...` as shown above. Ensure `backend\models\hand_landmarker.task` exists (already included in this project).

Start the backend server:

```powershell
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Verify backend health in a browser: `http://localhost:8000/api/health`

### Step B — Frontend Setup (Terminal 2)

```powershell
cd "SignBridge_Final\frontend"
copy .env.example .env
npm install
npm run dev -- --port 5173
```

Open the application in Chrome/Edge: `http://localhost:5173`

> **Note:** `frontend/package.json` maps `rollup` to `@rollup/wasm-node` via `overrides` so Vite builds and Vitest tests work cleanly even on Windows machines where unsigned native `.node` binaries are restricted by Application Control.

---

## 4. Running Automated Tests

### Backend Tests (`pytest`)
```powershell
cd "SignBridge_Final\backend"
python -m pytest tests -v
```

### Frontend Tests & Production Build (`vitest` & `vite`)
```powershell
cd "SignBridge_Final\frontend"
npm test
npm run build
```

### Optional: External Translation & Backend TTS Configuration (`backend/.env`)

SignBridge keeps all translation and speech keys strictly on the backend (`SignBridge_Final/backend/.env`, never in frontend code):

```env
# Options: mymemory (free arbitrary EN/HI/ES translation), libretranslate, google_cloud, none (offline phrasebook only)
TRANSLATION_PROVIDER=mymemory
TRANSLATION_API_URL=
TRANSLATION_API_KEY=
TRANSLATION_API_EMAIL=
TRANSLATION_TIMEOUT_SECONDS=6.0

# Backend Text-to-Speech fallback when browser voices (e.g. hi-IN / es-ES) are unavailable on Windows
# Options: gtts, none
TTS_PROVIDER=gtts
TTS_TIMEOUT_SECONDS=8.0
```

- **Browser Compatibility Notes:**
  - **Speech-to-Text (`SpeechRecognition`):** Supported in **Google Chrome** and **Microsoft Edge** (requires internet access to browser speech service and microphone permission). Firefox and Safari desktop lack Web Speech recognition; typed input and quick phrases remain available.
  - **Text-to-Speech (`SpeechSynthesis`):** Windows installations typically ship local `en-US` voices (`Microsoft David` / `Zira`) without local `hi-IN` or `es-ES` voices. When a target browser voice is unavailable, SignBridge clearly notifies you and plays real `en`/`hi`/`es` audio via the configured Backend TTS (`POST /api/tts` with `gTTS`) or lets you pick an available browser voice.

---

## 5. WebRTC Networking Notes (STUN / TURN / HTTPS)

- **Localhost & Same-LAN Calls:** SignBridge configures Google public STUN servers (`stun:stun.l.google.com:19302`, `stun:stun1.l.google.com:19302`). Two browser tabs/windows on `http://localhost:5173` (or devices on the same LAN) connect directly via host/STUN ICE candidates.
- **Public Internet Deployment:** Calling across separate networks behind strict symmetric NATs or corporate firewalls requires deploying a **TURN relay server** (e.g., `coturn`) and serving the frontend and WebSocket endpoints over **HTTPS / WSS** (browsers restrict `getUserMedia` camera/mic access on non-localhost HTTP origins).

---

## 6. Cloud Deployment Guide (Render Backend + Vercel Frontend)

### Step 1 — Deploy Backend on Render (`render.com`)
1. Connect GitHub repo `https://github.com/Bhargwiraj/Major-project-I.git` in Render (**New → Web Service**).
2. Configure:
   - **Root Directory:** `backend`
   - **Runtime:** `Python 3` *(or `Docker` using `backend/Dockerfile`)*
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Add **Environment Variables** on Render:
   - `PYTHON_VERSION` = `3.12.8`
   - `TRANSLATION_PROVIDER` = `mymemory`
   - `TTS_PROVIDER` = `gtts`
   - `CORS_ORIGINS` = `https://your-vercel-app.vercel.app` *(all `*.vercel.app` origins are also allowed automatically)*
4. Deploy and open `https://<your-render-service>.onrender.com/api/health` to confirm `"status": "ok"`.

### Step 2 — Deploy Frontend on Vercel (`vercel.com`)
1. Import the same GitHub repository in Vercel (**Add New → Project**).
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **Environment Variables** on Vercel (before deploying, or **Redeploy** after adding):
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com` *(no trailing slash)*
   - `VITE_WS_BASE_URL` = `wss://<your-render-service>.onrender.com` *(no trailing slash)*
4. Click **Deploy** (or **Deployments → Redeploy** if you added env vars afterward, because Vite injects `VITE_*` variables at build time).

---

## 7. MCA Examination Live Demo Guide

1. **Start Backend & Frontend** in two PowerShell terminals (`uvicorn` on `:8000`, `vite` on `:5173`).
2. **Verify System Status** on `http://localhost:5173/dashboard` — confirm **FastAPI Online** and **MediaPipe HandLandmarker Ready** badges are green.
3. **Demonstrate Live Gesture Recognition (`/recognize`)**:
   - Click **Start Camera** and grant webcam permission.
   - Show the **21 cyan hand landmarks** rendered live over your hand.
   - Show **Open Palm** → wait briefly for stability lock → **"Hello!"** appears in **Recognized Message**.
   - Show **Closed Fist** → **"I need help."** appends automatically (with cooldown preventing repeated duplicates).
   - Show **I Love You** → **"I love you."** appends automatically.
   - Use **Confirm Gesture** to demonstrate manual confirmation, and **Clear Text** to reset.
4. **Demonstrate Three-Language Translation & TTS**:
   - Change the Language dropdown from **English** to **Hindi** → `"Recognized Message"` updates immediately to `"नमस्ते! मुझे मदद चाहिए। मैं तुमसे प्यार करता/करती हूँ।"`.
   - Switch to **Spanish** → updates immediately to `"¡Hola! Necesito ayuda. Te quiero."`.
   - Click **Speak Message** to hear Text-to-Speech output.
5. **Demonstrate Speech-to-Text (`/translate` or `/meeting`)**:
   - Click **Start Speech-to-Text** / **Captions ON**, speak into the microphone, and show live captions appearing and being sent to chat.
6. **Demonstrate Real 1-to-1 Video Calling (`/meeting`)**:
   - Open `http://localhost:5173/meeting` in **Browser Window 1** (User A, language **English**). Click **Create Meeting**, copy the generated Room ID (e.g., `SB-XXXX-XXXX`).
   - Open `http://localhost:5173/meeting` in **Browser Window 2** (User B, select language **Hindi** or **Spanish**). Paste the Room ID and click **Join Meeting**.
   - Both windows establish a live WebRTC video/audio call.
   - In Window 1, perform **Open Palm** (or **I Love You**) with **Sign Cam ON** (or click **Confirm & Send**).
   - Window 2 immediately receives the gesture message translated into Window 2's selected language (e.g. `नमस्ते!` / `मैं तुमसे प्यार करता/करती हूँ।`).
   - Test **Mic On/Off**, **Camera On/Off**, and **End Call**.

---

## 8. Troubleshooting

| Issue | Solution |
|---|---|
| `pip.exe` blocked by Application Control | Run `python -m pip install -r requirements.txt` instead of `pip`. |
| Camera permission denied | Click the camera/lock icon in Chrome's address bar → **Allow** Camera & Microphone, then reload and click **Start Camera**. |
| `No hand detected` message | Ensure good lighting, place your palm 30–60 cm from the webcam, and avoid bright backlighting. |
| Backend Offline badge in UI | Verify Terminal 1 is running `uvicorn app.main:app --host 0.0.0.0 --port 8000` and `http://localhost:8000/api/health` loads. |
| Speech-to-Text network error | Chrome/Edge `webkitSpeechRecognition` requires internet access to Google's speech endpoint; typed chat & gesture recognition still work 100% offline. |
| Port 8000 or 5173 already in use | Stop existing terminals or pass a free port (`--port 8001` / `--port 5174` and update `.env`). |
