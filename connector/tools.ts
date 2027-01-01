/**
 * PostHog MCP tools exposed to Superhuman Go, and the OAuth scopes they need.
 *
 * Names must match PostHog's MCP tool names exactly (services/mcp/schema/*.json in
 * the posthog repo). Unknown names are silently dropped by both PostHog's MCP and
 * Go, so run `npm run check:tools` after editing this file.
 *
 * Every tool here is readOnlyHint=true except where marked WRITE. Go asks the user
 * to confirm before it runs any tool that is not readOnlyHint=true.
 */

export const MCP_TOOLS: string[] = [
  // Workspace: which org/project the questions run against.
  "organizations-get",
  "projects-get",
  "switch-organization", // WRITE (session state only, changes no PostHog data)
  "switch-project", // WRITE (session state only, changes no PostHog data)
  "user-get",

  // Schema discovery, so the model writes valid queries.
  "read-data-schema",

  // Querying.
  "execute-sql",
  "insight-query",
  "query-trends",
  "query-funnel",
  "query-retention",
  "query-lifecycle",
  "query-stickiness",
  "query-paths",

  // Saved insights and dashboards.
  "insights-list",
  "insight-get",
  "insights-trending-retrieve",
  "dashboards-get-all",
  "dashboard-get",
  "dashboard-insights-run",

  // Web analytics.
  "query-web-overview",
  "query-web-stats",
  "web-analytics-weekly-digest",

  // People: "who is this sender, and what have they done in our product?"
  "persons-list",
  "persons-retrieve",
  "persons-cohorts-retrieve",
  "cohorts-list",
  "cohorts-retrieve",

  // Session replay.
  "query-session-recordings-list",
  "session-recording-get",

  // Feature flags and experiments.
  "feature-flag-get-all",
  "feature-flag-get-definition",
  "feature-flag-get-definition-by-key",
  "feature-flags-status-retrieve",
  "experiment-list",
  "experiment-get",
  "experiment-results-get",

  // Surveys.
  "surveys-get-all",
  "survey-get",
  "survey-stats",
  "surveys-responses-list",
  // Not surveys-summarize-responses-create: since posthog@fe7d28a it is readOnlyHint=false
  // (server-side LLM call), so Go would ask for confirmation. Go summarizes the list itself.

  // Error tracking.
  "query-error-tracking-issues-list",
  "query-error-tracking-issue",

  // Annotations: the only data-changing tool, for "mark this launch on our charts".
  "annotations-list",
  "annotation-create", // WRITE

  // Deep links back into the PostHog app, and PostHog docs.
  "generate-app-url",
  "docs-search",
];

/**
 * Scopes the MCP tools need: exactly the union of `required_scopes` for MCP_TOOLS, plus the
 * OpenID scopes getConnectionName needs for /oauth/userinfo. `npm run check:tools` checks this.
 */
export const MCP_SCOPES: string[] = [
  "openid",
  "profile",
  "email",
  "action:read",
  "annotation:read",
  "annotation:write",
  "cohort:read",
  "dashboard:read",
  "error_tracking:read",
  "event_definition:read",
  "experiment:read",
  "feature_flag:read",
  "insight:read",
  "organization:read",
  "person:read",
  "project:read",
  "property_definition:read",
  "query:read",
  "session_recording:read",
  "survey:read",
  "user:read",
  "web_analytics:read",
];

/** Extra scopes for the Docs blocks (docs-blocks.ts): SetFeatureFlagEnabled, Notebook cards. */
export const DOCS_SCOPES: string[] = ["feature_flag:write", "notebook:read"];

export const OAUTH_SCOPES: string[] = [...MCP_SCOPES, ...DOCS_SCOPES];
