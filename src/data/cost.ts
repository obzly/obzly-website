// What it costs to run Obzly on AWS, Azure and Google Cloud.
//
// Sizes come from "Sizing for your volume" in getting-started/requirements.md (Recommended table).
// Every price is the vendor's public list price in US dollars, read on CHECKED from the page or
// API in `source`. Quantities are inputs; every monthly figure and total is computed here, never
// typed. To refresh: re-read each price, update CHECKED, and run the build.

export const CHECKED = '22 December 2026';
export const HOURS = 730;
/** Average month, so that days and hours agree: 730 h / 24 h. */
export const DAYS = HOURS / 24;
/** Raw telemetry to stored Parquet, from requirements.md. */
export const COMPRESSION = 8;

export type CloudId = 'aws' | 'azure' | 'gcp';
export type SizeId = 'starter' | 'ha' | 'large';
/** How the Kubernetes nodes (or the Starter VM) are bought. */
export type Purchase = 'on-demand' | 'spot' | 'commitment';
export type Arch = 'x86' | 'arm64';

export interface Options {
	arch?: Arch;
	purchase?: Purchase;
	retentionDays?: number;
	/** `bucket`: the cloud's own object storage. `self`: an S3-compatible store you run. Default: `nativeStore`. */
	store?: 'bucket' | 'self';
}

export interface Price {
	/** What is billed, as the vendor names it. */
	sku: string;
	usd: number;
	/** What one `usd` buys. */
	unit: string;
	/** Charged per hour: a month is 730 of them. */
	hourly?: boolean;
	source: string;
}

export interface LineItem {
	/** What it is for. */
	resource: string;
	/** The vendor's service. */
	service: string;
	/** Size or class. */
	size: string;
	quantity: number;
	/** What `quantity` counts. */
	counted: string;
	unitPrice: number;
	unit: string;
	hourly: boolean;
	monthly: number;
	source: string;
}

interface Size {
	id: SizeId;
	name: string;
	gbPerDay: number;
	volume: string;
	shape: string;
	/** Object-storage write and read requests a month, in millions. See the overview page. */
	writes: number;
	reads: number;
	/** People reading the UI and API over the internet, GB a month. */
	egressGb: number;
	/** vCPU of the managed Postgres primary; memory is 4 GiB per vCPU. */
	pgVcpu: 0 | 2 | 4;
}

export const SIZES: Record<SizeId, Size> = {
	starter: {
		id: 'starter', name: 'Starter', gbPerDay: 5, volume: '5 GB/day',
		shape: 'One container on one VM, with Postgres and Valkey beside it',
		writes: 0, reads: 0, egressGb: 10, pgVcpu: 0,
	},
	ha: {
		id: 'ha', name: 'HA Site', gbPerDay: 100, volume: '100 GB/day',
		shape: 'Managed Kubernetes in three zones, managed Postgres in two, object storage',
		writes: 0.4, reads: 3, egressGb: 50, pgVcpu: 2,
	},
	large: {
		id: 'large', name: 'Large Site', gbPerDay: 1000, volume: '1 TB/day',
		shape: 'The same, with bigger nodes and a managed Valkey or Redis',
		writes: 2.5, reads: 30, egressGb: 100, pgVcpu: 4,
	},
};
export const SIZE_IDS: SizeId[] = ['starter', 'ha', 'large'];

/** Each stored byte is written once and rewritten about twice by compaction (the capacity model). */
export const WRITES_PER_BYTE = 3;
/** Object versioning with a noncurrent-version expiry, as operations/backup-restore.md advises. */
export const VERSION_DAYS = 14;
/** GB of replaced and deleted objects the bucket still holds, once retention has filled up. */
export const oldVersionsGb = (size: SizeId) => (SIZES[size].gbPerDay / COMPRESSION) * WRITES_PER_BYTE * VERSION_DAYS;

/** Raw GB ingested in a month. */
export const rawPerMonth = (size: SizeId) => SIZES[size].gbPerDay * DAYS;
/** GB held in storage once retention has filled up. */
export const storedGb = (size: SizeId, days: number) => (SIZES[size].gbPerDay * days) / COMPRESSION;

/**
 * How many times each raw byte crosses a zone inside a three-zone Site, on average:
 * api to the broker that leads the stream (4/3), that broker to its two replicas (2), and
 * broker to worker (4/3). A client is connected to any of three brokers, which is in another
 * zone 2 times in 3, and that broker is not the one it needs 2 times in 3: 2/3 + 2/3.
 */
export const ZONE_CROSSINGS = 4 / 3 + 2 + 4 / 3;
export const crossZoneGb = (size: SizeId) => rawPerMonth(size) * ZONE_CROSSINGS;

/** Machine sizes: 1 vCPU to 4 GiB. */
type Machine = 2 | 4 | 8 | 16;
interface Pool {
	machine: Machine;
	count: number;
	spot?: boolean;
	runs: string;
}

/** One pool in three zones, with room for system pods. */
export const POOLS: Record<SizeId, Pool[]> = {
	starter: [{ machine: 2, count: 1, runs: 'everything' }],
	ha: [{ machine: 8, count: 3, runs: 'all pods' }],
	large: [{ machine: 16, count: 3, runs: 'all pods' }],
};

/** Brokers and a third or more of `api` on demand; the rest of `api`, `worker` and `querier` on Spot. */
export const SPOT_POOLS: Record<Exclude<SizeId, 'starter'>, Pool[]> = {
	ha: [
		{ machine: 8, count: 1, runs: '1 api, 1 broker' },
		{ machine: 2, count: 2, runs: '1 broker each' },
		{ machine: 8, count: 1, spot: true, runs: '1 api, 1 worker' },
	],
	large: [
		{ machine: 8, count: 2, runs: '1 api, 1 broker each' },
		{ machine: 4, count: 1, runs: '1 broker' },
		{ machine: 16, count: 2, spot: true, runs: '2 api, 1 worker, 2 querier' },
	],
};

/** Node disk: images, logs and the pods' emptyDir caches, in GiB. */
const NODE_DISK: Record<Machine, 50 | 100 | 200> = { 2: 50, 4: 50, 8: 100, 16: 200 };
/** Starter disk: 20 GB for the system and services, plus the stored data, rounded up to 50. */
const starterDisk = (days: number) => Math.ceil((20 + storedGb('starter', days)) / 50) * 50;
/**
 * An S3-compatible store run in the cluster, for clouds whose object storage Obzly has no driver for
 * (v1.3.5 compiles in S3 only). Three nodes, one per zone, two data disks each: four of the six disks
 * hold data and two hold parity, so one zone can fail. Disks are sized to run 80% full.
 */
export const STORE_MACHINE = { ha: 2, large: 4 } as const;
export const STORE_RAW = 6 / 4;
export const STORE_FILL = 0.8;
export const storeDiskGib = (size: SizeId, days: number) =>
	Math.ceil(((storedGb(size, days) + oldVersionsGb(size)) * STORE_RAW) / STORE_FILL / 100) * 100;
/** To the store's node, in another zone 2 times in 3; then two thirds of data plus parity go to the other nodes. */
export const STORE_CROSSINGS = 2 / 3 + STORE_RAW * (2 / 3);
export const storeCrossZoneGb = (size: SizeId) => (rawPerMonth(size) / COMPRESSION) * WRITES_PER_BYTE * STORE_CROSSINGS;
const BROKER_GIB = 50;
const PG_STORAGE_GIB = 100;
const NAT_GB = 20;

/* ---------- Prices ---------- */

interface NodePrice {
	name: string;
	onDemand: number;
	/** Spot moves; this is the price on CHECKED. */
	spot?: number;
	/** One year, nothing paid upfront. Read for the x86 nodes only. */
	oneYear?: number;
}

const AWS_FILE = (offer: string) => `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/${offer}/current/us-east-1/index.json`;
const AWS = {
	ec2: AWS_FILE('AmazonEC2'),
	spot: 'https://aws.amazon.com/ec2/spot/pricing/',
	savings: 'https://aws.amazon.com/savingsplans/compute-pricing/',
	eks: AWS_FILE('AmazonEKS'),
	rds: AWS_FILE('AmazonRDS'),
	cache: AWS_FILE('AmazonElastiCache'),
	s3: AWS_FILE('AmazonS3'),
	elb: AWS_FILE('AWSELB'),
	vpc: AWS_FILE('AmazonVPC'),
	transfer: AWS_FILE('AWSDataTransfer'),
};

/** The Azure Retail Prices API, filtered to one service in East US. */
const azureApi = (service: string, extra = '', region = 'eastus') =>
	`https://prices.azure.com/api/retail/prices?$filter=${encodeURIComponent(`armRegionName eq '${region}' and serviceName eq '${service}'${extra}`)}`;
const AZURE = {
	vm: azureApi('Virtual Machines', " and (productName eq 'Virtual Machines Dsv6 Series' or productName eq 'Virtual Machines Dpsv6 Series')"),
	aks: azureApi('Azure Kubernetes Service'),
	disk: azureApi('Storage', " and productName eq 'Premium SSD Managed Disks'"),
	disk2: azureApi('Storage', " and productName eq 'Azure Premium SSD v2'"),
	blob: azureApi('Storage', " and productName eq 'General Block Blob v2' and skuName eq 'Hot ZRS'"),
	blobCool: azureApi('Storage', " and productName eq 'General Block Blob v2' and skuName eq 'Cool ZRS'"),
	pg: azureApi('Azure Database for PostgreSQL', " and contains(productName,'General Purpose Ddsv5')"),
	pgDisk: azureApi('Azure Database for PostgreSQL', " and contains(productName,'Flex Server Storage')"),
	redis: azureApi('Redis Cache', " and skuName eq 'B5'"),
	lb: azureApi('Load Balancer', " and skuName eq 'Standard'", 'Global'),
	nat: azureApi('NAT Gateway', '', 'Global'),
	ip: azureApi('Virtual Network', " and productName eq 'IP Addresses'"),
	bandwidth: 'https://azure.microsoft.com/en-us/pricing/details/bandwidth/',
	zones: 'https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview#inter-zone-networking',
};

const GCP = {
	vm: 'https://cloud.google.com/products/compute/pricing/general-purpose',
	spot: 'https://cloud.google.com/spot-vms/pricing',
	gke: 'https://cloud.google.com/kubernetes-engine/pricing',
	disk: 'https://cloud.google.com/compute/disks-image-pricing',
	gcs: 'https://cloud.google.com/storage/pricing',
	sql: 'https://cloud.google.com/sql/pricing',
	valkey: 'https://cloud.google.com/memorystore/valkey/pricing',
	lb: 'https://cloud.google.com/load-balancing/pricing',
	nat: 'https://cloud.google.com/nat/pricing',
	vpc: 'https://cloud.google.com/vpc/network-pricing',
};

interface Cloud {
	id: CloudId;
	name: string;
	region: string;
	kubernetes: string;
	x86: string;
	arm64: string;
	commitment: string;
	vmService: string;
	nodeSources: Record<Purchase, string>;
	nodes: Record<Arch, Record<Machine, NodePrice>>;
	calculator: string;
	/** Whether Obzly can write to this cloud's own object storage. When a driver ships, set it to true. */
	nativeStore: boolean;
	prices: Record<string, Price>;
}

export const CLOUDS: Record<CloudId, Cloud> = {
	aws: {
		id: 'aws', name: 'AWS', region: 'US East (N. Virginia), us-east-1', kubernetes: 'Amazon EKS',
		x86: 'm7i', arm64: 'm7g (Graviton)', commitment: '1-year Compute Savings Plan, no upfront',
		vmService: 'Amazon EC2',
		nodeSources: { 'on-demand': AWS.ec2, spot: AWS.spot, commitment: AWS.savings },
		nodes: {
			x86: {
				2: { name: 'm7i.large', onDemand: 0.1008, oneYear: 0.07406 },
				4: { name: 'm7i.xlarge', onDemand: 0.2016 },
				8: { name: 'm7i.2xlarge', onDemand: 0.4032, spot: 0.1721, oneYear: 0.29622 },
				16: { name: 'm7i.4xlarge', onDemand: 0.8064, spot: 0.3599, oneYear: 0.59245 },
			},
			arm64: {
				2: { name: 'm7g.large', onDemand: 0.0816 },
				4: { name: 'm7g.xlarge', onDemand: 0.1632 },
				8: { name: 'm7g.2xlarge', onDemand: 0.3264, spot: 0.1486 },
				16: { name: 'm7g.4xlarge', onDemand: 0.6528, spot: 0.2952 },
			},
		},
		calculator: 'https://calculator.aws/',
		nativeStore: true,
		prices: {
			cluster: { sku: 'EKS cluster, standard support', usd: 0.1, unit: 'cluster-hour', hourly: true, source: AWS.eks },
			disk: { sku: 'EBS gp3 storage', usd: 0.08, unit: 'GB-month', source: AWS.ec2 },
			pg2: { sku: 'RDS for PostgreSQL db.m7g.large, Multi-AZ', usd: 0.337, unit: 'instance-hour', hourly: true, source: AWS.rds },
			pg4: { sku: 'RDS for PostgreSQL db.m7g.xlarge, Multi-AZ', usd: 0.674, unit: 'instance-hour', hourly: true, source: AWS.rds },
			pgDisk: { sku: 'RDS gp3 storage, Multi-AZ', usd: 0.23, unit: 'GB-month', source: AWS.rds },
			cache: { sku: 'ElastiCache for Valkey cache.m7g.large', usd: 0.1264, unit: 'node-hour', hourly: true, source: AWS.cache },
			store: { sku: 'S3 Standard, first 50 TB', usd: 0.023, unit: 'GB-month', source: AWS.s3 },
			cold: { sku: 'S3 Standard-IA', usd: 0.0125, unit: 'GB-month', source: AWS.s3 },
			writes: { sku: 'S3 PUT, COPY, POST, LIST', usd: 5, unit: 'million requests', source: AWS.s3 },
			reads: { sku: 'S3 GET', usd: 0.4, unit: 'million requests', source: AWS.s3 },
			lb: { sku: 'Application Load Balancer', usd: 0.0225, unit: 'hour', hourly: true, source: AWS.elb },
			lbData: { sku: 'ALB capacity unit (LCU)', usd: 0.008, unit: 'LCU-hour', source: AWS.elb },
			ip: { sku: 'Public IPv4 address in use', usd: 0.005, unit: 'address-hour', hourly: true, source: AWS.vpc },
			nat: { sku: 'NAT gateway', usd: 0.045, unit: 'gateway-hour', hourly: true, source: AWS.ec2 },
			natData: { sku: 'NAT gateway data processing', usd: 0.045, unit: 'GB', source: AWS.ec2 },
			zone: { sku: 'Data transfer between zones, $0.01 out plus $0.01 in', usd: 0.02, unit: 'GB', source: AWS.transfer },
			egress: { sku: 'Data transfer out to the internet, first 100 GB', usd: 0, unit: 'GB', source: 'https://aws.amazon.com/ec2/pricing/on-demand/' },
		},
	},
	azure: {
		id: 'azure', name: 'Azure', region: 'East US', kubernetes: 'Azure Kubernetes Service (AKS)',
		x86: 'Dsv6', arm64: 'Dpsv6 (Cobalt)', commitment: '1-year reserved VM instances',
		vmService: 'Virtual Machines',
		nodeSources: { 'on-demand': AZURE.vm, spot: AZURE.vm, commitment: AZURE.vm },
		nodes: {
			x86: {
				// Reservations are listed for the whole year: 547, 1095, 2190 and 4380 dollars.
				2: { name: 'D2s v6', onDemand: 0.101, oneYear: 547 / (12 * HOURS) },
				4: { name: 'D4s v6', onDemand: 0.202, oneYear: 1095 / (12 * HOURS) },
				8: { name: 'D8s v6', onDemand: 0.403, spot: 0.084993, oneYear: 2190 / (12 * HOURS) },
				16: { name: 'D16s v6', onDemand: 0.806, spot: 0.169985, oneYear: 4380 / (12 * HOURS) },
			},
			arm64: {
				2: { name: 'D2ps v6', onDemand: 0.0702 },
				4: { name: 'D4ps v6', onDemand: 0.14 },
				8: { name: 'D8ps v6', onDemand: 0.281, spot: 0.110405 },
				16: { name: 'D16ps v6', onDemand: 0.562, spot: 0.22081 },
			},
		},
		calculator: 'https://azure.microsoft.com/en-us/pricing/calculator/',
		nativeStore: false,
		prices: {
			cluster: { sku: 'AKS Standard tier, uptime SLA', usd: 0.1, unit: 'cluster-hour', hourly: true, source: AZURE.aks },
			disk50: { sku: 'Premium SSD P6 LRS, 64 GiB', usd: 10.207, unit: 'disk-month', source: AZURE.disk },
			disk100: { sku: 'Premium SSD P10 LRS, 128 GiB', usd: 19.71, unit: 'disk-month', source: AZURE.disk },
			disk200: { sku: 'Premium SSD P15 LRS, 256 GiB', usd: 38.012142, unit: 'disk-month', source: AZURE.disk },
			broker: { sku: 'Premium SSD v2 capacity', usd: 0.00011, unit: 'GiB-hour', hourly: true, source: AZURE.disk2 },
			pg2: { sku: 'PostgreSQL flexible server D2ds v5', usd: 0.178, unit: 'server-hour', hourly: true, source: AZURE.pg },
			pg4: { sku: 'PostgreSQL flexible server D4ds v5', usd: 0.356, unit: 'server-hour', hourly: true, source: AZURE.pg },
			pgDisk: { sku: 'PostgreSQL flexible server storage', usd: 0.115, unit: 'GiB-month', source: AZURE.pgDisk },
			cache: { sku: 'Azure Managed Redis, Balanced B5', usd: 0.156, unit: 'node-hour', hourly: true, source: AZURE.redis },
			store: { sku: 'Blob Storage, hot, ZRS, first 50 TB', usd: 0.026, unit: 'GB-month', source: AZURE.blob },
			cold: { sku: 'Blob Storage, cool, ZRS', usd: 0.019, unit: 'GB-month', source: AZURE.blobCool },
			writes: { sku: 'Blob write operations, hot, ZRS', usd: 6.25, unit: 'million requests', source: AZURE.blob },
			reads: { sku: 'Blob read operations, hot, ZRS', usd: 0.4, unit: 'million requests', source: AZURE.blob },
			lb: { sku: 'Standard Load Balancer, first 5 rules', usd: 0.025, unit: 'hour', hourly: true, source: AZURE.lb },
			lbData: { sku: 'Standard Load Balancer data processed', usd: 0.005, unit: 'GB', source: AZURE.lb },
			ip: { sku: 'Standard static public IPv4 address', usd: 0.005, unit: 'address-hour', hourly: true, source: AZURE.ip },
			nat: { sku: 'NAT Gateway, Standard or StandardV2', usd: 0.045, unit: 'gateway-hour', hourly: true, source: AZURE.nat },
			natData: { sku: 'NAT Gateway data processed', usd: 0.045, unit: 'GB', source: AZURE.nat },
			zone: { sku: 'Data transfer between zones: not charged', usd: 0, unit: 'GB', source: AZURE.zones },
			egress: { sku: 'Data transfer out to the internet, first 100 GB', usd: 0, unit: 'GB', source: AZURE.bandwidth },
		},
	},
	gcp: {
		id: 'gcp', name: 'Google Cloud', region: 'Iowa, us-central1', kubernetes: 'Google Kubernetes Engine (GKE)',
		x86: 'N4', arm64: 'N4A (Axion)', commitment: '1-year Compute flexible commitment',
		vmService: 'Compute Engine',
		nodeSources: { 'on-demand': GCP.vm, spot: GCP.spot, commitment: GCP.vm },
		nodes: {
			x86: {
				2: { name: 'n4-standard-2', onDemand: 0.0907, oneYear: 0.065304 },
				4: { name: 'n4-standard-4', onDemand: 0.1814, oneYear: 0.130608 },
				8: { name: 'n4-standard-8', onDemand: 0.3628, spot: 0.217088, oneYear: 0.261216 },
				16: { name: 'n4-standard-16', onDemand: 0.7256, spot: 0.434176, oneYear: 0.522432 },
			},
			arm64: {
				2: { name: 'n4a-standard-2', onDemand: 0.077 },
				4: { name: 'n4a-standard-4', onDemand: 0.154 },
				8: { name: 'n4a-standard-8', onDemand: 0.308, spot: 0.090256 },
				16: { name: 'n4a-standard-16', onDemand: 0.616, spot: 0.180512 },
			},
		},
		calculator: 'https://cloud.google.com/products/calculator',
		nativeStore: false,
		prices: {
			cluster: { sku: 'GKE cluster management fee, regional cluster', usd: 0.1, unit: 'cluster-hour', hourly: true, source: GCP.gke },
			disk: { sku: 'Hyperdisk Balanced space', usd: 0.000109589, unit: 'GiB-hour', hourly: true, source: GCP.disk },
			pgCpu: { sku: 'Cloud SQL Enterprise, HA vCPU', usd: 0.0826, unit: 'vCPU-hour', hourly: true, source: GCP.sql },
			pgMem: { sku: 'Cloud SQL Enterprise, HA memory', usd: 0.014, unit: 'GiB-hour', hourly: true, source: GCP.sql },
			pgDisk: { sku: 'Cloud SQL SSD storage, HA', usd: 0.000465753, unit: 'GiB-hour', hourly: true, source: GCP.sql },
			pgBackup: { sku: 'Cloud SQL backups, used space', usd: 0.000109589, unit: 'GiB-hour', hourly: true, source: GCP.sql },
			cache: { sku: 'Memorystore for Valkey standard-small', usd: 0.1425, unit: 'node-hour', hourly: true, source: GCP.valkey },
			store: { sku: 'Cloud Storage Standard, regional', usd: 0.000027397, unit: 'GiB-hour', hourly: true, source: GCP.gcs },
			cold: { sku: 'Cloud Storage Nearline, regional', usd: 0.000013699, unit: 'GiB-hour', hourly: true, source: GCP.gcs },
			writes: { sku: 'Cloud Storage Class A operations', usd: 5, unit: 'million requests', source: GCP.gcs },
			reads: { sku: 'Cloud Storage Class B operations', usd: 0.4, unit: 'million requests', source: GCP.gcs },
			lb: { sku: 'External Application Load Balancer, first 5 forwarding rules', usd: 0.025, unit: 'hour', hourly: true, source: GCP.lb },
			lbData: { sku: 'Inbound data processed by the load balancer', usd: 0.008, unit: 'GiB', source: GCP.lb },
			ip: { sku: 'External IPv4 address in use, VM or Cloud NAT', usd: 0.005, unit: 'address-hour', hourly: true, source: GCP.vpc },
			nat: { sku: 'Cloud NAT gateway, per VM using it (up to 32)', usd: 0.0014, unit: 'VM-hour', hourly: true, source: GCP.nat },
			natData: { sku: 'Cloud NAT data processed', usd: 0.045, unit: 'GiB', source: GCP.nat },
			zone: { sku: 'Data transfer between zones', usd: 0.01, unit: 'GiB', source: GCP.vpc },
			egress: { sku: 'Premium Tier internet egress, after 1 GiB free', usd: 0.12, unit: 'GiB', source: GCP.vpc },
		},
	},
};
export const CLOUD_IDS: CloudId[] = ['aws', 'azure', 'gcp'];

/* ---------- Bills ---------- */

function nodeRate(node: NodePrice, purchase: Purchase): number {
	const rate = purchase === 'spot' ? node.spot : purchase === 'commitment' ? node.oneYear : node.onDemand;
	if (rate === undefined) throw new Error(`No ${purchase} price recorded for ${node.name}`);
	return rate;
}

/** Every line of one cloud's monthly bill for one size. */
export function bill(cloudId: CloudId, sizeId: SizeId, options: Options = {}): LineItem[] {
	const { arch = 'x86', purchase = 'on-demand', retentionDays = 30 } = options;
	const cloud = CLOUDS[cloudId];
	const size = SIZES[sizeId];
	const starter = sizeId === 'starter';
	const selfStore = !starter && (options.store ? options.store === 'self' : !cloud.nativeStore);
	if (starter && purchase === 'spot') throw new Error('Starter must not run on Spot');
	if (purchase === 'commitment' && arch !== 'x86') throw new Error('Commitment prices are recorded for x86 only');

	const items: LineItem[] = [];
	const line = (resource: string, service: string, sizeText: string, quantity: number, counted: string, price: Price) =>
		items.push({
			resource, service, size: sizeText, quantity, counted,
			unitPrice: price.usd, unit: price.unit, hourly: !!price.hourly,
			monthly: quantity * price.usd * (price.hourly ? HOURS : 1), source: price.source,
		});
	const p = cloud.prices;

	// Machines
	const pools = !starter && purchase === 'spot' ? SPOT_POOLS[sizeId] : POOLS[sizeId];
	for (const pool of pools) {
		const node = cloud.nodes[arch][pool.machine];
		const how: Purchase = pool.spot ? 'spot' : purchase === 'commitment' ? 'commitment' : 'on-demand';
		const suffix = how === 'spot' ? ', Spot' : how === 'commitment' ? ', 1-year commitment' : '';
		line(starter ? 'VM' : `Nodes: ${pool.runs}`, cloud.vmService, `${node.name}, ${pool.machine} vCPU, ${pool.machine * 4} GiB${suffix}`,
			pool.count, pool.count === 1 ? 'VM' : 'VMs',
			{ sku: node.name, usd: nodeRate(node, how), unit: 'VM-hour', hourly: true, source: cloud.nodeSources[how] });
	}
	const nodeCount = pools.reduce((n, pool) => n + pool.count, 0) + (selfStore ? 3 : 0);

	// Disks of the machines
	const disks = new Map<number, number>();
	for (const pool of pools) {
		const gib = starter ? starterDisk(retentionDays) : NODE_DISK[pool.machine];
		disks.set(gib, (disks.get(gib) ?? 0) + pool.count);
	}
	const diskFor = starter ? 'VM disk: system, services and data' : 'Node disks: images and caches';
	for (const [gib, count] of disks) {
		if (cloudId === 'azure') {
			const tier = gib <= 64 ? p.disk50 : gib <= 128 ? p.disk100 : p.disk200;
			if (gib > 256) throw new Error('Add a larger Azure disk tier');
			line(diskFor, 'Managed Disks', tier.sku, count, count === 1 ? 'disk' : 'disks', tier);
		} else {
			line(diskFor, cloudId === 'aws' ? 'Amazon EBS' : 'Hyperdisk', `${p.disk.sku.replace(/ (storage|space)$/, '')}, ${count} × ${gib} GiB`, count * gib, 'GiB', p.disk);
		}
	}

	if (!starter) {
		line('Kubernetes control plane', cloud.kubernetes, p.cluster.sku, 1, 'cluster', p.cluster);

		line('Broker volumes', { aws: 'Amazon EBS', azure: 'Managed Disks', gcp: 'Hyperdisk' }[cloudId],
			`${{ aws: 'gp3', azure: 'Premium SSD v2', gcp: 'Hyperdisk Balanced' }[cloudId]}, 3 × ${BROKER_GIB} GiB`, 3 * BROKER_GIB, 'GiB', p.broker ?? p.disk);

		// Postgres, replicated to a second zone
		const mem = size.pgVcpu * 4;
		if (cloudId === 'aws') {
			line('Postgres, Multi-AZ', 'Amazon RDS', `${size.pgVcpu === 2 ? 'db.m7g.large' : 'db.m7g.xlarge'}, ${size.pgVcpu} vCPU, ${mem} GiB`, 1, 'Multi-AZ instance', size.pgVcpu === 2 ? p.pg2 : p.pg4);
			line('Postgres storage', 'Amazon RDS', 'gp3, Multi-AZ', PG_STORAGE_GIB, 'GB', p.pgDisk);
		} else if (cloudId === 'azure') {
			line('Postgres, zone-redundant', 'Azure Database for PostgreSQL', `${size.pgVcpu === 2 ? 'D2ds v5' : 'D4ds v5'}, ${size.pgVcpu} vCPU, ${mem} GiB, primary and standby`, 2, 'servers', size.pgVcpu === 2 ? p.pg2 : p.pg4);
			line('Postgres storage', 'Azure Database for PostgreSQL', '128 GiB on each server', 2 * 128, 'GiB', p.pgDisk);
		} else {
			line('Postgres, regional: CPU', 'Cloud SQL', `Enterprise edition, ${size.pgVcpu} vCPU, HA price`, size.pgVcpu, 'vCPU', p.pgCpu);
			line('Postgres, regional: memory', 'Cloud SQL', `${mem} GiB, HA price`, mem, 'GiB', p.pgMem);
			line('Postgres storage', 'Cloud SQL', 'SSD, HA price', PG_STORAGE_GIB, 'GiB', p.pgDisk);
			line('Postgres backups', 'Cloud SQL', 'Used backup space', PG_STORAGE_GIB, 'GiB', p.pgBackup);
		}

		if (sizeId === 'large') {
			line('Valkey, with a replica', { aws: 'Amazon ElastiCache', azure: 'Azure Managed Redis', gcp: 'Memorystore for Valkey' }[cloudId],
				{ aws: 'cache.m7g.large, 2 vCPU, 6.38 GiB', azure: 'Balanced B5, 2 vCPU, 6 GB', gcp: 'standard-small, 6.5 GB' }[cloudId], 2, 'nodes', p.cache);
		}

		const keep = retentionDays === 365 ? '1 year' : `${retentionDays} days`;
		if (selfStore) {
			const machine = STORE_MACHINE[sizeId];
			const node = cloud.nodes[arch][machine];
			const how: Purchase = purchase === 'commitment' ? 'commitment' : 'on-demand';
			line('Object store: nodes', cloud.vmService, `${node.name}, ${machine} vCPU, ${machine * 4} GiB, one per zone${how === 'commitment' ? ', 1-year commitment' : ''}`, 3, 'VMs',
				{ sku: node.name, usd: nodeRate(node, how), unit: 'VM-hour', hourly: true, source: cloud.nodeSources[how] });
			if (cloudId === 'azure') line('Object store: system disks', 'Managed Disks', p.disk50.sku, 3, 'disks', p.disk50);
			else line('Object store: system disks', cloudId === 'aws' ? 'Amazon EBS' : 'Hyperdisk', '3 × 50 GiB', 150, 'GiB', p.disk);
			line(`Object store: data disks, ${keep}`, { aws: 'Amazon EBS', azure: 'Managed Disks', gcp: 'Hyperdisk' }[cloudId],
				`${{ aws: 'gp3', azure: 'Premium SSD v2', gcp: 'Hyperdisk Balanced' }[cloudId]}, 6 disks`, storeDiskGib(sizeId, retentionDays), 'GiB', p.broker ?? p.disk);
			line('Traffic between zones: object store', 'Data transfer', `Each stored GB is written ${WRITES_PER_BYTE} times and crosses ${STORE_CROSSINGS.toFixed(2)} times`, storeCrossZoneGb(sizeId), 'GB', p.zone);
		} else {
			const bucket = { aws: 'Amazon S3', azure: 'Blob Storage', gcp: 'Cloud Storage' }[cloudId];
			line(`Telemetry, ${keep}`, bucket, { aws: 'Standard', azure: 'Hot, zone-redundant (ZRS)', gcp: 'Standard, regional' }[cloudId],
				storedGb(sizeId, retentionDays), 'GB', p.store);
			line(`Old object versions, ${VERSION_DAYS} days`, bucket, 'Versioning, for restores', oldVersionsGb(sizeId), 'GB', p.store);
			line('Storage requests: writes', bucket, p.writes.sku, size.writes, 'million', p.writes);
			line('Storage requests: reads', bucket, p.reads.sku, size.reads, 'million', p.reads);
		}

		line('Load balancer', { aws: 'Elastic Load Balancing', azure: 'Load Balancer', gcp: 'Cloud Load Balancing' }[cloudId], p.lb.sku, 1, 'load balancer', p.lb);
		line('Load balancer traffic', { aws: 'Elastic Load Balancing', azure: 'Load Balancer', gcp: 'Cloud Load Balancing' }[cloudId],
			cloudId === 'aws' ? '1 LCU-hour per GB' : 'Telemetry in, uncompressed', rawPerMonth(sizeId), cloudId === 'aws' ? 'LCU-hours' : 'GB', p.lbData);

		line('NAT for outbound calls', { aws: 'Amazon VPC', azure: 'NAT Gateway', gcp: 'Cloud NAT' }[cloudId],
			{ aws: 'One gateway in each zone', azure: 'StandardV2, zone-redundant', gcp: 'Regional gateway' }[cloudId],
			{ aws: 3, azure: 1, gcp: nodeCount }[cloudId], { aws: 'gateways', azure: 'gateway', gcp: 'VMs' }[cloudId], p.nat);
		line('NAT traffic', { aws: 'Amazon VPC', azure: 'NAT Gateway', gcp: 'Cloud NAT' }[cloudId], 'Image pulls and notifications', NAT_GB, 'GB', p.natData);
	}

	const addresses = starter ? 1 : { aws: 6, azure: 2, gcp: 1 }[cloudId];
	line('Public IPv4 addresses', { aws: 'Amazon VPC', azure: 'Virtual Network', gcp: 'VPC' }[cloudId],
		starter ? 'On the VM' : { aws: '3 load balancer, 3 NAT', azure: '1 load balancer, 1 NAT', gcp: '1 NAT; free on the load balancer' }[cloudId],
		addresses, addresses === 1 ? 'address' : 'addresses', p.ip);

	if (!starter) {
		line('Traffic between zones', 'Data transfer', `Each raw GB crosses ${ZONE_CROSSINGS.toFixed(2)} times`, crossZoneGb(sizeId), 'GB', p.zone);
	}
	line('Internet egress', 'Data transfer', 'UI, API and alerts', size.egressGb - (cloudId === 'gcp' ? 1 : 0), 'GB', p.egress);

	return items;
}

export const total = (cloudId: CloudId, sizeId: SizeId, options: Options = {}) =>
	bill(cloudId, sizeId, options).reduce((sum, item) => sum + item.monthly, 0);

/** The line of a bill that holds the telemetry: the bucket, the store's data disks, or the disk of a Starter VM. */
export const storageLine = (cloudId: CloudId, sizeId: SizeId, retentionDays: number) => {
	const items = bill(cloudId, sizeId, { retentionDays });
	const found = items.find((i) => /^(VM disk|Telemetry,|Object store: data)/.test(i.resource));
	if (!found) throw new Error('No storage line');
	return found;
};

/** Sum of the lines whose resource starts with any of `prefixes`. */
export const part = (cloudId: CloudId, sizeId: SizeId, prefixes: string[], options: Options = {}) =>
	bill(cloudId, sizeId, options)
		.filter((i) => prefixes.some((x) => i.resource.startsWith(x)))
		.reduce((sum, i) => sum + i.monthly, 0);

/** Bill groups for the "where the money goes" table; the last one takes everything else. */
export const GROUPS: { name: string; prefixes: string[] }[] = [
	{ name: 'Nodes, their disks, control plane', prefixes: ['Nodes', 'Node disks', 'Kubernetes'] },
	{ name: 'Postgres, and Valkey on Large', prefixes: ['Postgres', 'Valkey'] },
	{ name: 'Traffic between zones', prefixes: ['Traffic between zones'] },
	{ name: 'Object storage', prefixes: ['Telemetry', 'Old object', 'Storage requests', 'Object store'] },
	{ name: 'Broker volumes', prefixes: ['Broker volumes'] },
	{ name: 'Load balancer, NAT, addresses, egress', prefixes: ['Load balancer', 'NAT', 'Public IPv4', 'Internet egress'] },
];

/**
 * What moving data older than `afterDays` to an instantly readable infrequent-access class takes
 * off the monthly bill, before retrieval and transition fees.
 */
export const colderClassSaving = (cloudId: CloudId, sizeId: SizeId, retentionDays: number, afterDays: number) => {
	const price = (x: Price) => x.usd * (x.hourly ? HOURS : 1);
	const { store, cold } = CLOUDS[cloudId].prices;
	return (storedGb(sizeId, retentionDays) - storedGb(sizeId, afterDays)) * (price(store) - price(cold));
};

/** To the nearest dollar below $100, else to the nearest $10. */
export const roundHeadline = (n: number) => (n < 100 ? Math.round(n) : Math.round(n / 10) * 10);

/** Monthly USD per cloud and size: x86, on demand, 30 days' retention, rounded. */
export const HEADLINE = Object.fromEntries(
	CLOUD_IDS.map((c) => [c, Object.fromEntries(SIZE_IDS.map((s) => [s, roundHeadline(total(c, s))]))]),
) as Record<CloudId, Record<SizeId, number>>;

/** The same with 1 year's retention. */
export const HEADLINE_1Y = Object.fromEntries(
	CLOUD_IDS.map((c) => [c, Object.fromEntries(SIZE_IDS.map((s) => [s, roundHeadline(total(c, s, { retentionDays: 365 }))]))]),
) as Record<CloudId, Record<SizeId, number>>;

/* ---------- Datadog list prices, logs only ---------- */

export const DATADOG = {
	source: 'https://www.datadoghq.com/pricing/list/',
	flexSource: 'https://www.datadoghq.com/pricing/?product=log-management',
	/** Billed annually, US site. */
	ingestPerGb: 0.1,
	indexed30dPerMillion: 2.5,
	flexStarterPerMillion: 0.6,
	bytesPerEvent: 1000,
};

export function datadogLogs(sizeId: SizeId) {
	const gb = rawPerMonth(sizeId);
	const millionEvents = (gb * 1e9) / DATADOG.bytesPerEvent / 1e6;
	const ingest = gb * DATADOG.ingestPerGb;
	const indexed = millionEvents * DATADOG.indexed30dPerMillion;
	const flex = millionEvents * DATADOG.flexStarterPerMillion;
	return { gb, millionEvents, ingest, indexed, flex, standardTotal: ingest + indexed, flexTotal: ingest + flex };
}

/* ---------- Formatting ---------- */

const dollars0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const dollars2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Whole dollars. */
export const usd = (n: number) => dollars0.format(n);
/** Dollars and cents. */
export const usdCents = (n: number) => dollars2.format(n);
/** A unit price, with as many decimals as the vendor lists. */
export const usdUnit = (n: number) => (n === 0 ? '$0' : `$${Number(n.toPrecision(6)).toFixed(Math.max(2, (String(Number(n.toPrecision(6))).split('.')[1] ?? '').length))}`);
export const count = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n);
export const percent = (part: number, whole: number) => `${Math.round((100 * part) / whole)}%`;
