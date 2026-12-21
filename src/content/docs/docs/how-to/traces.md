---
title: Find slow and failing requests with traces
description: Search traces by duration, service or error, read the waterfall, jump between a trace and its logs, use the service map, and query the Jaeger-compatible API.
---

<!-- Source: obzly/frontend/src/features/traces, obzly/frontend/src/features/serviceMap/ui/ServiceMapComponent.tsx, obzly/backend/internal/features/servicemap/service.go, obzly/backend/internal/features/jaeger, obzly/docs/releases/v1.3.5.md -->

A trace follows one request through your services. Use traces to find which request was slow or
failed, and which call inside it was to blame.

## Before you start

- Traces arriving in the project. Add an SDK or agent with
  [Instrument your app](/docs/how-to/instrument-your-app/), or get traces with no code change on
  Kubernetes with [OBI](/docs/how-to/kubernetes-otel-collector/#zero-code-traces-with-obi).
- To jump between logs and traces, logs that carry a trace ID. OpenTelemetry's log exporters add it
  to logs written inside a span.

## Find a slow request

1. Open **Traces** and pick a **Time Range**.
2. Pick a **Service**, and an **Operation** if you know it.
3. Set **Min duration (ms)**, for example `800`, and click **Search**.
4. Sort the table by **Duration** and click the trace you want.

The tiles above the table show requests per minute, error rate, p50 and p95, each against the window
before. With a service chosen they count that service's spans instead of whole requests.

A search returns up to 50 traces. If the one you want is missing, narrow the range or raise the
minimum duration.

## Find a failing request

1. On **Traces**, pick the **Time Range** and tick **Errors only**.
2. Click **Search**. The **Errors** column shows how many spans failed in each trace.
3. Open a trace. Failed spans carry an **error** tag in the waterfall.
4. Click the failed span to read its status message, attributes and events. An exception recorded by
   the SDK is an event on the span.

## Read the waterfall

Each row is a span: its service, its name, a bar for when it ran, and its duration. Rows are indented
under the span that called them.

| What you see | What it usually means |
| --- | --- |
| One long bar with short ones under it | The time is spent in that service's own code, or in a call nobody instrumented |
| Many short bars one after another | Calls made one at a time, such as a query per item |
| A gap before a child starts | Waiting: a queue, a connection pool or a lock |
| The error is on a deep span, and its parents failed too | Start with the deepest failed span |

The panel header shows the trace ID, the total duration, the number of spans and errors, and a legend
of services. In **View settings** you can show details at the side, below or in the row.

## Jump between logs and traces

**From a log to its trace.** On the **Logs** page, open a line that has a `trace_id` and click **Open
trace**.

**From a trace to its logs.** Search the logs for the trace ID:

```text
trace_id=4bf92f3577b34da6a3ce929d0e0e4736
```

Use the full 32-character ID. The trace panel's header shows only its first 16 characters; the
**Traces** page's export (CSV or JSON) has the full ID, and so do the signals on an
[incident](/docs/how-to/incidents/).

## See how services depend on each other

**Service Map** draws your services and the calls between them. Obzly builds it from spans, so there
is nothing to configure.

- **Width** is traffic. Choose what **colour** shows: **Health**, **Errors** or **Latency**.
- In **Health**, a service is degraded from 1% errors or a p95 of 800 ms, and failing from 5% errors.
- A **solid** line comes from spans. A **dashed** line was seen only on the network, by
  [OBI](/docs/how-to/kubernetes-otel-collector/#zero-code-traces-with-obi), so it has bytes but no
  error rate or latency.
- The map covers at most 24 hours. **Live** keeps it up to date.

Click a service for its requests, errors, p95, what calls it and what it calls. **View traces** opens
the **Traces** page for it. Click a line to see that one dependency.

## Query traces from Grafana or a script

Every project has a Jaeger-compatible query API at:

```text
https://obzly.harborline.example/api/v1/jaeger/YOUR_PROJECT_ID
```

Use an API key with the **Read metrics and traces** scope, or a personal access token. A key that can
only ingest gets a `401`. For example, traces of one service that took over 800 ms in the last hour:

```bash
curl -G "https://obzly.harborline.example/api/v1/jaeger/YOUR_PROJECT_ID/api/traces" \
  -H "X-API-Key: YOUR_API_KEY" \
  --data-urlencode "service=payments-api" \
  --data-urlencode "minDuration=800ms" \
  --data-urlencode "limit=20"
```

| Path | Returns |
| --- | --- |
| `/api/services` | Services seen in the last 31 days |
| `/api/services/{service}/operations`, `/api/operations?service=` | A service's operations |
| `/api/traces?service=...` | Traces. Takes `operation`, `start` and `end` (microseconds), `minDuration`, `maxDuration` (such as `100ms`) and `limit` (20 by default, at most 50). Without `start` and `end` it reads the last hour |
| `/api/traces/{traceID}` | One trace, or `404` |

`tags` is accepted but ignored. To add it to Grafana, see
[Traces in Grafana](/docs/how-to/grafana-promql/#traces-in-grafana).

## Check it worked

- **Traces** lists traces of your service, and a trace that crosses services shows more than one in
  **Services**.
- If each service has its own separate traces, the trace context isn't being passed on. Check that both
  sides are instrumented and that no proxy strips the `traceparent` header.
- If older traces are missing while errors remain, the project may
  [sample traces](/docs/how-to/retention-and-sampling/#sample-traces).

## Related

- [Incidents](/docs/how-to/incidents/): errors grouped across services.
- [Alerts & notifications](/docs/how-to/alerts/): alert on a service's error count or p95.
- [Build dashboards](/docs/how-to/dashboards/): chart request rate, errors and latency.
