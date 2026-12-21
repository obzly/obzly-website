---
title: Migrate from Grafana Loki, Mimir and Tempo to Obzly
description: Replace Loki, Mimir and Tempo with Obzly and keep Grafana if you like - Alloy and Collector config, PromQL and LogQL, alert rules, cut-over and rollback.
---
<!-- Source: src/data/compare/grafana.ts, docs/how-to/grafana-promql.md, docs/how-to/alerts.md, docs/reference/log-query-api.md, docs/how-to/sso-scim.md; Grafana facts from the linked pages, read 22 December 2026 -->

This is the gentlest of the migrations, because you can change the storage and keep the screens.
Grafana can read metrics and traces from Obzly, so PromQL dashboards go on working while you decide
whether to keep Grafana at all.

Read [Obzly vs Grafana LGTM](/compare/grafana/) first if you are still deciding. Facts about Grafana here
come from its own documentation, read on 22 December 2026.

## What has no equivalent

Grafana's stack is ahead in all of these:

- **Metrics at very large scale.** Mimir is built for over a billion active series.
- **LogQL and TraceQL.** Obzly has neither. Logs use a search bar and SQL. Traces are filtered by service,
  operation, duration and errors.
- **Obzly logs inside Grafana.** Obzly has no Loki API, so Grafana's log panels can't read from it.
- **Many data sources on one dashboard**, such as CloudWatch or a SQL database.
- [Pyroscope](https://grafana.com/docs/pyroscope/latest/) profiling, and
  [Frontend Observability](https://grafana.com/docs/grafana-cloud/monitor-applications/frontend-observability/)
  in Grafana Cloud.
- [20 and more contact points](https://grafana.com/docs/grafana/latest/alerting/configure-notifications/manage-contact-points/).
  Obzly has webhook, Slack, PagerDuty and email.
- **LDAP and SAML** sign-in. Obzly supports OIDC only.

## What maps to what

| Grafana stack | Obzly | How it moves |
| --- | --- | --- |
| Tenant (`X-Scope-OrgID`) | [Project](/docs/best-practices/multi-tenancy/), chosen by the API key | Create one for each tenant |
| Mimir or Prometheus | Metrics | Add a remote-write target |
| Loki | Logs | Send as OTLP |
| Tempo | Traces | Send as OTLP |
| Alloy, OpenTelemetry Collector | The same | Add an exporter |
| Promtail | Alloy or the collector | Replace it first |
| Loki labels and structured metadata | Log fields | Carried over as attributes |
| PromQL dashboards | The same, in Grafana | Change the data source |
| PromQL alert rules | [Alert rules](/docs/how-to/alerts/) | Copy the query |
| LogQL panels and rules | Search bar and SQL | Rewrite |
| Alertmanager routes, silences | Channels per rule, severity, silences | Recreate |

## 1. Install and size

Install a Site with [Helm](/docs/deploy/helm/), using a
[reference architecture](/docs/architectures/). Loki's distributors count the bytes they receive; use
that for logs per day.

If you still run Promtail, plan its replacement now. It
[reached its end of life on 2 March 2026](https://grafana.com/docs/loki/latest/send-data/promtail/), and
Grafana's advice is Alloy.

## 2. Send to both

### Metrics

Prometheus takes a list of
[remote-write targets](https://prometheus.io/docs/prometheus/latest/configuration/configuration/). Add a
second:

```yaml title="prometheus.yml"
remote_write:
  - url: https://mimir.harborline.example/api/v1/push
  - url: https://obzly.harborline.example/api/v1/write
    authorization:
      credentials: YOUR_API_KEY
```

Leave the protocol at its default. Obzly accepts Remote Write 1.0, and answers `415` to 2.0. Leave native
histograms off as well, and keep classic buckets.

In Alloy, add another `endpoint` block to the
[`prometheus.remote_write`](https://grafana.com/docs/alloy/latest/reference/components/prometheus/prometheus.remote_write/)
component you have:

```alloy title="config.alloy"
prometheus.remote_write "default" {
  endpoint {
    url = "https://mimir.harborline.example/api/v1/push"
  }

  endpoint {
    url = "https://obzly.harborline.example/api/v1/write"
    headers = {
      "X-API-Key" = sys.env("OBZLY_API_KEY"),
    }
  }
}
```

### Logs from Alloy

Obzly has no Loki push endpoint, so Alloy converts the logs to OTLP. Add a second receiver to each log
source; the first still writes to Loki:

```alloy title="config.alloy"
loki.source.file "app" {
  targets = [
    {
      __path__     = "/var/log/checkout/app.log",
      service_name = "checkout",
    },
  ]
  forward_to = [
    loki.write.default.receiver,
    otelcol.receiver.loki.obzly.receiver,
  ]
}

loki.write "default" {
  endpoint {
    url = "https://loki.harborline.example/loki/api/v1/push"
  }
}

otelcol.receiver.loki "obzly" {
  output {
    logs = [otelcol.processor.batch.obzly.input]
  }
}

otelcol.processor.batch "obzly" {
  send_batch_size     = 2500
  send_batch_max_size = 2500

  output {
    logs   = [otelcol.exporter.otlphttp.obzly.input]
    traces = [otelcol.exporter.otlphttp.obzly.input]
  }
}

otelcol.exporter.otlphttp "obzly" {
  client {
    endpoint = "https://obzly.harborline.example"
    headers  = {
      "X-API-Key" = sys.env("OBZLY_API_KEY"),
    }
  }
}
```

[`otelcol.receiver.loki`](https://grafana.com/docs/alloy/latest/reference/components/otelcol/otelcol.receiver.loki/)
turns Loki labels into log attributes. In Obzly they are ordinary fields, so you can add more of them
without worrying about the number of streams.

### Logs and traces from an OpenTelemetry Collector

Loki [accepts OTLP](https://grafana.com/docs/loki/latest/send-data/otel/) at `/otlp`, and so does Obzly at
its base URL:

```yaml title="collector.yaml"
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  batch:
    send_batch_size: 2500
    send_batch_max_size: 2500

exporters:
  otlp_http/loki:
    endpoint: https://loki.harborline.example/otlp
  otlp_grpc/tempo:
    endpoint: tempo.harborline.example:4317
  otlp_http/obzly:
    endpoint: https://obzly.harborline.example
    headers:
      X-API-Key: ${env:OBZLY_API_KEY}

service:
  pipelines:
    logs:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp_http/loki, otlp_http/obzly]
    traces:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp_grpc/tempo, otlp_http/obzly]
```

## 3. Point Grafana at Obzly

Add two data sources for each project, both with a key that has the **Read metrics and traces** scope in an
`X-API-Key` header:

| Type | URL |
| --- | --- |
| Prometheus | `https://obzly.harborline.example/api/v1/metrics/YOUR_PROJECT_ID` |
| [Jaeger](https://grafana.com/docs/grafana/latest/datasources/jaeger/) | `https://obzly.harborline.example/api/v1/jaeger/YOUR_PROJECT_ID` |

Then open a dashboard, switch its data source variable to Obzly, and compare the two. Prometheus names have
no dots, so they are the same in both. Metrics that arrive as OTLP can differ, because Mimir and Obzly turn
OpenTelemetry names into Prometheus names by different rules. Check those one by one.

Give Grafana a read-only key of its own. Don't reuse a collector's key.

## 4. Decide where dashboards live

- **Keep Grafana** for metrics and traces, if your teams like it or combine many sources. Use Obzly's own UI
  for logs.
- **Move to Obzly**, if you want one place. [Import](/docs/how-to/grafana-promql/#import-grafana-and-openobserve-dashboards)
  copies the title, panels and layout of a Grafana dashboard, but not its queries. You paste each PromQL
  query into its panel, and rewrite LogQL ones.

Many teams start with the first and move the dashboards they use most.

## 5. Translate LogQL

| LogQL | Obzly |
| --- | --- |
| `{service_name="checkout"} \|= "timeout"` | `service_name:checkout timeout` |
| `{service_name="checkout"} != "healthz"` | `service_name:checkout -healthz` |
| `{namespace="shop"} \| json \| status >= 500` | `namespace:shop status>=500`, with [JSON parsing](/docs/how-to/promoted-fields/) on and `status` promoted as a number |
| `sum by (level) (count_over_time({app="checkout"}[5m]))` | The volume chart, grouped by level |
| `\|~ "time(d)? ?out"` | `timeout OR "timed out"`, or a regular expression in SQL |

You no longer have to begin with a label selector. Matching is case-sensitive, as in Loki.

## 6. Move alert rules

- **PromQL rules** keep their query. Put `for` in **For (s)**, and the comparison in **Fire when value** and
  **Threshold**, so `expr: error_ratio > 0.02` becomes the query `error_ratio` with `>` and `0.02`.
- **Recording rules** have no equivalent. Keep them in Prometheus and send their result by remote write, or
  put the full expression in the alert.
- **LogQL rules** become **Logs (count)** rules.
- **Alertmanager routing** becomes channels on each rule. Obzly has no routing tree. If you depend on yours,
  leave metric alerts in Prometheus and Alertmanager.

Send the new alerts to a test channel, and compare for a week or two.
[Alert design](/docs/best-practices/alert-design/) has a method for choosing what to keep.

## 7. Synthetics

Open-source Grafana has no synthetic checks of its own; Grafana Cloud
[does](https://grafana.com/docs/grafana-cloud/testing/synthetic-monitoring/). Its HTTP, ping, DNS and TCP
checks become [Obzly checks](/docs/how-to/synthetics/), and private probes become
[your own probes](/docs/deploy/probe/). Scripted browser checks have no equivalent. If you use the
Prometheus blackbox exporter, you can keep it: its metrics arrive like any others.

Obzly's checks need a [control plane](/docs/deploy/multi-site/).

## 8. Move users and sign-in

If Grafana uses OAuth with an OpenID Connect provider, create a second application for Obzly at the same
provider, and [map its groups to project roles](/docs/how-to/sso-scim/#map-idp-groups-to-roles). With
LDAP or SAML only, you need an OIDC provider first. Folder permissions become project roles.

## 9. Cut over

1. Compare one hour in both: series count for one job, log lines per service, requests per minute.
2. Move the alerts, then the default data source in Grafana.
3. Wait until Obzly holds the history you use in practice.
4. Remove the old exporters: Tempo first, then Loki, then Mimir. Traces have the shortest useful life.

Obzly has no importer for blocks or chunks from Mimir, Loki or Tempo. Keep them running with ingest switched
off, as read-only data sources in Grafana, until their retention ends.

### Rollback

Until step 4, set Grafana's default data source back. After it, add the exporter or remote-write target
again. The old data is still in its bucket, as long as you haven't deleted it.

## Checklist

- [ ] Promtail is gone
- [ ] Remote write uses protocol 1.0 and classic histograms
- [ ] Every signal reaches both systems, and an hour was compared
- [ ] Grafana reads from Obzly with a read-only key
- [ ] OTLP metric names were checked in dashboards and alerts
- [ ] LogQL panels and rules have a replacement
- [ ] Recording rules and Alertmanager routing have a home
- [ ] Old backends stay readable until their retention ends
