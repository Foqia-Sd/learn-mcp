import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

/**
 * These tests run inside the Workers runtime and send real HTTP requests to the
 * Worker's /mcp endpoint through SELF, so they exercise the same path a client
 * uses: JSON-RPC over HTTP -> stateless handler -> per-request server factory.
 *
 * Notes are stored in the NOTES KV binding configured in cloudflare.config.ts.
 * Miniflare provides that binding in tests, so these are real reads/writes.
 */

type RpcResponse = {
  jsonrpc: "2.0";
  id: number;
  result?: any;
  error?: { code: number; message: string };
};

type Note = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

let nextId = 1;

async function readRpc(response: Response): Promise<RpcResponse> {
  const contentType = response.headers.get("content-type") ?? "";
  const body = await response.text();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${body}`);
  }

  // Modern (2026-07-28) responses may upgrade to SSE; accept both shapes.
  if (contentType.includes("text/event-stream")) {
    const dataLines = body
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice("data:".length).trimStart());
    expect(dataLines.length).toBeGreaterThan(0);
    return JSON.parse(dataLines[dataLines.length - 1]) as RpcResponse;
  }

  return JSON.parse(body) as RpcResponse;
}

async function rpc(method: string, params: Record<string, unknown>): Promise<{ status: number; rpc: RpcResponse }> {
  const response = await SELF.fetch("http://step-03.test/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
  });
  return { status: response.status, rpc: await readRpc(response) };
}

async function callTool(
  name: string,
  args: Record<string, unknown>,
): Promise<{ status: number; rpc: RpcResponse }> {
  return rpc("tools/call", { name, arguments: args });
}

describe("notes toolset (Step 03: tools + resources + prompt)", () => {
  it("creates a note and then reads it back by id (tool)", async () => {
    const created = await callTool("create_note", {
      title: "Called Ali at Karachi Foods",
      body: "Wants a price list on Friday.",
    });

    expect(created.status).toBe(200);
    expect(created.rpc.error).toBeUndefined();
    expect(created.rpc.result?.isError).toBeFalsy();

    const note = (created.rpc.result?.structuredContent as { note: Note }).note;
    expect(note.id).toMatch(/[0-9a-f-]{36}/i);
    expect(note.title).toBe("Called Ali at Karachi Foods");
    expect(note.body).toBe("Wants a price list on Friday.");
    expect(Date.parse(note.createdAt)).not.toBeNaN();

    const fetched = await callTool("get_note", { id: note.id });
    expect(fetched.status).toBe(200);
    expect(fetched.rpc.result?.isError).toBeFalsy();
    expect((fetched.rpc.result?.structuredContent as { note: Note }).note).toEqual(note);
    expect(fetched.rpc.result?.content?.[0]?.text).toContain(note.title);
  });

  it("lists notes with a bounded result", async () => {
    const title = `List check ${crypto.randomUUID()}`;
    await callTool("create_note", { title, body: "hello" });

    const listed = await callTool("list_notes", { limit: 10 });
    expect(listed.status).toBe(200);
    expect(listed.rpc.result?.isError).toBeFalsy();

    const result = listed.rpc.result?.structuredContent as {
      notes: Note[];
      count: number;
    };
    expect(result.count).toBe(result.notes.length);
    expect(result.notes.length).toBeLessThanOrEqual(10);
    expect(result.notes.some((n) => n.title === title)).toBe(true);
    expect(listed.rpc.result?.content?.[0]?.text?.toLowerCase()).toContain("note");
  });

  it("exposes note as a resource template and reads note://{id}", async () => {
    const created = await callTool("create_note", { title: "Resource note", body: "Read me as a resource." });
    const note = (created.rpc.result?.structuredContent as { note: Note }).note;
    const uri = `note://${note.id}`;

    const templates = await rpc("resources/templates/list", {});
    expect(templates.status).toBe(200);
    const t = (templates.rpc.result?.resourceTemplates ?? []) as Array<any>;
    expect(t.some((x) => x.uriTemplate === "note://{id}" && x.name === "note")).toBe(true);

    const list = await rpc("resources/list", {});
    expect(list.status).toBe(200);
    const resources = (list.rpc.result?.resources ?? []) as Array<any>;
    expect(resources.some((r) => r.uri === uri && r.name === "Resource note")).toBe(true);

    const read = await rpc("resources/read", { uri });
    expect(read.status).toBe(200);
    const contents = (read.rpc.result?.contents ?? []) as Array<any>;
    expect(contents[0]?.uri).toBe(uri);
    expect(contents[0]?.mimeType).toBe("text/plain");
    expect(contents[0]?.text).toContain("Read me as a resource.");
    expect(contents[0]?.text).toContain(note.id);
  });

  it("returns summarize_notes prompt with messages that direct tool/resource use", async () => {
    const got = await rpc("prompts/get", { name: "summarize_notes", arguments: { tag: "pricing" } });
    expect(got.status).toBe(200);
    const messages = (got.rpc.result?.messages ?? []) as Array<any>;
    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0]?.role).toBe("user");
    const text = messages[0]?.content?.text as string;
    expect(text).toContain("pricing");
    expect(text).toContain("list_notes");
    expect(text).toContain("note://{id}");
    expect(text).toContain("resources/list");
  });

  it("deletes a note and then reports it missing with a recoverable error", async () => {
    const created = await callTool("create_note", {
      title: "To delete",
      body: "temporary",
    });
    const id = ((created.rpc.result?.structuredContent as { note: Note }).note).id;

    const deleted = await callTool("delete_note", { id });
    expect(deleted.status).toBe(200);
    expect(deleted.rpc.result?.isError).toBeFalsy();
    expect(deleted.rpc.result?.structuredContent).toEqual({
      deletedId: id,
      deleted: true,
    });

    const missing = await callTool("get_note", { id });
    expect(missing.status).toBe(200);
    expect(missing.rpc.result?.isError).toBe(true);
    // Recoverable: tells the model what to do next.
    expect(missing.rpc.result?.content?.[0]?.text).toContain("list_notes");
    expect(missing.rpc.result?.content?.[0]?.text).toContain(id);
  });

  it("keeps 10 concurrent creates isolated (each gets its own note)", async () => {
    // If request state were shared, IDs or titles could bleed across calls.
    const titles = Array.from({ length: 10 }, (_, i) => `Concurrent note ${i}`);

    const responses = await Promise.all(
      titles.map((title) => callTool("create_note", { title, body: "same body" })),
    );

    const ids = responses.map((r) => {
      expect(r.status).toBe(200);
      expect(r.rpc.result?.isError).toBeFalsy();
      return ((r.rpc.result?.structuredContent as { note: Note }).note).id;
    });

    // Every create produced a distinct note.
    expect(new Set(ids).size).toBe(titles.length);

    // Each note reads back with its own title.
    const reads = await Promise.all(ids.map((id) => callTool("get_note", { id })));
    const readTitles = reads.map(
      (r) => ((r.rpc.result?.structuredContent as { note: Note }).note).title,
    );
    expect(readTitles.sort()).toEqual([...titles].sort());
  });
});
