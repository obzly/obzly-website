// Obzly vs ClickStack (formerly HyperDX). Facts from ClickHouse's own pages, checked 22 December 2026.
import type { ToolPage } from './types';

const DOCS = 'https://clickhouse.com/docs/clickstack';

const page: ToolPage = {
	slug: 'clickstack',
	name: 'ClickStack',
	checked: '22 December 2026',
	description:
		'ClickStack, formerly HyperDX, stores telemetry in ClickHouse and keeps SSO for its managed service. Obzly uses object storage and includes SSO and RBAC.',
	searchTitle: 'ClickStack (HyperDX) alternative: Obzly vs ClickStack',
	tagline: 'Formerly HyperDX: a UI and collector on ClickHouse.',
	summary:
		"ClickStack is ClickHouse's open-source observability stack: the UI that used to be HyperDX, an OpenTelemetry collector and ClickHouse, with MongoDB for app state. The code is MIT-licensed, and SSO and role-based access are kept for ClickHouse's managed service. Obzly keeps Parquet in object storage, so there is no ClickHouse to run, and includes SSO, SCIM, roles and an audit log.",
	cardObzly: 'SSO, roles, PromQL and synthetics, with no ClickHouse to run',
	cardThem: 'you already run ClickHouse or want session replay',
	chooseObzly: [
		"you'd rather not run ClickHouse, Keeper and MongoDB: Obzly keeps data as Parquet in object storage;",
		'you want SSO, SCIM, per-project roles and an audit log in the open-source product;',
		'you want a PromQL API that Grafana can query and Prometheus remote write, both on by default;',
		'you want synthetic checks and an inventory of clusters, hosts and cloud resources;',
		"you need one login across regions, with each region's data staying put.",
	],
	chooseThem: [
		'you already run ClickHouse: ClickStack can sit on your existing tables, with any schema;',
		'you want full ClickHouse SQL over wide events, and one database for observability and analytics;',
		"you need session replay tied to logs and traces, which Obzly doesn't have;",
		'you want the option of a managed service, ClickHouse Observability (beta), priced per GB with 30 days of retention;',
		'you want guides for moving from Elastic or Datadog, including a collector that receives data from Datadog agents.',
	],
	run: {
		title: 'ClickStack, self-hosted',
		top: { name: 'ClickStack UI', detail: 'web app and API, formerly HyperDX' },
		groups: [
			{ name: 'ClickHouse', parts: ['logs', 'traces', 'metrics', 'sessions'] },
			{ name: 'Keeper', parts: ['replication'] },
			{ name: 'Collector', parts: ['OTLP 4317', 'OTLP 4318'] },
			{ name: 'MongoDB', parts: ['app state'] },
		],
		storage: 'ClickHouse disks · optional S3 or Azure disk',
		caption:
			'The Helm chart installs operators for ClickHouse and MongoDB, then a ClickHouse cluster, Keeper, MongoDB, the collector and the UI. An all-in-one image exists for trying it out. Obzly writes Parquet to object storage and keeps its metadata in Postgres.',
	},
	columns: ['ClickStack Open Source', 'Managed by ClickHouse'],
	rows: [
		{ cap: 'License', obzly: 'Apache 2.0, every feature', a: 'MIT; ClickHouse is Apache 2.0', b: 'Commercial service', sources: [{ label: 'License', url: 'https://github.com/ClickHouse/ClickStack/blob/main/LICENSE' }, { label: 'ClickStack', url: 'https://clickhouse.com/clickstack' }] },
		{ cap: 'What you run', obzly: 'One image in up to five roles, Postgres, Valkey', a: 'ClickHouse, Keeper, MongoDB, collector and UI', b: 'Nothing, or a collector', sources: [{ label: 'Architecture', url: `${DOCS}/architecture` }, { label: 'Helm', url: `${DOCS}/deployment/helm` }, { label: 'Managed overview', url: `${DOCS}/observability/overview` }] },
		{ cap: 'Storage', obzly: 'ZSTD Parquet on S3, Google Cloud Storage, Azure Blob or MinIO', a: 'ClickHouse on disks; S3 or Azure Blob as a disk you configure', b: 'Object storage, run by ClickHouse', sources: [{ label: 'External disks', url: 'https://clickhouse.com/docs/concepts/features/configuration/server-config/storing-data' }, { label: 'Storage and compute', url: 'https://clickhouse.com/docs/guides/oss/deployment-and-scaling/separation-storage-compute' }, { label: 'Managed overview', url: `${DOCS}/observability/overview` }] },
		{ cap: 'OTLP in', obzly: 'Logs, metrics and traces, gRPC and HTTP', a: 'All three, gRPC and HTTP, through the bundled collector', b: 'Managed OTLP endpoint', sources: [{ label: 'Collector', url: `${DOCS}/ingesting-data/collector` }, { label: 'Pricing', url: 'https://clickhouse.com/pricing/observability' }] },
		{ cap: 'Query languages', obzly: 'Search bar and SQL for logs, PromQL, Jaeger API for traces', a: 'Lucene-style search and ClickHouse SQL', b: 'Same', sources: [{ label: 'Search', url: `${DOCS}/features/search` }] },
		{ cap: 'Prometheus', obzly: 'Remote-write ingest and a PromQL API', a: 'PromQL in the UI and remote write, both off by default', b: 'Not documented', sources: [{ label: 'Configuration', url: `${DOCS}/managing/config` }] },
		{ cap: 'Dashboards', obzly: 'Own dashboards; imports Grafana layout without queries', a: 'Own dashboards and a template gallery; Grafana import not documented', b: 'Same', sources: [{ label: 'Dashboards', url: `${DOCS}/features/dashboards/overview` }, { label: 'Migration guides', url: `${DOCS}/migration/index` }] },
		{ cap: 'Alerting', obzly: 'Webhook, Slack, PagerDuty, email', a: 'Search and chart alerts to Slack or generic webhooks; no email', b: 'Adds PagerDuty, the Slack API and anomaly detection (beta)', sources: [{ label: 'Alerts', url: `${DOCS}/features/alerts` }, { label: 'Anomaly detection', url: `${DOCS}/observability/features/anomaly-detection` }, { label: 'Email alerts', url: 'https://github.com/ClickHouse/ClickStack/issues/1300' }] },
		{ cap: 'Synthetic checks', obzly: 'HTTP, TLS, TCP, DNS, ICMP, API flows; opt-in Chromium page loads, no clicks', a: 'Not documented', b: 'Not documented', sources: [] },
		{ cap: 'Infrastructure inventory', obzly: 'Clusters to containers, plus AWS and Azure resources', a: 'Kubernetes dashboard for pods, nodes and namespaces', b: 'Same', sources: [{ label: 'Kubernetes', url: `${DOCS}/integration-examples/kubernetes` }] },
		{ cap: 'RUM and profiling', obzly: 'RUM for websites, no session replay; no profiling', a: 'Session replay through a browser SDK; profiling not documented', b: 'Same', sources: [{ label: 'Session replay', url: `${DOCS}/features/session-replay` }] },
		{ cap: 'SSO', obzly: 'OIDC with any provider; no SAML', a: 'Not available; kept for the commercial product', b: 'SAML on Enterprise', sources: [{ label: 'SSO issue', url: 'https://github.com/ClickHouse/ClickStack/issues/1039' }, { label: 'Pricing', url: 'https://clickhouse.com/pricing/observability' }] },
		{ cap: 'SCIM', obzly: 'Included', a: 'Not documented', b: 'ClickHouse Cloud Enterprise', sources: [{ label: 'Cloud pricing', url: 'https://clickhouse.com/pricing' }] },
		{ cap: 'RBAC and audit log', obzly: 'Per-project roles, teams, audit log with CSV export', a: 'No roles; audit through ClickHouse query and session logs', b: 'Roles in beta; ClickHouse Cloud audit log', sources: [{ label: 'RBAC issue', url: 'https://github.com/ClickHouse/ClickStack/issues/1316' }, { label: 'Production', url: `${DOCS}/managing/production` }, { label: 'Managed RBAC', url: `${DOCS}/observability/managing/rbac` }, { label: 'Cloud audit log', url: 'https://clickhouse.com/docs/products/cloud/reference/security/audit-logging' }] },
		{ cap: 'MCP server', obzly: 'Built in at /mcp; read-only unless you opt in to write tools', a: 'Built in at /api/mcp; can create dashboards and alerts', b: 'Hosted, with OAuth', sources: [{ label: 'MCP', url: `${DOCS}/mcp` }, { label: 'Managed MCP', url: `${DOCS}/observability/mcp` }] },
		{ cap: 'Many regions', obzly: 'Control plane in front of many Sites', a: 'Not documented', b: 'Not documented', sources: [] },
		{ cap: 'Price', obzly: 'Free; you run the infrastructure', a: 'Free; you run the infrastructure', b: 'Beta: $0.10/GB logs, traces and replay, $0.05 per million metric points; list price is double', sources: [{ label: 'Pricing', url: 'https://clickhouse.com/pricing/observability' }] },
	],
	both: {
		intro: 'Both take OTLP on the standard ports, so you can send the same data to each while you compare them.',
		items: [
			{ title: 'One Collector, two exporters', text: 'Run your own Collector in front and export to Obzly and to the ClickStack collector.' },
			{ title: 'Keep ClickHouse for analytics', text: 'If ClickHouse already holds your business data, leave it there and move only logs, metrics and traces to Obzly.' },
		],
	},
	move: [
		{ lead: 'Send to both.', text: 'Add an OTLP exporter for Obzly to the Collector that feeds ClickStack.', link: { label: 'Collector guide', href: '/docs/how-to/kubernetes-otel-collector/' } },
		{ lead: 'Bring Prometheus metrics.', text: 'Send Prometheus remote write to Obzly, or keep scraping with the Collector.', link: { label: 'PromQL and Grafana', href: '/docs/how-to/grafana-promql/' } },
		{ lead: 'Rebuild the dashboards you use.', text: "Obzly doesn't import ClickStack dashboards. Recreate panels with PromQL for metrics and search or SQL for logs; ClickHouse SQL functions need rewriting." },
		{ lead: 'Move alerts.', text: 'Saved-search and chart alerts become Obzly log, metric or trace rules, sent to Slack, PagerDuty, email or a webhook.', link: { label: 'Alerts', href: '/docs/how-to/alerts/' } },
		{ lead: 'Add sign-in and roles.', text: 'Connect your OIDC provider and map its groups to Obzly roles.', link: { label: 'SSO and SCIM', href: '/docs/how-to/sso-scim/' } },
		{ lead: 'Switch off ClickHouse and MongoDB', text: 'once Obzly has your full retention.' },
	],
	faq: [
		{ q: 'Is ClickStack the same as HyperDX?', a: "Yes. HyperDX is now the ClickStack UI, and the old GitHub repository redirects to ClickHouse/ClickStack. ClickStack adds ClickHouse and an OpenTelemetry collector around it." },
		{ q: 'Does open-source ClickStack have SSO?', a: 'No. Its maintainers keep SSO and role-based access for the commercial product. Obzly includes OIDC sign-in, SCIM, roles and an audit log, but not SAML.' },
		{ q: 'Does Obzly need ClickHouse?', a: 'No. Obzly stores logs, metrics and traces as Parquet in object storage, and uses Postgres and Valkey next to its own image.' },
		{ q: 'Can I move ClickStack dashboards to Obzly?', a: "Not automatically. Obzly doesn't import them. Rebuild the charts you use with PromQL for metrics and search or SQL for logs." },
	],
	sources: [
		{ url: 'https://clickhouse.com/clickstack', label: 'clickhouse.com/clickstack', what: 'what ClickStack is, licenses' },
		{ url: 'https://github.com/ClickHouse/ClickStack', label: 'GitHub repository', what: 'MIT license, formerly hyperdxio/hyperdx' },
		{ url: `${DOCS}/architecture`, label: 'Architecture docs', what: 'ClickHouse, UI, collector and MongoDB' },
		{ url: `${DOCS}/deployment/helm`, label: 'Helm docs', what: 'operators, Keeper and MongoDB' },
		{ url: `${DOCS}/managing/config`, label: 'Configuration docs', what: 'PromQL settings and defaults' },
		{ url: `${DOCS}/features/alerts`, label: 'Alerts docs', what: 'channels by edition' },
		{ url: 'https://github.com/ClickHouse/ClickStack/issues/1039', label: 'GitHub issue 1039', what: 'no SSO in the open-source version' },
		{ url: `${DOCS}/observability/overview`, label: 'Managed docs', what: 'ClickHouse Observability' },
		{ url: 'https://clickhouse.com/pricing/observability', label: 'clickhouse.com/pricing/observability', what: 'managed prices during beta' },
	],
};

export default page;
