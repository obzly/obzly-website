---
title: Obzly production checklist
description: What to set before real traffic reaches a self-hosted Obzly - quotas, brokers, Postgres, timeouts, keys, monitoring and a restore drill, each with its reason.
---
<!-- Source: obzly/deploy/helm/obzly/values.yaml, obzly/docs/configuration.md, obzly/docs/runbooks/backup-restore.md, obzly/docs/runbooks/dr.md, obzly/docs/runbooks/broker-memory.md, obzly/docs/runbooks/upgrade.md, obzly/backend/internal/features/projects/services/project_service.go, obzly/deploy/observability/prometheus/obzly-rules.yaml -->

Work through this before you point production at a new Site. Each item says what goes wrong without
it, and the exact setting. If you haven't chosen a layout yet, start with the
[reference architectures](/docs/architectures/).

## Keep acknowledged data safe

**Run `ha` mode with three brokers on on-demand nodes.** An `api` pod answers success only when the
brokers hold the batch. With three brokers, one can fail and nothing is lost. On Spot nodes, two can
disappear together, and that is the one failure that loses data already accepted.

```yaml title="values.yaml"
mode: ha
broker:
  replicas: 3
  nodeSelector:
    karpenter.sh/capacity-type: on-demand
```

**Size the broker volume for an hour of ingest.** The volume is your grace period when the worker or
object storage has a problem. Each signal's buffer holds 10 GiB by default, so three of them fit the
default 50 GiB volume. If you raise `broker.streamMaxBytes`, raise `broker.storage.size` with it.
When a buffer is full, Obzly answers `429` and collectors retry.

**Keep the brokers' memory limit at 4 GiB or more.** A broker reads its logs into memory when it
starts. One that runs out restarts in a loop, at the worst moment. The `ObzlyBrokerRaftLogLarge`
alert warns you before that; the fix is a higher `broker.resources.limits.memory`.

**Give collectors a retry queue on disk.** Obzly tells a sender to retry when it is overloaded. A
collector with only a queue in memory loses it on a restart. Use `file_storage` for the sending
queue; see [Instrumentation](/docs/best-practices/instrumentation/#use-a-collector-and-give-it-a-queue).

## Set the project's limits on purpose

A new project starts with these limits, because an unlimited project can fill a small install:

| Setting in **Project settings** | Default | What happens at the limit |
| --- | --- | --- |
| **Logs per second limit** | 5,000, with bursts of 5 times that | Senders get `429` and retry |
| **Maximum log size (KB)** | 64 | Larger logs are cut to fit and marked `obzly_truncated_bytes` |
| **Maximum logs amount** | 100,000,000 | Older logs are deleted |
| **Maximum storage size (MB)** | 100,000 (100 GB) | Older logs are deleted |
| **Log retention (days)** | 180 | Older logs are deleted |

The third and fourth surprise people: a busy project reaches 100 million logs long before 180 days,
and then keeps less history than the retention says. Decide the retention you need, then raise both
limits above what that retention stores. To rely on retention alone, turn off **Rate limiting &
quotas**. That also removes the rate limit, so do it only where you trust the senders.

Metrics and spans have limits of their own for each project: `INGEST_METRIC_SAMPLES_PER_SECOND`
(200,000) and `INGEST_SPANS_PER_SECOND` (50,000).

## Protect Postgres

Postgres holds the catalog of every stored segment. Without it, the files in object storage are not
searchable.

- **Run a standby in another zone**, and turn on point-in-time recovery with at least 7 days of
  backups.
- **On Postgres you run yourself, set `archive_timeout = 60s`.** The recovery point is then about a
  minute even when the database is quiet.
- **Check `max_connections`.** Each `api`, `worker` and `querier` pod opens up to 20 connections
  (`database.maxOpenConns`). Four `api` pods, one worker and two queriers need 140, plus the extra
  pods of a rolling update.

## Protect the bucket

- **Turn on versioning**, and expire noncurrent versions later than your oldest Postgres backup: 14
  days for 7 days of backups. Compaction replaces small files with larger ones. A catalog restored
  to last Tuesday needs the files that existed last Tuesday.
- **Check soft delete on Google Cloud and Azure.** It may already be on, for 7 days. Use it or versioning
  as the recovery window, not both, because each keeps and bills deleted files.
- **Block public access**, and let only Obzly's role or key write to it.
- **Expire `query-results/` after a day.** Obzly removes these files itself; the rule is a backstop.

## Fix the front door

- **Set every idle or read timeout to at least 180 seconds.** A wide search may take 170. Load
  balancers often stop at 30 or 60, and users see a `504` that looks like an Obzly fault.
- **Set `config.trustedProxies`** to the addresses your load balancer connects from. Otherwise every
  client shares the load balancer's address, and sign-in limits, IP allow-lists and the audit log
  are wrong.
- **Set `config.publicUrl`.** Invite emails and MCP sign-in need it.
- **Tune the WAF before it blocks.** With default rules it drops telemetry without a trace in Obzly. Use the
  [tested policies](/docs/best-practices/web-application-firewall/).
- **Expose port `443` only.** Keep `9464` (metrics), `4319` (query results) and the broker ports
  inside the cluster.

## Get the first day's access right

- Sign in with the bootstrap token, set the admin password, and store the password where two people
  can reach it. You need this account when single sign-on is down.
- Connect [single sign-on](/docs/how-to/sso-scim/) and map groups to roles before you invite people
  one by one.
- Move the master key out of the database before the first secrets are stored. Doing it later means a
  rotation. See [Security hardening](/docs/best-practices/security-hardening/#keep-the-master-key-out-of-the-database).

## Watch Obzly from outside Obzly

A Site that is down can't tell you so.

- Load [`obzly-rules.yaml`](https://github.com/obzly/obzly/blob/main/deploy/observability/prometheus/obzly-rules.yaml)
  into a Prometheus that doesn't depend on this Site, and set `metrics.serviceMonitor.enabled: true`
  or scrape port `9464`.
- Have something else request `/api/v1/system/ready` every minute: a probe that reports to another
  Site, or your cloud's uptime check.
- Make sure at least one channel receives [health alerts](/docs/operations/monitoring/#health-checks).
  They go to every channel that is open to all projects.

These alerts deserve a page. The rest can wait for the morning:

| Alert | Why it can't wait |
| --- | --- |
| `ObzlySegmentFlushFailing` | Rows are being lost |
| `ObzlyIngestBufferFilling` | Ingest will be refused when it is full |
| `ObzlyObjectStoreErrors` | Uploads and older searches are failing |
| `ObzlyTargetDown` | Part of Obzly is gone |
| `ObzlyAlertNotificationsFailing` | Your other alerts may not arrive |

## Rehearse

- **Restore once before you go live.** Restore Postgres into a scratch environment, run `reconcile`,
  and open a search and a trace. Repeat every quarter. The steps are in
  [Backup and restore](/docs/operations/backup-restore/#restore-drill).
- **Kill one pod of each role** while collectors send, and check that no data is missing.
- **Roll out an upgrade** on a test Site first. Read [Upgrade](/docs/operations/upgrade/) for each
  release you pass through.

## Checklist

- [ ] `ha` mode, three brokers, on-demand nodes, three zones
- [ ] Broker volume holds an hour of peak ingest; memory limit 4 GiB or more
- [ ] Collectors queue on disk and retry
- [ ] Log amount and storage limits are above what your retention stores
- [ ] Postgres has a standby, point-in-time recovery and enough connections
- [ ] Bucket is private and versioned, with noncurrent versions kept longer than backups
- [ ] Timeouts are 180 seconds or more on every hop
- [ ] `trustedProxies` and `publicUrl` are set
- [ ] Break-glass admin stored safely; single sign-on works; master key is outside the database
- [ ] Alert rules loaded in a separate Prometheus; an outside check watches the Site
- [ ] One restore drill done, with the time it took written down
