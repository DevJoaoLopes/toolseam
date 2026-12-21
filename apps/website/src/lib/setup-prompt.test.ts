import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setupPrompt } from "./setup-prompt.ts";

test("setup prompt pins both packages as exact dev dependencies and points to the existing skill", () => {
  const prompt = setupPrompt("1.0.0-beta.1");

  assert.match(prompt, /@toolseam\/core@1\.0\.0-beta\.1\b.*exact development dependency/i);
  assert.match(
    prompt,
    /(?:if|for).*Mastra.*@toolseam\/mastra@1\.0\.0-beta\.1\b.*exact development dependency/i,
  );
  assert.match(
    prompt,
    /https:\/\/github\.com\/DevJoaoLopes\/toolseam\/blob\/main\/skills\/generate-contracts\/SKILL\.md/,
  );
  assert.doesNotMatch(prompt, /\blatest\b/i);
  assert.doesNotMatch(prompt, /\b(?:Claude|Codex|OpenCode|agy|pi)\b/i);
});

test("the beta.2 setup prompt and linked skill agree on every install command", () => {
  const version = "1.0.0-beta.2";
  const prompt = setupPrompt(version);
  const skill = readFileSync(
    new URL("../../../../skills/generate-contracts/SKILL.md", import.meta.url),
    "utf8",
  );
  const installation = skill.split("## 2. Installation")[1]?.split("## 3. Provider")[0];
  assert.ok(installation);
  assert.match(prompt, /Use the exact Toolseam version selected above throughout/);
  assert.match(
    installation,
    /Use the exact Toolseam version specified in the caller's setup prompt/,
  );
  const commands = installation.match(/^pnpm add .*|^pnpm --filter .* add .*/gm) ?? [];
  const pins = commands.map(
    (command) =>
      command
        .replaceAll("${TOOLSEAM_VERSION}", version)
        .match(/@toolseam\/(?:core|mastra)@[^"\s]+/)?.[0],
  );
  assert.deepEqual(pins, [
    "@toolseam/core@1.0.0-beta.2",
    "@toolseam/mastra@1.0.0-beta.2",
    "@toolseam/core@1.0.0-beta.2",
  ]);
  for (const pin of pins) {
    assert.ok(pin && prompt.includes(pin));
  }
  assert.doesNotMatch(prompt, /1\.0\.0-beta\.1\b/);
});
