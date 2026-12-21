import assert from "node:assert/strict";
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
