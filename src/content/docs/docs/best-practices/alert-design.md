---
title: Alert design for on-call teams
description: Design Obzly alerts people act on - page on symptoms, use burn rates, catch silence, group and route by severity, and find noisy rules every week.
---
<!-- Source: obzly/backend/internal/features/alerting/evaluator.go, obzly/backend/internal/features/alerting/severity.go, obzly/backend/internal/features/alerting/grouping.go, obzly/docs/releases/v1.3.1.md, docs/how-to/alerts.md, docs/how-to/synthetics.md, docs/operations/monitoring.md -->

An alert is a request for someone's attention. This page is about making fewer of them, each worth
answering. The fields themselves are explained in [Alerts](/docs/how-to/alerts/).

## Page on symptoms, not causes

A page should be urgent, need a human, and describe something users can feel. That is the advice in
Google's [Site Reliability Engineering](https://sre.google/sre-book/monitoring-distributed-systems/),
and it holds here. "Checkout fails for 3% of requests" is a symptom. "CPU is at 90%" is a possible
cause, and often no problem at all.

Give each service one or two symptom rules:

| Symptom | Data | Example |
| --- | --- | --- |
| Errors | Metrics | The share of failed requests |
| Slowness | Traces or metrics | `p95_duration_ms` of the service's root spans |
| Nothing works from outside | [Synthetics](/docs/how-to/synthetics/) | An HTTP check from two or more locations |
| Traffic stopped | Metrics or Logs | See [Alert on silence](#alert-on-silence) |

Causes belong on dashboards. Make a cause an alert only when it is certain to become a symptom, such as
a certificate that expires in 14 days or a disk that fills this week. Give it **Low** severity.

## Alert on the ratio, not the count

A rule for "more than 50 errors in five minutes" pages at noon and stays quiet at night, when 50 errors
may be everything. Divide by the traffic:

```text
sum by (service_name) (rate(http_server_request_duration_count{http_response_status_code=~"5.."}[5m]))
/
sum by (service_name) (rate(http_server_request_duration_count[5m]))
```

Set **Fire when value** to `>` and the threshold to `0.02` for 2%. Each service gets an alert of its own,
because the query returns one series for each. Use **Preview** to see today's values before you
choose the threshold.

Names follow Obzly's form: OpenTelemetry's `http.server.request.duration` becomes
`http_server_request_duration`, and its histogram adds `_count`, `_sum` and `_bucket`.

## Use burn rates for services with an objective

If a service promises 99.9% success, it may fail 0.1% of requests. The burn rate says how fast it uses
up that allowance. Google's [SRE workbook](https://sre.google/workbook/alerting-on-slos/) suggests
starting points for a 99.9% objective. The threshold is the burn rate times 0.1%:

| Severity | Burn rate | Error ratio above | Over the long window | And the short window |
| --- | --- | --- | --- | --- |
| Critical | 14.4 | 14.4 × 0.1% = 1.44% | 1 hour | 5 minutes |
| High | 6 | 6 × 0.1% = 0.6% | 6 hours | 30 minutes |
| Low | 1 | 1 × 0.1% = 0.1% | 3 days | 6 hours |

The short window makes the alert end soon after the errors do. As one PromQL rule, for the first row:

```text
(
  sum by (service_name) (rate(http_server_request_duration_count{http_response_status_code=~"5.."}[1h]))
  / sum by (service_name) (rate(http_server_request_duration_count[1h]))
)
and
(
  sum by (service_name) (rate(http_server_request_duration_count{http_response_status_code=~"5.."}[5m]))
  / sum by (service_name) (rate(http_server_request_duration_count[5m])) > 0.0144
)
```

Fire when the value is `>` `0.0144`. The rule's own condition checks the long window, and the query
checks the short one. Leave **For** at `0`: the windows already do that job.

## Give a rule time to be sure

- **Over the last** is how much data the rule looks at. Below five minutes, a single slow request can
  decide the result.
- **For** is how long the condition must hold. Two to five minutes removes most blips. Use `0` only for
  events that are always bad.
- **Check every** 60 seconds is right for almost everything. A shorter interval runs the query more
  often and seldom changes the outcome.

## Alert on silence

A service that is down sends no errors. Watch for missing data too.

- **Logs (count)**, without a group: the count is `0` when nothing arrives, so "fire when `<` 1 over 600
  seconds" works.
- **Grouped rules and PromQL**: a series that has stopped returns nothing, and a rule has nothing to
  compare. Name what must exist, and use `absent_over_time`:

```text
absent_over_time(http_server_request_duration_count{service_name="checkout"}[10m])
```

Fire when the value is `==` `1`. For a whole pipeline, the **Ingestion status** card on the project's
Data Sources page shows which signals went **Quiet** or **Stopped**.

## Let patterns find what you didn't predict

You can't write a rule for an error you have never seen. A **Log patterns** rule alerts when a new error
message appears, or a known one becomes several times more frequent.

- Use one rule per important service, on error lines, with a threshold of 3 and a baseline of one day.
- Set **At least (logs)** to 10 or more, so that a single odd line is not an event.
- Send it to a chat channel as **Medium**, not to a pager. New isn't always bad.

## Make severity decide who is woken

| Severity | Meaning to agree on | Send to |
| --- | --- | --- |
| Critical | Users are affected now. Act within minutes | PagerDuty and chat |
| High | Will affect users soon, or part of them now | PagerDuty and chat |
| Medium | Look at it today | Chat |
| Low | Look at it this week | Chat or email |

Severity also sets PagerDuty's own severity, so its rules can treat **High** at 3 a.m. differently from
**Critical**. If more than a few rules are Critical, none of them are.

Alerting goes through webhook, Slack, PagerDuty and email. On-call schedules and escalation belong in
PagerDuty or another tool that a webhook can reach; Obzly has none.

## Write the message for 3 a.m.

- **Summary**: what is broken and for whom. "Checkout returns errors to customers", not "HTTP 5xx high".
- **Description / runbook**: the first thing to check, the likely causes, and how to undo the last
  change. Put a link first. It goes into every message.
- **Labels**: `team` and `service` on every rule, so silences and webhook receivers can use them.

## Send one message for one problem

- **Leave grouping on.** Alerts of one rule that fire together arrive as one message. PagerDuty still
  gets one event for each alert.
- **Give synthetic monitors their parents.** When the gateway is down, the monitors behind it are muted.
- **Turn on incident notifications** for a project where failures spread. They group error signals over
  several services, and notify when the incident opens.
- **Silence planned work** by label, with an end time and a comment, instead of turning rules off. A
  disabled rule stays disabled.
- **Keep reminders slow.** Four hours is the default. Repeating every five minutes teaches people to
  mute the channel.

## Look at the noise every week

The **Rules** tab lists the **Noisiest rules** of the last 7 days. For each one, choose:

1. Fix the cause.
2. Raise the threshold or **For**, if it fired without need.
3. Lower the severity, if it was real but could have waited.
4. Delete it, if nobody did anything.

If the last three firings changed nothing, the fourth won't either.

## Checklist

- [ ] Every page is about something a user can notice
- [ ] Error alerts use ratios; important services use burn rates
- [ ] Every critical data source has a silence alert
- [ ] A log pattern rule watches each important service
- [ ] The team agreed in writing what each severity means
- [ ] Every rule has a summary, a first step and an owner label
- [ ] Synthetic monitors have parents; planned work uses silences
- [ ] Something outside the Site alerts when the Site is down
- [ ] Someone reviews the noisiest rules each week
