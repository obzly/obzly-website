---
title: AI Observability
description: Cost, tokens, latency and failures of coding agents, LLM apps and agents, with budgets, evaluation scores and who uses the MCP server.
---

<!-- Source: obzly/docs/AI_OBSERVABILITY.md (Added in v1.3.4), obzly/docs/runbooks/upgrade.md, obzly/frontend/src/features/aiObservability -->

**AI Observability** shows, per project, what coding agents and your own AI applications cost, how
fast they are and where they fail.

## The views

| View | What it shows |
| --- | --- |
| **Claude Code** | Cost, tokens, cache use, sessions, users, models, tools and API errors, from Claude Code's OpenTelemetry events |
| **Codex & Gemini** | The same for Codex CLI and Gemini CLI. Codex's cost is its own estimate; Gemini's is priced from your model prices |
| **LLM apps** | Model calls of apps instrumented with the OpenTelemetry `gen_ai` conventions: tokens, errors, latency, time to first token, output speed, rate limits, cache savings and estimated cost, by service, model, provider, operation, agent, user, customer or feature |
| **Agents** | Agent runs: failures, p50 and p95, model and tool calls per run, tool errors, cost per run, loops (one tool called 10 or more times), the costliest conversations, and failed and slowest runs with their traces |
| **Obzly MCP** | Calls, failures, latency and clients of Obzly's [MCP server](/docs/how-to/mcp/). You see your own; Obzly admins can see everyone's. Arguments are never recorded |
| **Budgets** | Spending limits per project, user or model, with alerts at thresholds, when the forecast passes the amount, or on a day that spends over 3 times the recent median |
| **Settings** | Kept prompts and responses, the span attributes that name a customer and a feature, and model prices |

LLM apps also shows **evaluation scores** from `gen_ai.evaluation.result` events: the count, average,
lowest and highest score and top labels of each evaluation.

## Send data

Open **Project settings → Data Sources** and pick a source. It gives you the settings to copy:

- **Claude Code**, **Codex CLI** and **Gemini CLI**;
- **LLM app (OpenTelemetry)** with Python and Node.js snippets, or **LiteLLM proxy**;
- **Amazon Bedrock** (CloudWatch metrics, and invocation logs with the request and response bodies
  removed by the collector) and **Azure OpenAI** (Azure Monitor metrics).

For a Site that isn't public, senders outside its network can go
[through the control plane](/docs/deploy/multi-site/).

## Model prices

Spans rarely carry a price. Under **Settings**, set USD per million input, output, cached and
cache-write tokens per model, or review the suggested list of public list prices and apply the models
you use. Obzly doesn't fetch prices, so check them when a provider changes its list. Models without a
price show tokens and no cost.

## Dashboards and alerts

**Dashboards → Dashboard Presets** has **Claude Code usage**, **Codex & Gemini CLI**, **LLM apps**,
**Amazon Bedrock** and **Azure OpenAI**. In **LLM apps → Create alert** you can start from a preset:
error rate, p95 latency, a token spike against the same hour yesterday, Bedrock throttling or Azure
OpenAI 429s.

## Prompts and responses

Obzly removes prompts, responses, system instructions, tool definitions and tool arguments and
results from GenAI spans, and the prompts from Codex CLI and Gemini CLI events, **unless a project
keeps them**.

A project owner or admin turns this on under **AI Observability → Settings**:

- They are kept apart from traces, for 1 to 30 days (7 by default), for all traces or a share of
  them.
- Redaction is on by default: it replaces email addresses, phone and card numbers, API keys, tokens,
  private keys and password assignments.
- Only project owners and admins can read them, from a call in **LLM apps**. Every read and every
  deletion is in the audit log, and the MCP tools never return them.

Claude Code is different: it sends prompts only when the person running it sets
`OTEL_LOG_USER_PROMPTS=1`.
