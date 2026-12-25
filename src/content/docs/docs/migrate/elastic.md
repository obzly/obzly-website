---
title: Migrate from Elastic to Obzly
description: Move observability from Elasticsearch and Kibana to Obzly - Beats and Elastic Agent to OpenTelemetry, KQL and ES|QL to search and SQL, alerts and cut-over.
---
<!-- Source: src/data/compare/elastic.ts, docs/how-to/grafana-promql.md, docs/reference/log-query-api.md, docs/how-to/alerts.md, docs/how-to/synthetics.md, docs/how-to/sso-scim.md; Elastic facts from the linked pages, read 22 December 2026 -->

This guide moves logs, metrics and traces. If the same Elasticsearch cluster also serves product search
or security, leave those there. Obzly is not a search engine for applications, and not a SIEM.

Read [Obzly vs Elastic](/compare/elastic/) first if you are still deciding. Facts about Elastic here come
from its own documentation, read on 22 December 2026.

## What has no equivalent

Elastic is ahead in all of these:

- **Full-text search**, with analyzers, relevance and fuzzy matching. Obzly finds the exact text you type,
  and upper and lower case matter.
- **Machine learning**: anomaly detection, forecasting and log categorisation. Obzly groups logs into
  patterns and alerts on new or spiking ones, and that is all.
- [Universal Profiling](https://www.elastic.co/docs/solutions/observability/infra-and-hosts/universal-profiling).
- **Custom data from the browser.** Obzly has [real user monitoring](/docs/how-to/real-user-monitoring/), but
  it needs Obzly's own script and has no source maps, custom attributes or user ids.
- **Scripted browser monitors.** Obzly's browser check opens one page.
- **SAML and Kerberos** sign-in. Obzly supports OIDC only.
- **A managed service**, and Elastic's large catalogue of integrations and connectors.

## What maps to what

| Elastic | Obzly | How it moves |
| --- | --- | --- |
| Space, data stream namespace | [Project](/docs/best-practices/multi-tenancy/) | Create one for each group of readers |
| Index lifecycle management | Retention per signal, plus [bucket lifecycle rules](/docs/best-practices/retention-and-sampling/#move-old-data-to-a-cheaper-class) | Set per project |
| Filebeat, Metricbeat, Elastic Agent | OpenTelemetry Collector | Run beside them, then replace |
| EDOT Collector and SDKs | The same, with another exporter | Add an exporter |
| Elastic APM agents | OpenTelemetry SDKs | Re-instrument, service by service |
| Ingest pipelines, Logstash filters | Collector processors, [log parsing](/docs/how-to/promoted-fields/) | Rewrite |
| ECS field names | OpenTelemetry names with underscores | See [Names](#names-change) |
| KQL, ES\|QL | Search bar, SQL, PromQL | Rewrite |
| Kibana dashboards and Lens | [Dashboards](/docs/how-to/dashboards/) | Rebuild |
| Kibana rules and connectors | [Alert rules and channels](/docs/how-to/alerts/) | Rebuild |
| Synthetics lightweight monitors | [Synthetics](/docs/how-to/synthetics/) checks | Recreate |

## 1. Install and size

Install a Site with [Helm](/docs/deploy/helm/), using a
[reference architecture](/docs/architectures/). For the size, use raw log volume per day, before indexing.
The size of your indices isn't the same number: it depends on mappings, replicas and compression.

## 2. Send to both

### Services on OpenTelemetry

[EDOT](https://www.elastic.co/docs/reference/opentelemetry) is Elastic's distribution of the OpenTelemetry
Collector and SDKs. Add an exporter for Obzly beside the one you have. This complete example uses the
[`elasticsearch` exporter](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/exporter/elasticsearchexporter):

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
  elasticsearch:
    endpoints: [https://elasticsearch.harborline.example:9200]
    api_key: ${env:ELASTIC_API_KEY}
  otlp_http/obzly:
    endpoint: https://obzly.harborline.example
    headers:
      X-API-Key: ${env:OBZLY_API_KEY}

service:
  pipelines:
    logs:
      receivers: [otlp]
      processors: [batch]
      exporters: [elasticsearch, otlp_http/obzly]
    traces:
      receivers: [otlp]
      processors: [batch]
      exporters: [elasticsearch, otlp_http/obzly]
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [elasticsearch, otlp_http/obzly]
```

If you use an EDOT configuration already, keep its Elastic part exactly as it is, and add only
`otlp_http/obzly` to each pipeline that receives OTLP data.

### Services on Elastic APM agents

Replace the agent with the OpenTelemetry SDK, one service at a time. The EDOT collector's
[receiver for APM agents](https://www.elastic.co/docs/reference/edot-collector/components/elasticapmintakereceiver)
exists to store their data in Elastic's own format, so don't plan on it as a bridge. Until every service in
a call chain is changed, check that both kinds pass the W3C `traceparent` header, or traces will be split.

### Hosts on Filebeat or Elastic Agent

Filebeat writes to
[one output at a time](https://www.elastic.co/docs/reference/beats/filebeat/configuring-output), so it can't
send to Obzly as well. Run an OpenTelemetry Collector beside it, and let both read the same files:

```yaml title="collector-files.yaml"
extensions:
  file_storage:
    directory: /var/lib/otelcol

receivers:
  file_log:
    include:
      - /var/log/checkout/*.json
    start_at: end
    storage: file_storage
    include_file_path: true
    resource:
      service.name: checkout
    operators:
      - type: json_parser
        parse_from: body
        parse_to: attributes
        severity:
          parse_from: attributes["log.level"]
        timestamp:
          parse_from: attributes["@timestamp"]
          layout_type: gotime
          layout: 2006-01-02T15:04:05.999Z07:00
      - type: move
        from: attributes.message
        to: body

processors:
  batch:
    send_batch_size: 2500
    send_batch_max_size: 2500

exporters:
  otlp_http/obzly:
    endpoint: https://obzly.harborline.example
    headers:
      X-API-Key: ${env:OBZLY_API_KEY}

service:
  extensions: [file_storage]
  pipelines:
    logs:
      receivers: [file_log]
      processors: [batch]
      exporters: [otlp_http/obzly]
```

This example reads logs written in ECS JSON: `message` becomes the log message, `log.level` its level and
`@timestamp` its time. The other fields become attributes. For containers and system
logs, take a generated configuration instead: [Kubernetes](/docs/how-to/kubernetes-otel-collector/) or
[Linux and Docker hosts](/docs/how-to/linux-and-docker-hosts/).

### Prometheus

If Prometheus writes to Elastic, add Obzly as a second target. Prometheus sends to every entry in the list:

```yaml title="prometheus.yml"
remote_write:
  # Keep your existing Elastic target here.
  - url: https://obzly.harborline.example/api/v1/write
    authorization:
      credentials: YOUR_API_KEY
```

## Names change

Obzly stores names with underscores and without a `resource.` prefix. Many ECS fields have an OpenTelemetry
name that is close, but not always the same:

| ECS | From OpenTelemetry, in Obzly |
| --- | --- |
| `log.level` | `level` |
| `service.name` | `service_name` |
| `trace.id` | `trace_id` |
| `host.name` | `host_name` |
| `kubernetes.pod.name` | `k8s_pod_name` |
| `kubernetes.namespace` | `k8s_namespace_name` |
| `http.response.status_code` | `http_response_status_code` |
| `url.path` | `url_path` |

Write your own table for the 20 fields your team searches, before you translate any query.

## 3. Translate searches

| Elastic | Obzly |
| --- | --- |
| KQL `log.level: "error" and service.name: "checkout"` | `level:error service_name:checkout` |
| KQL `message: "connection refused"` | `"connection refused"` |
| KQL `http.response.status_code >= 500` | `http_response_status_code>=500`, with the field promoted as a number |
| KQL `not url.path: "/healthz"` | `NOT url_path="/healthz"` |
| ES\|QL `STATS count = COUNT(*) BY log.level` | `SELECT level, count(*) AS n FROM logs GROUP BY level` in SQL mode |
| ES\|QL `PROMQL` command | PromQL in Metrics or a dashboard |

:::note[Case matters]
Obzly matches text exactly, except for `level`. In Elasticsearch, a search in a text field usually ignores
case. A search for `Timeout` won't find `timeout`.
:::

[Promote](/docs/how-to/promoted-fields/) the few fields you filter on most. A project has 12 slots.

## 4. Rebuild dashboards and alerts

Obzly doesn't import Kibana dashboards. Rebuild the ones people opened last month: PromQL for metrics,
search or SQL for logs.

| Kibana rule | Obzly rule |
| --- | --- |
| Log threshold, custom threshold on logs | **Logs (count)** |
| Metric threshold | **Metrics (PromQL)** |
| APM latency, failed transaction rate | **Traces**, or a ratio in PromQL |
| ES\|QL rule | A SQL rule |
| Anomaly detection | None. **Log patterns** covers new and spiking messages |

Channels are webhook, Slack, PagerDuty and email. All are included; there is no license tier.

## 5. Move uptime monitors

HTTP, TCP and ICMP monitors map directly to Obzly checks. TLS and DNS have check types of their own. A
browser monitor that only loads a page becomes a Browser check; a scripted journey has no equivalent.
[Private locations](https://www.elastic.co/docs/solutions/observability/synthetics/monitor-resources-on-private-networks)
become [probes](/docs/deploy/probe/) that you run. Obzly's checks need a
[control plane](/docs/deploy/multi-site/).

## 6. Move users and sign-in

Create an OIDC application at your identity provider and connect it under
[SSO and SCIM](/docs/how-to/sso-scim/). Map the groups that gave access to a space to roles on a project.
Obzly's roles stop at the project: it has no field-level or document-level security. If you used those to
hide part of an index, put that data in a separate project.

## 7. Cut over

1. Let both run until Obzly holds the days you search in practice. Two to four weeks is typical for logs.
2. Move one team at a time: alerts first, then runbooks, then the bookmarks.
3. Remove the Elastic exporter, Beats and agents from that team's hosts.
4. Shrink the cluster as indices expire. Take a last snapshot before you remove it.

Obzly has no importer for data in Elasticsearch. The old data stays there until its retention ends, or in a
snapshot that needs an Elasticsearch cluster to read.

### Rollback

Until step 3, going back is a change of alert routing. After it, add the `elasticsearch` exporter again, or
start Beats again. Keep saved objects exported from Kibana, and the ingest pipelines, until the cluster is
gone.

## Checklist

- [ ] Product search and security data stay out of this move
- [ ] A table of your 20 most used fields, with old and new names
- [ ] Hosts, containers, services and Prometheus all reach both systems
- [ ] Line counts per service and hour were compared
- [ ] Searches checked for upper and lower case
- [ ] Data that had field-level or document-level security has its own project
- [ ] Alerts compared side by side before anyone is paged from Obzly
- [ ] A final snapshot is stored, and someone knows how to read it
