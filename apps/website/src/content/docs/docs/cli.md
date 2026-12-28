---
title: Toolseam CLI
description: Install the Toolseam CLI and use it to generate provider manifests and check AI agent tool contracts in CI.
---

The [`@toolseam/core` npm package](https://www.npmjs.com/package/@toolseam/core) includes the `toolseam` command. It runs as a development dependency on Node.js 22.12.0 or later. Follow the [quickstart installation](/docs/#install) for the exact release to pin.

## Check a contract

Run this command from the project that installed Toolseam:

```sh
npx --no-install toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict --format json
```

Give the CLI the [provider manifest](/schemas/provider.schema.json) describing what the agent offers and the [consumer manifest](/schemas/consumer.schema.json) describing what the UI requires. For a smoke check, download the [provider example](/examples/provider.json) and [consumer example](/examples/consumer.json).

`--format json` writes a compatibility report to stdout. Use `--output <file>` to write the report to disk or `--format junit` for CI test-report integrations. Input and command errors are written to stderr.

| Exit code | Meaning with `--strict` |
| --- | --- |
| `0` | Compatible within the supported checks. |
| `1` | A breaking contract change was detected. |
| `2` | The command or input failed, or the comparison was inconclusive. |

Check [diagnostic codes](/docs/diagnostics/) for remediation and [guarantees and limits](/docs/guarantees-and-limits/) for unsupported schema constructs.

## Generate a provider manifest

Use `toolseam manifest --from tools-json` with exported tool definitions or `toolseam manifest --from ag-ui` with an AG-UI tool list or recorded `RunAgentInput`. Follow the [adapter guide](/docs/adapters/ai-sdk-and-python/) for the input shape and the producer metadata flags. Generate the consumer manifest from what the UI executes or renders, as shown in the [end-to-end guide](/docs/end-to-end/).

## TypeScript package reference

See the [core package reference](https://github.com/DevJoaoLopes/toolseam/tree/main/packages/core) for the TypeScript import paths and builders. The [agent index](/llms.txt) collects the CLI, adapters, schemas, and examples in a single text file.
