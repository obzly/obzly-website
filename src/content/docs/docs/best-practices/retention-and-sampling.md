---
title: Log, trace and metric retention and sampling
description: How long to keep logs, traces and metrics in Obzly, what to sample without losing errors, and how to move old Parquet to cheaper S3 storage classes.
---
<!-- Source: obzly/frontend/src/features/projects/ui/RetentionPoliciesComponent.tsx, obzly/ARCHITECTURE.md, obzly/docs/configuration.md, obzly/backend/internal/features/projects/services/project_service.go, docs/how-to/explore-logs.md, docs/getting-started/requirements.md -->

Decide retention by the question the data answers, not by one number for everything. Then remove the
volume nobody reads. Obzly has separate settings for each signal, so you can do both per project.

The step-by-step screens are in [Retention and sampling](/docs/how-to/retention-and-sampling/). This
page is about what to choose.

## Start from the question

| Question | Signal | A sensible start |
| --- | --- | --- |
| What broke in the last deploy? | Traces | 14 to 30 days |
| Why did this customer's order fail last month? | Logs with IDs | 30 to 90 days |
| Is this week worse than the same week last year? | Metric rollups | 13 months or more |
| Who accessed this system last spring? | Audit and access logs | What your policy says, in a project of its own |

The day counts are advice, not limits of the product. Every setting accepts up to 3,650 days.

Put data with a legal retention period in its own project. Its retention is then easy to explain, and
nobody shortens it while cleaning up debug logs.

## Know what a day costs

Obzly's planning figure is 8 times compression, so 100 GB of raw logs a day becomes about 12.5 GB
stored. The stored total is what retention multiplies:

| Raw per day | Stored per day | 30 days | 90 days | 1 year |
| --- | --- | --- | --- | --- |
| 100 GB | 12.5 GB | 375 GB | 1.1 TB | 4.6 TB |
| 1 TB | 125 GB | 3.75 TB | 11.3 TB | 45.6 TB |

Compression depends on your data, so check **Stored today** on the **Volume & noise** tab against
these numbers. [Cost](/docs/cost/) turns them into money.

## Set retention per signal

In **Project settings**, **Log retention (days)** is the base. Under **Retention & sampling**:

| Setting | Advice |
| --- | --- |
| **Trace retention (days)** | Shorter than logs. Traces are for recent problems. `0` follows the log retention, which is usually too long |
| **Metric retention (days)** | 30 to 90 days of raw samples is enough for most dashboards |
| **Metric rollup retention (days)** | Long. Rollups keep one point per 5 minutes and per hour, so a year of history stays readable after the raw samples are gone |

Watch the project's log limits as well. **Maximum logs amount** and **Maximum storage size (MB)** delete
old logs even when they are younger than the retention. See
[Production checklist](/docs/best-practices/production-checklist/#set-the-projects-limits-on-purpose).

## Sample logs: remove noise, keep evidence

Open **Volume & noise** in Logs before you write a rule. Usually a handful of patterns make up much of
the volume.

- **Drop health checks and debug lines.** Nobody searches them, and they hide what matters.
- **Keep 10% of chatty info lines.** The rate stays visible: multiply by ten.
- **Never sample errors.** Obzly doesn't suggest it, and neither should you.
- **Order rules from narrow to broad.** The first match wins, so "checkout, any level, keep 100%" must
  stand above "any service, info, keep 10%".

Two consequences to know before you turn a rule on:

- **It is permanent.** Lines that are sampled out are never stored.
- **Counts change.** Charts and log-count alerts see only the kept lines. An alert at 1,000 lines in
  five minutes never fires after you keep 10% of them. Correct those thresholds in the same change, or
  alert on a metric instead.

Lines of the same trace are kept or dropped together, so a sampled request keeps its whole story.

## Sample traces: keep the interesting ones

**Trace sampling (% kept)** decides after the fact. Obzly stores every span first, then thins out a day
once that day's data is compacted. Errors are always kept, and so is any trace slower than **Always
keep traces slower than (ms)**. About the last 30 hours stay complete.

That order has advantages: you lose no errors, and yesterday's incident is whole when you
investigate it. It also has a limit: it saves storage, not network traffic or ingest capacity.

- Start at **10%** kept, with the slow threshold at your latency objective, for example 1,000 ms.
- Sample in the SDK too only if sending every span is the problem. Head sampling chooses before it knows
  whether the request failed, so it drops errors as well. See
  [Instrumentation](/docs/best-practices/instrumentation/#sample-late-if-you-can).

Take rates and error ratios for alerts from metrics, not from sampled traces.

## Move old data to a cheaper class

Obzly tags every upload to S3 with `obzly-stream`, `obzly-project` and `obzly-level`, so a bucket
lifecycle rule can treat a project's traces differently from its logs. This moves one project's spans
to Standard-IA after 30 days:

```json
{
  "Rules": [
    {
      "ID": "checkout-spans-ia",
      "Status": "Enabled",
      "Filter": {
        "And": {
          "Tags": [
            {"Key": "obzly-stream", "Value": "spans"},
            {"Key": "obzly-project", "Value": "YOUR_PROJECT_ID"}
          ],
          "ObjectSizeGreaterThan": 1048576
        }
      },
      "Transitions": [{"Days": 30, "StorageClass": "STANDARD_IA"}]
    }
  ]
}
```

- **Use only classes that read at once**: Standard-IA or Glacier Instant Retrieval. A query fails on an
  object in a class that must be restored first.
- **Leave small objects alone.** Moving an object under 1 MB costs more than it saves.
- **Don't expire objects with a lifecycle rule.** Let Obzly's retention delete them. A file that
  disappears while the catalog still names it is reported as damage.
- **Do the sum for data that is searched often.** The cheaper classes charge for each read.

## Checklist

- [ ] Each project has a retention you can justify; legal data is in its own project
- [ ] Trace retention is set, not left to follow logs
- [ ] Metric rollups are kept for a year or more
- [ ] Log amount and storage limits sit above what the retention stores
- [ ] Noisy patterns are dropped or sampled; no rule touches errors
- [ ] Log-count alerts were corrected after sampling
- [ ] Trace sampling keeps errors and slow traces
- [ ] Lifecycle rules use only instantly readable classes and never expire telemetry
