import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (file) => readFileSync(new URL(file, `file://${root}`), "utf8");

test("the core README is a summary that links to the root README", () => {
  const core = read("packages/core/README.md");
  const lines = core.split("\n").length;
  assert.ok(lines < 120, `packages/core/README.md has ${lines} lines`);
  assert.match(
    core,
    /https:\/\/github\.com\/DevJoaoLopes\/toolseam#readme/,
    "links to the root README",
  );
  assert.match(core, /npx --no-install toolseam check/);
});

test("SECURITY.md describes the 1.0.0-beta line, not 0.x", () => {
  const security = read("SECURITY.md");
  assert.match(security, /1\.0\.0-beta/);
  assert.doesNotMatch(security, /`0\.x`/);
  assert.match(security, /@toolseam\/mastra/);
});

test("releases.md covers the trusted publisher 2-day window and Allow npm publish", () => {
  const releases = read("docs/operations/releases.md");
  assert.match(releases, /within 2 days/);
  assert.match(releases, /Allow npm publish/);
  assert.match(releases, /@toolseam\/mastra/);
});

test("the generate-contracts skill points to the generators before hand-written manifests", () => {
  const skill = read("skills/generate-contracts/SKILL.md");
  for (const tool of [
    "toolseam manifest",
    "defineToolContract",
    "exportProviderManifest",
    "examples/maf-dotnet",
    "AIFunctionFactory.Create",
    "--strict",
    'executionSide: "backend"',
    "useRenderTool",
    "pnpm --filter",
    "Placeholders do not guarantee",
  ]) {
    assert.ok(skill.includes(tool), `SKILL.md mentions ${tool}`);
  }
});

test("PLAN.md is marked as the historical plan", () => {
  const plan = read("PLAN.md");
  assert.match(plan.split("\n").slice(0, 12).join("\n"), /histórico/i);
  assert.doesNotMatch(plan, /Ainda não há implementação/);
});
