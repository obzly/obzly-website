// Obzly vs Dynatrace. Facts from Dynatrace's own pages, checked 22 December 2026.
import type { ToolPage } from './types';

const DOCS = 'https://docs.dynatrace.com/latest';
const MANAGED = 'https://docs.dynatrace.com/managed';

const page: ToolPage = {
	slug: 'dynatrace',
	name: 'Dynatrace',
	checked: '22 December 2026',
	description:
		'Dynatrace adds automatic instrumentation and root cause analysis under a commercial license. Obzly is Apache 2.0 and self-hosted. Compare both, row by row.',
	searchTitle: 'Open-source Dynatrace alternative: Obzly vs Dynatrace',
	tagline: 'Automatic discovery and root cause, sold by usage.',
	summary:
		'Dynatrace is a commercial platform built around OneAgent, which discovers and instruments what runs on a host, and an engine that groups anomalies into problems with a root cause. The SaaS version stores data in Grail; Dynatrace Managed runs on your own servers, without Grail. Obzly is open source, takes OpenTelemetry data and keeps it in your object storage.',
	cardObzly: 'you want open source, PromQL and your own object storage',
	cardThem: 'you want automatic instrumentation and root cause analysis',
	chooseObzly: [
		'you want to self-host the full product: Dynatrace Managed has no Grail, and Dynatrace has no plans to add it;',
		'you want an Apache 2.0 license and no per-host, per-GiB or per-query bill;',
		'you query metrics with PromQL and send Prometheus remote write, so Grafana can sit on top;',
		'you want your logs, metrics and traces as Parquet in your own object storage;',
		"you need one login across regions, with each region's data staying put.",
	],
	chooseThem: [
		'you want one agent that discovers and instruments your applications without code changes; Obzly relies on OpenTelemetry instrumentation;',
		'you want automatic anomaly detection that groups alerts into problems with a root cause;',
		"you need session replay or always-on code profiling, which Obzly doesn't have;",
		'you need scripted browser clickpaths, or checks from public locations: Obzly loads a single page, from probes you host;',
		"you need SAML, which Obzly doesn't support, or a managed service with SOC 2 Type II and FedRAMP Moderate.",
	],
	run: {
		title: 'Dynatrace Managed, self-hosted',
		top: { name: 'Dynatrace Managed', detail: 'at least 3 nodes in production, every part on each node' },
		groups: [
			{ name: 'On each node', parts: ['server', 'Cassandra', 'Elasticsearch', 'NGINX', 'ActiveGate'] },
			{ name: 'On your hosts', parts: ['OneAgent', 'OTel Collector'] },
		],
		storage: 'Node disks · SaaS stores data in Grail',
		caption:
			'This is Dynatrace Managed. The installer puts every component on each node, and the cluster reports health and license data to Dynatrace. With Dynatrace SaaS you run only OneAgent, an optional ActiveGate and collectors. Obzly runs from one image and writes Parquet to object storage.',
	},
	columns: ['Dynatrace SaaS', 'Dynatrace Managed (self-hosted)'],
	rows: [
		{ cap: 'License', obzly: 'Apache 2.0, every feature', a: 'Proprietary; the Kubernetes operator and Collector are Apache 2.0', b: 'Proprietary; each cluster needs a license from sales', sources: [{ label: 'Agreement', url: 'https://www.dynatrace.com/company/trust-center/customers/subscription-agreement/' }, { label: 'Managed license', url: `${MANAGED}/adopt/overview` }, { label: 'Operator', url: 'https://github.com/Dynatrace/dynatrace-operator' }, { label: 'Collector', url: 'https://github.com/Dynatrace/dynatrace-otel-collector' }] },
		{ cap: 'What you run', obzly: 'One image in up to five roles, Postgres, Valkey', a: 'OneAgent, collectors and optional ActiveGates only', b: 'Three or more nodes with server, Cassandra, Elasticsearch and NGINX', sources: [{ label: 'Managed components', url: `${MANAGED}/cluster/managed-components` }, { label: 'Hardware', url: `${MANAGED}/cluster/prerequisites/managed-hardware-requirements` }] },
		{ cap: 'Storage', obzly: 'ZSTD Parquet on S3, Google Cloud Storage, Azure Blob or MinIO', a: 'Grail, hosted by Dynatrace on AWS or Azure', b: 'Node disks; no Grail', sources: [{ label: 'Managed and Grail', url: `${MANAGED}/adopt/unavailable-in-managed` }, { label: 'Hardware', url: `${MANAGED}/cluster/prerequisites/managed-hardware-requirements` }] },
		{ cap: 'OTLP in', obzly: 'Logs, metrics and traces, gRPC and HTTP', a: 'All three over HTTP; gRPC needs a Collector', b: 'All three over HTTP', sources: [{ label: 'OTLP', url: `${DOCS}/ingest/opentelemetry/otlp-api` }, { label: 'OTLP on Managed', url: `${MANAGED}/ingest/opentelemetry/otlp-api` }] },
		{ cap: 'Query languages', obzly: 'Search bar and SQL for logs, PromQL, Jaeger API for traces', a: 'DQL for every signal in Grail', b: 'No Grail or DQL; log viewer and metrics browser', sources: [{ label: 'DQL', url: `${DOCS}/reference/dynatrace-query-language/dql-guide` }, { label: 'Managed and Grail', url: `${MANAGED}/adopt/unavailable-in-managed` }] },
		{ cap: 'Prometheus', obzly: 'Remote-write ingest and a PromQL API', a: 'Scrapes endpoints; remote write and PromQL not documented', b: 'Same', sources: [{ label: 'Prometheus', url: `${DOCS}/ingest/extend-dynatrace/extend-metrics/prometheus` }, { label: 'Prometheus on Managed', url: `${MANAGED}/ingest/extend-dynatrace/prometheus` }] },
		{ cap: 'Dashboards', obzly: 'Own dashboards; imports Grafana layout without queries', a: 'Own dashboards as JSON; Grafana ones are rebuilt by hand', b: 'Own dashboards', sources: [{ label: 'Dashboards', url: `${DOCS}/observe/dashboards-and-notebooks/dashboards-new` }, { label: 'Managed dashboards', url: `${MANAGED}/observe/dashboards/build-dashboards/create-a-dashboard` }, { label: 'From Grafana', url: 'https://community.dynatrace.com/t/how-to-convert-grafana-dashboard-to-dynatrace/52296/1' }] },
		{ cap: 'Alerting', obzly: 'Webhook, Slack, PagerDuty, email', a: 'Automatic anomaly detection and problems; workflows notify email, Slack and more', b: 'Email, Slack, PagerDuty, Opsgenie, ServiceNow, Jira, webhook and more', sources: [{ label: 'Alerting', url: `${DOCS}/operate/alerting-and-notifications-overview` }, { label: 'Managed notifications', url: `${MANAGED}/operate/problem-notifications` }] },
		{ cap: 'Synthetic checks', obzly: 'HTTP, TLS, TCP, DNS, ICMP, API flows; opt-in Chromium page loads, no clicks', a: 'HTTP and browser clickpaths, public or private; ICMP, TCP, DNS from private locations', b: 'Same types; public locations need a public Cluster ActiveGate', sources: [{ label: 'Synthetic Monitoring', url: `${DOCS}/observe/synthetic` }, { label: 'Private locations', url: `${DOCS}/observe/synthetic/synthetic-app/private-locations` }, { label: 'Managed locations', url: `${MANAGED}/observe/synthetic-monitoring/general-information/public-synthetic-locations` }] },
		{ cap: 'Infrastructure inventory', obzly: 'Clusters to containers, plus AWS and Azure resources', a: 'Hosts, Kubernetes and cloud services, with a live topology map', b: 'Hosts, Kubernetes and cloud services, with Smartscape', sources: [{ label: 'Infrastructure', url: `${DOCS}/observe/infrastructure-and-operations` }, { label: 'Smartscape', url: `${DOCS}/observe/smartscape` }, { label: 'Smartscape on Managed', url: `${MANAGED}/observe/smartscape-classic` }] },
		{ cap: 'RUM and profiling', obzly: 'RUM for websites, no session replay; no profiling', a: 'RUM, session replay and always-on profiling', b: 'RUM, session replay, CPU and memory profiling', sources: [{ label: 'Session Replay', url: `${DOCS}/observe/session-replay` }, { label: 'Profiling', url: `${DOCS}/observe/profiling` }, { label: 'Managed profiling', url: `${MANAGED}/observe/profiling-and-optimization-classic/cpu-profiling` }] },
		{ cap: 'SSO', obzly: 'OIDC with any provider; no SAML', a: 'SAML', b: 'SAML, OpenID Connect or LDAP', sources: [{ label: 'SAML', url: `${DOCS}/administer/saml` }, { label: 'Managed users', url: `${MANAGED}/administer/user-and-group-management` }] },
		{ cap: 'SCIM', obzly: 'Included', a: 'Included', b: 'Listed with SAML as a supported protocol', sources: [{ label: 'SCIM', url: `${DOCS}/administer/identity-management/scim` }, { label: 'Managed users', url: `${MANAGED}/administer/user-and-group-management` }] },
		{ cap: 'RBAC and audit log', obzly: 'Per-project roles, teams, audit log with CSV export', a: 'Groups and policies; settings audit kept 1 year, account audit 10 years', b: 'Groups and permissions; audit log off by default', sources: [{ label: 'Audit logs', url: `${DOCS}/administer/data-security/audit-logs-overview` }, { label: 'Managed audit log', url: `${MANAGED}/administer/configuration/audit-logs-api` }] },
		{ cap: 'MCP server', obzly: 'Built in at /mcp; read-only unless you opt in to write tools', a: 'Hosted server; tool calls consume billed usage', b: 'A separate Managed MCP server', sources: [{ label: 'MCP', url: `${DOCS}/intelligence/dynatrace-mcp` }, { label: 'Managed platform', url: `${MANAGED}/adopt` }] },
		{ cap: 'Many regions', obzly: 'Control plane in front of many Sites', a: 'Dashboards and notebooks fetch remote environments through code tiles', b: 'Many environments per cluster; replication across two data centers', sources: [{ label: 'Remote environments', url: `${DOCS}/observe/dashboards-and-notebooks/remote-environment-data` }, { label: 'Managed availability', url: `${MANAGED}/cluster/overview` }] },
		{ cap: 'Price', obzly: 'Free; you run the infrastructure', a: 'Full-Stack $58/month per 8 GiB host, infrastructure $29/host, logs from $0.20/GiB; annual commitment', b: 'By quote, through sales', sources: [{ label: 'Pricing', url: 'https://www.dynatrace.com/pricing/' }, { label: 'Rate card', url: 'https://www.dynatrace.com/pricing/rate-card/' }, { label: 'Managed license', url: `${MANAGED}/adopt/overview` }] },
	],
	both: {
		intro: 'You can keep OneAgent where automatic instrumentation earns its price and send the rest to Obzly.',
		items: [
			{ title: 'One Collector, two exporters', text: 'Export OTLP to both. Use HTTP for Dynatrace, whose endpoint does not take gRPC; Obzly takes either.' },
			{ title: 'Split by workload', text: 'Leave OneAgent on the applications that need code-level detail or session replay, and send logs, metrics and traces from everything else to Obzly.' },
		],
	},
	move: [
		{ lead: 'Instrument with OpenTelemetry.', text: "Services covered by OneAgent need an OpenTelemetry SDK or auto-instrumentation before their traces reach Obzly." },
		{ lead: 'Send to both.', text: 'Add an OTLP exporter for Obzly to your OpenTelemetry Collector next to the Dynatrace one.', link: { label: 'Collector guide', href: '/docs/how-to/kubernetes-otel-collector/' } },
		{ lead: 'Keep Prometheus metrics flowing.', text: 'Scrape the same endpoints with the Collector, or send remote write to Obzly.', link: { label: 'PromQL and Grafana', href: '/docs/how-to/grafana-promql/' } },
		{ lead: 'Rebuild dashboards and alerts.', text: "DQL doesn't carry over. Recreate charts with PromQL and log search or SQL. Set a threshold for each metric alert that matters: in Obzly, only log pattern rules compare with a baseline.", link: { label: 'Alerts', href: '/docs/how-to/alerts/' } },
		{ lead: 'Move synthetic monitors.', text: 'HTTP and network monitors map to Obzly checks, and single-URL browser monitors to Chromium page loads. They run from your own probes and need a control plane. Browser clickpaths have no equivalent.', link: { label: 'Synthetics', href: '/docs/how-to/synthetics/' } },
		{ lead: 'Switch off Dynatrace', text: 'once Obzly has your full retention.' },
	],
	faq: [
		{ q: 'Is Obzly a free alternative to Dynatrace?', a: 'Obzly is Apache 2.0 with every feature included, so you pay only for the infrastructure you run. Dynatrace is a commercial product, sold on an annual commitment.' },
		{ q: 'Can I host Dynatrace myself?', a: 'Yes, with Dynatrace Managed: a licensed cluster of at least three nodes in production. It has no Grail, the store behind DQL and the newer SaaS features, and Dynatrace has no plans to add it.' },
		{ q: 'Does Obzly have an agent like OneAgent?', a: 'No. Obzly takes data from OpenTelemetry collectors and SDKs. OneAgent discovers and instruments applications without code changes, which is a real advantage of Dynatrace.' },
		{ q: 'Can I move Dynatrace dashboards to Obzly?', a: "No. Dynatrace dashboards query with DQL, which Obzly doesn't run. Rebuild the charts you use with PromQL for metrics and search or SQL for logs." },
	],
	sources: [
		{ url: 'https://www.dynatrace.com/pricing/', label: 'dynatrace.com/pricing', what: 'list prices and certifications' },
		{ url: 'https://www.dynatrace.com/pricing/rate-card/', label: 'Rate card', what: 'price per capability' },
		{ url: `${MANAGED}/adopt/unavailable-in-managed`, label: 'Unavailable in Managed', what: 'Grail is SaaS only' },
		{ url: `${MANAGED}/cluster/managed-components`, label: 'Managed components docs', what: 'what a Managed cluster runs' },
		{ url: `${DOCS}/ingest/opentelemetry/otlp-api`, label: 'OTLP docs', what: 'HTTP only, no gRPC' },
		{ url: `${DOCS}/ingest/extend-dynatrace/extend-metrics/prometheus`, label: 'Prometheus docs', what: 'ways to scrape Prometheus metrics' },
		{ url: `${DOCS}/observe/synthetic`, label: 'Synthetic Monitoring docs', what: 'HTTP, browser and network monitors' },
		{ url: `${DOCS}/observe/profiling`, label: 'Profiling docs', what: 'always on in Full-Stack mode' },
		{ url: `${DOCS}/administer/data-security/audit-logs-overview`, label: 'Audit log docs', what: 'what is recorded and for how long' },
		{ url: `${DOCS}/intelligence/dynatrace-mcp`, label: 'MCP docs', what: 'tools and cost' },
	],
};

export default page;
