---
title: Monitor Linux servers and Docker hosts
description: Collect journal logs, container logs, and CPU, memory and disk metrics from a Linux server or Docker host with a generated OpenTelemetry Collector config.
---

<!-- Source: obzly/frontend/src/features/projects/ui/dataSources/linuxDataSource.ts, dockerDataSource.ts, otelCollectorCommon.ts -->

One OpenTelemetry Collector per machine sends its logs and metrics to an Obzly project. Obzly generates
the config with an API key already in it.

| | Linux server | Docker host |
| --- | --- | --- |
| Runs as | A systemd service | A container |
| Logs | The systemd journal, every unit | Every container's log file |
| Metrics | CPU, memory, disk, filesystem, network and load of the host | The same for the host, plus each container's CPU, memory, network and disk |
| Also accepts | OTLP from apps on the machine | OTLP from other containers |

On Kubernetes, use the [Kubernetes collector](/docs/how-to/kubernetes-otel-collector/) instead.

## Before you start

- An Obzly project where you are Owner or Admin, since generating a config creates an API key.
- Outbound HTTPS from the machine to Obzly.
- Root on the server, or access to Docker on the Docker host.

## Linux server

1. Open **Project Settings → Data sources** and pick **Linux Server**.
2. Leave **API key** empty to create one, and check **Obzly endpoint**.
3. Leave **Accept OTLP from other machines** off, unless other hosts send through this one. The collector's
   OTLP ports have no authentication.
4. Click **Generate config** and save the result as `install-obzly-collector.sh` on the server.
5. Read the script, then run it:

   ```bash
   sudo bash install-obzly-collector.sh
   ```

The script is for Debian and Ubuntu. It downloads the collector's official `.deb` package from GitHub,
writes `/etc/otelcol-contrib/config.yaml`, and starts the `otelcol-contrib` service. On an RPM-based
distribution, change the download to the `.rpm` from the same release and install it with `rpm` or `dnf`.

The core of the config:

```yaml
receivers:
  journald:
    storage: file_storage

  host_metrics:
    collection_interval: 30s
    scrapers:
      cpu: {}
      memory: {}
      disk: {}
      filesystem: {}
      network: {}
      load: {}

exporters:
  otlp_http:
    endpoint: "https://obzly.harborline.example"
    headers:
      X-API-Key: "${env:OBZLY_API_KEY}"
```

The key is in a systemd drop-in,
`/etc/systemd/system/otelcol-contrib.service.d/obzly-env.conf`, not in the config. The collector saves its
place in the journal, so a restart carries on where it stopped.

### Collect an app's log file

The journal covers what systemd runs. To also read a file, add a receiver to
`/etc/otelcol-contrib/config.yaml` and name it in the logs pipeline:

```yaml
receivers:
  file_log/orders:
    include: [/var/log/orders/*.log]
    start_at: end
    storage: file_storage
    resource:
      service.name: orders

service:
  pipelines:
    logs:
      receivers: [journald, file_log/orders, otlp]
```

The service user needs read access to the file. Check the config, then restart the service:

```bash
sudo OBZLY_API_KEY=check otelcol-contrib validate --config=/etc/otelcol-contrib/config.yaml
sudo systemctl restart otelcol-contrib
```

## Docker host

1. Open **Project Settings → Data sources** and pick **Docker / Docker Compose**.
2. Leave **API key** empty to create one, check **Obzly endpoint**, and click **Generate config**.
3. Save `otel-collector-config.yaml` and `docker-compose.yml` in one directory. Keep them as two files: Docker
   Compose would try to fill in `${env:OBZLY_API_KEY}`, which is the collector's own syntax.
4. Start the collector:

   ```bash
   docker compose up -d otel-collector
   ```

It reads `/var/lib/docker/containers/*/*-json.log`, so containers must use Docker's `json-file` log driver.
Check it with:

```bash
docker info --format '{{.LoggingDriver}}'
```

:::note[Access it needs]
The container runs as root with read-only mounts of Docker's log directory, the Docker socket and the host's
root filesystem. The log files and the socket belong to root, and the filesystem is where the host's metrics
come from. Access to the Docker socket amounts to control of the host, so treat the collector's config and
image as you would root's.
:::

### Send traces from your containers

Containers on the same Docker network can use the collector as their OTLP endpoint, with no API key of their
own:

```yaml
services:
  orders:
    image: registry.harborline.example/orders:1.8.0
    environment:
      OTEL_SERVICE_NAME: orders
      OTEL_EXPORTER_OTLP_ENDPOINT: http://otel-collector:4318
      OTEL_EXPORTER_OTLP_PROTOCOL: http/protobuf
```

On the host itself, ports 4317 and 4318 are published on `127.0.0.1` only. See
[Instrument your app](/docs/how-to/instrument-your-app/) for the SDK side.

## Check it worked

1. Check the collector. On Linux:

   ```bash
   systemctl status otelcol-contrib
   journalctl -u otelcol-contrib -n 50
   ```

   On Docker:

   ```bash
   docker compose logs --tail 50 otel-collector
   ```

2. In Obzly, open **Project Settings → Data sources**. The host appears as **Sending** on the **Ingestion
   status** card. Metrics take up to 30 seconds, and logs start with lines written after the start.
3. Open **Infrastructure**. The machine is listed with its health within about 5 minutes.
4. On **Dashboards → Dashboard Presets**, create **Host & System Resources**, and **Container Resources** for a
   Docker host.

If nothing arrives, look for `401` or `connection refused` in the collector's log, then see
[Troubleshoot missing data](/docs/how-to/troubleshoot-missing-data/).

## Good to know

- **Host name.** The collector detects it, along with EC2, Google Cloud and Azure details. Set
  `OTEL_RESOURCE_ATTRIBUTES` in the collector's environment to override one, for example
  `host.name=edge-01`.
- **Batch size.** Keep the `send_batch_max_size` of the generated config (1,000 from v1.3.9). Obzly
  refuses a request with more than 5,000 logs as a whole.
- **Outages.** From v1.3.9, data that can't be sent waits on the machine's disk, up to 1 GiB each for
  logs, traces and metrics.
- **Self-signed certificate.** If Obzly uses one, uncomment the `tls` lines under the exporter.
- **Rotating the key.** Generate a new config, put its key in place of the old one, restart the collector, and
  delete the old key under **Project Settings → API keys**.

## Related

- [Infrastructure inventory](/docs/how-to/infrastructure/)
- [Alerts & notifications](/docs/how-to/alerts/): alert on disk space or memory.
- [Data sources](/docs/reference/data-sources/): Nginx, Postgres, Redis, Windows and more.
