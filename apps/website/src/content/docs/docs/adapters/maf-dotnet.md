---
title: Microsoft Agent Framework (.NET)
description: Export AIFunctionDeclaration schemas from a .NET Microsoft Agent Framework agent using ToolsJsonExporter.cs and toolseam manifest.
---

A Microsoft Agent Framework (MAF) agent in .NET represents each tool as an `AIFunctionDeclaration` (`Microsoft.Extensions.AI`) exposing `Name`, `Description`, `JsonSchema` (arguments), and `ReturnJsonSchema` (result).

Toolseam provides a self-contained C# exporter in [`examples/maf-dotnet`](https://github.com/DevJoaoLopes/toolseam/tree/main/examples/maf-dotnet) that serializes those real .NET schemas into Toolseam's generic `tools-json` format. There is no NuGet package to install: copy [`ToolsJsonExporter.cs`](https://github.com/DevJoaoLopes/toolseam/blob/main/examples/maf-dotnet/ToolseamToolsExport/ToolsJsonExporter.cs) into your agent project.

## Requirements

- .NET SDK 10 (with `Microsoft.Extensions.AI.Abstractions` 11.0.1+)
- Node.js `22.12+` for running `toolseam manifest` and `toolseam check` in CI

## 1. Export `tools.json` from your .NET agent

Pass the `AITool` collection you register on your agent (or `ChatOptions.Tools`) to `ToolsJsonExporter.Export`:

```csharp
File.WriteAllText("tools.json", ToolsJsonExporter.Export(tools));
```

### How .NET tools are mapped

- **Backend tools:** an invocable `AIFunction` (e.g. `AIFunctionFactory.Create(...)`) is exported with `"executionSide": "backend"`.
- **Frontend tools:** a declaration-only tool (`AIFunctionFactory.Create(...).AsDeclarationOnly()`) is exported with `"executionSide": "frontend"`, representing a client-executed tool.
- **Nullable parameters:** .NET emits `"type": ["integer", "null"]` for nullable scalars, which Toolseam compares directly.
- **Fail-fast validation:** non-function tools (such as `HostedWebSearchTool`), duplicate or blank names, and unsupported schema roots throw an `ArgumentException` before writing any JSON.

The exporter reads declarations statically — it never invokes your functions or calls a model.

## 2. Normalize and check in CI

Convert `tools.json` into a standard `toolseam.provider.json` manifest and validate it against your frontend's `toolseam.consumer.json`:

```bash
npx --no-install toolseam manifest --from tools-json tools.json \
  --producer-name my-dotnet-agent \
  --producer-version 1.0.0 \
  --build-id "$GIT_SHA" \
  -o toolseam.provider.json

npx --no-install toolseam check \
  --provider toolseam.provider.json \
  --consumer toolseam.consumer.json \
  --strict
```

## Conformance

The `examples/maf-dotnet/ToolseamToolsExport.Tests` xUnit suite runs in CI on every commit, regenerating `fixtures/tools.json`, invoking the compiled `toolseam` CLI, and asserting identical provider manifests against the shared conformance corpus used by Mastra and Python.

- [End-to-End Guide](/docs/end-to-end/)
- [Mastra adapter](/docs/adapters/mastra/)
- [AI SDK, Python & tools-json](/docs/adapters/ai-sdk-and-python/)
