import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * DELIBERATELY BAD TOOL DESIGN (kept as a teaching example, not registered).
 *
 * This shows the mistakes from Step 02: vague name, no description, loose
 * schema, no annotations, no structured output, and an unhelpful error.
 * Compare it with the good `create_note` tool in src/index.ts.
 */
export function registerBadNoteTool(server: McpServer): void {
  server.registerTool(
    // Bad name: "do" and "thing" are not words a user would say when asking to
    // save a note, so tool search/ranking is unlikely to pick it.
    "do_thing",
    {
      // No title. No description: the model gets no guidance about WHEN to use it.
      // No annotations: the host can't tell whether it's safe or destructive.
      // Loose schema: everything is optional and unbounded, so bad calls slip through.
      inputSchema: z.object({
        data: z.string().optional(),
      }),
    },
    async ({ data }) => {
      if (!data) {
        // Bad error: vague, and gives the model no next step to recover.
        return {
          isError: true,
          content: [{ type: "text", text: "Error." }],
        };
      }

      // Bad output: plain text only, no structured content, no IDs, no shape
      // the model or a UI can rely on.
      return {
        content: [{ type: "text", text: "ok" }],
      };
    },
  );
}
