---
title: OpenTelemetry instrumentation best practices
description: Instrument services for Obzly with OpenTelemetry - names, trace context in logs, collector queues, cardinality, sampling and removing secrets.
---
<!-- Source: obzly/ARCHITECTURE.md, obzly/docs/configuration.md, obzly/docs/LOG_FIELDS.md, obzly/frontend/src/features/projects/ui/kubernetesOtelConfig.ts, docs/how-to/kubernetes-otel-collector.md, docs/how-to/promoted-fields.md, docs/getting-started/send-first-logs.md -->

Good telemetry is decided in the application and the collector, long before a query. These are the
choices that make data in Obzly easy to search and cheap to keep. For setup, see
[Instrument your app](/docs/how-to/instrument-your-app/).

## Name every service, the same way everywhere

Set three resource attributes on every process:

```bash
export OTEL_SERVICE_NAME=checkout
export OTEL_RESOURCE_ATTRIBUTES=service.version=2.14.0,deployment.environment.name=production
```

- **`service.name`** ties logs, traces and metrics together, and the service map is built on it. The
  OpenTelemetry default is
  [`unknown_service`](https://opentelemetry.io/docs/languages/sdk-configuration/general/), which puts
  every forgotten service into one.
- **`service.version`** answers "did the deploy cause it?" in one click. Set it from your build.
- **`deployment.environment.name`** separates environments, if they share a project. Separate projects
  are better: see [Multi-tenancy](/docs/best-practices/multi-tenancy/).

Don't put the version, host or environment in the service name. `checkout-prod-v2` is a new service at
every release.

For everything else use OpenTelemetry's
[semantic conventions](https://opentelemetry.io/docs/concepts/semantic-conventions/) before you invent a
name. Obzly stores names with underscores, so `http.route` is searched as `http_route`. When the same
name is set at several levels, the record wins over the scope, and the scope over the resource.

## Put the trace ID in every log line

This is worth more than any other single change. With it, you go from an error line to the trace of that
request, and back.

- If the SDK sends your logs over OTLP, the trace and span IDs are attached for you.
- If you write logs to standard output, add `trace_id` and `span_id` to each line with your language's
  log bridge, and write JSON.

Keep context flowing between services as well. The W3C `traceparent` header is
[on by default](https://opentelemetry.io/docs/languages/sdk-configuration/general/) in OpenTelemetry. A
proxy or queue that drops it cuts the trace in two.

## Write logs as events, not sentences

```json
{"level":"error","msg":"payment declined","order_id":"A-1042","provider":"example-pay","reason":"card_expired"}
```

- **Keep the message constant and put the variables in fields.** Obzly groups similar messages into
  patterns, and "payment declined" with fields is one pattern you can count and alert on.
- **Always set a level.** A line without one is stored as `info`, so an error among them is easy to miss.
- **One event, one line.** A stack trace belongs in a field of the event, not in 40 lines of its own.
- **Send real timestamps in UTC.** A log dated more than five minutes ahead is stored at the time it
  arrived.

If you can't change the application, turn on **Parse JSON messages into fields** or **Parse key=value
messages into fields** in **Project settings → Log parsing**.

[Promote](/docs/how-to/promoted-fields/) the few fields you filter on every day, such as `order_id`.
A project has 12 slots and a slot can't be used again, so wait until you know which fields those are.

## Use a collector, and give it a queue

SDKs can send straight to Obzly. In production, put an OpenTelemetry Collector between them:

- the application hands off its data in milliseconds, whatever happens further on;
- the API key is in one place, not in every service;
- filtering and masking are configured once;
- moving to another backend, or sending to two, doesn't touch the applications.

```yaml title="collector.yaml"
extensions:
  file_storage:
    directory: /var/lib/otelcol/queue

receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
  batch:
    send_batch_size: 2500
    send_batch_max_size: 2500

exporters:
  otlp_http/obzly:
    endpoint: https://obzly.harborline.example
    headers:
      X-API-Key: ${env:OBZLY_API_KEY}
    sending_queue:
      enabled: true
      storage: file_storage
    retry_on_failure:
      enabled: true
      max_elapsed_time: 0s

service:
  extensions: [file_storage]
  pipelines:
    logs:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlp_http/obzly]
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlp_http/obzly]
    metrics:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlp_http/obzly]
```

- **`storage: file_storage`** keeps unsent batches on disk, so a collector restart during an outage
  loses nothing. The directory must exist and be on a volume that survives the restart.
- **`max_elapsed_time: 0s`** retries without giving up. Obzly answers `429` when a project is over its
  limit or the buffer is full, and expects the sender to come back.
- **The batch size** of 2,500 stays within Obzly's 5,000-record limit. Obzly's generated configs use
  1,000, which also keeps long log lines within the 10 MB a request.

`otlp_http` is the exporter's name in recent collector releases. Older ones call it `otlphttp`.

## Keep metric cardinality down

Every combination of label values is a series of its own. Three labels with 10, 50 and 200 values can
make 10 × 50 × 200 = 100,000 series from one metric.

- **Never use an ID as a label**: no user, order, session or request ID. Put those in logs and spans.
- **Use the route, not the URL.** `/orders/{id}` is one value; `/orders/1042` is one for each order.
- **Remove labels you don't query** in the collector, before they are stored.
- **Use classic histograms.** Obzly turns them into `_bucket`, `_sum` and `_count`. It skips
  exponential histograms and summaries, so an SDK set to export those sends nothing you can see.

Delta and cumulative temporality both work: Obzly adds up deltas as they arrive.

## Sample late, if you can

Send every span if your network and ingest can take it, and let the project's **Trace sampling** thin
them out afterwards. It keeps every error and every slow trace, because it decides after the request is
over.

If you must send less, sample at the root so whole traces are kept or dropped together:

```bash
export OTEL_TRACES_SAMPLER=parentbased_traceidratio
export OTEL_TRACES_SAMPLER_ARG=0.25
```

This keeps a quarter of all traces and also loses three quarters of the failed ones. Take error rates
from metrics, which are not sampled. See
[Retention and sampling](/docs/best-practices/retention-and-sampling/#sample-traces-keep-the-interesting-ones).

## Remove what you must not store

Do it in the collector, before the data leaves your host. This deletes credentials and masks card numbers
in log messages and text attributes:

```yaml title="collector-redaction.yaml"
processors:
  transform/redact:
    error_mode: ignore
    log_statements:
      - context: log
        statements:
          - delete_key(attributes, "http.request.header.authorization")
          - delete_key(attributes, "http.request.header.cookie")
          - replace_pattern(body, "\\b\\d{13,16}\\b", "[card]") where IsString(body)
          - replace_all_patterns(attributes, "value", "\\b\\d{13,16}\\b", "[card]")
    trace_statements:
      - context: span
        statements:
          - delete_key(attributes, "http.request.header.authorization")
          - delete_key(attributes, "http.request.header.cookie")
```

Add `transform/redact` before `batch` in the `logs` and `traces` pipelines. The pattern also hits other
long numbers, such as millisecond timestamps, so test it on your own lines first. A pattern only catches
what it knows: not logging the value is the real fix.

## Start with what pays off

1. Automatic instrumentation for HTTP, database and queue clients in each service.
2. The trace ID in every log line.
3. Spans you write yourself around the few operations the business cares about, with the IDs you will
   search for.
4. One or two metrics for what the business counts, such as orders placed.

Adding spans around every function makes traces longer, not clearer.

## Checklist

- [ ] `service.name`, `service.version` and the environment are set on every process
- [ ] Attribute names follow the semantic conventions
- [ ] Logs carry `trace_id`, a level and fields; messages are constant
- [ ] A collector with an on-disk queue and endless retry sits in front of Obzly
- [ ] No metric label holds an ID or a raw URL
- [ ] No service exports exponential histograms or summaries
- [ ] Head sampling is off, or is used knowingly
- [ ] Credentials and personal data are removed before they leave the host
- [ ] Key fields are promoted after a week of real queries, not before
