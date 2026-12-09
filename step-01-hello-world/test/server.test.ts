import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

/**
 * These tests run inside the Workers runtime and send real HTTP requests to the
 * Worker's /mcp endpoint through SELF, so they exercise the same path a client
 * uses: JSON-RPC over HTTP -> stateless handler -> per-request server factory.
 */

type RpcResponse = {
  jsonrpc: "2.0";
  id: number;
  result?: {
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
  error?: { code: number; message: string };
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

async function callTool(
  name: string,
  args: Record<string, unknown>,
): Promise<{ status: number; rpc: RpcResponse }> {
  // A neutral test hostname: the handler only enforces Host allowlists for
  // localhost and *.workers.dev endpoints, which need DNS-rebinding protection.
  const response = await SELF.fetch("http://step-01.test/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: nextId++,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });

  return { status: response.status, rpc: await readRpc(response) };
}

describe("greet", () => {
  it("greets one person by name", async () => {
    const { status, rpc } = await callTool("greet", { name: "Ayesha" });

    expect(status).toBe(200);
    expect(rpc.error).toBeUndefined();
    expect(rpc.result?.structuredContent).toEqual({
      greeting: "Hello, Ayesha! Welcome to Stockroom's MCP server.",
    });
    expect(rpc.result?.content?.[0]?.text).toContain("Ayesha");
  });

  it("keeps 20 concurrent callers isolated from each other", async () => {
    // If the server instance (or any request state) were shared between
    // requests, names would bleed across responses. Each call must come back
    // with its own name, in its own greeting.
    const names = Array.from({ length: 20 }, (_, index) => `Caller-${index}`);

    const responses = await Promise.all(
      names.map((name) => callTool("greet", { name })),
    );

    for (let index = 0; index < names.length; index += 1) {
      const { status, rpc } = responses[index];
      expect(status).toBe(200);
      expect(rpc.error).toBeUndefined();
      expect(rpc.result?.structuredContent).toEqual({
        greeting: `Hello, ${names[index]}! Welcome to Stockroom's MCP server.`,
      });
    }

    // Extra guard: every greeting is distinct, so no response was reused.
    const greetings = responses.map(
      ({ rpc }) => rpc.result?.structuredContent?.greeting,
    );
    expect(new Set(greetings).size).toBe(names.length);
  });
});

describe("get_time", () => {
  it("returns the time in a requested IANA timezone", async () => {
    const { status, rpc } = await callTool("get_time", {
      timezone: "Asia/Karachi",
    });

    expect(status).toBe(200);
    expect(rpc.result?.isError).toBeFalsy();

    const result = rpc.result?.structuredContent as
      | { timezone: string; iso: string; formatted: string }
      | undefined;

    expect(result?.timezone).toBe("Asia/Karachi");
    expect(result?.iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    // Locale data renders the zone as an offset ("GMT+5"), not the city name,
    // so assert the shape of a formatted clock time rather than its wording.
    expect(result?.formatted).toMatch(/\d{1,2}:\d{2}/);
    expect(Date.parse(result!.iso)).not.toBeNaN();
  });

  it("defaults to UTC and returns a recoverable error for unknown zones", async () => {
    const utc = await callTool("get_time", {});
    expect(utc.rpc.result?.structuredContent).toMatchObject({
      timezone: "UTC",
    });

    const bad = await callTool("get_time", { timezone: "Mars/Olympus" });
    expect(bad.status).toBe(200);
    expect(bad.rpc.result?.isError).toBe(true);
    expect(bad.rpc.result?.content?.[0]?.text).toContain("Mars/Olympus");
  });
});
