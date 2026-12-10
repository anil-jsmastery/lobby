# Lobby

A team file drive with a front desk. People get accounts. AI agents get a pass: one folder, Look or Look & add, for a set time, and a team admin can void it at any moment. A pass is a real Backblaze B2 application key, and the agent uses it through Backblaze's B2 MCP server. Backblaze enforces the pass, not our app.

## Stack
- Next.js (App Router), TypeScript, Tailwind, npm
- Backblaze B2 for files and passes, with the official SDK `@backblaze-labs/b2-sdk`
- Clerk for sign-in, teams (Organizations) and plans
- Railway for Postgres (with Drizzle), hosting and the cron job

## Design
`prototype/index.html` is the design. Match its layout, colors, fonts (Overpass, Overpass Mono), icons (Lucide) and wording. Screens and states it doesn't show reuse the same style.

## Pass rules (ask me before changing these)
- Look = `listBuckets`, `listFiles`, `readFiles`. Look & add = those plus `writeFiles`. Written in one place, and nothing else decides what an agent can do.
- A pass key is limited to our bucket, to its folder's path `teams/{team}/{folder}/`, and to its duration. It is named `lobby-pass-…`.
- No agent key ever gets `deleteFiles` or anything outside those two lists.
- Show a pass's secret once. Never store or log it. We keep only the key ID.
- Storage keys never reach the browser, only links that expire.
- Void deletes the key in Backblaze.
- Plans come from Clerk, never from our database.

## Working
- Use npm only. Don't switch package managers or delete `package-lock.json`.
- Before using Backblaze, Clerk or Railway, read their current docs or MCP server, and `docs/backblaze.md` once it exists. Don't guess from memory.
- Do the smallest thing that finishes the step. Suggest extras, don't build them.
- A new environment variable goes in `.env.local`, `.env.example` and Railway. Never commit or print secrets.
- Database changes are Drizzle migrations that run on deploy.
- A step is done when lint, types and the build pass. Then tell me in two lines how to see it working.