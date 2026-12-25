// Obzly vs New Relic. Facts from New Relic's own pages, checked 22 December 2026.
import type { ToolPage } from './types';

const page: ToolPage = {
	slug: 'new-relic',
	name: 'New Relic',
	checked: '22 December 2026',
	description:
		'New Relic is SaaS, billed per GB and per user. Obzly is open source and runs on your infrastructure. Compare features, PromQL, SSO, price and the move.',
	searchTitle: 'Self-hosted New Relic alternative: Obzly vs New Relic',
	tagline: 'SaaS priced per GB and per user.',
	summary:
		'New Relic is a hosted platform for logs, metrics, traces, browser and mobile monitoring, and synthetics. You pay for the data you send and for each full or core user. Obzly covers logs, metrics and traces on your own infrastructure, with no per-user or per-GB bill.',
	cardObzly: 'your data must stay on your infrastructure, for any number of users',
	cardThem: 'you want a managed service with session replay and scripted browsers',
	chooseObzly: [
		'all your telemetry must stay on infrastructure you control; with New Relic, only logs can, through Federated Logs;',
		'you want everyone on the team to have full access without paying per user;',
		'you want SSO, SCIM and an audit log included, without a paid edition;',
		'you want PromQL as a native query language, not translated into another one;',
		"you need one login across regions, with each region's data staying put.",
	],
	chooseThem: [
		"you don't want to run anything: New Relic hosts your data in the US, the EU or Japan, and the free edition takes 100 GB a month;",
		"you need session replay, mobile app monitoring or code-level profiling, which Obzly doesn't have;",
		'you need scripted browser journeys from public locations: Obzly loads a single page, from probes you host;',
		'you want APM agents that instrument your code, and 800+ ready-made integrations;',
		"you need SAML, which Obzly doesn't support, or a vendor with FedRAMP Moderate and HIPAA eligibility (Enterprise with Data Plus).",
	],
	run: {
		title: 'New Relic, SaaS with agents',
		top: { name: 'New Relic (SaaS)', detail: 'hosted in the US, EU or Japan region' },
		groups: [
			{ name: 'In your hosts', parts: ['APM agents', 'infra agent', 'OTel Collector'] },
			{ name: 'Federated Logs (optional)', parts: ['gateway', 'S3 bucket', 'Iceberg tables'] },
		],
		storage: 'Your New Relic region · logs can go to your S3',
		caption:
			'Everything except the agents runs in New Relic. Federated Logs keeps log data in an S3 bucket in your AWS account, and you still query it from New Relic. Obzly runs all three signals on your infrastructure, from one image.',
	},
	columns: ['New Relic (SaaS)', 'Editions and add-ons'],
	rows: [
		{ cap: 'License', obzly: 'Apache 2.0, every feature', a: 'Proprietary service', b: 'Agents are open source, for example Java and infrastructure: Apache 2.0', sources: [{ label: 'Terms', url: 'https://newrelic.com/termsandconditions/terms' }, { label: 'Java agent', url: 'https://github.com/newrelic/newrelic-java-agent' }, { label: 'Infrastructure agent', url: 'https://github.com/newrelic/infrastructure-agent' }] },
		{ cap: 'What you run', obzly: 'One image in up to five roles, Postgres, Valkey', a: 'Agents or collectors only; New Relic runs the platform', b: 'Federated Logs: a gateway and an S3 bucket in your AWS account', sources: [{ label: 'Data centers', url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/account-setup/choose-your-data-center/' }, { label: 'Federated Logs', url: 'https://docs.newrelic.com/docs/logs/federated-logs/introduction-federated-logs/' }] },
		{ cap: 'Storage', obzly: 'ZSTD Parquet on S3, Google Cloud Storage, Azure Blob or MinIO', a: 'In your New Relic region: US, EU or Japan', b: 'Federated Logs: Iceberg tables in your S3; logs only, needs Advanced Compute', sources: [{ label: 'Data centers', url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/account-setup/choose-your-data-center/' }, { label: 'Federated Logs', url: 'https://docs.newrelic.com/docs/logs/federated-logs/introduction-federated-logs/' }] },
		{ cap: 'OTLP in', obzly: 'Logs, metrics and traces, gRPC and HTTP', a: 'All three, gRPC and HTTP, to a native endpoint', b: 'Same', sources: [{ label: 'OTLP', url: 'https://docs.newrelic.com/docs/opentelemetry/best-practices/opentelemetry-otlp/' }] },
		{ cap: 'Query languages', obzly: 'Search bar and SQL for logs, PromQL, Jaeger API for traces', a: 'NRQL for every data type; a PromQL-style mode', b: 'Same', sources: [{ label: 'NRQL', url: 'https://docs.newrelic.com/docs/nrql/get-started/introduction-nrql-new-relics-query-language/' }, { label: 'PromQL support', url: 'https://docs.newrelic.com/docs/infrastructure/prometheus-integrations/view-query-data/supported-promql-features/' }] },
		{ cap: 'Prometheus', obzly: 'Remote-write ingest and a PromQL API', a: 'Remote write; PromQL is translated to the closest NRQL', b: 'Same; works as a Prometheus data source in Grafana', sources: [{ label: 'Remote write', url: 'https://docs.newrelic.com/docs/infrastructure/prometheus-integrations/install-configure-remote-write/set-your-prometheus-remote-write-integration/' }, { label: 'PromQL support', url: 'https://docs.newrelic.com/docs/infrastructure/prometheus-integrations/view-query-data/supported-promql-features/' }, { label: 'Grafana data source', url: 'https://docs.newrelic.com/docs/query-your-data/grafana-integrations/get-started/grafana-support-prometheus-promql/' }] },
		{ cap: 'Dashboards', obzly: 'Own dashboards; imports Grafana layout without queries', a: 'Own dashboards; a REST API translates Grafana ones, queries included', b: 'Same', sources: [{ label: 'Grafana translation', url: 'https://docs.newrelic.com/docs/infrastructure/prometheus-integrations/view-query-data/grafana/' }, { label: 'Import and export', url: 'https://docs.newrelic.com/docs/query-your-data/explore-query-data/dashboards/dashboards-charts-import-export-data/' }] },
		{ cap: 'Alerting', obzly: 'Webhook, Slack, PagerDuty, email', a: 'Email, Slack, PagerDuty, Teams, ServiceNow, Jira, webhook and more', b: 'Same', sources: [{ label: 'Notification integrations', url: 'https://docs.newrelic.com/docs/alerts/get-notified/notification-integrations/' }] },
		{ cap: 'Synthetic checks', obzly: 'HTTP, TLS, TCP, DNS, ICMP, API flows; opt-in Chromium page loads, no clicks', a: 'Ping, API, certificate, broken links, simple, step and scripted browser', b: 'Public and private locations; 500 checks on Free, then $0.005 each', sources: [{ label: 'Synthetic monitoring', url: 'https://docs.newrelic.com/docs/synthetics/synthetic-monitoring/using-monitors/intro-synthetic-monitoring/' }, { label: 'Private locations', url: 'https://docs.newrelic.com/docs/synthetics/synthetic-monitoring/private-locations/private-locations-overview-monitor-internal-sites-add-new-locations/' }, { label: 'Pricing', url: 'https://newrelic.com/pricing' }] },
		{ cap: 'Infrastructure inventory', obzly: 'Clusters to containers, plus AWS and Azure resources', a: 'All entities view, Kubernetes cluster explorer, host inventory', b: 'Same', sources: [{ label: 'Entities', url: 'https://docs.newrelic.com/docs/new-relic-solutions/new-relic-one/core-concepts/new-relic-explorer-view-performance-across-apps-services-hosts/' }, { label: 'Cluster explorer', url: 'https://docs.newrelic.com/docs/kubernetes-pixie/kubernetes-integration/understand-use-data/kubernetes-cluster-explorer/' }] },
		{ cap: 'RUM and profiling', obzly: 'RUM for websites, no session replay; no profiling', a: 'Browser monitoring with session replay; real-time profiling for Java', b: 'Thread profiler for more languages, on demand', sources: [{ label: 'Session replay', url: 'https://docs.newrelic.com/docs/browser/browser-monitoring/browser-pro-features/session-replay/get-started/' }, { label: 'Java profiling', url: 'https://docs.newrelic.com/docs/apm/agents/java-agent/features/real-time-profiling-java-using-jfr-metrics/' }, { label: 'Thread profiler', url: 'https://docs.newrelic.com/docs/apm/apm-ui-pages/events/thread-profiler-tool/' }] },
		{ cap: 'AI observability', obzly: 'Claude Code, Codex and Gemini CLIs, LLM apps and agents, with budgets', a: 'LLM calls, agents and tools, with tokens and cost', b: 'Same', sources: [{ label: 'AI observability', url: 'https://newrelic.com/platform/ai-observability' }] },
		{ cap: 'SSO', obzly: 'OIDC with any provider; no SAML', a: 'Not in the Free edition', b: 'SAML on paid editions', sources: [{ label: 'SAML and SCIM', url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/new-relic-one-user-management/introduction-saml-scim/' }] },
		{ cap: 'SCIM', obzly: 'Included', a: 'Not in Free or Standard', b: 'Pro and Enterprise', sources: [{ label: 'Authentication domains', url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/new-relic-one-user-management/authentication-domains-saml-sso-scim-more/' }] },
		{ cap: 'RBAC and audit log', obzly: 'Per-project roles, teams, audit log with CSV export', a: 'Audit events queried with NRQL, up to 13 months back', b: 'What a user can do also depends on type: basic, core or full', sources: [{ label: 'Audit events', url: 'https://docs.newrelic.com/docs/accounts/accounts/account-maintenance/query-account-audit-logs-nrauditevent/' }, { label: 'User types', url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/new-relic-one-user-management/user-type/' }] },
		{ cap: 'MCP server', obzly: 'Built in at /mcp; read-only unless you opt in to write tools', a: 'Hosted server, OAuth or API key; not on Free', b: 'Some tools need Advanced Compute', sources: [{ label: 'MCP', url: 'https://docs.newrelic.com/docs/agentic-ai/mcp/overview/' }] },
		{ cap: 'Many regions', obzly: 'Control plane in front of many Sites', a: 'An organization sits in one region by default', b: 'Pro and Enterprise: many accounts, up to 30 per query', sources: [{ label: 'Data centers', url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/account-setup/choose-your-data-center/' }, { label: 'Account structure', url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/account-structure/new-relic-account-structure/' }] },
		{ cap: 'Price', obzly: 'Free; you run the infrastructure', a: 'Free: 100 GB/month and one full user; then $0.40/GB, Data Plus $0.60/GB', b: 'Standard $10 for the first full user, $99 each after; Pro $349 per full user/month, billed annually', sources: [{ label: 'Pricing', url: 'https://newrelic.com/pricing' }] },
	],
	both: {
		intro: 'Both take OTLP and Prometheus remote write, so you can send the same data to each while you compare them.',
		items: [
			{ title: 'One Collector, two exporters', text: 'Add an OTLP exporter for Obzly next to the New Relic one. Logs, metrics and traces reach both.' },
			{ title: 'Keep New Relic for the front end', text: 'Leave browser and mobile monitoring in New Relic, and keep logs, metrics and traces in Obzly.' },
			{ title: 'Grafana on top', text: 'Both work as a Prometheus data source in Grafana, so one dashboard can show the two side by side.' },
		],
	},
	move: [
		{ lead: 'Run Obzly where your data must live.', text: 'Install it in your own cluster or cloud account.', link: { label: 'Helm', href: '/docs/deploy/helm/' } },
		{ lead: 'Send to both.', text: 'Add an OTLP exporter for Obzly to your OpenTelemetry Collector. Services that use New Relic APM agents need OpenTelemetry instrumentation to reach Obzly.', link: { label: 'Collector guide', href: '/docs/how-to/kubernetes-otel-collector/' } },
		{ lead: 'Keep Prometheus flowing.', text: 'Add Obzly as a second remote-write target.', link: { label: 'PromQL and Grafana', href: '/docs/how-to/grafana-promql/' } },
		{ lead: 'Rebuild dashboards and alerts.', text: "NRQL doesn't carry over. Recreate charts with PromQL for metrics and search or SQL for logs, and turn alert conditions into Obzly alert rules.", link: { label: 'Alerts', href: '/docs/how-to/alerts/' } },
		{ lead: 'Move synthetic monitors.', text: 'Ping, API and certificate monitors map to Obzly HTTP and TLS checks, and simple browser monitors to Chromium page loads. They run from your own probes and need a control plane. Step and scripted browser monitors have no equivalent.', link: { label: 'Synthetics', href: '/docs/how-to/synthetics/' } },
		{ lead: 'Switch off New Relic', text: 'once Obzly has your full retention.' },
	],
	faq: [
		{ q: 'Is Obzly a free alternative to New Relic?', a: "Yes. Obzly is Apache 2.0 with every feature included, and there is no charge per user or per GB. You pay for the infrastructure you run it on. New Relic's free edition includes 100 GB a month and one full platform user." },
		{ q: 'Can I host New Relic myself?', a: 'No. New Relic is SaaS, hosted in the US, the EU or Japan. Federated Logs can keep log data in an S3 bucket in your AWS account, but metrics, traces and events stay in New Relic.' },
		{ q: 'Can I move New Relic dashboards to Obzly?', a: "Not automatically. New Relic dashboards use NRQL, which Obzly doesn't run. Rebuild the charts you use with PromQL for metrics and search or SQL for logs." },
		{ q: 'What does New Relic have that Obzly lacks?', a: 'Session replay and mobile app monitoring, code-level profiling, scripted browser monitors from public locations, SAML, and a managed service.' },
	],
	sources: [
		{ url: 'https://newrelic.com/pricing', label: 'newrelic.com/pricing', what: 'editions, users and data prices' },
		{ url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/account-setup/choose-your-data-center/', label: 'Data center docs', what: 'US, EU and Japan regions' },
		{ url: 'https://docs.newrelic.com/docs/logs/federated-logs/introduction-federated-logs/', label: 'Federated Logs docs', what: 'logs in your own S3 bucket' },
		{ url: 'https://docs.newrelic.com/docs/opentelemetry/best-practices/opentelemetry-otlp/', label: 'OTLP docs', what: 'the native OTLP endpoint' },
		{ url: 'https://docs.newrelic.com/docs/infrastructure/prometheus-integrations/view-query-data/supported-promql-features/', label: 'PromQL docs', what: 'PromQL translated to NRQL' },
		{ url: 'https://docs.newrelic.com/docs/infrastructure/prometheus-integrations/view-query-data/grafana/', label: 'Grafana translation docs', what: 'the dashboard translation API' },
		{ url: 'https://docs.newrelic.com/docs/synthetics/synthetic-monitoring/using-monitors/intro-synthetic-monitoring/', label: 'Synthetic monitoring docs', what: 'monitor types' },
		{ url: 'https://docs.newrelic.com/docs/accounts/accounts-billing/new-relic-one-user-management/authentication-domains-saml-sso-scim-more/', label: 'Authentication docs', what: 'SAML and SCIM by edition' },
		{ url: 'https://docs.newrelic.com/docs/accounts/accounts/account-maintenance/query-account-audit-logs-nrauditevent/', label: 'Audit event docs', what: 'configuration changes and how long they last' },
		{ url: 'https://docs.newrelic.com/docs/agentic-ai/mcp/overview/', label: 'MCP docs', what: 'the hosted MCP server' },
	],
};

export default page;
