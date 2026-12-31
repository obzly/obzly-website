---
title: Collect AWS logs and metrics
description: Send CloudWatch, CloudTrail, ALB, WAF, S3 access logs, S3 files and Firehose streams to Obzly with a generated collector config and the exact IAM policies.
---

<!-- Source: obzly/frontend/src/features/projects/ui/dataSources/aws*.ts, obzly/docs/releases/v1.3.2.md, obzly/docs/releases/v1.3.3.md -->

Obzly generates an OpenTelemetry Collector config for each of seven AWS sources, with the IAM policy it
needs. You run the collector, in AWS or anywhere else, and it sends to your project over OTLP/HTTP.

| Source | Reads | How it gets there |
| --- | --- | --- |
| [AWS CloudWatch](#cloudwatch) | Log groups and metrics | The collector polls the CloudWatch APIs |
| [AWS CloudTrail](#cloudtrail) | API calls and sign-ins | S3 (default) or CloudWatch Logs |
| [AWS Application Load Balancer](#application-load-balancer) | Access logs | S3 |
| [AWS WAF](#waf) | Allowed and blocked requests | CloudWatch Logs (default) or S3 |
| [AWS S3 access logs](#s3-access-logs) | Requests to your buckets | S3 |
| [AWS S3 files](#s3-files) | Any text or JSON log files | S3 |
| [Amazon Data Firehose](#firehose) | A delivery stream | Firehose pushes to the collector |

To see AWS resources, cost or security posture instead, use a
[cloud connection](/docs/how-to/cloud-connections/).

## Before you start

- An Obzly project where you are Owner or Admin, since generating a config creates an API key.
- A machine with Docker that can reach Obzly over HTTPS and, except for Firehose, the AWS APIs.
- AWS credentials for the collector. An IAM role on EC2, ECS or EKS is better than access keys.
- Permission in AWS to create the policy and, for S3 sources, an SQS queue and a bucket notification.

## Generate the config

These steps are the same for every source.

1. Open **Project Settings → Data sources** and pick the source.
2. Leave **API key** empty to create a key for this collector.
3. Check **Obzly endpoint**. It must be an address the collector can reach. On a
   [control plane](/docs/deploy/multi-site/), it's the Site's address.
4. Fill in the source's fields and click **Generate config**. Your authenticator code is asked for when a
   key is created.
5. Save the files next to each other: `otel-collector-config.yaml`, `docker-compose.yml`,
   `iam-policy.json` and, for S3 sources, `sqs-queue-policy.json`.
6. Attach `iam-policy.json` to the role or user the collector runs as.
7. Start it:

   ```bash
   docker compose up -d
   ```

:::caution[The files contain a secret]
The API key is in `docker-compose.yml` and is shown once. Keep the file out of git.
:::

Two things to get right:

- **On EC2 with an instance role**, set the instance metadata hop limit to 2. With the default of 1, a
  container can't read the role's credentials.
- **Keep the collector version** in the generated file (`0.166.0`). Some of the settings don't exist in
  older versions, which refuse to start.

## Set up an S3 source

ALB, S3 access logs, S3 files and, by default, CloudTrail are read from a bucket. AWS tells an SQS queue
about each new file, and the collector reads the queue. The bucket itself is never listed.

1. Create a **standard** SQS queue, only for this source. Give it a dead-letter queue, so a file that can't
   be read isn't retried forever.
2. Generate the config with the **S3 bucket**, the **Folder in the bucket** and the **SQS queue URL**.
3. Set the queue's access policy to `sqs-queue-policy.json`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "BucketNotifications",
         "Effect": "Allow",
         "Principal": { "Service": "s3.amazonaws.com" },
         "Action": "sqs:SendMessage",
         "Resource": "arn:aws:sqs:us-east-1:111122223333:obzly-logs",
         "Condition": {
           "ArnLike": { "aws:SourceArn": "arn:aws:s3:::harborline-logs" }
         }
       }
     ]
   }
   ```

4. In the bucket, open **Properties → Event notifications** and add one for **All object create events**,
   with your folder as the prefix, that goes to the queue.
5. Attach `iam-policy.json` to the collector's role. For a bucket `harborline-logs` and the folder `web/`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "ReadLogFiles",
         "Effect": "Allow",
         "Action": "s3:GetObject",
         "Resource": "arn:aws:s3:::harborline-logs/web/*"
       },
       {
         "Sid": "ReadQueue",
         "Effect": "Allow",
         "Action": [
           "sqs:ReceiveMessage",
           "sqs:DeleteMessage",
           "sqs:ChangeMessageVisibility"
         ],
         "Resource": "arn:aws:sqs:us-east-1:111122223333:obzly-logs"
       }
     ]
   }
   ```

   If the bucket or the queue is encrypted with your own KMS key, add `kms:Decrypt` on that key yourself.

Only files that arrive after the notification is set up are read.

## CloudWatch

| Field | Notes |
| --- | --- |
| **Log groups** | Comma-separated. A name ending in `*` is a prefix, up to 200 groups each. Default `/aws/lambda/*` |
| **KMS key ARN (optional)** | For log groups encrypted with your own key. A full key ARN, not an alias |
| **Metric namespaces** | For example `AWS/ApplicationELB, AWS/RDS`. Empty reads no metrics |
| **Most metrics per namespace** | Default 100. AWS charges for each metric read |

The policy for `/aws/lambda/*` and a metric namespace:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadLogGroups",
      "Effect": "Allow",
      "Action": "logs:FilterLogEvents",
      "Resource": ["arn:aws:logs:us-east-1:*:log-group:/aws/lambda/*"]
    },
    {
      "Sid": "FindLogGroups",
      "Effect": "Allow",
      "Action": "logs:DescribeLogGroups",
      "Resource": "*"
    },
    {
      "Sid": "ReadMetrics",
      "Effect": "Allow",
      "Action": ["cloudwatch:ListMetrics", "cloudwatch:GetMetricData"],
      "Resource": "*"
    }
  ]
}
```

`FindLogGroups` is there only when a name ends in `*`, and `ReadMetrics` only with a metric namespace. With
a KMS key ARN, the policy also allows `kms:Decrypt` on that key, through CloudWatch Logs only.

What to expect:

- The service name is the log group without AWS's prefix: `/aws/lambda/orders` becomes `orders`.
- Logs are polled every minute and read 2 minutes behind, because some reach CloudWatch late.
- Metrics are read every 5 minutes, 10 minutes behind. `CPUUtilization` in `AWS/RDS` becomes
  `AWS_RDS_CPUUtilization`, with a label for each dimension and for the statistic (average, maximum, sum).

:::caution[Run one copy]
Two collectors reading the same log groups send everything twice. The collector keeps its position in a
Docker volume. The first start reads the last 24 hours, and stopping it for longer than 24 hours loses the
logs in between.
:::

For a high log volume, a Firehose stream or an S3 export avoids polling.

## CloudTrail

Under **Read the logs from**, keep **S3** if your trail already writes to a bucket, and follow
[Set up an S3 source](#set-up-an-s3-source). Pick **CloudWatch Logs** if the trail goes to a log group.

Events arrive several minutes after they happen, because CloudTrail delivers them late. Failed calls and
failed sign-ins are stored at level `warn`. Useful searches:

```text
eventName=ConsoleLogin
errorCode=AccessDenied
```

## Application Load Balancer

1. In the load balancer's **Attributes**, turn on **Access logs** and pick a bucket in the same region.
2. Follow [Set up an S3 source](#set-up-an-s3-source).

AWS writes a file every 5 minutes, so requests show up about that much later. A `4xx` is stored at level
`warn` and a `5xx` at `error`. The logs also feed [Web analytics](/docs/how-to/web-analytics/), where each
load balancer is its own source unless you set a **Source name**.

## WAF

1. In the web ACL's logging settings, send logs to a CloudWatch log group. Its name must start with
   `aws-waf-logs-`. For a web ACL on CloudFront, the log group is in `us-east-1`.
2. In the same settings, redact the `cookie` and `authorization` headers. A logging filter that keeps only
   blocked and counted requests cuts the volume a lot. From v1.3.11 the generated config also replaces
   the values of the `authorization`, `cookie`, `x-api-key`, `x-obzly-key` and `proxy-authorization`
   headers with `REDACTED`.
3. Generate the config with that **Log group**, and attach the policy:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "ReadLogGroups",
         "Effect": "Allow",
         "Action": "logs:FilterLogEvents",
         "Resource": [
           "arn:aws:logs:us-east-1:*:log-group:aws-waf-logs-harborline",
           "arn:aws:logs:us-east-1:*:log-group:aws-waf-logs-harborline:*"
         ]
       }
     ]
   }
   ```

4. Create the **AWS WAF** dashboard from **Dashboards → Dashboard Presets**. From v1.3.11 it asks which
   service holds the WAF logs and has a dropdown for the web ACL. When several accounts or regions send
   to one project, give each its own **Service name**.

If this WAF protects Obzly itself, see [AWS WAF rules for
Obzly](/docs/best-practices/web-application-firewall/#aws-waf).

Blocked and challenged requests are stored at level `warn`. Search for them with `action=BLOCK`. If your WAF
logs go to a bucket, pick **S3** under **Read the logs from**.

## S3 access logs

1. In the **Properties** of each bucket you want to see, turn on **Server access logging**, with a separate
   bucket in the same region as the target.
2. Follow [Set up an S3 source](#set-up-an-s3-source) for the target bucket.

AWS delivers these logs up to a few hours late and may miss some. For a complete record of changes, use
[CloudTrail](#cloudtrail). Signatures in presigned URLs are removed before sending.

## S3 files

Use this for logs that another tool already writes to a bucket. Follow
[Set up an S3 source](#set-up-an-s3-source), and pick **What's in the files**:

- **One log per line (text or JSON)**
- **JSON objects, not one per line**
- **A JSON array of logs**
- **CloudWatch Logs, sent there by Firehose**. Leave Firehose's own compression and decompression off.

Files ending in `.gz` or `.zst` are decompressed. Parquet, ORC and Avro aren't supported. Every new file in
the folder is read, so keep other files out of it or set a suffix on the event notification.

## Firehose

Here AWS pushes to the collector, so the collector needs a public HTTPS address, and no IAM policy.

1. Point a DNS name, such as `firehose.harborline.example`, at the machine that runs the collector.
2. Generate the config with that **Public host name of the collector**. Under **HTTPS**, choose **Included**
   to run Caddy with a Let's Encrypt certificate, or **My own load balancer or proxy**.
3. With Caddy, open ports 80 and 443. Behind your own proxy, forward to port 4433 of the collector.
4. Run `docker compose up -d`.
5. In Amazon Data Firehose, create a stream with the destination **HTTP endpoint**. The URL is
   `https://firehose.harborline.example`, and the access key is the `OBZLY_API_KEY` value from
   `docker-compose.yml`.
6. Firehose asks for a backup bucket. Keep **Failed data only**.

For CloudWatch Logs, pick **CloudWatch Logs (subscription filter)** under **What the stream carries**, add a
subscription filter from the log group to the stream, and leave **Decompress source records** off.

If you can't offer a public address, let Firehose write to S3 and use [S3 files](#s3-files).

## Check it worked

1. Read the collector's log. Denied AWS calls and refused exports show up there:

   ```bash
   docker compose logs -f
   ```

2. In Obzly, open **Project Settings → Data sources**. The source appears as **Sending** on the **Ingestion
   status** card.
3. Search the project's logs for everything from AWS sources with `cloud_provider=aws`, or for one source with
   `obzly_data_source:aws-`.

If the logs are JSON, turn on **Parse JSON messages into fields** under **Project Settings → Log parsing** to
filter on their keys.

| Problem | Cause |
| --- | --- |
| `AccessDenied` on `FilterLogEvents` | The policy is missing, or names another region or log group |
| `KMS` errors | The log group, bucket or queue uses your own key. Add its ARN and update the policy |
| No credentials found on EC2 | The metadata hop limit is still 1 |
| S3 source is silent | The notification has another prefix, or no file has arrived since it was added. Check the queue's message count |

## Related

- [Data sources](/docs/reference/data-sources/): every source Obzly can generate a config for.
- [Troubleshoot missing data](/docs/how-to/troubleshoot-missing-data/)
- [Obzly on AWS with EKS](/docs/architectures/aws-eks/) and [what it costs](/docs/cost/aws/)
