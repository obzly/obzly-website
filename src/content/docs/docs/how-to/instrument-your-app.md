---
title: Instrument your app with OpenTelemetry
description: Send traces, metrics and logs from Node.js, Python, Java, Go and .NET to Obzly with OpenTelemetry, over OTLP HTTP or gRPC, with the right endpoint and header.
---

<!-- Source: obzly/frontend/src/features/projects/ui/dataSources/{languageSdkCommon,nodejsSdk,pythonSdk,javaSdk,goSdk,dotnetSdk}DataSource.ts, obzly/backend/internal/features/otlp; opentelemetry.io pages linked below, read 22 December 2026 -->

Obzly takes OpenTelemetry data directly, so your app needs only the standard OpenTelemetry SDK or agent for
its language. There is no Obzly library.

## Before you start

- An [API key](/docs/getting-started/first-project/#api-keys-and-usage-tracking) of the project. Any key can
  send data.
- The address of your Obzly. With a [control plane](/docs/deploy/multi-site/), use the Site's address.

**Project Settings → Data sources → Languages** generates everything on this page with a key filled in, for a
shell, a Dockerfile or a Kubernetes Deployment, and covers more languages.

## 1. Set the environment variables

These are the same for every language:

```bash
export OTEL_SERVICE_NAME="orders"
export OTEL_RESOURCE_ATTRIBUTES="deployment.environment.name=production"
export OTEL_EXPORTER_OTLP_ENDPOINT="https://obzly.harborline.example"
export OTEL_EXPORTER_OTLP_PROTOCOL="http/protobuf"
export OTEL_EXPORTER_OTLP_HEADERS="X-API-Key=YOUR_API_KEY"
export OTEL_TRACES_EXPORTER="otlp"
export OTEL_METRICS_EXPORTER="otlp"
export OTEL_LOGS_EXPORTER="otlp"
```

| | OTLP/HTTP | OTLP/gRPC |
| --- | --- | --- |
| Endpoint | `https://obzly.harborline.example` | `http://obzly.harborline.example:4317` |
| Port | The same as the UI (`4005` unless a proxy is in front) | `4317` |
| Paths | `/v1/traces`, `/v1/metrics`, `/v1/logs` | None |
| Key | Header `X-API-Key` | Metadata `x-api-key` |
| Protocol variable | `http/protobuf` | `grpc` |

- **Use HTTP unless you have a reason not to.** It goes through the same address and TLS as the UI.
- **Don't add `/v1/traces` to `OTEL_EXPORTER_OTLP_ENDPOINT`.** The SDK adds the path. A per-signal variable
  such as `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` is used as it is, so there you write the full path. See the
  [OTLP exporter specification](https://opentelemetry.io/docs/specs/otel/protocol/exporter/).
- **gRPC is plaintext** until the server is given a certificate with `OTLP_GRPC_TLS_CERT_FILE` and
  `OTLP_GRPC_TLS_KEY_FILE`. Then use `https://` in the endpoint. Don't send a key over plaintext gRPC outside
  a private network.
- **`OTEL_SERVICE_NAME` matters most.** It names the service in traces, logs and the service map.

For gRPC, change these three:

```bash
export OTEL_EXPORTER_OTLP_ENDPOINT="http://obzly.harborline.example:4317"
export OTEL_EXPORTER_OTLP_PROTOCOL="grpc"
export OTEL_EXPORTER_OTLP_HEADERS="x-api-key=YOUR_API_KEY"
```

If the app already has a collector next to it, point the endpoint at the collector and leave the key out. The
collector adds its own.

## 2. Add the SDK

Each example sends traces and metrics for common web frameworks, HTTP clients and databases.

### Node.js

```bash
npm install --save @opentelemetry/api @opentelemetry/auto-instrumentations-node
export NODE_OPTIONS="--require @opentelemetry/auto-instrumentations-node/register"
node app.js
```

No code changes. Log support is still in development, so check it before relying on it. See
[JavaScript zero-code instrumentation](https://opentelemetry.io/docs/zero-code/js/).

### Python

```bash
pip install opentelemetry-distro opentelemetry-exporter-otlp
opentelemetry-bootstrap -a install
opentelemetry-instrument python myapp.py
```

Run `opentelemetry-bootstrap` after your app's own dependencies are installed: it adds the instrumentation
for the libraries it finds. For logs, also set `OTEL_PYTHON_LOGGING_AUTO_INSTRUMENTATION_ENABLED=true` on
OpenTelemetry Python before 1.40.0. Log support is still in development. See
[Python zero-code instrumentation](https://opentelemetry.io/docs/zero-code/python/).

### Java

```bash
curl -fsSL -o opentelemetry-javaagent.jar \
  https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/latest/download/opentelemetry-javaagent.jar
java -javaagent:./opentelemetry-javaagent.jar -jar myapp.jar
```

The agent covers traces, metrics and logs with no code changes. If you can't change the command, set
`JAVA_TOOL_OPTIONS="-javaagent:/path/to/opentelemetry-javaagent.jar"`. See
[Java agent](https://opentelemetry.io/docs/zero-code/java/agent/getting-started/).

### Go

```bash
go get go.opentelemetry.io/otel \
  go.opentelemetry.io/otel/sdk \
  go.opentelemetry.io/otel/sdk/metric \
  go.opentelemetry.io/contrib/exporters/autoexport \
  go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp
```

`otel.go` sets up the SDK. `autoexport` reads the environment variables from step 1:

```go
package main

import (
	"context"
	"errors"

	"go.opentelemetry.io/contrib/exporters/autoexport"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/propagation"
	sdkmetric "go.opentelemetry.io/otel/sdk/metric"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
)

func setupOTelSDK(ctx context.Context) (func(context.Context) error, error) {
	var shutdownFuncs []func(context.Context) error
	shutdown := func(ctx context.Context) error {
		var err error
		for _, fn := range shutdownFuncs {
			err = errors.Join(err, fn(ctx))
		}
		shutdownFuncs = nil
		return err
	}

	otel.SetTextMapPropagator(propagation.NewCompositeTextMapPropagator(
		propagation.TraceContext{},
		propagation.Baggage{},
	))

	spanExporter, err := autoexport.NewSpanExporter(ctx)
	if err != nil {
		return nil, errors.Join(err, shutdown(ctx))
	}
	tracerProvider := sdktrace.NewTracerProvider(sdktrace.WithBatcher(spanExporter))
	shutdownFuncs = append(shutdownFuncs, tracerProvider.Shutdown)
	otel.SetTracerProvider(tracerProvider)

	metricReader, err := autoexport.NewMetricReader(ctx)
	if err != nil {
		return nil, errors.Join(err, shutdown(ctx))
	}
	meterProvider := sdkmetric.NewMeterProvider(sdkmetric.WithReader(metricReader))
	shutdownFuncs = append(shutdownFuncs, meterProvider.Shutdown)
	otel.SetMeterProvider(meterProvider)

	return shutdown, nil
}
```

Call it first in `main`, and wrap your handler:

```go
package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"

	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()

	shutdown, err := setupOTelSDK(ctx)
	if err != nil {
		log.Fatal(err)
	}
	// Sends what is still buffered before the program ends.
	defer shutdown(context.Background())

	mux := http.NewServeMux()
	mux.HandleFunc("GET /orders", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("ok\n"))
	})

	server := &http.Server{Addr: ":8080", Handler: otelhttp.NewHandler(mux, "http.server")}
	go func() {
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Print(err)
			stop()
		}
	}()
	<-ctx.Done()
	server.Shutdown(context.Background())
}
```

See [Go getting started](https://opentelemetry.io/docs/languages/go/getting-started/), which also shows logs.

### .NET

```bash
dotnet add package OpenTelemetry.Extensions.Hosting
dotnet add package OpenTelemetry.Exporter.OpenTelemetryProtocol
dotnet add package OpenTelemetry.Instrumentation.AspNetCore
dotnet add package OpenTelemetry.Instrumentation.Http
```

In `Program.cs` of an ASP.NET Core app:

```csharp
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenTelemetry()
    .WithTracing(tracing => tracing
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddOtlpExporter())
    .WithMetrics(metrics => metrics
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddOtlpExporter());

builder.Logging.AddOpenTelemetry(logging => logging.AddOtlpExporter());

var app = builder.Build();
```

Keep `OTEL_EXPORTER_OTLP_PROTOCOL` set: the .NET exporter defaults to gRPC. Leave the endpoint in the
environment too. An `Endpoint` set in code is used as it is, without `/v1/traces`. See
[.NET exporters](https://opentelemetry.io/docs/languages/dotnet/exporters/).

## 3. Link logs to traces

A log opens its trace when the log record carries the trace ID. Logs sent through an OpenTelemetry SDK or agent
have it already.

If a collector reads your logs from a file instead, print the IDs in each JSON line and have the collector put
them on the record:

```yaml
receivers:
  file_log/orders:
    include: [/var/log/orders/*.log]
    start_at: end
    operators:
      - type: json_parser
        trace:
          trace_id:
            parse_from: attributes.trace_id
          span_id:
            parse_from: attributes.span_id
        severity:
          parse_from: attributes.level
```

## Check it worked

1. Send your app a few requests, and wait up to a minute. SDKs send metrics every 60 seconds by default.
2. Open **Traces**, pick your service and click **Search**.
3. Open **Project Settings → Data sources**. The service is **Sending** on the **Ingestion status** card.

If nothing shows up, test the address and the key without the SDK. An empty request is valid, so this prints
`200` when both are right:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://obzly.harborline.example/v1/traces \
  -H "Content-Type: application/json" -H "X-API-Key: YOUR_API_KEY" -d '{"resourceSpans":[]}'
```

A `401` is the key. For everything else, see
[Troubleshoot missing data](/docs/how-to/troubleshoot-missing-data/).

## Related

- [Find slow and failing requests with traces](/docs/how-to/traces/)
- [Instrumentation best practices](/docs/best-practices/instrumentation/)
- [AI Observability](/docs/how-to/ai-observability/): LLM calls and agents.
