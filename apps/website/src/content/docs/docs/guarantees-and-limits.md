---
title: Guarantees & Limits
description: What Toolseam proves in CI, why --strict fails closed with exit 2, when not to use Toolseam, and current schema boundaries.
---

Toolseam is designed as a **fail-closed CI contract gate**. If the evaluator cannot prove two schemas are compatible within its supported rules, `--strict` exits with code `2` instead of returning a false green check.

## When to use Toolseam (and when not to)

### Use Toolseam when
- **Your agent and UI cannot share compile-time types:** separate languages (`.NET`, Python, Go + React), separate repositories, or independent deploy pipelines.
- **Your UI renders backend tool outputs:** a renamed or dropped property still returns `HTTP 200` on the stream while leaving widgets blank.
- **Your agent calls frontend tools or requires human approval:** mismatches in `executionSide`, allowed argument `enum` values, or `requiresApproval` break browser execution and safety flows.

### Skip Toolseam when
- **Single TypeScript monorepo with Vercel AI SDK:** [`InferUITools`](https://sdk.vercel.ai/docs/reference/ai-sdk-ui/infer-ui-tools) already types inputs and outputs end to end.
- **Wire-level AG-UI protocol verification:** use [`ag-ui-validate`](https://github.com/langport-dev/ag-ui-validate) to test protocol framing and event sequencing.
- **Producer-only MCP server snapshots:** use [`mcp-contracts`](https://github.com/mcp-contracts/mcp-contracts) when there is no UI consumer expectation side.

## What Toolseam guarantees

1. **Zero LLM calls, deterministic in milliseconds:** runs as a `devDependency` with no API keys, no browser launch, and zero production bundle overhead.
2. **Tool presence & fallback policy (`SEAM-TOOL-001`, `SEAM-TOOL-002`):** verifies required tools exist and match `executionSide` (`backend` vs `frontend`). Setting `fallbackPolicy: "silent-ignore"` on a requirement permits a missing tool while still failing if the tool exists with an incompatible contract.
3. **Approval gates (`SEAM-APPROVAL-001`):** when the consumer declares `expectedRequiresApproval`, the provider's `requiresApproval` (default `false`) must match exactly.
4. **Directional argument compatibility (`SEAM-INPUT-001..003`):**
   - Every required argument read by the consumer must be guaranteed by the provider.
   - For `frontend` tools, an argument the provider declares as optional emits a `warning` rather than silently disappearing.
   - Every `enum` value the provider allows must be accepted by the consumer; scalar types must be assignable (e.g. `integer` → `number`).
5. **Return covariance (`SEAM-RESULT-001..004`):** the provider must deliver every required return field, matching format (`json` vs `text`) and compatible scalar/enum types. Extra optional fields added by the provider do not break consumers.
6. **Protocol & context alignment (`SEAM-PROTOCOL-001`, `SEAM-CONTEXT-001`):** prevents comparing manifests built for different profiles.

## Fail-closed `--strict` mode & current limits

Toolseam explicitly reports what it cannot prove as `SEAM-SCHEMA-001` (`unknown` status). With `--strict`, this exits **`2`** (never `0`).

Current verified boundaries:
- **Nested object and array arguments:** not compared yet; reported as `SEAM-SCHEMA-001`.
- **Advanced JSON Schema keywords:** `$ref`, `not`, `if`/`then`/`else`, `oneOf`/`anyOf`, and tuple `items` are reported as `SEAM-SCHEMA-001`.
- **Zod `.nullable()`:** nullable scalars (e.g. `z.string().nullable()`) become `"type": ["string", "null"]` and are compared. Nullable objects or enums emit `anyOf: [{...}, {"type": "null"}]`, which triggers `SEAM-SCHEMA-001` under `--strict` — prefer `.optional()` when a field may be omitted.
- **Static manifest boundary:** `toolseam check` compares the manifests you generate; it does not inspect live network traffic or prove that unexported code matches a hand-edited file. Always generate manifests from code in CI.

- [Diagnostic codes reference](/docs/diagnostics/)
- [End-to-End Guide](/docs/end-to-end/)
