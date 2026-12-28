import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasPublishedRelease, setupPrompt } from "./setup-prompt.ts";

test("hasPublishedRelease requires a concrete version with matching v-prefixed release tag", () => {
  assert.equal(hasPublishedRelease({ version: "1.0.0-beta.2", releaseTag: "v1.0.0-beta.2" }), true);
  assert.equal(hasPublishedRelease({ version: "1.0.0", releaseTag: "v1.0.0" }), true);
  assert.equal(hasPublishedRelease({ version: "unreleased", releaseTag: "" }), false);
  assert.equal(hasPublishedRelease({ version: "unreleased", releaseTag: "vunreleased" }), false);
  assert.equal(hasPublishedRelease({ version: "1.0.0-beta.2", releaseTag: "" }), false);
  assert.equal(
    hasPublishedRelease({ version: "1.0.0-beta.2", releaseTag: "v1.0.0-beta.1" }),
    false,
  );
});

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
  const afterInstall = skill.split("## 2. Installation")[1];
  assert.ok(afterInstall, "SKILL.md must keep section ## 2. Installation");
  const installSections = afterInstall.split("## 3. Provider");
  assert.equal(installSections.length, 2, "SKILL.md must keep section ## 3. Provider");
  const installation = installSections[0];
  assert.match(prompt, /Use the exact Toolseam version selected above throughout/);
  assert.match(
    installation,
    /Use the exact Toolseam version specified in the caller's setup prompt/,
  );
  const codeBlocks = [...installation.matchAll(/```bash\n([\s\S]*?)```/g)].map((match) => match[1]);
  assert.ok(codeBlocks.length > 0, "Section 2 must contain at least one bash install block");
  const pins = codeBlocks.flatMap((block) =>
    Array.from(
      block
        .replaceAll("${TOOLSEAM_VERSION}", version)
        .matchAll(/@toolseam\/(?:core|mastra)@[^"'\s`]+/g),
      (match) => match[0],
    ),
  );
  assert.deepEqual(pins, [
    "@toolseam/core@1.0.0-beta.2",
    "@toolseam/mastra@1.0.0-beta.2",
    "@toolseam/core@1.0.0-beta.2",
  ]);
  for (const pin of pins) {
    assert.ok(prompt.includes(pin));
  }
  const promptPins = Array.from(prompt.matchAll(/@toolseam\/(?:core|mastra)@[^"'\s`]+/g), (match) =>
    match[0].replace(/[.,;]+$/, ""),
  );
  assert.deepEqual(promptPins, ["@toolseam/core@1.0.0-beta.2", "@toolseam/mastra@1.0.0-beta.2"]);
});
