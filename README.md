<p align="center">
  <img src="apps/website/public/mark.svg" width="140" height="140" alt="Toolseam">
</p>

<h1 align="center">Toolseam</h1>

<p align="center">
  Consumer-driven contract tests for the tools between an AI agent and the UI that executes or renders them.<br>
  Runs in CI. Works for agents written in any language or framework.
</p>

<p align="center">
  <a href="https://github.com/DevJoaoLopes/toolseam/actions/workflows/ci.yml"><img src="https://github.com/DevJoaoLopes/toolseam/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI Matrix: Node 22, 24"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.7-3178C6.svg?logo=typescript&logoColor=white" alt="TypeScript 5.7"></a>
</p>

---

## 💡 Why Toolseam?

The agent backend and the frontend evolve independently. A tool change can break the UI with no error anywhere: a renamed result field, a dropped property or a new required argument. The AG-UI stream still answers HTTP 200 and no network error is thrown, but the UI breaks: a widget renders empty, a frontend tool cannot run, an approval step never appears.

Toolseam applies **consumer-driven contracts** to these tools. The backend publishes what it provides, the frontend publishes what it needs, and `toolseam check` compares the two JSON manifests in CI, before deployment.

## 🎯 Who it is for

- Teams whose agent and UI live in different languages, repositories or deploy pipelines, where shared TypeScript types cannot help. For example, a .NET (Microsoft Agent Framework) or Python agent with a TypeScript frontend.
- UIs that render the results of backend tools (for example CopilotKit `useRenderTool`) and depend on the result shape.
- Frontend tools the agent relies on by name, execution side and approval flag (`useFrontendTool`, `requiresApproval`).

## 🧩 Supported today

| Source | How the manifest is produced |
| :--- | :--- |
| Mastra agent | [`@toolseam/mastra`](packages/mastra/README.md) (`exportProviderManifest`) |
| Microsoft Agent Framework (.NET) | C# exporter in [`examples/maf-dotnet`](examples/maf-dotnet) and `toolseam manifest --from tools-json` |
| Any other backend | Export the tools as JSON, then `toolseam manifest --from tools-json` |
| AG-UI `RunAgentInput` or `Tool[]` | `toolseam manifest --from ag-ui` |
| CopilotKit v2 frontend | `defineToolContract` from `@toolseam/core/builders` (Zod 4 or any Standard JSON Schema) |

There is no dedicated exporter for other frameworks yet (LangGraph, Pydantic AI, Google ADK, OpenAI Agents SDK and others). They work through `--from tools-json` if you can export their tools' JSON Schemas.

For field mappings, failure behavior, and conformance checks when writing an exporter or importer, see the [provider adapter contract](docs/specs/provider-adapters.md).

## 🚫 When not to use it

- **The agent and the UI share one TypeScript codebase with the Vercel AI SDK.** [`InferUITools`](https://sdk.vercel.ai/docs/reference/ai-sdk-ui/infer-ui-tools) already types tool inputs and outputs end to end.
- **You need to check that an endpoint implements the AG-UI protocol correctly.** Use [ag-ui-validate](https://github.com/langport-dev/ag-ui-validate).
- **You only need to detect changes in an MCP server's tool schemas, with no consumer side.** Use a producer snapshot tool such as [mcp-contracts](https://github.com/mcp-contracts/mcp-contracts).

## ⚠️ Limits

- Nested object and array **arguments** are not compared yet. They are reported as `SEAM-SCHEMA-001` (`unknown`), as are `$ref`, `not`, `if` and tuples. With `--strict`, this exits `2`.
- Toolseam compares the manifests you supply. It does not validate live traffic or prove that the code matches its manifest. Generate the manifests from code (see [Supported today](#-supported-today)) instead of writing them by hand.

---

## ⚡ Quickstart

### 1. Install

Install the published beta of `@toolseam/core` as an exact development dependency:

```bash
npm install --save-dev --save-exact @toolseam/core@1.0.0-beta.1
```

`1.0.0-beta.1` is a prerelease. Use the exact version for this Quickstart, or choose `@toolseam/core@next` to try the current beta. npm can assign `latest` on a package's first publish even when that version is a prerelease, so use an explicit version or tag.

### 2. Add Script and Check

Add contract testing to your `package.json` scripts:

```json
{
  "scripts": {
    "test:contracts": "toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict"
  }
}
```

Run the check:

```bash
npm run test:contracts
```

Or run the installed binary with `npx`:

```bash
npx --no-install toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict
```

Output:
```text
✔ Toolseam Check Passed: all tools compatible (context: "default")
  Producer Build: git-b101 | Consumer Build: git-c101

Summary: 3 tools checked, 0 diagnostics.
```

> [!WARNING]
> Keep `--no-install`. Without it, if `@toolseam/core` is not installed, `npx` downloads and runs the unscoped `toolseam` package from npm, which this project does not publish. For one-off runs, use the scoped `pnpm dlx` command below.

### Ad-hoc Execution

To check contracts without adding Toolseam to your project dependencies:

```bash
pnpm dlx @toolseam/core@1.0.0-beta.1 check \
  --provider toolseam.provider.json --consumer toolseam.consumer.json --strict
```

For a complete walkthrough (Mastra or .NET backend, CopilotKit frontend, `toolseam check` in CI), see the [end-to-end guide](https://github.com/DevJoaoLopes/toolseam/blob/main/docs/guides/end-to-end.md).

---

## 🔍 How It Works

Toolseam decouples teams through two lightweight, version-controlled JSON manifests:

```
┌─────────────────────────┐          ┌─────────────────────────┐
│ toolseam.provider.json  │          │ toolseam.consumer.json  │
│ (Backend Tool Manifest) │          │ (Frontend Expectations) │
└────────────┬────────────┘          └────────────┬────────────┘
             │                                    │
             └───────────► toolseam check ◄───────┘
                                 │
                     ┌───────────┴───────────┐
                     │ Exit 0: Pass          │
                     │ Exit 1: Breaking Diff │
                     │ Exit 2: Unknown/Error │
                     └───────────────────────┘
```

1. **`toolseam.provider.json`**: Published by the backend to declare provided tools, parameters, return schemas, and execution side (`backend` or `frontend`).
2. **`toolseam.consumer.json`**: Published by the frontend to declare required tools, expected parameters, and expected return structures.
3. **`toolseam check`**: Evaluates directional compatibility:
   - **Tool Presence**: Verifies required tools exist.
   - **Arguments**: Argument values flow from the provider schema to the consumer schema for both execution sides: every argument the consumer requires must be guaranteed, every enum value the provider allows must be accepted, and scalar types must be assignable. For a frontend tool (`executionSide: "frontend"`), an argument the provider declares but marks optional is a warning.
   - **Return Covariance**: Ensures the producer provides all fields expected by the UI.

> 💡 **Tip:** Generate the manifests from code with the exporters listed in [Supported today](#-supported-today). To have an AI coding assistant extract them from C# or TypeScript code, use the agent skill at [`skills/generate-contracts/SKILL.md`](skills/generate-contracts/SKILL.md).

---

## 🚦 CI/CD Integration

Add contract verification to your CI pipeline (e.g. GitHub Actions) with frozen dependency installation:

```yaml
- name: Install dependencies
  run: npm ci

- name: Verify Agent Interaction Contracts
  run: npm run test:contracts
```

Or run directly using the installed binary with `--strict`:

```yaml
- name: Install dependencies
  run: npm ci

- name: Verify Agent Interaction Contracts
  run: |
    npx --no-install toolseam check \
      --provider ./apps/backend/toolseam.provider.json \
      --consumer ./apps/frontend/toolseam.consumer.json \
      --format junit \
      --output test-results/toolseam.xml \
      --strict
```

### Exit Codes

| Exit Code | Status | Meaning |
| :---: | :--- | :--- |
| **`0`** | `PASS` | All tools and schemas are fully compatible within supported checks (warnings allowed). |
| **`1`** | `FAIL` | Breaking contract change detected (CI build should fail). |
| **`2`** | `ERROR` | Invalid input: missing or unreadable manifest files, malformed JSON, a manifest the parser rejects (unknown key, wrong type, `schemaVersion` major other than `1`), an unknown command or option, an unsupported `--format`, or a report that cannot be written. |
| **`2`** | `INCONCLUSIVE` | Schema contains constructs the checker does not compare (`SEAM-SCHEMA-001`) under `--strict`. Without `--strict`, exits 0. |

Warnings never fail the check, with or without `--strict`: a report with only warnings exits `0`.

---

## 🛠️ CLI Reference

```bash
toolseam check --provider <path> --consumer <path> [options]
```

| Option | Description | Default |
| :--- | :--- | :--- |
| `-p, --provider <path>` | Path to provider manifest (`toolseam.provider.json`) | *required* |
| `-c, --consumer <path>` | Path to consumer expectations (`toolseam.consumer.json`) | *required* |
| `--context <profile>` | Context profile to evaluate. When set, it must equal the `contextProfile` of both manifests | the manifests' `contextProfile` |
| `-f, --format <format>` | Output format: `terminal`, `json`, `junit` | `terminal` |
| `-o, --output <path>` | Write report to file (creates directories automatically) | stdout |
| `--strict` | Treat unknown/inconclusive schemas as failure (exit code 2) | `false` |

---

### Generate a manifest from a tool list

```bash
toolseam manifest --from <tools-json|ag-ui> <input.json> [options]
```

`toolseam manifest` writes a provider manifest from a JSON file of tool definitions, so you can export tools from any stack and keep `toolseam check` in CI. It exits `2` (and writes nothing) when the input is invalid.

- `--from tools-json`: an array of tools, or an object with a `tools` array. Each tool has `name`, `description?`, `executionSide`, `parameters` (a JSON Schema object), `returns?` (`{ format?, schema? }`) and `requiresApproval?`. The object form can also carry `producer`, `protocolProfile`, `contextProfile` and `schemaVersion`.
- `--from ag-ui`: an AG-UI `Tool[]`, or a `RunAgentInput` with a `tools` array. Tools default to `frontend`.

| Option | Description | Default |
| :--- | :--- | :--- |
| `--execution-side <side>` | `backend` or `frontend`, for tools without one. Required for `tools-json` tools that do not set `executionSide` | `frontend` for `ag-ui` |
| `--producer-name`, `--producer-version`, `--build-id` | Producer metadata; override the file. All three are required, from flags or from the file | none |
| `--protocol-profile <profile>` | Protocol profile | `"ag-ui@0.1"` |
| `--context-profile <profile>` | Context profile | `"default"` |
| `--side <side>` | Manifest to generate; only `provider` is supported | `"provider"` |
| `-o, --output <path>` | Write the manifest to a file (creates directories automatically) | stdout |

```bash
toolseam manifest --from ag-ui run-agent-input.json \
  --producer-name booking-agent --producer-version 1.0.0 --build-id "$GIT_SHA" \
  -o toolseam.provider.json
```

---

## 📦 Programmatic API

Toolseam can also be imported as a library in Node.js / TypeScript:

```typescript
import { parseProviderManifest, parseConsumerExpectations } from "@toolseam/core/contracts";
import { evaluateCompatibility } from "@toolseam/core/core";
import { formatTerminalReport } from "@toolseam/core/reporters";

const provider = parseProviderManifest(providerJsonContent);
const consumer = parseConsumerExpectations(consumerJsonContent);

if (provider.ok && consumer.ok) {
  const report = evaluateCompatibility(provider.data, consumer.data);
  console.log(formatTerminalReport(report));
  
  if (report.status === "fail") {
    process.exit(1);
  }
}
```

---

### Manifest builders

The builders construct the same manifests in TypeScript, with an explicit return type. Tool lists can be declared with `as const satisfies`:

```typescript
import {
  createConsumerExpectations,
  createProviderManifest,
  toolFromJsonSchema,
} from "@toolseam/core/builders";
import type { ToolDescriptor } from "@toolseam/core/contracts";

const tools = [
  toolFromJsonSchema({
    name: "searchDocuments",
    executionSide: "backend",
    parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    returns: { format: "json", schema: { type: "object", properties: { title: { type: "string" } } } },
  }),
] as const satisfies readonly ToolDescriptor[];

const provider = createProviderManifest({
  producer: { name: "backend", version: "1.0.0", buildId: "b1" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
  tools,
});
```

`createConsumerExpectations` follows the same pattern for `toolseam.consumer.json`. `schemaVersion` defaults to `"1.0.0"`. `toolFromJsonSchema` defaults omitted `returns` to `{ format: "json" }` and fills a missing `parameters.type` as `"object"`. It throws a `TypeError` if `parameters.type` is present and is not `"object"`.

### Standard JSON Schema

Convert a Standard JSON Schema (`~standard.jsonSchema`) value to a JSON Schema object targeting draft-07. The result uses the same `Result` type as the parsers: `{ ok: true, data }` or `{ ok: false, errors }`. Conversion failures (for example `z.date()`) are not thrown.

```typescript
import { toJsonSchema } from "@toolseam/core/standard-schema";
import { z } from "zod";

const schema = z.object({
  city: z.string(),
  units: z.enum(["c", "f"]).default("c"),
});

const input = toJsonSchema(schema, "input");
const output = toJsonSchema(schema, "output");
// input.ok && input.data.required → ["city"]
// output.ok && output.data.required → ["city", "units"]
```

`io: "input"` and `io: "output"` follow the vendor converter. A schema that only implements Standard Schema validation, without `~standard.jsonSchema`, returns an error result.

### AG-UI tools

`fromAgUiTools` maps the AG-UI `Tool` list (`RunAgentInput.tools`) to `ToolDescriptor[]`. The core does not depend on `@ag-ui/core`: the parameter type is structural, so the AG-UI `Tool` type is accepted as is.

```typescript
import { fromAgUiTools } from "@toolseam/core/ag-ui";

const tools = fromAgUiTools(input.tools); // executionSide: "frontend"
const backendTools = fromAgUiTools(listedByAgent, { executionSide: "backend" });
```

AG-UI tools are supplied by the client, so `executionSide` defaults to `"frontend"`. A missing, `null` or empty `parameters` becomes `{ type: "object", properties: {} }`; `metadata` is ignored; `returns` is `{ format: "json" }`. A `parameters` value that is not a JSON Schema object throws a `TypeError`.

### Microsoft Agent Framework (.NET)

A C# exporter turns the `AIFunctionDeclaration` tools of an MAF agent (name, description, argument and return JSON Schema) into the tools-json format that `toolseam manifest --from tools-json` reads. See [`examples/maf-dotnet`](https://github.com/DevJoaoLopes/toolseam/tree/main/examples/maf-dotnet).

### Frontend tool contracts

`defineToolContract` declares a tool once, from a Zod 4 (or any Standard JSON Schema) schema. It returns the config that CopilotKit's v2 hooks accept and the `ConsumerRequirement` for `toolseam.consumer.json`.

```tsx
import { createConsumerExpectations, defineToolContract } from "@toolseam/core/builders";
import { useFrontendTool } from "@copilotkit/react-core/v2";
import { z } from "zod";

export const getWeather = defineToolContract({
  name: "getWeather",
  description: "Get the weather for a city",
  parameters: z.object({ city: z.string() }),
  returns: z.object({ temperature: z.number() }),
});

function Weather() {
  useFrontendTool({
    ...getWeather.tool,
    handler: async ({ city }) => ({ temperature: await lookup(city) }),
  });
  return null;
}

export const consumer = createConsumerExpectations({
  consumer: { name: "web", version: "1.0.0", buildId: "c1" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
  requires: [getWeather.requirement],
});
```

For a backend tool that the UI only renders, pass `executionSide: "backend"` and spread `tool` into `useRenderTool` together with `render`. `parameters` is converted with `io: "input"` and `returns` with `io: "output"`. A schema that cannot be converted, or `parameters` that is not an object schema, throws a `TypeError` when the contract is defined.

### Mastra agents

The `@toolseam/mastra` package exports a provider manifest straight from a Mastra agent's tools, with `@mastra/core` as a peer dependency:

```typescript
import { exportProviderManifest } from "@toolseam/mastra";

const manifest = await exportProviderManifest({
  agent,
  producer: { name: "backend", version: "1.0.0", buildId: "b1" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
});
```

See [`packages/mastra`](packages/mastra/README.md) for how tools are mapped.

## 📋 Diagnostic Codes

| Code | Severity | Description |
| :--- | :--- | :--- |
| **`SEAM-TOOL-001`** | `error` | Required tool is missing from the provider manifest (not reported when the requirement sets `fallbackPolicy: "silent-ignore"`). |
| **`SEAM-TOOL-002`** | `error` | Tool execution side mismatch (e.g., backend vs frontend). |
| **`SEAM-CONTEXT-001`** | `error` | Provider and consumer manifests declare different `contextProfile` values, or `--context` differs from them. |
| **`SEAM-PROTOCOL-001`** | `error` | Provider and consumer manifests declare different `protocolProfile` values. |
| **`SEAM-APPROVAL-001`** | `error` | The consumer sets `expectedRequiresApproval` and the provider's `requiresApproval` (default `false`) differs. |
| **`SEAM-INPUT-001`** | `error` / `warning` | The consumer requires an argument the provider does not guarantee. For a frontend tool whose provider declares the argument as optional, this is a `warning`. |
| **`SEAM-INPUT-002`** | `error` | Parameter enum mismatch: every value the provider allows must be in the consumer's enum. |
| **`SEAM-INPUT-003`** | `error` | Parameter scalar type mismatch (the provider's type must be assignable to the consumer's, e.g. `integer` to `number`). |
| **`SEAM-RESULT-001`** | `error` | Result root type mismatch or missing structured return schema (covariance). |
| **`SEAM-RESULT-002`** | `error` | Required result property missing from provider return schema (covariance). |
| **`SEAM-RESULT-003`** | `error` | Result property scalar type or enum incompatible with consumer expectation (covariance): every value the provider can return must be accepted. Optional properties are compared when the provider declares them. |
| **`SEAM-RESULT-004`** | `error` | Result format mismatch (e.g. json vs text). |
| **`SEAM-SCHEMA-001`** | `unknown` | Schema contains a construct outside the safe subset (e.g., `not`, `$ref`, `if`, tuples), or one the checker does not compare yet: nested object or array arguments. |

A consumer requirement can also set `fallbackPolicy` (`"fail-fast"`, the default, or `"silent-ignore"`, which accepts a missing tool but not an incompatible one) and `expectedRequiresApproval` (a boolean compared with the provider's `requiresApproval`; omit it to skip the check). `defineToolContract` accepts `requiresApproval` and writes it as `expectedRequiresApproval`.

---

## 🛠️ Contributing / Local Development

For developing Toolseam itself, this repository uses pnpm workspaces (Node >= 22.12, pnpm >= 10.26.1):

```bash
git clone https://github.com/DevJoaoLopes/toolseam.git
cd toolseam
pnpm install --frozen-lockfile
pnpm build:core
pnpm test
pnpm dev:web
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [website deployment](docs/deployment/website.md) for details.

---

## 📄 License

MIT © [João Victor Lopes](https://github.com/DevJoaoLopes)
