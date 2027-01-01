#!/usr/bin/env node
// Checks connector/tools.ts against PostHog's MCP tool catalog.
//
//   Offline (default): reads the catalog from a local posthog checkout.
//     POSTHOG_REPO=../posthog node scripts/check-tools.mjs
//   Live: calls tools/list on the real MCP server with the connector's exact URL.
//     POSTHOG_PERSONAL_API_KEY=phx_... node scripts/check-tools.mjs --live
//
// Fails on: unknown tool names, flag-gated tools, scope drift (tools need a scope
// the connector doesn't request, or the connector requests one no tool needs),
// unexpected write tools.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MCP_SCOPES, MCP_TOOLS } from "../connector/tools.ts";

const EXPECTED_WRITES = new Set(["switch-organization", "switch-project", "annotation-create"]);
const OIDC_SCOPES = new Set(["openid", "profile", "email"]);
let failed = false;
const fail = (msg) => {
  failed = true;
  console.error(`✗ ${msg}`);
};
const ok = (msg) => console.log(`✓ ${msg}`);

const dupes = MCP_TOOLS.filter((t, i) => MCP_TOOLS.indexOf(t) !== i);
if (dupes.length) fail(`duplicate tools: ${dupes.join(", ")}`);

if (process.argv.includes("--live")) {
  await live();
} else {
  offline();
}
process.exit(failed ? 1 : 0);

function offline() {
  const repo = resolve(process.env.POSTHOG_REPO ?? "../posthog");
  const dir = `${repo}/services/mcp/schema`;
  let catalog;
  try {
    catalog = {
      ...JSON.parse(readFileSync(`${dir}/tool-definitions.json`, "utf8")),
      ...JSON.parse(readFileSync(`${dir}/generated-tool-definitions.json`, "utf8")),
    };
  } catch {
    console.error(`Could not read ${dir}. Set POSTHOG_REPO to a posthog checkout, or use --live.`);
    process.exit(2);
  }
  const needed = new Set();
  for (const name of MCP_TOOLS) {
    const def = catalog[name];
    if (!def) {
      fail(`unknown tool: ${name}`);
      continue;
    }
    if (def.feature_flag) fail(`${name} is behind feature flag ${def.feature_flag}; most users won't see it`);
    const ro = def.annotations?.readOnlyHint === true;
    if (!ro && !EXPECTED_WRITES.has(name)) fail(`${name} is not read-only; add it to EXPECTED_WRITES if intended`);
    for (const s of def.required_scopes ?? []) needed.add(s);
  }
  const requested = new Set(MCP_SCOPES);
  for (const s of needed) if (!requested.has(s)) fail(`scope ${s} is required by a tool but not requested`);
  for (const s of requested) if (!needed.has(s) && !OIDC_SCOPES.has(s)) fail(`scope ${s} is requested but no tool needs it`);
  if (!failed) ok(`${MCP_TOOLS.length} tools exist, none flag-gated, scopes match (${requested.size} requested)`);
}

async function live() {
  const key = process.env.POSTHOG_PERSONAL_API_KEY;
  if (!key) {
    console.error("Set POSTHOG_PERSONAL_API_KEY (create one with the MCP Server preset).");
    process.exit(2);
  }
  const url = new URL(process.env.MCP_URL ?? "https://mcp.posthog.com/mcp");
  url.searchParams.set("mode", "tools");
  url.searchParams.set("tools", MCP_TOOLS.join(","));
  url.searchParams.set("consumer", "superhuman-go-ci");
  let session;
  const rpc = async (body) => {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(session ? { "mcp-session-id": session } : {}),
      },
      body: JSON.stringify(body),
    });
    session ??= res.headers.get("mcp-session-id") ?? undefined;
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    const text = await res.text();
    if (!text) return undefined;
    // Streamable HTTP may answer as SSE; take the last data: line.
    const data = text.trim().startsWith("{")
      ? text
      : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).pop();
    return data ? JSON.parse(data) : undefined;
  };
  await rpc({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "superhuman-connector-check", version: "1" } },
  });
  await rpc({ jsonrpc: "2.0", method: "notifications/initialized" });
  const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
  const served = new Map((list?.result?.tools ?? []).map((t) => [t.name, t]));
  for (const name of MCP_TOOLS) {
    const tool = served.get(name);
    if (!tool) {
      fail(`not served: ${name}`);
      continue;
    }
    const ro = tool.annotations?.readOnlyHint === true;
    if (!ro && !EXPECTED_WRITES.has(name)) fail(`${name} served without readOnlyHint=true (Go will ask for confirmation)`);
  }
  const extra = [...served.keys()].filter((n) => !MCP_TOOLS.includes(n));
  if (extra.length) console.log(`  also served (always-available or server-added): ${extra.join(", ")}`);
  if (!failed) ok(`all ${MCP_TOOLS.length} tools served by ${url.origin}; ${served.size} total`);
}
