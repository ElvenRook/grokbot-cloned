# AGENTS.md — Grokbot Clone (Re-imagined)

> Compact instruction file for future OpenCode sessions. Every line answers:
> "Would an agent likely miss this without help?"

---

## Quickstart (verify first)

```bash
# 1. Install dependencies (once)
npm ci

# 2. Copy and fill .env (REQUIRED — server crashes without it)
cp .env.example .env
# Fill in at minimum: LLM_PROVIDER, LOCAL_MODEL_PATH, SESSION_SECRET

# 3. Start the server (one terminal)
npx tsx --env-file=.env server/src/index.ts    # → http://localhost:8787

# 4. Start the web app (second terminal)
cd web && npx tsx --env-file=../.env src/main.tsx  # → http://localhost:5173
```

---

## Environment — do not skip

- **`.env` is required.** The server throws `Error: Missing env LLM_PROVIDER` at startup if any required variable is missing (see `server/src/env.ts`).
- **Required vars**: `LLM_PROVIDER`, `LOCAL_MODEL_PATH`, `SESSION_SECRET`.
- **`DEV_LOGIN=1`** enables `POST /api/auth/dev` for local testing without OAuth. Default is `1` in `.env.example`.
- **`GROKBOT_NO_SCHEDULER=1`** disables routines/triggers firing. Use this if sharing a database copy (e.g., e2e tests). Scheduler still runs if this is *not* set.
- **`DB_PATH`** can override the default SQLite path (`data/grokbot.db`). The directory is created auto-magically on first run.

### LLM Configuration (Local GGUF)

- **`LLM_PROVIDER`** — Set to `ctransformers` for local GGUF model inference
- **`LOCAL_MODEL_PATH`** — Path to GGUF model file (e.g., `./models/llama-3.2-11b-q4_k_m.gguf`)
- **`LLM_TEMPERATURE`** — Controls randomness (default: `0.3`)
- **`LLM_MAX_TOKENS`** — Maximum tokens per response (default: `4096`)
- **`LLM_CONTEXT_WINDOW`** — Context window size (default: `8192`)

### Chrome / Playwright Configuration

- **`CHROME_DEBUG_PORT`** — Port for Chrome debugger connection (default: `9222`). Connect to the user's existing Chrome instance.
- **`PLAYWRIGHT_DEFAULT_TIMEOUT`** — Default timeout for Playwright actions (default: `30000` ms)

> **Note**: `.env` is gitignored. Never commit it.

---

## Commands — exact order matters

| Goal | Command |
|---|---|
| **Typecheck** (server + web) | `npm run typecheck -w server && npm run typecheck -w web` |
| **Build** (web first, then server) | `npm run build -w web && npm run build -w server` |
| **Start server only** | `npm run start -w server` |
| **Dev: both terminals** | `npx tsx --env-file=.env server/src/index.ts & npx tsx --env-file=../.env web/src/main.tsx` |
| **Kill both dev servers** | `pkill -f "tsx watch"` / `pkill -f "vite"` |

> **Build order is significant**: `web` must be built before `server` because the server serves the built web app from `web/dist` (see `server/src/index.ts:35-39`).

---

## Package boundaries

- **`server/`** — Hono server, SQLite, agent loop, LLM bridge (ctransformers + GGUF), 4 bot personalities with skills, computer use (shell + Chrome debugger), auth. Entry: `server/src/index.ts`. Scripts are under `server/package.json`.
- **`web/`** — Vite/React UI, proxies `/api` to the server. Entry: `web/src/main.tsx`. Scripts are under `web/package.json`.
- **`tests/`** — Placeholder for future e2e/tests. No tests configured yet.
- **`bots/`** — Bot personality modules (Oracle, Forge, Orbit, Lumin). See `server/src/bots/` for details.
- **`skills/`** — Executable skill modules (Oracle, Forge, Orbit, Lumin). See `server/src/skills/` for details.

> **Monorepo**: Root `package.json` defines workspaces `["server", "web"]`. Root scripts orchestrate both packages (e.g., `npm run typecheck` runs typecheck in both). Do not `cd` into one package and run its scripts exclusively unless you intend to work in isolation.

---

## Architecture notes (not obvious from filenames)

- **The server owns the agent loop.** Per-Bot serial queue in `server/src/agent/loop.ts`. The model runs exclusively on the server; the web UI is purely view/edit.
- **Four bot personalities** with distinct system prompts, color palettes, avatar shapes, **and executable skills**:
  - **Oracle** (indigo) — Analysis, planning, research, coding. Skills: `analyze_code`, `research`, `plan_task`, `summarize`, `answer_question`.
  - **Forge** (orange) — Computer use, tool execution, file management. Skills: `shell`, `read_file`, `write_file`, `list_dir`, `search_files`.
  - **Orbit** (green) — App integrations, social, communication. Skills: `send_email`, `create_calendar_event`, `search_contacts`, `send_message`, `list_app_toolkits`, `execute_app_tool`.
  - **Lumin** (purple) — Memory management, context retention, learning. Skills: `remember_fact`, `recall_similar`, `summarize_conversation`, `extract_facts`, `get_memory_stats`.
- **Each personality has a system prompt** in `server/src/bots/oracle.ts`, `forge.ts`, `orbit.ts`, `lumin.ts` that tunes the LLM for that role.
- **Skill system** — When the model indicates a task matches a skill, it formats a JSON thought: `{"type": "skill_name", ...parameters}`. The agent loop executes the skill via `skills/<bot>/execute()` and incorporates the result into its response. Skills are opt-in — the model uses them only when they genuinely help.
- **Computer module** (`server/src/computer.ts`) provides shell execution, file operations, and **Chrome debugger integration** (connects to user's existing Chrome instance via `CHROME_DEBUG_PORT`). The Forge bot's skills (`shell`, `read_file`, etc.) delegate to this module. The Orbit bot can also use Chrome for browser automation.
- **Row-based conversation model.** Conversation is append-mostly: `seq` (position), `generation` (revision counter), `kind` (`message`/`tool-call`/`card`/`event`/`notice`), JSON `body`. Streaming replies rewrite the same row with a higher `updatedSeq` so clients just upsert by `seq`.
- **LLM Bridge** abstracts the local model via `llm.ts` using `ctransformers` + GGUF. Interfaces: `LLMMessage`, `LLMResponse`, `LLMConfig`. The `chat()` function is a stub — replace with ctransformers + a GGUF model.
- **Agent loop** creates `Row` objects via `appendRow(botId, kind, body)` and persists them in SQLite.

---

## Bot Personality System (Phase 2)

Each bot has a distinct role, system prompt, color palette, avatar shape, **and set of executable skills**:

| Bot | Color | Avatar | Skills |
|-----|-------|--------|--------|
| **Oracle** | `#6A0DAD` / `#38BDF8` | octagon | `analyze_code`, `research`, `plan_task`, `summarize`, `answer_question` |
| **Forge** | `#EA580C` / `#FBBF24` | hexagon | `shell`, `read_file`, `write_file`, `list_dir`, `search_files` |
| **Orbit** | `#10B981` / `#34D399` | sphere | `send_email`, `create_calendar_event`, `search_contacts`, `send_message`, `list_app_toolkits`, `execute_app_tool` |
| **Lumin** | `#9F7AEA` / `#F472B6` | cloud | `remember_fact`, `recall_similar`, `summarize_conversation`, `extract_facts`, `get_memory_stats` |

Each personality's system prompt (in `server/src/bots/*.ts`) instructs the model on **when and how** to use its skills. Skills are invoked by the agent loop when the model's thought matches a skill's `type` field.

**Safety pattern:** The model sends a JSON-styped thought; the loop dispatches to the named skill function. Skills are standalone functions — the model cannot execute arbitrary code. This provides a secure boundary between model reasoning and system actions.

### Computer / Tool Use (Phase 3)

The **Forge bot** can interact with the computer and browser through controlled skills:

- **`shell(command, cwd)`** — Execute a shell command and return stdout/stderr/exit code
- **`read_file(path)`** — Read a file's contents
- **`write_file(path, content)`** — Create or overwrite a file
- **`list_dir(path)`** — List directory contents
- **`search_files(pattern, path)`** — Find files matching a pattern

**Chrome / Browser Automation** (via user's Chrome instance):

- Connect to the user's existing Chrome browser via the Chrome DevTools Protocol (`CHROME_DEBUG_PORT` in `.env`)
- Perform actions: `click`, `type`, `keyPress`, `screenshot`, `scroll`
- All operations are routed through the `computer` module for safety
- Read-only operations require no confirmation; write operations should have user confirmation

**Typical workflow:** When the user asks "What's in the current directory?", the agent uses `list_dir('.')`. When the user asks "Create a file notes.txt with 'Hello world'", the agent uses `write_file('notes.txt', 'Hello world')` after confirming with the user.

---

## Bot Personality System (Phase 2)

Each bot has a distinct role, system prompt, color palette, avatar shape, **and set of executable skills**:

| Bot | Color | Avatar | Skills |
|-----|-------|--------|--------|
| **Oracle** | `#6A0DAD` / `#38BDF8` | octagon | `analyze_code`, `research`, `plan_task`, `summarize`, `answer_question` |
| **Forge** | `#EA580C` / `#FBBF24` | hexagon | `shell`, `read_file`, `write_file`, `list_dir`, `search_files` |
| **Orbit** | `#10B981` / `#34D399` | sphere | `send_email`, `create_calendar_event`, `search_contacts`, `send_message`, `list_app_toolkits`, `execute_app_tool` |
| **Lumin** | `#9F7AEA` / `#F472B6` | cloud | `remember_fact`, `recall_similar`, `summarize_conversation`, `extract_facts`, `get_memory_stats` |

Each personality's system prompt (in `server/src/bots/*.ts`) instructs the model on **when and how** to use its skills. Skills are invoked by the agent loop when the model's thought matches a skill's `type` field.

**Safety pattern:** The model sends a JSON-styped thought; the loop dispatches to the named skill function. Skills are standalone functions — the model cannot execute arbitrary code. This provides a secure boundary between model reasoning and system actions.

---

## Operational gotchas

- **First run creates `data/grokbot.db`** automatically. The schema includes idempotent migrations (e.g., adding `voice`, `voice_speed`, `voice_language` columns to the `bots` table if they don't exist yet — see `server/src/db.ts:146-148`).
- **`SESSION_SECRET` must be 32 hex chars.** Generated with `openssl rand -hex 32`. If you change it, all existing sessions are invalidated.
- **OAuth callbacks use `APP_URL` and `SERVER_URL`**. For local dev these are `http://localhost:5173` and `http://localhost:8787`. Change them for production hosting, otherwise Google sign-in redirects break.
- **`PORT` env var** overrides the default `8787`. The web Vite proxy (`web/vite.config.ts`) reads `process.env.GROKBOT_API` for the API target; default is `http://localhost:8787`.
- **Computer/tool use is opt-in** — the model uses skills only when they genuinely help the user's request
- **No xAI, Composio, or Orgo API keys required** in this local-first build
- **Chrome debug port (`CHROME_DEBUG_PORT`)** must be running for browser automation features. Start Chrome with `--remote-debugging-port=9222` to enable this.
- **Watch out for duplicate bot creation.** Personalities are loaded from `server/src/bots/`. New bots can be created via the UI or by adding new files in `server/src/bots/` / `server/src/skills/` / `server/src/computer.ts`.

---