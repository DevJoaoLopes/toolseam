import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const root = fileURLToPath(new URL("../../", import.meta.url));
const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), "utf8"));
const readWorkflow = (name) =>
  YAML.parse(readFileSync(path.join(root, ".github/workflows", name), "utf8"));
const runs = (job) => job.steps.map((step) => step.run ?? "").join("\n");

test("release-please versions @toolseam/mastra in lockstep with core", () => {
  const config = readJson("release-please-config.json");
  assert.deepEqual(Object.keys(config.packages), ["packages/core"]);
  assert.deepEqual(config.packages["packages/core"]["extra-files"], [
    { type: "generic", path: "src/index.ts" },
    { type: "json", path: "/packages/mastra/package.json", jsonpath: "$.version" },
  ]);
  const core = readJson("packages/core/package.json");
  const mastra = readJson("packages/mastra/package.json");
  assert.equal(mastra.version, core.version);
  assert.equal(mastra.dependencies["@toolseam/core"], "workspace:^");
});

test("release.yml skips release-please until RELEASE_APP_ID is configured", () => {
  const release = readWorkflow("release.yml").jobs.release;
  assert.match(release.if, /github\.event_name == 'push'/);
  assert.match(release.if, /vars\.RELEASE_APP_ID != ''/);
});

test("release.yml publish job does not restore a pnpm cache", () => {
  const publish = readWorkflow("release.yml").jobs.publish;
  assert.ok(publish.permissions["id-token"] === "write");
  for (const step of publish.steps) {
    assert.equal(step.with?.cache, undefined, `step "${step.name ?? step.uses}" uses a cache`);
  }
});

test("release.yml packs, inspects, smokes and publishes the mastra package", () => {
  const publish = readWorkflow("release.yml").jobs.publish;
  const script = runs(publish);
  assert.match(script, /pnpm build:mastra/);
  assert.match(script, /pnpm --filter @toolseam\/mastra typecheck/);
  assert.match(script, /node scripts\/release\/pack-inspect\.mjs packages\/mastra/);
  assert.match(script, /pnpm --filter @toolseam\/mastra pack/);
  assert.match(script, /node scripts\/release\/smoke-mastra\.mjs/);
  assert.match(script, /@toolseam\/mastra/);
  assert.match(script, /npm publish "\$MASTRA_TARBALL_PATH" --access public --tag "\$NPM_CHANNEL"/);
  // core is published before mastra, which depends on it
  assert.ok(
    script.indexOf('npm publish "$TARBALL_PATH"') <
      script.indexOf('npm publish "$MASTRA_TARBALL_PATH"'),
  );
});

test("docs-health.yml runs only when SITE_URL is configured", () => {
  const health = readWorkflow("docs-health.yml").jobs.health;
  assert.match(health.if, /vars\.SITE_URL != ''/);
});

test("ci.yml covers the mastra package and the .NET exporter and requires both", () => {
  const ci = readWorkflow("ci.yml");
  const mastra = ci.jobs.mastra;
  assert.ok(mastra, "ci.yml must define a mastra job");
  const mastraScript = runs(mastra);
  assert.match(mastraScript, /pnpm --filter @toolseam\/mastra typecheck/);
  assert.match(mastraScript, /pnpm build:mastra/);
  assert.match(mastraScript, /node scripts\/release\/pack-inspect\.mjs packages\/mastra/);
  assert.match(mastraScript, /node scripts\/release\/smoke-mastra\.mjs/);

  const dotnet = ci.jobs.dotnet;
  assert.ok(dotnet, "ci.yml must define a dotnet job");
  assert.ok(dotnet.steps.some((step) => String(step.uses).startsWith("actions/setup-dotnet@")));
  const dotnetScript = runs(dotnet);
  assert.match(dotnetScript, /dotnet test ToolseamToolsExport\.Tests/);
  assert.match(dotnetScript, /dotnet run --project ToolseamToolsExport -- fixtures\/tools\.json/);
  assert.match(dotnetScript, /git diff --exit-code -- fixtures\/tools\.json/);

  const required = ci.jobs.required;
  assert.ok(required.needs.includes("mastra"));
  assert.ok(required.needs.includes("dotnet"));
  assert.equal(required.steps[0].env.MASTRA, "${{ needs.mastra.result }}");
  assert.equal(required.steps[0].env.DOTNET, "${{ needs.dotnet.result }}");
  assert.match(runs(required), /\bMASTRA\b/);
  assert.match(runs(required), /\bDOTNET\b/);
});

test("published packages list types first in exports and declare sideEffects false", () => {
  for (const file of ["packages/core/package.json", "packages/mastra/package.json"]) {
    const pkg = readJson(file);
    assert.equal(pkg.sideEffects, false, `${file} sideEffects`);
    for (const [subpath, target] of Object.entries(pkg.exports)) {
      assert.equal(Object.keys(target)[0], "types", `${file} exports["${subpath}"]`);
    }
  }
});

test("release.yml passes local tarball paths that npm publish resolves without git shorthand", () => {
  const publish = readWorkflow("release.yml").jobs.publish;
  const packStep = publish.steps.find((step) => step.id === "pack");
  assert.ok(packStep?.run, "release.yml must define a pack step");

  const coreMatch = packStep.run.match(/^\s*TARBALL_PATH="([^"]+)"$/m);
  const mastraMatch = packStep.run.match(/^\s*MASTRA_TARBALL_PATH="([^"]+)"$/m);
  assert.ok(coreMatch, "pack step must assign TARBALL_PATH");
  assert.ok(mastraMatch, "pack step must assign MASTRA_TARBALL_PATH");

  const tempDir = mkdtempSync(path.join(os.tmpdir(), "toolseam-publish-path-"));
  try {
    const env = {
      ...process.env,
      GIT_SSH_COMMAND: "false",
      npm_config_audit: "false",
      npm_config_cache: path.join(tempDir, ".npm-cache"),
      npm_config_fund: "false",
      npm_config_update_notifier: "false",
    };
    mkdirSync(path.join(tempDir, "pkg"));
    mkdirSync(path.join(tempDir, "dist-package"));
    writeFileSync(
      path.join(tempDir, "pkg", "package.json"),
      JSON.stringify({ name: "@toolseam/path-check", version: "1.0.0-beta.2" }),
    );
    execFileSync("npm", ["pack", "--pack-destination", "dist-package", "./pkg"], {
      cwd: tempDir,
      env,
      stdio: "pipe",
    });
    const tarballName = readdirSync(path.join(tempDir, "dist-package")).find((name) =>
      name.endsWith(".tgz"),
    );
    assert.ok(tarballName, "expected packed tarball in dist-package");

    for (const [label, template, variable] of [
      ["TARBALL_PATH", coreMatch[1], "$TARBALL_NAME"],
      ["MASTRA_TARBALL_PATH", mastraMatch[1], "$MASTRA_TARBALL_NAME"],
    ]) {
      const resolved = template.replaceAll(variable, tarballName).replaceAll("$PWD", tempDir);
      assert.match(resolved, /^(?:\.\/|\/)/, `${label} must be an explicit local path`);
      execFileSync(
        "npm",
        ["publish", resolved, "--dry-run", "--offline", "--access", "public", "--tag", "next"],
        { cwd: tempDir, env, stdio: "pipe" },
      );
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
