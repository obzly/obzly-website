---
title: Configuration
description: "Every environment variable Obzly reads at startup, with its default and what it controls: ingest, storage, queries, sign-in, retention and MCP."
---

Obzly is configured entirely through environment variables read at startup. Where you set them
depends on how you deploy:

- **Docker Compose**: the service's `environment:` block or the `.env` file next to
  `docker-compose.yml` (see [Docker Compose](/docs/getting-started/docker-compose/)).
- **Helm**: the chart's `config` and `secrets` values (see [Helm](/docs/deploy/helm/)).
- **Plain Kubernetes manifests**: the ConfigMap and Secret (see
  [Kubernetes (EKS)](/docs/deploy/kubernetes-eks/)).

Settings marked **required** stop the process at startup when they are missing.

:::note
Per-project settings (retention, sampling, [promoted fields](/docs/how-to/promoted-fields/),
quotas and rate limits) are set in the UI or the API, not here. So are SSO connectors, SSO group
mappings, MFA policy and SCIM tokens (see [SSO & SCIM](/docs/how-to/sso-scim/)), and email (SMTP)
and notification channels (see [below](#email-and-notification-channels)).
:::

## Core

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_DSN` | **required** (not on `broker`) | Postgres connection string: `host=... user=... password=... dbname=... port=5432 sslmode=require`. Brokers never open the database |
| `ENV_MODE` | **required** | `production` or `development`. Development serves Swagger, allows CORS and binds to 127.0.0.1 |
| `SERVICE_MODE` | `all` | `all`, `api`, `worker`, `broker`, `querier` or `control-plane`. See [Roles](#roles) |
| `HTTP_PORT` | `4005` | UI, REST API and OTLP/HTTP (`/v1/logs`, `/v1/traces`, `/v1/metrics`) |
| `OTLP_GRPC_PORT` | `4317` | OTLP/gRPC receiver |
| `OTLP_GRPC_TLS_CERT_FILE`, `OTLP_GRPC_TLS_KEY_FILE` | empty (plaintext) | PEM certificate and key the OTLP/gRPC receiver serves TLS 1.2+ with; set both or neither. Re-read when the files change, so cert-manager rotation needs no restart. Set them whenever port 4317 is reachable without a TLS-terminating proxy, since API keys travel in the request |
| `METRICS_ADDR` | `:9464` | Prometheus `/metrics` listener (`off` disables it). Keep it internal |
| `LOGS_DATA_DIR` | `/obzly-data/segments` | Local segments, caches and (in `all` mode) the embedded broker's store |
| `ADMIN_EMAIL` | `admin` (`superadmin` on a control plane) | The bootstrap super-admin's login. Changing it renames the existing account |
| `PUBLIC_URL` | from the request | The browser-facing origin, for example `https://obzly.harborline.example`. Used for OAuth metadata and tokens for MCP clients, links in MCP results, and the link in invite emails: without it no invite email is sent, and the inviter shares the link instead. **Required on a control plane**, where it is also the `iss` of every assertion it signs |
| `TRUSTED_PROXIES` | none | CIDRs of load balancers whose `X-Forwarded-For` is trusted. Set it behind any proxy |
| `RUM_PUBLIC_HOSTS` | none | From v1.3.7. Comma-separated host names published to website visitors for [real user monitoring](/docs/how-to/real-user-monitoring/), on a control plane or a single install. On them only the RUM script, its data paths and the health check answer; sign-in, the API and the UI are `404`. Names only, and never `PUBLIC_URL`'s own: anything else stops the start. The public load balancer must route only these names to Obzly |
| `SHUTDOWN_DRAIN_SECONDS` | `0` | Seconds an HTTP replica keeps serving after SIGTERM with readiness failing. Use `15` behind a load balancer |
| `SHUTDOWN_REQUEST_GRACE_SECONDS` | `180` | Then, after flushing its buffered rows, how long a stopping replica lets running requests finish (a Logs query runs up to 170 s). Set the pod's termination grace above drain + this + 45 s, for example 240 |
| `SELF_TRACING_SAMPLE_RATE` | `0.01` | Fraction of the replica's own requests and background passes traced into the system project. `0` turns it off |
| `WEBSITE_URL` | empty | Product website linked from the UI |
| `APP_VERSION` | `dev` | Set by the image build. Shown in Settings → Updates and Site info |
| `MCP_WRITE_ENABLED` | `false` | Whether [MCP](/docs/how-to/mcp/#write-tools) clients can be given write access (create and end silences, create dashboards, add panels). While `false`, every access token and connected app is read-only, including ones granted write access earlier, and the option isn't offered |
| `MCP_ACTIVITY_RETENTION_DAYS` | `90` | MCP activity entries in the audit log (one per tool call, resource read or write) older than this are deleted daily. Other audit entries are kept |
| `UPDATE_CHECK` | `true` | **Obzly settings → Updates** asks GitHub for the latest Obzly release (an anonymous request, cached 6 hours). `false` turns it off, for example on an air-gapped deployment |
| `API_MAX_BODY_MB` | `5` | Largest request body on `/api/v1` routes. Log receiving, OTLP and remote write keep their own limits |
| `BACKEND_ROOT_PATH` | working directory | Where `migrations/` is found |

## Valkey

Valkey holds caches, rate limits and leases only. Nothing in it needs a backup. Ingest keeps going
while Valkey is unreachable: calls give up after 300 ms, projects and API keys a replica resolved in
the last 30 seconds come from its memory, and workers keep the shards they hold.

| Variable | Default | Description |
| --- | --- | --- |
| `VALKEY_HOST`, `VALKEY_PORT` | **required** | |
| `VALKEY_USERNAME`, `VALKEY_PASSWORD` | empty | |
| `VALKEY_IS_SSL` | `false` | |

## Object storage

| Variable | Default | Description |
| --- | --- | --- |
| `OBJECT_STORAGE_URL` | empty (local disk only) | `s3://bucket?region=...`, `gs://bucket` (Google Cloud Storage) or `azblob://container?storage_account=account` (Azure Blob). For MinIO: `s3://bucket?endpoint=http://minio:9000&region=us-east-1&use_path_style=true&disable_https=true&hostname_immutable=true`. Any other scheme stops the process at start. `gs://` and `azblob://` need v1.3.6. **Required for the HA shape**, because replicas read segments other replicas wrote |
| `COLD_CACHE_MAX_SIZE_MB` | `20000` | Local cache of segments downloaded back from object storage. Least recently used segments are evicted first. From v1.3.3 it takes at most 70% of its volume, and a download that would leave less than 10% free evicts older files first. Under `SCRATCH_DISK_LIMIT` it takes at most its part of that |
| `SCRATCH_DISK_LIMIT` | empty (the chart sets it to each pod's `dataSizeLimit`: `api`, `worker`, and `querier` without persistence) | From v1.3.8. The size of the data volume, such as `20Gi`, for a pod that can't see it: an `emptyDir` shows the node's whole disk, and the pod is evicted for passing its `sizeLimit`. The segment cache, temporary query files and kept query results stay under it together, and a query that needs more fails and asks for a narrower time range. Set it with your own manifests. Leave it empty where the volume holds the only copy of the segments (no object storage) |

Credentials come from each cloud's own SDK, so you need no key where the platform gives the process an
identity:

| Storage | Without keys | With keys |
| --- | --- | --- |
| S3, MinIO | IRSA, EKS Pod Identity, the instance role | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` |
| Google Cloud Storage | GKE Workload Identity, the VM's service account | `GOOGLE_APPLICATION_CREDENTIALS`: the path of a mounted key file |
| Azure Blob | AKS workload identity, or a managed identity (`AZURE_CLIENT_ID` picks a user-assigned one) | `AZURE_STORAGE_ACCOUNT` with `AZURE_STORAGE_KEY`; or `AZURE_STORAGE_CONNECTION_STRING`; or `AZURE_STORAGE_SAS_TOKEN` |

Before you use a bucket or container:

- **Create it.** Obzly never creates one. Changing the address later doesn't move what is stored.
- **Soft delete**: compaction rewrites and deletes objects all day. New Cloud Storage buckets, and
  storage accounts created in the Azure portal, keep deleted data for 7 days and bill for it. Either
  use that window for [restores](/docs/operations/backup-restore/#object-storage), or turn it off.
- **Storage class**: keep new objects in Standard (Azure: Hot). The colder classes charge for reads and
  early deletion.
- **Azure**: use a general-purpose v2 account without hierarchical namespace.
- **Lifecycle rules** can match the key's prefix on every store:
  `<stream>/<project>/<yyyy>/<mm>/<dd>/`. The `obzly-*` object tags exist on S3 only.

## Ingest buffer (JetStream) and brokers

| Variable | Default | Description |
| --- | --- | --- |
| `INGEST_BUFFER` | `valkey` (no buffer) | `jetstream`: a batch is acknowledged once the brokers hold it. In `all` mode the broker runs in-process |
| `NATS_URL` | empty | The broker cluster's client URL(s), comma-separated. Set on `api`, `worker` and `querier` |
| `NATS_FOLLOW_ZONE` | `false` (`true` in the Helm chart with three brokers) | From v1.3.9, on `api` and `worker`: stay on the broker that the Service at `NATS_URL` prefers, and go back to it after a broker restart. For a Service with `trafficDistribution: PreferClose` (Kubernetes 1.31), which picks the broker in the pod's zone. Needs a single URL |
| `NATS_TOKEN` | empty | Shared by brokers and their clients. Required wherever NATS listens on the network |
| `NATS_SERVER_NAME` | hostname | Unique per broker (the pod name in a StatefulSet) |
| `NATS_CLUSTER_NAME`, `NATS_ROUTES` | empty | The broker cluster: `nats-route://host:6222` of every broker, itself included |
| `NATS_PORT`, `NATS_CLUSTER_PORT`, `NATS_MONITOR_PORT` | `4222`, `6222`, `8222` | Broker listeners for clients, peers, and monitoring and health probes |
| `JETSTREAM_DIR` | `$LOGS_DATA_DIR/jetstream` | The broker's file store (a PVC on Kubernetes) |
| `JETSTREAM_REPLICAS` | `3` with routes, else `1` | Ingest stream replicas |
| `INGEST_STREAM_MAX_BYTES` | 10 GiB | Each signal's buffer. When it is full, ingest answers `429` / `RESOURCE_EXHAUSTED`. All three signals' buffers must fit the broker volume. Compressed batches take about a fifth of the space, so the buffer lasts several times longer |
| `INGEST_L0_TARGET_BYTES` | 64 MiB | A worker writes a project's first-level segment once this much is buffered... |
| `INGEST_L0_MAX_AGE` | `10m` (at least `5m`; `1h` before v1.3.5) | ...or once the oldest batch is this old. Buffered rows are searchable in the meantime. Alert rules see buffered rows too (before v1.3.11, not with separate `worker` pods) |
| `INGEST_COMPRESSION` | `auto` | From v1.3.9. `auto` compresses batches on their way through the brokers, to about a fifth for typical logs, once every `worker` and `api` replica can read them. `off` publishes plain JSON. [Set it before rolling back below v1.3.9](/docs/operations/upgrade/#rolling-back) |
| `INGEST_CONSUMER_REPLICAS` | `0` (follow `JETSTREAM_REPLICAS`) | Leave it empty. From v1.3.9 a pod with a different count refuses to start |
| `INGEST_SHARD_BALANCE` | `load` | How workers share the ingest shards. `load` spreads each signal's load across workers in proportion to their CPU, moving busy shards to workers with room; `count` gives each worker an even number of shards |
| `INGEST_LANES` | `auto` | `auto` gives a project busier than half a worker more lanes, so several workers write it, and fewer once it quietens (needs `INGEST_SHARD_BALANCE=load`). `off` keeps every project on one shard |
| `INGEST_MAX_LANES` | `8` | The most lanes one project gets per signal (1 to 64) |
| `INGEST_METRIC_SAMPLES_PER_SECOND` | `200000` | Per-project limit on metric samples (OTLP and remote write), with bursts of 5×. Over it, OTLP answers `429` / `RESOURCE_EXHAUSTED` and remote write `503`, with `Retry-After`. Negative turns it off. Logs use each project's own logs-per-second limit |
| `INGEST_SPANS_PER_SECOND` | `50000` | The same for spans |
| `NATS_TLS_CERT_FILE`, `NATS_TLS_KEY_FILE` | empty (plaintext) | On brokers: PEM certificate and key for TLS on the client and cluster ports. Set both or neither. The monitoring port stays plain HTTP |
| `NATS_TLS_CA_FILE` | empty | On brokers: the CA route peers (and clients, with `NATS_TLS_VERIFY_CLIENTS`) must chain to. On `api`, `worker` and `querier`: setting it turns on TLS towards the brokers. TLS and plaintext brokers and clients can't talk to each other, so switch them together |
| `NATS_TLS_VERIFY_CLIENTS` | `false` | On TLS brokers: clients must also present a certificate signed by `NATS_TLS_CA_FILE` |
| `NATS_TLS_CLIENT_CERT_FILE`, `NATS_TLS_CLIENT_KEY_FILE` | empty | On `api`, `worker` and `querier`: the client certificate for brokers that verify clients |

## Queries and executors

| Variable | Default | Description |
| --- | --- | --- |
| `QUERY_MAX_SCAN_GB` | `100` | The most stored data (GiB) one user query may read. A query over it is refused before reading anything. `0` turns the limit off |
| `QUERY_MEMORY_FRACTION` | `0.6` | The share of the container's memory limit that SQL-mode queries (and the AI usage pages and web analytics) may use at once. A query gets what is free up to its cap and spills past it; with under 256 MB free it waits up to 10 s, then answers `429`. `0` turns the gate off |
| `SEARCH_COUNT_TIMEOUT_SECONDS` | `30` | How long a log search may spend counting all its matches. Past it the page comes back without a total ("not counted") instead of the whole search timing out |
| `QUERY_JOB_TIMEOUT_SECONDS` | `600` | How long a long-running query ([MCP query jobs](/docs/how-to/mcp/#long-running-queries)) may run |
| `QUERY_JOBS_PER_USER` | `5` | Long-running queries one user may have queued or running at once, across all api replicas; another start gets `429` |
| `QUERY_JOB_CONCURRENCY` | `4` | Long-running queries one api replica runs at once; more wait, queued, for up to 2 minutes |
| `QUERY_JOB_RESULT_TTL_MINUTES` | `30` | How long a long-running query's rows are kept, under `query-results/` in the bucket (local disk without object storage). A lifecycle rule deleting `query-results/` after a day is a good backstop |
| `QUERY_JOB_RESULT_MAX_MB` | `64` | Most rows one long-running query keeps (MiB); past it the query stops, marked truncated |
| `QUERY_JOB_RESULTS_PER_USER_MB` | `512` | Most kept results one user may have (MiB); at it new long-running queries get `429` |
| `QUERY_JOB_RESULTS_TOTAL_MB` | `4096` | Most kept results on one api replica's data volume (MiB); at it new long-running queries on that replica get `503` |
| `QUERY_JOB_ORPHAN_SECONDS` | `120` | A long-running query nobody has read since it started is stopped this long after its start |
| `GOMEMLIMIT` | managed | Go's soft memory limit. Unset, Obzly keeps it at 90% of the container minus what DuckDB holds (from v1.3.11 at most 45% on a `worker`, or three times `INGEST_BUFFER_MAX_BYTES`); setting it turns that off |
| `QUERIER_TOKEN` | empty | Shared by `api` and `querier` replicas: signs query fragments and authenticates the executors' result listener. Executors prove they hold it before they get work, so querier replicas older than v1.2.5 aren't used until upgraded (their share runs in the api process) |
| `QUERIER_GRPC_ADDR` | `:4319` | An executor's result listener. Internal only |
| `QUERIER_ADVERTISE_ADDR` | hostname + port | How `api` replicas reach the executor (the pod IP on Kubernetes) |
| `QUERIER_CONCURRENCY` | the container's CPU limit | Query fragments an executor runs at once |
| `QUERY_SQL_STREAMING` | `true` | SQL mode, SQL panels and SQL alert rules stream the window's files instead of copying them into memory first (v1.3.5) |
| `QUERY_SQL_DISTRIBUTED` | `true` | With queriers, aggregate SQL runs on them in pieces (v1.3.5) |
| `QUERY_FRAGMENT_MAX_MB` | `512` | Most stored data (MiB) one query piece reads (v1.3.5) |
| `QUERY_RESULT_CACHE` | `true` | SQL, span and metric panels, Prometheus range queries and Synthetics uptime are shared across viewers for one step of their window, so a panel can be up to 5 minutes behind (v1.3.5). From v1.3.8, **Keep fast** dashboards have these panels computed for at most 2.5 of every 5 minutes, the quickest first |
| `QUERY_PROJECT_CONCURRENCY` | `24` | Log searches, histograms and insights one project runs at once; more get `429` (v1.3.5) |
| `QUERY_SQL_PROJECT_CONCURRENCY` | `8` | SQL queries and panels one project runs at once; more wait, then get `429` (v1.3.5) |
| `PROMETHEUS_API_TIMEOUT_SECONDS` | `30` | How long one call to the Prometheus-compatible API may run (v1.3.5) |
| `PROMETHEUS_API_CONCURRENCY` | `6` | Prometheus API calls one reader runs at once; `PROMETHEUS_API_REPLICA_CONCURRENCY` (`16`) caps them per api replica (v1.3.5) |
| `AI_USAGE_ROLLUPS` | `true` | AI Observability overviews read closed hours from hourly rollups (v1.3.5) |
| `QUERIER_SPILL_MAX_SIZE` | `8GB` | The most disk an executor's spill files may use. They share the querier volume with the segment cache, so a search that needs more fails instead of filling the disk. Leftover spill files are removed at start |
| `SPILL_DISK_BUDGET` | `12GB`, or 1.5 times `QUERIER_SPILL_MAX_SIZE` when that is more | The most disk one replica's queries, searches and merges spill together; each still stops at `QUERIER_SPILL_MAX_SIZE`, and a new one gets 256 MB when the budget is used up. Up to v1.3.7 it covered only SQL-mode queries, SQL panels and MCP query results |
| `QUERIER_WARM_HOURS` | `24` | On start, an executor downloads its share of this many hours of segments into its cache (up to half of `COLD_CACHE_MAX_SIZE_MB`), and from then on each segment it owns as it is uploaded. `0` turns both off |
| `QUERIER_WARM_WAIT_SECONDS` | `300` | An executor that starts while others are running (a rolling update) warms its share before it takes queries, for at most this long, so the rollout waits for it while the others serve. `0` joins at once |
| `QUERY_CACHE_TTL_HOURS` | `24` | Histograms and dashboard logs panels (series, stats and top N) keep each finished hour in Valkey this long, so repeating a query only scans what changed (30 minutes when the range ended 1 to 20 hours ago, as late rows may still be on their way). Dashboards marked **Keep fast** have the finished hours of their logs panels computed every 10 minutes. `0` turns both off |
| `METRICS_PARTIALS_1M_DAYS` | `7` | Days of 1-minute metric partials workers build and keep. They answer PromQL at a 1-minute step without reading samples and take about 75% of the samples' size. Older hours keep 5-minute partials. `0` builds none and drops existing ones. Set it on `worker` and `api` replicas alike |
| `LOG_CONTEXT_DEFAULT_FIELDS` | empty | Comma-separated fields added to the default scope of "Show logs around" (the log's cluster, namespace, deployment/statefulset/daemonset/job, container and service), for example `team` |
| `QUERY_PARTIAL_DOWNLOADS` | `true` | Read only the columns a query needs from a large cold segment (ranged reads into a sparse cache file) instead of downloading the whole segment |
| `QUERY_CACHE_DELAY_SECONDS` | `300` | Time partitions ending within this many seconds of now are never cached, because rows are still arriving for them |
| `QUERY_RESULTS_TLS_CERT_FILE`, `QUERY_RESULTS_TLS_KEY_FILE` | empty (plaintext) | On `querier` replicas: PEM certificate and key the result listener serves TLS 1.2+ with; set both or neither. Re-read when the files change |
| `QUERY_RESULTS_TLS_CA_FILE` | empty (system roots) | On `api` replicas: the CA that signed the executors' certificate. Setting it, `QUERY_RESULTS_TLS_SERVER_NAME` or the certificate and key turns TLS on for fetching results. An `api` replica with TLS on can't fetch from a plaintext executor (it runs the query itself instead), so switch both tiers together |
| `QUERY_RESULTS_TLS_SERVER_NAME` | the dialled host | On `api` replicas: the name the executors' certificate is checked against. Executors advertise their pod IP on Kubernetes, so set this to a DNS name the certificate covers, for example `obzly-querier.<namespace>.svc` |

## Storage upkeep

From v1.3.5.

| Variable | Default | Description |
| --- | --- | --- |
| `INGEST_BUFFER_MAX_BYTES` | an eighth of the worker's memory limit | Most rows one worker holds unwritten |
| `INGEST_COMPACT_JSON_MESSAGES` | `true` | Store JSON log messages as sent; the log detail view shows them indented |
| `COMPACTION_THREADS` | CPU limit, at most 4 | Threads of a sorting compaction merge |
| `DATABASE_STATEMENT_TIMEOUT_SECONDS` | `300` | Postgres cancels longer statements (migrations are exempt); `0` turns it off |
| `AUDIT_LOG_RETENTION_DAYS` | `365` | Audit entries other than MCP activity older than this are deleted daily; `0` keeps them forever |

## Alerting

See [Alerts & notifications](/docs/how-to/alerts/) for how these are used.

| Variable | Default | Description |
| --- | --- | --- |
| `ALERT_EVAL_SHARDS` | `1` | Rule evaluation is split this many ways, each shard under its own leader lock. From v1.3.11 a worker keeps its locks, so one worker may hold them all |
| `ALERT_EGRESS_ALLOWLIST` | empty | CIDRs webhooks, SMTP relays and SSO discovery may reach even though they are not public (in-network receivers). An SMTP relay on loopback needs it |
| `ALERT_EGRESS_DENYLIST` | empty | CIDRs webhooks may never reach (for example the cluster's service range) |

## Email and notification channels

Both are set up in **Obzly settings → Notifications & alerting**, not in the environment:

- **Email (SMTP):** host, port, STARTTLS or implicit TLS (never plaintext), username, password
  (stored encrypted and never shown again) and From address. Email channels and user invites send
  through it. **Send test email** checks it.
- **Notification channels** (Slack, webhook, PagerDuty, email) are defined once and made available
  to every project or to chosen ones. Alert rules pick from them.
- **Multi-site:** on a control plane both are central. Each Site fetches them from the control plane
  every 5 minutes (at the same address as `CONTROL_PLANE_JWKS_URL`), as a signed document encrypted
  to that Site's own key. A Site keeps the last copy if the control plane is unreachable and shows
  them read-only. See
  [Alerts & notifications](/docs/how-to/alerts/#multi-site).
- **Severity, message templates and incident notifications** (v1.2.0): every alert rule has a
  severity, which picks the message's emoji, Slack's bar colour and PagerDuty's severity. What each
  channel kind sends is a template you can edit organisation-wide or per channel, and a project can
  notify its channels when an incident opens. See [Alerts & notifications](/docs/how-to/alerts/).
- **Links in messages** use `PUBLIC_URL`; on a Site enrolled in a control plane, the control
  plane's address with the Site selected. Without either, messages have no link.

## Infrastructure inventory

| Variable | Default | Description |
| --- | --- | --- |
| `SYNTHETICS_SCREENSHOT_RETENTION_DAYS` | `14` | Browser monitors' screenshots older than this are deleted; a project also keeps at most its newest 2000 of failed runs and 2000 of passed ones |
| `INVENTORY_RETENTION_DAYS` | `30` | An asset not seen for this many days is dropped from [Infrastructure](/docs/how-to/infrastructure/). Terminated pods and containers go after 24 hours, and deleted workloads after 7 days |
| `INVENTORY_MAX_ASSETS_PER_PROJECT` | `50000` | Past this many assets in a project, the least recently seen are dropped, with a warning in the worker log |

## Web analytics

| Variable | Default | Description |
| --- | --- | --- |
| `WEB_ANALYTICS_GEOIP_DB` | `/app/geoip/dbip-country-lite.mmdb` | The country database [Web analytics](/docs/how-to/web-analytics/) looks visitor IPs up in. The image bundles DB-IP Lite (CC BY 4.0; the report shows "IP geolocation by DB-IP"). Any GeoIP2-Country compatible `.mmdb`, such as your own MaxMind GeoLite2-Country, works. A missing or unreadable file only leaves the Countries panel empty |

## Integrity audit

A sample of uploaded segments is checked against object storage on a schedule (see
[Backup & restore](/docs/operations/backup-restore/)).

| Variable | Default | Description |
| --- | --- | --- |
| `INTEGRITY_AUDIT_HOURS` | `168` | How often the audit runs. A negative value turns it off. Runs only with object storage |
| `INTEGRITY_AUDIT_PERCENT` | `1` | Share of uploaded segments sampled (at least one) |
| `INTEGRITY_AUDIT_MAX_SAMPLES` | `500` | Cap on samples per audit |

## Sign-in

SSO connectors (OIDC), SSO group mappings, MFA policy and SCIM tokens are configured in the UI,
not with environment variables. These variables enable the built-in GitHub and Google buttons:

| Variable | Default | Description |
| --- | --- | --- |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | empty | GitHub sign-in |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | empty | Google sign-in |
| `TRUSTED_PROXIES` | none | CIDRs of load balancers whose `X-Forwarded-For` is trusted. Set it behind any proxy, or every client shares the proxy's IP for sign-in limits and IP allow-lists |
| `SSO_TOKEN_SIGN_IN_MAX_AGE_DAYS` | `30` | Personal access tokens and MCP app connections of an account that can sign in only through SSO stop working once its last SSO sign-in is older than this, so removing someone at the identity provider ends them. Signing in through SSO again brings personal tokens back. `0` turns it off |

## Master key

The master key encrypts stored secrets (SSO client secrets, MFA seeds, channel credentials) and
signs sessions. Unset, it is kept in the database, so a database backup holds it too. You can
supply it from outside the database and rotate it with `./main rotate-master-secret`; see the
[master key rotation runbook](https://github.com/obzly/obzly/blob/main/docs/runbooks/master-key-rotation.md).

| Variable | Default | Description |
| --- | --- | --- |
| `OBZLY_MASTER_KEY` | empty | Master keys from outside the database, comma-separated, each at least 32 characters (`openssl rand -base64 48`). Setting it alone switches nothing on an existing install; a replica without the active key refuses to start. **Back it up apart from the database backups** |
| `OBZLY_MASTER_KEY_FILE` | empty | A file holding the same, one key per line, for example a mounted Kubernetes Secret. Changes are picked up without a restart. Set this or `OBZLY_MASTER_KEY`, not both |

## Multi-site

See [Multi-site](/docs/deploy/multi-site/) for the overall setup.

Control plane side:

| Variable | Default | Description |
| --- | --- | --- |
| `CONTROL_PLANE_EGRESS_ALLOWLIST` | any public address | CIDRs the control plane may call Sites at |
| `SITE_ALLOW_INSECURE_URLS` | `false` | Allow `http://` Site URLs (local Compose only) |
| `INGEST_RELAY_MAX_MB` | `8` | Largest OTLP export the [ingest relay](/docs/deploy/multi-site/#send-telemetry-through-the-control-plane) forwards; bigger ones get `413` |
| `INGEST_RELAY_REQUESTS_PER_SECOND` | `200` | Relayed exports per second from one client address (burst twice that); over it, `429` with `Retry-After` |

Site side:

| Variable | Default | Description |
| --- | --- | --- |
| `CONTROL_PLANE_ISSUER` | empty (standalone) | The control plane's `PUBLIC_URL`. Setting it enables token exchange |
| `SITE_ID` | **required** with an issuer | The Site's slug in the control plane |
| `SITE_NAME` | `SITE_ID` | Display name |
| `CONTROL_PLANE_JWKS_URL` | `<issuer>/.well-known/jwks.json` | Where to fetch signing keys, for example over an internal address. Every 5 minutes the Site also fetches its organization plan (`…/api/v1/site-plans/<SITE_ID>`) and its notification channels and email settings (`…/api/v1/shared-config/<SITE_ID>`) next to it |
| `CONTROL_PLANE_LINK_BY_EMAIL` | `true` | Attach a central user to an existing local account with the same verified email |
| `CONTROL_PLANE_EGRESS_CIDRS` | empty | Accept token exchange only from these CIDRs |

## Roles

`SERVICE_MODE` picks what a process does. The same image runs every role.

| Mode | Runs | Notes |
| --- | --- | --- |
| `all` | Everything in one process | The single-container install |
| `api` | UI, REST, OTLP ingest, query coordination | Stateless. Run any number behind a load balancer |
| `worker` | Parquet writes from the buffer, compaction, retention, quotas, uploads, alert evaluation and delivery, integrity audit | No HTTP |
| `broker` | NATS JetStream only | 3 (one per zone) or 1 |
| `querier` | Query executors with a segment cache | Stateless |
| `control-plane` | Central sign-in, organizations, SCIM, Site registry and proxy, shared notification channels and email, Synthetics monitors and cloud connections | Holds no signal data |

For how the roles fit together, see [Architecture](/architecture/).

## Synthetics probe (`obzly-probe`)

The [Synthetics probe](/docs/deploy/probe/) is a separate binary and image. It reads only these
variables:

| Variable | Default | Description |
| --- | --- | --- |
| `OBZLY_CONTROL_PLANE_URL` | **required** | The control plane, as the probe reaches it |
| `OBZLY_PROBE_TOKEN` | **required** | The probe group's token, shown once when the group is added or its token replaced (**Synthetics → Probe groups**). Every instance of a group uses the same token. A replaced token keeps working for 24 hours |
| `OBZLY_PROBE_INSTANCE` | the host name | This instance's name within its probe group (`[A-Za-z0-9._-]`, up to 128 characters). Each monitor and cloud connection runs on one live instance. The Helm chart sets it to the pod name |
| `OBZLY_PROBE_DATA_DIR` | `/var/lib/obzly-probe` | Where the last config is cached (secrets included, file mode 0600), so checks keep running while the control plane is unreachable, and each cloud connection's latest inventory, so a restart doesn't rediscover |
| `OBZLY_PROBE_MAX_CONCURRENCY` | `256` | Checks run at once. Each mostly waits on the network, so a mass outage of slow timeouts still fits |
| `OBZLY_PROBE_TASK_WAIT` | `25s` | Long-poll for the editor's **Test** runs (1 to 55 seconds). Keep it under the read timeout of any proxy in front of the control plane (CloudFront's default is 30 seconds) |
| `OBZLY_PROBE_DENY_CIDRS` | empty | CIDRs checks may never reach. Loopback and link-local (cloud metadata) are always refused. [Cloud connection](/docs/how-to/cloud-connections/) scans don't go through this policy: they call the AWS and Azure APIs, and Azure's instance metadata for a managed identity |
| `OBZLY_PROBE_ENV_ALLOW` | empty | Comma-separated environment variable names (a trailing `*` is a prefix, for example `TEAM_A_*`) that monitors' `${env:NAME}` placeholders may read, besides names starting with `OBZLY_SECRET_`. `OBZLY_PROBE_*`, `AWS_*`, `AZURE_*` and `GOOGLE_*` are never read, even when listed; a placeholder naming anything else fails the run |
| `OBZLY_PROBE_HEALTH_ADDR` | off | For example `:8080` serves `/healthz`: `200` once the probe has a config and the control plane answered recently |

Values for a monitor's `${env:NAME}` placeholders that aren't stored on the monitor are read from
the probe's own environment. See [Synthetics](/docs/how-to/synthetics/).
