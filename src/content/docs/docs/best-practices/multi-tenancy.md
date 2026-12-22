---
title: Multi-tenancy - projects, organizations and Sites
description: Separate teams, environments and customers in Obzly. When a project is enough, when to use an organization, and when a tenant needs its own Site.
---
<!-- Source: obzly/ARCHITECTURE.md, obzly/docs/configuration.md, obzly/backend/internal/features/orgplan/limits.go, docs/getting-started/first-project.md, docs/deploy/multi-site.md, docs/how-to/sso-scim.md -->

Obzly has three levels of separation. Choose the lightest one that meets the need, because each step up
is more to run.

| Level | Separates | Shares | Use it for |
| --- | --- | --- | --- |
| **Project** | Data, API keys, members, retention, limits, dashboards, alert rules | The Site's compute, Postgres and bucket | Services, environments, teams |
| **Organization** | Members, teams and plan limits over many projects | The same | Departments, or customers of a managed service |
| **Site** | Everything: compute, Postgres, bucket, keys, region | Only the sign-in and UI of a control plane | Legal boundaries, regions, customers who require isolation |

## Choose the boundary

Ask these in order, and stop at the first yes:

1. **Must the data stay in a country, an account or a network of its own?** Give it a Site.
2. **Would it be a breach, not an embarrassment, if an administrator saw both?** Give it a Site. Global
   admins see every project of a Site.
3. **Could one tenant's load hurt another in a way you can't accept?** Give it a Site. Limits protect
   neighbours on a shared Site, but they still share queriers.
4. **Does the tenant manage its own people and need a ceiling?** Give it an organization.
5. **Otherwise**, a project is enough.

## Cut projects by who reads them

A project is the unit of access, retention and limits. Make one for each group of data that has the same
readers and the same lifetime:

- **One per team and environment** suits most companies: `checkout-production`, `checkout-staging`.
- **Always separate production from the rest.** Staging then can't use up production's limits, trip its
  alerts or show up in its searches.
- **Keep services that call each other together.** A trace, the service map and a search all stay in one
  project. If `checkout` and `payments` are in two projects, a request that crosses them is in two parts.
- **Give audit and security logs their own project**, with few members and long retention.

Don't make a project for each microservice. You would have a hundred of them, and no trace would be
whole.

Several clusters in one project are fine. Set the **Cluster name** in each cluster's collector so you can
tell them apart.

## Give access through groups

- Map identity provider groups to project roles, for example `obs-checkout-admin` to **Admin** and
  `obs-checkout` to **Viewer** on `checkout-production`. See
  [SSO and SCIM](/docs/how-to/sso-scim/#map-idp-groups-to-roles).
- With many projects, put people in **teams** and give the team a role. SCIM groups become teams.
- Give most people **Viewer** or **Member**. **Admin** can change retention, and shorter retention deletes
  data.
- Changes from a group take effect at the next sign-in. To remove someone at once, use SCIM or deactivate
  the account.

## Keep one tenant from crowding out the rest

Three kinds of limit protect a shared Site:

| Limit | Where | What it stops |
| --- | --- | --- |
| Logs per second, amount, storage and retention | **Project settings** | One project filling the disk or the ingest path |
| Spans and metric samples per second | `INGEST_SPANS_PER_SECOND`, `INGEST_METRIC_SAMPLES_PER_SECOND` | The same, for the other signals |
| Queries at once per project | `QUERY_PROJECT_CONCURRENCY` (24), `QUERY_SQL_PROJECT_CONCURRENCY` (8) | One team's dashboards taking every querier |
| Data one query may read | `QUERY_MAX_SCAN_GB` (100) | One careless search over a year |

An organization's **Plan limits** set a ceiling that its projects can't exceed: ingest rate per project,
largest log, logs and storage per project, retention, and the number of projects, Sites and members. Only a
global admin can change them. They apply even when a project turns its own limits off, and the stricter of
the two wins.

Limits are per project and per Site, not a shared pool. An organization with ten projects at 5,000 logs per
second can send 50,000 in total. Size the Site for the sum you allow, or allow less.

## If you serve customers

- **Give each customer an organization**, with plan limits that match what they pay for, and at least one
  project of their own. Never mix two customers in a project and separate them with a field: any member
  can remove the filter.
- **Give their people project roles only.** A global admin role would show them every customer.
- **Create their API keys in their project.** A key works in that project alone.
- **Know what they share.** All projects of a Site use one bucket and one database. On S3, objects carry an
  `obzly-project` tag, so you can report storage for each customer, but the bucket has one policy.
- **Offer a Site as the higher tier.** A customer who needs their own encryption key, region, bucket or
  upgrade window needs a Site.

Obzly has no billing. It shows usage, and you make the invoice.

## When you use several Sites

- Put a [control plane](/docs/deploy/multi-site/) in front, so people have one account.
- Access is given per Site or per project. Being a central admin gives no access to a Site until someone
  grants it, and the grant can be to one project only.
- Searches cover one Site at a time. If people often need two together, they belong on one Site.
- Notification channels are shared from the control plane. Limit each to the projects that may use it, or
  one customer's alert can reach another's chat.

[Multi-region](/docs/architectures/multi-region/) shows the layout.

## Checklist

- [ ] Each boundary is the lightest that meets the requirement, with the reason written down
- [ ] Production has projects of its own
- [ ] Services that call each other share a project
- [ ] Access comes from identity provider groups; few people are global admins
- [ ] Plan limits are set for every organization you don't fully trust to limit itself
- [ ] The Site is sized for the sum of what its limits allow
- [ ] No two customers share a project
- [ ] Notification channels are limited to the projects that need them
