import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

/**
 * A Note is the small record this step stores in Workers KV.
 *
 * Why KV (and not Worker memory)?
 * Cloudflare may run many copies of this Worker. Memory is per-copy and can
 * disappear between requests, so a note saved in memory could "vanish" on the
 * next call. KV is shared storage every copy can read. KV is eventually
 * consistent (a write can take up to about a minute to appear in other
 * regions), which is acceptable for notes; real business data moves to a
 * database in later steps.
 */
type Note = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

const noteSchema = z.object({
  id: z.string().describe("The note's unique ID."),
  title: z.string().describe("Short title of the note."),
  body: z.string().describe("The full note text."),
  createdAt: z.string().describe("When the note was created (ISO 8601)."),
  updatedAt: z.string().describe("When the note was last updated (ISO 8601)."),
});

function noteKey(id: string): string {
  return `note:${id}`;
}

async function readNote(env: Env, id: string): Promise<Note | null> {
  // KV stores strings; we store JSON so the full note comes back as one value.
  const raw = await env.NOTES.get(noteKey(id));
  if (!raw) return null;
  return JSON.parse(raw) as Note;
}

async function writeNote(env: Env, note: Note): Promise<void> {
  await env.NOTES.put(noteKey(note.id), JSON.stringify(note));
}

function asText(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

function notFound(id: string) {
  // A recoverable error: tell the model what went wrong AND what to do next,
  // instead of throwing. The model can act on this (e.g. call list_notes).
  return {
    isError: true,
    ...asText(
      `No note was found with id "${id}". Use list_notes to see the available note IDs, then try again with a real ID.`,
    ),
  };
}

/**
 * Factory: runs on EVERY request.
 *
 * We build a fresh McpServer per request so no request state is shared between
 * concurrent callers. The handler is created once at module scope (safe: it
 * holds no request data), but this factory stays request-scoped. The env is
 * passed in so tools can reach the NOTES KV binding for this request.
 */
function createServer(env: Env): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "0.0.1",
  });

  // Tool 1: list_notes ------------------------------------------------------
  // Name uses the words users say ("list", "notes"). Description says WHEN to
  // use it. Together they help the model pick this tool over others.
  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List saved account notes, newest first. Use this when the user asks to see, list, browse, or look up their notes, or when you need a note ID before reading or deleting a specific note.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe(
            "Maximum number of notes to return (1-50). Defaults to 20. Use a small number to keep the result easy to scan.",
          ),
      }),
      outputSchema: z.object({
        notes: z.array(noteSchema),
        count: z.number().int(),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit }) => {
      const max = limit ?? 20;
      // List keys by prefix, then read each note. Bounded so we never dump an
      // unbounded result into the model's context.
      const listed = await env.NOTES.list({ prefix: "note:", limit: max });
      const notes: Note[] = [];
      for (const key of listed.keys) {
        const raw = await env.NOTES.get(key.name);
        if (raw) {
          notes.push(JSON.parse(raw) as Note);
        }
      }
      // Newest first so the most recent note is easiest to find.
      notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const summary =
        notes.length === 0
          ? "No notes found. Use create_note to save one."
          : `Found ${notes.length} note${notes.length === 1 ? "" : "s"} (newest first).`;
      return {
        content: [{ type: "text", text: summary }],
        structuredContent: { notes, count: notes.length },
      };
    },
  );

  // Tool 2: get_note --------------------------------------------------------
  server.registerTool(
    "get_note",
    {
      title: "Get one note",
      description:
        "Get the full text of one saved note by its ID. Use this when the user asks to read, open, or show a specific note. If you don't know the ID, call list_notes first.",
      inputSchema: z.object({
        id: z
          .string()
          .trim()
          .min(1, "id is required")
          .max(100, "id is too long")
          .describe("The note ID to read (from list_notes or create_note)."),
      }),
      outputSchema: z.object({
        note: noteSchema,
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      const note = await readNote(env, id);
      if (!note) {
        return notFound(id);
      }
      return {
        content: [
          {
            type: "text",
            text: `Note "${note.title}" (${note.id}).`,
          },
        ],
        structuredContent: { note },
      };
    },
  );

  // Tool 3: create_note -----------------------------------------------------
  server.registerTool(
    "create_note",
    {
      title: "Create a note",
      description:
        "Save a new account note with a title and body. Use this when the user asks to add, save, write down, or record a note (for example a call summary or a follow-up).",
      inputSchema: z.object({
        title: z
          .string()
          .trim()
          .min(1, "title must not be empty")
          .max(120, "title must be 120 characters or fewer")
          .describe("A short title, for example 'Called Ali at Karachi Foods'."),
        body: z
          .string()
          .trim()
          .min(1, "body must not be empty")
          .max(4000, "body must be 4000 characters or fewer")
          .describe(
            "The note text, for example what was discussed and any follow-up.",
          ),
      }),
      outputSchema: z.object({
        note: noteSchema,
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, body }) => {
      const now = new Date().toISOString();
      const note: Note = {
        id: crypto.randomUUID(),
        title,
        body,
        createdAt: now,
        updatedAt: now,
      };
      await writeNote(env, note);
      return {
        content: [
          {
            type: "text",
            text: `Saved note "${note.title}" (id: ${note.id}).`,
          },
        ],
        structuredContent: { note },
      };
    },
  );

  // Tool 4: delete_note -----------------------------------------------------
  // destructiveHint tells the host this tool removes data, so the client can
  // ask the user to confirm before running it.
  server.registerTool(
    "delete_note",
    {
      title: "Delete a note",
      description:
        "Permanently delete one saved note by its ID. Use this only when the user clearly asks to delete or remove a specific note. If you don't know the ID, call list_notes first.",
      inputSchema: z.object({
        id: z
          .string()
          .trim()
          .min(1, "id is required")
          .max(100, "id is too long")
          .describe("The ID of the note to delete (from list_notes)."),
      }),
      outputSchema: z.object({
        deletedId: z.string(),
        deleted: z.literal(true),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      const existing = await readNote(env, id);
      if (!existing) {
        return notFound(id);
      }
      await env.NOTES.delete(noteKey(id));
      return {
        content: [
          { type: "text", text: `Deleted note "${existing.title}" (${id}).` },
        ],
        structuredContent: { deletedId: id, deleted: true },
      };
    },
  );

  return server;
}

// The handler is created per request so the server factory can close over the
// request's env (needed for the NOTES KV binding). This stays stateless: no
// request data is stored at module scope, and each request gets its own server.
export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const handler = createMcpHandler(() => createServer(env));
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
