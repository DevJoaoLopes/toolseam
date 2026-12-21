---
title: AI SDK, Python & tools-json
description: Export Toolseam provider manifests from AI SDK tool() definitions (Vercel AI SDK and Cloudflare Agents), Python backends, AG-UI payloads, or any language via tools-json.
---

Toolseam is protocol- and language-agnostic. Beyond Mastra and `.NET MAF`, the repository ships CI-verified exporters for **AI SDK `tool()` definitions**, **Python**, and **generic JSON / AG-UI inputs**.

## AI SDK (`@toolseam/ai`) — Vercel AI SDK & Cloudflare Agents

Both the Vercel AI SDK and Cloudflare Agents declare tools using `tool()` from the `ai` package (`^6.0.0 || ^7.0.0`). [`packages/ai`](https://github.com/DevJoaoLopes/toolseam/tree/main/packages/ai) exports a provider manifest straight from a `tools` record:

```ts
import { writeFile } from "node:fs/promises";
import { tool } from "ai";
import { z } from "zod";
import { exportProviderManifestFromTools } from "@toolseam/ai";

const tools = {
  getWeather: tool({
    description: "Get the weather for a city",
    inputSchema: z.object({ city: z.string() }),
    outputSchema: z.object({ temperature: z.number() }),
    execute: async ({ city }) => ({ temperature: city ? 21 : 0 }),
  }),
  confirmBooking: tool({
    description: "Ask the user to confirm a booking",
    inputSchema: z.object({ bookingId: z.string() }),
    needsApproval: true,
  }),
};

const manifest = await exportProviderManifestFromTools({
  tools,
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

**Mapping highlights:**
- Tools with `execute` map to `"backend"`; tools without `execute` map to `"frontend"`.
- `needsApproval: true` maps to `requiresApproval: true` (runtime conditional functions are omitted from static export).
- Supports Zod 4 / Standard JSON Schema, plus `ai` `jsonSchema()` and `zodSchema()` wrappers via `asSchema()`.
- *Release note:* `@toolseam/ai` is built and tested on every commit in `packages/ai`; the initial npm beta bootstrap publishes `@toolseam/core` and `@toolseam/mastra` first.

## Python (`examples/python`) & any stack via `tools-json`

If your agent runs in Python (including **LangGraph**, **Pydantic AI**, **Google ADK**, **OpenAI Agents SDK**, or **CrewAI** while dedicated native adapters are planned) — or in Go, Java, or Rust — you can contract-test it today via `toolseam manifest --from tools-json`.

The repository includes a zero-dependency reference exporter in [`examples/python/toolseam_export.py`](https://github.com/DevJoaoLopes/toolseam/tree/main/examples/python) tested against the shared conformance corpus in CI:

```python
from toolseam_export import ToolDeclaration, export_tools_json_file

export_tools_json_file(
    [
        ToolDeclaration(
            name="getWeather",
            description="Get the current weather for a city.",
            handler=get_weather,
            parameters={
                "type": "object",
                "properties": {"city": {"type": "string"}},
                "required": ["city"],
            },
            returns_schema={
                "type": "object",
                "properties": {"temperature": {"type": "number"}},
                "required": ["temperature"],
            },
        ),
    ],
    "tools.json",
)
```

Convert `tools.json` into a provider manifest and check it in CI:

```bash
npx --no-install toolseam manifest --from tools-json tools.json \
  --producer-name python-agent --producer-version 1.0.0 --build-id "$GIT_SHA" \
  -o toolseam.provider.json

npx --no-install toolseam check \
  --provider toolseam.provider.json \
  --consumer toolseam.consumer.json \
  --strict
```

## AG-UI wire payloads (`--from ag-ui` / `fromAgUiTools`)

To validate the tools your client actually sends over AG-UI, pass a captured `RunAgentInput` or `Tool[]` JSON file:

```bash
npx --no-install toolseam manifest --from ag-ui run-agent-input.json \
  --producer-name booking-ui --producer-version 1.0.0 --build-id "$GIT_SHA" \
  -o toolseam.wire.json
```

In TypeScript, use `fromAgUiTools(input.tools)` from `@toolseam/core/ag-ui` (no runtime dependency on `@ag-ui/core`).

## Published manifest JSON Schemas

Toolseam publishes machine-readable JSON Schemas for editor autocomplete and validation in [`packages/core/schemas/`](https://github.com/DevJoaoLopes/toolseam/tree/main/packages/core/schemas):
- `provider.schema.json`
- `consumer.schema.json`

- [End-to-End Guide](/docs/end-to-end/)
- [Guarantees & Limits](/docs/guarantees-and-limits/)
- [Diagnostic codes](/docs/diagnostics/)
