---
title: Manage users, roles and API keys
description: Invite people, give them project roles directly or through teams, create API keys with the right scope, and review unused keys and the audit log.
---

<!-- Source: obzly/backend/internal/authz/authz.go, obzly/backend/internal/features/{projects,organizations,api_keys,access_tokens,users}, obzly/frontend/src/features/{projects,organizations,users,settings}, obzly/docs/MCP_ACCESS.md, obzly/docs/configuration.md -->

People sign in and get a role. Machines send data with an API key. This page covers both, and how to clean up
after them.

## How access fits together

| | What it is |
| --- | --- |
| **Project** | Where data lives. Roles, API keys, retention and limits are per project |
| **System role** | Set per user: **Admin** manages the whole installation and can open every project. **Member** has only the access they are given |
| **Project role** | What a person may do in one project |
| **Team** | A group of people. A role given to the team applies to every member |
| **Organization** | Holds teams, a plan with limits and, with a [control plane](/docs/deploy/multi-site/), Sites |

A person with several roles on a project, their own and their teams', gets the strongest.

### Project roles

| Can | Viewer | Member | Admin | Owner |
| --- | --- | --- | --- | --- |
| Search and read all of the project's data, dashboards and alerts | Yes | Yes | Yes | Yes |
| Change dashboards, create silences | | Yes | Yes | Yes |
| Change settings, alert rules, API keys and retention | | | Yes | Yes |
| Add and remove Members and Viewers | | | Yes | Yes |
| Add, change or remove Admins | | | | Yes |
| Test notification channels, transfer ownership | | | | Yes |

A project has exactly one Owner. Notification channels themselves are created by system Admins.

## Before you start

- To add people to a project, be its Owner or Admin.
- To invite someone new, be a system Admin, or have one turn on **Allow member invitations** in **Obzly settings →
  General**.
- To email invitations, set up [email](/docs/how-to/alerts/#1-set-up-email) and
  [`PUBLIC_URL`](/docs/reference/configuration/#core). Without them you pass the link on yourself.

If your company has an identity provider, use [SSO and SCIM](/docs/how-to/sso-scim/) and let its groups set the
roles. Obzly supports OpenID Connect, not SAML.

## Add someone to a project

1. Open **Project Settings → Members** and click **Add member**.
2. Enter their email address and pick a role: **Member**, **Admin** or **Viewer**.
3. Click **Add member**.
4. If they have no account yet, you get an invite link. Copy it and send it to them. They join the project when
   they sign up with it.

To change a role, pick another in the **Role** column. The Owner can hand the project over with **Transfer
ownership**, which can't be undone by the old Owner.

:::note[On a Site with a control plane]
**Add member** adds only people who have already signed in to that Site. Invite someone new on the control plane's
**Users** page, then give them access to the Site, through a team or with
**Grants** under **Obzly settings → Sites**.
:::

### Invite someone without a project

A system Admin can open **Users**, click **Invite user**, enter the email and click **Create invite**. The link is
shown once and expires after 14 days.

Everyone sets up two-factor authentication at their first sign-in. See
[Multi-factor authentication](/docs/how-to/sso-scim/#multi-factor-authentication).

## Organizations and teams

Use a team when several people need the same access to several projects.

1. A system Admin opens **Organizations**, clicks **New organization**, and gives it a name and a slug.
2. On **Members**, add people by email as **Owner**, **Admin** or **Member** of the organization.
3. On **Teams**, enter a name and create the team.
4. Under the team's **Members**, add people by email.
5. Under **Roles**, click **Add role**. Pick a project, or **Every project**, and a role. On a control plane, pick
   the Site first.

Organization Owners and Admins manage teams. Bringing new people into an organization takes a system Admin or
[SCIM](/docs/how-to/sso-scim/#scim-20-provisioning). On an install without a control plane, an organization Admin
can give a team a role only on projects they manage themselves.

The **Plan** tab caps what the organization's projects can use: ingest rate, log size, logs and storage per
project, retention, projects and members. A cap applies even if a project's own limit is higher or off.

## Create an API key

1. Open **Project Settings → API keys** and click **Create API key**.
2. Name it after what will use it, such as `edge-collector`.
3. Tick only the scopes it needs:

   | Scope | Allows | Give it to |
   | --- | --- | --- |
   | **Ingest** | Sending logs, traces and metrics. Every key has it | Collectors, SDKs, Prometheus |
   | **Read metrics and traces** | The [PromQL and Jaeger APIs](/docs/how-to/grafana-promql/) of this project | Grafana, scripts |
   | **Cloud data** | Posting cloud cost and posture data | The probe of a [cloud connection](/docs/how-to/cloud-connections/) |
   | **Send via control plane** | Sending through the control plane's [relay](/docs/deploy/multi-site/#send-telemetry-through-the-control-plane) to a Site senders can't reach | Laptops, apps outside the Site's network |

4. Confirm with your authenticator code.
5. Copy the key. It is shown once.

Use one key per source, so you can revoke one without stopping the rest. A generated
[data source](/docs/reference/data-sources/) config creates its own key when you leave **API key** empty.

To rotate a key, create a new one, change the sender to it, wait until **Last used** on the old one stops moving,
then delete the old one. A collector with a disk buffer drops whatever it still holds for a deleted key, so
wait until it has sent that too. To stop a key for a while, turn off its **Status** switch.

:::caution[Leave Require API key on]
**Project Settings → Security policies → Require API key** is on for new projects. Turned off, anyone who knows the
project ID can send logs to the plain HTTP endpoint. OTLP needs a key either way.
:::

## Create a personal token

A personal access token acts as you, not as a project. AI assistants use it for
[MCP](/docs/how-to/mcp/), and it also works on the PromQL and Jaeger APIs. It can't send data or call the rest of
the REST API.

1. Open **Edit profile** from the account menu and find **AI assistant access (MCP)**.
2. Click **Create token**. Set a name and an expiry of 30 days, 90 days or 1 year.
3. Pick the projects and tools it may use. New tokens get the core tools only.
4. Click **Create** and copy the token, which starts with `obz_pat_`.

Tokens are read-only unless the server allows [write access](/docs/how-to/mcp/#allow-write-access), which is off by
default. On a Site behind a control plane, use an API key with the **Read metrics and traces** scope for Grafana.

## Clean up what nobody uses

- **API keys:** the **API keys** page has an **Inactive API keys** card, with keys unused for 7 days or more. Select
  them and click **Delete selected**. Check first for keys of jobs that run less often than weekly.
- **Users:** on **Users**, the **Last login** and **Last active** columns show who has gone quiet, and filters list
  accounts with no MFA and those inactive for 30 days. **Delete** removes the account. Transfer the projects it
  owns first, or it is refused.
- **Tokens and apps:** your profile lists each token and connected app with its last use and recent calls. Click
  **Revoke** or **Disconnect** to end one.

When someone leaves, remove their account, then rotate any API key they had copied. Keys belong to the project and
keep working after the person has gone.

## Read the audit log

| Log | Where | Who can read it |
| --- | --- | --- |
| Everything | **Obzly settings → Audit logs** | System Admins |
| One project | The bottom of **Project Settings** | The project's Owner and Admins |
| One user | **Users → View audit logs** | System Admins |

It records, among others, project, retention and alert rule changes, members and roles, API keys and their scopes,
teams, SSO and MFA resets, denied access, and every MCP call.

Search by user or action. **Only MCP activity** narrows it to AI assistants, and **Export CSV** downloads what you
searched for. Entries are kept for 365 days (`AUDIT_LOG_RETENTION_DAYS`) and MCP activity for 90
(`MCP_ACTIVITY_RETENTION_DAYS`).

## Check it worked

- The new person sees the project after signing in. If they don't, look at **Users** and click their name: the
  panel lists their organizations and access.
- **Last used** on a new API key changes from **Never** after the first data arrives.
- The audit log shows `API key created` or `User added to project` with your name.

## Related

- [SSO & SCIM](/docs/how-to/sso-scim/)
- [Multi-tenancy](/docs/best-practices/multi-tenancy/) and
  [Security hardening](/docs/best-practices/security-hardening/)
- [First project & API key](/docs/getting-started/first-project/)
