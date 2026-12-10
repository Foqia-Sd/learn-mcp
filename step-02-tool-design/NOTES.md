https://learn-mcp-step-02.foqia-sd99.workers.dev/mcp

## What was built
- Step 02 refactored the Step 01 MCP server into a small notes toolset for Stockroom: `list_notes`, `get_note`, `create_note`, and `delete_note`.
- Notes are stored in a Cloudflare Workers KV namespace bound as `NOTES` (`learn-mcp-step-02-notes` resource, step-02 only). Notes are not stored in Worker memory.
- The server keeps the stateless pattern: a fresh `McpServer` is created per request, and the request `env` is used so tools can read/write KV.
- Every tool uses a Zod 4 input/output schema wrapped in `z.object(...)`, with tight limits (required fields, trim, min/max lengths, bounded list limit).
- Every tool returns structured content (`structuredContent`) plus a short human-readable text summary.
- Tool annotations are set: read tools (`list_notes`, `get_note`) are `readOnlyHint: true`; `delete_note` is `destructiveHint: true` and `readOnlyHint: false` (so hosts can confirm before deleting). `create_note` is a normal write (not read-only, not destructive).
- Errors are recoverable. For example, missing note IDs return an `isError` result that tells the model the note was not found and suggests using `list_notes` to find a real ID (no opaque throw).
- A deliberately bad tool example was added in `src/bad-tool-example.ts`, with a comparison in `BAD-VS-GOOD-TOOL.md` explaining why the good design is picked/called more reliably.

## How to run / test / deploy
From `step-02-tool-design/`:

```powershell
npm install
npm run typecheck   # wrangler types && tsc
npm test
npm run dev         # local Worker, MCP endpoint http://localhost:8787/mcp
npm run deploy      # deploys to Cloudflare
```

Local/remote MCP endpoint used for testing:
- Local: `http://localhost:8787/mcp`
- Live: `https://learn-mcp-step-02.foqia-sd99.workers.dev/mcp`

## Verification evidence (real runs)
- `npm run typecheck`: passed (verified).
- `npm test`: passed, 4/4 tests in Workers runtime (`test/server.test.ts`) covering create/get/list/delete, recoverable not-found error, and 10 concurrent creates with distinct IDs (verified).
- Local `wrangler dev` smoke test: server started and `tools/list` returned the 4 notes tools with expected schemas/annotations (verified).
- Deploy: `npm run deploy` succeeded and Worker deployed to `https://learn-mcp-step-02.foqia-sd99.workers.dev` (verified).
- Live `tools/list` check via MCP Inspector CLI against `https://learn-mcp-step-02.foqia-sd99.workers.dev/mcp` returned the 4 notes tools (verified).

## Claude and ChatGPT evidence
Claude (screenshots in this folder):
- `claude.png` — required checklist screenshot (Claude choosing/using the notes tool).
- `claude-01-create-note-approval.png` — Claude asked to approve the `Create a note` tool.
- `claude-02-create-note-result.png` — prompt "save a note..." -> note created ("Called Ali at Karachi Foods").
- `claude-03-list-notes.png` — prompt "Show me the notes..." -> notes listed/read.
- `claude-04-delete-note-result.png` — prompt "remove that Karachi Foods note..." -> note deleted.
- `claude-05-create-followup-note.png` — prompt "Jot down a quick note..." -> follow-up note created.

ChatGPT (screenshots in this folder):
- `chatgpt.png` — required checklist screenshot (ChatGPT delete result showing the right tool flow completed).
- `chatgpt-01-connector-allow.png` — ChatGPT connector connection/allow screen for `step-02.foqia-sd99`.
- `chatgpt-02-delete-note-approval.png` — delete prompt showed confirmation/allow for "Permanently delete a saved note...".
- `chatgpt-03-delete-note-result.png` — delete completed; "Called Ali at Karachi Foods" removed and remaining note shown.

## Problems / fixes
- KV namespace was created for step 02 (`learn-mcp-step-02-notes`) and bound as `NOTES`; step 1 resources were not reused.
- Wrangler `types` had to be regenerated after adding the KV binding so `Env` included `NOTES: KVNamespace`.
- MCP SDK typing for the handler factory required passing request env through the handler/factory in a type-safe way; the final pattern keeps a fresh server per request and no module-scope request state.

## Cost / safety
- Cloudflare free tier resources only (Workers + KV). No paid add-ons.
- No secrets committed. No `.dev.vars` committed.

## Reflection
- What I learned: I learned that in MCP, tool names, descriptions, and schemas act like prompts for the model, so clear wording and tight inputs help it pick the right tool.
- What was hard and how I got past it: It was tricky to keep the server stateless and handle the KV binding/types correctly; I fixed it by storing notes in KV (not memory), regenerating Wrangler types, and running typecheck/tests until they passed.
- What I will learn next on my own: I will learn how to design the next MCP resources/prompts and improve tool descriptions so tool selection stays reliable in both Claude and ChatGPT.
