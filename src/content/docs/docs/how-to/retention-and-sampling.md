---
title: Set retention, sampling and quotas
description: Set how long a project keeps logs, traces and metrics, sample traces and noisy logs, and cap rate, log size and storage, with what each setting deletes.
---

<!-- Source: obzly/frontend/src/features/projects/ui/ProjectSettingsComponent.tsx, RetentionSamplingComponent.tsx, obzly/backend/internal/features/projects/models/{project,retention_policy}.go, obzly/backend/internal/features/logs/cleanup -->

Three things decide what a project stores: **retention** (how long), **sampling** (what share) and **quotas**
(how much at most). All are in **Project Settings**, and each project has its own.

This page is the steps. For which values to choose, see
[Retention and sampling best practices](/docs/best-practices/retention-and-sampling/).

## Before you start

You need to be an Owner or Admin of the project, or a system administrator.

:::caution[Deleted data can't be brought back]
Shortening retention or lowering a quota deletes stored data soon after you save: the cleanup runs every
minute. Sampling drops data for good too.
:::

## Set retention

| Data | Setting | Where |
| --- | --- | --- |
| Logs | **Log retention (days)**, 1 to 3650 | **Rate limiting & quotas** |
| Traces | **Trace retention (days)** | **Retention & sampling** |
| Raw metric samples | **Metric retention (days)** | **Retention & sampling** |
| 5-minute and 1-hour metric rollups | **Metric rollup retention (days)** | **Retention & sampling** |

1. Open **Project Settings** and set **Log retention (days)**. A new project keeps 180 days.
2. Set trace and metric retention. `0` means the same as logs.
3. To keep long-term trends cheaply, give metrics a short retention and set **Metric rollup retention
   (days)**. The rollups are kept that long after the raw samples are deleted, and charts of that period show
   fewer points. `0` deletes both together.
4. Click **Save Changes** on each card you changed.

For example, `30` for logs, `7` for traces, `30` for metrics and `395` for rollups keeps detail for a month and
metric trends for over a year.

If your organization has a [plan](/docs/how-to/users-roles-api-keys/#organizations-and-teams) with a shorter
retention, the plan's wins.

## Sample traces

Under **Retention & sampling**:

1. Set **Trace sampling (% kept)**, for example `20`.
2. Set **Always keep traces slower than (ms)**, for example `1000`. `0` turns it off.
3. Click **Save Changes**.

This is tail sampling: Obzly decides per whole trace, after it has seen all of it.

- A trace with an error is always kept.
- A trace over your duration is always kept.
- The others are kept at your percentage.

The decision is made once a day's spans are compacted, so the last day stays complete. Because of that, sampling
reduces storage and not the volume you send. To send less, sample in the SDK or the collector, which decides
before Obzly sees whether the trace failed.

Counts and rates that Obzly works out from stored spans cover only the kept traces.

## Sample logs

Log sampling happens as logs arrive (head sampling). A dropped line is never stored, so it can't be searched,
counted or alerted on.

1. On the **Logs** page, open **Volume & noise** to see which services and patterns fill your storage.
2. Next to a pattern, click **Apply rule…**, choose how much to keep, and click **Add rule**.

Or write a rule by hand under **Retention & sampling → Log sampling rules**:

1. Click **Add rule**. It starts as `debug`, 10% kept.
2. Set the service (empty means any), the level and the **% kept**. `0` drops every match.
3. Click **Save Changes**.

How rules apply:

- The first rule that matches wins. Logs no rule matches are all kept.
- Logs with the same trace ID are kept or dropped together.
- A project holds up to 50 rules.
- From v1.3.11 rules never drop lines with a status of 500 or more, with `panic`, `fatal`, `traceback`
  or `exception`, or AI events.
- A rule marked **Broad** (v1.3.11) matches every message with the same JSON keys. Delete it and add
  narrower rules from **Volume & noise**.

:::caution[Rules can match errors]
A hand-written rule with **Any level** or `error` samples error logs too. Give each rule a level, unless you mean
to drop errors.
:::

## Set quotas and rate limits

Looking for the **Access policy** in **Obzly settings**? See
[Manage users, roles and API keys](/docs/how-to/users-roles-api-keys/).

Under **Rate limiting & quotas**:

| Setting | New project | At the limit |
| --- | --- | --- |
| **Logs per second limit** | 5,000 | The whole request is refused with `429`, and the sender retries. Bursts up to 5 times the limit pass |
| **Maximum log size (KB)** | 64 | The message is cut to fit. `obzly_truncated_bytes` holds its original size |
| **Maximum logs amount** | 100 million | The oldest logs are deleted |
| **Maximum storage size (MB)** | 100,000 | The oldest logs are deleted |

1. Set each limit, or tick **Unlimited**.
2. Click **Save Changes**.

Turn the **Rate limiting & quotas** switch off to lift all four. Logs are then never refused or deleted for
their rate, size or number. **Log retention (days)** still applies, and so does an organization's plan.

The amount and storage quotas delete whole segments of the oldest logs, so the project can end up a little under
the limit. They are a safety net against a runaway service. If one keeps triggering, your logs are being deleted
sooner than your retention says: raise it, sample, or shorten the retention.

Spans and metric samples have rate limits that an operator sets for all projects: 50,000 spans and 200,000
samples a second per project (`INGEST_SPANS_PER_SECOND`, `INGEST_METRIC_SAMPLES_PER_SECOND`).

## Check it worked

- **Retention & sampling → Storage today** shows what each signal takes, and its retention in days.
- **Logs → Volume & noise** shows a sampled service's lines per day going down from the next day.
- **Project Settings → Data sources → Ingestion status** lists refused data. **Over the project's logs per second
  limit** means the rate limit is active.
- The project's audit log, at the bottom of **Project Settings**, records who changed a setting.

## Related

- [Explore logs: Volume & noise](/docs/how-to/explore-logs/#volume--noise)
- [What Obzly costs to run](/docs/cost/)
- [Backup and restore](/docs/operations/backup-restore/)
