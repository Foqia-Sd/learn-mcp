# Bad vs good tool design (Step 02)

This compares a deliberately bad notes tool (`do_thing`, in `src/bad-tool-example.ts`) with the good version (`create_note`, in `src/index.ts`). The point: **a tool's name, description, and schema are prompts**. The model chooses tools from them, not from your code.

## Side-by-side

| Part | Bad (`do_thing`) | Good (`create_note`) | Why the good one gets called correctly more often |
| --- | --- | --- | --- |
| Name | `do_thing` | `create_note` | Users say "save/write down/record a note"; `create_note` contains those words. Some clients (like claude.ai) search tool names/descriptions on demand, so a vague name may never be shown to the model. |
| Description | *(none)* | "Save a new account note..." and says *when* to use it (add/save/write down/record; gives a call-summary example) | The description tells the model exactly which user requests map to this tool, so it picks it with confidence instead of guessing. |
| Input schema | `data?: string` (optional, unbounded) | `title` and `body` required, trimmed, with min/max lengths, each described | Tight fields prevent bad calls (empty/missing/huge input) and tell the model what to provide. A loose schema lets invalid calls through. |
| Annotations | *(none)* | `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false` | Hosts (Claude/ChatGPT) use hints to decide about confirmations and safety. Without them, the host can't make an informed choice. |
| Output | Plain text `"ok"`, no ID | Structured content (`note` with `id`, `title`, `body`, timestamps) + short text summary | Structured output gives the model/UI reliable fields (like the new `id`) for follow-up calls; "ok" gives nothing to act on. |
| Errors | `"Error."` | Clear, recoverable message that says what went wrong and what to do next (e.g. point to `list_notes`) | A recoverable error lets the model fix the problem; a vague error leads to guesses or giving up. |

## The takeaway

The good tool is easier for the model to **find** (name/description match the user's words), **call correctly** (tight schema), **trust** (annotations + predictable output), and **recover from** (actionable errors). The bad tool fails on each of those, so it gets picked less often and breaks more often when it is picked.
