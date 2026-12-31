---
title: Upgrade
description: Check that it is safe to upgrade, roll out in the right order, and roll back one release if needed.
---

<!-- Source: obzly/docs/runbooks/upgrade.md, obzly/docs/releases/v1.1.0.md, obzly/docs/releases/v1.2.0.md, obzly/docs/releases/v1.3.6.md, obzly/docs/releases/v1.3.7.md, obzly/docs/releases/v1.3.8.md, obzly/docs/releases/v1.3.9.md, obzly/docs/releases/v1.3.10.md, obzly/docs/releases/v1.3.11.md -->

Obzly rolls forward one version at a time and can roll back one. **Obzly settings → Updates** (or
`GET /api/v1/system/upgrade-status`, for admins) tells you whether it is safe to deploy the next
version.

## Before you upgrade

Open **Obzly settings → Updates**. It has one row per deployment: on a control plane, the control
plane itself and every enabled Site. A deployment shows **Ready for the next version** when there
are no blockers, or **Not yet** with the first reasons; expand the row for its full upgrade status.
The blockers are:

- **Schema pending**: migrations are still running. Wait.
- **Schema ahead by two or more releases**: this binary is older than the database by more than
  the supported boundary. Deploy a newer version; don't roll back further. Being one release ahead
  is only a warning (a rollout in progress, or a supported rollback).
- **Segments still being rewritten** to the current format, or **not yet uploaded** to object
  storage: wait for the worker. The counts fall on their own.

Warnings don't block an upgrade:

- segments the rewrite skipped because they were unreadable (see the worker log);
- an ingest buffer whose oldest batch has waited over 15 minutes (workers are behind; the buffer is
  durable);
- broker replicas behind (roll brokers one at a time);
- a failed integrity audit (run `reconcile`; see [Backup & restore](/docs/operations/backup-restore/)).

## Upgrading to v1.3.11

v1.3.11 lets alert rules see data that isn't stored yet, merges rows stored twice, and corrects numbers in
log patterns, web analytics, cloud cost and cloud posture. **Upgrade the Sites first, in each one the
brokers, then the workers, then the API and queriers**, then the control plane, then the probes. Let the
brokers finish before the workers start, and finish the workers quickly. Seven database migrations run on
start; they are quick and can stay after a rollback. **Coming from v1.3.9, upgrade to v1.3.10 first** (see
[Upgrading to v1.3.10](#upgrading-to-v1310)).

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Seven database migrations** add columns and tables | Everyone | Don't upgrade while `pg_dump` or another long transaction runs |
| **Alert rules count data still in the ingest buffer** | Installs with separate `worker` pods | Once all workers run v1.3.11, short windows work. Make the window at least a minute longer than the check interval |
| **A dashboard variable without a value** means all logs | Dashboards with variables | Check panels that stayed empty until someone chose a value |
| **Log patterns are grouped by new rules** | Pattern hashes typed into SQL | Update them. Saved searches, dashboards and alerts keep working |
| **Sampling never drops** status 500 and up, panics, fatals, tracebacks, exceptions or AI events | Projects with sampling rules | Expect to store more. Replace rules marked **Broad** with narrower ones |
| **Web analytics, cost and posture numbers change** | Whoever uses them | Check budgets: some can alert that didn't before |
| **Cloud cost history is read once more** | AWS cost connections | Nothing. Up to 90 days from the billing API, 13 months from an export; AWS charges $0.01 per Cost Explorer request |
| **Probes read and save their progress** on the Site | Sites behind a firewall that limits methods | Allow `GET` and `PUT` next to `POST` on `/v1/cloud/cost`, and `GET` next to `POST` on `/v1/cloud/posture` |
| **The AWS cost export role** allows the export prefix's folder only | CloudFormation stacks you update | Enter `ExportPrefix` without a slash at either end |
| **Azure idle checks and posture** need **Reader** on the whole subscription | Azure connections | Assign it on the subscription, not on a resource group |
| **Workers** need 2 GiB of memory or more | Small workers | Remove `GOMEMLIMIT` from them if you set it |
| **A request that crashes** answers `500`, not an empty `200` | Monitoring | 5xx rates can rise with nothing new broken. Alert on the log line `Background work panicked` |

Existing collector configs keep working. To get the new behaviour, create these again in **Data Sources**
and apply them: **Kubernetes, AWS WAF, Nginx, Apache, HAProxy, Traefik, Envoy, IIS and MongoDB**. A stack
trace is then one log, and failed requests get the level error or warn, so check alerts that count lines or
errors. The new AWS WAF config also redacts secret headers. After you apply it, create the **AWS WAF**
dashboard preset again to get its service and web ACL choices.

:::caution[Silence some alerts before you roll back]
A v1.3.10 worker can fire **no data** and **fewer than N** alerts within about 5 minutes of a rollback, for
projects that do send data. Silence those first. Roll back in the reverse order of the upgrade.
:::

## Upgrading to v1.3.10

v1.3.10 makes one incident per outage, keeps logs when Kubernetes nodes come and go, adds an
**Endpoints** page to project and Obzly settings, and lets large queries leave CPU for incoming data.
**Upgrade the Sites first, in each one the brokers, then the workers, then the API and queriers**, then
the control plane, then the probes. **Coming from v1.3.8, upgrade to v1.3.9 first** (see
[Upgrading to v1.3.9](#upgrading-to-v139)).

:::caution[Move liveness probes before you upgrade]
`/api/v1/system/health` now fails (`503`) while Postgres doesn't answer. Point whatever restarts Obzly
(liveness probes, Swarm, autoheal) at `/api/v1/system/live`, and load balancers and readiness probes at
`/api/v1/system/ready`. Otherwise a database outage hits every replica at once. The Helm chart and the
Kubernetes manifests already do this; change your own copy of the Compose file. Keep uptime monitors on
`/system/health`.
:::

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Two database migrations** add incident columns and indexes. The old version keeps working while they run | Installs with many incidents | Count the signals first (below). Don't upgrade while `pg_dump` or another long transaction runs |
| **One incident per outage**, and a failing monitor's incident carries the monitor's name instead of `obzly-probe` | Everyone who uses incidents | Upgrade the probes too. Older incidents stay as they were. The page may show an error once or twice until all `api` pods are replaced |
| **`INCIDENT_SESSION_RETENTION_DAYS`** now counts from an incident's end, not its start | Everyone | Nothing |
| **Large queries follow the pod's CPU limit** and, from 3 CPUs on, leave one to incoming data | `api` and `all` pods | Remove a `GOMAXPROCS` below the pod's CPUs if you set one. Add CPU if queries feel slow |
| **A memory limit larger than the machine** is sized down to the machine | Pods with such a limit | Set the memory request equal to the limit |
| **Very large values written into SQL** are refused, such as `repeat('a', 1500000000)` | Saved panels and alert rules too | Lower the number |
| **Obzly's own log lines** now have a level and an RFC 3339 time in UTC | Your own log parsers | Change them for the new format |
| **MCP** refuses search text it used to misread, such as `level = error` | AI assistants and scripts | Use the [search-bar syntax](/docs/reference/log-query-api/#search-bar-syntax) |
| **Trace and span ids** sent as OTLP/HTTP with JSON are now stored as sent | Senders that use JSON | Nothing. Logs and traces stored before keep their old ids. Protobuf and gRPC were right |
| **Alert rules** on installs with separate `worker` pods read stored data only (not new) | Rules with short windows | Give them a window of 15 minutes or more (fixed in v1.3.11) |

Collectors keep working unchanged. To get the new Kubernetes options and longer retries, generate the
config again in **Data Sources** and apply it (see
[Kubernetes](/docs/how-to/kubernetes-otel-collector/#update-an-existing-collector)). **If you added
tolerations by hand**, set **Tainted nodes** to match first, or applying the new config removes the
collectors from tainted nodes.

Count the stored incident signals before you upgrade:

```sql
SELECT reltuples::bigint FROM pg_class WHERE relname = 'incident_session_signals';
```

The first new pod waits for the indexes, about a second per million signals (longer on a small
database). Above 50 million, build the large one by hand first and let it finish, or the startup probe
may stop the pod:

```sql
CREATE INDEX CONCURRENTLY idx_incident_session_signals_session_occurred
    ON incident_session_signals (session_id, occurred_at);
```

## Upgrading to v1.3.9

v1.3.9 stops broker restarts losing log batches, sends much less traffic between zones, and lets
collectors keep unsent data on disk. There is no migration. **Upgrade the Sites first, in each one the
brokers, then the workers, then the API and queriers**, then the control plane, then the probes.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **`INGEST_CONSUMER_REPLICAS`** that differs from `JETSTREAM_REPLICAS` stops the pod at startup | Installs that set it | Remove it |
| **A broker that restarted on the old version** can still lose batches until workers have written them | Three-broker Sites | If one restarted in the last 10 minutes, wait before you upgrade |
| **Batches are compressed** once every worker and API pod has run v1.3.9 for 10 minutes | Everyone with brokers | Nothing. Read [Rolling back](#rolling-back) before going back to v1.3.8 |
| **API and worker pods use the broker in their zone** | Three brokers on Kubernetes 1.31 or later | Run them in the brokers' zones. `broker.followZone: false` turns it off |
| **Collectors wait on disk** when Obzly is busy or unreachable | Collectors you generate again | Check the free disk first: up to 3 GiB per machine, 6 GiB on Windows |
| **Data sent with a deleted API key is dropped**, including what waits on disk | Whoever rotates keys | Move collectors to the new key before you delete the old one |
| **Late rows** show in queries over older ranges only once a worker has written them | Senders over an hour late | Nothing. It takes about 10 minutes |
| **`sslmode=verify-ca` without a root certificate** now checks the server's host name, and Postgres 14 is no longer supported | Installs that match either | Set `sslrootcert`; use Postgres 15 or later |
| **The bundled Valkey restarts once** for a new image | Helm and Compose installs | Nothing. Sign-in and live tail wait for it |
| **OBI is now v0.15.2** and renames many application spans | Clusters that run OBI | Check alerts and dashboards before you apply its new manifests |

## Upgrading to v1.3.8

v1.3.8 is a reliability release. Obzly now recovers by itself after an internal DuckDB error, and pods
stay within their data volume instead of being evicted. **Upgrade the Sites first, in each one the
workers before the API and queriers**, then the control plane, then the probes. One migration adds a
column and runs on start. **Coming from v1.3.6, upgrade to v1.3.7 first** (see
[Upgrading to v1.3.7](#upgrading-to-v137)): releases roll forward one version at a time.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Larger volumes by default** in the Helm chart: `worker.dataSizeLimit` 20Gi (was 10Gi), `querier.dataSizeLimit` 28Gi (was 20Gi) | Helm installs | Check that your nodes have the disk. Sizes you set yourself stay: compare them with the new defaults |
| **`SCRATCH_DISK_LIMIT`** tells a pod how big its data volume is. Without it, a busy pod can still be evicted | Your own chart or manifests | Set it on the `api`, `worker` and `querier` pods to their volume's `sizeLimit`. The Helm chart does it for you |
| **`SPILL_DISK_BUDGET`** now covers searches and merges too, not only SQL | Installs that lowered it | Raise it again |
| **A query too large for the disk is stopped** with `422` and asks for a narrower time range | Clients of the query APIs | Don't retry it unchanged |
| **Keep fast** works on SQL, span and metric panels for at most 2.5 of every 5 minutes, the quickest first | Sites with many or slow kept-fast dashboards | Nothing. The slower panels run when someone opens them |

With the chart's 20Gi, the `api` segment cache takes at most 7 GiB, so more data may be read from
object storage again. `api.dataSizeLimit: 40Gi` leaves room for the default sizes of the cache,
temporary query files and results.

## Upgrading to v1.3.7

v1.3.7 adds [real user monitoring](/docs/how-to/real-user-monitoring/) (RUM) and screenshots of every
browser check, and fixes merges, the log volume chart and uploads to Google Cloud Storage. **Upgrade the
Sites first, in each one the workers before the API**, then the control plane, then the probes. Migrations
run on start.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Real user monitoring** is off until a project admin adds a web app | Projects that want it | Add web apps only after the whole upgrade: an older worker stores visitor data as logs |
| **MCP tokens and apps with every toolset** (from before v1.2.5) can read visitor sessions | Projects that add a web app | Edit the tokens to leave `rum` out; disconnect the apps and connect them again |
| **Merges given up on** after three tries are tried again over the first day | Installs with failed merges | Expect more compaction work that day |
| **A project with web apps stores more**: visitor events have the same quotas as its logs, counted beside them | Projects that add a web app | Plan for up to twice the storage |
| **Screenshots of every run** are off until you choose them | Browser monitors | Nothing. They need the Site, the control plane and the probe on v1.3.7 |

**Before you roll back to v1.3.6**, turn the web apps off, take the RUM host name off the public load
balancer (v1.3.6 would serve the sign-in page on it), and let the ingest buffer drain. While a Site runs
v1.3.6, stored visitor data doesn't expire.

## Upgrading to v1.3.6

v1.3.6 adds Google Cloud Storage and Azure Blob as object storage, and fixes the domain filter and
`reconcile`. **Upgrade the Sites first**, then the control plane, then the probes. There are no
migrations and no new settings to make. **Coming from v1.3.4, upgrade to v1.3.5 first** (see
[Upgrading to v1.3.5](#upgrading-to-v135)): releases roll forward one version at a time.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **`gs://` and `azblob://` work** in `OBJECT_STORAGE_URL`, without keys on GKE and AKS. Any unsupported scheme stops the process at start | New installs on [Google Cloud](/docs/architectures/google-gke/#object-storage) and [Azure](/docs/architectures/azure-aks/#object-storage) | Nothing. Changing the address on an existing install doesn't move its data |
| **Filter by domain accepts OTLP logs without an `Origin` header** when the API key is valid. Before, it refused all of them | Projects with the filter on. Collectors that were refused start to deliver | If browser logs go through the control plane's relay, upgrade the control plane too: until then the Site can't check their domain |
| **`reconcile` stops** when the bucket is missing. `--apply` also stops when more than half of the segments are missing, unless you add `--force` | Restores and scripts that run `reconcile --apply` | See [Restore order](/docs/operations/backup-restore/#restore-order) |
| **A missing S3 bucket fails queries and deletes** instead of counting as missing data | Installs with a wrong or deleted bucket | Correct `OBJECT_STORAGE_URL` |
| **Files the store refuses to delete** (legal hold, retention lock) are retried hourly and no longer hold up the others | Buckets with object lock | Nothing |
| **Deletes use the `?prefix=`** of an `s3://` address | Installs with a prefix | Files that earlier versions failed to delete stay in the bucket. Remove them by hand |

## Upgrading to v1.3.5

v1.3.5 is a security and performance release: short-lived browser sessions, a code before sensitive
actions, hardened images, and faster SQL, dashboards, traces and AI usage pages on large projects.
**Upgrade the Sites first**, then the control plane, then the probes, and upgrade the Helm chart
together with the image. Nine migrations run on start; on a large catalog, ingest uploads pause
while indexes build (seconds to a few minutes). **Coming from v1.3.3, upgrade to v1.3.4 first**
(see [Upgrading to v1.3.4](#upgrading-to-v134)): releases roll forward one version at a time.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Retention now runs daily.** Audit entries are deleted after 365 days (MCP activity keeps its own setting); old incident sessions, cost anomalies and resolved posture findings after 90 | Anyone who must keep every audit entry | Set `AUDIT_LOG_RETENTION_DAYS=0` **before** upgrading |
| **Pods run as a non-root user** with a read-only root filesystem | Helm installs, and files copied into a volume by hand as root | Upgrade the chart and image together; `chown 1000:1000` such files |
| **Your authenticator code is asked for** before changing API keys, roles, MFA, passwords, SSO connectors or approving an AI app | Admins and project owners | Nothing. SSO users without Obzly MFA sign in again first |
| **Sign-in lockouts count per email and client IP** | Installs behind a load balancer | Set `TRUSTED_PROXIES` to its CIDRs. Site health warns ("Client IPs") otherwise |
| **Root admin only:** removing or re-registering a Site, switching the control-plane relay, adding members to a team with Site-wide Admin | Other admins | Ask the root admin |
| **Shared saved views belong to one organization**; users who aren't admins see only the monitors and cloud connections of projects they can read | Multi-organization installs | Nothing |
| **JSON log messages are stored compact** | `message contains` filters written with indented spacing (`"status": 500`) | Rewrite them as `"status":500`, or set `INGEST_COMPACT_JSON_MESSAGES=false` |
| **Queriers size themselves from the pod's CPU limit** | Queriers with a CPU limit run fewer fragments at once | Set `querier.concurrency` and `querier.threads` to keep the old numbers |
| **The bundled Valkey is capped at 384 MB** (512Mi limit, no snapshots) | Helm installs with the bundled Valkey | Nothing |
| **A new Docker Compose install needs its passwords in `.env`** | New installs | Set them before starting |

The full list, including new query limits, is in the
[upgrade runbook](https://github.com/obzly/obzly/blob/main/docs/runbooks/upgrade.md#releases-that-need-action).

## Upgrading to v1.3.4

v1.3.4 adds to AI Observability, accepts `WITH` queries in SQL and fixes Web analytics for very busy
projects. **Upgrade the Sites first**, then the control plane, then the probes: the new AI views
call routes an older Site doesn't have. One migration runs on start; nothing has to be configured.
**Coming from v1.3.2, upgrade to v1.3.3 first** (see [Upgrading to v1.3.3](#upgrading-to-v133)):
releases roll forward one version at a time.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Prompts and responses are removed at ingest** from GenAI spans, and from Codex CLI and Gemini CLI events. Spans stored before keep them until retention | Projects that relied on reading them in traces or logs | To keep them, turn on **AI Observability → Settings → Keep prompts and responses**. See [AI Observability](/docs/how-to/ai-observability/#prompts-and-responses) |
| **LLM apps counts model calls only.** Agent and tool spans moved to the new **Agents** view | Agent apps show fewer calls and tokens than before (agent spans repeated their children's) | Nothing. The first budget check after the upgrade reads each budget's whole period once |
| **Codex CLI and Gemini CLI events** go to the AI stream, with the event name as their message | Searches that match the old message | Search the `body` field |
| **OTLP log events without a body are stored** instead of refused | Projects that send OpenTelemetry events | Nothing |
| **SQL mode, panels, alert rules and the MCP SQL tools accept `WITH` queries** | Everyone | Nothing |

## Upgrading to v1.3.3

v1.3.3 makes dashboards faster, sends fewer alerts about Obzly's own health and stops queriers and
API pods running out of disk. Upgrade the Sites, then the control plane, then the probes. Sites and
the control plane run a migration; nothing has to be configured. **Coming from v1.3.1, upgrade to
v1.3.2 first** (see [Upgrading to v1.3.2](#upgrading-to-v132)): releases roll forward one version
at a time.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **The health alert skips problems that went away by themselves**, such as a lost Spot instance or a short blip. A real outage alerts about 2 minutes later than before | Anyone who gets health alerts | Nothing. **Settings → Health** still shows them as *Not alerting* |
| **Channels have a Send Obzly health alerts checkbox**, on for every channel | Channels that shouldn't get them | Clear it on the control plane once the Sites run v1.3.3 |
| **API replicas share a spill budget** (`SPILL_DISK_BUDGET`, 12 GB) | `api` scratch volumes | Keep the volume above the budget plus `COLD_CACHE_MAX_SIZE_MB` |
| **The query cache takes at most 70% of its volume**, whatever `COLD_CACHE_MAX_SIZE_MB` says | Queriers on small volumes | Nothing |
| **AWS WAF dashboards created before v1.3.3** have no SQL filter | Those dashboards | Create the preset again, or add `service_name = aws-waf` to each SQL panel's filter |
| **The AWS WAF collector copies six more fields** for the dashboard preset | v1.3.2 WAF collectors | Regenerate the config to fill the fingerprint and request-size charts |
| **Log groups encrypted with your own KMS key** need `kms:Decrypt` | A v1.3.2 collector logging `AccessDenied` | Regenerate and attach the IAM policy |

## Upgrading to v1.3.2

v1.3.2 adds seven AWS data sources, stops a false Compaction health alarm on JetStream Sites and no
longer stores empty log attributes as `<nil>`. It has no new migrations or settings. Upgrade the
Sites, then the control plane, then the probes. **Coming from v1.3.0, upgrade to v1.3.1 first**
(see [Upgrading to v1.3.1](#upgrading-to-v131)): releases roll forward one version at a time.
The Compaction alarm may show in between.

| Change | Who is affected | What to do |
| --- | --- | --- |
| **The Compaction health check** raised a false warning after 1 hour and a critical after 6 on v1.3.1 | Sites that use JetStream | Nothing. It clears once the workers are upgraded |
| **A log field sent without a value** is left out instead of stored as the text `<nil>` | Searches or alerts that match `<nil>` | Change them to look for the field being absent. Logs already stored keep the text |
| **Generated collector configs use OpenTelemetry Collector Contrib 0.166.0** | New or regenerated configs | Nothing. Running collectors keep working |
| **SQL Server** on 0.166.0 reports `sqlserver.database.backup_or_restore.rate` per database | Charts and alerts that expect one series | Sum it, after you regenerate that config |

## Upgrading to v1.3.1

v1.3.1 fixes queries missing rows while compaction ran, makes Obzly check its own health, groups
alerts and adds browser monitors. Sites and the control plane run new migrations. Upgrade the Sites,
then the control plane, then the probes.

:::caution[It alerts by default]
Each Site checks itself and notifies **every channel open to all projects** when a check fails for
5 minutes. Open **Obzly settings → Health** right after the upgrade: a check that is already failing
will notify. You can choose other channels, or none, there. See
[Health checks](/docs/operations/monitoring/#health-checks).
:::

### What changes for you

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Health checks and their alerts**, on by default | Everyone with a channel open to all projects | Choose channels, or none, in **Settings → Health** |
| **Alerts that fire together arrive as one message** by email, Slack and webhooks whose template uses `.Alerts` or `.AlertCount` | Alert receivers that expect one message per alert | Clear **Send alerts that fire together as one message** on the rule. PagerDuty and other webhooks are unchanged |
| **Replaced and expired segments are deleted 15 minutes later**, so running queries can finish | Object storage | Allow for about 15 minutes of retired segments |
| **Browser monitors**, opt-in | Probes that will run them | Upgrade the probes and give them a browser; see [Probes with a browser](/docs/deploy/probe/#probes-with-a-browser). For failure screenshots the Site's ingress must allow `POST /v1/synthetics/screenshots` from probes |
| **Queriers use `DATABASE_DSN`** to tell a replaced segment from a lost one | Querier deployments without it | The Helm chart sets it already. Otherwise set it |

### Upgrade step by step

1. **Back up** as for any release (Postgres point-in-time recovery or a `pg_dump`, bucket
   versioning on) and note your Helm revision.
2. **Check readiness:** **Obzly settings → Updates** shows **Ready for the next version**.
3. **Upgrade each Site**, then **the control plane**, then the probes. Executors still on the old
   release behave as before until they are replaced.
4. **Open Settings → Health** and choose who is notified.
5. **Verify:** **Updates** shows the new version with the schema up to date, and
   `obzly_query_stale_fragments_total` and `obzly_promql_replans_total` stay near zero.

## Upgrading to v1.3.0

v1.3.0 lets a Site that isn't public take AI telemetry (Claude Code, LLM apps, an AI provider's
export) through the control plane, and gives logs sent without a level the level in their JSON
message. It has one additive migration (`sites.ingest_relay_enabled`, off by default). Nothing
changes until you turn the relay on.

### What changes for you

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Ingest relay, off by default per Site** | Multi-site installs with Sites senders can't reach | Upgrade the Sites first: a Site older than v1.3.0 ignores the relay's signature and checks only the key. Then turn it on per Site; see [Send through the control plane](/docs/deploy/multi-site/#send-telemetry-through-the-control-plane) |
| **Control plane ingress and WAF** | Control planes that will relay | Allow `POST /ingest/*`, and exclude that path from any WAF bot or AI-crawler rule, since an AI provider's export comes from its own network |
| **New API key scope, Send via control plane** (`relay`) | Keys used through the relay | Data Sources → Claude Code or LLM app adds it for you. Existing keys and direct ingest are unchanged |
| **Logs without a level take their JSON message's level** | Projects that parse JSON messages | Such logs were shown as info; now they show the message's `level` (or `severity`, `loglevel`, ...). A level the sender set still wins. Check alerts that count errors or warnings on these projects |

### Upgrade step by step

1. **Back up** as for any release (Postgres point-in-time recovery or a `pg_dump`, bucket
   versioning on) and note your Helm revision.
2. **Check readiness:** **Obzly settings → Updates** shows **Ready for the next version**.
3. **Upgrade each Site**, then **the control plane**, then the probes. The migration is quick.
4. **Verify:** **Updates** shows v1.3.0 with the schema up to date.
5. **Only then**, if you need it, open the control plane's ingress for `POST /ingest/*` and turn on
   the relay for the Sites that need it.

## Upgrading to v1.2.7

v1.2.7 retries a failed synthetics run before it counts, records why runs fail, shows who sent
refused logs, and stops metric label lookups missing new values. It has two additive migrations.
Upgrade the Sites, then the control plane, then the probes.

### What changes for you

| Change | Who is affected | What to do |
| --- | --- | --- |
| **A failed synthetics run is retried** 5 s later, once by default, before it counts. Multi-step monitors don't retry by default | Monitors and Down alerts, once the probes are upgraded | Nothing, or set `retries: 0` (editor or YAML) to keep the old behaviour. Older probes ignore the setting |
| **Metric label lookups read the series stream** when a project's label index has left values out | Projects whose index reached its 2,000,000-row cap | Nothing |
| **The label index keeps a value 7 days after it was last seen** (was: as long as rollups). A lookup without a start, such as a dashboard filter, offers values seen in the last 7 days | Anyone picking label values older than that | Give the lookup a start time. The first retention pass after the upgrade deletes the older rows |
| **Ingestion status keeps samples** of refused records, with up to 20 fields, for a week | Everyone with access to the project can see them, as with its logs | Nothing, but know they are there |
| **Collector configs drop blank log lines** | Kubernetes and Docker collectors | Regenerate the config from **Data Sources** when convenient. The old one keeps working |
| **`obzly_broker_memory_limit_bytes` comes from brokers only** | Dashboards or alerts that read it from other pods, where it was always 0 | Nothing |

### Upgrade step by step

1. **Back up** as for any release (Postgres point-in-time recovery or a `pg_dump`, bucket
   versioning on) and note your Helm revision.
2. **Check readiness:** **Obzly settings → Updates** shows **Ready for the next version**.
3. **Upgrade each Site.** One migration adds an index on the metric label index: a few seconds on a
   full one, holding that index's writes meanwhile. The other adds a table. Coming from v1.2.5 or
   older, read [Upgrading to v1.2.6](#upgrading-to-v126) too, for the brokers' 4Gi limit.
4. **Upgrade the control plane**, then the probes.
5. **Verify:** **Updates** shows v1.2.7 with the schema up to date, and each probe reports the new
   version.

## Upgrading to v1.2.6

v1.2.6 steadies memory on API replicas and brokers, counts the newest rows once, stops losing logs
with an odd level, size or timestamp, and can take fields from log messages. It has two quick,
additive migrations. Upgrade the Sites, then the control plane, then the probes, as usual.

### What changes for you

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Brokers default to a 4Gi memory limit** (was 2Gi), in the Helm chart and `deploy/kubernetes/eks/ha/broker.yaml` | Every `ha` Site | **Before upgrading**, check that each node running a broker has room for 4Gi. Keep your own `broker.resources.limits.memory` if you set one. A broker replays its streams' Raft logs into memory at start, and one that runs out first restarts in a loop |
| **Logs are kept instead of refused** for an unknown level, a message over the size limit or a bad timestamp | Searches and alerts that match on level or time | Such logs are stored as `info`, cut to fit or at the arrival time, with the original in `obzly_original_level`, `obzly_truncated_bytes` or `obzly_original_timestamp`. Empty messages are still refused. See [Send your first logs](/docs/getting-started/send-first-logs/#opentelemetry-otlp) |
| **The Kubernetes agent config takes only level names as levels** | Kubernetes collectors whose logs carry values like `level=GOLD` or `"severity": "HIGH"` | Regenerate the agent config from **Data Sources** when convenient. The old one keeps working |
| **Log parsing** (JSON and key=value messages into fields) | Nobody until it's turned on | Off for every project. A project admin turns it on in **Project settings → Log parsing**; see [Fields from log messages](/docs/how-to/promoted-fields/#fields-from-log-messages) |
| **MCP `ingestion_status`** adds refused records | MCP clients that read it | A new `refused` list and `refusedWindowHours`; nothing is removed |

### Upgrade step by step

1. **Back up** as for any release (Postgres point-in-time recovery or a `pg_dump`, bucket
   versioning on) and note your Helm revision.
2. **Check readiness:** **Obzly settings → Updates** shows **Ready for the next version**, and no
   broker is behind.
3. **Make room for the brokers:** each broker node needs 4Gi free for the broker's limit.
4. **Upgrade each Site.** Brokers restart one at a time, as in every upgrade, and the streams keep
   their quorum on the other two. Workers and API replicas still on v1.2.5 during the roll behave as
   before; newest rows are counted once as soon as both are on v1.2.6.
5. **Upgrade the control plane**, then the probes.
6. **Verify:** **Updates** shows v1.2.6 with the schema up to date; every broker is ready;
   `obzly_broker_raft_log_bytes` stays at megabytes; the Ingestion status card shows no new refused
   logs for level, size or time.

If a broker keeps restarting with `OOMKilled` after the upgrade, raise its memory limit to the
`recommendedLimit` its startup warning names. **Don't delete its Raft log files or its volume**: with
other brokers behind, that can lose acknowledged batches. See
[broker memory](https://github.com/obzly/obzly/blob/main/docs/runbooks/broker-memory.md).

## Upgrading to v1.2.5

v1.2.5 adds long-running MCP queries, narrower MCP tokens, signed releases and fixes from a
security review of the whole app. It has seven migrations, all run at startup, and no step deletes
data. A few changes can break integrations, so read the list below first.

### What can break

| Change | Who is affected | What to do |
| --- | --- | --- |
| **Ingest keys can't read any more.** Reading metrics and traces needs a key with the **Read metrics and traces** scope, or a personal access token | Grafana Prometheus or Jaeger datasources, and scripts that read with a project API key. They get `401` | **Before upgrading**, create a dedicated key with **Read metrics and traces** and switch them to it. On a Site behind a control plane, only the key works. See [Grafana & PromQL](/docs/how-to/grafana-promql/) |
| **New MCP tokens get the core tools only** | Assistants given a token created after the upgrade that use cost, posture, inventory, synthetics, dashboards, incidents, AI usage or web analytics tools | Pick those [toolsets](/docs/how-to/mcp/#token-scope-and-toolsets) when creating the token. Older tokens keep every tool |
| **MCP response shapes** | Your own MCP clients or scripts | `list_traces` and `get_correlation_session` return a new shape; `get_trace` pages its spans and needs `detail: "full"` for attributes and events; `service_errors` refuses windows over 31 days; `search_logs` returns `totalMatches: null` unless called with `countTotal: true`. Old argument names are still accepted |
| **Invite emails need `PUBLIC_URL`** | Installs without `PUBLIC_URL` | Set it, or share the invite link the dialog shows |
| **SMTP relays on loopback** follow the egress policy | A relay on `127.0.0.1` or another non-public address | Add its CIDR to `ALERT_EGRESS_ALLOWLIST` |
| **AWS cost export prefix is required** | Cost connections with an export bucket but no prefix | They keep scanning, but saving the connection or updating its stack needs the export's prefix |
| **SSO-only accounts' tokens** stop after 30 days without an SSO sign-in | People who sign in only through SSO and use personal tokens or MCP apps | Nothing at upgrade: the 30 days count from the upgrade. A sign-in through SSO brings tokens back (`SSO_TOKEN_SIGN_IN_MAX_AGE_DAYS`, `0` turns it off) |
| **Roles** | Organization admins and project members | Organization owners and admins can no longer add new people to an organization (global admins or SCIM do). Cost budgets, cost and posture alerts and the project audit log need project admin. Only the root admin can give a team a Site-wide admin role |
| **Ingest limits** | Senders with wrong clocks, and very busy projects | Logs, spans and samples dated before 1700 or from 2200 on are refused. Each project takes up to 200,000 metric samples and 50,000 spans per second; raise `INGEST_METRIC_SAMPLES_PER_SECOND` or `INGEST_SPANS_PER_SECOND` **before upgrading** if a project sends more, so its senders aren't held back |
| **Web analytics auto refresh is off** | Anyone who kept the report open to watch it | Turn **Auto refresh** on and pick an interval |
| **Helm: brokers start without `DATABASE_DSN`** | Releases that pin `image.tag` below the chart's own release | Don't pin an older image with chart 0.8.0; its brokers would exit |

### Upgrade step by step

1. **Back up.** Make sure Postgres point-in-time recovery is current, or take a `pg_dump`, and that
   bucket versioning is on (see [Backup & restore](/docs/operations/backup-restore/)). Note your
   current version, and on Helm the release revision (`helm history obzly -n obzly`), so you can
   roll back.
2. **Check readiness.** **Obzly settings → Updates** shows **Ready for the next version** for every
   deployment.
3. **Prepare the integrations** from the table above: read keys for Grafana and scripts,
   `PUBLIC_URL`, `ALERT_EGRESS_ALLOWLIST` for a local SMTP relay, the AWS export prefix, and higher
   span or sample limits if you need them.
4. **Upgrade each Site.** With Helm, one `helm upgrade` with chart 0.8.0 rolls every tier
   (brokers one at a time) and restarts the bundled Valkey once. With your own manifests, roll the
   querier pods **right after** the api pods: api replicas use only
   executors that prove they hold `QUERIER_TOKEN`, so until the queriers are upgraded, queries run
   in the api process (slower, but correct). Ingest keeps going: api pods acknowledge a batch only
   once the brokers hold it, and collectors retry the brief errors of a restart.
5. **Upgrade the control plane** right after the Sites. A newer control plane in front of an older
   Site falls back to synchronous MCP queries, so the order matters.
6. **Upgrade the probes.** Their installer now checks `obzly-probe.service` against
   `checksums.txt` too.
7. **Verify.** **Updates** shows v1.2.5 and the schema up to date on every deployment. The
   **Ingestion status** card on busy projects shows no new refused data. Grafana dashboards load.
   `./main rotate-master-secret --status` shows one active key, available. Watch worker memory and
   query latency for 20 minutes.

### Docker Compose and VM installs

Re-run the installer to upgrade a VM install. On an install from before v1.2.5 it also restarts
Postgres and Valkey once, with Obzly stopped.

With your own `docker-compose.yml`, pull and restart as usual, then run this once:

```bash
docker compose restart postgres valkey
```

Why: older images re-owned everything under `./obzly-data` at each start. Older Compose files keep
Postgres and Valkey data in `./obzly-data/pgdata` and `./obzly-data/valkey-data`, so on Linux,
Postgres could then fail with "Permission denied" until restarted. From v1.2.5 the image only
touches its own data directory, so the old layout keeps working.

Moving the directories out of `./obzly-data` is optional. Back up Postgres first, then, from the
directory that holds `docker-compose.yml`:

```bash
docker compose exec postgres pg_dumpall -U postgres > obzly.sql
docker compose down
mv obzly-data/pgdata pgdata && mv obzly-data/valkey-data valkey-data
```

In `docker-compose.yml`, change `./obzly-data/pgdata` to `./pgdata` and `./obzly-data/valkey-data`
to `./valkey-data`, then start again with `docker compose up -d`.

New VM installs with ufw active bind ports 4005 and 4317 to `127.0.0.1` unless you open them.
Existing `docker-compose.yml` files keep their bindings; the installer says when their ports are
published on every interface. To keep one local, prefix it with `127.0.0.1:`.

### After the upgrade, as separate steps

None of these is needed, and each is safe to do later on its own:

- **Broker TLS** (Helm `tls.broker.secretName`): restarts all brokers together and pauses ingest
  for a minute or two. Do it only after the upgrade has finished. See
  [Broker TLS](/docs/deploy/helm/#broker-tls).
- **Master key outside the database** (`OBZLY_MASTER_KEY`) and rotation with
  `./main rotate-master-secret`. Back up the key apart from the database first. Rolling back below
  v1.2.5 is safe until the first rotation, not after. See the
  [master key rotation runbook](https://github.com/obzly/obzly/blob/main/docs/runbooks/master-key-rotation.md).
- **Narrow the AWS inventory role** from `ViewOnlyAccess` to the exact calls it makes. See
  [Cloud connections](/docs/how-to/cloud-connections/).
- **Untick Cloud data** on API keys that aren't cloud probe keys; keys from before v1.2.5 keep it.
- **A bucket lifecycle rule** deleting `query-results/` after a day, as a backstop for MCP query
  results (they are deleted after 30 minutes anyway).
- **Narrow older MCP tokens** to the Sites, projects and toolsets they need.

## Releases that need action

- **v1.3.11** (alert rules see buffered data; fixes to log patterns, web analytics, cost and posture): see
  [Upgrading to v1.3.11](#upgrading-to-v1311). Seven migrations. Create some collector files again, and let
  probes use `GET` and `PUT`.
- **v1.3.10** (one incident per outage, collector options, Endpoints page): see
  [Upgrading to v1.3.10](#upgrading-to-v1310). Two migrations. Move liveness probes off
  `/api/v1/system/health` first.
- **v1.3.9** (broker restarts keep batches, less broker traffic, collectors queue on disk): see
  [Upgrading to v1.3.9](#upgrading-to-v139). No migrations. Remove `INGEST_CONSUMER_REPLICAS`.
- **v1.3.8** (DuckDB recovery, pods stay within their data volume): see
  [Upgrading to v1.3.8](#upgrading-to-v138). One migration. Larger Helm volume defaults; set
  `SCRATCH_DISK_LIMIT` with your own manifests.
- **v1.3.7** (real user monitoring, screenshots of every run, fixes): see
  [Upgrading to v1.3.7](#upgrading-to-v137). New migrations. Upgrade workers before the API, and add web
  apps last.
- **v1.3.6** (Google Cloud Storage, Azure Blob, fixes): see
  [Upgrading to v1.3.6](#upgrading-to-v136). No migrations. Upgrade the control plane too if browser
  logs use its relay.
- **v1.3.5** (security and performance): see [Upgrading to v1.3.5](#upgrading-to-v135). Nine
  migrations. Check audit retention first; upgrade the Helm chart with the image.
- **v1.3.4** (AI Observability, `WITH` queries, fixes): see
  [Upgrading to v1.3.4](#upgrading-to-v134). One migration. Upgrade Sites first.
- **v1.3.3** (faster dashboards, quieter health alerts, bounded disk use): see
  [Upgrading to v1.3.3](#upgrading-to-v133). One migration.
- **v1.3.2** (AWS data sources, fixes): see [Upgrading to v1.3.2](#upgrading-to-v132). No migrations.
- **v1.3.1** (health checks that alert by default, grouped alerts, browser monitors, query fix): see
  [Upgrading to v1.3.1](#upgrading-to-v131). New migrations.
- **v1.3.0** (telemetry for private Sites through the control plane, log levels from JSON
  messages): see [Upgrading to v1.3.0](#upgrading-to-v130). One migration. Upgrade Sites before
  turning the relay on.
- **v1.2.7** (synthetics retries and failure reasons, refused logs by source, metric label
  lookups): see [Upgrading to v1.2.7](#upgrading-to-v127). Upgrade the probes to get retries. Two
  migrations.
- **v1.2.6** (broker and API memory, newest rows counted once, logs no longer refused for an odd
  level, size or timestamp, fields from log messages): see [Upgrading to v1.2.6](#upgrading-to-v126).
  Brokers default to a 4Gi memory limit. Two quick migrations.
- **v1.2.5** (long-running MCP queries, MCP token scope and activity, security review fixes,
  signed releases): see [Upgrading to v1.2.5](#upgrading-to-v125) for what can break and the steps.
  Upgrade the Sites (querier pods right after api pods), then the control plane, then the probes.
  Seven migrations, run at startup.
- **v1.2.4** (ingest that loses and duplicates nothing across failures, trace and metric views
  from rollups, MFA for every account): upgrade the Sites, then the control plane **right after**.
  - **Migrations:** nine, all additive.
  - **Between the two steps** an upgraded Site refuses Members without MFA who come through the
    older control plane, and a first central sign-in that would link to a local account with the
    same email (403), because the older control plane doesn't send `email_verified`.
  - **MFA is required for every role** and can't be turned off. Tell users before upgrading: anyone
    without MFA sets it up at their next sign-in. SSO sign-ins through a connector that trusts the
    provider's MFA still don't ask. API keys are unaffected.
  - **Verified emails:** existing users count as verified when they are the root admin, have no
    password, or completed an invite. A central user with an unverified email gets that 403 on a
    Site that already holds a local account with the email: remove the local account on the Site,
    or re-invite the email on the control plane.
  - **MCP write access is off by default.** Set `MCP_WRITE_ENABLED=true` on the server that serves
    `/mcp` to turn it back on; earlier grants then work again. See [MCP](/docs/how-to/mcp/#write-tools).
  - **Ingest:** a batch over a project's logs-per-second limit now gets `429` with `Retry-After`
    instead of a partial success, so senders retry it. New projects start at 5,000 lines/s; raise
    the limit of a project that catches up slowly after an outage. A failed API key or project
    lookup answers `503`, which senders retry.
  - **Backfill:** workers build span rollups and metric partials for existing data in the
    background. Until then, 30-day trace views can answer `422` or `408`. The 1-minute metric
    partials take about 75% of the raw samples' size for `METRICS_PARTIALS_1M_DAYS` days (default 7).
  - **Brokers** request a full CPU and spread one per node (`broker.hostSpread`). With your own
    manifests, copy the CPU request and the hostname spread from `deploy/kubernetes/eks/ha`.
  - **Changed responses:** trace, metric and service-map views out of time answer `408` (was 400),
    and a Prometheus API timeout answers `503` (was 422).
- **v1.2.3** (message patterns version 2, smaller log rollups, safer API shutdown): upgrade the
  Sites, then the control plane.
  - **Migrations:** two, additive.
  - **Patterns:** generated IDs, names, emails and pod suffixes no longer make a pattern each. A
    pattern the new rules don't change keeps its hash. For 7 days, Patterns, Anomalies and log
    pattern alerts leave regrouped patterns out of *new* and *dropped*.
  - **Rollups:** workers build the new per-minute and per-hour log rollups for existing segments in
    the background over a few hours. Volume & noise, Patterns and Health map get faster as they do.
  - **Shutdown:** a stopping API replica lets running queries finish for up to
    `SHUTDOWN_REQUEST_GRACE_SECONDS` (180). The Helm chart gives API pods a 240-second termination
    grace period; with your own manifests, set `terminationGracePeriodSeconds: 240`.
- **v1.2.2** (Synthetics honeycomb, SSO MFA trust, Infrastructure paging): upgrade the Sites, the
  control plane, then the probes.
  - **Migration:** one, additive. Connectors that trusted the provider's MFA become **When the
    provider reports it**, so sign-ins behave as before. See [SSO and MFA](/docs/how-to/sso-scim/#sso-and-mfa).
  - **Infrastructure API:** `GET /inventory/assets` pages and sorts on the Site; an unknown `sort` or
    `order` is a `400`.
- **v1.2.1** (fixes, SQL dashboard panels, Logs SQL alert rules, ingestion status tile): upgrade
  the Sites, the control plane, then the probes.
  - **Migration:** one, additive: alert rules accept the Logs SQL source. Before rolling back to
    v1.2.0, delete Logs SQL alert rules and SQL dashboard panels (v1.2.0 doesn't know them).
  - **Worker memory:** no new settings. Web analytics stages an hour's raw rows before shaping them
    (spilling to the query spill directory past the cap), and the inventory reads series times and
    labels in two passes. Workers at 4 GiB or less can still run out on very large hours.
  - **Verify:** no "inventory build failed" or "web analytics rollups failed" lines in the worker
    logs, and the inventory-build query under v1.2.0 is about 12 again.
- **v1.2.0** (UI v2, themes, project Overview, [Web analytics](/docs/how-to/web-analytics/),
  [new log views](/docs/how-to/explore-logs/), notification templates, MCP write tools): upgrade
  the Sites, the control plane, then the probes.
  - **Migrations:** eight, all additive. Rolling back to v1.1.0 works.
  - **Notifications:** alert rules gain a severity, taken from each rule's `severity` label
    (critical → Critical; high or error → High; warning or medium → Medium; info or low → Low;
    none → Medium); check rules that had no label. Messages start with a severity emoji, Slack
    messages use a colored bar, PagerDuty events carry the mapped severity instead of always
    `error`, and webhooks gain `kind`, `severity`, `description` and `link`. Set `PUBLIC_URL` on
    standalone installs so messages link back to Obzly. See
    [Alerts & notifications](/docs/how-to/alerts/).
  - **MCP:** existing tokens and connected apps stay read-only; write tools need the new
    `mcp:write` scope. Tool results are JSON with `structuredContent`; clients that read
    `truncated` on paged lists should use `nextCursor`. See [MCP](/docs/how-to/mcp/).
  - **SQL mode** refuses DuckDB's introspection and file functions (`duckdb_*`, `pragma_*`,
    `current_setting`, `read_*`, `glob`, `query()`, ...).
  - **Outbound call:** **Obzly settings → Updates** asks `api.github.com` for the latest release
    (anonymous, cached 6 hours). Set `UPDATE_CHECK=false` on air-gapped deployments.
  - **Memory:** workers cap every DuckDB handle and log a "DuckDB memory budget" line at startup,
    with a warning if the caps exceed the container limit. Workers below 4 GiB still warn.
  - **Verify:** worker memory stays under its limit, and
    `sum(increase(obzly_leader_task_runs_total{task="inventory-build",result="ok"}[1h]))` is about
    12 across all workers.
- **v1.1.0** ([cloud cost, security posture and recommendations](/docs/how-to/cloud-cost-posture/)):
  upgrade the Sites, the control plane, **then the probes**. A probe older than v1.1.0 ignores the
  Cost and Security posture uses, so their pages stay empty until it's upgraded.
  - **Migrations:** three, all additive. Rolling back to v1.0.0 works; until you upgrade again, the
    cost and posture alert rules a project turned on show "unknown rule source" and don't fire.
  - **Network:** probes post to the destination Site's `/v1/cloud/cost`, `/v1/cloud/posture` and
    `/v1/cloud/advice`. If the Site's ingress only admits the control plane apart from ingest
    paths, add these.
  - **Permissions:** nothing changes for inventory-only connections. To turn on Cost or Security
    posture, edit the connection, tick the use and run the CloudFormation stack update, Bicep
    deployment or CLI script the wizard writes; **Test access** checks each use. See
    [Cloud cost & posture](/docs/how-to/cloud-cost-posture/) for what each needs and costs.
  - **Fixes:** `./main --email ...`, `--reset-mfa` and `--reset-bootstrap-token` now work in a
    running container.
- **v1.0.0**: the first public release, from
  [github.com/obzly/obzly](https://github.com/obzly/obzly).

The full list, with every detail, is the
[upgrade runbook](https://github.com/obzly/obzly/blob/main/docs/runbooks/upgrade.md#releases-that-need-action).

## Order

1. **Each Site first, then the control plane, then the probes.** The control plane ships the UI
   and must not be more than one version newer than the Sites it proxies.
2. **Within a Site**: brokers one at a time (the PodDisruptionBudget allows one), then workers, then
   `api` and queriers. Migrations run at startup, under a lock, on whichever pod starts first; the
   others wait. Startup probes allow 10 minutes for them.
3. **After each Site**: **Updates** shows the new version, and the expanded row shows the schema up
   to date.

With Helm:

```bash
helm upgrade obzly deploy/helm/obzly -n obzly -f values.yaml --set image.tag=vX.Y.Z
```

The chart rolls brokers one pod at a time and keeps generated tokens. For Docker Compose, see
[Docker](/docs/deploy/docker/#upgrade).

## Rolling back

Roll back to the previous release only. Its pods see the newer schema as one release ahead (a
warning) and keep working, because migrations are additive: a release expands the schema, and the
cleanup comes a release later. The upgrade status refuses a rollback of two releases as a blocker; if
you must go back further, restore Postgres instead (see
[Backup & restore](/docs/operations/backup-restore/)).

**From v1.3.9 or later back to a version before v1.3.9**, first set `INGEST_COMPRESSION=off` on every
pod and check that `obzly_ingest_compression_active` is 0. Then wait at least 15 minutes, and until
`obzly_jetstream_stream_oldest_batch_age_seconds` is lower, for every stream, than the time since the
last pod changed. Older workers drop compressed batches.

With Helm, roll back with `helm rollback`, which restores the previous chart together with its
image, rather than pinning an older `image.tag` on the new chart. From v1.2.5, rolling back is safe
until you first rotate the master key, not after.

## After

Watch for 20 minutes: worker memory and restarts, the ingest buffer draining, and query latency
(see [Monitoring Obzly](/docs/operations/monitoring/)). Then move on to the next Site.
