https://learn-mcp-step-01.foqia-sd99.workers.dev/mcp

# Step 01 — Hello World: My Notes

- **Date:** 2026-12-09
- **Repository:** `Foqia-Sd/learn-mcp` (my fork of `panaversity/learn-mcp`)
- **Step folder:** `step-01-hello-world/`
- **Machine:** Windows, PowerShell
- **Worker:** `learn-mcp-step-01`
- **Account subdomain:** `foqia-sd99.workers.dev`

## What this server is

A minimal remote MCP server on Cloudflare Workers, served over Streamable HTTP at `/mcp`.
It has no auth and no database. It exposes two read-only tools so a model has to choose
between them:

| Tool | Input | Output |
| --- | --- | --- |
| `greet` | `name` (required, 1–80 characters) | `{ greeting }` |
| `get_time` | `timezone` (optional IANA name, defaults to UTC) | `{ timezone, iso, formatted }` |

Both tools return a short text result and matching `structuredContent`, and both declare
`readOnlyHint: true`.

## Architecture

- `src/index.ts` creates the handler **once** at module level:
  `const handler = createMcpHandler(createServer);`
- `createServer()` runs **on every request** and builds a fresh `McpServer`, registering the
  tools each time.
- Nothing about a request is stored in module scope. Two concurrent callers therefore get
  separate server instances.
- The server uses Cloudflare's stateless `createMcpHandler` from `agents/mcp/server` and MCP
  SDK v2 (`@modelcontextprotocol/server`), not the deprecated `McpAgent` class.

## How to run it locally

```powershell
cd step-01-hello-world
npm install
npm run typecheck
npm test
npm run dev
```

The local endpoint is `http://localhost:8787/mcp`.
`npm run typecheck` runs `wrangler types && tsc`, so `worker-configuration.d.ts` is generated
before TypeScript checks the code.

## How to test it

### Automated tests

```powershell
npm test
```

The Vitest file `test/server.test.ts` sends real HTTP requests to the Worker inside the
Workers runtime. It covers:

1. `greet` returns the expected greeting.
2. **20 concurrent `greet` calls** keep their own names and return 20 distinct greetings.
3. `get_time` returns a valid ISO instant and a formatted time for `Asia/Karachi`.
4. `get_time` defaults to UTC and returns a recoverable `isError` result for an unknown zone.

### MCP Inspector

```powershell
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --method tools/list
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --method tools/call --tool-name greet --tool-arg name=Ayesha
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --method tools/call --tool-name get_time --tool-arg timezone=Asia/Karachi
```

For the browser UI, run `npx @modelcontextprotocol/inspector`, then connect to
`http://localhost:8787/mcp`.

### Live server

```powershell
npx @modelcontextprotocol/inspector --cli https://learn-mcp-step-01.foqia-sd99.workers.dev/mcp --method tools/list
```

## How to deploy it

```powershell
cd step-01-hello-world
npx wrangler login
npm run deploy
```

Wrangler publishes the Worker and prints its URL. The deploy used:

```text
https://learn-mcp-step-01.foqia-sd99.workers.dev
```

so the MCP endpoint is:

```text
https://learn-mcp-step-01.foqia-sd99.workers.dev/mcp
```

## Evidence collected

| Check | Status | Evidence |
| --- | --- | --- |
| Type check | Verified | `npm run typecheck` exited 0 after generating `worker-configuration.d.ts`. |
| Local tests | Verified | `Test Files 1 passed (1)`, `Tests 4 passed (4)`. |
| Local Inspector | Verified | `tools/list`, `greet` and `get_time` returned the expected results. |
| Deploy | Verified | `Uploaded learn-mcp-step-01`, `Deployed learn-mcp-step-01 triggers`. |
| Live `tools/list` | Verified | Inspector connected to the deployed `/mcp` URL and listed both tools. |
| Live `greet` | Verified | Returned `Hello, Ayesha! Welcome to Stockroom's MCP server.` |
| Live `get_time` | Verified | Returned `Asia/Karachi`, an ISO instant and a formatted local time. |
| Live isolation | Verified | 20 concurrent calls, 20 passed, 20 distinct greetings, 340 ms. |
| Claude connector | Verified by screenshots | `claude-tool-call.png` shows the approval, `claude.png` shows the greeting. |
| ChatGPT connector | Verified by screenshot | `chatgpt.png` shows the chat, `Interacted with Stockroom Step 01`, and the greeting reply. |

### Deploy output

```text
Total Upload: 1234.47 KiB / gzip: 213.34 KiB
Worker Startup Time: 70 ms
Uploaded learn-mcp-step-01 (8.55 sec)
Deployed learn-mcp-step-01 triggers (2.32 sec)
  https://learn-mcp-step-01.foqia-sd99.workers.dev
Current Version ID: e0adfc7c-d9e7-4726-90c3-10bc08e3fadb
```

### Live `greet` result

```json
{
  "content": [
    {
      "type": "text",
      "text": "Hello, Ayesha! Welcome to Stockroom's MCP server."
    }
  ],
  "structuredContent": {
    "greeting": "Hello, Ayesha! Welcome to Stockroom's MCP server."
  }
}
```

### Live `get_time` result

```json
{
  "content": [
    {
      "type": "text",
      "text": "Wednesday, 9 December 2026 at 20:20:37 GMT+5 (Asia/Karachi)"
    }
  ],
  "structuredContent": {
    "timezone": "Asia/Karachi",
    "iso": "2026-12-09T15:20:37.474Z",
    "formatted": "Wednesday, 9 December 2026 at 20:20:37 GMT+5"
  }
}
```

### Live isolation result

```text
Requests: 20
Passed: 20
Distinct greetings: 20
Elapsed: 340 ms
Result: PASS
```

Every response carried its own `LiveCaller-N` name. This is the evidence that the deployed
server does not share request state between callers.

## Connecting the clients

### Claude

In the Claude app's connector settings, I added a custom connector with these values:

- **Name:** `Stockroom Step 01`
- **URL:** `https://learn-mcp-step-01.foqia-sd99.workers.dev/mcp`
- **Authentication:** none (the server has no auth yet)

Then I enabled the connector in a chat and asked Claude to greet `Ayesha`. Claude asked for
approval to use `Greet a person` from `Stockroom Step 01`, and after I allowed it, it showed
the greeting. The menu labels may differ slightly by app version.

### ChatGPT

In **ChatGPT Plugins** (formerly developer mode), I added a custom MCP server with the same
name and URL, and with **no authentication**. After creating and enabling it, I used it from a
chat and ChatGPT called the connector to greet `Ayesha`.

The chat asked for `greet` with `Ayesha`, then showed `Interacted with Stockroom Step 01` and
the reply `Hello, Ayesha! Welcome!`. The reply is ChatGPT's own wording, not the tool's exact
string, so the proof is the `Interacted with Stockroom Step 01` line, not the text alone.

## Problems and fixes

1. **Deploy failed: no `workers.dev` subdomain.** The Cloudflare account had no account
   subdomain yet, so Wrangler had nothing to publish under. I registered the subdomain
   `foqia-sd99` for the account, then the deploy succeeded. The Worker name stayed
   `learn-mcp-step-01`, so the URL is `learn-mcp-step-01.foqia-sd99.workers.dev`.
2. **Vitest got HTTP 403 `Missing Host header`.** The stateless handler enforces a Host
   allowlist for `localhost` and `*.workers.dev`. Miniflare's `SELF.fetch` does not add a Host
   header in that test setup, so the test uses the neutral host `http://step-01.test/mcp`.
3. **Timezone assertion was locale-dependent.** `Intl` with `en-GB` rendered Karachi as
   `GMT+5`, not the city name. The test now checks the clock shape and the returned
   `timezone` field instead of English wording.
4. **The current Vitest plugin API differs from older examples.** This step uses
   `cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })` from
   `@cloudflare/vitest-plugin`, not the older `defineWorkersConfig` helper.

## Limitations

- **No authentication yet.** Anyone with the URL can call `greet` and `get_time`. This is
  intentional for Step 01; auth arrives in Step 4.
- **No data is stored.** The server keeps no sessions, no database and no request state.
- **The URL is public.** It contains no secrets and no customer data.
- **ChatGPT availability depends on the account's rollout.** It worked for this account, but
  the menu may differ for other accounts or workspaces.
- **Not tested by an independent person.** All evidence above was collected on this machine
  and in this learner's own Claude and ChatGPT accounts.

## Cost

The Worker is on Cloudflare's free plan. No paid service was used. No additional spending was
incurred for this step.

## Zero-cost adaptation

The bootcamp assumes Claude in a Claude project. This run used **OpenCode** with free models
instead. Claude was still used as the MCP client for the required connector test. The rule did
not change: the agent never commits, tags or pushes.

## Evidence files

- `claude-tool-call.png` — Claude asking for approval to use `Greet a person` from
  `Stockroom Step 01`.
- `claude.png` — Claude showing the `greet` result.
- `chatgpt.png` — the ChatGPT chat asking for `greet` and showing
  `Interacted with Stockroom Step 01` with the reply.
- `chatgpt-chat.png` — the same chat before the tool call was expanded (extra evidence).
- `chatgpt-connector.png` — the ChatGPT connector setup card (extra evidence).

## Reflection

1. I learned how to create a custom MCP server on Cloudflare Workers and how to connect it to
   Claude and ChatGPT as a custom connector.
2. The hardest part was the first deploy, which failed because the Cloudflare account had no
   `workers.dev` subdomain; I got past it by registering the `foqia-sd99` subdomain and
   deploying again.
3. Next, I want to learn how to design good tools and add authentication, which are the next
   steps.
