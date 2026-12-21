# End-to-end guide: contract-test your agent's tools in CI

This guide takes one small app from nothing to a failing-on-purpose CI check. The app is a booking assistant: a **backend agent** (Mastra, or Microsoft Agent Framework on .NET) and a **React frontend** (CopilotKit over AG-UI). Two tools cross the wire:

| Tool | Runs on | What it does |
| :--- | :--- | :--- |
| `getWeather` | backend | The agent calls it; the UI renders the result. |
| `confirmBooking` | frontend | The agent asks; the user answers in the browser. |

When the backend renames an argument or drops a result field, the stream still answers `200 OK` and the UI breaks silently. Toolseam compares two JSON files in CI instead:

```text notest
 frontend code ──► toolseam.consumer.json ─┐
                                      ├──► toolseam check --strict ──► exit 0 / 1 / 2
 backend code ───► toolseam.provider.json ─┘
 (Mastra or .NET)
```

`pnpm test:docs` (`scripts/docs/guide.test.mjs`) verifies this guide in clean projects (single-package npm and `pnpm` workspace) using tarballs built from the checkout. Blocks marked below as "not run" say why.

## 1. Prerequisites and install

- Node.js 22.13 or later (`@toolseam/core` needs 22.12; the Mastra package needs 22.13).
- A project with `"type": "module"` in `package.json`.
- Optional: the .NET SDK 10 for the .NET backend path (section 4).

Install the published Toolseam beta packages from npm as exact development dependencies:

```bash notest
npm install --save-dev --save-exact @toolseam/core@1.0.0-beta.1 @toolseam/mastra@1.0.0-beta.1
```

Both versions are prereleases. Pin the versions above to follow this guide; use the `next` tag on both packages if you want the current beta instead of relying on npm's default `latest`.

*Not run by the guide test: it installs local tarballs so CI can exercise the candidate before publication.*

### Alternative: install from prepublication tarballs

To test an unpublished checkout, build the tarballs from this repository into your project's `vendor/toolseam/` folder. Set `TOOLSEAM_REPO` to the path to the checkout and `TOOLSEAM_PACK_DIR` to the absolute path of your project's `vendor/toolseam` folder (for example, `export TOOLSEAM_PACK_DIR="$PWD/vendor/toolseam"` from the project):

```bash setup
cd "$TOOLSEAM_REPO"
pnpm install --frozen-lockfile
pnpm build:core && pnpm build:mastra
mkdir -p "$TOOLSEAM_PACK_DIR"
pnpm --filter @toolseam/core pack --pack-destination "$TOOLSEAM_PACK_DIR"
pnpm --filter @toolseam/mastra pack --pack-destination "$TOOLSEAM_PACK_DIR"
```

Then, in your project:

```bash run
npm install --save-dev ./vendor/toolseam/toolseam-core-*.tgz ./vendor/toolseam/toolseam-mastra-*.tgz
```

For a project that uses tarballs in CI, commit `vendor/toolseam/` along with `package.json` and `package-lock.json` so `npm ci` can find the files in a fresh checkout.

### Install the remaining dependencies

After either Toolseam install path, install the other tools this guide uses (Zod 4 or any Standard JSON Schema library works):

```bash run
npm install --save-dev @mastra/core@^1.29.0 zod@^4 typescript tsx @types/node@^22
```

Published `@toolseam/core@1.0.0-beta.1` on npm supports Zod 4 and other Standard JSON Schema libraries. Bounded Zod 3 and converter-less `3.25.76/v4` support exists in `@toolseam/core` on `main` (not yet included in `1.0.0-beta.1` on npm); see [`packages/core/README.md`](../../packages/core/README.md#schema-compatibility) for tested versions and limits.

Add a minimal `tsconfig.json`:

```json file=tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

## 2. Frontend: declare each tool once

`defineToolContract` takes a Standard JSON Schema value (here Zod) and returns two things: `tool`, which you spread into CopilotKit, and `requirement`, which goes into the consumer manifest. The schema you use at runtime and the schema you check in CI are the same object.

Keep contract definitions and shared result schemas in a **pure, UI-free module** (no React, JSX, CSS, or browser globals). Both your UI components and your consumer manifest generator import from this module. **Do not import visual/React components just to read schemas** — doing so pulls JSX, bundler aliases, or browser APIs into the Node generator script.

For a backend tool whose result is rendered in the UI, set `executionSide: "backend"` explicitly and share the return schema (`weatherResultSchema` below) between `defineToolContract` and the renderer component:

```ts file=src/frontend-tools.ts
import { defineToolContract } from "@toolseam/core/builders";
import { z } from "zod";

// A tool the browser runs: the agent calls it, the user answers.
export const confirmBooking = defineToolContract({
  name: "confirmBooking",
  description: "Ask the user to confirm a booking",
  parameters: z.object({ bookingId: z.string() }),
  returns: z.object({ confirmed: z.boolean() }),
});

// Shared result schema for a backend tool whose output the UI renders.
export const weatherResultSchema = z.object({ temperature: z.number() });

// A tool the agent runs: the UI renders its result, so the UI states what it reads.
export const getWeather = defineToolContract({
  name: "getWeather",
  executionSide: "backend",
  parameters: z.object({ city: z.string() }),
  returns: weatherResultSchema,
});
```

Register the frontend tool with `useFrontendTool` and the backend-rendered tool with `useRenderTool` from CopilotKit v2. Both import from the pure `src/frontend-tools.ts` module, so argument types and rendered result fields stay tied to the same contract:

```tsx file=src/booking-tools.tsx copilotkit
import { useFrontendTool, useRenderTool } from "@copilotkit/react-core/v2";
import { confirmBooking, getWeather, weatherResultSchema } from "./frontend-tools.js";

function parseWeatherResult(raw: string) {
  try {
    return weatherResultSchema.safeParse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function BookingTools() {
  useFrontendTool({
    ...confirmBooking.tool,
    handler: async ({ bookingId }) => ({ confirmed: bookingId.length > 0 }),
  });

  useRenderTool({
    ...getWeather.tool,
    render: ({ status, parameters, result }) => {
      if (status !== "complete") {
        return <p>Loading weather{parameters.city ? ` for ${parameters.city}` : ""}...</p>;
      }
      const parsed = parseWeatherResult(result);
      if (!parsed?.success) return <p>Weather unavailable</p>;
      return (
        <p>
          {parameters.city}: {parsed.data.temperature}°
        </p>
      );
    },
  });

  return null;
}
```

*This block is type-checked by the guide test in a separate project with `@copilotkit/react-core@1.90.2`, React 19 and `@types/react`. It is not executed, because it needs a browser; `src/export-consumer.ts` never imports it.* Toolseam has no CopilotKit dependency: `tool` has the shape `useFrontendTool` and `useRenderTool` accept.

Now write the consumer manifests. `toolseam.consumer.json` lists everything the UI relies on. `toolseam.consumer.frontend.json` lists only the tools the browser provides, without result schemas: AG-UI sends each tool's argument schema but never its result schema, so section 5 compares arguments only.

```ts file=src/export-consumer.ts
import { writeFileSync } from "node:fs";
import { createConsumerExpectations } from "@toolseam/core/builders";
import { confirmBooking, getWeather } from "./frontend-tools.js";

const base = {
  consumer: { name: "booking-ui", version: "1.0.0", buildId: process.env.GIT_SHA || "local" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
} as const;

const write = (file: string, value: unknown): void =>
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

write(
  "toolseam.consumer.json",
  createConsumerExpectations({ ...base, requires: [getWeather.requirement, confirmBooking.requirement] }),
);

const { expectedReturns: _result, ...argumentsOnly } = confirmBooking.requirement;
write(
  "toolseam.consumer.frontend.json",
  createConsumerExpectations({ ...base, requires: [argumentsOnly] }),
);
```

```bash run
npx --no-install tsc --noEmit
npx --no-install tsx src/export-consumer.ts
cat toolseam.consumer.frontend.json
```

```text output
"toolName": "confirmBooking",
"executionSide": "frontend",
"bookingId": {
```

## 3. Backend with Mastra

Write the agent as usual. A Mastra tool with `execute` runs on the backend. A tool **without** `execute` is a client-side tool: the browser returns the result, and Toolseam exports it as `frontend`.

```ts file=src/backend-tools.ts
import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

const unit = z.enum(["Celsius", "Fahrenheit"]);

export const getWeather = createTool({
  id: "getWeather",
  description: "Get the current weather for a city",
  inputSchema: z.object({
    city: z.string(),
    unit: unit.default("Celsius"),
    days: z.number().int().optional(),
  }),
  outputSchema: z.object({
    city: z.string(),
    temperature: z.number(),
    unit,
    note: z.string().optional(),
  }),
  execute: async ({ city, unit }) => ({ city, temperature: 21.5, unit }),
});

// No execute: the browser runs it and sends the result back.
export const confirmBooking = createTool({
  id: "confirmBooking",
  description: "Ask the user to confirm a booking",
  inputSchema: z.object({ bookingId: z.string(), note: z.string().optional() }),
  outputSchema: z.object({ confirmed: z.boolean(), reason: z.string().optional() }),
});

export const bookingAgent = new Agent({
  id: "booking-agent",
  name: "Booking agent",
  instructions: "Help the user check the weather and confirm bookings.",
  model: "openai/gpt-4o-mini",
  tools: { getWeather, confirmBooking },
});
```

`exportProviderManifest` reads the tools of the agent (it never calls a model) and converts their schemas to JSON Schema:

```ts file=src/export-provider.ts
import { writeFileSync } from "node:fs";
import { exportProviderManifest } from "@toolseam/mastra";
import { bookingAgent } from "./backend-tools.js";

const manifest = await exportProviderManifest({
  agent: bookingAgent,
  producer: { name: "booking-agent", version: "1.0.0", buildId: process.env.GIT_SHA || "local" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
});

writeFileSync("toolseam.provider.json", `${JSON.stringify(manifest, null, 2)}\n`);
```

```bash run
npx --no-install tsc --noEmit
npx --no-install tsx src/export-provider.ts
npx --no-install toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict
```

```text output
✔ Toolseam Check Passed: all tools compatible (context: "default")
Summary: 2 tools checked, 0 diagnostics.
```

The exit code is `0` for a pass, `1` for a breaking change, and `2` for invalid input or, with `--strict`, a schema Toolseam cannot compare.

### Avoiding import-time side effects

`exportProviderManifest` itself never calls a model or opens network connections, **but importing your agent module in Node executes its top-level code** (and every module it imports). In a real backend, top-level code often validates environment variables, creates database or SDK clients, registers telemetry, or boots a server.

- **Primary pattern (recommended):** separate pure tool and agent definitions (a module with only `createTool(...)`, schemas, and optionally `new Agent(...)`) from runtime initialization (server bootstrap, database connections, env guards). Your exporter script imports only the pure definitions module. If your `Agent` constructor itself needs runtime storage or clients, export the plain tool record and pass `exportProviderManifest({ tools, ...metadata })` instead of `{ agent }`. See [section 7](#7-monorepo-adoption-with-pnpm-workspaces) for a runnable separation of `src/tools.ts` and `src/runtime.ts`.
- **Existing applications that validate env vars on import:** if a legacy module still checks `process.env` at import time and cannot be split immediately, test-only placeholder values may only be passed when you have verified the application safely allows them (for example, static presence or format checks). **Placeholders do not guarantee the absence of external side effects and are not a universal fix.** Distinguish safe static env checks from real runtime requirements (database pools, API clients, live credentials): if importing the module opens connections or initializes external SDKs, decouple the definitions from runtime startup instead of supplying fake env vars.

## 4. Backend with Microsoft Agent Framework (.NET)

A .NET agent describes each tool as an `AIFunctionDeclaration`. `examples/maf-dotnet` has a small exporter, `ToolsJsonExporter.cs`, that you copy into your agent project; it writes the generic tools-json format with the real argument and result schemas that .NET generates:

```csharp notest
File.WriteAllText("tools.json", ToolsJsonExporter.Export(tools));
```

*Not run here: it needs the .NET SDK. The .NET tests in `examples/maf-dotnet` run it, and the guide test starts from the committed fixture they keep identical to the exporter's output.* An invocable function becomes a `backend` tool, and a declaration-only tool (`AsDeclarationOnly()`) becomes a `frontend` tool. Turn the file into a provider manifest and run the same check against the same consumer:

```bash run seed=tools.json:examples/maf-dotnet/fixtures/tools.json
npx --no-install toolseam manifest --from tools-json tools.json \
  --producer-name booking-agent --producer-version 1.0.0 --build-id local \
  -o toolseam.provider.maf.json
npx --no-install toolseam check --provider toolseam.provider.maf.json --consumer toolseam.consumer.json --strict
```

```text output
✔ Toolseam Check Passed: all tools compatible (context: "default")
```

Both backends pass the same consumer: that is the point of the contract. Use either one as `toolseam.provider.json` in your project.

## 5. Check what the frontend really sends

The consumer manifest says what you intend to send. To check what CopilotKit actually puts on the wire, capture the `tools` of one AG-UI `RunAgentInput` (for example from the request body your runtime receives) and turn them into a manifest with `fromAgUiTools`:

```bash run
cat > run-agent-input.json <<'JSON'
{
  "threadId": "thread-1",
  "runId": "run-1",
  "messages": [],
  "state": {},
  "context": [],
  "forwardedProps": {},
  "tools": [
    {
      "name": "confirmBooking",
      "description": "Ask the user to confirm a booking",
      "parameters": {
        "$schema": "http://json-schema.org/draft-07/schema#",
        "type": "object",
        "properties": { "bookingId": { "type": "string" } },
        "required": ["bookingId"],
        "additionalProperties": false
      }
    }
  ]
}
JSON
```

```ts file=src/wire-manifest.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fromAgUiTools } from "@toolseam/core/ag-ui";
import { createProviderManifest } from "@toolseam/core/builders";

const input = JSON.parse(readFileSync("run-agent-input.json", "utf8")) as {
  tools: Parameters<typeof fromAgUiTools>[0];
};

const manifest = createProviderManifest({
  producer: { name: "booking-ui", version: "1.0.0", buildId: process.env.GIT_SHA || "local" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
  tools: fromAgUiTools(input.tools),
});

writeFileSync("toolseam.wire.json", `${JSON.stringify(manifest, null, 2)}\n`);
```

`fromAgUiTools` marks the tools `frontend` by default. The CLI does the same without code, and writes the same file:

```bash run
npx --no-install tsc --noEmit
npx --no-install tsx src/wire-manifest.ts
npx --no-install toolseam manifest --from ag-ui run-agent-input.json \
  --producer-name booking-ui --producer-version 1.0.0 --build-id local \
  -o toolseam.wire.cli.json
cmp toolseam.wire.json toolseam.wire.cli.json && echo "CLI and API output are identical"
npx --no-install toolseam check --provider toolseam.wire.json --consumer toolseam.consumer.frontend.json --strict
```

```text output
CLI and API output are identical
✔ Toolseam Check Passed: all tools compatible (context: "default")
Summary: 1 tools checked, 0 diagnostics.
```

## 6. Run it in CI

Add the scripts to `package.json`. `test:contracts` regenerates both manifests from code, so they cannot go stale, and then checks them:

```json merge=package.json
{
  "scripts": {
    "contracts:consumer": "tsx src/export-consumer.ts",
    "contracts:provider": "tsx src/export-provider.ts",
    "contracts:wire": "tsx src/wire-manifest.ts",
    "contracts:check": "toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict && toolseam check --provider toolseam.wire.json --consumer toolseam.consumer.frontend.json --strict",
    "test:contracts": "npm run contracts:consumer && npm run contracts:provider && npm run contracts:wire && npm run contracts:check"
  }
}
```

```bash run
npm run test:contracts
```

```text output
✔ Toolseam Check Passed: all tools compatible (context: "default")
```

Run it on every pull request. Any CI works; this is a GitHub Actions workflow:

```yaml file=.github/workflows/contracts.yml
name: Contracts
on: pull_request
jobs:
  contracts:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci
      - run: npm run test:contracts
```

`npm ci` installs the versions recorded in `package-lock.json` from npm, or from the committed `vendor/toolseam/` tarballs if you chose the prepublication path. The guide test parses this file and checks that every `run:` step is `npm ci` or a script above, and it runs `npm ci` and `npm run test:contracts` on a fresh copy of the project with an empty npm cache. If the backend and the frontend live in two repositories, each side generates its own manifest in its own CI; the check needs both files, so publish one of them (for example as a build artifact or a file in a shared repository) and run `toolseam check` where both are available. A shared-repository setup is not covered here.

### See it fail

Rename an argument on the backend, or, here, change what the frontend expects, and the check fails with exit code `1` and names the argument and the location:

```bash run expect-exit=1
node -e '
  const fs = require("node:fs");
  const consumer = JSON.parse(fs.readFileSync("toolseam.consumer.json", "utf8"));
  consumer.requires[0].expectedParameters.properties.city = { type: "integer" };
  fs.writeFileSync("broken.consumer.json", JSON.stringify(consumer));
'
npx --no-install toolseam check --provider toolseam.provider.json --consumer broken.consumer.json --strict
```

```text output
✖ Toolseam Check Failed: 1 issue(s) detected (context: "default")
[SEAM-INPUT-003] getWeather
argument "city" type is incompatible.
```

## 7. Monorepo adoption with pnpm workspaces

In a TypeScript monorepo managed with `pnpm` workspaces, the agent and the frontend live in separate packages with separate dependencies, while `toolseam check --strict` runs once at the workspace root:

```text notest
booking-workspace/
├── package.json                    # root: @toolseam/core (CLI) + root check scripts
├── pnpm-workspace.yaml             # packages: ["apps/*"]
└── apps/
    ├── agent/                      # @example/agent: Mastra agent + @toolseam/mastra
    │   ├── package.json
    │   ├── tsconfig.json
    │   └── src/
    │       ├── tools.ts            # pure tool & agent definitions (safe to import in CI)
    │       ├── runtime.ts          # env validation & startup (never imported by exporter)
    │       └── export-provider.ts  # writes apps/agent/toolseam.provider.json
    └── web/                        # @example/web: UI + @toolseam/core (builders)
        ├── package.json
        ├── tsconfig.json
        └── src/
            ├── tool-contracts.ts   # pure UI-free contracts (shared by UI and exporter)
            ├── weather-panel.tsx   # React / CopilotKit renderer (never imported by exporter)
            └── export-consumer.ts  # writes apps/web/toolseam.consumer.json
```

*Not run: directory layout diagram showing where Toolseam packages, definitions, and generated manifests belong in a `pnpm` workspace.*

### Where to install each package

| Location | Package | Role |
| :--- | :--- | :--- |
| Workspace root (`package.json`) | `@toolseam/core` | Provides the `toolseam` CLI for `toolseam check --strict` across packages. |
| Agent package (`apps/agent`) | `@toolseam/mastra` | Exports `apps/agent/toolseam.provider.json` from the agent package's own Mastra tools. |
| Frontend package (`apps/web`) | `@toolseam/core` | Provides `@toolseam/core/builders` (`defineToolContract`, `createConsumerExpectations`) to export `apps/web/toolseam.consumer.json`. |

Install the published beta packages as exact development dependencies:

```bash notest
pnpm add --workspace-root --save-dev --save-exact @toolseam/core@1.0.0-beta.1
pnpm --filter @example/agent add --save-dev --save-exact @toolseam/mastra@1.0.0-beta.1
pnpm --filter @example/web add --save-dev --save-exact @toolseam/core@1.0.0-beta.1
```

*Not run by the guide test: the workspace verification below installs the prepublication tarballs built in section 1 so CI exercises the current checkout without depending on an unpublished npm version. Pin `1.0.0-beta.1` (or use `@next`) instead of relying on `latest`. Bounded Zod 3 and converter-less `3.25.76/v4` support exists in `@toolseam/core` on `main` (see [`packages/core/README.md`](../../packages/core/README.md#schema-compatibility)) and is not yet included in `1.0.0-beta.1` on npm.*

### Configure the workspace and scripts

Declare the workspace and package manifests. Each app generates its own manifest inside its package directory (`pnpm --filter ...`), and the workspace root runs `toolseam check --strict` against both files:

```yaml file=pnpm-workspace.yaml workspace
packages:
  - apps/*
```

```json file=package.json workspace
{
  "name": "booking-workspace",
  "private": true,
  "type": "module",
  "scripts": {
    "contracts:provider": "pnpm --filter @example/agent run contracts:provider",
    "contracts:consumer": "pnpm --filter @example/web run contracts:consumer",
    "contracts:check": "toolseam check --provider apps/agent/toolseam.provider.json --consumer apps/web/toolseam.consumer.json --strict",
    "test:contracts": "pnpm run contracts:provider && pnpm run contracts:consumer && pnpm run contracts:check"
  }
}
```

```json file=apps/agent/package.json workspace
{
  "name": "@example/agent",
  "private": true,
  "type": "module",
  "scripts": {
    "contracts:provider": "tsx src/export-provider.ts"
  }
}
```

```json file=apps/web/package.json workspace
{
  "name": "@example/web",
  "private": true,
  "type": "module",
  "scripts": {
    "contracts:consumer": "tsx src/export-consumer.ts"
  }
}
```

```json file=apps/agent/tsconfig.json workspace
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

```json file=apps/web/tsconfig.json workspace
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

To test the checkout's prepublication tarballs (packed into `vendor/toolseam/` in section 1), pin `@toolseam/core` in `pnpm-workspace.yaml` `overrides` so `@toolseam/mastra` resolves its `@toolseam/core` dependency to the local tarball rather than npm, then install into each workspace package:

```bash run workspace
CORE_TGZ=$(basename ./vendor/toolseam/toolseam-core-*.tgz)
MASTRA_TGZ=$(basename ./vendor/toolseam/toolseam-mastra-*.tgz)
printf "overrides:\n  '@toolseam/core': file:vendor/toolseam/%s\n" "$CORE_TGZ" >> pnpm-workspace.yaml
pnpm add --ignore-scripts --workspace-root --save-dev "./vendor/toolseam/$CORE_TGZ"
pnpm --filter @example/agent add --ignore-scripts --save-dev "../../vendor/toolseam/$MASTRA_TGZ" @mastra/core@^1.29.0 zod@^4 typescript tsx @types/node@^22
pnpm --filter @example/web add --ignore-scripts --save-dev "../../vendor/toolseam/$CORE_TGZ" zod@^4 typescript tsx @types/node@^22
```

### Agent package: separate pure definitions from runtime startup

Keep the Mastra tools and agent definition in `apps/agent/src/tools.ts` with no environment checks, database connections, or server bootstrap:

```ts file=apps/agent/src/tools.ts workspace
import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

export const getWeather = createTool({
  id: "getWeather",
  description: "Get the current weather for a city",
  inputSchema: z.object({
    city: z.string(),
    unit: z.enum(["Celsius", "Fahrenheit"]).default("Celsius"),
  }),
  outputSchema: z.object({
    city: z.string(),
    temperature: z.number(),
    unit: z.enum(["Celsius", "Fahrenheit"]),
  }),
  execute: async ({ city, unit }) => ({ city, temperature: 21.5, unit }),
});

export const confirmBooking = createTool({
  id: "confirmBooking",
  description: "Ask the user to confirm a booking",
  inputSchema: z.object({ bookingId: z.string() }),
  outputSchema: z.object({ confirmed: z.boolean() }),
});

export const bookingAgent = new Agent({
  id: "booking-agent",
  name: "Booking agent",
  instructions: "Help the user check the weather and confirm bookings.",
  model: "openai/gpt-4o-mini",
  tools: { getWeather, confirmBooking },
});
```

Keep environment validation and runtime initialization in a separate entry point (`apps/agent/src/runtime.ts`):

```ts file=apps/agent/src/runtime.ts workspace
import { bookingAgent } from "./tools.js";

if (!process.env.MODEL_API_KEY) {
  throw new Error("MODEL_API_KEY is required to start the agent runtime.");
}

export function startAgentRuntime() {
  return { agent: bookingAgent };
}
```

The provider exporter imports `./tools.js` — never `./runtime.js` — so CI generates `apps/agent/toolseam.provider.json` without secrets or external services:

```ts file=apps/agent/src/export-provider.ts workspace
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

### Web package: share backend-rendered tool contracts from a UI-free module

Keep the tool contracts and result schemas in `apps/web/src/tool-contracts.ts` (no React or JSX). Specify `executionSide: "backend"` explicitly for backend tools rendered in the UI, and **do not import visual/React components just to read schemas**:

```ts file=apps/web/src/tool-contracts.ts workspace
import { defineToolContract } from "@toolseam/core/builders";
import { z } from "zod";

export const weatherResultSchema = z.object({
  temperature: z.number(),
});

// Executed on the backend; the UI renders its result and declares the fields it reads.
export const getWeather = defineToolContract({
  name: "getWeather",
  executionSide: "backend",
  parameters: z.object({ city: z.string() }),
  returns: weatherResultSchema,
});

// Executed in the browser.
export const confirmBooking = defineToolContract({
  name: "confirmBooking",
  description: "Ask the user to confirm a booking",
  parameters: z.object({ bookingId: z.string() }),
  returns: z.object({ confirmed: z.boolean() }),
});
```

The React renderer imports `getWeather` and `weatherResultSchema` from `./tool-contracts.js` and registers the renderer with CopilotKit v2 `useRenderTool`:

```tsx file=apps/web/src/weather-panel.tsx workspace copilotkit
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
      if (status !== "complete") {
        return <p>Checking weather{parameters.city ? ` for ${parameters.city}` : ""}...</p>;
      }
      const parsed = parseWeatherResult(result);
      if (!parsed?.success) return <p>Weather unavailable</p>;
      return (
        <p>
          {parameters.city}: {parsed.data.temperature}°
        </p>
      );
    },
  });

  return null;
}
```

*Type-checked by the guide test against `@copilotkit/react-core@1.90.2`, React 19, and `@types/react`. Not executed because it renders in the browser; `apps/web/src/export-consumer.ts` never imports it.*

The consumer manifest generator imports only `./tool-contracts.js`, so it runs in plain Node with no DOM, JSX, or bundler configuration:

```ts file=apps/web/src/export-consumer.ts workspace
import { writeFileSync } from "node:fs";
import { createConsumerExpectations } from "@toolseam/core/builders";
import { confirmBooking, getWeather } from "./tool-contracts.js";

const expectations = createConsumerExpectations({
  consumer: { name: "booking-web", version: "1.0.0", buildId: process.env.GIT_SHA || "local" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
  requires: [getWeather.requirement, confirmBooking.requirement],
});

writeFileSync("toolseam.consumer.json", `${JSON.stringify(expectations, null, 2)}\n`);
```

### Generate in each package and check at the workspace root

Type-check both packages and run `pnpm run test:contracts` from the workspace root. Each generator runs inside its own package (`pnpm --filter ...`), and `toolseam check --strict` compares `apps/agent/toolseam.provider.json` with `apps/web/toolseam.consumer.json` at the root:

```bash run workspace
pnpm --filter @example/agent exec tsc --noEmit
pnpm --filter @example/web exec tsc --noEmit
pnpm run test:contracts
```

```text output workspace
✔ Toolseam Check Passed: all tools compatible (context: "default")
Summary: 2 tools checked, 0 diagnostics.
```

### Catch a breaking change in a backend-rendered tool

Rename `temperature` to `tempCelsius` in `apps/agent/src/tools.ts` without updating `apps/web/src/tool-contracts.ts`. Re-running `pnpm run test:contracts` regenerates the provider manifest and fails with exit code `1` and `SEAM-RESULT-002`:

```bash run expect-exit=1 workspace
node -e '
  const fs = require("node:fs");
  const file = "apps/agent/src/tools.ts";
  const source = fs.readFileSync(file, "utf8");
  const updated = source
    .replace("temperature: z.number()", "tempCelsius: z.number()")
    .replace("temperature: 21.5", "tempCelsius: 21.5");
  fs.writeFileSync(file, updated);
'
pnpm run test:contracts
```

```text output workspace
✖ Toolseam Check Failed: 1 issue(s) detected (context: "default")
[SEAM-RESULT-002] getWeather
consumer requires result field "temperature", which is missing in provider return schema.
```

## 8. Known limits

- **Zod `.nullable()` is not always comparable.** A nullable scalar (for example `z.string().nullable()`) becomes `"type": ["string", "null"]`, which Toolseam compares. A nullable object or enum becomes `anyOf: [{...}, {"type": "null"}]`, which Toolseam reports as `SEAM-SCHEMA-001` (exit `2` with `--strict`). Use `.optional()` for a field the agent may omit. A .NET nullable parameter is exported as `"type": ["integer", "null"]`, which Toolseam compares.

```bash run expect-exit=2
cat > nullable-tools.json <<'JSON'
[{
  "name": "getWeather",
  "executionSide": "backend",
  "parameters": {
    "type": "object",
    "properties": { "days": { "anyOf": [{ "type": "integer" }, { "type": "null" }] } }
  }
}]
JSON
cat > nullable-consumer.json <<'JSON'
{
  "schemaVersion": "1.0.0",
  "consumer": { "name": "booking-ui", "version": "1.0.0", "buildId": "local" },
  "protocolProfile": "ag-ui@0.1",
  "contextProfile": "default",
  "requires": [{ "toolName": "getWeather", "executionSide": "backend" }]
}
JSON
npx --no-install toolseam manifest --from tools-json nullable-tools.json \
  --producer-name x --producer-version 1.0.0 --build-id l -o nullable.provider.json
npx --no-install toolseam check --provider nullable.provider.json --consumer nullable-consumer.json --strict
```

```text output
[SEAM-SCHEMA-001] getWeather
unsupported construct
```

- The Mastra tools you export must have an `inputSchema` or an `execute`; a provider-run placeholder such as a web search tool makes `exportProviderManifest` throw.
- MAF for Python, and other backends, can use `toolseam manifest --from tools-json` with a file they write themselves. A ready-made exporter exists only for .NET.
- `toolseam check` compares schemas. It does not call a model, run an agent, or open a browser.
