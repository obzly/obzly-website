# obzly.com

The public website for [Obzly](https://github.com/obzly/obzly), the self-hosted observability
platform: marketing pages plus the user docs, built with [Astro](https://astro.build) and
[Starlight](https://starlight.astro.build) and served by GitHub Pages at https://obzly.com.

| Path | What |
|---|---|
| `src/pages/` | Marketing pages: `/`, `/features/`, `/enterprise/`, `/architecture/`, `/compare/`, `/community/` |
| `src/assets/shots/` | Product screenshots, taken from demo.obzly.com (sample data) in the dark theme |
| `src/data/cost.ts` | Prices and line items behind the cost guides and the home page's cost cards |
| `src/content/docs/docs/` | Docs, served under `/docs/` (Starlight, with Pagefind search) |
| `src/styles/custom.css` | Brand colours and Jost on Starlight's CSS variables |
| `public/` | `logo.svg`, `favicon.svg` (copied from the product repo), `CNAME`, `robots.txt` |
| `src/seo/` | Search and link previews: share-image text per page (`cards.ts`), the image drawing (`render.ts`), schema.org structured data (`site.ts`) |
| `src/pages/og/`, `logo.png.ts`, `llms.txt.ts` | Built at `npm run build`: a 1200x630 share image per page, a PNG logo, and `/llms.txt` |
| `src/routeData.ts` | Starlight middleware: share image and breadcrumbs on every docs page |
| `mockup/index.html` | The one-page clickable mockup used for design sign-off |
| `.github/workflows/deploy.yml` | Builds on pull requests, deploys to Pages on `main` |

## Run it

With Docker (nothing else to install):

```bash
docker compose up --build site                # production build, http://localhost:8080
docker compose --profile dev up dev           # hot-reloading dev server, http://localhost:4321
docker compose --profile mockup up mockup     # the sign-off mockup, http://localhost:8081
```

The `site` image builds with the same Node version as CI and serves `dist/` with nginx using
clean URLs and Astro's `404.html`, the same way GitHub Pages serves it.

Or with Node 26 (see `.nvmrc`):

```bash
npm ci
npm run dev       # http://localhost:4321
npm run build     # writes dist/; fails on broken internal links
npm run preview   # serves dist/
```

Search (Pagefind) is built at `npm run build` time, so it works in `site`/`preview`, not in `dev`.

Dependencies are pinned to exact versions; update them deliberately and commit `package-lock.json`.

## Where the docs come from

Every docs page is adapted from files in the product repo,
[obzly/obzly](https://github.com/obzly/obzly). This table lists them; when those files change,
update the page here.

| Docs page | obzly/obzly source |
|---|---|
| `docs/index.mdx` | `README.md` |
| `getting-started/requirements` | `README.md`, `install-obzly.sh`, `deploy/docker/*.example`, `deploy/helm/obzly/values.yaml`, `deploy/helm/obzly-probe/values.yaml`, `ARCHITECTURE.md` (Capacity and cost model, Spot) |
| `getting-started/quick-install` | `README.md`, `install-obzly.sh` |
| `getting-started/docker-compose` | `README.md`, `deploy/docker/README.md` |
| `getting-started/first-project` | `README.md` |
| `getting-started/send-first-logs` | `README.md`, `docs/configuration.md` |
| `deploy/docker` | `deploy/docker/README.md` |
| `deploy/helm` | `deploy/helm/obzly/README.md` |
| `deploy/kubernetes-eks` | `deploy/kubernetes/eks/README.md`, `deploy/kubernetes/eks/ha/README.md` |
| `deploy/multi-site` | `deploy/README.md`, `deploy/kubernetes/eks/control-plane/README.md`, `ARCHITECTURE.md` (Multi-site) |
| `deploy/probe` | `deploy/probe/`, `deploy/helm/obzly-probe/`, `docs/configuration.md` |
| `how-to/kubernetes-otel-collector` | `frontend/src/features/projects/ui/kubernetesOtelConfig.ts`, `deploy/kubernetes/obi/README.md` |
| `how-to/synthetics` | `docs/SYNTHETICS.md`, `docs/examples/synthetics-checks.yaml` |
| `how-to/real-user-monitoring` | `docs/RUM.md`, `deploy/README.md` (Publishing RUM to website visitors), `deploy/helm/obzly/README.md` (Visitor data) |
| `how-to/infrastructure` | `docs/INFRASTRUCTURE.md` |
| `how-to/cloud-connections` | `docs/INFRASTRUCTURE.md`, `deploy/cloud/` |
| `how-to/grafana-promql` | `README.md` (Metrics, Attribute names) |
| `how-to/mcp` | `README.md`, `ARCHITECTURE.md` (MCP server, AI observability) |
| `how-to/alerts` | `README.md` (Alerting), `docs/configuration.md` |
| `how-to/sso-scim` | `README.md`, `ARCHITECTURE.md` (Federated SSO, MFA) |
| `how-to/promoted-fields` | `README.md` (Logs) |
| `operations/upgrade` | `docs/runbooks/upgrade.md` |
| `operations/backup-restore` | `docs/runbooks/backup-restore.md` |
| `operations/disaster-recovery` | `docs/runbooks/dr.md` |
| `operations/monitoring` | `deploy/observability/README.md` |
| `reference/configuration` | `docs/configuration.md` |
| `reference/log-query-api` | `backend/internal/features/logs/querying/readme.md` |
| `reference/data-sources` | `frontend/src/features/projects/ui/dataSources/` |
| `architectures/aws-eks` | `ARCHITECTURE.md`, `deploy/helm/obzly/values.yaml`, `deploy/helm/obzly/README.md`, `deploy/kubernetes/`, `docs/runbooks/dr.md`, `docs/runbooks/backup-restore.md` |
| `architectures/azure-aks` | `backend/cmd/main.go`, `backend/go.mod`, `deploy/helm/obzly/values.yaml`, `deploy/helm/obzly/templates/_helpers.tpl`, `deploy/helm/obzly/README.md`, `docs/configuration.md`, `docs/runbooks/dr.md`, `docs/runbooks/backup-restore.md` |
| `architectures/google-gke` | `backend/cmd/main.go`, `backend/go.mod`, `deploy/helm/obzly/values.yaml`, `deploy/helm/obzly/templates/service.yaml`, `deploy/helm/obzly/README.md`, `docs/configuration.md`, `docs/releases/v1.2.4.md`, `docs/runbooks/dr.md` |
| `architectures` | `ARCHITECTURE.md`, `docs/runbooks/dr.md`, `docs/configuration.md`, `deploy/helm/obzly/values.yaml`, `backend/cmd/main.go` |
| `architectures/multi-region` | `ARCHITECTURE.md`, `docs/configuration.md`, `deploy/helm/obzly/values.yaml`, `docs/runbooks/dr.md`, `docs/runbooks/upgrade.md` |
| `architectures/on-premises` | `deploy/helm/obzly/values.yaml`, `deploy/helm/obzly/templates/broker.yaml`, `deploy/docker/docker-compose.ha.yml.example`, `docs/configuration.md`, `docs/runbooks/dr.md`, `docs/runbooks/backup-restore.md`, `SECURITY.md` |
| `best-practices/alert-design` | `backend/internal/features/alerting/evaluator.go`, `backend/internal/features/alerting/severity.go`, `backend/internal/features/alerting/grouping.go`, `docs/releases/v1.3.1.md`, `docs/operations/monitoring.md` |
| `best-practices/instrumentation` | `ARCHITECTURE.md`, `docs/configuration.md`, `docs/LOG_FIELDS.md`, `frontend/src/features/projects/ui/kubernetesOtelConfig.ts` |
| `best-practices/multi-tenancy` | `ARCHITECTURE.md`, `docs/configuration.md`, `backend/internal/features/orgplan/limits.go` |
| `best-practices/production-checklist` | `deploy/helm/obzly/values.yaml`, `docs/configuration.md`, `docs/runbooks/backup-restore.md`, `docs/runbooks/dr.md`, `docs/runbooks/broker-memory.md`, `docs/runbooks/upgrade.md`, `backend/internal/features/projects/services/project_service.go`, `deploy/observability/prometheus/obzly-rules.yaml` |
| `best-practices/retention-and-sampling` | `frontend/src/features/projects/ui/RetentionPoliciesComponent.tsx`, `ARCHITECTURE.md`, `docs/configuration.md`, `backend/internal/features/projects/services/project_service.go` |
| `best-practices/security-hardening` | `SECURITY.md`, `docs/configuration.md`, `docs/runbooks/master-key-rotation.md`, `deploy/helm/obzly/values.yaml`, `deploy/helm/obzly/README.md` |
| `cost/aws` | Vendor price pages and `src/data/cost.ts`; sizes from `ARCHITECTURE.md` |
| `cost/azure` | Vendor price pages and `src/data/cost.ts`; sizes from `ARCHITECTURE.md` |
| `cost/google-cloud` | Vendor price pages and `src/data/cost.ts`; sizes from `ARCHITECTURE.md` |
| `cost` | Vendor price pages and `src/data/cost.ts`; sizes from `ARCHITECTURE.md` |
| `how-to/ai-observability` | `docs/AI_OBSERVABILITY.md`, `docs/runbooks/upgrade.md`, `frontend/src/features/` |
| `how-to/aws-sources` | `frontend/src/features/projects/ui/dataSources/aws*.ts`, `docs/releases/v1.3.2.md`, `docs/releases/v1.3.3.md` |
| `how-to/cloud-cost-posture` | `docs/CLOUD_COST_POSTURE.md`, `docs/releases/v1.1.0.md`, `docs/releases/v1.2.0.md`, `docs/runbooks/upgrade.md`, `docs/configuration.md`, `deploy/cloud/aws/obzly-readonly-role.yaml`, `deploy/cloud/azure/obzly-reader.bicep`, `deploy/cloud/azure/obzly-cost-export.bicep`, `frontend/src/features/`, `frontend/src/features/`, `frontend/src/features/infrastructure/ui/CloudCostStep.tsx`, `frontend/src/features/infrastructure/ui/CloudPostureStep.tsx`, `frontend/src/features/infrastructure/lib/costChoice.ts`, `frontend/src/features/infrastructure/lib/cloudTemplates.ts`, `backend/internal/posture/baseline/`, `backend/internal/features/`, `backend/internal/features/posture/actions.go` |
| `how-to/dashboards` | `frontend/src/features/`, `backend/internal/features/`, `docs/releases/v1.3.3.md`, `docs/releases/v1.3.5.md` |
| `how-to/explore-logs` | `docs/releases/v1.2.0.md`, `frontend/src/features/query/lib/logsViews.ts`, `frontend/src/features/query/lib/logsViewSettings.ts`, `frontend/src/features/query/lib/logsChart.ts`, `frontend/src/features/query/lib/logInsights.ts`, `frontend/src/features/query/ui/QueryComponent.tsx`, `frontend/src/features/query/ui/QueryResultsComponent.tsx`, `frontend/src/features/query/ui/LogHistogramComponent.tsx`, `frontend/src/features/query/ui/LogExplainPanelComponent.tsx`, `frontend/src/features/query/ui/LogPatternsTabComponent.tsx`, `frontend/src/features/query/ui/LogVolumeTabComponent.tsx`, `frontend/src/features/query/ui/SamplingRuleModalComponent.tsx`, `frontend/src/features/query/ui/LogHealthMapTabComponent.tsx`, `frontend/src/features/query/ui/LogContextPanelComponent.tsx`, `frontend/src/features/query/ui/LogDetailPanelComponent.tsx`, `frontend/src/features/query/ui/charts/LogsChartViewComponent.tsx`, `frontend/src/features/query/ui/charts/LogsHeatmapComponent.tsx`, `frontend/src/features/query/ui/charts/LogsCompareComponent.tsx`, `frontend/src/features/query/ui/charts/SQLResultsChartComponent.tsx`, `frontend/src/features/query/ui/charts/SaveToDashboardComponent.tsx`, `backend/internal/features/projects/models/retention_policy.go`, `frontend/src/widgets/main/ui/ThemeMenuComponent.tsx`, `frontend/src/features/settings/ui/AppearanceSettingsComponent.tsx`, `frontend/src/shared/theme/themes.ts`, `frontend/src/shared/theme/themePolicy.ts`, `frontend/src/shared/theme/themeStorage.ts` |
| `how-to/incidents` | `backend/internal/features/`, `frontend/src/features/`, `backend/internal/features/alerting/incidents.go`, `docs/configuration.md` |
| `how-to/instrument-your-app` | `frontend/src/features/projects/ui/dataSources/`, `DataSource.ts`, `backend/internal/features/` |
| `how-to/linux-and-docker-hosts` | `frontend/src/features/projects/ui/dataSources/linuxDataSource.ts`, `dockerDataSource.ts`, `otelCollectorCommon.ts` |
| `how-to/prometheus-remote-write` | `backend/internal/features/prometheus/`, `docs/configuration.md` |
| `how-to/retention-and-sampling` | `frontend/src/features/projects/ui/ProjectSettingsComponent.tsx`, `RetentionSamplingComponent.tsx`, `backend/internal/features/projects/models/`, `backend/internal/features/logs/` |
| `how-to/traces` | `frontend/src/features/`, `frontend/src/features/serviceMap/ui/ServiceMapComponent.tsx`, `backend/internal/features/servicemap/service.go`, `backend/internal/features/`, `docs/releases/v1.3.5.md` |
| `how-to/troubleshoot-missing-data` | `frontend/src/features/projects/ui/`, `backend/internal/features/`, `backend/internal/util/` |
| `how-to/users-roles-api-keys` | `backend/internal/authz/authz.go`, `backend/internal/features/`, `frontend/src/features/`, `docs/MCP_ACCESS.md`, `docs/configuration.md` |
| `how-to/web-analytics` | `docs/releases/v1.2.0.md`, `docs/configuration.md`, `backend/internal/features/webanalytics/schema.go`, `backend/internal/features/webanalytics/service.go`, `backend/internal/features/webanalytics/builder.go`, `backend/internal/features/webanalytics/rollup.go`, `backend/internal/features/webanalytics/classify.go`, `backend/internal/features/webanalytics/geoip.go`, `backend/internal/features/webanalytics/live.go`, `backend/internal/features/webanalytics/models.go`, `backend/internal/features/webanalytics/repository.go`, `backend/internal/features/webanalytics/controller.go`, `frontend/src/features/webAnalytics/ui/WebAnalyticsComponent.tsx`, `frontend/src/features/webAnalytics/ui/WebAnalyticsSettingsDrawer.tsx`, `frontend/src/features/webAnalytics/ui/SourcePicker.tsx`, `frontend/src/features/webAnalytics/ui/charts.tsx`, `frontend/src/features/webAnalytics/lib/format.ts` |
| `migrate/datadog` | The how-to and reference pages, `src/data/compare/datadog.ts` |
| `migrate/elastic` | The how-to and reference pages, `src/data/compare/elastic.ts` |
| `migrate/grafana` | The how-to and reference pages, `src/data/compare/grafana.ts` |
| `migrate/splunk` | The how-to and reference pages, `src/data/compare/splunk.ts` |

Examples use fictional names only: the company Harborline, hosts under `harborline.example`,
AWS account `111122223333`. Never use real customer, cluster or host names.

Never copy internal material into this repo: `SECURITY_REVIEW.md`, `ROADMAP.md`,
`docs/ENTERPRISE_SCALE_PLAN.md` or other plans, internal hostnames, or the outdated
`docs/ARCHITECTURE*.png` diagrams (the architecture page draws its own).

## Comparison pages

`/compare/` and `/compare/<tool>/` are generated from `src/data/compare/`: `hub.ts` holds the summary
table, and each `<tool>.ts` holds one comparison page (the shape is in `types.ts`). Rules:

- Every fact about another tool comes from that vendor's own pages and is linked in the row's
  `sources`. No benchmarks or savings claims we can't back.
- "Not supported" means the vendor's own docs don't document it after a real search. Re-check
  those cells, and the `CHECKED` date in `hub.ts`, whenever the pages are updated.
- Say where the other tool is ahead. Obzly's own cells must match its docs.

## Community links

`/community/` and `/donate/` link to GitHub on the product repo, `obzly/obzly`, so these must exist
there:

- Issue forms `.github/ISSUE_TEMPLATE/bug_report.yml` and `feature_request.yml` (linked as
  `issues/new?template=...`), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` and `SECURITY.md`, with
  private vulnerability reporting turned on.
- Discussions, with these category slugs (GitHub's API can't create categories; add them in the repo
  settings): `announcements`, `q-a`, `ideas`, `how-tos-and-cheat-sheets`, `show-and-tell`,
  `thank-you`.

The donation page names no charity: it asks people to give to one of their choice. Keep it that way.

## Publishing

1. Create the GitHub repository and push `main`.
2. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. The workflow
   then deploys every push to `main`.
3. Set **Custom domain** to `obzly.com` (`public/CNAME` already holds it).

### DNS for obzly.com

Add these records at the DNS host for obzly.com:

| Name | Type | Value |
|---|---|---|
| `@` | A | `185.199.108.153` |
| `@` | A | `185.199.109.153` |
| `@` | A | `185.199.110.153` |
| `@` | A | `185.199.111.153` |
| `@` | AAAA | `2606:50c0:8000::153` |
| `@` | AAAA | `2606:50c0:8001::153` |
| `@` | AAAA | `2606:50c0:8002::153` |
| `@` | AAAA | `2606:50c0:8003::153` |
| `www` | CNAME | `obzly.github.io` |

Once the DNS check in **Settings → Pages** passes and the certificate is issued, turn on
**Enforce HTTPS**.

## License

[Apache 2.0](LICENSE), like Obzly itself.
