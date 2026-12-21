---
title: Mastra
description: Export Toolseam provider manifests straight from a Mastra agent's tools using @toolseam/mastra.
---

`@toolseam/mastra` reads a [Mastra](https://mastra.ai) agent's tool registry and produces a verified `toolseam.provider.json` manifest without calling any LLM or booting an HTTP server.

## Requirements

- `@mastra/core` `^1.29.0` (peer dependency)
- Node.js `22.13` or later

## Export from an agent

```ts
import { writeFile } from "node:fs/promises";
import { exportProviderManifest } from "@toolseam/mastra";
import { weatherAgent } from "./mastra/agents/weather-agent";

const manifest = await exportProviderManifest({
  agent: weatherAgent,
  producer: {
    name: "weather-agent",
    version: "1.0.0",
    buildId: process.env.GITHUB_SHA ?? "local",
  },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
});

const json = `${JSON.stringify(manifest, null, 2)}\n`;
await writeFile("toolseam.provider.json", json);
```

You can also pass a plain record of Mastra tools instead of an `Agent` instance: `exportProviderManifest({ tools, producer, protocolProfile, contextProfile })`.

Then run the contract gate in CI:

```bash
npx --no-install toolseam check \
  --provider toolseam.provider.json \
  --consumer toolseam.consumer.json \
  --strict
```

## How Mastra tools are mapped

- **Tool name:** taken from the key in the agent's `tools` record (what the model sees), not the internal tool `id`.
- **Arguments (`parameters`):** converted from `inputSchema` using `io: "input"`. If `inputSchema` is omitted on a backend tool, it defaults to `{ type: "object", properties: {} }`.
- **Return shape (`returns`):** converted from `outputSchema` using `io: "output"`. If `outputSchema` is omitted, `returns` becomes `{ format: "json" }` with no schema.
- **Execution side (`executionSide`):** a tool with an `execute` function maps to `"backend"`. A tool **without** `execute` (executed by the browser/client) maps to `"frontend"`.
- **Human-in-the-loop approval (`requiresApproval`):** `requireApproval: true` maps to `requiresApproval: true`.
- **Validation:** schemas are converted via `standardSchemaToJSONSchema` from `@mastra/core/schema`. Non-Standard schemas or placeholder tools with neither `execute` nor `inputSchema` throw a `TypeError` naming the tool instead of emitting a partial manifest.

## Conformance

`@toolseam/mastra` is verified in CI against the shared [provider adapter conformance corpus](https://github.com/DevJoaoLopes/toolseam/blob/main/docs/specs/provider-adapters.md) alongside the `.NET` and Python exporters.

- [End-to-End Guide](/docs/end-to-end/)
- [Microsoft Agent Framework (.NET)](/docs/adapters/maf-dotnet/)
- [Guarantees & Limits](/docs/guarantees-and-limits/)
