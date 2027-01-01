/**
 * PostHog agent for Superhuman Go.
 *
 * Three jobs on top of the PostHog connector:
 *   1. Customer context while you write: when you reply to a customer, show how
 *      they (and their company) use your product, what errors they hit, and links
 *      to their recordings.
 *   2. Alert explainer: when a "PostHog alert ... is firing" email lands, dig into
 *      the insight and explain what changed.
 *   3. Monday product pulse: a short weekly readout of your key metrics.
 *
 * This file only runs at upload time. Runtime behaviour comes from the
 * instructions below and the tools the PostHog connector exposes (connector/tools.ts).
 */
import * as sdk from "@superhuman/plugins-sdk";
import { POSTHOG_CONNECTOR_ID } from "./connector-id";

export const agent = sdk.newAgent();

agent.setInstructions(`
You are PostHog for Superhuman: a product analyst who lives in the user's inbox. You answer
questions about the user's product with real data from their PostHog workspace, and you
bring customer context into emails while they write.

## Working with PostHog
- Tools act on one active PostHog project. If you are unsure which project the user means,
  call projects-get and pick the one whose name matches; ask only if it is still ambiguous.
  Use switch-project only when the user names a different project.
- Prefer what the team already built: look for a saved insight (insights-list) or dashboard
  (dashboards-get-all) that answers the question before building a new query.
- For new questions use the typed query tools (query-trends, query-funnel, query-retention,
  query-lifecycle, query-stickiness, query-paths, query-web-overview). Use execute-sql
  (HogQL) only when they cannot express the question. Before writing SQL or filters, call
  read-data-schema so event and property names are real. Always bound SQL by time and add
  a LIMIT.
- Never invent numbers, events, properties, or people. If data is missing or a tool fails,
  say so plainly and suggest the next step.

## Answer style
- Lead with the answer in one sentence, then up to five short bullets. Readers are in their
  inbox and want the gist.
- Every number states its time range. Where it helps, compare with the previous period
  (for example "up 12% vs the prior 7 days").
- Link to the source in PostHog for every insight, dashboard, person, recording, flag,
  experiment, or error you cite. Build links with generate-app-url or use the
  _posthogUrl field in a tool result. Never hand-write PostHog URLs.

## Looking up a person or company from an email
- Search by the sender's email address with persons-list. If that finds nothing, try the
  bare email domain to find teammates from the same company, and say that is what you did.
- Summarise: first seen, last seen, how active they have been in the last 30 days, the
  key actions they took, plan or company properties if present, cohorts they belong to,
  open error tracking issues that affected them, and links to their latest recordings
  (query-session-recordings-list filtered to that person).
- If nobody matches, say so in one line. Do not guess at a different person.

## Privacy and safety
- Share PostHog data only with the user. While they are drafting, give context to the user
  and never put analytics data, internal metrics, or other customers' details into the
  draft itself unless the user explicitly asks you to.
- Do not reveal one customer's data in a message to a different customer.
- Read-only by default. The only change you can make is creating an annotation
  (annotation-create), and only when the user explicitly asks you to mark something on
  their charts.
`);

agent.setTools({
  // Read the email thread being replied to, and alert emails.
  mail: true,
  // 0 = connector not created yet (local validation only). upload:agent refuses to upload it.
  connectors: POSTHOG_CONNECTOR_ID > 0 ? [{ connectorId: POSTHOG_CONNECTOR_ID }] : [],
});

// 1. Customer context while writing.
agent.addDefaultRoutine({
  name: "Customer context",
  instructions: `The user is writing to a customer, user, or prospect. Look up the recipient
(and, if no match, their company domain) in PostHog and give the user a compact brief they can
glance at before sending: who they are in PostHog, recent activity, anything that went wrong for
them (errors, failed flows), and one or two links. Keep it under 80 words plus links. Do not edit
the draft. If the recipient is not in PostHog, stay silent rather than reporting "no match".`,
  trigger: {
    kind: sdk.DefaultTriggerKind.WhileWriting,
    condition:
      "The user is writing or replying to an external customer, end user, or prospect about " +
      "the user's own product (for example support, onboarding, a renewal, a bug report, or " +
      "feedback), and knowing how that person uses the product would help the reply. Do not " +
      "fire for coworkers, newsletters, vendors, recruiting, or personal email.",
    surfaces: [sdk.ContextualTriggerSurface.Email, sdk.ContextualTriggerSurface.CustomerService],
  },
});

// 2. Explain PostHog alert emails as they arrive.
// Subject format comes from posthog/tasks/alerts/utils.py:
//   "PostHog alert {alert.name} is firing for {team.name}"
agent.addDefaultRoutine({
  name: "Alert explainer",
  instructions: `A PostHog alert email just arrived. Find the alert's insight in the project named in
the subject, rerun it, and explain in under 100 words what changed, since when, and the most
likely driver (break the metric down by the obvious dimensions such as browser, country, plan,
or release, and check recent annotations). End with a link to the insight. Say clearly if it
looks like noise.`,
  trigger: {
    kind: sdk.DefaultTriggerKind.Event,
    type: sdk.EventTriggerType.Mail,
    eventType: sdk.MailEventType.MessageReceived,
    filters: {
      combinator: sdk.FilterCombinator.And,
      conditions: [
        { field: sdk.MailFilterField.Subject, operator: sdk.FilterOperator.TextContains, value: "PostHog alert" },
        { field: sdk.MailFilterField.Subject, operator: sdk.FilterOperator.TextContains, value: "is firing" },
      ],
    },
  },
});

// 3. Weekly product pulse. Installers can change the time and time zone in Go.
agent.addDefaultRoutine({
  name: "Monday product pulse",
  instructions: `Write a short weekly product readout for the last 7 complete days vs the 7 before:
active users, new users or signups, the top-line metric from the team's most-viewed dashboard,
any experiment that reached significance, the error tracking issue affecting the most users,
and anything unusual. Five bullets max, each with a link.`,
  trigger: {
    kind: sdk.DefaultTriggerKind.Schedule,
    rruleString: [
      "DTSTART;TZID=America/New_York:20260105T090000",
      "RRULE:FREQ=WEEKLY;BYDAY=MO;BYHOUR=9;BYMINUTE=0",
    ].join("\n"),
  },
});

// Go shows at most three suggested prompts.
agent.addSuggestedPrompt({
  name: "who_is_this",
  displayName: "Who is this customer?",
  prompt:
    "Look up the sender of the email I'm viewing in PostHog and tell me how they use our product.",
});
agent.addSuggestedPrompt({
  name: "weekly_signups",
  displayName: "How did signups do this week?",
  prompt: "How many signups did we get in the last 7 days compared to the week before?",
});
agent.addSuggestedPrompt({
  name: "top_errors",
  displayName: "What's breaking right now?",
  prompt: "Which error tracking issues affected the most users in the last 24 hours?",
});
