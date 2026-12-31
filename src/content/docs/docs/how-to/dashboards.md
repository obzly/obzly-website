---
title: Build and import dashboards
description: Build dashboards over logs, traces, PromQL and SQL, add variables and tabs, start from a preset, and import from Grafana, OpenObserve or another Obzly project.
---

<!-- Source: obzly/frontend/src/features/dashboards, obzly/backend/internal/features/dashboards, obzly/docs/releases/v1.3.3.md, obzly/docs/releases/v1.3.5.md -->

A dashboard is a set of panels on one or more tabs, saved in a project. A panel can read logs,
traces, metrics (PromQL) or the result of a SQL query over logs.

## Before you start

- Data in the project. If there is none yet, see
  [Send your first logs](/docs/getting-started/send-first-logs/).
- Any project role except Viewer. Viewers can open dashboards but not change them.

## Start from a preset

If you collect a common source, a preset is the quickest start.

1. Open **Dashboards** and click **Dashboard Presets**.
2. Pick one and create it. It becomes an ordinary dashboard you can edit.

| Preset | Reads |
| --- | --- |
| Errors & Reliability | Logs |
| Service Performance (Traces) | Traces |
| Host & System Resources | Host metrics |
| Container Resources | Docker container metrics |
| Kubernetes Pods & Nodes, K8S Cluster Overview (Grafana 15661) | Kubernetes metrics |
| Claude Code usage, Codex & Gemini CLI, LLM apps, Amazon Bedrock, Azure OpenAI | [AI usage](/docs/how-to/ai-observability/) |
| AWS WAF | [WAF logs](/docs/how-to/aws-sources/) |

**Generate overview** builds an **Overview** dashboard from the project's log data, and **Regenerate
overview** builds it again when that data has changed.

## Build your own

1. On **Dashboards**, click **New dashboard** and give it a name.
2. Click **Edit**, then **Add panel**.
3. Give the panel a **Title** and pick its **Data source**:

   | Data source | What you set |
   | --- | --- |
   | **Logs** | A filter, a field to group by and how many groups to show. Counts lines |
   | **Traces** | **Service**, **Operation**, **Metric** (count, error count, or average, p50, p95 or p99 duration), **Root spans only** and **Group by** (service, operation, status or kind) |
   | **Metrics** | A PromQL query. Click a name under **Available metrics** to insert it |
   | **Logs SQL** | One `SELECT` over the `logs` table. See [SQL mode](/docs/reference/log-query-api/#sql-mode) |

4. Pick a **Chart type** (see [below](#chart-types)) and, for a metrics panel, a unit.
5. Click **Save**, then drag and resize the panels. The grid has 12 columns.
6. Click **Done editing**.

To chart an average, a p95 or a distinct count from logs, build the chart on the **Logs** page and use
[Save to dashboard](/docs/how-to/explore-logs/#save-to-a-dashboard). The panel editor's **Logs** source
only counts.

For example, a metrics panel with each pod's CPU:

```text
sum by (k8s_pod_name) (k8s_pod_cpu_usage)
```

And a **Logs SQL** panel for a ranked list, which needs a label and a number:

```sql
SELECT json_extract_string(fields, '$.service_name') AS service, count(*) AS errors
FROM logs
WHERE level = 'error'
GROUP BY service
ORDER BY errors DESC
LIMIT 10
```

### Chart types

| Type | Notes |
| --- | --- |
| **Line chart** | A SQL line needs a time column and a number |
| **Bar chart**, **Stacked bars** | Stacked bars per time bucket. Trace durations can't be stacked |
| **Single number**, **Stat with trend** | The second adds the trend line behind the number |
| **Ranked list**, **Table** | Top values |
| **Pie chart**, **Donut** | Shares. Trace durations can't be a donut |
| **Gauge** | Needs a maximum, or a percent unit |
| **Status strips** | One colored strip per series. Needs a warning or critical threshold |

**Logs SQL** panels can be a line, ranked list, donut, table or single number. Set **Warn at**,
**Critical at** and **Direction** to colour a value by threshold.

A percent unit expects a fraction: `0.42` shows as 42%.

### Tabs and folders

While you edit, **+** adds a tab, and double-clicking a tab renames it. Put a dashboard in a
folder with the folder select, and create folders with **Manage folders**. A dashboard holds up to 50
tabs and 500 panels, with at most 100 panels on a tab.

## Add variables

A variable is a menu at the top of the dashboard that changes several panels at once.

1. Click **Edit**, then **Variables**.
2. Add a variable with a key (letters, digits and underscores), a label and a source: a **Static
   list**, **Metric label values**, **Trace services** or (v1.3.11) **Log field values**.
3. Use it in panels as `${key}`: in log filter values, a trace service or operation, or PromQL.

In a log filter, a variable without a value means all logs (v1.3.11).

In PromQL, match variables with a regular expression. When nothing is picked, the variable becomes
`.*` and the panel shows everything:

```text
sum by (k8s_pod_name) (k8s_pod_memory_working_set{k8s_namespace_name=~"${namespace}"})
```

Variables are not applied to **Logs SQL** panels.

The filter bar (**Namespace**, **Pod**, **Node**, **Service**) is a quicker way to narrow a view, and
it isn't saved. It narrows Kubernetes pod, volume and node metrics, and trace panels that don't name
a service. Logs and SQL panels ignore it.

## Choose the time range

- The range defaults to the last 15 minutes. The presets go up to 72 hours. Use **Custom Range** for
  longer.
- **Auto refresh** runs every 5 seconds to 5 minutes. It pauses while the browser tab is hidden.
- **Time bucket**, on a panel, fixes the width of each point or bar. Left on auto, a chart has about
  60 buckets.
- **Keep fast** suits a dashboard with logs panels over long ranges. The Site computes their finished
  hours in the background every 10 minutes. SQL, span and metric panels are refreshed every 5 minutes,
  the quickest first, within 2.5 minutes shared by all of the Site's kept-fast dashboards (from
  v1.3.8). The rest run when you open them. It doesn't help panels that use variables.

## Import a dashboard

1. Click **Import** on **Dashboards**.
2. Pick the **Source**, then paste the JSON or use **Choose file** (up to 4 MB).
3. Import it, then open it and check each panel.

| From | Comes across | Doesn't come across |
| --- | --- | --- |
| **Obzly** (**Export**) | Everything: tabs, panels with their queries, layout and variables. The fields and metrics they use must exist in the project | |
| **Grafana** | Title, panel titles, chart types, grid layout, unit, gauge range and simple thresholds | Queries, variables and row panels |
| **OpenObserve** | Title and panels. Panels from several tabs land in one list | Queries |

A panel imported from Grafana or OpenObserve has no query, so it counts all of the project's logs
until you edit it. A Grafana panel type Obzly doesn't have becomes a line chart.

:::tip[Keep Grafana's queries]
If you want to keep a Grafana dashboard as it is, leave it in Grafana and
[add Obzly as a Prometheus data source](/docs/how-to/grafana-promql/#add-obzly-as-a-grafana-datasource).
Its PromQL then runs against Obzly.
:::

## Export and share

- **Export** downloads the dashboard as `<name>.obzly-dashboard.json`. The file isn't tied to a
  project, so you can keep it in git or import it into another project. **View as JSON** shows the
  same content to copy.
- **Share it with the team** by sending the page's URL. Everyone with access to the project can open
  it. There are no public links: the reader must sign in.
- **Show it on a wall screen** with **Fullscreen**. Add `?theme=` to the URL to fix the theme (see
  [Wall screens](/docs/how-to/explore-logs/#wall-screens)).
- **Pin dashboard** keeps the one you use most at hand.

## Check it worked

Open the dashboard, set the range to the last hour and look for empty panels. If one is empty:

- The metric or field name may be wrong. Obzly stores names with underscores, such as
  `k8s_pod_name`. See [Attribute names](/docs/how-to/grafana-promql/#attribute-names).
- A variable may be matched with `=` instead of `=~`.
- The data may not be arriving. See
  [Troubleshoot missing data](/docs/how-to/troubleshoot-missing-data/).

## Related

- [Explore logs](/docs/how-to/explore-logs/): chart a search, then save it to a dashboard.
- [Grafana & PromQL](/docs/how-to/grafana-promql/): query Obzly from Grafana.
- [Alerts & notifications](/docs/how-to/alerts/): be told when a panel's value goes bad.
- [Migrate from Grafana](/docs/migrate/grafana/).
