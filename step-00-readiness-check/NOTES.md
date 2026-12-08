# Step 00 — Readiness Check: My Notes

- **Date:** 2026-12-09
- **Repository:** `Foqia-Sd/learn-mcp` (my fork of `panaversity/learn-mcp`)
- **Local commit when recorded:** `62e9a64` (`add student guide`)
- **Machine:** Windows, PowerShell

## Objective

Confirm the seven skills every later step assumes, and set up my fork so Step 01 can start.
Step 00 is not graded and is not counted in the 21 build steps.

## Environment (verified on this machine)

| Tool | Version | Command |
| --- | --- | --- |
| Node.js | `v26.13.0` | `node --version` |
| npm | `11.20.0` | `npm --version` |
| git | `2.56.1.windows.2` | `git --version` |
| Wrangler | `4.172.0` | `npx wrangler --version` |

**Note on Node:** the bootcamp documents the current Node 24 LTS (24.22.1 or later) because the
MCP Inspector needs it. This machine has Node 26.13.0, which is newer than that minimum.
Wrangler 4.172.0 runs on it. The MCP Inspector will be tested against it in Step 01; if it fails,
Node 24 LTS will be installed side by side.

## How the checks were done

Step 00 is a self-check. On 2026-12-09 the learner asked the agent to run the machine-checkable
parts and walk through the reading parts. The agent ran the commands below and recorded the raw
output. The learner should read this section and ask about anything unclear before committing.

This is a **guided self-check**: it is not an independent assessment by another person.

## Check results

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Git and GitHub | Pass (self-check) | Fork synced to `62e9a64`; `git status` clean apart from this new file. Final proof will be the commit and `step-00-done` tag on the fork. |
| 2 | The terminal | Pass (verified) | Tool versions printed. `STOCKROOM_ENV` was visible in the same process and empty in a new process. |
| 3 | Reading TypeScript | Pass (guided) | The three answers are written out below. |
| 4 | HTTP, JSON and APIs | Pass (verified, with rate-limit caveat) | GitHub API returned `403` (rate limit); `httpbin` returned `404` and `200`; `content-type` was `application/json`. `default_branch` checked as `main` with `git ls-remote`. |
| 5 | SQL basics | Pass (verified) | The query ran in an in-memory SQLite database and returned `Karachi Foods | 500`. |
| 6 | Keeping secrets safe | Pass (verified) | `.dev.vars` is ignored; `.dev.vars.example` is not ignored; `node_modules/` and `.wrangler/` are ignored. Rotation procedure explained below. |
| 7 | Working with OpenCode | Pass (demonstrated) | The agent proposed plans, waited for approval, and made no commits. `git log` is still at `62e9a64`. |

## Evidence from the checks

### Check 2 — the terminal

```text
same process sees: [dev]
new process sees: []
```

The variable belongs to that one PowerShell process. A new terminal window is a new process and
does not have it. That is why a deployed Worker cannot read a variable from my laptop.

### Check 3 — reading TypeScript

The function validates input with Zod, fetches stock, and returns a small result.

1. `checkStock({ sku: "A-1", quantity: 2.5 }, url)` returns
   `{ ok: false, message: "sku and a positive whole quantity are required" }`.
   `.int()` rejects `2.5`, so validation fails and no HTTP request is sent.
2. There is an `await` before `fetch` because `fetch` returns a **promise**. `await` waits for the
   response before the next line uses it.
3. If the stock service answers `404`, it returns
   `{ ok: false, message: "Stock service answered 404" }`.
   `res.ok` is false for any status outside 200–299.

### Check 4 — HTTP, JSON and APIs

```text
status=403
content_type=application/json; charset=utf-8
missing_repo_status=403
```

The 403 body said: `API rate limit exceeded`. GitHub's rate limit showed `remaining: 0`, so this
was a network rate limit, not a fault in the repo. The step itself warns that a 403 rate limit may
appear. To finish the status-code part, the check used a neutral test service:

```text
httpbin_404_status=404
httpbin_json_status=200
content_type=application/json
```

The default branch was checked without the rate-limited API:

```text
ref: refs/heads/main    HEAD
```

Status codes to remember: `200` worked, `404` not found, `401` not signed in, `403` not allowed
(or rate limited), `5xx` the server failed.

### Check 5 — SQL basics

```json
[{"name":"Karachi Foods","sales":500}]
```

`WHERE o.total > 100` removes order 12 (total 50) **before** grouping. Lahore Traders therefore has
no rows left and does not appear. Karachi Foods' orders 300 and 200 add up to 500.
`orders.customer_id` is a foreign key pointing at the primary key `customers.id`.

### Check 6 — keeping secrets safe

```text
.gitignore:11:.dev.vars                 .dev.vars        (ignored)
.gitignore:13:!.dev.vars.example        .dev.vars.example (not ignored)
.gitignore:2:node_modules/              node_modules/     (ignored)
.gitignore:8:.wrangler/                 .wrangler/        (ignored)
```

- **Locally:** secrets go in `.dev.vars`, which git ignores.
- **In production:** `wrangler secret put NEON_URL` (the name of the secret).
- **If a real key is pushed:** rotate it first — create a new key and revoke the old one. Deleting
  the commit is not enough, because the fork is public and the key may already be copied.

### Check 7 — working with OpenCode

- The agent read the repo rules, proposed plans, and waited for approval before changing files.
- The agent did not commit, tag, or push. `git log` still shows `62e9a64` as the top commit.
- The rule for every step: **the learner commits, tags and pushes in GitHub Desktop.**

## Zero-cost adaptation

- The bootcamp assumes Claude Code in a Claude project. I use **OpenCode Desktop** with free models.
- Check 7 is adapted: a Claude project becomes an OpenCode session opened on the local clone.
  The important rule does not change: **the agent never commits, tags or pushes; I do that myself.**
- No paid service was used for Step 00.

## Commands run

```powershell
node --version
npm --version
git --version
npx wrangler --version
$env:STOCKROOM_ENV = "dev"; Write-Output $env:STOCKROOM_ENV
Write-Output $env:STOCKROOM_ENV          # in a new process
curl.exe -s -o NUL -w 'status=%{http_code}\ncontent_type=%{content_type}\n' https://api.github.com/repos/panaversity/learn-mcp
curl.exe -s -o NUL -w 'httpbin_404_status=%{http_code}\n' https://httpbin.org/status/404
git ls-remote --symref origin HEAD
node --input-type=module                 # in-memory SQLite query for check 5
git check-ignore -q .dev.vars
git check-ignore -q .dev.vars.example
git status --short --branch
git log -1 --format="%H %s"
```

## Problems and fixes

1. **My fork was one commit behind upstream** (`d55d57e` instead of `62e9a64`).
   Fixed with **Sync fork → Update branch** on GitHub, then **Fetch origin → Pull origin** in
   GitHub Desktop. Verified local HEAD is `62e9a64`.
2. **GitHub API rate limit (403).** The check used `httpbin` for the 404/200 status codes and
   `git ls-remote` for the default branch, and recorded the caveat here.
3. **Node 26.13.0 is above the documented Node 24 LTS baseline.** Wrangler works. The MCP Inspector
   will be tested in Step 01; if it fails, Node 24 LTS will be installed side by side.

## Done by hand or skipped

- The GitHub Desktop commit, tag and push are done by me (the learner), not by the agent.
- Not tested yet: the MCP Inspector and the real Claude/ChatGPT connectors. Those belong to Step 01.

## Evidence

- The raw command output is in the sections above.
- This file will be committed with the tag `step-00-done` as the final action of Step 00.
- `git log` shows `62e9a64 add student guide` at the top of `main`.

## Reflection (my own words)

1. I learned how to keep my fork in sync before starting a step.
2. The hardest part was understanding what I must do and what the agent does; I got past it by
   checking the commits.
3. Next, I want to learn how a remote MCP server works.
