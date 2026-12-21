import type { ConsumerExpectations, ProviderManifest } from "@toolseam/core/contracts";

export type WorkbenchScenarioId = "result-drift" | "approval-drift" | "input-drift" | "in-sync";

export interface WorkbenchCodeLine {
  text: string;
  tone?: "muted" | "fail" | "pass";
}

export interface WorkbenchScenario {
  id: WorkbenchScenarioId;
  label: string;
  badge: string;
  status: "pass" | "fail";
  exitCode: 0 | 1;
  expectedCode?: string;
  cliMessage: string;
  cliMeta: string;
  provider: ProviderManifest;
  consumer: ConsumerExpectations;
  providerLines: readonly WorkbenchCodeLine[];
  consumerLines: readonly WorkbenchCodeLine[];
}

const baseProducer = { name: "store-agent", version: "1.0.0", buildId: "backend-1042" } as const;
const baseConsumer = { name: "store-ui", version: "1.0.0", buildId: "frontend-1042" } as const;

export const workbenchScenarios: readonly WorkbenchScenario[] = [
  {
    id: "result-drift",
    label: "Result drift",
    badge: "FAIL · exit 1",
    status: "fail",
    exitCode: 1,
    expectedCode: "SEAM-RESULT-002",
    cliMessage: "SEAM-RESULT-002 · getOrder: missing required result field total",
    cliMeta: "1 tool checked · 1 error",
    provider: {
      schemaVersion: "1.0.0",
      producer: baseProducer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      tools: [
        {
          name: "getOrder",
          executionSide: "backend",
          parameters: {
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          },
          returns: {
            format: "json",
            schema: {
              type: "object",
              properties: { id: { type: "string" }, amount: { type: "number" } },
              required: ["id", "amount"],
            },
          },
        },
      ],
    },
    consumer: {
      schemaVersion: "1.0.0",
      consumer: baseConsumer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      requires: [
        {
          toolName: "getOrder",
          executionSide: "backend",
          expectedParameters: {
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          },
          expectedReturns: {
            format: "json",
            schema: {
              type: "object",
              properties: { id: { type: "string" }, total: { type: "number" } },
              required: ["id", "total"],
            },
          },
        },
      ],
    },
    providerLines: [
      { text: '"name": "getOrder", "executionSide": "backend",', tone: "muted" },
      { text: '"returns": { "format": "json", "schema": {', tone: "muted" },
      { text: '  "properties": {', tone: "muted" },
      { text: '    "id": { "type": "string" },' },
      { text: '    "amount": { "type": "number" }', tone: "fail" },
      { text: '  }, "required": ["id", "amount"] } }', tone: "fail" },
    ],
    consumerLines: [
      { text: '"toolName": "getOrder", "executionSide": "backend",', tone: "muted" },
      { text: '"expectedReturns": { "format": "json", "schema": {', tone: "muted" },
      { text: '  "properties": {', tone: "muted" },
      { text: '    "id": { "type": "string" },' },
      { text: '    "total": { "type": "number" }', tone: "fail" },
      { text: '  }, "required": ["id", "total"] } }', tone: "fail" },
    ],
  },
  {
    id: "approval-drift",
    label: "Approval drift",
    badge: "FAIL · exit 1",
    status: "fail",
    exitCode: 1,
    expectedCode: "SEAM-APPROVAL-001",
    cliMessage: "SEAM-APPROVAL-001 · refundOrder: expected requiresApproval=true",
    cliMeta: "1 tool checked · 1 error",
    provider: {
      schemaVersion: "1.0.0",
      producer: baseProducer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      tools: [
        {
          name: "refundOrder",
          executionSide: "frontend",
          requiresApproval: false,
          parameters: {
            type: "object",
            properties: { orderId: { type: "string" } },
            required: ["orderId"],
          },
          returns: { format: "json" },
        },
      ],
    },
    consumer: {
      schemaVersion: "1.0.0",
      consumer: baseConsumer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      requires: [
        {
          toolName: "refundOrder",
          executionSide: "frontend",
          expectedRequiresApproval: true,
          expectedParameters: {
            type: "object",
            properties: { orderId: { type: "string" } },
            required: ["orderId"],
          },
        },
      ],
    },
    providerLines: [
      { text: '"name": "refundOrder",', tone: "muted" },
      { text: '"executionSide": "frontend",' },
      { text: '"requiresApproval": false,', tone: "fail" },
      { text: '"parameters": {', tone: "muted" },
      { text: '  "properties": { "orderId": { "type": "string" } },' },
      { text: '  "required": ["orderId"] }', tone: "muted" },
    ],
    consumerLines: [
      { text: '"toolName": "refundOrder",', tone: "muted" },
      { text: '"executionSide": "frontend",' },
      { text: '"expectedRequiresApproval": true,', tone: "fail" },
      { text: '"expectedParameters": {', tone: "muted" },
      { text: '  "properties": { "orderId": { "type": "string" } },' },
      { text: '  "required": ["orderId"] }', tone: "muted" },
    ],
  },
  {
    id: "input-drift",
    label: "Input enum",
    badge: "FAIL · exit 1",
    status: "fail",
    exitCode: 1,
    expectedCode: "SEAM-INPUT-002",
    cliMessage: 'SEAM-INPUT-002 · setOrderStatus: argument status enum allows "refunded"',
    cliMeta: "1 tool checked · 1 error",
    provider: {
      schemaVersion: "1.0.0",
      producer: baseProducer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      tools: [
        {
          name: "setOrderStatus",
          executionSide: "frontend",
          parameters: {
            type: "object",
            properties: {
              status: { type: "string", enum: ["pending", "paid", "refunded"] },
            },
            required: ["status"],
          },
          returns: { format: "json" },
        },
      ],
    },
    consumer: {
      schemaVersion: "1.0.0",
      consumer: baseConsumer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      requires: [
        {
          toolName: "setOrderStatus",
          executionSide: "frontend",
          expectedParameters: {
            type: "object",
            properties: {
              status: { type: "string", enum: ["pending", "paid"] },
            },
            required: ["status"],
          },
        },
      ],
    },
    providerLines: [
      { text: '"name": "setOrderStatus",', tone: "muted" },
      { text: '"executionSide": "frontend",' },
      { text: '"parameters": { "properties": {', tone: "muted" },
      { text: '  "status": {', tone: "muted" },
      { text: '    "type": "string", "enum": ["pending", "paid", "refunded"]', tone: "fail" },
      { text: '  } }, "required": ["status"] }', tone: "muted" },
    ],
    consumerLines: [
      { text: '"toolName": "setOrderStatus",', tone: "muted" },
      { text: '"executionSide": "frontend",' },
      { text: '"expectedParameters": { "properties": {', tone: "muted" },
      { text: '  "status": {', tone: "muted" },
      { text: '    "type": "string", "enum": ["pending", "paid"]', tone: "fail" },
      { text: '  } }, "required": ["status"] }', tone: "muted" },
    ],
  },
  {
    id: "in-sync",
    label: "In sync",
    badge: "PASS · exit 0",
    status: "pass",
    exitCode: 0,
    cliMessage: "✓ getOrder · Compatible contracts · exit 0",
    cliMeta: "1 tool checked · 0 diagnostics",
    provider: {
      schemaVersion: "1.0.0",
      producer: baseProducer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      tools: [
        {
          name: "getOrder",
          executionSide: "backend",
          parameters: {
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          },
          returns: {
            format: "json",
            schema: {
              type: "object",
              properties: { id: { type: "string" }, total: { type: "number" } },
              required: ["id", "total"],
            },
          },
        },
      ],
    },
    consumer: {
      schemaVersion: "1.0.0",
      consumer: baseConsumer,
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      requires: [
        {
          toolName: "getOrder",
          executionSide: "backend",
          expectedParameters: {
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          },
          expectedReturns: {
            format: "json",
            schema: {
              type: "object",
              properties: { id: { type: "string" }, total: { type: "number" } },
              required: ["id", "total"],
            },
          },
        },
      ],
    },
    providerLines: [
      { text: '"name": "getOrder", "executionSide": "backend",', tone: "muted" },
      { text: '"returns": { "format": "json", "schema": {', tone: "muted" },
      { text: '  "properties": {', tone: "muted" },
      { text: '    "id": { "type": "string" },' },
      { text: '    "total": { "type": "number" }', tone: "pass" },
      { text: '  }, "required": ["id", "total"] } }', tone: "pass" },
    ],
    consumerLines: [
      { text: '"toolName": "getOrder", "executionSide": "backend",', tone: "muted" },
      { text: '"expectedReturns": { "format": "json", "schema": {', tone: "muted" },
      { text: '  "properties": {', tone: "muted" },
      { text: '    "id": { "type": "string" },' },
      { text: '    "total": { "type": "number" }', tone: "pass" },
      { text: '  }, "required": ["id", "total"] } }', tone: "pass" },
    ],
  },
];
