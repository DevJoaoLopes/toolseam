---
title: Diagnostic codes
description: Standardized diagnostic codes emitted by toolseam check for breaking schema drifts, missing capabilities, or unsupported constructs.
---

Toolseam emits standardized diagnostic codes to report breaking schema drifts, missing capabilities, or unsupported constructs:

| Code | Severity | Description |
| --- | --- | --- |
| `SEAM-TOOL-001` | Error | Required tool missing in provider manifest (not reported with `fallbackPolicy: "silent-ignore"`). |
| `SEAM-TOOL-002` | Error | Execution side mismatch (e.g. backend vs frontend). |
| `SEAM-CONTEXT-001` | Error | Provider and consumer manifests declare different `contextProfile` values, or `--context` differs from them. |
| `SEAM-PROTOCOL-001` | Error | Provider and consumer manifests declare different `protocolProfile` values. |
| `SEAM-APPROVAL-001` | Error | The consumer sets `expectedRequiresApproval` and the provider's `requiresApproval` (default false) differs. |
| `SEAM-INPUT-001` | Error / Warning | The consumer requires an argument the provider does not guarantee. A warning for a frontend tool whose provider declares the argument as optional. |
| `SEAM-INPUT-002` | Error | Parameter enum mismatch: every value the provider allows must be in the consumer's enum. |
| `SEAM-INPUT-003` | Error | Parameter scalar type mismatch (the provider's type must be assignable to the consumer's). |
| `SEAM-RESULT-001` | Error | Result root type mismatch or missing return schema. |
| `SEAM-RESULT-002` | Error | Required result field is missing from provider return schema. |
| `SEAM-RESULT-003` | Error | Result field scalar type or enum is incompatible (optional fields are compared when the provider declares them). |
| `SEAM-RESULT-004` | Error | Result format mismatch (e.g. json vs text). |
| `SEAM-SCHEMA-001` | Unknown | Schema contains unsupported constructs (e.g. `not`, `$ref`, `if`, tuples) or ones the checker does not compare yet (nested object or array arguments). |

- [Guarantees & Limits](/docs/guarantees-and-limits/)
- [End-to-End Guide](/docs/end-to-end/)
- [Explore the source and full CLI reference ↗](https://github.com/DevJoaoLopes/toolseam)
