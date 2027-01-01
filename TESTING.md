# Testing checklist

Local checks only prove the definitions compile. DCR, MCP tool routing and agent
triggers only run in Go, after an upload.

## Local (no accounts needed)

```sh
npm install
POSTHOG_REPO=../posthog npm run check:tools   # allowlist vs PostHog's MCP catalog + scopes
npm run validate                              # typecheck + `plugins validate` for both packs
```

## Live MCP (needs a PostHog personal API key with the "MCP Server" preset)

```sh
POSTHOG_PERSONAL_API_KEY=phx_... npm run check:tools:live
```

Confirms `mcp.posthog.com` serves all 47 allowlisted tools in `mode=tools` and that
each is `readOnlyHint=true` apart from the three expected writes.

## In Superhuman Go (after `plugins upload` + install)

### Connector

| # | Check | Pass when |
|---|-------|-----------|
| 1 | Connect account (US Cloud user) | OAuth goes to oauth.posthog.com, then us.posthog.com consent, then back to Go. The account shows your email, not "PostHog". |
| 2 | Connect account (EU Cloud user) | The same flow lands on eu.posthog.com consent, and tools return EU project data. |
| 3 | User logged in to both regions | The oauth.posthog.com region picker appears and both choices work. |
| 4 | "What projects do I have in PostHog?" | Calls `projects-get`. No confirmation prompt. |
| 5 | "How many pageviews did we get last week?" | Calls `query-trends` or a saved insight. Number includes the time range and a link. |
| 6 | "Switch to project X" | Go asks to confirm (`switch-project` is not read-only). This is expected. |
| 7 | "Add an annotation 'Launched v2' today" | Go asks to confirm, then the annotation appears in PostHog. |
| 8 | Token refresh | Still works more than 1 hour after connecting (refresh_token through the proxy). |
| 9 | Revoke in PostHog (Settings > Personal API keys/OAuth apps) | Go prompts to reconnect cleanly. |
| 10 | Analytics | `mcp_tool_call` events in PostHog's own project carry `mcp_consumer = superhuman-go`. |

### Agent

| # | Check | Pass when |
|---|-------|-----------|
| 1 | Install from the agent directory | Go prompts you to install the PostHog connector if it's missing. |
| 2 | Reply to an email from a known user | The "Customer context" card shows activity, errors and recording links. The draft is not edited. |
| 3 | Reply to a coworker or a newsletter | Nothing fires. |
| 4 | Reply to an unknown sender | Nothing fires: silent, with no "no match" noise. |
| 5 | Forward yourself a "PostHog alert X is firing for Y" email | "Alert explainer" runs and links to the insight. |
| 6 | Trigger "Monday product pulse" manually from the builder | Five bullets max, each with a link. |
| 7 | Suggested prompts | All three return sensible answers on a real project. |

### Docs blocks (in a Superhuman Docs doc, after connecting the PostHog account)

In formulas, Docs makes the PostHog account the first argument: type `Person(` and pick the
suggested account chip. Text arguments, such as URLs and emails, need quotes.

| # | Check | Pass when |
|---|-------|-----------|
| 1 | Paste a trends insight link | You're offered a PostHog card. It shows the name, latest value, % change and a sparkline. |
| 2 | Paste dashboard, flag, experiment and replay links | Each unfurls with its own card. |
| 2b | `FeatureFlag(<PostHog account>, "my-flag", 2)`, the same with the flag's numeric ID, and `Insight(<PostHog account>, "AbCd1234", 2)` | Each shows the same card as its link. Without the project you get "add the project ID". |
| 3 | Paste a link from the other region | You get a clear "connect an account from that region" message, not a reconnect prompt. |
| 4 | Formula column `Person(<PostHog account>, thisRow.Email, 2)` next to a column of emails, and the **Person** column type on pasted person links | Known users get person cards; unknown emails show an error in that cell. The Person column type on a bare email explains to use the formula. |
| 5 | Add the `FeatureFlags` sync table with project `2` | Every flag appears, across more than 100 rows (pagination). Without a project it asks for one. |
| 6 | `=SQL(<PostHog account>, "select count() from events where timestamp > now() - interval 1 day", 2)` | Returns a number. A non-numeric query returns the "SQL() returns one number" error. |
| 7 | Button running `CreateAnnotation(<PostHog account>, 2, "Docs test")` | The annotation shows on PostHog charts. |
| 8 | Button running `SetFeatureFlagEnabled(<PostHog account>, "some-test-flag", false, 2)` on a test flag | The flag turns off in PostHog. Don't try this on a real flag. |
| 9 | EU account | Steps 1, 5 and 6 work. Each call makes one rejected US request first; that's expected. |
| 10 | In Go: "find our onboarding dashboard" | Results come from the indexed `Dashboards` table. |

### Known risks to watch

- **Long endpoint URL.** The `tools=` allowlist makes the URL about 1.2 KB. If Go truncates
  it, switch to `features=` (shorter, but broader) or ship a server-side preset
  (`?preset=superhuman`) in PostHog's MCP.
- **Region probe for EU users.** Docs blocks try US before EU, so each EU execution makes one
  rejected request first. If a 401 ever surfaces as a "reconnect" prompt for EU users, switch to a
  `SetEndpoint` post-setup step instead (one choice at sign-in). Don't use `endpointKey`: see README.
- **Tool count.** About 47 tools plus Go built-ins. If routing is poor, trim the list:
  `insight-query`, `query-stickiness`, `query-paths` and `cohorts-*` go first.
