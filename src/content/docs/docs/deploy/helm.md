---
title: Helm chart
description: "Deploy a highly available Obzly Site, a single pod or a control plane on Kubernetes with one Helm chart: values, broker TLS, ingress and upgrades."
---

One chart, in [`deploy/helm/obzly`](https://github.com/obzly/obzly/tree/main/deploy/helm/obzly),
deploys every role. It renders the same pods as the
[plain Kubernetes manifests](/docs/deploy/kubernetes-eks/), with values instead of edited YAML.

| `mode` | What runs |
| --- | --- |
| `ha` (default) | `broker` StatefulSet (NATS JetStream ingest buffer), `api` (UI, REST, OTLP, query coordination), `worker` (Parquet writes, compaction, retention, alert evaluation), `querier` (query executors) |
| `single` | One `SERVICE_MODE=all` pod on a PersistentVolumeClaim |
| `control-plane` | The [multi-site control plane](/docs/deploy/multi-site/) |

Postgres and object storage are always yours: RDS/Aurora, Cloud SQL, Azure Database
or any other Postgres, and S3, an S3-compatible store, Google Cloud Storage or Azure Blob. Valkey runs in the release unless you set `valkey.enabled: false` and point
the chart at your own. For cluster versions, node sizes, sizing by ingest volume and which tiers
can run on Spot nodes, see [System requirements](/docs/getting-started/requirements/#kubernetes).

## Install

```bash
kubectl create namespace obzly
helm install obzly deploy/helm/obzly -n obzly \
  --set config.objectStorageUrl='s3://harborline-obzly?region=eu-west-1' \
  --set secrets.databaseDsn='host=... user=obzly password=... dbname=obzly port=5432 sslmode=require' \
  --set serviceAccount.annotations.eks\.amazonaws\.com/role-arn=arn:aws:iam::111122223333:role/obzly-s3 \
  --set broker.nodeSelector.karpenter\.sh/capacity-type=on-demand
```

The chart's notes print how to reach the UI and the OTLP endpoints:

- UI and API: `kubectl -n obzly port-forward svc/<release> 4005:4005`, then open
  `http://localhost:4005`, or enable `ingress.enabled`.
- OTLP: gRPC on port `4317` of the service, HTTP at `:4005/v1/logs`, `/v1/traces`, `/v1/metrics`.

The first start creates the bootstrap admin (`config.adminEmail`, `admin` by default) and logs a
one-time bootstrap token for setting its password:

```bash
kubectl -n obzly logs -l app.kubernetes.io/instance=obzly --tail=-1 | grep bootstrapToken
```

The token is logged only once. If that pod is gone, print a new one (this works only while the
admin has no password yet):

```bash
# ha mode
kubectl -n obzly exec deploy/obzly-api -- /app/main --reset-bootstrap-token
# single or control-plane mode
kubectl -n obzly exec deploy/obzly -- /app/main --reset-bootstrap-token
```

### Object storage access

The `api`, `worker` and `querier` pods reach the bucket as their service account, without keys:

| Cloud | `config.objectStorageUrl` | `serviceAccount.annotations` | What it needs |
| --- | --- | --- | --- |
| [AWS](/docs/architectures/aws-eks/#object-storage-and-identity) | `s3://bucket?region=eu-west-1` | `eks.amazonaws.com/role-arn` | `s3:PutObject`, `s3:PutObjectTagging`, `s3:GetObject`, `s3:ListBucket` and `s3:DeleteObject` on the bucket |
| [Google Cloud](/docs/architectures/google-gke/#object-storage) | `gs://bucket` | `iam.gke.io/gcp-service-account` | `roles/storage.objectUser` on the bucket, and `roles/iam.workloadIdentityUser` for the Kubernetes service account |
| [Azure](/docs/architectures/azure-aks/#object-storage) | `azblob://container?storage_account=account` | `azure.workload.identity/client-id` | `Storage Blob Data Contributor` on the container, a federated credential, and `podLabels` with `azure.workload.identity/use: "true"` |

Google Cloud, Azure and `podLabels` need chart 0.9.6 (v1.3.6) or later. The links have the full
commands. Keys work too, through `secrets.extra` or your own Secret.

### Service accounts

The api, worker and querier tiers share one service account (`<release>`, or
`serviceAccount.name`), the one your IRSA or Pod Identity trust policy names. Brokers run as
`<release>-broker`, without annotations, since they never touch object storage.
`serviceAccount.perTier: true` gives api, worker and querier their own accounts, each with
`serviceAccount.tierAnnotations.<tier>` (for example a querier role that can only read the bucket);
add those names to the role's trust policy first.

Obzly never calls the Kubernetes API, so no pod mounts an API token. IRSA, EKS Pod Identity and
Azure workload identity mount their own and keep working. Set `serviceAccount.automountToken: true`
only for a sidecar that needs one.

### Secrets

By default the chart creates the Secrets from `secrets.*`; NATS and querier tokens left empty are
generated on install and kept on upgrade. In `ha` mode each tier gets its own Secret with only the
keys it reads (`<release>-api-secrets`, `-worker-secrets`, `-querier-secrets` and
`-broker-secrets`), so a node running a broker never receives the database password.
`<release>-secrets` still holds every value and keeps the generated tokens. `secrets.extra` keys go
to api, worker and querier (never brokers); narrow one with `secrets.extraTiers`, for example
`GITHUB_CLIENT_SECRET: [api]`.

To manage the Secrets yourself (External Secrets, Sealed Secrets, ...), either:

- **One Secret:** create it with `DATABASE_DSN`, `NATS_TOKEN` and `QUERIER_TOKEN` (ha mode), and
  optionally `VALKEY_PASSWORD` (external Valkey), the `GITHUB_*` / `GOOGLE_*` OAuth settings and
  any other setting, then set `secrets.existingSecret`. Brokers read only `NATS_TOKEN` (and
  `VALKEY_PASSWORD`) from it.
- **One per tier** (ha mode): `secrets.existingSecretPerTier.api`, `.worker`, `.querier` and
  `.broker`, each with the keys that tier reads.

The bundled Valkey always has a password, generated into `<release>-valkey`. It reads it from a
config file written at start and runs as the image's non-root user (uid 999) with a read-only root
filesystem. Override `valkey.podSecurityContext` where the platform assigns its own uids
(OpenShift).

### Broker TLS

Off by default: broker traffic stays inside the release's pods, behind `broker.networkPolicy` and
`NATS_TOKEN`. `tls.broker.secretName` turns on TLS 1.2+ on the brokers' client and cluster ports,
from a Secret with `tls.crt`, `tls.key` and `ca.crt` (for example from cert-manager with a CA
issuer). The certificate needs both server and client auth usages and must cover the broker Service
and every route host (`*.<release>-broker-headless.<namespace>.svc`).
`tls.broker.clientSecretName` adds client certificates that brokers then require.

Turning TLS on or off for a running release isn't a rolling change: TLS and plaintext brokers can't
route to each other. Do it as its own step, in a quiet hour, after any version upgrade has
finished, and restart every broker at once:

```bash
helm upgrade obzly deploy/helm/obzly -n obzly -f values.yaml --set tls.broker.secretName=obzly-broker-tls
kubectl -n obzly delete pod -l app.kubernetes.io/instance=obzly,app.kubernetes.io/component=broker
```

Ingest answers errors for the minute or two the brokers take to come back; collectors retry, and
acknowledged batches stay on the broker volumes. See the
[chart README](https://github.com/obzly/obzly/blob/main/deploy/helm/obzly/README.md#broker-tls).

## Production settings

- **`broker.nodeSelector` / `tolerations`**: on-demand nodes only. Brokers hold acknowledged
  batches until a worker writes them. Size `broker.storage.size` for about an hour of ingest and
  keep three times `broker.streamMaxBytes` inside it.
- **`broker.replicas`**: `3` (streams replicated three ways, one pod per zone) or `1` (no
  failover). `2` is refused.
- **`broker.followZone`** (on by default, v1.3.9): with three brokers on Kubernetes 1.31 or later, `api`
  and `worker` pods use the broker in their own zone, which saves cross-zone traffic. Run them in the
  brokers' zones. Some network plugins need a setting to honour it; without it nothing changes.
- **`broker.hostSpread`** (on by default): one broker per node, since two brokers on one node lose
  quorum with it. Brokers request a full CPU each and are limited to 4Gi of memory
  (`broker.resources`): a broker replays its streams' Raft logs into memory when it starts. A broker that stopped
  uncleanly rebuilds its streams before it is ready; `broker.startupSeconds` (1800) allows for
  that before it is restarted.
- **`api.requestGraceSeconds`** (180): a stopping `api` pod lets running queries finish this long,
  after flushing its buffered rows, so rollouts and scale-downs don't cut Logs queries off. The
  chart sets the pod's termination grace to match, and the API autoscaler waits
  `api.autoscaling.scaleDownStabilizationSeconds` (600) before removing a replica.
- **`querier.warmWaitSeconds`** (300): a querier joining running ones warms its cache before it
  takes queries, and the rollout waits for it. `querier.hostSpread` prefers one querier per node.
- **`api.dataSizeLimit`** (20Gi), **`worker.dataSizeLimit`** (20Gi) and **`querier.dataSizeLimit`**
  (28Gi): each pod's scratch volume. From v1.3.8 the chart also sets `SCRATCH_DISK_LIMIT` to it, so
  the pod stays inside the volume. With a small volume, large merges wait and heavy queries are refused.
- **`config.trustedProxies`**: your load balancer's CIDRs, so client IPs are real.
- **`api.autoscaling`** and **`querier.autoscaling`**: HPA on CPU. The HPA target is a share of
  the CPU request, which is 500m for `api` by default since chart 0.2.0 (`api.resources`; at 250m it flapped
  between replica counts and each scale-down cut off running queries).
- **`querier.networkPolicy`**: limits the executors' result port to `api` pods; needs a CNI that
  enforces NetworkPolicy.
- **`metrics.serviceMonitor`**: a Prometheus Operator PodMonitor for every tier. See
  [Monitoring Obzly](/docs/operations/monitoring/).
- **`config.rumPublicHosts`**: the host name you publish to website visitors for
  [real user monitoring](/docs/how-to/real-user-monitoring/#kubernetes).
- **`config.publicUrl`**: the address users reach Obzly at, for [MCP](/docs/how-to/mcp/) clients'
  OAuth.

### Volumes and file ownership

Since chart 0.2.0, pods run with `podSecurityContext.fsGroup: 1000` (and
`fsGroupChangePolicy: OnRootMismatch`) by default, so new volumes, such as the brokers' JetStream store and the querier cache, are writable
by the image's user without overrides. A fresh EBS volume is otherwise owned by root.

## Other settings

Any setting from the [configuration reference](/docs/reference/configuration/) goes in
`config.extra`, or `secrets.extra` for credentials. For example:

```yaml
config:
  extra:
    ALERT_EGRESS_DENYLIST: 172.20.0.0/16
```

Email (SMTP) and notification channels are not set here: set them up in Obzly settings (see
[Alerts & notifications](/docs/how-to/alerts/)).

Use `config.extra` for `QUERY_MAX_SCAN_GB`, or for `SITE_ID` and `CONTROL_PLANE_ISSUER` to enroll
the release as a Site in a [control plane](/docs/deploy/multi-site/).

A control plane serves SCIM at `/scim/v2`. If you provision users that way, keep it reachable
through the Ingress; see [SSO and SCIM](/docs/how-to/sso-scim/).

## Upgrade

```bash
helm upgrade obzly deploy/helm/obzly -n obzly -f values.yaml --set image.tag=vX.Y.Z
```

The chart rolls brokers one pod at a time and keeps generated tokens. See
[Upgrade](/docs/operations/upgrade/) for the order across Sites and the control plane.

Don't pin `image.tag` below the chart's own release: from v1.2.5 the chart starts brokers without
`DATABASE_DSN`, and older images' brokers exit without it.

## Restore

After a Postgres restore, reconcile the catalog with the bucket (see
[Backup & restore](/docs/operations/backup-restore/)):

```bash
kubectl -n obzly exec deploy/obzly-worker -- ./main reconcile
```

## Synthetics probe chart

The Synthetics probe has its own chart,
[`deploy/helm/obzly-probe`](https://github.com/obzly/obzly/tree/main/deploy/helm/obzly-probe). It
runs a probe group (three replicas sharing one token by default, spread across nodes and zones,
with a PodDisruptionBudget) and creates a service account for IRSA or Azure workload identity when
the group scans [cloud connections](/docs/how-to/cloud-connections/). See
[Synthetics probe](/docs/deploy/probe/).

## Architectures

Releases are published for `linux/arm64` and `linux/amd64`, so the chart pins no architecture.

## Not included

The chart doesn't run a migration Job (the app migrates at startup, under a lock), in-cluster
Postgres, or a Valkey operator.
