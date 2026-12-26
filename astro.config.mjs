// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

const GITHUB = 'https://github.com/obzly/obzly';

// https://astro.build/config
export default defineConfig({
	site: 'https://obzly.com',
	redirects: {
		// The app links here from Project settings (quotas) and Obzly settings (Access policy).
		'/settings': '/docs/how-to/retention-and-sampling/#set-quotas-and-rate-limits',
	},
	integrations: [
		starlight({
			title: 'Obzly',
			description: 'Self-hosted observability, from one container to an enterprise cluster.',
			logo: { src: './src/assets/logo.svg' },
			favicon: '/favicon.svg',
			social: [{ icon: 'github', label: 'GitHub', href: GITHUB }],
			components: { SocialIcons: './src/components/HeaderLinks.astro' },
			customCss: ['@fontsource-variable/jost', './src/styles/custom.css'],
			// Share image and breadcrumb structured data on every docs page (src/seo/).
			routeMiddleware: './src/routeData.ts',
			// The marketing pages are plain Astro pages in src/pages/, outside the docs collection.
			plugins: [starlightLinksValidator({ exclude: ['/', '/features/', '/enterprise/', '/architecture/', '/compare/', '/compare/*/', '/community/', '/donate/', '/disclaimer/'] })],
			sidebar: [
				{
					label: 'Getting started',
					items: [
						{ label: 'Overview', slug: 'docs' },
						'docs/getting-started/requirements',
						'docs/getting-started/quick-install',
						'docs/getting-started/docker-compose',
						'docs/getting-started/first-project',
						'docs/getting-started/send-first-logs',
					],
				},
				{
					label: 'Deploy',
					items: [
						'docs/deploy/docker',
						'docs/deploy/helm',
						'docs/deploy/kubernetes-eks',
						'docs/deploy/multi-site',
						'docs/deploy/probe',
					],
				},
				{
					label: 'Reference architectures',
					items: [
						{ label: 'Overview', slug: 'docs/architectures' },
						{ label: 'AWS (EKS)', slug: 'docs/architectures/aws-eks' },
						{ label: 'Azure (AKS)', slug: 'docs/architectures/azure-aks' },
						{ label: 'Google Cloud (GKE)', slug: 'docs/architectures/google-gke' },
						{ label: 'On-premises', slug: 'docs/architectures/on-premises' },
						{ label: 'Multi-region', slug: 'docs/architectures/multi-region' },
					],
				},
				{
					label: 'Cost to run',
					items: [
						{ label: 'Overview', slug: 'docs/cost' },
						{ label: 'AWS', slug: 'docs/cost/aws' },
						{ label: 'Azure', slug: 'docs/cost/azure' },
						{ label: 'Google Cloud', slug: 'docs/cost/google-cloud' },
					],
				},
				{
					label: 'Send data',
					items: [
						'docs/how-to/kubernetes-otel-collector',
						'docs/how-to/linux-and-docker-hosts',
						'docs/how-to/instrument-your-app',
						'docs/how-to/prometheus-remote-write',
						'docs/how-to/aws-sources',
						'docs/how-to/troubleshoot-missing-data',
					],
				},
				{
					label: 'How-tos',
					items: [
						'docs/how-to/explore-logs',
						'docs/how-to/traces',
						'docs/how-to/dashboards',
						'docs/how-to/grafana-promql',
						'docs/how-to/alerts',
						'docs/how-to/incidents',
						'docs/how-to/real-user-monitoring',
						'docs/how-to/synthetics',
						'docs/how-to/infrastructure',
						'docs/how-to/cloud-connections',
						'docs/how-to/cloud-cost-posture',
						'docs/how-to/web-analytics',
						'docs/how-to/ai-observability',
						'docs/how-to/mcp',
					],
				},
				{
					label: 'Administer',
					items: [
						'docs/how-to/users-roles-api-keys',
						'docs/how-to/sso-scim',
						'docs/how-to/retention-and-sampling',
						'docs/how-to/promoted-fields',
					],
				},
				{
					label: 'Best practices',
					items: [
						'docs/best-practices/production-checklist',
						'docs/best-practices/security-hardening',
						'docs/best-practices/web-application-firewall',
						'docs/best-practices/instrumentation',
						'docs/best-practices/retention-and-sampling',
						'docs/best-practices/alert-design',
						'docs/best-practices/multi-tenancy',
					],
				},
				{
					label: 'Migrate',
					items: [
						'docs/migrate/datadog',
						'docs/migrate/splunk',
						'docs/migrate/elastic',
						'docs/migrate/grafana',
					],
				},
				{
					label: 'Operations',
					items: [
						'docs/operations/upgrade',
						'docs/operations/backup-restore',
						'docs/operations/disaster-recovery',
						'docs/operations/monitoring',
					],
				},
				{
					label: 'Reference',
					items: [
						'docs/reference/configuration',
						'docs/reference/log-query-api',
						'docs/reference/data-sources',
					],
				},
				{
					label: 'Help',
					items: [
						{ label: 'Community and support', link: '/community/' },
						{ label: 'Report a bug', link: '/community/#community-bugs' },
						{ label: 'Disclaimer', link: '/disclaimer/' },
					],
				},
			],
		}),
	],
});
