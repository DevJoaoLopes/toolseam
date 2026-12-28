import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./pages.mjs", import.meta.url));

test("Pages stages the trusted worker and excludes only real assets and reserved asset directories", (t) => {
  const dist = mkdtempSync(join(tmpdir(), "pages-bundle-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const bundle = () => spawnSync(process.execPath, [script, "bundle", dist], { encoding: "utf8" });
  const write = (name, body = "") => writeFileSync(join(dist, name), body);
  const output = (name) => join(dist, name);
  write("index.html");
  write("index.md");
  write("404.md");

  assert.equal(bundle().status, 0, "Older candidates should remain static");
  assert.equal(existsSync(output("_worker.js")), false);

  write("docs.md");
  write("_worker.js", "artifact runtime");
  assert.match(bundle().stderr, /Unsupported Pages runtime entry: _worker\.js/);
  assert.equal(readFileSync(output("_worker.js"), "utf8"), "artifact runtime");
  rmSync(output("_worker.js"));

  write("bad*.md");
  assert.match(bundle().stderr, /unsafe paths/);
  rmSync(output("bad*.md"));

  mkdirSync(output("_astro"));
  mkdirSync(output("docs"));
  mkdirSync(output("schemas"));
  write("_astro/chunk.js");
  write("docs/index.html");
  write("docs/cli.md");
  write("schemas/provider.schema.json");
  const staged = bundle();
  assert.equal(staged.status, 0, staged.stderr);
  assert.equal(
    readFileSync(output("_worker.js"), "utf8"),
    readFileSync(new URL("./pages-worker.mjs", import.meta.url), "utf8"),
  );
  const routes = JSON.parse(readFileSync(output("_routes.json"), "utf8"));
  assert.deepEqual(routes, {
    version: 1,
    include: ["/*"],
    exclude: [
      "/404.md",
      "/_astro/*",
      "/docs.md",
      "/docs/cli.md",
      "/index.md",
      "/schemas/provider.schema.json",
    ],
  });
});

test("Pages accepts the static site but rejects runtime/config entries, missing files, and symlinks", (t) => {
  const dist = mkdtempSync(join(tmpdir(), "pages-assets-"));
  const linkedRoot = `${dist}-symlink`;
  t.after(() => {
    rmSync(dist, { recursive: true, force: true });
    rmSync(linkedRoot, { recursive: true, force: true });
  });
  const check = (dir = dist) =>
    spawnSync(process.execPath, [script, "assets", dir], { encoding: "utf8" });

  // Missing directory and missing index.html produce the clean custom error (not raw ENOENT).
  const missingDir = check(join(dist, "does-not-exist"));
  assert.notEqual(missingDir.status, 0);
  assert.match(missingDir.stderr, /static output directory with index\.html/);
  assert.doesNotMatch(missingDir.stderr, /ENOENT/);

  const missingIndex = check();
  assert.notEqual(missingIndex.status, 0);
  assert.match(missingIndex.stderr, /static output directory with index\.html/);
  assert.doesNotMatch(missingIndex.stderr, /ENOENT/);

  // Valid static site with nested assets passes.
  writeFileSync(join(dist, "index.html"), "<h1>Toolseam</h1>");
  const nested = join(dist, "docs");
  mkdirSync(nested);
  writeFileSync(join(nested, "index.html"), "<h1>Docs</h1>");
  assert.equal(check().status, 0, check().stderr);

  // Symlinked root directory is rejected.
  symlinkSync(dist, linkedRoot);
  assert.match(check(linkedRoot).stderr, /static output directory with index\.html/);

  // Forbidden root and mixed-case entries.
  for (const [entry, isDir] of [
    ["_worker.js", true],
    ["_Worker.JS", false],
    ["_routes.json", false],
    ["functions", true],
    ["_headers", false],
    ["_redirects", false],
    ["wrangler.toml", false],
    ["WRANGLER.TOML", false],
    ["wrangler.json", false],
    ["wrangler.jsonc", false],
  ]) {
    const target = join(dist, entry);
    if (isDir) mkdirSync(target);
    else writeFileSync(target, "test");
    const result = check();
    assert.notEqual(result.status, 0, `${entry} must be rejected`);
    assert.match(result.stderr, new RegExp(`Unsupported Pages runtime entry: ${entry}`));
    rmSync(target, { recursive: true, force: true });
  }

  // Nested forbidden file is rejected.
  const nestedWrangler = join(nested, "wrangler.toml");
  writeFileSync(nestedWrangler, "name = 'x'");
  assert.match(check().stderr, /Unsupported Pages runtime entry: wrangler\.toml/);
  rmSync(nestedWrangler);

  // Root and nested symlinks are rejected.
  const rootLink = join(dist, "alias.html");
  symlinkSync(join(dist, "index.html"), rootLink);
  assert.match(check().stderr, /Not a regular static asset: alias\.html/);
  rmSync(rootLink);

  const nestedLink = join(nested, "nested-alias.html");
  symlinkSync(join(dist, "index.html"), nestedLink);
  assert.match(check().stderr, /Not a regular static asset: nested-alias\.html/);
  rmSync(nestedLink);
});

test("Pages project guard validates Direct Upload, branch, optional site attachment, and inputs", () => {
  const runProject = ({ project, projectName = "toolseam", requireSite, env = {}, mockBody }) => {
    const mock =
      mockBody ??
      `globalThis.fetch = async (url) => {
        if (!url.endsWith('/pages/projects/${projectName}')) throw new Error('Unexpected project URL');
        return Response.json(${JSON.stringify({ success: true, result: project })});
      };`;
    const cliArgs = [
      "--import",
      `data:text/javascript,${encodeURIComponent(mock)}`,
      script,
      "project",
      projectName,
    ];
    if (requireSite !== undefined) {
      cliArgs.push("--require-site", requireSite);
    }
    return spawnSync(process.execPath, cliArgs, {
      encoding: "utf8",
      env: {
        CLOUDFLARE_ACCOUNT_ID: "1".repeat(32),
        CLOUDFLARE_API_TOKEN: "test-only",
        ...env,
      },
    });
  };

  const direct = { production_branch: "main", domains: ["Toolseam.Example"] };

  // Preview mode (no --require-site) passes without SITE_URL, including empty source: {}.
  assert.equal(runProject({ project: direct }).status, 0);
  assert.equal(runProject({ project: { ...direct, source: {} } }).status, 0);
  assert.equal(runProject({ project: { ...direct, source: null } }).status, 0);

  // Production mode (--require-site) matches domain case-insensitively.
  assert.equal(runProject({ project: direct, requireSite: "https://toolseam.example" }).status, 0);
  assert.match(
    runProject({ project: direct, requireSite: "https://other.example" }).stderr,
    /not attached/,
  );

  // Connected Git integration and wrong production branch are rejected.
  assert.match(
    runProject({ project: { ...direct, source: { type: "github" } } }).stderr,
    /Direct Upload/,
  );
  assert.match(
    runProject({ project: { ...direct, production_branch: "site-candidate" } }).stderr,
    /production branch/,
  );

  // Invalid account ID, missing token, invalid project name, and invalid --require-site are rejected.
  assert.match(
    runProject({ project: direct, env: { CLOUDFLARE_ACCOUNT_ID: "not-32-hex" } }).stderr,
    /account ID and API token/,
  );
  assert.match(
    runProject({ project: direct, env: { CLOUDFLARE_API_TOKEN: "" } }).stderr,
    /account ID and API token/,
  );
  assert.match(
    runProject({ project: direct, projectName: "Invalid_Name" }).stderr,
    /Invalid Pages project name/,
  );
  assert.match(
    runProject({ project: direct, requireSite: "http://toolseam.example" }).stderr,
    /https origin/,
  );

  // Non-JSON Cloudflare API errors report the HTTP status cleanly.
  const htmlError = runProject({
    mockBody: `globalThis.fetch = async () => new Response("<html>Bad Gateway</html>", { status: 502 });`,
  });
  assert.notEqual(htmlError.status, 0);
  assert.match(htmlError.stderr, /Could not verify Pages project toolseam \(HTTP 502\)/);
});
