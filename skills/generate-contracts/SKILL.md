---
name: generate-contracts
description: Generates or updates Toolseam contract manifests (toolseam.provider.json and toolseam.consumer.json) for .NET MAF or Mastra backends and React / CopilotKit frontends, preferring the Toolseam generators over hand-written JSON.
---

# Generate Toolseam Contracts

This skill tells an AI coding agent how to produce accurate Toolseam manifests for an application. Generate the manifests from code whenever a generator exists; write JSON by hand only as a last resort.

For a full executable walkthrough (single-package and `pnpm` monorepo), see [`docs/guides/end-to-end.md`](../../docs/guides/end-to-end.md).

## 1. When to Use
- When introducing a new tool in the backend agent.
- When changing parameters or return types of an existing tool.
- When building frontend UI components that register frontend tools or render backend tool results.
- Before committing or opening a PR, to keep the contracts in sync with the code.

## 2. Installation and `pnpm` Workspace Placement

Use the exact Toolseam version specified in the caller's setup prompt or request for **both** packages. Preserve an existing exact pin unless the caller asks to change it. If there is no requested or installed version, resolve the published `next` tag for each required package and pin the same exact version; if the tags disagree, ask which released version to use rather than mixing versions. Do not use npm's implicit `latest` tag.

Set `TOOLSEAM_VERSION` to that exact version before running the commands below. The end-to-end guide may show commands for a specific published beta; use its placement and workflow, not its example version.

In a `pnpm` workspace (for example, `apps/agent` named `@example/agent` and `apps/web` named `@example/web`), install each package where it is used:

- **Workspace root:** `@toolseam/core` for the `toolseam` CLI (`toolseam check --strict`).
- **Agent package (`apps/agent`):** `@toolseam/mastra` to export `apps/agent/toolseam.provider.json` from the package that owns the Mastra agent.
- **Frontend package (`apps/web`):** `@toolseam/core` for `@toolseam/core/builders` (`defineToolContract`, `createConsumerExpectations`) to export `apps/web/toolseam.consumer.json`.

```bash
pnpm add --workspace-root --save-dev --save-exact "@toolseam/core@${TOOLSEAM_VERSION}"
pnpm --filter @example/agent add --save-dev --save-exact "@toolseam/mastra@${TOOLSEAM_VERSION}"
pnpm --filter @example/web add --save-dev --save-exact "@toolseam/core@${TOOLSEAM_VERSION}"
```

**Schema library note:** Published `@toolseam/core@1.0.0-beta.1` on npm supports Zod 4 and other Standard JSON Schema libraries. Bounded Zod 3 and converter-less `3.25.76/v4` support were added after beta.1, for the beta.2 line; see [`packages/core/README.md`](../../packages/core/README.md#schema-compatibility) for tested versions and limits.

## 3. Provider Manifest (Backend)

### Mastra (TypeScript)
Use `exportProviderManifest` from `@toolseam/mastra`. It reads the agent's tools: a tool with `execute` becomes a `backend` tool, a tool without `execute` becomes a `frontend` tool, and `requireApproval` becomes `requiresApproval`.

```typescript
// apps/agent/src/export-provider.ts
import { writeFileSync } from "node:fs";
import { exportProviderManifest } from "@toolseam/mastra";
import { bookingAgent } from "./tools.js";

const manifest = await exportProviderManifest({
  agent: bookingAgent,
  producer: { name: "booking-agent", version: "1.0.0", buildId: process.env.GIT_SHA || "local" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
});

writeFileSync("toolseam.provider.json", `${JSON.stringify(manifest, null, 2)}\n`);
```

Run the exporter inside the package that owns the agent (for example, `pnpm --filter @example/agent run contracts:provider`) so it resolves the agent package's dependencies and writes `apps/agent/toolseam.provider.json`.

#### Avoid import-time side effects
`exportProviderManifest` never calls a model, **but importing an agent module in Node executes its top-level code** (and transitive imports). That top-level code may trigger environment variable validation, database or SDK client initialization, telemetry setup, or server startup.

- **Primary pattern:** separate pure tool and agent definitions (for example `apps/agent/src/tools.ts`) from runtime initialization (server bootstrap, database connections, env guards in `apps/agent/src/runtime.ts`). Import only the pure definitions module from `export-provider.ts`. If the `Agent` constructor itself requires runtime clients or storage, export the plain tool record and pass `exportProviderManifest({ tools, ...metadata })`.
- **Legacy env validation on import:** if an existing application still validates environment variables at module load time, test-only placeholder values may only be used when you have verified the application safely allows them (such as static presence checks). **Placeholders do not guarantee the absence of external side effects and are not a universal fix.** Distinguish safe static env guards from real runtime requirements (DB pools, external API clients, live credentials): if importing the module performs I/O or initializes real clients, decouple definitions from runtime startup instead of supplying fake env vars.

### Microsoft Agent Framework (.NET)
Tools are `AIFunction`s created with `AIFunctionFactory.Create` (or other `AIFunctionDeclaration`s). Do not hand-copy their schemas. Follow [`examples/maf-dotnet`](../../examples/maf-dotnet): the exporter writes each tool's name, description, argument JSON Schema and return JSON Schema to a tools-json file, and the CLI turns it into a manifest:

```bash
toolseam manifest --from tools-json tools.json \
  --producer-name booking-agent --producer-version 1.0.0 --build-id "$GIT_SHA" \
  -o toolseam.provider.json
```

### Any other stack
Export the tool list as tools-json (an array of `{ name, description?, executionSide, parameters, returns?, requiresApproval? }`) and run `toolseam manifest --from tools-json`. To check what the frontend really sends, capture an AG-UI `RunAgentInput` and run `toolseam manifest --from ag-ui`.

## 4. Consumer Expectations (Frontend)

### React / CopilotKit (including backend-rendered tools)
Keep `defineToolContract` declarations and shared result schemas in a **pure, UI-free module** (for example `apps/web/src/tool-contracts.ts`) with no React, JSX, CSS, or browser globals. **Do not import visual/React components just to read schemas** — importing UI components into the generator breaks plain-Node execution by pulling in JSX, bundler aliases, or DOM APIs.

- For a browser-executed tool, omit `executionSide` (defaults to `"frontend"`) and spread `contract.tool` into CopilotKit v2 `useFrontendTool`.
- For a **backend tool whose result is rendered in the UI**, set `executionSide: "backend"` explicitly, share the return schema between `defineToolContract` and the renderer component, and spread `contract.tool` into CopilotKit v2 `useRenderTool`.

```typescript
// apps/web/src/tool-contracts.ts (pure, UI-free module)
import { defineToolContract } from "@toolseam/core/builders";
import { z } from "zod";

export const weatherResultSchema = z.object({ temperature: z.number() });

export const getWeather = defineToolContract({
  name: "getWeather",
  executionSide: "backend",
  parameters: z.object({ city: z.string() }),
  returns: weatherResultSchema,
});

export const confirmBooking = defineToolContract({
  name: "confirmBooking",
  description: "Ask the user to confirm a booking",
  parameters: z.object({ bookingId: z.string() }),
  returns: z.object({ confirmed: z.boolean() }),
});
```

```tsx
// apps/web/src/weather-panel.tsx (UI renderer; never imported by export-consumer.ts)
import { useRenderTool } from "@copilotkit/react-core/v2";
import { getWeather, weatherResultSchema } from "./tool-contracts.js";

function parseWeatherResult(raw: string) {
  try {
    return weatherResultSchema.safeParse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function WeatherPanel() {
  useRenderTool({
    ...getWeather.tool,
    render: ({ status, parameters, result }) => {
      if (status !== "complete") return <p>Loading weather...</p>;
      const parsed = parseWeatherResult(result);
      if (!parsed?.success) return <p>Weather unavailable</p>;
      return <p>{parameters.city}: {parsed.data.temperature}°</p>;
    },
  });
  return null;
}
```

```typescript
// apps/web/src/export-consumer.ts (imports ONLY the pure contract module)
import { writeFileSync } from "node:fs";
import { createConsumerExpectations } from "@toolseam/core/builders";
import { confirmBooking, getWeather } from "./tool-contracts.js";

const consumer = createConsumerExpectations({
  consumer: { name: "booking-web", version: "1.0.0", buildId: process.env.GIT_SHA || "local" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
  requires: [getWeather.requirement, confirmBooking.requirement],
});

writeFileSync("toolseam.consumer.json", `${JSON.stringify(consumer, null, 2)}\n`);
```

Run the consumer exporter inside the frontend package (for example, `pnpm --filter @example/web run contracts:consumer`) to write `apps/web/toolseam.consumer.json`.

### When a tool has no schema in code
Only then write the requirement by hand. Read the component that renders the result to find the fields it reads (CopilotKit passes `result` to `render` as a string; follow the `JSON.parse`), and list only those fields under `expectedReturns.schema.required`.

## 5. Validation
After generating both manifests (inside each package in a `pnpm` workspace), run `toolseam check --strict` at the workspace root (or project root in a single-package repo):

```bash
# Single-package project
npx --no-install toolseam check \
  --provider ./path/to/toolseam.provider.json \
  --consumer ./path/to/toolseam.consumer.json \
  --strict

# pnpm workspace root
pnpm --filter @example/agent run contracts:provider
pnpm --filter @example/web run contracts:consumer
pnpm exec toolseam check \
  --provider apps/agent/toolseam.provider.json \
  --consumer apps/web/toolseam.consumer.json \
  --strict
```

Exit code `0` means compatible. `1` is a breaking change; fix the code or the contract. `2` is invalid input or, with `--strict`, a schema Toolseam cannot compare (`SEAM-SCHEMA-001`). Do not drop `--strict` to make the check pass.
