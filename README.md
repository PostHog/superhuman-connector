<p align="center">
  <a href="https://superhuman.com/store/connectors/posthog-82110">
    <img src="listing/assets/hero-connector.png" alt="PostHog for Superhuman: your product data, in your inbox" width="520" />
  </a>
</p>

<h1 align="center">PostHog for Superhuman</h1>

<p align="center">
  Ask about your product in Superhuman Go, see how customers use it while you reply to them,<br />
  and bring live PostHog data into Superhuman Docs.
</p>

<p align="center">
  <a href="https://superhuman.com/store/connectors/posthog-82110"><strong>Get the connector</strong></a>
  &nbsp;·&nbsp;
  <a href="https://superhuman.com/store/agents/posthog-customer-context-82111"><strong>Get the agent</strong></a>
  &nbsp;·&nbsp;
  <a href="https://posthog.com/docs/integrations/superhuman"><strong>Read the docs</strong></a>
</p>

## What's in this repo

This is the source for two [Superhuman](https://superhuman.com) plugins, built with the
[Superhuman Plugins SDK](https://docs.superhuman.com/packs/build/latest/). Both work with PostHog Cloud US and EU.

| Plugin | What it does | Source |
| --- | --- | --- |
| [**PostHog**](https://superhuman.com/store/connectors/posthog-82110) | Connects Superhuman Go to the [PostHog MCP server](https://posthog.com/docs/model-context-protocol), and adds cards, tables, and formulas to Superhuman Docs | [`connector/`](connector) |
| [**PostHog Customer Context**](https://superhuman.com/store/agents/posthog-customer-context-82111) | An agent that looks up customers while you write, explains PostHog alert emails, and sends a weekly product pulse | [`agent/`](agent) |

### In Superhuman Go

Ask questions in plain English and get answers with links to the source:

- "How many signups did we get in the last 7 days compared to the week before?"
- "Which errors affected the most users in the last 24 hours?"
- "Look up jane@example.com in PostHog. What has she done in the last month?"

### In Superhuman Docs

| Block | What it does |
| --- | --- |
| **Cards** | Show a PostHog link as a card: insights, dashboards, feature flags, experiments, recordings, people, surveys, cohorts, error tracking issues, and notebooks |
| **Sync tables** | Sync feature flags, experiments, dashboards, insights, surveys, and cohorts into a table |
| **`SQL` formula** | Run a HogQL query and use the number it returns |
| **Actions** | Create an annotation, or turn a feature flag on or off |

### The agent's routines

| Routine | When it runs | What it does |
| --- | --- | --- |
| **Customer context** | While you write to a customer | Shows their recent activity, errors they hit, and links to their recordings. It doesn't edit your draft. |
| **Alert explainer** | When a PostHog alert email arrives | Reruns the insight and explains what changed |
| **Monday product pulse** | Mondays at 9am Eastern (you can change this) | Sends a five-bullet summary of the past week |

## How it works

```mermaid
flowchart LR
    Go[Superhuman Go] -->|MCP| MCP[mcp.posthog.com]
    Docs[Superhuman Docs] -->|REST API| Cloud[PostHog Cloud US or EU]
    MCP --> Cloud
    Go -.->|OAuth| OAuth[oauth.posthog.com]
    Docs -.->|OAuth| OAuth
    OAuth -.-> Cloud
```

- **Tools live in PostHog's MCP server.** Improvements to a tool reach Superhuman users without a new upload here.
- **One connector covers both regions.** `oauth.posthog.com` sends people to the right region, and `mcp.posthog.com` finds the region from the token. The Docs blocks try US, then EU.
- **The tool list is curated.** [`connector/tools.ts`](connector/tools.ts) picks 47 tools from the full catalog. All are read-only except `annotation-create`, `switch-project`, and `switch-organization`, and Go asks for confirmation before it runs those.
- **Scopes are minimal.** The connector requests the scopes its tools need, plus `feature_flag:write` and `notebook:read` for the Docs blocks. `npm run check:tools` fails if the MCP scopes drift.
- **`mode=tools` is required.** The MCP server's default mode can expose a single `exec` tool that isn't marked read-only, so Go would ask for confirmation on every read.

## Development

You need Node 22.18 or later.

```sh
npm install
npm run validate                              # type check and validate both plugins
POSTHOG_REPO=../posthog npm run check:tools   # check tools and scopes against a PostHog checkout
```

To check against the live MCP server, create a personal API key with the "MCP Server" preset:

```sh
POSTHOG_PERSONAL_API_KEY=phx_... npm run check:tools:live
```

Sign-in, tool routing, and agent triggers only run inside Superhuman. [TESTING.md](TESTING.md) has the checklist.

<details>
<summary><strong>Repo layout</strong></summary>

```
connector/pack.ts         MCP server and OAuth definition
connector/tools.ts        MCP tool allowlist and OAuth scopes
connector/docs-blocks.ts  Docs cards, column formats, sync tables, SQL formula, actions
connector/posthog-api.ts  REST helpers: regions, URL parsing, sparklines
connector/icons.ts        card icons
agent/pack.ts             agent instructions, routines, suggested prompts
agent/connector-id.ts     generated: the connector's ID
listing/                  store listing copy and images
scripts/                  tool checks, listing updates, image rendering
```

</details>

<details>
<summary><strong>SDK gotchas</strong></summary>

- The runtime has no `URL` global. Use `sdk.withQueryParams`.
- Don't set `endpointKey` in the connector's authentication. Superhuman then rejects the connection with "User must reauthenticate".
- Agents allow at most three suggested prompts, and prompt names must match `[A-Za-z0-9_]`.
- An agent can have one schedule routine and one while-writing routine. Triggers are copied at install time, so reinstall the agent after you change a routine.
- `plugins execute` can't test Dynamic Client Registration. Upload a version to test sign-in.
- Don't set `"type": "module"` in `package.json`. `plugins upload` then fails with "Invalid Pack definition export", and `plugins validate` doesn't catch it.
- In SDK 1.22.0, image uploads through `plugins settings update` fail. Pass `--skip-images` and upload images in the Listing tab.

</details>

## Releasing

PostHog team members manage both plugins in the
[Superhuman workspace](https://docs.superhuman.com/workspaces/ws-jaDdXZrS_k/packs).

```sh
npx plugins login                                 # saves a token to .coda.json, which git ignores

npm run upload:connector -- --notes "What changed"
npm run upload:agent -- --notes "What changed"
```

Test the uploaded version with [TESTING.md](TESTING.md), then release it:

```sh
(cd connector && npx plugins release pack.ts --notes "What changed")
(cd agent && npx plugins release pack.ts --notes "What changed")
```

To update the store listings, edit [`listing/listing.json`](listing/listing.json) and run
`npm run listing:connector -- --skip-images` or `npm run listing:agent -- --skip-images`.

Changes to PostHog's MCP tools don't need a release here.

## Support

For help with the plugins, read the [docs](https://posthog.com/docs/integrations/superhuman) or email
[support@posthog.com](mailto:support@posthog.com). For bugs in this code, open an issue.

## License

The code is under the [MIT license](LICENSE). The PostHog name, logo, hedgehog illustrations, and RoundHog fonts
aren't covered by it. They're under the [PostHog brand license](https://github.com/PostHog/brand/blob/main/LICENSE).
