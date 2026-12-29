---
title: Monitoring Obzly
description: Scrape Obzly's own Prometheus metrics, load its alert rules and Grafana dashboard, and read its self-traces.
---

Every Obzly role serves Prometheus metrics on an internal port, the
[`deploy/observability`](https://github.com/obzly/obzly/tree/main/deploy/observability) directory
has SLO alert rules and a ready Grafana dashboard, and each Site samples its own requests and
background work as traces in a system project.

## Metrics endpoint

Every process (`all`, `api`, `worker`, `control-plane`, `broker`, `querier`) serves `/metrics` on a
listener separate from the UI and API port:

| Setting | Default | Notes |
| --- | --- | --- |
| `METRICS_ADDR` | `:9464` (`127.0.0.1:9464` when `ENV_MODE=development`) | `host:port`, or `off` to disable. Must differ from `HTTP_PORT` and `OTLP_GRPC_PORT`. |

:::caution
Keep the metrics port private: don't publish it on a public load balancer. The control plane never
proxies it.
:::

The [Kubernetes manifests](/docs/deploy/kubernetes-eks/) expose it as a `metrics` container port
with `prometheus.io/scrape|port|path` pod annotations and no Service. The
[Helm chart](/docs/deploy/helm/) can create a Prometheus Operator PodMonitor for every tier
(`metrics.serviceMonitor`). With Docker Compose, scrape each service's `:9464/metrics`.

## Self-tracing

Each Site records a sample of its own HTTP requests, OTLP gRPC calls and background passes as
traces in a reserved project, **Obzly (system)**. The project is created automatically and visible
only to global admins. Open it in the Traces view to see which routes or background passes are
slow.

- `SELF_TRACING_SAMPLE_RATE` sets the sampled fraction: default `0.01`, `0` turns it off.
- Spans carry the route template and status only, never query strings or headers.
- They are kept for 7 days.
- The control plane does not trace itself.

## Alert rules

[`prometheus/obzly-rules.yaml`](https://github.com/obzly/obzly/blob/main/deploy/observability/prometheus/obzly-rules.yaml)
holds recording rules and alerts for these SLOs:

- ingest acknowledgement p99 under 500 ms;
- ingest to queryable p95 under 2 minutes;
- query p95 under 5 s;
- compaction and upload backlog.

It also alerts on failed segment flushes (those rows are lost), object storage errors, a filling or
lagging ingest buffer, failing query fragments or executors, a saturated Postgres pool, alert
notifications given up after every retry, integrity audits that failed or stopped running, and a
broker Raft log over 30% of the broker's memory limit (`ObzlyBrokerRaftLogLarge`, from
`obzly_broker_raft_log_bytes` and `obzly_broker_memory_limit_bytes`). A broker replays those logs
into memory when it starts, so a large one can leave it restarting in a loop; see
[broker memory](https://github.com/obzly/obzly/blob/main/docs/runbooks/broker-memory.md).

These rules don't cover [real user monitoring](/docs/how-to/real-user-monitoring/#no-data). To see refused
visitor data, chart `obzly_rum_requests_total{result}` on a Site and
`obzly_rum_relay_requests_total{site,result}` on the control plane.

Load it with Prometheus `rule_files:`, or wrap the `groups:` list in a `PrometheusRule` for the
Prometheus Operator.

From v1.3.9, `ObzlyIngestBufferBehind` warns when the oldest batch in a buffer has waited over 45
minutes (`obzly_jetstream_stream_oldest_batch_age_seconds`; up to `INGEST_L0_MAX_AGE` is normal).
Compressed batches fill a buffer slowly, so it can be far behind and still look nearly empty.

From v1.3.8, watch `obzly_scratch_disk_used_bytes` against `obzly_scratch_disk_limit_bytes`, the
share of a pod's data volume in use, and `obzly_duckdb_reopened_total`. The second counts query
databases replaced after an internal DuckDB error: Obzly recovers by itself, but if it keeps rising,
one query keeps breaking it, and the log line `DuckDB invalidated a database` has the error.

## Grafana dashboard

[`grafana/obzly-overview.json`](https://github.com/obzly/obzly/blob/main/deploy/observability/grafana/obzly-overview.json)
is a starting dashboard covering:

- **Ingest**: accepted rows, ack p99, status codes, JetStream buffer batches and fill.
- **Segment writer**: rows in memory, ingest to queryable, rows lost to failed flushes.
- **Object storage and catalog**: request rate and latency, upload lag, compaction backlog.
- **Queries**: p95, segment reads by source, cold cache hit ratio, bytes scanned.
- **Distributed query**: fragments by location and result, fragment duration, executors seen and
  retries, planned bytes per query, queries refused by the scan budget, executor load.
- **Background tasks**: time since last success, pass duration.
- **Runtime**: DuckDB memory, Go heap, Postgres pool, CPU.
- **Alerting, access and integrity**: notifications by result, rule-to-notification p95,
  authorization decisions, the last integrity audit.

Import it in Grafana and pick your Prometheus data source. The SLO panels use the recording rules
above, so load those first.

:::note
`obzly_catalog_*`, `obzly_jetstream_*` and `obzly_integrity_audit_*` are cluster-wide values that
every replica reports, so aggregate them with `max()`, not `sum()`.
:::

## Health checks

**Obzly settings → Health** checks Obzly itself on each Site (from v1.3.1); a control plane shows
every Site. The checks are:

| Area | Checks |
| --- | --- |
| Processes | Replicas, Memory, Disk |
| Data path | Ingest, Ingest buffer, Queries, Compaction, Uploads to object storage, Stored data |
| Dependencies | Database connections, Valkey, Object storage |
| Limits and delivery | Metric label index, Alert delivery |

**Alerts are on by default:** when a check fails for 5 minutes, every channel open to all projects
is notified. Choose other channels, or none, on the same page. A Site that is completely down can't
report itself, so keep an outside check on it too.

From v1.3.3, problems that went away by themselves don't alert, such as a lost Spot instance, a
single restart or a short blip. The page still shows them, marked *Not alerting*. Valkey, failed
queries, refused ingest and object storage errors alert only when they happen in at least 3 of the
last 10 minutes. A channel with **Send Obzly health alerts** cleared gets none; see
[notification channels](/docs/how-to/alerts/#2-add-a-notification-channel).

## Health endpoints

For checks from outside, use the endpoint that matches what the checker does:

| Endpoint | Use it for | Fails with `503` when |
| --- | --- | --- |
| `/api/v1/system/health` | Uptime monitors | Postgres doesn't answer (from v1.3.10) or the disk is over 95% full |
| `/api/v1/system/ready` | Load balancers and readiness probes | The instance is shutting down or its disk is over 95% full |
| `/api/v1/system/live` | Liveness probes and anything else that restarts Obzly | The server doesn't answer |

Don't restart on `/system/health`: a database outage would restart every replica at once.

## Upgrade status

**Obzly settings → Updates** lists each deployment (on a control plane, the control plane and
every Site) with its version and whether it is **Ready for the next version**. Expand a row for
the full upgrade status: schema state, segments waiting to be rewritten or uploaded, ingest buffer
lag, broker replicas and the last integrity audit. Check it before each deploy; see
[Upgrade](/docs/operations/upgrade/).

**Obzly settings → Overview** shows each deployment's health, CPU, memory and disk, and the data
ingested and stored, per Site on a control plane.
