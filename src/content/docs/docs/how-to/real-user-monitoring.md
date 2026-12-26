---
title: Real user monitoring (RUM)
description: Add a small script to your website and see page speed, JavaScript errors, failing requests and sessions from your visitors' own browsers.
---

<!-- Source: obzly/docs/RUM.md, obzly/deploy/README.md, obzly/deploy/helm/obzly/README.md, obzly/docs/configuration.md, obzly/docs/MCP_ACCESS.md, obzly/docs/runbooks/upgrade.md, obzly/docs/releases/v1.3.7.md -->

Real user monitoring (from v1.3.7) shows how your website loads and behaves for the people who visit
it. A small script on your pages reports to Obzly, and the project's **Real users** page shows:

- page views and Web Vitals (LCP, INP, CLS, FCP and TTFB) by page, browser, device, country and release
- uncaught JavaScript errors, in groups
- requests the page makes: how long they take, which fail and, if you turn it on, the backend trace
- sessions: what one visitor's tab did, in order

It is off until you set it up. Three related features answer other questions:

| Question | Feature |
| --- | --- |
| How fast is my site for real visitors, and what breaks? | Real user monitoring |
| Is a page up and fast right now, from my own locations? | [Browser checks](/docs/how-to/synthetics/#browser-checks) |
| Who visits, which URLs, which 404s? No script on the page | [Web analytics](/docs/how-to/web-analytics/) |

**Not included:** session replay, clicks, console output, user ids, custom attributes, source maps,
resource waterfalls, data from other browser SDKs, and alerts or dashboard panels on this data.

You can look around first in the [live demo](https://demo.obzly.com), which has two sample websites.

## 1. Publish the paths visitors need

Visitors' browsers must reach a few paths, and nothing else of Obzly. On a control plane, a Site can
stay private: the control plane passes the data on to it.

| | Script | Data |
| --- | --- | --- |
| Control plane | `/rum/v1/*` | `/ingest/<siteId>/v1/rum` and `/ingest/<siteId>/v1/rum/config` |
| Single install | `/rum/v1/*` | `/v1/rum` and `/v1/rum/config` |

1. **Use a host name of its own**, for example `rum.harborline.example`, and set `RUM_PUBLIC_HOSTS` to
   it (Helm: `config.rumPublicHosts`). On that host Obzly answers only these paths and the health
   check. Sign-in, the UI and the API are `404`.
2. **Route only that host name to Obzly** on a public load balancer. Obzly goes by the host name in the
   request, which a stranger can choose. With a catch-all rule, they could ask for Obzly's own name and
   reach the sign-in page.
3. **Pass the `Host` header on unchanged**, or send the original in `X-Forwarded-Host`.
4. **Set `TRUSTED_PROXIES`** to the load balancer's CIDRs. Otherwise all visitors look like one address,
   share its limit and have no country.
5. **Use HTTPS**, and exclude these paths from WAF rules that challenge browsers or block unknown
   origins. A rule that limits the request rate is fine. There are
   [ready WAF policies](/docs/best-practices/web-application-firewall/) for AWS, Azure and OWASP.

:::caution
Don't publish all of `/ingest/`. The rest of it is the
[relay for telemetry](/docs/deploy/multi-site/#send-telemetry-through-the-control-plane).
:::

### Nginx

For a control plane:

```nginx
server {                       # any other name: no answer
    listen 443 ssl default_server;
    ssl_reject_handshake on;
}
server {
    listen 443 ssl;
    server_name rum.harborline.example;
    ssl_certificate     /etc/nginx/tls/rum.crt;
    ssl_certificate_key /etc/nginx/tls/rum.key;
    client_max_body_size 64k;

    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto https;

    location /rum/v1/ { proxy_pass http://127.0.0.1:4005; }
    # A single install: location ~ ^/v1/rum(/config)?$
    location ~ ^/ingest/[^/]+/v1/rum(/config)?$ { proxy_pass http://127.0.0.1:4005; }
    location / { return 404; }
}
```

### Kubernetes

If Obzly itself is public, add the host to the chart's Ingress:

```yaml
config:
  rumPublicHosts: rum.harborline.example
ingress:
  enabled: true
  hosts:
    - host: obzly.harborline.example
    - host: rum.harborline.example
```

If Obzly is private, leave the chart's Ingress as it is, set `config.rumPublicHosts`, and add a second
Ingress on a public load balancer. This one is for the AWS Load Balancer Controller; `obzly` is the
release's Service:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: obzly-rum
  annotations:
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
    alb.ingress.kubernetes.io/listen-ports: '[{"HTTPS":443}]'
    alb.ingress.kubernetes.io/certificate-arn: <your certificate>
    alb.ingress.kubernetes.io/healthcheck-path: /api/v1/system/health
spec:
  ingressClassName: alb
  # No defaultBackend and no rule without a host: other names must not reach Obzly.
  rules:
    - host: rum.harborline.example
      http:
        paths:
          - {path: /rum/v1, pathType: Prefix, backend: {service: {name: obzly, port: {name: http}}}}
          # A control plane. On a single install use /v1/rum instead.
          - {path: /ingest, pathType: Prefix, backend: {service: {name: obzly, port: {name: http}}}}
```

### Check it from outside

Both of these must print `404`:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://rum.harborline.example/
curl -s -o /dev/null -w '%{http_code}\n' https://rum.harborline.example/api/v1/users/me
```

Asking the public load balancer for Obzly's own name must print `404` or fail to connect:

```bash
curl --connect-to obzly.harborline.example:443:rum.harborline.example:443 https://obzly.harborline.example/
```

## 2. Allow it for the Site

On a control plane, the root admin turns on **Visitor data (RUM)** under **Obzly settings → Sites → edit
the Site**. It is off by default. A single install has no such step.

## 3. Add a web app

A project admin opens **Real users → Web apps** and adds one:

- **Name:** 1 to 64 characters. A project can have 20 web apps.
- **Allowed sites**: the addresses of your website, separated by commas. `https://*.harborline.example` covers every subdomain,
  but not `harborline.example` itself. Plain `http` works only for localhost.

| Setting | Default | What it does |
| --- | --- | --- |
| Sessions to keep | 100% | Keep a share of the sessions of a busy site |
| Rate limits, Daily limit | On, 2 million events | See [Limits](#limits) |
| Link requests to backend traces | Off | See [Trace links](#trace-links) |
| Wait for consent | Off | Collect nothing until the page says so. See [Consent](#consent) |
| Remember the session in the tab | On | Keep one session across page loads |
| Show countries | On | Look the country up from the IP address, which is then dropped |

The key it creates is public. It can only send visitor data for this web app from the addresses you
listed. A program outside a browser can pretend to be one of them, so treat the numbers as a
measurement, not as proof.

## 4. Add the script to your pages

Copy the snippet from the Web apps page into the `<head>` of every page:

```html
<script async crossorigin="anonymous"
  src="https://rum.harborline.example/rum/v1/obzly-rum.js"
  data-site="us-east"
  data-key="obz_rum_0123456789abcdef"></script>
```

- **Keep `crossorigin="anonymous"`.** Without it the script records no requests and no trace links.
- `data-site` is needed only behind a control plane.
- `data-release="2.4.1"` is optional. With it you can compare releases.
- **Content-Security-Policy:** allow the script's address in `script-src` and `connect-src`.
- **To pin the script**, host your own copy of `obzly-rum.js` and add
  `data-endpoint="https://rum.harborline.example"`. Keep `obzly-rum` in the file name.

The script is about 10.7 KB gzipped and usually sends one request per page visit, when the page is left.
Your own visit shows up on **Real users** within a minute or two.

### Consent

With **Wait for consent** on, the script collects and stores nothing until the page calls
`obzlyRum.start()`. It still loads itself and its settings from Obzly. If that needs consent too, add
the script tag only after the visitor agrees.

The script loads in the background, so handle all three moments. `hasConsent()` stands for your own check:

```html
<!-- The visitor agreed on an earlier page: start once the script is there. -->
<script async crossorigin="anonymous" src="…" data-site="…" data-key="…"
  onload="if (hasConsent()) obzlyRum.start()"></script>
```

```js
// The visitor agrees now.
window.obzlyRum?.start();

// The Back button brought the page back: it waits for start() again.
addEventListener('pageshow', (event) => {
  if (event.persisted && hasConsent()) window.obzlyRum?.start();
});
```

`obzlyRum.stop()` stops collecting on the current page, drops what wasn't sent and forgets the session.

## Read the reports

- **Overview** compares the range with the one before: views, sessions, errors and Web Vitals against
  Google's limits, then the slowest pages and requests. Those under 1% of the traffic are left out.
- **Pages** lists every page. Open one to see what its LCP is made of and which element it is.
- **Errors** groups errors by name and message. Open one for its stack, browsers, releases and sample
  sessions.
- **Sessions** lists the latest visits. Open one to follow its pages, requests and errors in order.

Ranges are 1 hour, 24 hours, 7 days and 30 days, with one filter at a time: page, browser, device,
country or release. Know these limits before you compare numbers:

- **A filter over more than 24 hours** gives totals, vitals and the chart, but no lists.
- **Single-page apps:** route changes count as views, but Web Vitals are for the page that was loaded.
- **Sessions over many hours are estimates**, usually within 2% for a whole web app.
- **Sites that wait for consent** count too many sessions, because the Back button starts a new one.
- **Not recorded:** requests made before the script has loaded, and requests the page cancels.
- **Crawlers** and Obzly's own probes are left out.
- **Safari** was checked by hand in the WebKit of macOS 27. Older versions may lack some vitals.

[AI assistants](/docs/how-to/mcp/) can read the same data through seven read-only tools, in the toolset
`rum`.

## Trace links

With **Link requests to backend traces** on, the script adds a `traceparent` header to requests to the
page's own site, and to other addresses only if you list them. A slow request in a session then opens its
[trace](/docs/how-to/traces/).

It is off by default because a request that your site **redirects to another site**, such as a download
that moves to a CDN, fails if that site doesn't accept the header. Turn it on only if you have no such
redirects. Other listed addresses must allow the header in their CORS rules.

Backends that follow the caller's sampling decision keep every trace linked this way, so trace volume can
rise.

## Privacy

- **No cookies.** The session id lives in the browser tab and ends after 30 idle minutes or 4 hours.
- **IP addresses aren't stored.** They are used for the limits and the country, then dropped. Your load
  balancer may still log them.
- **Addresses are cut** at `?` and `#`, and ids and emails in them are masked, in the browser and again on
  arrival.
- **Error messages and stacks** are masked for emails, long numbers and tokens. Other text stays as the page
  wrote it, so don't put names or secrets into error messages.
- **One visitor's events can't be deleted on their own.** They hold no user id and are kept for 14 days.

Whether you need consent depends on where your visitors are. The site owner decides that.

## Limits

The key is public, so the limits protect Obzly from a flood:

| Limit | Value |
| --- | --- |
| Request | 64 KB and 50 events |
| Per web app | 100 events a second, bursts to 500 |
| Per web app and day (UTC) | 2 million events unless changed, or 2 KB stored for each event of the limit |
| Per visitor address | 20 requests a second, bursts to 60 |
| Per visitor address and web app | 50 events a second, bursts to 250, and 10% of the daily limit |
| Web apps without rate limits, for each API replica of a Site | 10,000 events a second, bursts to 20,000, together |

A project admin can turn the rate limits off for a web app. That removes the four *Per* rows. The rest
stays, and logs always come first when the ingest buffer fills up.

Many addresses together can still use up a web app's events, and real visitors are then refused. Stop such
a flood in front of Obzly, with a WAF or a load balancer rule on the RUM host name.

## Storage

Events are kept for 14 days and the hourly and daily summaries for 90, or less if the organization's plan
says so. They have their own quota, as large as the project's quota for logs, so visitor data never pushes
out logs. A project with web apps can therefore store up to twice as much.

Deleting a web app removes its summaries at once and hides its events, which expire within 14 days.

## No data?

1. Is the script loaded? Open your site's developer tools and look for `obzly-rum.js` and a request to
   `/config`.
2. **Blocked by the browser:** check the Content-Security-Policy, and that the page's exact address is in
   the web app's list.
3. **Refused:** the project's **Ingestion status** lists what the Site refused, and the Web apps page
   counts today's.
4. **Behind a control plane:** check that **Visitor data (RUM)** is on for the Site. What the control plane
   refuses is only in its metric `obzly_rum_relay_requests_total{site,result}`. The Site has
   `obzly_rum_requests_total{result}`.
5. **All visitors share one limit or have no country:** `TRUSTED_PROXIES` is wrong on whatever visitors
   reach first.
6. **Wait for consent is on**, and the page never calls `obzlyRum.start()`.
