---
title: Troubleshoot missing data
description: Find out why logs, traces or metrics don't show up in Obzly, from the ingestion status card and HTTP or gRPC status codes to limits, clocks and renamed labels.
---

<!-- Source: obzly/frontend/src/features/projects/ui/dataSources, obzly/backend/internal/features/{ingestion,otlp,logs/receiving,prometheus/remotewrite}, obzly/backend/internal/util/attrnames -->

Data goes missing in one of three places: it never reached Obzly, Obzly refused it, or it is stored and your search
doesn't match it. The steps below tell you which.

## Before you start

You need access to the project, and to the logs of whatever sends the data.

## 1. Look at the ingestion status

Open **Project Settings → Data sources** and read the **Ingestion status** card.

| What you see | What it means | Go to |
| --- | --- | --- |
| Your source is **Sending** | Data arrives and is stored | [Step 4](#4-it-arrives-but-you-cant-find-it) |
| Your source is **Quiet** (nothing for 5 minutes) or **Stopped** (nothing for 24 hours) | It worked before | [Step 2](#2-check-the-sender) |
| Refused data is listed | It arrives, and Obzly turns some away | [Step 3](#3-read-the-reason-for-the-refusal) |
| Your source isn't there, and nothing is refused | It never arrives, or its key is wrong | [Step 2](#2-check-the-sender) |

:::note[A wrong key doesn't show here]
Without a valid key, Obzly can't tell which project a request is for, so the card doesn't count it. The same goes for
senders turned away by an IP or domain filter. Look in the sender's log for a `401`, `403` or `400`.
:::

## 2. Check the sender

First test the address and the key by hand, from the machine that sends. An empty request is valid, so this stores
nothing:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://obzly.harborline.example/v1/traces \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_API_KEY" \
  -d '{"resourceSpans":[]}'
```

| Result | Cause |
| --- | --- |
| `200` | The address and key are right. The problem is in the sender's config |
| `401` | The key is missing, wrong, deleted or switched off. See [Keys and scopes](#keys-and-scopes) |
| `404`, or an HTML page | The address or path is wrong, or a proxy doesn't pass `/v1/` on |
| `000`, a timeout or `connection refused` | A firewall, DNS, or the wrong port |
| A certificate error | The machine doesn't trust Obzly's certificate |

If you get `200`, compare the sender's settings with these:

- **OTLP/HTTP** uses the UI's port (`4005`, or `443` behind a proxy). **OTLP/gRPC** uses `4317`. An HTTP exporter on
  4317, or a gRPC one on the HTTP port, fails.
- **The path.** `OTEL_EXPORTER_OTLP_ENDPOINT` takes the base address, without `/v1/traces`. A per-signal variable
  needs the full path.
- **The header** is `X-API-Key`, or `x-api-key` as gRPC metadata. Prometheus can also send the key as a Bearer token.
- **With a control plane**, send to the Site, not to the control plane. The control plane takes telemetry only through
  its [relay](/docs/deploy/multi-site/#send-telemetry-through-the-control-plane).
- **A signal may be off.** Check that `OTEL_LOGS_EXPORTER` and its siblings aren't `none`, and that a collector has a
  pipeline for that signal.
- **The start position.** The generated configs read log files from the end, so lines written before the
  collector started aren't sent. The Kubernetes config reads from the beginning from v1.3.10.

### Keys and scopes

- Every key can send data. No scope is needed, except **Send via control plane** for the relay.
- Reading is different: the PromQL and Jaeger APIs need the **Read metrics and traces** scope, and answer `401` to
  a key without it.
- Posting cloud cost and posture needs **Cloud data**, and gets a `403` without it.
- The key decides the project. A key from another project stores your data there, with a `200`.
- Check **Status** and **Last used** under **Project Settings → API keys**. If **Last used** is recent, the key is
  being accepted.

## 3. Read the reason for the refusal

On the card, click a reason for what it means, which sources it came from and how to stop it. The counts are for the
last 24 hours, per attempt, so a request retried five times counts five times.

| Reason | Is data lost? | What to do |
| --- | --- | --- |
| **Over the project's logs per second limit** | No, senders retry | Raise the [limit](/docs/how-to/retention-and-sampling/#set-quotas-and-rate-limits) or send less |
| **Ingest buffer full**, **Ingest briefly unavailable** | No, senders retry | If it lasts, tell your operator. See [Monitoring](/docs/operations/monitoring/) |
| **Empty message** | Only the blank lines | Drop blank lines in the collector. The generated configs do |
| **Request over the size limit** | Yes | Lower the batch size. See [Size limits](#size-limits) |
| A metric value that isn't a number, or one record over 8 MB (v1.3.9) | Only that record | Fix it at the sender. The rest of the request is stored |
| `INVALID_TIMESTAMP` | Yes, those spans or samples | Fix the clock or the unit. A time in seconds sent as nanoseconds is a common cause |

A sender retries only for so long. If a limit stays exceeded, its queue fills and it drops data itself, which only its
own log shows.

### Status codes

What the sender's log shows, for OTLP and the plain HTTP endpoint:

| HTTP | gRPC | Meaning | Retried by OTLP senders |
| --- | --- | --- | --- |
| `200`, `202` | `OK` | Accepted. With OTLP, `partial_success` counts records that were refused | |
| `400` | `INVALID_ARGUMENT` | Not valid OTLP, too large, or refused by a domain or IP filter | No |
| `401` | `UNAUTHENTICATED` | Missing or wrong key | No |
| `403` | | Plain HTTP endpoint: domain or IP not allowed | No |
| `404` | | Plain HTTP endpoint: no such project | No |
| `413` | | Plain HTTP endpoint or remote write: too large | No |
| `429` | `RESOURCE_EXHAUSTED` | Over a rate limit, or the buffer is full. `Retry-After` says how long to wait | Yes |
| `503` | `UNAVAILABLE` | Briefly unavailable | Yes |

Prometheus remote write gets `503` where OTLP gets `429`. See
[its table](/docs/how-to/prometheus-remote-write/#when-prometheus-logs-an-error).

### Size limits

| Limit | Value | Over it |
| --- | --- | --- |
| Logs per request | 5,000 | The whole request is refused |
| Spans per request | 50,000 | The whole request is refused |
| Metric samples per request | 200,000 | The whole request is refused |
| OTLP body, before and after decompression | 32 MiB | The whole request is refused |
| One log request, OTLP or plain HTTP | 10 MB of log records | The whole request is refused |
| One log message | The project's **Maximum log size (KB)**, 64 by default | Stored, cut to fit |

In a collector, cap the batches:

```yaml
processors:
  batch:
    send_batch_size: 1000
    send_batch_max_size: 1000
```

### Domain and IP filters

Under **Project Settings → Security policies**:

- **Filter by IP address** applies to logs. If a proxy sits in front of Obzly, the address it sees may be the proxy's.
- **Filter by domain** applies to logs, and checks the `Origin` header that browsers send. A web page must be on an
  allowed domain. OTLP logs without an `Origin`, as collectors and server SDKs send them, need only a valid API key. The
  plain HTTP log endpoint refuses requests without one.
- **Before v1.3.6**, Filter by domain refused all OTLP logs with a `400`. If a collector's logs stopped when you turned it
  on, [upgrade](/docs/operations/upgrade/#upgrading-to-v136), or turn it off.

## 4. It arrives, but you can't find it

Clear every filter on the **Logs** page and search the last 15 minutes. Then go through these.

**The time is off.** A log keeps the time its sender gave it. If that machine's clock is behind, the log is in the past:
search the last 24 hours. A log more than 5 minutes in the future gets its arrival time instead, and its own time is kept
in `obzly_original_timestamp`. To find those:

```text
obzly_original_timestamp:*
```

**The name is different.** Obzly stores attribute, label and metric names without dots:

| Sent | Stored |
| --- | --- |
| `service.name` | `service_name` |
| `resource.k8s.pod.name` | `k8s_pod_name` |
| `system.cpu.time` | `system_cpu_time` |

**The match is too strict.** Values are case-sensitive, except for `level`. `field=value` needs the whole value, and
`field:value` finds part of it.

**The level is `info`.** A log with no level, or one Obzly doesn't know, is stored as `info`. The original is in
`obzly_original_level`.

**The field is inside the message.** Turn on **Parse JSON messages into fields** or its key=value twin under **Project
Settings → Log parsing**. It applies to logs received from then on. See
[Fields from log messages](/docs/how-to/promoted-fields/#fields-from-log-messages).

**It was sampled out.** Check **Log sampling rules** and **Trace sampling (% kept)** under
[Retention & sampling](/docs/how-to/retention-and-sampling/).

**It was deleted.** Compare the age of the data with the project's retention. If logs vanish sooner, the project is over
**Maximum logs amount** or **Maximum storage size (MB)**, and its oldest logs are deleted to fit.

**You are in another project or Site.** Check the picker at the top.

## Check it worked

The source is **Sending** on the **Ingestion status** card, and no new refusals are counted. The card refreshes every 30
seconds.

To hear about it next time, create an [alert rule](/docs/how-to/alerts/) on **Logs (count)** for the service, with the
condition `< 1`.

An assistant connected through [MCP](/docs/how-to/mcp/) can run the same checks: ask it why a service shows no data.

## Related

- [Data sources](/docs/reference/data-sources/)
- [Instrument your app](/docs/how-to/instrument-your-app/)
- [Monitoring Obzly](/docs/operations/monitoring/): when the problem is Obzly itself.
