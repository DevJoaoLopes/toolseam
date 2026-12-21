# @toolseam/core

> **Consumer-driven contract tests for the tools between an AI agent and the UI that executes or renders them.**
> Runs in CI and works for agents written in any language or framework.

[![CI](https://github.com/DevJoaoLopes/toolseam/actions/workflows/ci.yml/badge.svg)](https://github.com/DevJoaoLopes/toolseam/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/DevJoaoLopes/toolseam/blob/main/LICENSE)

The backend agent (Mastra, Microsoft Agent Framework, …) and the frontend (AG-UI, CopilotKit) evolve independently. When a tool's arguments or result change, the stream still answers HTTP 200 and the UI breaks silently. Toolseam applies consumer-driven contracts to agent tools: the backend publishes `toolseam.provider.json`, the frontend publishes `toolseam.consumer.json`, and `toolseam check` compares them in CI.

This package contains the `toolseam` CLI and the library (parsers, compatibility engine, reporters, manifest builders, `defineToolContract`, Standard JSON Schema and AG-UI helpers). The full documentation is in the **[project README](https://github.com/DevJoaoLopes/toolseam#readme)**.

## Install

Requires Node.js 22.12 or later. Install the published `1.0.0-beta.1` prerelease as an exact development dependency:

```bash
npm install --save-dev --save-exact @toolseam/core@1.0.0-beta.1
npx --no-install toolseam --version
```

The CLI should report `1.0.0-beta.1`. Use this exact pin for reproducible installs, or explicitly select `@toolseam/core@next` to try the current beta. Avoid relying on `latest`: npm can assign it to the first published version even when that version is a prerelease.

## Check

```json
{
  "scripts": {
    "test:contracts": "toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict"
  }
}
```

```bash
npx --no-install toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict
```

Keep `--no-install`: without it, if this package is not installed, `npx` fetches the unscoped `toolseam` package from npm, which this project does not publish.

```text
✔ Toolseam Check Passed: all tools compatible (context: "default")
```

| Exit | Meaning |
| :---: | :--- |
| `0` | Compatible within the supported checks |
| `1` | Breaking contract change |
| `2` | Invalid input, or (with `--strict`) a schema Toolseam cannot compare |

## Generate the manifests

- **Frontend:** `defineToolContract` (from `@toolseam/core/builders`) declares a tool once from a supported Zod 3 or Zod 4 schema, or another Standard JSON Schema; spread `tool` into CopilotKit and put `requirement` in `toolseam.consumer.json`.
- **Mastra backend:** `exportProviderManifest` from [`@toolseam/mastra`](https://www.npmjs.com/package/@toolseam/mastra).
- **.NET or any other backend:** export the tools as JSON and run `toolseam manifest --from tools-json`; for what the frontend really sends, `toolseam manifest --from ag-ui`.

For a complete walkthrough (Mastra or .NET backend, CopilotKit frontend, `toolseam check` in CI), see the [end-to-end guide](https://github.com/DevJoaoLopes/toolseam/blob/main/docs/guides/end-to-end.md).

### Schema compatibility

Zod is not a dependency or peer dependency of Toolseam. Projects that use direct JSON Schema, manifests, or another Standard JSON Schema implementation do not need Zod. For Zod consumers, the same builder preserves the original schema object and converts parameters as input and returns as output; no version-specific user code is needed.

The tested versions are Zod 3.25.76 (including its converter-less `/v4` snapshot), the Zod 3 subpath in Zod 4.6.7, and Zod 4.5.4 and 4.6.7. Other converter-less Zod 4 snapshots and earlier versions are not promised. Multiple installations can coexist. Tested compatibility is not a security recommendation: versions before 4.6.6 are affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).

The Zod 3 converter intentionally supports a limited JSON-value subset: objects (strip and strict; passthrough for input only), strings, numbers and booleans without checks or coercion, string enums, JSON primitive literals, arrays without length checks, nullable and optional values, and defaults (except a default wrapping an optional schema for output). Passthrough outputs and declared `__proto__` properties are rejected due to incompatible parsing and validation behavior. Unsupported nodes, checks, catchalls, effects, transforms and recursive schemas are rejected. Defaults affect requiredness; their values are not emitted as JSON Schema annotations. Default callbacks and other arbitrary user code cannot be proven equivalent or guaranteed to execute successfully by static inspection.

For Zod 3.25.76's converter-less `/v4` snapshot, the owned fallback is narrower: plain string, number, boolean and null values, optional fields, and nested strip or strict objects. Defaults are supported for input only. All output defaults are rejected, including inside optional wrappers: this snapshot returns default values without validating them against the inner schema, and static inspection cannot safely distinguish literal values from arbitrary callbacks. Other nodes, catchalls, checks, coercion, transforms, recursion and unknown definition fields are rejected. Multiple versions may be used in the same contract; mixing schema nodes from different versions inside the same fallback schema is not supported.

Zod 4 uses its native Standard JSON Schema conversion, with additional rejection of detected custom refinements (including function-form checks), transforms, coercion, regex flags, positioned `includes` checks, lazy schemas that cannot be safely inspected, declared `__proto__` keys, and output objects with passthrough or catchalls. A pipe is supported only when both stages are the same plain, unchecked string, number, boolean or null schema and the pipe itself has no checks; other pipes are rejected in both directions because native conversion can omit validation from one stage. This rejection is a behavior change for schemas previously converted with silent loss. Zod and JSON Schema have different expressive power; neither conversion success nor these checks prove universal equivalence or detect every arbitrary validation. Where a schema is rejected, use a supported schema or provide a direct JSON Schema through the existing manifest APIs. Some valid generated JSON Schema constructs, such as `anyOf` from nullable values, are not compared by Toolseam's compatibility engine and can yield an unknown result.

## Reference

- [Who it is for, when not to use it, and limits](https://github.com/DevJoaoLopes/toolseam#-who-it-is-for)
- [CLI reference and exit codes](https://github.com/DevJoaoLopes/toolseam#%EF%B8%8F-cli-reference)
- [Diagnostic codes](https://github.com/DevJoaoLopes/toolseam#-diagnostic-codes)
- [Programmatic API](https://github.com/DevJoaoLopes/toolseam#-programmatic-api)
- [Microsoft Agent Framework (.NET) example](https://github.com/DevJoaoLopes/toolseam/tree/main/examples/maf-dotnet)
- [Security policy](https://github.com/DevJoaoLopes/toolseam/blob/main/SECURITY.md)

## License

[MIT](https://github.com/DevJoaoLopes/toolseam/blob/main/LICENSE)
