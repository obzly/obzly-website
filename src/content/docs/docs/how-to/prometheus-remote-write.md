---
title: Send Prometheus metrics with remote write
description: Forward metrics from an existing Prometheus server to Obzly with remote_write, choose which series to send, and read the status codes when it fails.
---

<!-- Source: obzly/backend/internal/features/prometheus/remotewrite, obzly/docs/configuration.md; Prometheus options from https://prometheus.io/docs/prometheus/latest/configuration/configuration/#remote_write, read 22 December 2026 -->

If you already run Prometheus, keep it. Its remote write feature sends a copy of every sample to Obzly,
where you can chart it next to your logs and traces and keep it for longer.

## Before you start

- Prometheus with access to its configuration file, and outbound HTTPS to Obzly.
- An [API key](/docs/how-to/users-roles-api-keys/#create-an-api-key) of the project. Any key can send data.
- The address of the Site that holds the project. A control plane takes telemetry only
  [through its relay](/docs/deploy/multi-site/#send-telemetry-through-the-control-plane).

## Set it up

1. Put the key in a file only Prometheus can read:

   ```bash
   sudo install -m 600 -o prometheus /dev/null /etc/prometheus/obzly-key
   printf '%s' 'YOUR_API_KEY' | sudo tee /etc/prometheus/obzly-key >/dev/null
   ```

2. Add this to `prometheus.yml`:

   ```yaml
   global:
     external_labels:
       prometheus: harbor-prod-1

   remote_write:
     - name: obzly
       url: https://obzly.harborline.example/api/v1/write
       authorization:
         credentials_file: /etc/prometheus/obzly-key
   ```

   `authorization` sends the key as a Bearer token. The key identifies the project, so there is no project ID
   in the URL.

3. Check the file and reload Prometheus:

   ```bash
   promtool check config /etc/prometheus/prometheus.yml
   sudo systemctl reload prometheus
   ```

Remote write sends samples scraped from now on. It doesn't copy what Prometheus already holds.

### With several Prometheus servers

Give each server its own `external_labels`, as above. Without a label that differs, two servers that scrape the
same target write to the same series.

## Send only what you need

Fewer series cost less to store and are faster to query. Drop what you never look at with
`write_relabel_configs`, which runs just before sending and doesn't change what Prometheus keeps:

```yaml
remote_write:
  - name: obzly
    url: https://obzly.harborline.example/api/v1/write
    authorization:
      credentials_file: /etc/prometheus/obzly-key
    write_relabel_configs:
      # Go runtime internals
      - source_labels: [__name__]
        regex: go_.*
        action: drop
      # One label with too many values
      - regex: request_id
        action: labeldrop
```

The options are described in Prometheus's
[remote_write reference](https://prometheus.io/docs/prometheus/latest/configuration/configuration/#remote_write).
Drop a label only when the series stay different without it. Two series left with the same labels collide.

## Check it worked

1. Wait for a scrape or two, then query Obzly with a key that has the **Read metrics and traces** scope:

   ```bash
   curl -G "https://obzly.harborline.example/api/v1/metrics/YOUR_PROJECT_ID/api/v1/query" \
     -H "X-API-Key: YOUR_READ_KEY" \
     --data-urlencode 'query=count by (prometheus) (up)'
   ```

2. Or add a **Metrics** panel to a [dashboard](/docs/how-to/dashboards/) with the query `up`.
3. On Prometheus itself, look at how far behind it is and what failed:

   ```text
   rate(prometheus_remote_storage_samples_failed_total[5m])
   prometheus_remote_storage_samples_pending
   ```

## When Prometheus logs an error

| Status | Meaning | What to do |
| --- | --- | --- |
| `204` | Accepted | |
| `400` | The payload isn't valid, or a request holds over 200,000 samples | Lower `max_samples_per_send` if you raised it (Prometheus's default is 2,000) |
| `401` | The key is missing or wrong | Basic auth isn't supported. Use `authorization` or an `X-API-Key` header |
| `413` | The request is over 32 MiB, or 64 MiB once decompressed | Send smaller requests |
| `415` | Remote Write 2.0 | Remove `protobuf_message`, or set it to `prometheus.WriteRequest`, the default |
| `503` | Over the rate limit, or the ingest buffer is full or unavailable | Nothing: Prometheus keeps the samples and sends them again. If it lasts, see below |

Obzly answers `503`, not `429`, when it is busy, because Prometheus always retries a `5xx` and retries a `429`
only when told to.

A project takes up to 200,000 samples a second by default, with bursts of 5 times that. An operator changes it
with `INGEST_METRIC_SAMPLES_PER_SECOND`. To work out your own rate, run this on Prometheus:

```text
rate(prometheus_remote_storage_samples_total[5m])
```

## Good to know

- **Names** made of letters, digits and `_` are kept as they are. Any other character becomes `_`, so the
  recording rule `job:requests:rate5m` is stored as `job_requests_rate5m`.
- **Counter or gauge** comes from the metadata Prometheus sends. Without it, names ending in `_total`, `_sum`,
  `_count` or `_bucket` are counters.
- **Recording and alerting rules** stay in Prometheus. To alert from Obzly, write the PromQL in an
  [alert rule](/docs/how-to/alerts/).

## Related

- [Grafana & PromQL](/docs/how-to/grafana-promql/): query these metrics from Grafana.
- [Set retention and sampling](/docs/how-to/retention-and-sampling/): keep raw samples and rollups for different times.
- [Migrate from Grafana](/docs/migrate/grafana/)
