---
title: Infrastructure inventory
description: See every cluster, node, host, workload, pod, container and service your agents report, with health, lifecycle and changes.
---

<!-- Source: obzly/docs/INFRASTRUCTURE.md, obzly/docs/releases/v1.1.0.md, obzly/docs/releases/v1.2.0.md, obzly/frontend/src/features/infrastructure/ui/OverviewComponent.tsx, obzly/frontend/src/features/infrastructure/ui/AssetDetailDrawer.tsx, obzly/frontend/src/features/cost/ui/ResourceCostPanel.tsx, obzly/frontend/src/features/posture/ui/ResourcePosturePanel.tsx -->

The **Infrastructure** tab lists every asset Obzly knows about, with its health and the reason for
it, its lifecycle, and recent changes. It is built from the data your agents already send:
**there is nothing to install or configure.**

## What's listed

| Kind | Identified by | Parent |
| --- | --- | --- |
| Cluster | `k8s_cluster_name` | |
| Node | cluster and host name | cluster |
| Host / VM | `host_id`, else host name (shown as an EC2 instance or Azure VM when the agent reports its cloud platform) | |
| Namespace | cluster and namespace | cluster |
| Workload | cluster, namespace, kind and name (Deployment, StatefulSet, DaemonSet, ...) | namespace |
| Pod | cluster, namespace and pod UID (else name) | workload, node |
| Container | pod and container name | pod |
| Docker container | host and container ID | host |
| Service | namespace and `service_name`, from traces | workload, when known |

Each asset keeps its resource attributes (OS, instance type, region, zone, Kubernetes version,
image, ...) and the signals it was seen in (metrics, logs, traces).

With [cloud connections](/docs/how-to/cloud-connections/), the inventory also lists cloud resources
that run no agent: load balancers, databases, buckets, functions and scaling groups. Their health
comes from the cloud's own state and health checks, refreshed every 15 minutes by default; see
[Scan schedule](/docs/how-to/cloud-connections/#scan-schedule).

## How it's built

A background job on each **Site** rebuilds every project's inventory **every 5 minutes**. It reads
which resource label combinations were seen and when, the log and error counts per pod, container
and service, the services in traces, a batch of instant PromQL queries for CPU, memory, disk,
restarts, pod phase and replicas, and the alerts firing in the project. It never reads raw samples
or raw logs, so the cost is a handful of small queries per project.

- A **standalone Site** shows the Infrastructure tab with its own inventory.
- On a **control plane**, the tab merges the inventories of every Site you can reach, in your
  browser. Each user sees only the projects they can read. A Site that doesn't answer shows as
  "unavailable" instead of failing the page.

## Health

Each asset has a colour and the reasons for it. The default thresholds are:

| Colour | Health | Reasons |
| --- | --- | --- |
| Green | Healthy | Every rule passes |
| Amber | Warning | Node or host CPU at 90 % or more; memory at 90 % or more (a pod's or container's against its limit, when it has one and the collector sends [limit utilization metrics](/docs/how-to/kubernetes-otel-collector/#generate-the-manifest)); filesystem at 85 % or more; 3 or more container restarts in the last hour; error logs above 5 % of a pod's lines in the last 15 minutes; a pod Pending for over 10 minutes or in phase Unknown; fewer replicas available than desired; some of a cluster's nodes critical; a cloud resource its cloud reports as degraded |
| Red | Critical | A node, host or cluster not reporting; a node NotReady; memory at 97 % or more or filesystem at 95 % or more on a node or host; 10 or more restarts in an hour (crash looping); pod phase Failed; no replicas available; no healthy node in a cluster; a cloud resource its cloud reports as unhealthy (failed status checks, or unavailable in Azure Resource Health) |
| Blue | Inactive | Terminated, or stopped in the cloud |
| Grey | Unknown | No data, for example a pod that stopped reporting, or a service seen only in traces |

- A workload, namespace or cluster rolls up its children: it takes the worst health of its pods or
  namespaces, capped at amber unless its own replicas or nodes say red.
- A **firing alert** whose labels name an asset (for example `k8s_pod_name` or `host_name`) gives
  it the alert's severity, with "Alert ... is firing" as the reason.

## Lifecycle and changes

| State | When |
| --- | --- |
| **New** | First seen in the last 24 hours |
| **Active** | Reporting |
| **Not reporting** | No data for 10 minutes |
| **Terminated** | A pod or container gone for 30 minutes (usually replaced); a host or node gone for 24 hours |

The **change feed** records new assets, state changes (such as a pod terminating) and health
changes. It is kept **7 days**.

Each build also keeps the hour's asset counts by kind and health for **30 days**. They give the
Overview's kind tiles their 7-day trend and the change against 24 hours ago. On a control plane,
the trend and change are left out while a Site has no history (a Site older than v1.2.0), the
change until every Site has counts from 24 hours ago, and the change also while a Site has more
assets than it returns.

## Using the tab

- **Overview:** a tile per kind (**Clusters**, **Nodes**, **Hosts / VMs**, **Workloads**,
  **Pods**, **Services**) with its count, its health split, a 7-day trend and the change against
  24 hours ago; click one to list that kind. Then health across all assets that aren't terminated,
  **Needs attention** (critical first, with the reason), recent changes over the last 24 hours,
  top CPU and memory consumers (pods, nodes and hosts), and breakdowns by Site (or project on a
  standalone Site) and by cloud and region.
- **Assets:** kind and health filters, Site and cluster filters, a search by name, label or IP,
  and sorting from the table headers, paged on each Site. Terminated assets are hidden until you
  select **Show terminated**. Columns include CPU, memory, restarts in
  24 hours, age, last seen and lifecycle. Switch between **Flat** and **Tree**: cluster → node →
  pod, cluster → namespace → workload → pod, host → containers.
- **Asset detail** opens as a panel from the right: health and its reasons, relationships (parents
  and what runs under it), CPU, memory, network and disk charts, the lifecycle timeline, every
  resource attribute, and where Obzly sees it. **Open logs** (with a search for the asset),
  **Open traces** (for a service) and **Open dashboards** jump to the asset's project.
- For a cloud resource a [cloud connection](/docs/how-to/cloud-connections/) found, including an
  EC2 instance, Azure VM or managed cluster joined to what the agents report, the panel also
  shows:
  - **Cost:** its effective cost over the last 30 days with a daily trend and a split by charge
    type, plus its open cost recommendations. This needs a FOCUS export on the connection's cost
    use; the billing API only splits cost by account, service and region.
  - **Posture:** its open findings with their severity and control. Click one to see its evidence
    and fix steps, or to suppress it. A resource in a region or subscription that posture doesn't
    cover shows no findings either; see **Posture → Coverage**.

  See [Cloud cost and security posture](/docs/how-to/cloud-cost-posture/).

## Pod phase, restarts and replicas (Kubernetes)

Pod phase, restart counts, replica counts and node readiness come from the **cluster agent**, a
one-replica Deployment with read-only access to the Kubernetes API that the Kubernetes manifest
adds (on by default). Its workload labels on pod metrics also group pods under their Deployment,
StatefulSet or DaemonSet.

Clusters on an older manifest still appear, without phase, replicas or restarts. To get them,
generate the manifest again from **Data Sources → Kubernetes** and re-apply it; see
[Kubernetes OpenTelemetry Collector](/docs/how-to/kubernetes-otel-collector/). Pod and container
series start afresh once after re-applying, because they now carry their workload's name;
dashboards are unaffected.

:::caution[Set a cluster name when a project has several clusters]
A cluster can't report its own name. Data without `k8s_cluster_name` is grouped under **(unnamed
cluster)**. When one project receives data from more than one cluster, set **Cluster name** (for
example `harbor-prod-1`) when you generate each cluster's manifest.
:::

Without the workload labels (an older manifest), only Deployment pods (`<name>-<hash>-<suffix>`)
and StatefulSet pods (`<name>-<n>`) are grouped under a workload; DaemonSet and Job pods sit
directly under their namespace.

## Limits and retention

- The Assets list is paged, sorted and filtered on each Site ("Showing a–b of M"), so a large
  inventory opens quickly and nothing is cut off. In **Tree** view, a branch loads its children
  when you open it.
- An asset that isn't seen for `INVENTORY_RETENTION_DAYS` days (default `30`) is dropped;
  terminated pods and containers go after 24 hours, and deleted workloads after 7 days. A node that
  is gone while the rest of its cluster still reports was replaced, and is dropped after an hour.
- From v1.3.11 a cloud resource that was deleted leaves with a **Terminated** entry and a reason in the
  change feed. What the probe can't read any more shows as not reporting, not as deleted, and the
  connection as **Partly scanned**. See
  [Configuration](/docs/reference/configuration/#infrastructure-inventory).
- Health thresholds are the defaults above; they can't be changed per project.

## Cloud resources

[Cloud connections](/docs/how-to/cloud-connections/) add what runs in your AWS accounts and Azure
subscriptions without an agent, and join cloud VMs and managed clusters to the hosts and clusters
the agents report. On a control plane, **Infrastructure → Cloud connections** lists them. The same
connections can read cost and security posture, shown in the asset panel and in the **Cost** and
**Posture** tabs; see [Cloud cost and security posture](/docs/how-to/cloud-cost-posture/).
