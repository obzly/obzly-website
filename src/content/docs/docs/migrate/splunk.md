---
title: Migrate from Splunk to Obzly
description: Move logs, metrics and traces from Splunk to Obzly - collectors for forwarders and HEC, SPL to search and SQL, alerts, tests, SSO, cut-over and rollback.
---
<!-- Source: src/data/compare/splunk.ts, docs/how-to/explore-logs.md, docs/reference/log-query-api.md, docs/how-to/alerts.md, docs/how-to/synthetics.md, docs/how-to/sso-scim.md; Splunk facts from the linked pages, read 22 December 2026 -->

"Splunk" may mean the platform (Enterprise or Cloud, for logs with SPL), Observability Cloud (metrics
and traces), or both. This guide covers both. The log platform is the larger job, because of forwarders
and SPL.

Read [Obzly vs Splunk](/compare/splunk/) first if you are still deciding. Facts about Splunk here come
from its own documentation, read on 22 December 2026.

## What has no equivalent

Splunk is ahead in all of these:

- **SPL.** Obzly has a search bar and SQL. It has no `transaction`, no lookups, no data models and no
  scheduled summary indexes.
- **Security products and apps.** Obzly is not a SIEM, and has nothing like Splunkbase. Keep Splunk for
  security, if that is what it does for you, and move observability only.
- **Indexing at very large scale on your own hardware.** Clustered indexers with SmartStore are far more
  proven than Obzly.
- **SignalFlow** streaming analytics and [AlwaysOn Profiling](https://help.splunk.com/en/splunk-observability-cloud/monitor-application-performance/alwayson-profiling).
- [**RUM**](https://help.splunk.com/en/splunk-observability-cloud/digital-experience-monitoring/real-user-monitoring/introduction-to-splunk-rum)
  **for mobile apps.** Obzly's [real user monitoring](/docs/how-to/real-user-monitoring/) is for websites,
  with its own script.
- **Scripted browser tests.** Obzly's browser check opens one page.
- **SAML and LDAP** sign-in. Obzly supports OIDC only.

## What maps to what

| Splunk | Obzly | How it moves |
| --- | --- | --- |
| Index | [Project](/docs/best-practices/multi-tenancy/), with its own retention and access | Create one for each group of readers |
| `host`, `source`, `sourcetype` | Attributes, such as `host_name` and `com_splunk_sourcetype` | Set by the collector |
| Universal forwarder | OpenTelemetry Collector on the host | Run beside it, then replace it |
| HTTP Event Collector (HEC) | Collector with a `splunk_hec` receiver | Change the URL that senders use |
| Field extractions | [Log parsing and promoted fields](/docs/how-to/promoted-fields/) | Send JSON, or parse in the collector |
| SPL searches | Search bar and SQL | Rewrite |
| Dashboards | [Dashboards](/docs/how-to/dashboards/) | Rebuild |
| Saved searches with alerts, detectors | [Alert rules](/docs/how-to/alerts/) | Rebuild |
| APM and infrastructure metrics | Traces and metrics | Add an exporter |
| Synthetic uptime and API tests | [Synthetics](/docs/how-to/synthetics/) checks | Recreate |
| Roles limited to indexes | Project roles | Through OIDC groups or SCIM |

## 1. Install and size

Install a Site with [Helm](/docs/deploy/helm/), using a
[reference architecture](/docs/architectures/). Your daily ingest is on Splunk's license usage page, which
counts raw data, and so does Obzly's sizing table.

Map indexes to projects before you send anything. If an index holds logs from services that call each
other, keep them in one project.

## 2. Send to both

### Services on the Splunk OpenTelemetry Collector

Splunk's collector is a distribution of the OpenTelemetry Collector. Its
[default agent configuration](https://github.com/signalfx/splunk-otel-collector/blob/main/cmd/otelcol/config/collector/agent_config.yaml)
sends traces, metrics and logs through separate exporters. Add one for Obzly to each pipeline, and leave
the rest alone:

```yaml title="add-to-agent_config.yaml"
exporters:
  otlp_http/obzly:
    endpoint: https://obzly.harborline.example
    headers:
      X-API-Key: ${env:OBZLY_API_KEY}
    sending_queue:
      batch:
        max_size: 2500
        min_size: 1000
        flush_timeout: 5s
        sizer: items
```

Then add `otlp_http/obzly` to the `exporters` list of the `traces`, `metrics` and `logs` pipelines. The
batch settings here belong to this exporter only, so they don't change what Splunk receives.

### Applications that send to HEC

Put a collector with the
[`splunk_hec` receiver](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/receiver/splunkhecreceiver)
in front of Splunk. Applications keep their client library, and only the URL changes:

```yaml title="collector-hec.yaml"
receivers:
  splunk_hec:
    endpoint: 0.0.0.0:8088

processors:
  batch:
    send_batch_size: 2500
    send_batch_max_size: 2500

exporters:
  splunk_hec:
    endpoint: https://splunk.harborline.example:8088/services/collector
    token: ${env:SPLUNK_HEC_TOKEN}
  otlp_http/obzly:
    endpoint: https://obzly.harborline.example
    headers:
      X-API-Key: ${env:OBZLY_API_KEY}

service:
  pipelines:
    logs:
      receivers: [splunk_hec]
      processors: [batch]
      exporters: [splunk_hec, otlp_http/obzly]
```

- The receiver stores `source`, `sourcetype`, `index` and `host` as `com.splunk.source`,
  `com.splunk.sourcetype`, `com.splunk.index` and `host.name`. In Obzly these are `com_splunk_source`,
  `com_splunk_sourcetype`, `com_splunk_index` and `host_name`.
- This configuration accepts any caller that can reach port `8088`, and sends everything to Splunk with
  one token. Keep it on a private network. If you separate senders by token, run one receiver for each.
- HEC events have no log level, so Obzly stores them as `info`. If your events are JSON with a `level`,
  turn on [log parsing](/docs/how-to/promoted-fields/#fields-from-log-messages), and Obzly uses that.

### Hosts with universal forwarders

Run an OpenTelemetry Collector beside the forwarder and let both read the same files. The forwarder's
work doesn't change:

```yaml title="collector-files.yaml"
extensions:
  file_storage:
    directory: /var/lib/otelcol

receivers:
  file_log:
    include:
      - /var/log/checkout/*.log
    start_at: end
    storage: file_storage
    include_file_path: true
    resource:
      service.name: checkout

processors:
  resourcedetection:
    detectors: [system]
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
      processors: [resourcedetection, batch]
      exporters: [otlp_http/obzly]
```

Take the list of files from the forwarder's `inputs.conf`. For generated configurations, see
[Linux and Docker hosts](/docs/how-to/linux-and-docker-hosts/) and
[Kubernetes](/docs/how-to/kubernetes-otel-collector/).

Forwarders can also
[send raw data to another system over TCP](https://help.splunk.com/en/splunk-enterprise/forward-and-process-data/forwarding-and-receiving-data/10.0/perform-advanced-configuration/forward-data-to-third-party-systems),
but the copy arrives without `sourcetype`, and choosing what to send needs a heavy forwarder. Use it only
where you can't install a collector.

## 3. Translate searches

| SPL | Obzly |
| --- | --- |
| `index=checkout error timeout` | Open the project, then `level:error timeout` |
| `sourcetype=nginx status>=500` | `com_splunk_sourcetype:nginx status>=500`, with `status` promoted as a number |
| `... \| stats count by host` | Group by `host_name` in Logs |
| `... \| timechart count by level` | The volume chart, grouped by level |
| `... \| rex` | Parse in the collector, or a regular expression in SQL |
| `... \| transaction session_id` | None. Filter on the ID, or use a trace |

Matching is case-sensitive in Obzly, except for `level`. In Splunk it isn't, so check searches that
return less than you expect.

For anything with calculations, use [SQL mode](/docs/reference/log-query-api/#sql-mode):

```sql
SELECT date_trunc('hour', timestamp) AS hour, level, count(*) AS lines
FROM logs
GROUP BY hour, level
ORDER BY hour
```

Save the searches a team uses often. Before you translate any, look at which saved searches ran in the
last month. Most won't be worth moving.

## 4. Rebuild dashboards and alerts

There is no importer for Splunk dashboards, SPL alerts or SignalFlow detectors.

| Splunk | Obzly rule |
| --- | --- |
| Search alert, number of results | **Logs (count)** |
| Search alert, with `stats` and `where` | **Logs (count)** by a field, or a SQL rule |
| Detector on a metric | **Metrics (PromQL)** |
| APM detector for errors or latency | **Traces** |
| Detector with sudden change or historical anomaly | None for metrics. **Log patterns** for messages |

Alerts go to webhook, Slack, PagerDuty and email. Send them to a test channel and compare with Splunk's for
a week or two. [Alert design](/docs/best-practices/alert-design/) helps you decide what to leave behind.

## 5. Move synthetic tests

Uptime tests over HTTP become HTTP/API checks, and port tests become TCP checks. API tests become HTTP
checks with several steps. A browser test that only loads a page becomes a Browser check; one with clicks
has no equivalent. Splunk's
[private runners](https://help.splunk.com/en/splunk-observability-cloud/monitor-end-user-experience/synthetic-monitoring/advanced-test-configurations/private-locations)
become [probes](/docs/deploy/probe/). Obzly's checks need a [control plane](/docs/deploy/multi-site/).

## 6. Move users and sign-in

Splunk signs people in with SAML, or LDAP on Enterprise. Create an OIDC application for Obzly at the same
identity provider, map the groups that had Splunk roles to project roles, and turn on
[SCIM](/docs/how-to/sso-scim/#scim-20-provisioning) if you use Okta or Microsoft Entra ID. If you have LDAP
only, you need an OIDC provider in front of it.

## 7. Cut over

1. Move one team. Its alerts page from Obzly, and its runbooks link there.
2. After two quiet weeks, remove the Splunk exporters from its collectors, or stop its forwarders.
3. Repeat for the next team. Reduce the Splunk license when it is up for renewal, not before.

Obzly has no importer for Splunk's history. Keep Splunk searchable until its retention ends. If logs must be
kept for years, agree with your auditors where the old ones live before you shut anything down.

### Rollback

While both receive data, going back is a change of alert routing. Later, add the Splunk exporter to the
collector again. Keep forwarder packages, `inputs.conf` and `outputs.conf` in version control until the
license ends.

## Checklist

- [ ] Security use cases stay in Splunk, or have another home
- [ ] Every index is mapped to a project, with an owner and a retention
- [ ] Forwarder, HEC and OpenTelemetry sources all reach both systems
- [ ] Line counts per host and hour were compared
- [ ] Used searches translated and checked for upper and lower case
- [ ] Alerts compared side by side before anyone is paged from Obzly
- [ ] OIDC sign-in works; roles match the old index permissions
- [ ] Old history stays readable for as long as policy requires
