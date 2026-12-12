https://learn-mcp-step-03.foqia-sd99.workers.dev/mcp

# Step 03 Notes — Resources and Prompts (evidence)

## What I built (verified)
- Extended `step-02` notes MCP server into `step-03-resources-and-prompts/` (separate Worker: `learn-mcp-step-03`).
- Kept tools: `list_notes`, `get_note`, `create_note`, `delete_note` (KV-backed, stateless per request).
- Added resource template `note://{id}`:
  - `resources/templates/list` exposes `note://{id}`.
  - `resources/list` lists concrete saved notes as `note://...` resources.
  - `resources/read` returns note text for a `note://{id}` URI.
- Added prompt `summarize_notes` (optional `tag` argument). Prompt text instructs the model to use `list_notes` / `resources/list` / `resources/read` / `get_note` before summarizing.
- Added list-changed notification signal after create/delete via `handler.notify.resourcesChanged()` (best-effort; see note below).

## Verification evidence (real runs)

### Automated tests (Workers runtime / Miniflare)
Command: `npm test`
Result: PASS (`1 passed`, `6 passed`)
- covers create/get/list/delete tools
- covers resource template/list/read for `note://{id}`
- covers `prompts/get` for `summarize_notes` (checks message includes `pricing`, `list_notes`, `note://{id}`, `resources/list`)
- covers 10 concurrent creates isolation

### Typecheck
Command: `npm run typecheck` (`cf workers types && tsc`)
Result: PASS (generated `.cloudflare/types/index.d.ts`)

### Local MCP smoke test (`cf dev` + JSON-RPC over HTTP)
Local endpoint tested: `http://127.0.0.1:8787/mcp` (via local Worker dev server)

Observed results (real responses):
- `tools/list` returned 4 tools: `list_notes`, `get_note`, `create_note`, `delete_note`
- `resources/templates/list` returned template `note://{id}` (`name: note`)
- `prompts/list` returned `summarize_notes` with optional `tag` argument
- `tools/call create_note` created note `f9a84af0-3608-415c-abdf-5bb02b3db492` ("Step 03 smoke test")
- `resources/list` included `note://f9a84af0-3608-415c-abdf-5bb02b3db492`
- `resources/read` for that URI returned the note text/content
- `prompts/get summarize_notes` with `tag="pricing"` returned a user message instructing tool/resource use

### Live deploy / live MCP check
- Deployed with `npm run deploy` (Cloudflare `cf deploy`) after `cf` login.
- Live URL: `https://learn-mcp-step-03.foqia-sd99.workers.dev/mcp`
- Live checks (real responses): `tools/list` returned HTTP 200; `resources/templates/list` returned `note://{id}`; `prompts/get summarize_notes` with `tag="pricing"` returned the expected prompt message.
- Live `resources/list` also showed a real note resource (`note://08487229-743d-4c94-add2-9acbe5b5ac4a`, "Pricing follow-up") after testing.

## Step 03 design notes (required)

### Prompt vs skill (why prompts are rarely used; how a skill differs)
- A **prompt** is a named, user-chosen template (slash-menu style). The user picks it and supplies args; the server returns prepared messages. It is good for a small, explicit starting instruction, but it depends on the user noticing/choosing it.
- A **skill** (served over MCP in later steps) is reusable procedure/context the model can discover and load when relevant. It travels with the server, can be richer/more structured than one prompt message, and works better across clients because the model can pick it based on task context instead of waiting for a manual prompt selection.
- In practice, prompts are less used today because skills/instructions + tools/resources give more flexible, model-driven workflows; prompts remain useful for explicit user-triggered shortcuts.

### Why each feature is a tool/resource/prompt
- `list_notes` / `get_note` = **tools**: model-controlled actions to fetch data when it needs IDs/content during reasoning.
- `create_note` / `delete_note` = **tools**: actions with side effects (write/delete). `delete_note` is destructive, so it is marked destructive.
- `note://{id}` + list/read = **resources**: app-controlled/read-only context. The host/user can attach/browse specific note content without treating it as a model side-effect action.
- `summarize_notes` = **prompt**: user-controlled reusable starting instruction that frames the task and points the model to the right tools/resources.

### List-changed notification note
After `create_note`/`delete_note`, the server calls `resourcesChanged()` on the handler notifier. This is best-effort and only reaches clients that have an open `subscriptions/listen` stream on the same handler instance. That is fine for Step 03 because the goal is to expose the notification pattern; durable/subscription state across instances is not required in this stateless step.

## Screenshots / client check
- `claude.png` and `chatgpt.png` are included in this folder (added by me for submission evidence).
- If ChatGPT displayed resources/prompts differently than Claude, that difference should be noted here before final submission.

## Reflection
- What I learned: I learned how MCP tools, resources, and prompts solve different jobs, and how a `note://{id}` resource template lets a client read note data without using a write action.
- What was hard and how I got past it: The hardest part was the Step 03 migration to the `cf` workflow and wiring resources/prompts correctly; I got past it by following the README/AGENTS rules, checking the SDK types, and verifying with tests and local/live MCP calls.
- What I will learn next on my own: I will learn how authentication and per-user access control should be added so notes and resources are scoped safely in Step 04.
