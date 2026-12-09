import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

/**
 * Factory: runs on EVERY request.
 *
 * We build a fresh McpServer per request so no request state is shared between
 * concurrent callers. The handler below is created once at module scope (safe:
 * it holds no request data), but this factory must stay request-scoped.
 */
function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "0.0.1",
  });

  // Tool 1: greet -----------------------------------------------------------
  // The name, description and schema are written for the model, not just for
  // humans: they tell it when to call the tool and what a valid call looks like.
  server.registerTool(
    "greet",
    {
      title: "Greet a person",
      description:
        "Return a short, friendly greeting for one person by name. Use it when the user asks to be greeted or wants a hello message for someone.",
      inputSchema: z.object({
        name: z
          .string()
          .trim()
          .min(1, "name must not be empty")
          .max(80, "name must be 80 characters or fewer")
          .describe("The person's name, for example 'Ayesha'."),
      }),
      outputSchema: z.object({
        greeting: z.string(),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ name }) => {
      const greeting = `Hello, ${name}! Welcome to Stockroom's MCP server.`;
      return {
        content: [{ type: "text", text: greeting }],
        structuredContent: { greeting },
      };
    },
  );

  // Tool 2: get_time --------------------------------------------------------
  // Timezones come from the IANA database (for example "Asia/Karachi").
  // Intl throws a RangeError for unknown zones, so we validate and return a
  // recoverable error instead of an opaque crash.
  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Return the current date and time in an IANA timezone (for example 'Asia/Karachi' or 'Europe/London'). Defaults to UTC when no timezone is given.",
      inputSchema: z.object({
        timezone: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe(
            "IANA timezone name such as 'Asia/Karachi'. Omit it to get UTC.",
          ),
      }),
      outputSchema: z.object({
        timezone: z.string(),
        iso: z.string(),
        formatted: z.string(),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ timezone }) => {
      const zone = timezone ?? "UTC";
      try {
        const now = new Date();
        const formatted = new Intl.DateTimeFormat("en-GB", {
          dateStyle: "full",
          timeStyle: "long",
          timeZone: zone,
        }).format(now);

        const result = {
          timezone: zone,
          // ISO is always the UTC instant; `formatted` shows the local clock.
          iso: now.toISOString(),
          formatted,
        };

        return {
          content: [{ type: "text", text: `${formatted} (${zone})` }],
          structuredContent: result,
        };
      } catch {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Unknown timezone "${zone}". Use an IANA name such as "Asia/Karachi" or omit it for UTC.`,
            },
          ],
        };
      }
    },
  );

  return server;
}

// Create the handler once. The default route is /mcp.
const handler = createMcpHandler(createServer);

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
