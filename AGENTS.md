# ONE7 AI — Permanent Engineering Guardrails

These rules apply to every change in this repository (`c:\sanjay\one 7.ai`). Preserve all existing working behavior unless explicitly asked to change it.

## 1. Visual Design System
- **Neutral Theme System (`data-theme` on `<html>`, persisted in `one7_ai_theme_v1`)**:
  - **Dark (default)**: `#0D0D0D` canvas, `#171717` sidebar, `#212121` / `#2F2F2F` elevated surfaces & user bubble, `rgba(255,255,255,0.08)` hairline borders, `#ECECEC` primary ink, `#9B9B9B` muted text, `#FFFFFF` primary pill with `#0D0D0D` text.
  - **Pure Black (AMOLED)**: `#000000` canvas, `#121212` elevated surfaces, `rgba(255,255,255,0.12)` borders, `#FFFFFF` text.
  - **Light**: `#FFFFFF` canvas, `#F4F4F4` elevated surfaces & user bubble, `rgba(0,0,0,0.08)` borders, `#0D0D0D` primary ink, `#6E6E6E` muted text, `#0D0D0D` primary pill with `#FFFFFF` text.
- **Zero Gradients & Zero Glows**: Strictly flat neutral surfaces with clean 1.5px–1.75px monochrome stroke icons. (Muted solid category icons are allowed only on the More screen tool grid.)
- **ChatGPT-Style Reading Experience**: Assistant messages render left-aligned and **bubbleless** (no background/border box). User messages use right-aligned rounded pills (`rounded-[22px]`). Code blocks stay dark rounded containers with language header + Copy button across all themes.
- **Creator Attribution**: Keep the Settings → About ONE7 AI card displaying **SANJAY SURIYA E** (`Creator & Developer`) with `https://github.com/sanjaysuriya23`.

## 2. Modals, Navigation & Mobile Layout
- **Portals Required**: Every modal, sheet, and picker (`ModelPicker`, `SettingsModal`, `AuthModal`, `ProjectModal`, `AttachmentSheet`, `CanvasPreviewModal`) MUST render through `createPortal(..., document.body)` with `fixed inset-0 z-[9999]` and safe-area padding (`pt-[max(1rem,env(safe-area-inset-top))]` / `pb-[max(1rem,env(safe-area-inset-bottom))]`).
- **Redesigned Navigation Shell**: View state supports `home` | `chat` | `more` | `projects` | `search`, with a mobile-first bottom nav (`Home`, `Dot`, up to 2 user-pinned tools, `More`). Auto-hide the bottom nav whenever `activeView === 'chat'` OR the mobile keyboard is open (`visualViewport` shrink).
- **Viewport & Keyboard**: Root shell uses `h-[100dvh]`; `frontend/index.html` keeps `viewport-fit=cover, interactive-widget=resizes-content`; `MainActivity` in `frontend/android/app/src/main/AndroidManifest.xml` keeps `android:windowSoftInputMode="adjustResize"`.
- **Android Back Button**: Use `@capacitor/app` `backButton` listener with strict dismiss priority: Delete Account confirm → `AuthModal` → `CanvasPreviewModal` → `AttachmentSheet` → chat overflow menu → `ModelPicker` → Live Voice overlay → `ProjectModal` → `SettingsModal` (sub-page → root → close) → mobile sidebar drawer → return to `home` (stopping TTS & clearing Temporary Chat) → `exitApp()`. Keep web `popstate` sync active only when `!Capacitor.isNativePlatform()`.
- **Touch & Streaming**: Keep `touch-action: manipulation` on interactive controls and keep `overflow-x-auto` confined to `.katex-display`, tables, and code blocks.

## 3. State Persistence & Cloud Sync
- **Fresh Cold Launches**: Always start with `activeChatId = null` (new empty chat) on cold app launch; do not auto-select old conversations when Supabase/localStorage loads. Keep the active chat open on Recent-Apps resume.
- **IndexedDB Document Store**: Persist extracted PDF/DOCX/code documents in IndexedDB (`one7_ai_docs_db` via `frontend/src/docStore.js`) keyed by `chatId`. Supabase cloud sync and `localStorage` loads must **never** wipe or overwrite in-memory or IndexedDB document context.
- **Sync Safety**: Pause Supabase conversation overwrites/merges while a turn is actively streaming (`isSendingRef.current === true`). Keep `localStorage` stripped of large `text` and `dataUrl` blobs.

## 4. Backend Reliability & Security
- **Render Entry Point**: Keep `backend/server.js` as the Express entry point (`node server.js`). Route handlers and domain helpers live under `backend/src/`.
- **Sprint 2 Modules**: Projects, Memory, and Web Search live in `backend/src/services/webSearch.js` (Tavily primary with HTTP 432/433 immediate fallback to DuckDuckGo + Wikipedia), `backend/src/services/memoryPrompt.js`, `frontend/src/features/projects/`, `frontend/src/features/memory/`, and `supabase/sprint2_projects_memory.sql`. Keep `project-files` storage bucket private with folder-scoped RLS.
- **Sprint 3 Native Bridge**: Unified Android/web wrappers live in `frontend/src/services/nativeBridge.js` using Capacitor 9 plugins (`@capacitor-community/text-to-speech`, `@capacitor/share`, `@capacitor/haptics`, `@capacitor/filesystem`) with runtime availability checks and web fallbacks (`speechSynthesis`, `<a download>` Blob, clipboard/Web Share, silent haptic no-op).
- **Sprint 5 Conversation Intelligence**: Multi-dimension language/script/tone detection lives in `backend/src/services/languageMirror.js`, style resolution in `backend/src/services/styleManager.js`, anti-gibberish Tanglish grounding & `<think>` stripping in `backend/src/services/replyEngine.js`, and dual display/speech TTS conversion in `frontend/src/services/speechText.js`. Optional `GEMINI_API_KEY` (`gemini-2.5-flash` via OpenAI-compatible endpoint) slots automatically between Groq and OpenRouter in the failover pool.
- **Sprint 6 Features & Security**: Image generation lives in `backend/src/services/imageGen.js` and `backend/src/routes/images.js` (optional `POLLINATIONS_API_KEY` for `gen.pollinations.ai`, zero-key fallback to `image.pollinations.ai`, binary `image/*` + 4 MB cap). Live HTML/SVG preview (`frontend/src/components/CanvasPreviewModal.jsx`) MUST keep `<iframe sandbox="allow-scripts">` with **never** `allow-same-origin`. Temporary Chat (`temporary: true`) must never persist to `localStorage`, Supabase, or IndexedDB, must send `memories: []`, and must hide Memory actions. 1-tap memory detection lives in `frontend/src/features/memory/memoryDetect.js`.
- **Sprint 7 Platform Engine**: Central request orchestration lives in `backend/src/services/orchestrator.js`, iterative multi-query research in `backend/src/services/deepResearch.js`, Socratic tutoring & `/quiz` / `/flashcards` in `backend/src/services/studyMode.js`, deterministic client-side CSV/TSV/JSON stats in `frontend/src/features/analysis/dataAnalyzer.js` (never execute untrusted Python on the server), IndexedDB Space library in `frontend/src/features/space/spaceStore.js` & `frontend/src/components/SpaceView.jsx`, and device-side scheduled prompts in `frontend/src/services/scheduler.js` (`@capacitor/local-notifications`) & `frontend/src/components/ScheduledView.jsx`.
- **Secrets Isolation**: Never expose `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY`, `POLLINATIONS_API_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` to `frontend/`. Never commit `.env*` (except `.env.example`), API keys, or `node_modules/`.
- **Android Keystore Safety**: Never commit `.jks` / `.keystore` files, `keystore.properties`, or signing passwords to git. Release signing uses GitHub Actions Secrets / environment variables only.
- **Refusal Guard**: Keep cross-family refusal detection (`isRefusalResponse` / `isRefusalPrefix`) active on **all** chats (normal and document chats), normalizing curly apostrophes and stripping poisoned refusals from outbound history. Never bounce a refusal between models in the same family.
- **Language Mirroring**: Mirror only the **latest** user message's language mode — Tanglish in Latin script only (never Tamil Unicode), English, or Tamil script — alongside live IST (`Asia/Kolkata`) date/time injection.
- **No Silent Drops**: Never finish an SSE response with `0` content characters and no explicit error event. Fail over across distinct model families on `EMPTY_COMPLETION`, timeouts, `413`, or `429`.

## 5. Verification & Release Workflow
- **Backend**: `cd backend && npm test` (all `node:test` smoke tests must pass).
- **Frontend**: `cd frontend && npm run lint` (**0 warnings, 0 errors**) and `npm run build`. Verify `frontend/dist/assets/*.js` embeds `https://one7-ai-api.onrender.com` with **0** `localhost` references.
- **Fast Mobile Dev on Wi-Fi**: Preview UI edits live on an Android device using:
  ```bash
  npx cap run android --url http://<LAN-IP>:5173
  ```
- **CI & Cloud APK**: GitHub Actions (`.github/workflows/ci-android.yml`) runs backend tests, frontend lint/build, prod-URL verification, and builds/uploads `ONE7-AI-debug-apk` on pushes to `main`/`dev` or manual dispatch.
