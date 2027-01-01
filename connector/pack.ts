/**
 * PostHog connector for Superhuman Go.
 *
 * Thin wrapper around PostHog's hosted MCP server (https://mcp.posthog.com/mcp).
 * All tool logic lives server-side in PostHog's MCP (posthog/services/mcp), so this
 * connector never needs a code change when PostHog ships or fixes a tool. Only the
 * allowlist below decides which tools Go can see.
 *
 * Auth: OAuth 2.1 + PKCE against oauth.posthog.com with Dynamic Client Registration.
 * oauth.posthog.com is the region-routing proxy in front of us.posthog.com and
 * eu.posthog.com, and mcp.posthog.com resolves the region from the token. One
 * connector therefore covers US and EU Cloud users with no region picker.
 */
import * as sdk from "@superhuman/plugins-sdk";
import { registerDocsBlocks } from "./docs-blocks";
import { MCP_TOOLS, OAUTH_SCOPES } from "./tools";

export const connector = sdk.newConnector();

// Root domain covers mcp.posthog.com, oauth.posthog.com, us/eu.posthog.com.
connector.addNetworkDomain("posthog.com");

// The pack runtime has no WHATWG `URL` global; use the SDK helper.
const endpointUrl = sdk.withQueryParams("https://mcp.posthog.com/mcp", {
  // Full per-tool roster instead of the single `exec` CLI tool. `exec` is annotated
  // readOnlyHint=false, so in CLI mode Go would ask for confirmation on every read.
  mode: "tools",
  // Curated allowlist. PostHog's MCP exposes 1,300+ tools; Go routes better with ~50.
  tools: MCP_TOOLS.join(","),
  // Attribution in PostHog's MCP analytics (`mcp_consumer` on mcp_tool_call events).
  consumer: "superhuman-go",
});

connector.addMCPServer({
  name: "PostHog",
  endpointUrl,
});

connector.setUserAuthentication({
  type: sdk.AuthenticationType.OAuth2,
  useDynamicClientRegistration: true,
  useProofKeyForCodeExchange: true,
  // Explicit rather than discovered: oauth.posthog.com is what both MCP hosts
  // advertise in /.well-known/oauth-protected-resource, and it routes by region.
  authorizationUrl: "https://oauth.posthog.com/oauth/authorize/",
  tokenUrl: "https://oauth.posthog.com/oauth/token/",
  scopes: OAUTH_SCOPES,
  // No endpointKey: storing PostHog's `posthog_base_url` as the connection endpoint made the
  // platform reject the connection ("User must reauthenticate ... no longer requires a
  // user-specified endpoint"). The Docs blocks find the region themselves (posthog-api.ts).
  // Shows "jane@acme.com" instead of the Superhuman account name in Go's
  // connected-accounts list. /oauth/userinfo tries both regions with the token.
  getConnectionName: async function (context) {
    try {
      const response = await context.fetcher.fetch({
        method: "GET",
        url: "https://oauth.posthog.com/oauth/userinfo/",
      });
      const body = response.body ?? {};
      return body.email || body.name || "PostHog";
    } catch {
      return "PostHog";
    }
  },
});

registerDocsBlocks(connector);
