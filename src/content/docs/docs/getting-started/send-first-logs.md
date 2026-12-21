---
title: Send your first logs
description: Send your first logs to Obzly over plain HTTP with curl, over OTLP gRPC or HTTP from OpenTelemetry, and send metrics with Prometheus remote-write.
---

You need a [project ID and an API key](/docs/getting-started/first-project/). The examples use
`localhost:4005`; replace it with your Obzly host.

## Plain HTTP

For a quick one-off from your own app, post JSON to the project's receiving endpoint:

```bash
curl -X POST "http://localhost:4005/api/v1/logs/receiving/YOUR_PROJECT_ID" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_API_KEY" \
  -d '{"logs": [{"level": "INFO", "message": "User logged in", "fields": {"user_id": "12345"}}]}'
```

- `level` is one of `DEBUG`, `INFO`, `WARN` or `ERROR`, and `message` must not be empty. A log
  with another level is stored as `info`, with the original in the field `obzly_original_level`.
- `fields` holds any attributes you want to filter on.
- The server sets the timestamp.
- A batch holds up to 5,000 logs and 10 MB.

A successful request returns `202 Accepted`. The project's settings decide whether the API key is
required and which domains or IPs may send. A `429` means the batch is over the project's logs per
second limit or the ingest buffer is full: nothing in it was stored, so send it again after the
`Retry-After` delay. OpenTelemetry SDKs and the Collector retry it for you.

The **Ingestion status** card on the project's **Data Sources** page shows whether each signal is
**Sending**, **Quiet** or **Stopped**, and how much data was refused in the last 24 hours, per
signal and reason (over the rate limit, buffer full, empty message and others). A request with a wrong
or missing API key isn't counted, because it belongs to no project: look for a `401` in the sender's log.

## OpenTelemetry (OTLP)

Obzly speaks OTLP, so the standard OpenTelemetry SDK for your language, or an OTel Collector, can
send logs, traces and metrics with no Obzly-specific library. Authenticate with the API key in the
`X-API-Key` header (gRPC metadata `x-api-key`); the key identifies the project.

| Protocol | Endpoint |
| --- | --- |
| OTLP/HTTP | `http://localhost:4005/v1/logs`, `/v1/traces`, `/v1/metrics` (same port as the UI, `HTTP_PORT`) |
| OTLP/gRPC | `localhost:4317` (`OTLP_GRPC_PORT`) |

Each project accepts up to 200,000 metric samples and 50,000 spans per second by default
(`INGEST_METRIC_SAMPLES_PER_SECOND`, `INGEST_SPANS_PER_SECOND`); over that, OTLP answers `429` with
`Retry-After` and remote write `503`.

Obzly keeps odd logs instead of refusing them, and marks what it changed in a field:

| Log | Stored as | Field |
| --- | --- | --- |
| Unknown or missing level | `info` | `obzly_original_level` |
| Message over the project's size limit | Cut to fit | `obzly_truncated_bytes` |
| Timestamp more than 5 minutes ahead, or before 1700 or from 2200 on | The arrival time | `obzly_original_timestamp` |

A log with an empty or whitespace-only message is still refused (`MESSAGE_EMPTY`). These are
usually blank lines between the parts of a stack trace, and the Kubernetes and Docker collector
configs from **Data Sources** drop them before sending. Spans and samples dated before 1700
or from 2200 on are dropped (`INVALID_TIMESTAMP`). Both are counted on the Ingestion status card. For records refused one by one, such as empty
messages, the card names their sources; click a reason for what it means, how to stop it, and
samples of the newest refused records, each linking to Logs around it.
A JSON message keeps long numbers exactly, and an OTLP body that is a map or a list is stored as
JSON.

To filter, group and count by IDs inside messages, turn on [log parsing](/docs/how-to/promoted-fields/#fields-from-log-messages).

For example, an OTel Collector exporter:

```yaml
exporters:
  otlp_http:
    endpoint: http://localhost:4005
    headers:
      X-API-Key: YOUR_API_KEY
```

The **Data Sources** page generates a ready-to-run Collector config, with a dedicated API key
included, for 35+ common sources such as Nginx, Postgres, Kafka, Kubernetes and Redis. See
[Data sources](/docs/reference/data-sources/) and
[Kubernetes with an OTel Collector](/docs/how-to/kubernetes-otel-collector/).

## Prometheus remote-write

Metrics can also arrive by Prometheus remote-write (protocol 1.0) at `POST /api/v1/write`, with the
API key in `X-API-Key` or as an `Authorization: Bearer` token. To query metrics with PromQL from
Grafana, see [Grafana and PromQL](/docs/how-to/grafana-promql/). For the Prometheus side, see
[Prometheus remote write](/docs/how-to/prometheus-remote-write/).

## Attribute names

Obzly stores every attribute, label and metric name in one PromQL-safe form: no dots and no
`resource.` prefix. For example:

| Sent as | Stored as |
| --- | --- |
| `resource.k8s.pod.name` | `k8s_pod_name` |
| `system.cpu.time` | `system_cpu_time` |

So PromQL needs no quoting:

```text
sum by (k8s_pod_name) (system_cpu_time)
```

Log levels are stored lowercase (`error`, `warn`, ...). The original dotted names still work in
searches, PromQL and imported dashboards.

## Next steps

- [Instrument your app](/docs/how-to/instrument-your-app/) in Node.js, Python, Java, Go or .NET.
- Nothing shows up? See [Troubleshoot missing data](/docs/how-to/troubleshoot-missing-data/).
- Search your logs in the UI, or over HTTP with the [log query API](/docs/reference/log-query-api/).
- Set up [alerts](/docs/how-to/alerts/).
- Let an AI assistant query your data through [MCP](/docs/how-to/mcp/).
