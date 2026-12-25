# Changelog

## Unreleased

- **`@johnhenry/agent-query-core` `0.1.0` -> `^0.3.0`** (johnhenry/acp-query#27), a
  range instead of an exact pin. acp-query now shares one copy of the core with
  a2a-query, mcp-query and your own code, so one `InteractionBroker` or `DevtoolsHub`
  can serve all of them. No API or behaviour change in acp-query.
- **Peer dependency change** (johnhenry/acp-query#24): `@agentclientprotocol/sdk`
  `1.3.0` -> `2.16.0`, still pinned exactly. Install that version alongside this
  release. ACP wire protocol v1 is unchanged. If you use the SDK directly, note that
  2.x removed its legacy connection classes and moved unstable v1 features to
  `@agentclientprotocol/sdk/unstable`.
- **`initialize` is now sent for you** (johnhenry/acp-query#24). SDK 2.x agents reject
  every other request until `initialize` succeeds, so `newSession()`,
  `listSessions()`, `loadSession()` and `prompt()` send it first, once per connection,
  advertising exactly `clientCapabilities()`. Callers that never called `initialize()`
  now send one more request and need an agent that answers it, as ACP requires.
  Calling `initialize()` still works and returns the response; calling it again returns
  the same response instead of sending it again. A failed `initialize` is retried by the
  next call, and a new connection starts over.
- **`status` turns `ready` when `initialize` succeeds**, not when the first session
  request does (johnhenry/acp-query#24).
- **`cancel()` right after the first `prompt()`** waits for that `initialize`, so
  `session/cancel` still reaches the agent after the prompt.
- **Fixed:** a `listSessions()` made before `connect()` kept failing with "connect() first"
  after connecting, because the failed read stayed cached as in flight.
- **Docs only** (johnhenry/acp-query#5): `README.md` and `AGENTS.md` now call the
  upstream ACP v2 schema a beta (beta.9 as of 2026-12), not an alpha. acp-query
  still supports wire protocol v1 only.
- **Dev dependencies only** (johnhenry/acp-query#22): `happy-dom` `^20.11.1` ->
  `^21.0.4` (GHSA-834v-8h66-3h79, GHSA-c8p4-j97h-3vg8) and a lockfile-only
  `semver` 7.8.5 -> 7.8.6 (GHSA-rfgr-cjwv-66j6). Nothing changes for consumers.

## 0.1.0

- **Browser transport** (johnhenry/acp-query#19): `AcpQuery` runs a session over the
  SDK's `createWebSocketStream` and `createHttpStream` (Streamable HTTP) against a
  real companion server. New `docs/api.md` section "Browser transport", covering
  `initialize()` first, URL-token auth, Origin checks, the companion and reconnect;
  `test/browser-transport.test.ts`, `test/support/wsCompanion.ts`, and
  `examples/12-browser-transport.ts`. `ws` and `@types/ws` added as devDependencies
  (test companion only; nothing new at runtime).

- **Node 26 is the floor** (`engines.node` `>=26.0.0`, CI and release on 26,
  `.nvmrc` 26), moved in lockstep across the `*-query` family
  (agent-query-core, a2a-query, acp-query, mcp-query), the family-wide
  standard. Node 26's npm can also publish through npm trusted publishing.

## 0.0.2 — dependency and docs fix (2026-08-25)

- **Bumped the `@johnhenry/agent-query-core` dependency to stable `0.1.0`.**
  The manifest published under `0.0.0` still pointed at the `0.1.0-rc.3`
  pre-release; this release is what actually ships the fix to consumers.
  Fixed in `fe4e050` (#9).
- **Fixed stale `@rc` install instructions and a hardcoded version in the
  README prose**, which had drifted from the published version. Fixed in
  `b51a9b1` (no PR — pushed directly to `main`).

(0.0.1 was never published under this name — that tag belonged to
pre-rename history.)

## 0.0.0 — npm scope migration (2026-08-23)

First release under this name. Renamed from `@johnhenry/acpq` during the
2026-08 agent-query family rename (`mcpq`/`a2aq`/`acpq` →
`mcp-query`/`a2a-query`/`acp-query`); the version line restarted at 0.0.0 on
rename — a new name and era, not a maturity signal. The old `@johnhenry/acpq`
versions are deprecated on npm.
