/**
 * Data for the reference architecture diagrams (src/components/diagrams/ReferenceArch.astro).
 *
 * `site()` lays out one HA Site on three zones, so a page only names its cloud's services.
 * Replicas and sizes are the 1 TB per day row of docs/getting-started/requirements "Recommended".
 */

export interface ArchNode {
	x: number;
	y: number;
	w: number;
	h: number;
	title: string;
	lines?: string[];
	/** `obzly` is emerald, `storage` amber. */
	tone?: 'obzly' | 'storage' | 'plain';
}

export interface ArchGroup {
	x: number;
	y: number;
	w: number;
	h: number;
	kind: 'outer' | 'cluster' | 'zone' | 'services';
	label?: string;
	center?: boolean;
}

export interface ArchEdge {
	points: [number, number][];
	/** Number shown on the arrow; `at` is where. */
	step?: number;
	at?: [number, number];
	dashed?: boolean;
	both?: boolean;
	/** No arrowhead. */
	plain?: boolean;
}

export interface ArchDiagram {
	width: number;
	height: number;
	/** The whole diagram in words, for screen readers. */
	label: string;
	caption: string;
	groups: ArchGroup[];
	nodes: ArchNode[];
	edges: ArchEdge[];
	/** What each numbered arrow means, in order. */
	steps: string[];
}

interface SiteSpec {
	caption: string;
	/** The account, project or data centre around everything. */
	outer: string;
	cluster: string;
	zones: [string, string, string];
	/** The three zones are really hosts or racks: used in the description. */
	zoneWord?: string;
	/** After the broker's name; "on-demand" unless the platform has no Spot nodes. */
	brokerNote?: string;
	entry: { title: string; line: string };
	objectStore: { title: string; lines: string[] };
	postgres: { title: string; line: string };
	valkey: { title: string; line: string };
}

const WIDTH = 720;

function site(s: SiteSpec): ArchDiagram {
	const colW = 192;
	const gutter = 40;
	const cols = [32, 32 + colW + gutter, 32 + 2 * (colW + gutter)];
	const mid = cols.map((x) => x + colW / 2);
	const rail = cols[2] - gutter / 2;

	const lb = 104;
	const cluster = 190;
	const zone = cluster + 32;
	const api = zone + 30;
	const broker = api + 50 + 46;
	const back = broker + 66 + 46;
	const zoneEnd = back + 50 + 12;
	const clusterEnd = zoneEnd + 12;
	const stores = clusterEnd + 50;
	const storesH = 124;
	const height = stores + storesH + 14;

	const apiMid = api + 25;
	const backMid = back + 25;

	return {
		width: WIDTH,
		height,
		caption: s.caption,
		label:
			`${s.outer}. Collectors and users reach ${s.entry.title} (${s.entry.line}), which forwards to the ${s.cluster}. ` +
			`The cluster spans three ${s.zoneWord ?? 'zones'}: ${s.zones.join(', ')}. ` +
			`Four api pods and three brokers are spread across them, one broker in each, with one worker and two queriers. ` +
			`The api pods publish batches to the brokers, the worker reads them and writes Parquet to ${s.objectStore.title}, ` +
			`and the queriers read Parquet back for searches. ` +
			`Outside the application tiers are ${s.postgres.title} (${s.postgres.line}) and ${s.valkey.title} (${s.valkey.line}).`,
		groups: [
			{ x: 1, y: 72, w: WIDTH - 2, h: height - 73, kind: 'outer', label: s.outer, center: true },
			{ x: 16, y: cluster, w: WIDTH - 32, h: clusterEnd - cluster, kind: 'cluster', label: s.cluster },
			...cols.map((x, i): ArchGroup => ({ x: x - 8, y: zone, w: colW + 16, h: zoneEnd - zone, kind: 'zone', label: s.zones[i] })),
			{ x: cols[2] - 8, y: stores, w: colW + 16, h: storesH, kind: 'services' },
		],
		nodes: [
			{ x: 16, y: 4, w: 336, h: 48, title: 'Collectors, SDKs and Prometheus', lines: ['OTLP over HTTP, remote write'] },
			{ x: 368, y: 4, w: 336, h: 48, title: 'Users', lines: ['Browser, Grafana, MCP clients'] },
			{ x: 16, y: lb, w: WIDTH - 32, h: 50, title: s.entry.title, lines: [s.entry.line] },
			{ x: cols[0], y: api, w: colW, h: 50, title: 'api, 2 pods', lines: ['4 vCPU, 16 GiB each'], tone: 'obzly' },
			{ x: cols[1], y: api, w: colW, h: 50, title: 'api, 1 pod', lines: ['4 vCPU, 16 GiB'], tone: 'obzly' },
			{ x: cols[2], y: api, w: colW, h: 50, title: 'api, 1 pod', lines: ['4 vCPU, 16 GiB'], tone: 'obzly' },
			...cols.map(
				(x, i): ArchNode => ({
					x,
					y: broker,
					w: colW,
					h: 66,
					title: `broker ${i}${s.brokerNote ?? ', on-demand'}`,
					lines: ['2 vCPU, 8 GiB', '50 GiB volume'],
					tone: 'obzly',
				}),
			),
			{ x: cols[0], y: back, w: colW, h: 50, title: 'worker, 1 pod', lines: ['4 vCPU, 16 GiB'], tone: 'obzly' },
			{ x: cols[1], y: back, w: colW, h: 50, title: 'querier, 1 pod', lines: ['4 vCPU, 16 GiB'], tone: 'obzly' },
			{ x: cols[2], y: back, w: colW, h: 50, title: 'querier, 1 pod', lines: ['4 vCPU, 16 GiB'], tone: 'obzly' },
			{ x: 24, y: stores, w: 2 * colW + gutter + 8, h: storesH, title: s.objectStore.title, lines: s.objectStore.lines, tone: 'storage' },
			{ x: cols[2], y: stores + 8, w: colW, h: 50, title: s.postgres.title, lines: [s.postgres.line], tone: 'storage' },
			{ x: cols[2], y: stores + 66, w: colW, h: 50, title: s.valkey.title, lines: [s.valkey.line] },
		],
		edges: [
			{ points: [[184, 52], [184, lb]], step: 1, at: [184, 77] },
			{ points: [[536, 52], [536, lb]], step: 5, at: [536, 77] },
			{ points: [[360, lb + 50], [360, cluster]] },
			{ points: [[mid[0], api + 50], [mid[0], broker]], step: 2, at: [mid[0], api + 71] },
			{ points: [[mid[1], api + 50], [mid[1], broker]] },
			{ points: [[mid[2], api + 50], [mid[2], broker]] },
			{ points: [[mid[0], broker + 66], [mid[0], back]], step: 3, at: [mid[0], broker + 87] },
			{ points: [[mid[0], back + 50], [mid[0], stores]], step: 4, at: [mid[0], clusterEnd + 22] },
			// The query path runs down the gutter between the second and third zone.
			{ points: [[cols[1] + colW, apiMid], [rail, apiMid], [rail, backMid], [cols[1] + colW, backMid]] },
			{ points: [[cols[2], apiMid], [rail, apiMid]], plain: true },
			{ points: [[rail, backMid], [cols[2], backMid]], step: 6, at: [rail, broker + 33] },
			{ points: [[mid[1], stores], [mid[1], back + 50]], step: 7, at: [mid[1], clusterEnd + 26] },
			{ points: [[mid[2], clusterEnd], [mid[2], stores]], step: 8, at: [mid[2], clusterEnd + 22] },
		],
		steps: [
			'Collectors send batches over HTTPS. The load balancer spreads them over the api pods.',
			'An api pod publishes each batch to the brokers and answers success only once they hold it.',
			'The worker reads the batches from the brokers.',
			'It writes them to object storage as Parquet, then compacts them and applies retention.',
			'Users search, chart and set alerts through the same address.',
			'The api pod that takes a search splits it across the queriers.',
			'Queriers read the segments they need from object storage and keep a local cache.',
			'Api, worker and querier pods use Postgres for the catalog and settings, and Valkey for caches and leases.',
		],
	};
}

export const generic = site({
	caption: 'One highly available Site at 1 TB per day, on any Kubernetes cluster with three zones.',
	outer: 'Your cloud account or data centre',
	cluster: 'Kubernetes cluster, namespace obzly',
	zones: ['Zone a', 'Zone b', 'Zone c'],
	entry: { title: 'Load balancer or ingress', line: 'HTTPS 443 to port 4005, idle timeout 180 s or more' },
	objectStore: { title: 'S3 or S3-compatible object storage', lines: ['Parquet segments: logs, traces, metrics', 'Versioned, encrypted, private'] },
	postgres: { title: 'Postgres', line: 'Standby in another zone' },
	valkey: { title: 'Valkey', line: 'Caches and leases' },
});

export const awsEks = site({
	caption: 'A highly available Site on Amazon EKS at 1 TB per day.',
	outer: 'AWS account 111122223333, eu-west-1',
	cluster: 'Amazon EKS cluster, namespace obzly',
	zones: ['eu-west-1a', 'eu-west-1b', 'eu-west-1c'],
	entry: { title: 'Application Load Balancer', line: 'HTTPS 443 to port 4005, idle timeout 180 s' },
	objectStore: {
		title: 'Amazon S3',
		lines: ['Bucket harborline-obzly, Parquet segments', 'IAM role through IRSA or Pod Identity', 'Reached over a gateway VPC endpoint'],
	},
	postgres: { title: 'Amazon RDS', line: 'PostgreSQL, Multi-AZ' },
	valkey: { title: 'Amazon ElastiCache', line: 'Valkey, 6 GiB' },
});

export const azureAks = site({
	caption: 'A highly available Site on Azure Kubernetes Service at 1 TB per day, with an S3-compatible store.',
	outer: 'Azure subscription, West Europe',
	cluster: 'AKS cluster, namespace obzly',
	zones: ['westeurope-1', 'westeurope-2', 'westeurope-3'],
	entry: { title: 'Application Gateway or ingress controller', line: 'HTTPS 443 to port 4005, request timeout 180 s' },
	objectStore: {
		title: 'S3-compatible object store',
		lines: ['For example MinIO on Azure managed disks', 'Static access key, from a Kubernetes Secret', 'Not Azure Blob Storage'],
	},
	postgres: { title: 'Azure Database', line: 'PostgreSQL, two zones' },
	valkey: { title: 'Valkey, your own', line: '2 vCPU, 6 GiB' },
});

export const googleGke = site({
	caption: 'A highly available Site on Google Kubernetes Engine at 1 TB per day, with an S3-compatible store.',
	outer: 'Google Cloud project, europe-west1',
	cluster: 'GKE regional cluster, namespace obzly',
	zones: ['europe-west1-b', 'europe-west1-c', 'europe-west1-d'],
	entry: { title: 'Application Load Balancer (GKE Ingress)', line: 'HTTPS 443 to port 4005, backend timeout 180 s' },
	objectStore: {
		title: 'S3-compatible object store',
		lines: ['For example MinIO on persistent disks', 'Static access key, from a Kubernetes Secret', 'Cloud Storage only after your own test'],
	},
	postgres: { title: 'Cloud SQL', line: 'PostgreSQL, regional HA' },
	valkey: { title: 'Valkey, your own', line: '2 vCPU, 6 GiB' },
});

export const onPremises = site({
	caption: 'A highly available Site in your own data centre at 1 TB per day.',
	outer: 'Harborline data centre',
	cluster: 'Kubernetes cluster, namespace obzly',
	zones: ['Rack 1', 'Rack 2', 'Rack 3'],
	zoneWord: 'racks',
	brokerNote: '',
	entry: { title: 'Load balancer and ingress controller', line: 'HTTPS 443 to port 4005, read timeout 180 s' },
	objectStore: {
		title: 'MinIO or another S3-compatible store',
		lines: ['On its own disks, with erasure coding', 'Static access key, from a Kubernetes Secret'],
	},
	postgres: { title: 'Postgres', line: 'Primary and standby' },
	valkey: { title: 'Valkey, your own', line: '2 vCPU, 6 GiB' },
});

/** One control plane in front of three regional Sites. */
export const multiRegion: ArchDiagram = (() => {
	const colW = 224;
	const xs = [1, 1 + colW + 23, 1 + 2 * (colW + 23)];
	const sites = [
		{ name: 'Site eu-prod', region: 'eu-west-1' },
		{ name: 'Site us-prod', region: 'us-east-1' },
		{ name: 'Site ap-prod', region: 'ap-southeast-2' },
	];
	const cp = 98;
	const cpEnd = cp + 104;
	const top = cpEnd + 74;
	const lb = top + 32;
	const app = lb + 50 + 26;
	const s3 = app + 66 + 26;
	const pg = s3 + 50 + 10;
	const siteEnd = pg + 50 + 12;
	const coll = siteEnd + 46;

	return {
		width: WIDTH,
		height: coll + 54,
		caption: 'One control plane in front of three regional Sites.',
		label:
			'Users sign in to one control plane, which runs two pods with its own Postgres and Valkey and stores no telemetry. ' +
			'The control plane proxies queries over HTTPS to three Sites: eu-prod in eu-west-1, us-prod in us-east-1 and ap-prod in ap-southeast-2. ' +
			'Each Site has its own load balancer, its own Obzly tiers (api, brokers, worker, querier), its own S3 bucket and its own Postgres and Valkey. ' +
			'Collectors in each region send directly to the Site in that region, never through the control plane. ' +
			'Each Site fetches signing keys and notification channels from the control plane.',
		groups: [
			{ x: 120, y: cp, w: 480, h: 104, kind: 'cluster', label: 'Control plane' },
			...sites.map((s, i): ArchGroup => ({ x: xs[i], y: top, w: colW, h: siteEnd - top, kind: 'outer', label: `${s.name}, ${s.region}` })),
		],
		nodes: [
			{ x: 230, y: 4, w: 260, h: 50, title: 'Users', lines: ['Browser, MCP clients, SSO'] },
			{ x: 136, y: cp + 34, w: 216, h: 56, title: 'control-plane, 2 pods', lines: ['UI, sign-in, access grants'], tone: 'obzly' },
			{ x: 368, y: cp + 34, w: 216, h: 56, title: 'Postgres and Valkey', lines: ['Its own; no telemetry'], tone: 'storage' },
			...sites.flatMap((s, i): ArchNode[] => {
				const x = xs[i] + 34;
				const w = colW - 48;
				return [
					{ x, y: lb, w, h: 50, title: 'Load balancer', lines: ['HTTPS 443'] },
					{ x, y: app, w, h: 66, title: 'Obzly, ha mode', lines: ['api, brokers', 'worker, queriers'], tone: 'obzly' },
					{ x, y: s3, w, h: 50, title: 'Object storage', lines: ['Bucket in the region'], tone: 'storage' },
					{ x, y: pg, w, h: 50, title: 'Postgres, Valkey', lines: ['In the region'], tone: 'storage' },
					{ x: xs[i], y: coll, w: colW, h: 50, title: 'Collectors', lines: [`In ${s.region}`] },
				];
			}),
		],
		edges: [
			{ points: [[360, 54], [360, cp]], step: 1, at: [360, 74] },
			...sites.flatMap((_, i): ArchEdge[] => {
				const cx = xs[i] + 34 + (colW - 48) / 2;
				const railX = xs[i] + 17;
				const bus = cpEnd + 18;
				// The right-hand Site is mirrored, so its two lines never cross.
				const inX = i === 2 ? cx + 26 : cx - 26;
				const outX = i === 2 ? cx - 26 : cx + 26;
				const fromX = [180, inX, 540][i];
				const toX = [220, outX, 500][i];
				return [
					{ points: i === 1 ? [[inX, cpEnd], [inX, top]] : [[fromX, cpEnd], [fromX, bus], [inX, bus], [inX, top]], step: 2, at: [inX, top - 28] },
					{
						points: i === 1 ? [[outX, top], [outX, cpEnd]] : [[outX, top], [outX, bus + 12], [toX, bus + 12], [toX, cpEnd]],
						step: 4,
						at: [outX, top - 28],
						dashed: true,
					},
					{ points: [[railX, coll], [railX, lb + 25], [xs[i] + 34, lb + 25]], step: 3, at: [railX, siteEnd + 22] },
					{ points: [[cx, lb + 50], [cx, app]] },
					{ points: [[cx, app + 66], [cx, s3]], both: true },
				];
			}),
		],
		steps: [
			'Users open one address and sign in once, with local accounts or OIDC single sign-on.',
			"The control plane checks the user's grant on every request, then proxies the query to the Site over HTTPS.",
			'Collectors send to the Site in their own region with that Site\'s API keys. Ingest does not pass through the control plane.',
			'Each Site fetches signing keys, and every five minutes the shared notification channels, from the control plane.',
		],
	};
})();
