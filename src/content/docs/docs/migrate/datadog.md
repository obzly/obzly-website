---
title: Migrate from Datadog to Obzly
description: Move from Datadog to self-hosted Obzly step by step - send to both, rebuild dashboards and monitors, move API tests and SSO, then cut over with a way back.
---
<!-- Source: src/data/compare/datadog.ts, docs/how-to/kubernetes-otel-collector.md, docs/how-to/grafana-promql.md, docs/how-to/alerts.md, docs/how-to/synthetics.md, docs/how-to/sso-scim.md; Datadog facts from the linked pages, read 22 December 2026 -->

You move by sending the same telemetry to both systems, rebuilding what people use, and switching
Datadog off when Obzly holds enough history. Nothing has to stop on the way.

Read [Obzly vs Datadog](/compare/datadog/) first if you are still deciding. Facts about Datadog here come
from its own documentation, read on 22 December 2026.

## What has no equivalent

Check this list before you plan anything. Datadog is ahead in all of these, and Obzly has nothing to
replace them:

- Session replay, mobile apps and custom events in
  [RUM](https://docs.datadoghq.com/real_user_monitoring/). Obzly's
  [real user monitoring](/docs/how-to/real-user-monitoring/) covers page speed, errors, requests and
  sessions on websites, with its own script.
- The [continuous profiler](https://docs.datadoghq.com/profiler/) and
  [Error Tracking](https://docs.datadoghq.com/error_tracking/). [Log patterns](/docs/how-to/explore-logs/)
  group similar errors, but they don't track an issue from open to fixed.
- Anomaly, forecast, outlier, composite and Watchdog
  [monitors](https://docs.datadoghq.com/monitors/types/). Obzly rules compare a query with a threshold. A
  log pattern rule compares with a baseline, for log messages only.
- Scripted browser tests, and test locations that Datadog runs. Obzly's browser check opens one page, from
  your own probe.
- Over 1,000 built-in integrations.
- SAML sign-in. Obzly supports OIDC only.
- A hosted service. You will run Obzly yourself.

If you depend on one of them, keep that part in Datadog and move the rest.

## What maps to what

| Datadog | Obzly | How it moves |
| --- | --- | --- |
| Organization | [Organization](/docs/best-practices/multi-tenancy/) or Site | Create it |
| `env`, `service`, `version` tags | `deployment.environment.name`, `service.name`, `service.version` | Set as resource attributes |
| Agent | OpenTelemetry Collector | Run beside the Agent, then replace it |
| `ddtrace` libraries | OpenTelemetry SDKs | Re-instrument, service by service |
| Metrics | Metrics, queried with PromQL | Resend. Names change |
| Logs, pipelines, facets | Logs, [log parsing and promoted fields](/docs/how-to/promoted-fields/) | Resend. Parse in the collector or in Obzly |
| APM traces, service map | Traces, service map | Resend |
| Dashboards | [Dashboards](/docs/how-to/dashboards/) | Rebuild |
| Monitors | [Alert rules](/docs/how-to/alerts/) | Rebuild |
| Downtimes | Silences | Create when needed |
| Synthetic API tests | [Synthetics](/docs/how-to/synthetics/) checks | Recreate |
| Log indexes and exclusion filters | [Retention and sampling](/docs/how-to/retention-and-sampling/) | Recreate |
| Teams, roles | Teams, project roles | Through OIDC groups or SCIM |

## 1. Install and size

Install a Site with [Helm](/docs/deploy/helm/). Choose a layout from the
[reference architectures](/docs/architectures/). For the size, take ingested log volume from Datadog's
usage page, not indexed volume: Obzly receives everything the collector sends.

Create one project per team and environment, and an API key for each cluster.

## 2. Send to both

Datadog's Agent can
[ship to more than one place](https://docs.datadoghq.com/agent/configuration/dual-shipping/), but those
places are Datadog endpoints. The way to feed both is an OpenTelemetry Collector.

### Services on OpenTelemetry

Send OTLP to the collector, and let it write to both. Datadog's recommended exporter is
[`otlp_http`](https://docs.datadoghq.com/opentelemetry/setup/collector_exporter/install/) with your
Datadog site:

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
  otlp_http/datadog:
    endpoint: https://otlp.${env:DD_SITE}
    headers:
      dd-api-key: ${env:DD_API_KEY}
  otlp_http/obzly:
    endpoint: https://obzly.harborline.example
    headers:
      X-API-Key: ${env:OBZLY_API_KEY}

service:
  pipelines:
    logs:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp_http/datadog, otlp_http/obzly]
    traces:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp_http/datadog, otlp_http/obzly]
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp_http/datadog, otlp_http/obzly]
```

Follow Datadog's page for the collector version and the settings it needs for metrics. For
production, add a queue on disk: see
[Instrumentation](/docs/best-practices/instrumentation/#use-a-collector-and-give-it-a-queue).

### Services still on ddtrace

You have two choices:

- **Re-instrument.** Replace the library with the OpenTelemetry SDK, one service at a time. This is where
  you end up anyway. Datadog's libraries
  [read and write W3C trace context](https://docs.datadoghq.com/tracing/trace_collection/trace_context_propagation/)
  by default, so a trace can pass through both kinds of service during the change.
- **Bridge.** The collector has a
  [`datadog` receiver](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/receiver/datadogreceiver)
  that the Agent can send a copy of its traces to, through `apm_config.additional_endpoints`. Its
  maintainers mark it alpha. Use it to see your traces in Obzly early, not as the final design.

### Hosts, containers and logs

Don't convert the Agent. Generate a collector from the project's **Data Sources** page and run it beside
the Agent: [Kubernetes](/docs/how-to/kubernetes-otel-collector/) or
[Linux and Docker hosts](/docs/how-to/linux-and-docker-hosts/). Both read the same log files, and neither
disturbs the other. Allow for the extra CPU and memory on each node while both run.

Sending OTLP to Datadog may add to its bill during the overlap, so check your plan first.

## 3. Check that both agree

Compare the same hour in both, for one service:

- **Logs**: the number of lines per level.
- **Traces**: requests per minute and p95 of one endpoint. Datadog may show sampled traces, so compare
  with its trace metrics.
- **Metrics**: one counter as a rate, and one gauge.

Differences of a few percent come from window edges. A signal that is missing or half is a pipeline
problem. See [Troubleshoot missing data](/docs/how-to/troubleshoot-missing-data/).

## 4. Rebuild dashboards

Datadog queries don't carry over, and there is no importer. Don't rebuild everything:

1. List your dashboards through
   [Datadog's API](https://docs.datadoghq.com/api/latest/dashboards/), and keep the JSON for reference.
2. Ask each team which ones they opened in the last month. Rebuild only those.
3. Start with one dashboard per service: traffic, errors, latency, saturation.

| Datadog | Obzly |
| --- | --- |
| `sum:http.requests{env:prod} by {service}.as_rate()` | `sum by (service_name) (rate(http_requests_total[5m]))` |
| `avg:system.load.1{*} by {host}` | `avg by (host_name) (system_cpu_load_average_1m)` |
| `service:checkout status:error timeout` | `service_name:checkout level:error timeout` |
| `@http.status_code:>=500` | `http_status_code>=500`, once the field is promoted as a number |

Metric names depend on what sends them. Look yours up in the metrics explorer before you write the
query. The environment is usually the project, so it drops out.

## 5. Rebuild monitors

| Datadog monitor | Obzly rule |
| --- | --- |
| Metric threshold | **Metrics (PromQL)** |
| Log | **Logs (count)** |
| APM | **Traces**: error count or p95 duration |
| No data | A count below 1, or `absent_over_time` in PromQL |
| Composite | One PromQL query with `and` or `or`, if all parts are metrics |
| Anomaly, forecast, outlier | None. Use a threshold or a burn rate |

A move is the best time to drop alerts nobody acts on. [Alert design](/docs/best-practices/alert-design/)
has a method. Send Obzly's alerts to a test channel first, and compare them with Datadog's for a week or
two before anyone is paged by them.

Notifications go to webhook, Slack, PagerDuty and email. Datadog
[has more](https://docs.datadoghq.com/monitors/notify/); reach the others through a webhook.

## 6. Move synthetic tests

Datadog's [API tests](https://docs.datadoghq.com/synthetics/api_tests/) and browser tests map like this.
Obzly's checks need a [control plane](/docs/deploy/multi-site/) and at least one
[probe](/docs/deploy/probe/) that you run.

| Datadog test | Obzly check |
| --- | --- |
| HTTP | HTTP/API |
| SSL | TLS certificate |
| TCP, DNS, ICMP | The same |
| Multistep API | HTTP with several steps |
| UDP, WebSocket, gRPC | None |
| Browser, page loads only | Browser |
| Browser, with clicks or sign-in | None |

Private locations become probe groups. To test from outside your network, run a probe in another region or
cloud. Keep monitors in YAML from the start with [import and export](/docs/how-to/synthetics/#import-and-export-yaml).

## 7. Move users and sign-in

Datadog uses [SAML](https://docs.datadoghq.com/account_management/saml/); Obzly uses OIDC. Your
identity provider very likely does both, so create a new OIDC application beside the SAML one.

1. Connect it under [SSO and SCIM](/docs/how-to/sso-scim/), and map groups to project roles.
2. Turn on SCIM if you use Okta or Microsoft Entra ID.
3. Ask people to sign in early. Everyone sets up Obzly's MFA once, unless you trust the provider's.

API keys don't move. Create new ones.

## 8. Cut over

Move one team at a time, starting with one that wants to:

1. Its alerts page from Obzly. Datadog's go to a quiet channel.
2. Its runbooks link to Obzly.
3. After two weeks without a surprise, remove the Datadog exporter from its collectors and uninstall the
   Agent.

Datadog's history stays there; Obzly has no importer for it. Keep read access until its retention ends, or
until Obzly has as many days as you search in practice. For logs you must keep longer, use a
[log archive](https://docs.datadoghq.com/logs/log_configuration/archives/) in your own bucket.

### Rollback

Until you remove the Datadog exporter, going back means pointing the alerts at Datadog again. After that,
put the exporter back: the applications send OTLP to your collector and don't change. Keep the Agent's
configuration and the monitors' JSON until the contract ends.

## Checklist

- [ ] The list of features with no equivalent is accepted by the people who use them
- [ ] Both systems receive the same data, and an hour has been compared
- [ ] Used dashboards rebuilt; unused ones dropped
- [ ] Alerts compared side by side before anyone is paged from Obzly
- [ ] Synthetics run from at least two probes
- [ ] SSO, roles and a break-glass admin work
- [ ] Obzly has the history you need before Datadog is switched off
