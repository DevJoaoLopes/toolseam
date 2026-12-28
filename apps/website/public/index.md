# Toolseam

Toolseam is an open-source CLI for tool contract testing between AI agents and UIs. It compares what the agent provides with what the UI needs to execute a tool or render its result. Teams run the check locally or in CI, before deploying either side.

## When to use Toolseam

- The agent and UI use different languages, repositories, or deployment pipelines and cannot share compile-time types.
- UI widgets render backend tool results and need to detect changes to required arguments or result fields.
- The agent depends on browser tools or approval flows and needs to catch changes to execution side or approval requirements.

Toolseam compares the provider and consumer manifests you supply. For live behavior, keep end-to-end tests for your application. Read [Guarantees and limits](/docs/guarantees-and-limits/) to see which schema shapes the checker supports.

## Get started

Follow the [quickstart](/docs/#install) to install the pinned release of [@toolseam/core](https://www.npmjs.com/package/@toolseam/core) as a development dependency. Generate the two manifests from your application's source, then run:

```sh
npx --no-install toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json --strict
```

The [CLI reference](/docs/cli/) explains how to request a JSON report and handle exit codes. The [agent index](/llms.txt) links to adapters, examples, schemas, and the verified release metadata.
