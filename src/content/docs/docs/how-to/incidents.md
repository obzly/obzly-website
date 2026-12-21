---
title: Investigate incidents across services
description: How Obzly groups error logs and failed spans into incidents, how to read one, get notified when it opens or ends, and how incidents relate to alerts.
---

<!-- Source: obzly/backend/internal/features/correlation, obzly/frontend/src/features/incidents, obzly/backend/internal/features/alerting/incidents.go, obzly/docs/configuration.md -->

An **incident** is a group of errors that happened together. When one failure spreads through several
services, the **Incidents** page shows one entry with every error log and failed span in it, instead of
a list per service.

Incidents need no rules. Obzly builds them for every project that receives error logs or failed spans.

## Before you start

- Logs at level `error`, or traces with failed spans. Other levels don't count, `fatal` included, and a
  log sent without a level is stored as `info`.
- A `service_name` on those logs and spans. Errors that don't name a service are left out.
- For incidents that span services, [traces](/docs/how-to/instrument-your-app/) with the trace ID on
  your logs. Without them, each service gets its own incident.
- To set up notifications: the project Owner or Admin role, and a
  [notification channel](/docs/how-to/alerts/#2-add-a-notification-channel).

## How errors are grouped

Once a minute, a worker reads the new error logs and failed spans of each project and groups them:

1. **By service and time.** Errors of one service in the same 5-minute window form a session.
2. **Across services.** Sessions of different services become one only when they share a trace ID and
   the project's spans show that one service calls the other.

So two unrelated services that fail in the same minute stay apart.

:::note[What it doesn't do]
The grouping uses time, trace IDs and the calls between services. It isn't machine learning, and it
doesn't name the root cause. The windows are fixed, so an incident that crosses a window's edge can show
as two sessions. Metrics aren't used.
:::

## Investigate an incident

1. Open **Incidents**. The page lists up to 50 sessions with their **Service**, **Window**, **Trigger
   type**, **Trigger summary** and **Created at**.
2. Click one.
3. Read **Signals** from the top. They are listed oldest first, so the first is often closest to the
   cause.
4. Look at **Impact by service**, the count of error logs and failed spans per service in the window. It
   is counted when you open the page.
5. Copy a signal's trace ID and [open the trace](/docs/how-to/traces/), or search the logs with
   `trace_id=<the ID>`.

Signals point at the original logs and spans. If retention has deleted one, the page says it's no longer
available.

## Get notified

1. On **Incidents**, click the gear icon (**Incident notifications**).
2. Turn on **Notify when an incident opens**. Turn on **Also notify when it ends** for a second message
   once its services have logged no new errors for 15 minutes.
3. Set how big an incident must be: at least 3 error signals or 2 services by default.
4. Pick the **Severity** (High by default) and the channels under **Notify**, and save.

Sessions that share a service within 15 minutes count as one incident, so a long outage notifies once
when it opens and once when it ends.

To mute them, [silence](/docs/how-to/alerts/#4-silence-alerts) the label `alertname=Incident`. A silence
on a service's label doesn't mute incidents, because an incident can cover several services.

## Incidents or alerts?

| | Incidents | [Alert rules](/docs/how-to/alerts/) |
| --- | --- | --- |
| Set up | None | You write each rule |
| Reads | Error logs and failed spans | Metrics, logs, log patterns and traces |
| Fires when | Enough errors arrive together | Your condition holds |
| Use it for | Seeing how far a failure spread | Knowing that something you care about broke |

They are separate: an alert doesn't open an incident, and an incident doesn't need an alert. Page people
on alert rules for what your users notice, and use incidents to see the rest of the failure. See
[Alert design](/docs/best-practices/alert-design/).

## How long they are kept

Incidents are deleted 90 days after they start. Change it with `INCIDENT_SESSION_RETENTION_DAYS` (`0`
keeps them). The logs and spans in them follow the project's own
[retention](/docs/how-to/retention-and-sampling/).

## Check it worked

Send one error log and wait a few minutes:

```bash
curl -X POST "https://obzly.harborline.example/api/v1/logs/receiving/YOUR_PROJECT_ID" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_API_KEY" \
  -d '{"logs": [{"level": "ERROR", "message": "incident test", "fields": {"service_name": "incident-test"}}]}'
```

A session for `incident-test` appears on **Incidents**. One error is below the default size for a
notification.

## Related

- [Find slow and failing requests with traces](/docs/how-to/traces/)
- [Alerts & notifications](/docs/how-to/alerts/#incident-notifications)
- [Explain a spike in logs](/docs/how-to/explore-logs/#explain-this-spike)
