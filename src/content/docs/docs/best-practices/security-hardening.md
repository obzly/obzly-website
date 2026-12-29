---
title: Obzly security hardening guide
description: Harden a self-hosted Obzly - master key, scoped API keys, TLS between tiers, network policies, SSO and MFA, webhook limits and signed images.
---
<!-- Source: obzly/SECURITY.md, obzly/docs/configuration.md, obzly/docs/runbooks/master-key-rotation.md, obzly/deploy/helm/obzly/values.yaml, obzly/deploy/helm/obzly/README.md, docs/how-to/sso-scim.md, docs/how-to/mcp.md -->

Obzly's defaults are closed where they can be: MFA is required, new projects require an API key, and
AI assistants can only read. This page covers what the defaults can't decide for you, in the order
of how much each one matters.

## Keep the master key out of the database

The master key encrypts stored secrets (single sign-on client secrets, MFA seeds, channel
credentials) and signs sessions. By default it lives in Postgres, so anyone with a copy of the
database, including a backup, has the key next to everything it protects.

Supply it from your secret manager instead:

```bash
openssl rand -base64 48
```

Put the value in the Secret the chart reads, as `OBZLY_MASTER_KEY`, and roll out every pod. Then:

```bash
# Make it the active key and re-encrypt everything stored.
kubectl -n obzly exec deploy/obzly-worker -- ./main rotate-master-secret

# After 30 days, when no old session is left, delete the old key.
kubectl -n obzly exec deploy/obzly-worker -- ./main rotate-master-secret --retire
```

Back the key up separately from the database, and keep it as long as any backup made with it. If you
lose it, the secrets it protected can only be entered again.

## Give each tier only the secrets it reads

A broker never needs the database password, and only `api` pods need OAuth client secrets. When the
chart creates the Secrets, it already splits them by tier. When you manage them, do the same:

```yaml title="values.yaml"
secrets:
  existingSecretPerTier:
    api: obzly-api
    worker: obzly-worker
    querier: obzly-querier
    broker: obzly-broker
```

`NATS_TOKEN` and `QUERIER_TOKEN` must be two different random strings. One guards the ingest buffer,
the other the query results.

On AWS, go one step further and give queriers a role that can only read the bucket:

```yaml title="values.yaml"
serviceAccount:
  perTier: true
  tierAnnotations:
    api:
      eks.amazonaws.com/role-arn: arn:aws:iam::111122223333:role/obzly-s3
    worker:
      eks.amazonaws.com/role-arn: arn:aws:iam::111122223333:role/obzly-s3
    querier:
      eks.amazonaws.com/role-arn: arn:aws:iam::111122223333:role/obzly-s3-read
```

Add the new service account names to each role's trust policy before you switch this on.

## Close the network

**Let the load balancer reach port `4005` and nothing else.** The metrics port `9464` has no sign-in,
and `4319` serves query results.

**Publish only the RUM host to website visitors.** If you use
[real user monitoring](/docs/how-to/real-user-monitoring/#1-publish-the-paths-visitors-need), give it a host
name of its own, set `RUM_PUBLIC_HOSTS`, and let the public load balancer route that name and no other.
Obzly itself can stay private.

**If you add a web application firewall, use rules made for Obzly.** The default rules of AWS WAF, Azure WAF and
OWASP block telemetry and searches. See [AWS WAF, Azure WAF and OWASP
rules](/docs/best-practices/web-application-firewall/).

**Check that your network policies are enforced.** The chart creates policies for the brokers,
queriers and bundled Valkey, but a cluster without an enforcing CNI ignores them silently. Test it:

```bash
kubectl run np-test --rm -it --image=busybox:1.37.0 --restart=Never -- \
  nc -zv -w 3 obzly-broker.obzly.svc 4222
```

It should time out. If it connects, the policies aren't working.

**Limit who scrapes.** By default any pod in the cluster can reach the metrics port of brokers and
queriers. Narrow it to your Prometheus:

```yaml title="values.yaml"
metrics:
  scrapers:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: monitoring
      podSelector:
        matchLabels:
          app.kubernetes.io/name: prometheus
```

## Encrypt traffic between the parts

TLS at the load balancer protects traffic up to the cluster. Inside, it depends on your network. Turn
these on if nodes share a network with other workloads, or if policy requires it:

| Traffic | Setting | Notes |
| --- | --- | --- |
| OTLP over gRPC, port `4317` | `tls.otlpGrpc.secretName` | API keys travel in it. Needed whenever `4317` is reachable without a proxy that ends TLS |
| Query results, port `4319` | `tls.queryResults.secretName` | The rows of every search |
| Broker client and cluster ports | `tls.broker.secretName` | Turning it on restarts all brokers at once. Do it in a quiet hour, not during an upgrade |
| Postgres | `sslmode=require` or stricter in `DATABASE_DSN` | |
| External Valkey | `valkey.external.ssl: true` | |

Certificates are read again when their files change, so cert-manager rotation needs no restart.

## Issue one key per source, with the fewest scopes

- **Create a key for each collector, cluster or service.** You can then revoke one source without
  touching the rest, and see which one went quiet. The Data Sources catalog does this for you.
- **Never read with an ingest key.** Grafana needs a key with **Read metrics and traces**. A
  collector's key shouldn't have it, because that key sits on every node.
- **Keep Cloud data and Send via control plane off** except on the keys that need them.
- **Clear out unused keys.** The API keys page lists the ones that haven't been used for 7 days.
- **Leave Require API key on.** Turn it off only for a project that takes logs from browsers, and then
  limit **Filter by domain** and the rate.
- **For fixed senders, turn on Filter by IP address.** It works only when `config.trustedProxies` is
  right.

## Sign-in and roles

- **Use OIDC single sign-on, and map groups to roles.** Someone removed
  from a group loses its roles at their next sign-in. SAML isn't supported.
- **Keep Require verified email on.** Without it, someone who can register any address at your
  provider can take over the account with that address.
- **Decide about MFA once.** Every account needs Obzly's MFA. If your provider enforces it already,
  set **Trust the provider's MFA** to **When the provider reports it**, not **Always**.
- **Use SCIM to remove people.** SCIM deactivates the accounts it created and ends their sessions and
  tokens at once. For accounts that existed before SCIM, it only suspends the membership in the
  organization. Without SCIM, personal tokens of single sign-on users stop
  `SSO_TOKEN_SIGN_IN_MAX_AGE_DAYS` (30) after their last sign-in. Lower that if 30 days is too long.
- **Keep global admins few.** They read every project and manage channels, which hold credentials.
  Project owners can do daily work without that role.

## Limit outgoing requests

An alert webhook is a request that Obzly makes to an address a user typed. Obzly refuses private
addresses and cloud metadata endpoints by default.

- Add only the receivers you need to `ALERT_EGRESS_ALLOWLIST`, as narrow CIDRs.
- Put your cluster's service range in `ALERT_EGRESS_DENYLIST`.
- On synthetics probes, set `OBZLY_PROBE_DENY_CIDRS` to the networks checks must never reach.
- On a control plane, list your Sites in `CONTROL_PLANE_EGRESS_ALLOWLIST`, and on each Site set
  `CONTROL_PLANE_EGRESS_CIDRS`, so neither talks to anything else.

```yaml title="values.yaml"
config:
  extra:
    ALERT_EGRESS_ALLOWLIST: 10.60.8.0/24
    ALERT_EGRESS_DENYLIST: 172.20.0.0/16
```

## AI assistants

[MCP](/docs/how-to/mcp/) access is read-only: `MCP_WRITE_ENABLED` is `false`, and that also holds for
tokens that were once given write access. Leave it so unless a team has a use for it. Logs can
contain text written by strangers, and an assistant that reads it shouldn't be able to act on it.
Give tokens only the projects and toolsets they need.

## Keep secrets out of telemetry

Obzly stores what you send. The best place to remove a card number or token is the application, and
the next best is the collector, before the data leaves the host. See
[Instrumentation](/docs/best-practices/instrumentation/#remove-what-you-must-not-store).

## Verify what you install

Release images are signed with [Sigstore](https://www.sigstore.dev). Check the signature before you
deploy or copy an image to your own registry:

```bash
VERSION=v1.3.10
cosign verify "ghcr.io/obzly/obzly:${VERSION}" \
  --certificate-identity "https://github.com/obzly/obzly/.github/workflows/release.yml@refs/tags/${VERSION}" \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

Fixes go into the latest release only, so plan to upgrade regularly. Report a vulnerability
privately, as [SECURITY.md](https://github.com/obzly/obzly/blob/main/SECURITY.md) describes.

## Audit

The audit log records who changed what. Entries are kept for `AUDIT_LOG_RETENTION_DAYS`, 365 by
default. If a rule requires longer, raise it (`0` keeps them forever) before the first entries reach
that age, and export CSV files to a place Obzly's admins can't change.

## Checklist

- [ ] Master key supplied from a secret manager, old key retired, separate backup
- [ ] Each tier reads its own Secret; NATS and querier tokens differ
- [ ] Only `443` is reachable from outside; network policies tested
- [ ] With RUM: the public load balancer answers only the RUM host name
- [ ] With a WAF: [Obzly's exclusions](/docs/best-practices/web-application-firewall/) loaded, count mode first
- [ ] TLS on `4317` if it is reachable; TLS to Postgres and Valkey
- [ ] One API key per source; read scope only on reader keys; unused keys removed
- [ ] OIDC with group mapping; verified email required; few global admins
- [ ] Webhook allow and deny lists set
- [ ] `MCP_WRITE_ENABLED` still `false`, or on for a written reason
- [ ] Image signatures verified in the deployment pipeline
- [ ] Audit log retention matches your policy
