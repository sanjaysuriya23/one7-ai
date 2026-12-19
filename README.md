# ONE7 AI

A sleek, full-stack streaming AI chat workspace built with React, Vite, Tailwind CSS v4, and Node.js/Express—powered by OpenRouter with real-time Server-Sent Events (SSE), rich Markdown rendering, persistent local chat history, and customizable generation settings.

---

## Features

- **Real-Time SSE Streaming via OpenRouter**: Incremental token streaming using `fetch`, `ReadableStream`, and `AbortController`, with a one-click **Stop** button and graceful disconnect handling on both client and server.
- **Cinematic Black-and-Red Responsive UI**: Deep `#050505` / `#0a0a0a` dark surfaces with subtle crimson accents, glass borders, live backend health indicator, starter prompt cards, and smooth animations across desktop and mobile.
- **Rich Markdown & Optimized Code Highlighting**: Renders GFM tables, lists, task lists, blockquotes, links, and headings via `react-markdown` + `remark-gfm`. Fenced code blocks use `PrismLight` (`vscDarkPlus` theme) with **15 registered languages** (`javascript`, `jsx`, `typescript`, `tsx`, `python`, `java`, `c`, `cpp`, `csharp`, `css`, `markup`/HTML, `json`, `bash`, `sql`, `markdown`), alias support, plain-text fallback, and one-click **Copy** / **Copied!** buttons.
- **Collapsible Chat History Sidebar**: `#070707` sidebar on desktop (collapsible) and slide-over drawer on mobile, featuring auto-titled conversations, relative timestamps, message counts, per-chat deletion, and full `localStorage` persistence (`one7_ai_conversations_v1`, `one7_ai_active_chat_v1`).
- **Settings Modal**: Customize the **System Prompt / Persona** (with **Reset to default**), tune **Temperature** (`0.0` to `1.5`), and clear all saved conversations with inline confirmation. Settings persist under `one7_ai_settings_v1` and apply to every request.
- **Model Switching**: Switch between curated OpenRouter models (defaulting to `openrouter/free`) directly from the header; the selected model is saved per conversation.
- **Inline Error Handling**: Backend HTTP errors, missing API keys, network issues, and mid-stream SSE `{ error }` events render cleanly inside the chat thread instead of crashing the app.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, `lucide-react` |
| **Markdown & Code** | `react-markdown`, `remark-gfm`, `react-syntax-highlighter` (`PrismLight`) |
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
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx          # Main chat shell, SSE streaming, state & localStorage sync
        ├── index.css        # Tailwind v4 theme, scrollbars & animations
        ├── main.jsx
        └── components/
            ├── ChatSidebar.jsx       # Collapsible desktop sidebar & mobile drawer
            ├── MarkdownMessage.jsx   # GFM Markdown + PrismLight code blocks
            └── SettingsModal.jsx     # System prompt, temperature & storage controls
```

---

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/sanjaysuriya23/one7-ai.git
cd one7-ai
```

### 2. Install dependencies

Install packages for both the backend and frontend:

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 3. Configure environment variables

Create `backend/.env` (this file is ignored by Git):

```env
PORT=5000
OPENROUTER_API_KEY=your_openrouter_api_key_here
DEFAULT_MODEL=openrouter/free
```

> Get an API key from [OpenRouter](https://openrouter.ai/). If `OPENROUTER_API_KEY` is left empty, the backend still starts cleanly and reports `keyConfigured: false` on `GET /api/health`.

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

- [ ] **Capacitor Android Build**: Package the responsive web app as a native Android APK/AAB with mobile status-bar styling and haptics.
- [ ] **Supabase Cloud Sync & Auth**: Add user authentication and sync conversations, pinned threads, and preferences across devices.
- [ ] **Export & Search**: Search across saved conversations and export threads as Markdown or JSON.
