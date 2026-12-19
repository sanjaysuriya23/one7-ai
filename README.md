# ONE7 AI

A sleek, full-stack streaming AI chat workspace built with React, Vite, Tailwind CSS v4, and Node.js/Express—powered by OpenRouter with real-time Server-Sent Events (SSE), 10 free OpenRouter models, 5 one-click AI agent presets, rich Markdown rendering, persistent local chat history, Capacitor Android packaging, and Supabase cloud-sync readiness.

---

## Features

- **Real-Time SSE Streaming via OpenRouter**: Incremental token streaming using `fetch`, `ReadableStream`, and `AbortController`, with a one-click **Stop** button and graceful disconnect handling on both client and server.
- **10 Free OpenRouter Models**: Grouped header dropdown covering auto-routing, reasoning, coding, all-rounder, vision, and ultra-light models (defaulting to `openrouter/free`), saved per conversation.
- **5 One-Click AI Agent Presets**: Switch instantly from the empty state or Settings modal to automatically configure `systemPrompt`, `temperature`, and the recommended free model. Active preset persists alongside settings in `localStorage` (`one7_ai_settings_v1`).
- **Cinematic Black-and-Red Responsive UI**: Deep `#050505` / `#0a0a0a` dark surfaces with subtle crimson accents, glass borders, live backend health indicator, starter prompt cards, and smooth animations across desktop and mobile.
- **Rich Markdown & Optimized Code Highlighting**: Renders GFM tables, lists, task lists, blockquotes, links, and headings via `react-markdown` + `remark-gfm`. Fenced code blocks use `PrismLight` (`vscDarkPlus` theme) with **15 registered languages** (`javascript`, `jsx`, `typescript`, `tsx`, `python`, `java`, `c`, `cpp`, `csharp`, `css`, `markup`/HTML, `json`, `bash`, `sql`, `markdown`), alias support, plain-text fallback, and one-click **Copy** / **Copied!** buttons.
- **Collapsible Chat History Sidebar**: `#070707` sidebar on desktop (collapsible) and slide-over drawer on mobile, featuring auto-titled conversations, relative timestamps, message counts, per-chat deletion, and full `localStorage` persistence (`one7_ai_conversations_v1`, `one7_ai_active_chat_v1`).
- **Settings Modal**: Select an AI Agent preset, edit the **System Prompt / Persona** (with **Reset to default**), tune **Temperature** (`0.0` to `1.5`), and clear all saved conversations with inline confirmation.
- **Mobile & Cloud Ready**: Packaged with **Capacitor Android** (`frontend/android/`, configurable `VITE_API_BASE_URL`) and prepared for **Supabase cloud sync** (`frontend/src/lib/supabase.js`, `supabase/schema.sql`) with graceful `localStorage` fallback when unconfigured.
- **Inline Error Handling**: Backend HTTP errors, missing API keys, network issues, and mid-stream SSE `{ error }` events render cleanly inside the chat thread instead of crashing the app.

---

## Free OpenRouter Models

| Group | Model ID | Label | Context |
| :--- | :--- | :--- | :--- |
| **Auto & Flagship** | `openrouter/free` | Auto Router | 200K |
| | `z-ai/glm-5.3:free` | GLM 5.3 · Top Quality | 1M |
| **Reasoning & Coding** | `nvidia/nemotron-3-ultra-550b-a55b:free` | Nemotron 3 Ultra · Reasoning | 1M |
| | `recursive/flint-v1.1:free` | Flint 1.1 · Coding Agent | 262K |
| | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | Nemotron 3 Nano Omni · Reasoning | 256K |
| **All-Rounder & Fast** | `google/gemma-4-31b-it:free` | Gemma 4 31B · All-Rounder | 262K |
| | `google/gemma-4-26b-a4b-it:free` | Gemma 4 26B · Fast MoE | 262K |
| | `nvidia/nemotron-3.5-lightning:free` | Nemotron 3.5 Lightning · Fast | 1M |
| **Vision & Lightweight** | `nvidia/nemotron-3.5-super-vl:free` | Nemotron 3.5 Super VL · Vision & Docs | 1M |
| | `liquid/lfm-3-1.7b:free` | LFM3 1.7B · Ultra-Light | 262K |

## AI Agent Presets

| Agent | Specialty | Recommended Model | Temp |
| :--- | :--- | :--- | :---: |
| **General Assistant** | Balanced everyday help | `openrouter/free` | `0.7` |
| **Code Architect** | Senior dev & debugger | `recursive/flint-v1.1:free` | `0.2` |
| **Deep Reasoner** | Step-by-step analysis & math | `nvidia/nemotron-3-ultra-550b-a55b:free` | `0.3` |
| **Exam & Study Tutor** | Concise, exam-ready answers with examples | `google/gemma-4-31b-it:free` | `0.5` |
| **Writing & Pitch Coach** | Sharp, bold copywriting & edits | `z-ai/glm-5.3:free` | `0.8` |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, `lucide-react` |
| **Markdown & Code** | `react-markdown`, `remark-gfm`, `react-syntax-highlighter` (`PrismLight`) |
| **Mobile** | Capacitor 9 (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`) |
| **Cloud Sync (Ready)** | `@supabase/supabase-js`, Postgres + Row Level Security (`supabase/schema.sql`) |
| **Backend** | Node.js (ES Modules), Express 5, `cors`, `dotenv` |
| **AI Streaming** | `openai` SDK configured with OpenRouter (`https://openrouter.ai/api/v1`) |
| **Linting & Build** | `oxlint`, Vite production build |

---

## Project Structure

```text
one7-ai/
├── .gitignore
├── README.md
├── backend/
│   ├── .env                 # Local secrets (gitignored — create from setup below)
│   ├── package.json
│   └── server.js            # Express server, /api/health, and SSE /api/chat proxy
├── supabase/
│   └── schema.sql           # Conversations & messages tables + RLS policies
└── frontend/
    ├── .env.example         # Template for VITE_API_BASE_URL & optional Supabase keys
    ├── android/             # Capacitor native Android project source
    ├── capacitor.config.json
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx          # Main chat shell, SSE streaming, state & localStorage sync
        ├── index.css        # Tailwind v4 theme, scrollbars & animations
        ├── main.jsx
        ├── components/
        │   ├── ChatSidebar.jsx       # Collapsible desktop sidebar & mobile drawer
        │   ├── MarkdownMessage.jsx   # GFM Markdown + PrismLight code blocks
        │   └── SettingsModal.jsx     # Agent presets, system prompt, temp & storage controls
        ├── data/
        │   ├── agents.js             # 5 one-click AI Agent presets
        │   └── models.js             # 10 grouped free OpenRouter models
        └── lib/
            └── supabase.js           # Optional Supabase client (null if unconfigured)
```

---

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/sanjaysuriya23/one7-ai.git
cd one7-ai
```

### 2. Install dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 3. Configure environment variables

Create `backend/.env` (gitignored):

```env
PORT=5000
OPENROUTER_API_KEY=your_openrouter_api_key_here
DEFAULT_MODEL=openrouter/free
```

> Get a key from [OpenRouter](https://openrouter.ai/). If `OPENROUTER_API_KEY` is left empty, the backend still starts cleanly and reports `keyConfigured: false` on `GET /api/health`.

Optionally copy `frontend/.env.example` to `frontend/.env` (gitignored) to override the backend URL or prepare Supabase:

```env
VITE_API_BASE_URL=http://localhost:5000
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

### 4. Run in development

Open two terminals from the project root:

**Terminal 1 — Backend (`http://localhost:5000`)**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend (Vite dev server)**
```bash
cd frontend
npm run dev
```

### Useful scripts

| Directory | Command | Description |
| :--- | :--- | :--- |
| `backend/` | `npm run dev` | Start server with Node watch mode |
| `backend/` | `npm start` | Start production server (`node server.js`) |
| `frontend/` | `npm run dev` | Start Vite dev server |
| `frontend/` | `npm run lint` | Run `oxlint` static checks |
| `frontend/` | `npm run build` | Build production bundle (`dist/`) |
| `frontend/` | `npx cap sync android` | Copy `dist/` assets into `frontend/android/` |
| `frontend/` | `npx cap open android` | Open native Android project in Android Studio |

---

## Mobile (Capacitor Android)

The Android project lives in `frontend/android/` (`appId: com.sanjaysuriya.one7ai`, `appName: ONE7 AI`, `webDir: dist`).

Because `localhost` inside Android refers to the device itself, set `VITE_API_BASE_URL` in `frontend/.env.production` before building:

- **Deployed HTTPS backend (recommended):** `VITE_API_BASE_URL=https://your-backend-url.com`
- **Android Emulator:** `VITE_API_BASE_URL=http://10.0.2.2:5000`
- **Physical device (same Wi-Fi):** `VITE_API_BASE_URL=http://<YOUR_LAN_IP>:5000`

Then rebuild and sync:

```bash
cd frontend
npm run build
npx cap sync android
npx cap open android
```

---

## Optional: Supabase Cloud Sync Prep

`frontend/src/lib/supabase.js` reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` and exports `supabase` (`null` when unconfigured) plus `isSupabaseConfigured`. Until those variables are set and auth UI is wired in, ONE7 AI operates entirely on `localStorage`.

To provision the database schema:

1. Create a project in [Supabase](https://supabase.com/).
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor to create `public.conversations`, `public.messages`, indexes, the `updated_at` trigger, and Row Level Security (RLS) policies scoped to `auth.uid()`.
3. Populate `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env`.

---

## API Endpoints

### `GET /api/health`

Reports server readiness and whether an OpenRouter API key is configured.

**Response (`200 OK`)**
```json
{
  "status": "ok",
  "app": "ONE7 AI",
  "keyConfigured": true
}
```

### `POST /api/chat`

Streams model completions as Server-Sent Events (`text/event-stream`).

**Request Body**
```json
{
  "messages": [
    { "role": "user", "content": "Explain SSE in two sentences." }
  ],
  "model": "openrouter/free",
  "systemPrompt": "You are ONE7 AI, a concise, capable, and helpful AI assistant.",
  "temperature": 0.7
}
```

- `messages` *(required)*: Non-empty array of `{ role, content }` objects.
- `model` *(optional)*: Defaults to `process.env.DEFAULT_MODEL` or `openrouter/free`.
- `systemPrompt` *(optional)*: Trimmed string; falls back to the backend's default `SYSTEM_PROMPT`.
- `temperature` *(optional)*: Clamped to `[0, 2]`; defaults to `0.7`.

**Stream Format**
```text
data: {"content":"Server-Sent "}

data: {"content":"Events allow..."}

data: [DONE]
```

**Error Responses**
- `400 Bad Request`: Missing or empty `messages` array.
- `503 Service Unavailable`: `OPENROUTER_API_KEY` is not configured.
- Mid-stream errors emit `data: {"error":"..."}\n\n` before closing.

---

## Roadmap

- [x] **Capacitor Android Scaffolding**: Initialized `frontend/android/` with configurable `VITE_API_BASE_URL`.
- [x] **Supabase Schema & Client Prep**: Added `supabase/schema.sql` (with RLS) and `frontend/src/lib/supabase.js` with `localStorage` fallback.
- [ ] **Signed Android APK/AAB Release**: Configure app icons, splash branding, status-bar styling, and production HTTPS endpoint.
- [ ] **Supabase Auth & Live Sync**: Wire sign-in UI and bidirectional cloud sync for conversations and settings.
- [ ] **Export & Search**: Search across saved conversations and export threads as Markdown or JSON.
