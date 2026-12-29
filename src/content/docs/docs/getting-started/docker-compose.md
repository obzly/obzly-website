---
title: Docker Compose
description: "Run Obzly on one host with Docker Compose: the app container, Postgres and Valkey, with the ports, volumes and settings you need to start."
---

Obzly runs as one app container next to its own Postgres and Valkey containers. This is the same
shape the [install script](/docs/getting-started/quick-install/) sets up; use Compose directly if
you want to customize it or aren't on a Debian/Ubuntu host.

You need Docker Engine 20.10+ and Docker Compose v2.0+, and a host with at least 2 CPU cores,
4 GB of RAM and 20 GB of disk; see [System requirements](/docs/getting-started/requirements/).

## Set up

Run everything from the **repository root**, not from inside `deploy/docker/`: the example builds
the image from source, and its build context is the repository root where the `Dockerfile` lives.

```bash
git clone https://github.com/obzly/obzly.git
cd obzly
cp deploy/docker/docker-compose.yml.example docker-compose.yml
cp deploy/docker/.env.example .env
```

Edit `.env` and set a real `POSTGRES_PASSWORD`. One way to generate one:

```bash
openssl rand -hex 16
```

Everything else in `.env` is optional and documented in the file's comments. Then start it:

```bash
docker compose up -d --build
```

Obzly comes up on `http://localhost:4005`. The ports it publishes:

| Port | Serves |
| --- | --- |
| `4005` | Web UI, REST API and OTLP/HTTP (`/v1/logs`, `/v1/traces`, `/v1/metrics`) |
| `4317` | OTLP/gRPC |

Data lives in three directories beside `docker-compose.yml`: `./obzly-data` (Obzly's segments and
caches), `./pgdata` (Postgres) and `./valkey-data` (Valkey). Keep the Postgres and Valkey
directories out of `./obzly-data`, which belongs to the `obzly` container.

The ports are published on every interface, and Docker's port rules bypass ufw, so ufw can't
restrict them. To reach Obzly only through a reverse proxy on the same host, bind them to
`127.0.0.1` (`"127.0.0.1:4005:4005"`), or filter them with a cloud firewall.

For the first sign-in (bootstrap token, admin password and MFA), see
[Quick install: Sign in](/docs/getting-started/quick-install/#sign-in). The container is named
`obzly`, so the same `docker logs obzly` and `docker exec -it obzly ./main ...` commands apply.

## Use the published image instead of building

To run a release instead of building from source, replace the `build:` block of the `obzly`
service with:

```yaml
image: ghcr.io/obzly/obzly:${OBZLY_IMAGE_TAG:-v1.3.10}
```

and set `OBZLY_IMAGE_TAG` in `.env` to a release, for example `v1.3.10` (the newest is on the
[releases page](https://github.com/obzly/obzly/releases)). Pin a version rather than `latest`, so an
upgrade happens only when you change the tag. Images are published for `linux/amd64` and
`linux/arm64`.

## Configure

Add any setting from the [configuration reference](/docs/reference/configuration/) to the `obzly`
service's `environment:`. Common ones:

- `ADMIN_EMAIL` (set in `.env`): the bootstrap admin's login instead of `admin`. Changing it later
  renames the existing account rather than creating a second one.
- `TRUSTED_PROXIES`: the CIDR of your reverse proxy or load balancer, so logs, the audit log, rate
  limits and project IP allow-lists see real client IPs. Never use `0.0.0.0/0`.
- `PUBLIC_URL`: the address users reach Obzly at, so [MCP clients](/docs/how-to/mcp/) get the right
  OAuth origin.

Email (SMTP) for alert notifications and invites, and the notification channels themselves, are
set up in **Obzly settings → Notifications & alerting**, not in the environment. See
[Alerts & notifications](/docs/how-to/alerts/).

## Upgrade

When building from source:

```bash
git pull
docker compose up -d --build
```

With the published image:

```bash
docker compose pull && docker compose up -d
```

Only the `obzly` container is replaced; Postgres and Valkey data are untouched. Migrations run
automatically on startup. Check [Upgrade](/docs/operations/upgrade/) for versions that need action.

:::caution[A `docker-compose.yml` from before v1.2.5]
Older Compose files kept Postgres and Valkey data in `./obzly-data/pgdata` and
`./obzly-data/valkey-data`, and older images re-owned everything under `./obzly-data` at each
start, which on Linux broke Postgres until it was restarted. After upgrading to v1.2.5 or later, run
`docker compose restart postgres valkey` once. The old layout keeps working; to move the
directories out, see [Upgrade](/docs/operations/upgrade/#docker-compose-and-vm-installs).
:::

## Next steps

- [Create your first project and API key](/docs/getting-started/first-project/).
- Move older data to object storage, run every role separately for HA, or try multi-site:
  see [Docker](/docs/deploy/docker/).
- Plan backups: [Backup & restore](/docs/operations/backup-restore/).
