---
title: Quick install
description: Install self-hosted observability on one Debian or Ubuntu host with a single command. The script sets up Docker, Obzly, Postgres and Valkey.
---

<!-- Source: obzly/install-obzly.sh -->

The install script is the fastest way to run Obzly on one Linux host. It works on **Ubuntu,
Debian and Raspberry Pi OS** and must run as root. On other systems, use
[Docker Compose](/docs/getting-started/docker-compose/) instead.

```bash
sudo apt-get install -y curl && \
sudo curl -sSL https://github.com/obzly/obzly/releases/latest/download/install-obzly.sh \
| sudo bash
```

### Verify the release first (optional)

From v1.2.5, releases are signed with keyless [Sigstore](https://www.sigstore.dev) signatures, with
SBOMs and build provenance. To check the installer before running it, with
[cosign](https://docs.sigstore.dev/cosign/system_config/installation/) v3 or later:

```bash
VERSION=v1.3.11
curl -fsSL --remote-name-all \
  "https://github.com/obzly/obzly/releases/download/${VERSION}/"{checksums.txt,checksums.txt.sigstore.json,install-obzly.sh}
cosign verify-blob checksums.txt --bundle checksums.txt.sigstore.json \
  --certificate-identity-regexp '^https://github\.com/obzly/obzly/\.github/workflows/release\.yml@refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
sha256sum --check --ignore-missing checksums.txt
sudo bash install-obzly.sh
```

Images can be checked the same way with `cosign verify`; see
[Verifying a release](https://github.com/obzly/obzly/blob/main/SECURITY.md#verifying-a-release).

Check the [system requirements](/docs/getting-started/requirements/) first: at least 2 CPU cores, 4 GB of
RAM and 20 GB of disk.

Want to look around first? The [live demo](https://demo.obzly.com) runs the real UI in your browser with sample data.

## What the script does

1. Installs Docker and the Docker Compose plugin if they are missing, and enables Docker on boot so
   Obzly comes back after a reboot.
2. Creates `/opt/obzly` and, on the first run only, writes:
   - `/opt/obzly/.env` (mode `600`) with a randomly generated `POSTGRES_PASSWORD`;
   - `/opt/obzly/docker-compose.yml` with three containers: `obzly-postgres` (Postgres 18),
     `obzly-valkey` (Valkey) and `obzly` (the `ghcr.io/obzly/obzly` image). Obzly's data is stored
     under `/opt/obzly/obzly-data`, and Postgres and Valkey keep theirs beside it in
     `/opt/obzly/pgdata` and `/opt/obzly/valkey-data`.
3. If `ufw` is active, asks whether to open the web and OTLP ports (`4005/tcp` and `4317/tcp` by
   default) to every network. Both are plain HTTP and gRPC, without TLS. If you say no, or there is
   no terminal to ask on, it leaves ufw alone and binds both ports to `127.0.0.1`, because Docker's
   published ports bypass ufw. Pass `--open-firewall` or `--no-open-firewall` (or
   `OBZLY_OPEN_FIREWALL=yes|no`) to decide up front.
4. Pulls the image, starts the containers and waits for Obzly to report healthy.

The install log is written to `/var/log/obzly-install.log`.

:::note[Safe to re-run]
Re-running the script never overwrites an existing `docker-compose.yml` or `.env`, so your edits
and your Postgres password are kept. A re-run sets `OBZLY_IMAGE_TAG` in `.env` to the installer's
own release, pulls that image and restarts, so running the latest release's installer upgrades
Obzly. On an install from before v1.2.5, the first re-run also restarts Postgres and Valkey once
(with Obzly stopped), so they take back ownership of their data directories.
:::

## Options

Set these environment variables to change the defaults. Because the script runs under `sudo`, put
them after `sudo`:

```bash
curl -sSL https://github.com/obzly/obzly/releases/latest/download/install-obzly.sh \
| sudo OBZLY_IMAGE_TAG=v1.3.11 OBZLY_HTTP_PORT=8080 bash
```

| Variable | Default | What it does |
| --- | --- | --- |
| `OBZLY_IMAGE_TAG` | the installer's release (for example `v1.3.11`) | Image tag to install |
| `OBZLY_HTTP_PORT` | `4005` | Host port for the web UI, API and OTLP/HTTP |
| `OBZLY_OTLP_PORT` | `4317` | Host port for the OTLP gRPC receiver |
| `ADMIN_EMAIL` | `admin` (`superadmin` for a control plane) | Login of the bootstrap admin account. Only applied on the first install; edit `.env` later to change it |
| `OBZLY_ROLE` | `standalone` | `standalone`, `control-plane` or `site` (see below) |

### Installing a control plane or a Site

`OBZLY_ROLE` turns the same install into part of a [multi-site setup](/docs/deploy/multi-site/):

- `OBZLY_ROLE=control-plane` requires `PUBLIC_URL`: the control plane's public, browser-facing
  origin (scheme and host, no path), for example `https://cp.harborline.example`.
- `OBZLY_ROLE=site` requires `SITE_ID` (the slug you register the Site under in the control plane)
  and `CONTROL_PLANE_ISSUER` (the control plane's exact `PUBLIC_URL`). `SITE_NAME`,
  `CONTROL_PLANE_JWKS_URL` and `CONTROL_PLANE_EGRESS_CIDRS` are optional; see the
  [configuration reference](/docs/reference/configuration/).

```bash
curl -sSL https://github.com/obzly/obzly/releases/latest/download/install-obzly.sh \
| sudo OBZLY_ROLE=site SITE_ID=site-north CONTROL_PLANE_ISSUER=https://cp.harborline.example bash
```

## Sign in

Open `http://localhost:4005` (or `http://<server-ip>:4005` from another machine).

On first start Obzly creates the bootstrap admin account, `admin` unless you set `ADMIN_EMAIL`, and
writes a one-time **bootstrap token** to the container log. The sign-in page asks for that token
before it lets you set the admin password:

```bash
docker logs obzly 2>&1 | grep bootstrapToken
```

Admin accounts must set up TOTP multi-factor authentication (Google Authenticator, Authy,
1Password and similar apps work) at their first sign-in. Then continue with
[your first project](/docs/getting-started/first-project/).

:::caution[Plain HTTP]
The install serves unencrypted HTTP. Passwords, session tokens, API keys and all ingested data
travel in the clear. If `ufw` was active, the script also opened ports `4005` and `4317` to the
internet. Before using Obzly beyond local or trusted-network testing, put a TLS-terminating reverse
proxy (nginx, Caddy, Nginx Proxy Manager and so on) in front of it, stop exposing the ports
directly, and set `TRUSTED_PROXIES` so client IPs are real.
:::

### Lost bootstrap token

The token is logged only once, when the admin account is created, so it is gone if the container
was replaced or its log rotated. Print a new one (the previous token stops working):

```bash
docker exec -it obzly ./main --reset-bootstrap-token
```

This works only while the bootstrap admin has no password yet. Once it has one, use
[Reset the admin password](#reset-the-admin-password) instead.

## Manage the install

```bash
cd /opt/obzly && docker compose ps                          # status
cd /opt/obzly && docker compose logs -f                     # logs
cd /opt/obzly && docker compose pull && docker compose up -d   # apply a new OBZLY_IMAGE_TAG
```

To update, re-run the latest release's installer (the command at the top of this page), or set
`OBZLY_IMAGE_TAG` in `/opt/obzly/.env` to the new release and pull. Before updating, check
**Obzly settings → Updates** and read [Upgrade](/docs/operations/upgrade/).

## Reset the admin password

```bash
docker exec -it obzly ./main --email="admin"
```

You are prompted for the new password with hidden input. `--new-password=...` also works for
scripted use, but avoid it interactively: a password on the command line is visible to other
processes (`ps`) and stays in shell history.

Replace `admin` with the email of the account to reset, or with your `ADMIN_EMAIL` value for the
bootstrap admin. On a control plane the bootstrap account is `superadmin` by default. On a Site,
this resets the Site's own local (break-glass) account; centrally managed users are reset from the
control plane.

## Reset MFA for a lost authenticator

If an admin loses their authenticator and no other admin can use **Reset MFA** in user management,
clear it from the command line:

```bash
docker exec -it obzly ./main --email="admin" --reset-mfa
```

The user signs in with their password and is asked to set MFA up again. Add `--new-password` (or
run the password reset above) if the password is lost too. The reset is recorded in the audit log.

## Change the admin email

The bootstrap admin's login is the literal `admin` by default. Set `ADMIN_EMAIL` in
`/opt/obzly/.env` to a real email address and restart: the existing account is renamed in place,
not duplicated.

```bash
cd /opt/obzly && docker compose up -d
```
