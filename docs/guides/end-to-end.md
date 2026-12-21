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

`pnpm test:docs` (`scripts/docs/guide.test.mjs`) verifies this guide in a clean project using tarballs built from the checkout. Blocks marked below as "not run" say why.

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

// A tool the agent runs: the UI renders its result, so the UI states what it reads.
export const getWeather = defineToolContract({
  name: "getWeather",
  executionSide: "backend",
  parameters: z.object({ city: z.string() }),
  returns: z.object({ temperature: z.number() }),
});
```

Register the frontend tool with CopilotKit v2. The handler arguments are typed from the Zod schema:

```tsx file=src/booking-tools.tsx copilotkit
import { useFrontendTool } from "@copilotkit/react-core/v2";
import { confirmBooking } from "./frontend-tools.js";

export function BookingTools() {
  useFrontendTool({
    ...confirmBooking.tool,
    handler: async ({ bookingId }) => ({ confirmed: bookingId.length > 0 }),
  });
  return null;
}
```

*This block is type-checked by the guide test in a separate project with `@copilotkit/react-core@1.90.2`, React 19 and `@types/react`. It is not executed, because it needs a browser.* Toolseam has no CopilotKit dependency: `tool` has the shape `useFrontendTool` accepts.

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

## 7. Known limits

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
