import assert from "node:assert/strict";
import { parseConsumerExpectations, parseProviderManifest } from "@toolseam/core/contracts";
import { evaluateCompatibility } from "@toolseam/core/core";
import { broken, consumer, provider, unknown } from "../src/data/examples.ts";
import { workbenchScenarios } from "../src/data/workbench-scenarios.ts";

const c = parseConsumerExpectations(JSON.stringify(consumer));
assert.ok(c.ok);
for (const [manifest, status, code] of [
  [provider, "pass", undefined],
  [broken, "fail", "SEAM-RESULT-002"],
  [unknown, "unknown", "SEAM-SCHEMA-001"],
]) {
  const p = parseProviderManifest(JSON.stringify(manifest));
  assert.ok(p.ok);
  const report = evaluateCompatibility(p.data, c.data);
  assert.equal(report.status, status);
  if (code) assert.equal(report.diagnostics[0].code, code);
}

const expectedIds = ["result-drift", "approval-drift", "input-drift", "in-sync"];
assert.deepEqual(
  workbenchScenarios.map((scenario) => scenario.id),
  expectedIds,
  "Workbench scenarios must match the 4 documented scenarios",
);

for (const scenario of workbenchScenarios) {
  const parsedProvider = parseProviderManifest(JSON.stringify(scenario.provider));
  assert.ok(parsedProvider.ok, `${scenario.id}: provider manifest must parse`);

  const parsedConsumer = parseConsumerExpectations(JSON.stringify(scenario.consumer));
  assert.ok(parsedConsumer.ok, `${scenario.id}: consumer expectations must parse`);

  const report = evaluateCompatibility(parsedProvider.data, parsedConsumer.data);
  assert.equal(
    report.status,
    scenario.status,
    `${scenario.id}: expected status ${scenario.status}, got ${report.status}`,
  );

  if (scenario.expectedCode) {
    assert.ok(
      report.diagnostics.some((diagnostic) => diagnostic.code === scenario.expectedCode),
      `${scenario.id}: expected diagnostic ${scenario.expectedCode}, got ${JSON.stringify(report.diagnostics)}`,
    );
  } else {
    assert.equal(
      report.diagnostics.length,
      0,
      `${scenario.id}: passing scenario must emit 0 diagnostics`,
    );
  }

  for (const line of [...scenario.providerLines, ...scenario.consumerLines]) {
    assert.equal(
      line.text.includes("//"),
      false,
      `${scenario.id}: JSON display lines must not include fake JS comments: ${line.text}`,
    );
  }
}

console.log(
  `Website fixtures verified against Toolseam: pass, fail, unknown + ${workbenchScenarios.length} workbench scenarios.`,
);
