---
title: Backup & restore
description: What to back up in an Obzly deployment (Postgres, object storage and key material), how to do it, and the exact order to restore in.
---

The targets: an **RPO of 5 minutes** for the catalog and identity data in Postgres, and **no
loss** for segments already uploaded to object storage.

## What holds what

| Store | Holds | Backup |
| --- | --- | --- |
| Postgres | Users, projects, settings, dashboards, alert rules, the segment catalog (`stream_segments`), and the master keys (`master_keys`, plus `secret_keys` on installs from before v1.2.5) unless they come from `OBZLY_MASTER_KEY`, the root of trust | Continuous WAL archiving and base backups (point-in-time recovery) |
| Object storage | Every uploaded segment (Parquet) | Bucket versioning, plus cross-region replication for DR |
| JetStream (brokers) | Acknowledged batches not yet written to Parquet | None: a buffer, replicated three ways across zones |
| Valkey | Caches, rate limits, leases | None: rebuilt at start |
| Local disks / `emptyDir`s | Segments not yet uploaded, caches | None: uploaded within seconds; caches refill |

A control plane is the same, minus segments. Its Postgres is the identity root for every Site
(users, SSO, organizations, Site grants), so restore it first.

On a single host without object storage, the data directory (`./obzly-data`) holds every segment
and needs backing up too.

## Postgres: point-in-time recovery

Any tool that archives WAL continuously and takes base backups works. The RPO depends on how often
a WAL segment is shipped: set `archive_timeout = 60s` so even a quiet database ships within a
minute.

- **RDS / Aurora**: automated backups give point-in-time recovery to any second within the
  retention window. Set retention to at least 7 days.
- **Self-managed**: pgBackRest (`archive-async=y`, `repo1-type=s3`,
  `repo1-cipher-type=aes-256-cbc`) or wal-g (`WALG_S3_PREFIX`, `WALG_LIBSODIUM_KEY`), with
  `archive_command` pointing at them, `archive_timeout = 60s`, a full backup weekly and
  differentials daily.
- **CloudNativePG in the cluster**: `spec.backup.barmanObjectStore` (WAL archiving to S3, with
  `encryption: AES256` or SSE-KMS) and a `ScheduledBackup`.

:::caution[Encrypt backups with a key held outside the database]
Unless the master key comes from `OBZLY_MASTER_KEY`, backups contain it next to the secrets it
protects: SSO client secrets, MFA seeds, notification channel credentials and session signing.
Read access to the backup bucket is access to those secrets. Moving the key to `OBZLY_MASTER_KEY`
and retiring the stored one ([master key rotation](https://github.com/obzly/obzly/blob/main/docs/runbooks/master-key-rotation.md))
keeps it out of later backups. Then back the key up separately, and keep every key that a
retained backup was made under: a database restored without its key can't be decrypted.
:::

## Object storage

Turn on **versioning** for the segment bucket, with a noncurrent-version expiry longer than your
Postgres backup retention (for example 14 days). Compaction deletes its inputs once the merged
output is cataloged; a catalog restored to before that merge needs those inputs back. For regional
DR, add cross-region replication. Lifecycle rules by upload tag or date prefix are unaffected.

On Google Cloud Storage and Azure Blob, versioning or soft delete with the same window does this. After a
restore, undelete the objects before you run `reconcile`.

## Key material

The master key encrypts and signs everything else. It is in the `master_keys` table (one active
key), plus, on installs from before v1.2.5, the original key in `secret_keys` until it is retired,
plus any key supplied through `OBZLY_MASTER_KEY` or `OBZLY_MASTER_KEY_FILE`, which is never in the
database. So:

1. **Restores are full-database only, and must finish before any Obzly process (or migration job)
   touches the database.** An app that starts against an empty database creates a new key; a
   data-only restore on top of it leaves the restored key unused, and every session, SSO secret and
   MFA seed then fails to verify or decrypt. Startup logs "secret_keys holds a key the master key
   ring doesn't" in that case.
2. **Start the restored database with the same `OBZLY_MASTER_KEY`** (every key the backup was made
   under) if you use it.
3. **Check after every restore**: `./main rotate-master-secret --status` shows one active key,
   available. Then confirm that one SSO sign-in and one MFA verification succeed, and that an
   existing session still works.
4. **If a key is lost for good**, what it protected can't be recovered, only re-entered: SSO
   client secrets entered again, MFA re-enrolled (`/app/main --email <user> --reset-mfa`), a new
   control-plane signing key (Sites refresh it automatically), and everyone signs in again.

## Restore order

1. **Stop** `api`, `worker` and `querier` (scale to 0). Brokers may stay up: they keep
   acknowledged batches until a worker writes them.
2. **Restore Postgres** to the chosen point (the latest, for a lost primary). Run the key-material
   check before going on.
3. **Start one `worker`.** It runs migrations if the restore point predates the running release,
   then drains the brokers.
4. **Reconcile the catalog with object storage**, from any pod with the release's image and config:

   ```bash
   /app/main reconcile                                            # report only
   /app/main reconcile --apply --adopt-since 2026-10-06T11:00:00Z # repair; use your restore point
   ```

   From v1.3.6 it stops without changing anything when the bucket doesn't exist or can't be listed.
   `--apply` also stops when more than half of the segments are missing, which usually means that
   `OBJECT_STORAGE_URL` names the wrong bucket. Check it, and add `--force` only if the files really
   are gone. Before v1.3.6, `--apply` on a wrong bucket marks live data as lost: read the report first.

5. **Start `api` and `querier`.** Check the upgrade status in **Obzly settings → Updates** (expand
   the deployment): schema up to date, no backlog blockers.

On Docker Compose the same command is `docker exec -it obzly ./main reconcile`; on Kubernetes,
`kubectl -n obzly exec deploy/obzly-worker -- ./main reconcile` (Helm) or
`kubectl -n obzly exec deploy/obzly -- ./main reconcile` (single-replica manifests).

### Reconcile findings

| Finding | Meaning | What `--apply` does |
| --- | --- | --- |
| `lost` | The catalog names a segment whose object (and local copy) is gone, typically because the restore point predates a compaction whose inputs were then deleted without bucket versioning | Moves the row to `lost_segments` so queries stop failing on it. Restore the object version first if versioning has it, then run again |
| `reuploadable` | The object is gone but this pod still has the file | Uploads it |
| `orphan` | An object no catalog row knows, uploaded after `--adopt-since` (the restore point) | Adds the catalog row from the file. Without `--adopt-since`, orphans are only reported |
| `orphan-old` | An object no catalog row knows, uploaded before the restore point: data retired by retention or compaction but never deleted from the bucket | Never adopted, since that would bring retired data back. Remove it with a bucket lifecycle rule or by hand |
| `orphan-overlapping` | An orphan that overlaps cataloged data of its project, typically a compaction output whose inputs the restored catalog still lists | Never adopted automatically, since that would double those rows. Delete it if the inputs are intact, or adopt it by hand |
| `size-mismatch` | The object's size doesn't match the catalog | Nothing; compare with the bucket's object versions |

Exit code `2` means findings remain. Objects newer than `--orphan-min-age` (1 hour) are skipped as
possibly in flight; `--projects` and `--streams` narrow a run.

## Integrity audit

Every `INTEGRITY_AUDIT_HOURS` (168) a worker samples `INTEGRITY_AUDIT_PERCENT` (1%, at most
`INTEGRITY_AUDIT_MAX_SAMPLES` = 500) of uploaded segments and checks that each object exists with
the cataloged size and row count. Results appear in the upgrade status (**Obzly settings → Updates**), in the
`obzly_integrity_audit_*` metrics, and in the `ObzlyIntegrityAuditFailures` /
`ObzlyIntegrityAuditStale` alerts (see [Monitoring Obzly](/docs/operations/monitoring/)). On any
failure, run `reconcile` (report only) and follow the findings above.

## Restore drill

Run a drill quarterly and after any change to backups, on copies, never against production
Postgres:

1. Create a scratch Postgres with WAL archiving (`archive_mode = on`, `archive_timeout = 60s`) and
   load it with a `pg_dump` of the production database.
2. Record `SELECT count(*), md5(string_agg(t::text, ',')) FROM master_keys t` (and the same for
   `secret_keys` while it holds the original key). Start an Obzly `api`
   against it and sign in, keeping the session token.
3. Take a base backup, then write a heartbeat row every second, keeping what each insert
   acknowledged.
4. Kill the primary and discard its data directory.
5. Restore from the base backup and the WAL archive, recovering to the end of the archive. The RPO
   is the last acknowledged heartbeat minus the last recovered one.
6. Check the key material: same `master_keys` (and `secret_keys`) count and checksum, and the old session token works
   against Obzly started on the restored database.
7. Run `reconcile` against the real bucket from the restored database: report, then
   `--apply --adopt-since <dump time>`, then report again.

In the project's own drill (Postgres 18, MinIO with about 12,000 objects, three runs), the measured
RPO was 19 to 20 seconds against the 5-minute target, the restore took 2 to 5 seconds,
`secret_keys` kept the same single row and checksum, and a session issued before the failure still
worked afterwards. That drill is also why adoption requires `--adopt-since`: adopting every orphan
would have brought back thousands of retired objects.

See [Disaster recovery](/docs/operations/disaster-recovery/) for failure scenarios.
