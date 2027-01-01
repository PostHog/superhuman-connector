/**
 * PostHog REST API helpers for the Docs building blocks (cards, sync tables, formulas, actions).
 *
 * MCP tools resolve the region server-side; REST calls must pick us.posthog.com or
 * eu.posthog.com themselves. We try US, then EU: a token is rejected by the region that didn't
 * issue it. A successful /api/projects/{id}/ is cached per connection for 5 minutes, so US users pay
 * nothing extra and EU users one rejected request per execution.
 */
import * as sdk from "@superhuman/plugins-sdk";

export type Host = "https://us.posthog.com" | "https://eu.posthog.com";
const HOSTS: Host[] = ["https://us.posthog.com", "https://eu.posthog.com"];

export interface Me {
  host: Host;
  projectId: number;
  projectName: string;
}

function isStatus(error: unknown, ...codes: number[]): boolean {
  return error instanceof sdk.StatusCodeError && codes.includes(error.statusCode);
}

export async function get(context: sdk.ExecutionContext, url: string, cacheTtlSecs = 0): Promise<any> {
  const response = await context.fetcher.fetch({ method: "GET", url, cacheTtlSecs });
  return response.body;
}

/** GET one entity, turning a 404 into an error the user can act on. */
export async function getEntity(
  context: sdk.ExecutionContext,
  url: string,
  what: string,
  cacheTtlSecs = 0,
): Promise<any> {
  try {
    return await get(context, url, cacheTtlSecs);
  } catch (error) {
    if (isStatus(error, 404)) {
      throw new sdk.UserVisibleError(`Couldn't find that ${what} in PostHog. It may have been deleted, or the link is from another project.`);
    }
    throw error;
  }
}

export async function send(
  context: sdk.ExecutionContext,
  method: "POST" | "PATCH",
  url: string,
  body: unknown,
): Promise<any> {
  const response = await context.fetcher.fetch({
    method,
    url,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response.body;
}

/**
 * The region that hosts `projectId` for this account. Every block takes an explicit project ID
 * (a required parameter, or the one in a pasted URL); there is no "current project" default.
 */
export async function resolveProject(context: sdk.ExecutionContext, projectId: number): Promise<Me> {
  if (!Number.isInteger(projectId) || projectId <= 0) {
    throw new sdk.UserVisibleError("Set a PostHog project ID: the number after /project/ in PostHog URLs.");
  }
  let lastError: unknown;
  for (const host of HOSTS) {
    try {
      const project = await get(context, `${host}/api/projects/${projectId}/`, 300);
      return { host, projectId, projectName: project?.name ?? "" };
    } catch (error) {
      // Only a 401 means "wrong region": the other region doesn't know this token. Give up
      // (and let the platform refresh the token) once every region has rejected it.
      if (isStatus(error, 403, 404)) {
        throw new sdk.UserVisibleError(`Project ${projectId} doesn't exist or your PostHog account can't access it.`);
      }
      if (!isStatus(error, 401)) {
        throw error;
      }
      lastError = error;
    }
  }
  throw lastError;
}

export interface ParsedUrl {
  host: Host;
  projectId: number;
  kind:
    | "insights"
    | "dashboard"
    | "feature_flags"
    | "experiments"
    | "replay"
    | "person"
    | "persons"
    | "surveys"
    | "cohorts"
    | "error_tracking"
    | "notebooks";
  id: string;
}

// The app moved some pages from snake_case to kebab-case paths; old links still work, so accept both.
const KIND_ALIASES: Record<string, ParsedUrl["kind"]> = {
  "feature-flags": "feature_flags",
  "error-tracking": "error_tracking",
};

// app.posthog.com is the legacy US host and still redirects there.
export const APP_URL_PATTERN =
  /^https:\/\/(us|eu|app)\.posthog\.com\/project\/(\d+)\/(insights|dashboard|feature_flags|feature-flags|experiments|replay|person|persons|surveys|cohorts|error_tracking|error-tracking|notebooks)\/([^/?#]+)/;

export function parseAppUrl(url: string): ParsedUrl | undefined {
  const match = APP_URL_PATTERN.exec(url.trim());
  if (!match) {
    return undefined;
  }
  const [, region, project, kind, id] = match;
  return {
    host: region === "eu" ? "https://eu.posthog.com" : "https://us.posthog.com",
    projectId: Number(project),
    kind: KIND_ALIASES[kind!] ?? (kind as ParsedUrl["kind"]),
    id: decodeURIComponent(id!),
  };
}

/** Resolves the account for a pasted PostHog URL, refusing links from the other region. */
export async function resolveForUrl(
  context: sdk.ExecutionContext,
  url: string,
  kind: ParsedUrl["kind"] | ParsedUrl["kind"][],
): Promise<{ me: Me; parsed: ParsedUrl }> {
  const kinds = Array.isArray(kind) ? kind : [kind];
  const parsed = parseAppUrl(url);
  if (!parsed || !kinds.includes(parsed.kind)) {
    throw new sdk.UserVisibleError(
      `That doesn't look like a PostHog ${kinds[0]!.replace("_", " ")} link. Put the link in quotes inside a formula.`,
    );
  }
  const me = await resolveProject(context, parsed.projectId);
  if (me.host !== parsed.host) {
    throw new sdk.UserVisibleError(
      `This link is from PostHog ${parsed.host === "https://eu.posthog.com" ? "EU" : "US"} Cloud, ` +
        `but your connected account is on the other region. Connect an account from that region.`,
    );
  }
  return { me, parsed };
}

export function appUrl(me: Me, path: string): string {
  return `${me.host}/project/${me.projectId}/${path}`;
}

/**
 * Follows DRF-style pagination. The host in `next` can differ from
 * the public one, so keep only the path and query,
 * and only when they stay inside this project's API.
 */
export function nextPage(body: any, me: Me): string | undefined {
  const next: unknown = body?.next;
  if (typeof next !== "string") {
    return undefined;
  }
  const match = /^https?:\/\/[^/]+(\/api\/projects\/(\d+)\/[^#]*)$/.exec(next);
  return match && Number(match[2]) === me.projectId ? `${me.host}${match[1]}` : undefined;
}

export function personName(person: any): string {
  const p = person?.properties ?? {};
  return p.name || [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email || person?.name || "Anonymous";
}

export function userName(user: any): string | undefined {
  if (!user) {
    return undefined;
  }
  return [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email;
}

export function formatDuration(seconds: number | undefined): string | undefined {
  if (seconds === undefined || seconds === null || Number.isNaN(seconds)) {
    return undefined;
  }
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${rest}s` : `${rest}s`;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Base64 for ASCII input; the pack runtime has no btoa/Buffer guarantee. */
export function base64Ascii(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 3) {
    const a = input.charCodeAt(i);
    const b = input.charCodeAt(i + 1);
    const c = input.charCodeAt(i + 2);
    const n = (a << 16) | ((b || 0) << 8) | (c || 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    out += Number.isNaN(b) ? "=" : B64[(n >> 6) & 63]!;
    out += Number.isNaN(c) ? "=" : B64[n & 63]!;
  }
  return out;
}

/** A sparkline of a series as an SVG data URI, for card images. */
export function sparkline(values: number[], color = "#1D4AFF"): string | undefined {
  const points = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (points.length < 2) {
    return undefined;
  }
  const width = 240;
  const height = 120;
  const pad = 10;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((v, i) => {
    const x = pad + (i * (width - 2 * pad)) / (points.length - 1);
    const y = height - pad - ((v - min) * (height - 2 * pad)) / span;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `M${xy[0]} L${xy.join(" L")} L${(width - pad).toFixed(1)},${height - pad} L${pad},${height - pad} Z`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" rx="12" fill="#F4F3EE"/>` +
    `<path d="${area}" fill="${color}" fill-opacity="0.12"/>` +
    `<path d="M${xy.join(" L")}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` +
    `</svg>`;
  return `data:image/svg+xml;base64,${base64Ascii(svg)}`;
}

/** 1234567 -> "1.2M", 12345 -> "12.3k", 1234.5 -> "1,234.5". */
export function formatNumber(value: number | undefined): string | undefined {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return undefined;
  }
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (abs >= 1e4) return `${(value / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
  const [int, frac] = (Math.round(value * 100) / 100).toString().split(".");
  return int!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac ? `.${frac}` : "");
}

/** 0.123 -> "12.3%", with a sign when asked: "+12.3%". */
export function formatPercent(fraction: number | undefined, signed = false): string | undefined {
  if (fraction === undefined || fraction === null || !Number.isFinite(fraction)) {
    return undefined;
  }
  const pct = Math.round(fraction * 1000) / 10;
  return `${signed && pct > 0 ? "+" : ""}${pct}%`;
}

const RELATIVE_UNITS: Record<string, string> = { h: "hour", d: "day", w: "week", m: "month", q: "quarter", y: "year" };

/** PostHog relative dates: "-30d" -> "Last 30 days", "mStart" -> "This month", "all" -> "All time". */
export function describeDateRange(dateFrom: unknown): string | undefined {
  if (typeof dateFrom !== "string") return undefined;
  if (dateFrom === "all") return "All time";
  if (dateFrom === "dStart") return "Today";
  if (dateFrom === "mStart") return "This month";
  if (dateFrom === "yStart") return "This year";
  const match = /^-(\d+)([hdwmqy])$/.exec(dateFrom);
  if (!match) return undefined;
  const count = Number(match[1]);
  const unit = RELATIVE_UNITS[match[2]!]!;
  return count === 1 ? `Last ${unit}` : `Last ${count} ${unit}s`;
}

/** Whole days between an ISO date and now, for "running for 12 days". */
export function daysSince(iso: string | undefined | null): number | undefined {
  if (!iso) return undefined;
  const then = Date.parse(iso);
  return Number.isNaN(then) ? undefined : Math.max(0, Math.floor((Date.now() - then) / 86_400_000));
}

/** "2026-11-18T23:24:12Z" -> "Nov 18, 2026" (UTC; the runtime has no reliable Intl). */
export function formatDate(iso: string | undefined | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** Joins the non-empty parts with " · ". */
export function dotJoin(...parts: (string | undefined | false | null)[]): string | undefined {
  const kept = parts.filter((p): p is string => Boolean(p));
  return kept.length ? kept.join(" · ") : undefined;
}

/** Truncates text to about `max` characters at a word boundary. */
export function excerpt(text: string | undefined | null, max = 280): string | undefined {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : max)}…`;
}

/** A small bar chart (largest first) as an SVG data URI, for insights shown as totals. */
export function bars(values: number[], color = "#2F80FA"): string | undefined {
  const points = values.filter((v) => typeof v === "number" && Number.isFinite(v) && v >= 0).slice(0, 8);
  if (points.length < 2) {
    return undefined;
  }
  const width = 240;
  const height = 120;
  const pad = 12;
  const gap = 6;
  const max = Math.max(...points) || 1;
  const barWidth = (width - 2 * pad - gap * (points.length - 1)) / points.length;
  const rects = points
    .map((v, i) => {
      const h = Math.max(2, ((height - 2 * pad) * v) / max);
      const x = pad + i * (barWidth + gap);
      return `<rect x="${x.toFixed(1)}" y="${(height - pad - h).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${color}"/>`;
    })
    .join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" rx="12" fill="#F4F3EE"/>${rects}</svg>`;
  return `data:image/svg+xml;base64,${base64Ascii(svg)}`;
}
