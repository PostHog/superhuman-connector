/**
 * Superhuman Docs building blocks, backed by PostHog's REST API:
 *
 *   Cards + column formats  paste a PostHog link (or pass an ID/key and a project) for insights,
 *                           dashboards, flags, experiments, recordings, people, surveys, cohorts,
 *                           error tracking issues and notebooks
 *   Sync tables             flags, experiments, dashboards, insights, surveys, cohorts
 *   Formula                 SQL(query, project) runs HogQL and returns a single number
 *   Actions                 create an annotation; turn a feature flag on or off
 *
 * Every card leads its subtitle with its type ("Feature flag", "Survey", ...) and shows a type
 * icon (insights show a sparkline instead), so cards are recognisable at a glance. The snippet is
 * a one-line summary in bold followed by the description.
 *
 * In Go, formulas and actions also become tools next to the MCP server's.
 */
import * as sdk from "@superhuman/plugins-sdk";
import { icon } from "./icons";
import {
  type Me,
  type ParsedUrl,
  appUrl,
  bars,
  daysSince,
  describeDateRange,
  dotJoin,
  excerpt,
  formatDate,
  formatDuration,
  formatNumber,
  formatPercent,
  get,
  getEntity,
  nextPage,
  personName,
  resolveForUrl,
  resolveProject,
  send,
  sparkline,
  userName,
} from "./posthog-api";

type Connector = ReturnType<typeof sdk.newConnector>;

// --- Parameters ------------------------------------------------------------------------------

const PROJECT_DESCRIPTION =
  "PostHog project ID: the number after /project/ in PostHog URLs, such as 2 in us.posthog.com/project/2/insights.";

const projectParam = sdk.makeParameter({
  type: sdk.ParameterType.Number,
  name: "project",
  description: PROJECT_DESCRIPTION,
});

// Column formats only pass the cell value, so formulas behind them keep the project optional and
// ask for it only when the value doesn't carry one (a pasted URL does).
const optionalProjectParam = sdk.makeParameter({
  type: sdk.ParameterType.Number,
  name: "project",
  description: `${PROJECT_DESCRIPTION} Needed for an ID, key or email; a PostHog link carries its own.`,
  optional: true,
});

const lookupParam = (name: string, description: string) =>
  sdk.makeParameter({ type: sdk.ParameterType.String, name, description });

// --- Shared schema pieces --------------------------------------------------------------------

/** Every card shows its type first in the subtitle, without a "Type:" label. */
const TYPE_SUBTITLE = { property: "type", label: "" } as const;

const typeProperty = { type: sdk.ValueType.String, description: "What this is: Insight, Feature flag, Survey, ..." } as const;
const iconProperty = { type: sdk.ValueType.String, codaType: sdk.ValueHintType.ImageReference } as const;
const summaryProperty = {
  type: sdk.ValueType.String,
  codaType: sdk.ValueHintType.Markdown,
  description: "A one-line summary followed by the description.",
} as const;
const urlProperty = { type: sdk.ValueType.String, codaType: sdk.ValueHintType.Url } as const;
const dateTimeProperty = { type: sdk.ValueType.String, codaType: sdk.ValueHintType.DateTime } as const;
const tagsProperty = { type: sdk.ValueType.Array, items: { type: sdk.ValueType.String } } as const;

// Docs collapses card snippets past about three lines behind "See more", and a pack can't turn
// that off. Keep the snippet to the bold headline plus about two lines; the full description
// stays in each card's `description` property.
const SNIPPET_DESCRIPTION_CHARS = 80;

function summary(headline: string | undefined, description?: string | null): string | undefined {
  const parts = [headline ? `**${headline}**` : undefined, excerpt(description, SNIPPET_DESCRIPTION_CHARS)].filter(Boolean);
  return parts.length ? parts.join("  \n") : undefined;
}

// --- Schemas ---------------------------------------------------------------------------------

const InsightSchema = sdk.makeObjectSchema({
  properties: {
    name: { type: sdk.ValueType.String, required: true },
    shortId: { type: sdk.ValueType.String, required: true, description: "The insight's short ID from its URL." },
    type: typeProperty,
    kind: { type: sdk.ValueType.String, description: "Trends, Funnel, Retention, SQL, ..." },
    latest: { type: sdk.ValueType.Number, description: "Latest value of the first series, or the funnel conversion." },
    latestLabel: { type: sdk.ValueType.String, description: "The latest value, formatted." },
    change: {
      type: sdk.ValueType.Number,
      codaType: sdk.ValueHintType.Percent,
      description: "Change of the latest value against the previous interval.",
    },
    changeLabel: { type: sdk.ValueType.String, description: "The change, formatted, such as +12% vs previous day." },
    dateRange: { type: sdk.ValueType.String, description: "Such as Last 30 days." },
    description: { type: sdk.ValueType.String, codaType: sdk.ValueHintType.Markdown },
    summary: summaryProperty,
    chart: { type: sdk.ValueType.String, codaType: sdk.ValueHintType.ImageReference },
    tags: tagsProperty,
    createdBy: { type: sdk.ValueType.String },
    lastModified: dateTimeProperty,
    lastRefresh: dateTimeProperty,
    url: urlProperty,
  },
  displayProperty: "name",
  idProperty: "shortId",
  titleProperty: "name",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "latestLabel", label: "" }, { property: "changeLabel", label: "" }],
  snippetProperty: "summary",
  imageProperty: "chart",
  featuredProperties: ["kind", "latest", "change", "dateRange", "url"],
  index: { properties: ["description"], contextProperties: ["name", "kind"] },
});

const DashboardSchema = sdk.makeObjectSchema({
  properties: {
    name: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.Number, required: true },
    type: typeProperty,
    insights: { type: sdk.ValueType.Number, description: "Number of insight tiles." },
    pinned: { type: sdk.ValueType.Boolean },
    description: { type: sdk.ValueType.String, codaType: sdk.ValueHintType.Markdown },
    summary: summaryProperty,
    icon: iconProperty,
    tags: tagsProperty,
    createdBy: { type: sdk.ValueType.String },
    lastAccessed: dateTimeProperty,
    url: urlProperty,
  },
  displayProperty: "name",
  idProperty: "id",
  titleProperty: "name",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "insights", label: `${sdk.PropertyLabelValueTemplate} insights` }],
  snippetProperty: "summary",
  imageProperty: "icon",
  featuredProperties: ["description", "insights", "pinned", "url"],
  index: { properties: ["description"], contextProperties: ["name"] },
});

const FeatureFlagSchema = sdk.makeObjectSchema({
  properties: {
    key: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.Number, required: true },
    type: typeProperty,
    status: { type: sdk.ValueType.String, description: "Enabled or Disabled." },
    active: { type: sdk.ValueType.Boolean },
    rollout: {
      type: sdk.ValueType.Number,
      codaType: sdk.ValueHintType.Percent,
      description: "Rollout of the first release condition, when it has one.",
    },
    rolloutLabel: { type: sdk.ValueType.String, description: "Such as 50% of users." },
    conditions: { type: sdk.ValueType.Number, description: "Number of release conditions." },
    variants: {
      type: sdk.ValueType.Array,
      items: { type: sdk.ValueType.String },
      description: "Variant keys of a multivariate flag.",
    },
    description: { type: sdk.ValueType.String },
    summary: summaryProperty,
    icon: iconProperty,
    tags: tagsProperty,
    createdBy: { type: sdk.ValueType.String },
    createdAt: dateTimeProperty,
    url: urlProperty,
  },
  displayProperty: "key",
  idProperty: "id",
  titleProperty: "key",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "status", label: "" }, { property: "rolloutLabel", label: "" }],
  snippetProperty: "summary",
  imageProperty: "icon",
  featuredProperties: ["status", "rollout", "description", "url"],
});

const ExperimentSchema = sdk.makeObjectSchema({
  properties: {
    name: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.Number, required: true },
    type: typeProperty,
    status: { type: sdk.ValueType.String, description: "Draft, Running, Complete or Archived." },
    flagKey: { type: sdk.ValueType.String },
    variants: { type: sdk.ValueType.Array, items: { type: sdk.ValueType.String } },
    startDate: dateTimeProperty,
    endDate: dateTimeProperty,
    description: { type: sdk.ValueType.String, codaType: sdk.ValueHintType.Markdown },
    summary: summaryProperty,
    icon: iconProperty,
    createdBy: { type: sdk.ValueType.String },
    url: urlProperty,
  },
  displayProperty: "name",
  idProperty: "id",
  titleProperty: "name",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "status", label: "" }, { property: "flagKey", label: "Flag: " }],
  snippetProperty: "summary",
  imageProperty: "icon",
  featuredProperties: ["status", "flagKey", "startDate", "endDate", "url"],
  index: { properties: ["description"], contextProperties: ["name", "status"] },
});

const RecordingSchema = sdk.makeObjectSchema({
  properties: {
    title: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.String, required: true },
    type: typeProperty,
    person: { type: sdk.ValueType.String },
    duration: { type: sdk.ValueType.String },
    startTime: dateTimeProperty,
    startUrl: urlProperty,
    clicks: { type: sdk.ValueType.Number },
    consoleErrors: { type: sdk.ValueType.Number },
    summary: summaryProperty,
    icon: iconProperty,
    url: urlProperty,
  },
  displayProperty: "title",
  idProperty: "id",
  titleProperty: "title",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "duration", label: "" }, { property: "startTime", label: "" }],
  snippetProperty: "summary",
  imageProperty: "icon",
});

const PersonSchema = sdk.makeObjectSchema({
  properties: {
    name: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.String, required: true },
    type: typeProperty,
    email: { type: sdk.ValueType.String, codaType: sdk.ValueHintType.Email },
    distinctId: { type: sdk.ValueType.String },
    firstSeen: dateTimeProperty,
    lastSeen: dateTimeProperty,
    lastSeenLabel: { type: sdk.ValueType.String },
    summary: summaryProperty,
    icon: iconProperty,
    url: urlProperty,
  },
  displayProperty: "name",
  idProperty: "id",
  titleProperty: "name",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "email", label: "" }, { property: "lastSeenLabel", label: "" }],
  snippetProperty: "summary",
  imageProperty: "icon",
});

const SurveySchema = sdk.makeObjectSchema({
  properties: {
    name: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.String, required: true },
    type: typeProperty,
    status: { type: sdk.ValueType.String, description: "Draft, Running, Complete or Archived." },
    responses: { type: sdk.ValueType.Number, description: "Responses submitted (card only)." },
    responseRate: { type: sdk.ValueType.Number, codaType: sdk.ValueHintType.Percent, description: "Card only." },
    questions: { type: sdk.ValueType.Array, items: { type: sdk.ValueType.String } },
    startDate: dateTimeProperty,
    endDate: dateTimeProperty,
    description: { type: sdk.ValueType.String, codaType: sdk.ValueHintType.Markdown },
    summary: summaryProperty,
    icon: iconProperty,
    createdBy: { type: sdk.ValueType.String },
    url: urlProperty,
  },
  displayProperty: "name",
  idProperty: "id",
  titleProperty: "name",
  linkProperty: "url",
  subtitleProperties: [
    TYPE_SUBTITLE,
    { property: "status", label: "" },
    { property: "responses", label: `${sdk.PropertyLabelValueTemplate} responses` },
  ],
  snippetProperty: "summary",
  imageProperty: "icon",
  featuredProperties: ["status", "startDate", "endDate", "url"],
  index: { properties: ["description"], contextProperties: ["name", "status"] },
});

const CohortSchema = sdk.makeObjectSchema({
  properties: {
    name: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.Number, required: true },
    type: typeProperty,
    people: { type: sdk.ValueType.Number, description: "People in the cohort at its last calculation." },
    kind: { type: sdk.ValueType.String, description: "Dynamic or Static." },
    lastCalculated: dateTimeProperty,
    description: { type: sdk.ValueType.String, codaType: sdk.ValueHintType.Markdown },
    summary: summaryProperty,
    icon: iconProperty,
    createdBy: { type: sdk.ValueType.String },
    url: urlProperty,
  },
  displayProperty: "name",
  idProperty: "id",
  titleProperty: "name",
  linkProperty: "url",
  subtitleProperties: [
    TYPE_SUBTITLE,
    { property: "people", label: `${sdk.PropertyLabelValueTemplate} people` },
    { property: "kind", label: "" },
  ],
  snippetProperty: "summary",
  imageProperty: "icon",
  featuredProperties: ["people", "kind", "lastCalculated", "url"],
  index: { properties: ["description"], contextProperties: ["name"] },
});

const ErrorIssueSchema = sdk.makeObjectSchema({
  properties: {
    name: { type: sdk.ValueType.String, required: true },
    id: { type: sdk.ValueType.String, required: true },
    type: typeProperty,
    status: { type: sdk.ValueType.String, description: "Active, Resolved, Suppressed, ..." },
    firstSeen: dateTimeProperty,
    description: { type: sdk.ValueType.String, description: "The exception message." },
    summary: summaryProperty,
    icon: iconProperty,
    url: urlProperty,
  },
  displayProperty: "name",
  idProperty: "id",
  titleProperty: "name",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "status", label: "" }],
  snippetProperty: "summary",
  imageProperty: "icon",
});

const NotebookSchema = sdk.makeObjectSchema({
  properties: {
    title: { type: sdk.ValueType.String, required: true },
    shortId: { type: sdk.ValueType.String, required: true },
    type: typeProperty,
    lastModified: dateTimeProperty,
    lastModifiedBy: { type: sdk.ValueType.String },
    summary: summaryProperty,
    icon: iconProperty,
    url: urlProperty,
  },
  displayProperty: "title",
  idProperty: "shortId",
  titleProperty: "title",
  linkProperty: "url",
  subtitleProperties: [TYPE_SUBTITLE, { property: "lastModifiedBy", label: "Edited by " }],
  snippetProperty: "summary",
  imageProperty: "icon",
});

// --- Mappers ---------------------------------------------------------------------------------

const QUERY_KIND_LABELS: Record<string, string> = {
  TrendsQuery: "Trends",
  FunnelsQuery: "Funnel",
  RetentionQuery: "Retention",
  PathsQuery: "Paths",
  StickinessQuery: "Stickiness",
  LifecycleQuery: "Lifecycle",
  HogQLQuery: "SQL",
  WebOverviewQuery: "Web analytics",
};

function insightSource(insight: any): any {
  return insight?.query?.source ?? insight?.query;
}

interface InsightNumbers {
  latest?: number;
  change?: number;
  series?: number[];
  isRate?: boolean;
  /** Set for insights shown as totals (bar value, pie, number): one total per series. */
  totals?: { label: string; value: number }[];
}

/** Latest value, change vs the previous point, and the series, for trends and funnels. */
function insightNumbers(insight: any): InsightNumbers {
  const result = insight?.result;
  if (!Array.isArray(result) || result.length === 0) {
    return {};
  }
  const first = result[0];
  // Displays that show totals (ActionsBarValue, ActionsPie, BoldNumber, ...) return one
  // aggregated_value per series and an empty `data` array.
  const aggregated = result.filter((r: any) => typeof r?.aggregated_value === "number");
  if (aggregated.length > 0 && !(Array.isArray(first?.data) && first.data.length > 0)) {
    const totals = aggregated
      .map((r: any) => ({ label: String(r.breakdown_value ?? r.label ?? ""), value: r.aggregated_value as number }))
      .sort((a: { value: number }, b: { value: number }) => b.value - a.value);
    return { latest: totals.reduce((sum: number, t: { value: number }) => sum + t.value, 0), totals };
  }
  if (Array.isArray(first?.data) && first.data.length > 0) {
    const series: number[] = first.data;
    const latest = series[series.length - 1];
    const previous = series[series.length - 2];
    const change = previous ? (latest! - previous) / previous : undefined;
    return { latest, change, series };
  }
  if (typeof first?.aggregated_value === "number") {
    return { latest: first.aggregated_value };
  }
  // Funnel without breakdown: steps with counts.
  if (typeof first?.count === "number" && typeof result[result.length - 1]?.count === "number") {
    const top = first.count;
    return top ? { latest: result[result.length - 1].count / top, isRate: true } : {};
  }
  return {};
}

function toInsight(insight: any, me: Me) {
  const source = insightSource(insight);
  const kind: string | undefined = QUERY_KIND_LABELS[source?.kind] ?? source?.kind;
  const { latest, change, series, isRate, totals } = insightNumbers(insight);
  const latestLabel = isRate
    ? latest !== undefined
      ? `${formatPercent(latest)} conversion`
      : undefined
    : totals
      ? `${formatNumber(latest)} total`
      : formatNumber(latest);
  const top = totals && totals.length > 1 ? totals[0] : undefined;
  const interval = typeof source?.interval === "string" ? source.interval : undefined;
  const changeLabel = change !== undefined ? `${formatPercent(change, true)} vs previous ${interval ?? "point"}` : undefined;
  const dateRange = describeDateRange(source?.dateRange?.date_from);
  const breakdown = source?.breakdownFilter?.breakdown ?? source?.breakdownFilter?.breakdowns?.[0]?.property;
  return {
    name: insight.name || insight.derived_name || "Untitled insight",
    shortId: insight.short_id,
    type: kind ? `${kind} insight` : "Insight",
    kind,
    latest,
    latestLabel,
    change,
    changeLabel,
    dateRange,
    description: insight.description || undefined,
    summary: summary(
      dotJoin(
        latestLabel && (totals ? latestLabel : `Latest ${latestLabel}`),
        top && `top: ${top.label} (${formatNumber(top.value)})`,
        changeLabel,
        dateRange,
        typeof breakdown === "string" && `by ${breakdown}`,
      ),
      insight.description,
    ),
    chart: (series && sparkline(series)) || (totals && bars(totals.map((t) => t.value))) || icon("insight"),
    tags: insight.tags ?? [],
    createdBy: userName(insight.created_by),
    lastModified: insight.last_modified_at,
    lastRefresh: insight.last_refresh,
    url: appUrl(me, `insights/${insight.short_id}`),
  };
}

function plural(count: number, noun: string): string {
  return `${formatNumber(count)} ${noun}${count === 1 ? "" : "s"}`;
}

function toDashboard(dashboard: any, me: Me) {
  const hasTiles = Array.isArray(dashboard.tiles);
  const tiles: any[] = hasTiles ? dashboard.tiles : [];
  const insights = tiles.filter((t) => t?.insight).length;
  const texts = tiles.filter((t) => t?.text).length;
  const author = userName(dashboard.created_by);
  return {
    name: dashboard.name || "Untitled dashboard",
    id: dashboard.id,
    type: "Dashboard",
    insights: hasTiles ? insights : undefined,
    pinned: Boolean(dashboard.pinned),
    description: dashboard.description || undefined,
    summary: summary(
      dotJoin(
        hasTiles && plural(insights, "insight"),
        texts > 0 && plural(texts, "text tile"),
        dashboard.pinned && "Pinned",
        author && `by ${author}`,
      ),
      dashboard.description,
    ),
    icon: icon("dashboard"),
    tags: dashboard.tags ?? [],
    createdBy: author,
    lastAccessed: dashboard.last_accessed_at,
    url: appUrl(me, `dashboard/${dashboard.id}`),
  };
}

function toFeatureFlag(flag: any, me: Me) {
  const groups: any[] = Array.isArray(flag?.filters?.groups) ? flag.filters.groups : [];
  const variants: string[] = (flag?.filters?.multivariate?.variants ?? []).map((v: any) => v?.key).filter(Boolean);
  const first = groups[0];
  const rollout = typeof first?.rollout_percentage === "number" ? first.rollout_percentage / 100 : undefined;
  const targeted = Array.isArray(first?.properties) && first.properties.length > 0;
  const rolloutLabel =
    rollout === undefined ? undefined : `${formatPercent(rollout)} of ${targeted ? "matching users" : "users"}`;
  return {
    key: flag.key,
    id: flag.id,
    type: "Feature flag",
    status: flag.active ? "Enabled" : "Disabled",
    active: Boolean(flag.active),
    rollout,
    rolloutLabel,
    conditions: groups.length,
    variants,
    description: flag.name || undefined,
    summary: summary(
      dotJoin(
        flag.active ? (rolloutLabel ? `Enabled for ${rolloutLabel}` : "Enabled") : "Disabled",
        groups.length > 1 && `${groups.length} release conditions`,
        variants.length > 0 && `Multivariate: ${variants.join(", ")}`,
      ),
      flag.name,
    ),
    icon: icon("flag"),
    tags: flag.tags ?? [],
    createdBy: userName(flag.created_by),
    createdAt: flag.created_at,
    url: appUrl(me, `feature-flags/${flag.id}`),
  };
}

function lifecycleStatus(entity: any): string {
  if (entity.archived) return "Archived";
  if (!entity.start_date) return "Draft";
  if (!entity.end_date) return "Running";
  return "Complete";
}

/** "running for 12 days" or "ran 14 days". */
function runLength(entity: any): string | undefined {
  const sinceStart = daysSince(entity.start_date);
  if (sinceStart === undefined) return undefined;
  if (entity.end_date) {
    const ran = sinceStart - (daysSince(entity.end_date) ?? 0);
    return `ran ${plural(ran, "day")}`;
  }
  return `running for ${plural(sinceStart, "day")}`;
}

function lifecycleHeadline(entity: any, status: string): string {
  const length = runLength(entity);
  return status === "Draft" || !length ? status : `${status}, ${length}`;
}

function toExperiment(experiment: any, me: Me) {
  const status = lifecycleStatus(experiment);
  const variants: string[] = (experiment?.parameters?.feature_flag_variants ?? []).map((v: any) => v?.key).filter(Boolean);
  return {
    name: experiment.name || "Untitled experiment",
    id: experiment.id,
    type: "Experiment",
    status,
    flagKey: experiment.feature_flag_key,
    variants,
    startDate: experiment.start_date ?? undefined,
    endDate: experiment.end_date ?? undefined,
    description: experiment.description || undefined,
    summary: summary(
      dotJoin(lifecycleHeadline(experiment, status), variants.length > 0 && `Variants: ${variants.join(", ")}`),
      experiment.description,
    ),
    icon: icon("experiment"),
    createdBy: userName(experiment.created_by),
    url: appUrl(me, `experiments/${experiment.id}`),
  };
}

const NOTABLE_PERSON_PROPERTIES: [string, string][] = [
  ["plan", "Plan"],
  ["company", "Company"],
  ["company_name", "Company"],
  ["role", "Role"],
  ["$geoip_city_name", "City"],
  ["$geoip_country_name", "Country"],
  ["$geoip_country_code", "Country"],
  ["$initial_referring_domain", "First referrer"],
  ["$os", "OS"],
  ["$browser", "Browser"],
];

function toPerson(person: any, me: Me) {
  const props = person?.properties ?? {};
  const distinctId = person?.distinct_ids?.[0];
  const seen = new Set<string>();
  const facts = NOTABLE_PERSON_PROPERTIES.filter(([key, label]) => {
    if (props[key] === undefined || props[key] === null || props[key] === "" || seen.has(label)) return false;
    seen.add(label);
    return true;
  }).map(([key, label]) => `${label}: ${String(props[key])}`);
  const lastSeenDays = daysSince(person.last_seen_at);
  const lastSeenLabel =
    lastSeenDays === undefined ? undefined : lastSeenDays === 0 ? "Seen today" : `Seen ${plural(lastSeenDays, "day")} ago`;
  const firstSeen = formatDate(person.created_at);
  return {
    name: personName(person),
    id: person.uuid ?? person.id,
    type: "Person",
    email: props.email,
    distinctId,
    firstSeen: person.created_at,
    lastSeen: person.last_seen_at ?? undefined,
    lastSeenLabel,
    summary: summary(dotJoin(lastSeenLabel, firstSeen && `first seen ${firstSeen}`), facts.join(" · ")),
    icon: icon("person"),
    url: distinctId ? appUrl(me, `person/${encodeURIComponent(distinctId)}`) : undefined,
  };
}

function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\?.*$/, "");
}

function toRecording(recording: any, me: Me) {
  const who = recording.person ? personName(recording.person) : recording.distinct_id;
  const duration = formatDuration(recording.recording_duration);
  const active = formatDuration(recording.active_seconds);
  return {
    title: `${who ?? "Anonymous user"}${recording.start_url ? ` on ${shortUrl(recording.start_url)}` : ""}`,
    id: recording.id,
    type: "Session recording",
    person: who,
    duration,
    startTime: recording.start_time,
    startUrl: recording.start_url,
    clicks: recording.click_count,
    consoleErrors: recording.console_error_count,
    summary: summary(
      dotJoin(
        duration && `${duration} long${active ? `, ${active} active` : ""}`,
        typeof recording.click_count === "number" && plural(recording.click_count, "click"),
        recording.console_error_count > 0 && plural(recording.console_error_count, "console error"),
      ),
      recording.start_url ? `Started on ${recording.start_url}` : undefined,
    ),
    icon: icon("recording"),
    url: appUrl(me, `replay/${recording.id}`),
  };
}

function toSurvey(survey: any, me: Me, stats?: any) {
  const status = lifecycleStatus(survey);
  const questions: string[] = (survey.questions ?? []).map((q: any) => q?.question).filter(Boolean);
  const sent = stats?.stats?.["survey sent"]?.total_count;
  const responses: number | undefined = typeof sent === "number" ? sent : undefined;
  const rate: number | undefined =
    typeof stats?.rates?.response_rate === "number" ? stats.rates.response_rate / 100 : undefined;
  return {
    name: survey.name || "Untitled survey",
    id: survey.id,
    type: "Survey",
    status,
    responses,
    responseRate: rate,
    questions,
    startDate: survey.start_date ?? undefined,
    endDate: survey.end_date ?? undefined,
    description: survey.description || undefined,
    summary: summary(
      dotJoin(
        lifecycleHeadline(survey, status),
        responses !== undefined && plural(responses, "response"),
        rate !== undefined && `${formatPercent(rate)} response rate`,
        questions.length > 0 && plural(questions.length, "question"),
      ),
      survey.description || (questions[0] ? `“${questions[0]}”` : undefined),
    ),
    icon: icon("survey"),
    createdBy: userName(survey.created_by),
    url: appUrl(me, `surveys/${survey.id}`),
  };
}

function toCohort(cohort: any, me: Me) {
  const kind = cohort.is_static ? "Static" : "Dynamic";
  const calculated = formatDate(cohort.last_calculation);
  return {
    name: cohort.name || "Untitled cohort",
    id: cohort.id,
    type: "Cohort",
    people: typeof cohort.count === "number" ? cohort.count : undefined,
    kind,
    lastCalculated: cohort.last_calculation ?? undefined,
    description: cohort.description || undefined,
    summary: summary(
      dotJoin(
        typeof cohort.count === "number" && plural(cohort.count, "person").replace(/persons$/, "people"),
        `${kind} cohort`,
        cohort.is_calculating && "Recalculating",
        calculated && `calculated ${calculated}`,
      ),
      cohort.description,
    ),
    icon: icon("cohort"),
    createdBy: userName(cohort.created_by),
    url: appUrl(me, `cohorts/${cohort.id}`),
  };
}

function capitalize(value: unknown): string | undefined {
  return typeof value === "string" && value ? value[0]!.toUpperCase() + value.slice(1) : undefined;
}

function toErrorIssue(issue: any, me: Me) {
  const status = capitalize(issue.status);
  const firstSeen = formatDate(issue.first_seen);
  return {
    name: issue.name || "Unnamed error",
    id: issue.id,
    type: "Error tracking issue",
    status,
    firstSeen: issue.first_seen ?? undefined,
    description: issue.description || undefined,
    summary: summary(dotJoin(status, firstSeen && `first seen ${firstSeen}`), issue.description),
    icon: icon("error"),
    url: appUrl(me, `error-tracking/${issue.id}`),
  };
}

function toNotebook(notebook: any, me: Me) {
  return {
    title: notebook.title || "Untitled notebook",
    shortId: notebook.short_id,
    type: "Notebook",
    lastModified: notebook.last_modified_at,
    lastModifiedBy: userName(notebook.last_modified_by) ?? userName(notebook.created_by),
    summary: excerpt(notebook.text_content, SNIPPET_DESCRIPTION_CHARS + 60),
    icon: icon("notebook"),
    url: appUrl(me, `notebooks/${notebook.short_id}`),
  };
}

// --- Lookups ---------------------------------------------------------------------------------

/**
 * A card's first argument is a PostHog link, or an ID or key. A link names its own project; a bare
 * ID or key needs the `project` argument.
 */
async function locate(
  context: sdk.ExecutionContext,
  value: string,
  project: number | undefined,
  kinds: ParsedUrl["kind"] | ParsedUrl["kind"][],
  what: string,
): Promise<{ me: Me; id: string; kind?: ParsedUrl["kind"] }> {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new sdk.UserVisibleError(`Enter a PostHog ${what} link, ID or key.`);
  }
  if (/^https?:\/\//.test(trimmed)) {
    const { me, parsed } = await resolveForUrl(context, trimmed, kinds);
    return { me, id: parsed.id, kind: parsed.kind };
  }
  if (project === undefined) {
    throw new sdk.UserVisibleError(
      `To look up a ${what} by ID or key, add the project ID as the last argument, or paste the ${what}'s PostHog link instead.`,
    );
  }
  return { me: await resolveProject(context, project), id: trimmed };
}

/** A feature flag by numeric ID or by key. */
async function findFlag(context: sdk.ExecutionContext, me: Me, idOrKey: string): Promise<any> {
  if (/^\d+$/.test(idOrKey)) {
    return getEntity(context, `${me.host}/api/projects/${me.projectId}/feature_flags/${idOrKey}/`, "feature flag", 60);
  }
  const body = await get(
    context,
    sdk.withQueryParams(`${me.host}/api/projects/${me.projectId}/feature_flags/`, { search: idOrKey, limit: 100 }),
    60,
  );
  const flag = (body?.results ?? []).find((f: any) => f.key === idOrKey);
  if (!flag) {
    throw new sdk.UserVisibleError(`No feature flag with key "${idOrKey}" in project ${me.projectId}.`);
  }
  return flag;
}

const entity = (path: string, what: string, ttl: number) => (context: sdk.ExecutionContext, me: Me, id: string) =>
  getEntity(context, `${me.host}/api/projects/${me.projectId}/${path}/${encodeURIComponent(id)}/`, what, ttl);

function linkMatcher(paths: string[]): RegExp {
  return new RegExp(`^https://(us|eu|app)\\.posthog\\.com/project/\\d+/(${paths.join("|")})/[^/?#]+`);
}

// --- Registration ----------------------------------------------------------------------------

export function registerDocsBlocks(connector: Connector): void {
  registerCards(connector);
  registerPerson(connector);
  registerSyncTables(connector);
  registerSqlFormula(connector);
  registerActions(connector);
}

interface CardSpec {
  name: string;
  formatName: string;
  kinds: ParsedUrl["kind"][];
  /** Path segments a link can use (old and new spellings). */
  linkPaths: string[];
  what: string;
  description: string;
  paramName: string;
  paramDescription: string;
  instructions: string;
  schema: any;
  cacheTtlSecs: number;
  load: (context: sdk.ExecutionContext, me: Me, id: string) => Promise<any>;
}

const CARDS: CardSpec[] = [
  {
    name: "Insight",
    formatName: "Insight",
    kinds: ["insights"],
    linkPaths: ["insights"],
    what: "insight",
    description: "Show a PostHog insight: latest value, change, date range and a sparkline.",
    paramName: "insight",
    paramDescription: "The insight's PostHog link, its short ID (as in /insights/AbCd1234) or its numeric ID.",
    instructions: "Paste PostHog insight links to see their latest value and trend.",
    schema: InsightSchema,
    cacheTtlSecs: 300,
    load: async (context, me, id) => {
      if (/^\d+$/.test(id)) {
        const insight = await getEntity(
          context,
          sdk.withQueryParams(`${me.host}/api/projects/${me.projectId}/insights/${id}/`, { refresh: "blocking" }),
          "insight",
          300,
        );
        return toInsight(insight, me);
      }
      const body = await get(
        context,
        sdk.withQueryParams(`${me.host}/api/projects/${me.projectId}/insights/`, { short_id: id, refresh: "blocking" }),
        300,
      );
      const insight = body?.results?.[0];
      if (!insight) {
        throw new sdk.UserVisibleError(`Couldn't find insight ${id} in project ${me.projectId}. It may have been deleted.`);
      }
      return toInsight(insight, me);
    },
  },
  {
    name: "Dashboard",
    formatName: "Dashboard",
    kinds: ["dashboard"],
    linkPaths: ["dashboard"],
    what: "dashboard",
    description: "Show a PostHog dashboard: how many insights it has and who made it.",
    paramName: "dashboard",
    paramDescription: "The dashboard's PostHog link or numeric ID.",
    instructions: "Paste PostHog dashboard links.",
    schema: DashboardSchema,
    cacheTtlSecs: 300,
    load: async (context, me, id) => toDashboard(await entity("dashboards", "dashboard", 300)(context, me, id), me),
  },
  {
    name: "FeatureFlag",
    formatName: "Feature Flag",
    kinds: ["feature_flags"],
    linkPaths: ["feature_flags", "feature-flags"],
    what: "feature flag",
    description: "Show a PostHog feature flag: whether it's enabled, its rollout and variants.",
    paramName: "flag",
    paramDescription: "The flag's PostHog link, numeric ID or key (such as new-onboarding).",
    instructions: "Paste PostHog feature flag links to see whether they're on.",
    schema: FeatureFlagSchema,
    cacheTtlSecs: 60,
    load: async (context, me, id) => toFeatureFlag(await findFlag(context, me, id), me),
  },
  {
    name: "Experiment",
    formatName: "Experiment",
    kinds: ["experiments"],
    linkPaths: ["experiments"],
    what: "experiment",
    description: "Show a PostHog experiment: status, how long it has run, flag and variants.",
    paramName: "experiment",
    paramDescription: "The experiment's PostHog link or numeric ID.",
    instructions: "Paste PostHog experiment links to track their status.",
    schema: ExperimentSchema,
    cacheTtlSecs: 300,
    load: async (context, me, id) => toExperiment(await entity("experiments", "experiment", 300)(context, me, id), me),
  },
  {
    name: "Recording",
    formatName: "Recording",
    kinds: ["replay"],
    linkPaths: ["replay"],
    what: "recording",
    description: "Show a PostHog session recording: who, where, how long, and errors.",
    paramName: "recording",
    paramDescription: "The recording's PostHog link or session ID.",
    instructions: "Paste PostHog session replay links.",
    schema: RecordingSchema,
    cacheTtlSecs: 3600,
    load: async (context, me, id) =>
      toRecording(await entity("session_recordings", "recording", 3600)(context, me, id), me),
  },
  {
    name: "Survey",
    formatName: "Survey",
    kinds: ["surveys"],
    linkPaths: ["surveys"],
    what: "survey",
    description: "Show a PostHog survey: status, responses and response rate.",
    paramName: "survey",
    paramDescription: "The survey's PostHog link or ID.",
    instructions: "Paste PostHog survey links to see how they're doing.",
    schema: SurveySchema,
    cacheTtlSecs: 300,
    load: async (context, me, id) => {
      const base = `${me.host}/api/projects/${me.projectId}/surveys/${encodeURIComponent(id)}`;
      const [survey, stats] = await Promise.all([
        getEntity(context, `${base}/`, "survey", 300),
        // Stats are a nice-to-have: a card without them is better than an error.
        get(context, `${base}/stats/`, 300).catch(() => undefined),
      ]);
      return toSurvey(survey, me, stats);
    },
  },
  {
    name: "Cohort",
    formatName: "Cohort",
    kinds: ["cohorts"],
    linkPaths: ["cohorts"],
    what: "cohort",
    description: "Show a PostHog cohort: how many people are in it.",
    paramName: "cohort",
    paramDescription: "The cohort's PostHog link or numeric ID.",
    instructions: "Paste PostHog cohort links.",
    schema: CohortSchema,
    cacheTtlSecs: 300,
    load: async (context, me, id) => toCohort(await entity("cohorts", "cohort", 300)(context, me, id), me),
  },
  {
    name: "ErrorIssue",
    formatName: "Error Issue",
    kinds: ["error_tracking"],
    linkPaths: ["error_tracking", "error-tracking"],
    what: "error tracking issue",
    description: "Show a PostHog error tracking issue: the exception, its status and when it started.",
    paramName: "issue",
    paramDescription: "The issue's PostHog link or ID.",
    instructions: "Paste PostHog error tracking issue links.",
    schema: ErrorIssueSchema,
    cacheTtlSecs: 300,
    load: async (context, me, id) =>
      toErrorIssue(await entity("error_tracking/issues", "error tracking issue", 300)(context, me, id), me),
  },
  {
    name: "Notebook",
    formatName: "Notebook",
    kinds: ["notebooks"],
    linkPaths: ["notebooks"],
    what: "notebook",
    description: "Show a PostHog notebook: its title, who edited it last, and how it starts.",
    paramName: "notebook",
    paramDescription: "The notebook's PostHog link or short ID.",
    instructions: "Paste PostHog notebook links.",
    schema: NotebookSchema,
    cacheTtlSecs: 300,
    load: async (context, me, id) => toNotebook(await entity("notebooks", "notebook", 300)(context, me, id), me),
  },
];

function registerCards(connector: Connector): void {
  for (const card of CARDS) {
    connector.addFormula({
      name: card.name,
      description: card.description,
      parameters: [lookupParam(card.paramName, card.paramDescription), optionalProjectParam],
      resultType: sdk.ValueType.Object,
      schema: card.schema,
      cacheTtlSecs: card.cacheTtlSecs,
      execute: async function ([value, project], context) {
        const { me, id } = await locate(context, value, project, card.kinds, card.what);
        return card.load(context, me, id);
      },
    });
    connector.addColumnFormat({
      name: card.formatName,
      formulaName: card.name,
      instructions: card.instructions,
      matchers: [linkMatcher(card.linkPaths)],
    });
  }
}

function registerPerson(connector: Connector): void {
  connector.addFormula({
    name: "Person",
    description: "Look up a person in PostHog by link, email address or distinct ID.",
    parameters: [lookupParam("person", "The person's PostHog link, email address or distinct ID."), optionalProjectParam],
    resultType: sdk.ValueType.Object,
    schema: PersonSchema,
    cacheTtlSecs: 300,
    execute: async function ([value, project], context) {
      const isLink = /^https?:\/\//.test(value.trim());
      if (!isLink && project === undefined && value.includes("@")) {
        throw new sdk.UserVisibleError(
          "Looking up an email needs a project ID, and a column type can't pass one. " +
            "Use a formula column instead, such as Person(PostHog, thisRow.Email, 2), or paste PostHog person links.",
        );
      }
      const { me, id, kind } = await locate(context, value, project, ["person", "persons"], "person");
      if (kind === "persons") {
        return toPerson(await entity("persons", "person", 300)(context, me, id), me);
      }
      const query = !isLink && id.includes("@") ? { email: id } : { distinct_id: id };
      const body = await get(
        context,
        sdk.withQueryParams(`${me.host}/api/projects/${me.projectId}/persons/`, { ...query, limit: 10 }),
        300,
      );
      // One email can belong to several persons (e.g. before and after identify); show the
      // one seen most recently.
      const person = [...(body?.results ?? [])].sort((a: any, b: any) =>
        String(b.last_seen_at ?? b.created_at ?? "").localeCompare(String(a.last_seen_at ?? a.created_at ?? "")),
      )[0];
      if (!person) {
        throw new sdk.UserVisibleError(`No one matching ${id} in PostHog project ${me.projectId}.`);
      }
      return toPerson(person, me);
    },
  });
  connector.addColumnFormat({
    name: "Person",
    formulaName: "Person",
    instructions:
      "Paste PostHog person links. For email addresses, use a formula column with a project ID: Person(PostHog, thisRow.Email, 2).",
    matchers: [linkMatcher(["person", "persons"])],
  });
}

// Rows per PostHog API request. Each page is a separate sync execution, so smaller pages mean
// more round trips; the table still fills up to its row limit in Docs.
const SYNC_PAGE_SIZE = 25;

function registerSyncTables(connector: Connector): void {
  const listTable = (options: {
    name: string;
    identityName: string;
    description: string;
    schema: any;
    path: string;
    query?: Record<string, string | number | boolean>;
    map: (row: any, me: Me) => any;
  }) =>
    connector.addSyncTable({
      name: options.name,
      identityName: options.identityName,
      schema: options.schema,
      formula: {
        name: `Sync${options.name}`,
        description: options.description,
        parameters: [projectParam],
        execute: async function ([project], context) {
          const me = await resolveProject(context, project);
          const url =
            (context.sync.continuation?.next as string | undefined) ??
            sdk.withQueryParams(`${me.host}/api/projects/${me.projectId}/${options.path}/`, {
              limit: SYNC_PAGE_SIZE,
              ...(options.query ?? {}),
            });
          const body = await get(context, url);
          const rows = (body?.results ?? []).map((row: any) => options.map(row, me));
          const next = nextPage(body, me);
          return { result: rows, continuation: next ? { next } : undefined };
        },
      },
    });

  listTable({
    name: "FeatureFlags",
    identityName: "FeatureFlag",
    description: "Feature flags in a PostHog project, with status, rollout and variants.",
    schema: FeatureFlagSchema,
    path: "feature_flags",
    map: toFeatureFlag,
  });
  listTable({
    name: "Experiments",
    identityName: "Experiment",
    description: "Experiments in a PostHog project, with status and dates.",
    schema: ExperimentSchema,
    path: "experiments",
    map: toExperiment,
  });
  listTable({
    name: "Dashboards",
    identityName: "Dashboard",
    description: "Dashboards in a PostHog project.",
    schema: DashboardSchema,
    path: "dashboards",
    map: toDashboard,
  });
  listTable({
    name: "Insights",
    identityName: "Insight",
    description: "Saved insights in a PostHog project (metadata only; open one as a card for its numbers).",
    schema: InsightSchema,
    path: "insights",
    query: { saved: true, basic: true },
    map: toInsight,
  });
  listTable({
    name: "Surveys",
    identityName: "Survey",
    description: "Surveys in a PostHog project, with status and questions (open one as a card for responses).",
    schema: SurveySchema,
    path: "surveys",
    map: (row, me) => toSurvey(row, me),
  });
  listTable({
    name: "Cohorts",
    identityName: "Cohort",
    description: "Cohorts in a PostHog project, with how many people are in each.",
    schema: CohortSchema,
    path: "cohorts",
    map: toCohort,
  });
}

function registerSqlFormula(connector: Connector): void {
  connector.addFormula({
    name: "SQL",
    description:
      "Run a PostHog SQL (HogQL) query and return its single numeric result, such as " +
      "SQL(\"select count() from events where event = 'signup' and timestamp > now() - interval 7 day\", 2).",
    parameters: [
      sdk.makeParameter({
        type: sdk.ParameterType.String,
        name: "query",
        description: "A HogQL query whose first row's first column is a number.",
      }),
      projectParam,
    ],
    resultType: sdk.ValueType.Number,
    cacheTtlSecs: 300,
    execute: async function ([query, project], context) {
      const me = await resolveProject(context, project);
      let body: any;
      try {
        body = await send(context, "POST", `${me.host}/api/projects/${me.projectId}/query/`, {
          query: { kind: "HogQLQuery", query },
        });
      } catch (error) {
        if (error instanceof sdk.StatusCodeError && error.statusCode === 400) {
          const detail = (error.body as any)?.detail ?? "PostHog couldn't run that query.";
          throw new sdk.UserVisibleError(String(detail));
        }
        throw error;
      }
      const cell = body?.results?.[0]?.[0];
      const value = typeof cell === "number" ? cell : Number(cell);
      if (cell === undefined || cell === null || Number.isNaN(value)) {
        throw new sdk.UserVisibleError(
          "SQL() returns one number: make the first column of the first row numeric, for example select count() ...",
        );
      }
      return value;
    },
  });
}

function registerActions(connector: Connector): void {
  connector.addFormula({
    name: "CreateAnnotation",
    description: "Add an annotation to PostHog charts, such as a launch or an incident.",
    isAction: true,
    parameters: [
      projectParam,
      sdk.makeParameter({ type: sdk.ParameterType.String, name: "text", description: "What happened." }),
      sdk.makeParameter({
        type: sdk.ParameterType.Date,
        name: "date",
        description: "When it happened. Defaults to now.",
        optional: true,
      }),
    ],
    resultType: sdk.ValueType.String,
    codaType: sdk.ValueHintType.Url,
    execute: async function ([project, text, date], context) {
      const me = await resolveProject(context, project);
      await send(context, "POST", `${me.host}/api/projects/${me.projectId}/annotations/`, {
        content: text,
        date_marker: (date ?? new Date()).toISOString(),
        scope: "project",
      });
      return appUrl(me, "data-management/annotations");
    },
  });

  connector.addFormula({
    name: "SetFeatureFlagEnabled",
    description: "Turn a PostHog feature flag on or off. This changes what your users see.",
    isAction: true,
    parameters: [
      sdk.makeParameter({
        type: sdk.ParameterType.String,
        name: "flag",
        description: "The flag's PostHog link, numeric ID or key.",
      }),
      sdk.makeParameter({ type: sdk.ParameterType.Boolean, name: "enabled", description: "true to turn it on." }),
      optionalProjectParam,
    ],
    resultType: sdk.ValueType.Object,
    schema: FeatureFlagSchema,
    execute: async function ([flag, enabled, project], context) {
      const { me, id } = await locate(context, flag, project, "feature_flags", "feature flag");
      const target = await findFlag(context, me, id);
      const updated = await send(context, "PATCH", `${me.host}/api/projects/${me.projectId}/feature_flags/${target.id}/`, {
        active: enabled,
      });
      return toFeatureFlag(updated, me);
    },
  });
}
