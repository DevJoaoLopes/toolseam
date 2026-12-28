import { copyFileSync, existsSync, lstatSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FORBIDDEN_ENTRIES = new Set([
  "_worker.js",
  "_routes.json",
  "functions",
  "_headers",
  "_redirects",
  "wrangler.toml",
  "wrangler.json",
  "wrangler.jsonc",
]);
const ASSET_DIRECTORIES = new Set(["_astro", "brands", "pagefind"]);

function checkStaticAssets(directory, prefix = "", excluded = []) {
  for (const name of readdirSync(directory)) {
    // Wrangler can bundle or apply these as Pages runtime/config entries rather than static assets.
    if (FORBIDDEN_ENTRIES.has(name.toLowerCase())) {
      throw new Error(`Unsupported Pages runtime entry: ${name}`);
    }
    const path = join(directory, name);
    const route = `${prefix}/${name}`;
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      if (!prefix && ASSET_DIRECTORIES.has(name)) {
        checkStaticAssets(path);
        excluded.push(`${route}/*`);
      } else {
        checkStaticAssets(path, route, excluded);
      }
    } else if (!stat.isFile()) {
      throw new Error(`Not a regular static asset: ${name}`);
    } else if (!name.endsWith(".html")) {
      excluded.push(route);
    }
  }
}

function bundle(target) {
  assertStaticDirectory(target);
  const exclude = [];
  checkStaticAssets(target, "", exclude);
  // Older published candidates and rollback builds have only the original Markdown files.
  if (!existsSync(join(target, "docs.md"))) return;
  for (const companion of ["index.md", "404.md"]) {
    if (!exclude.includes(`/${companion}`)) {
      throw new Error(`Missing Markdown companion: ${companion}`);
    }
  }
  if (
    exclude.length > 99 ||
    exclude.some((route) => {
      if (route.endsWith("/*")) return !ASSET_DIRECTORIES.has(route.slice(1, -2));
      return !/^\/[a-z0-9_./-]+$/i.test(route) || route.length > 100;
    })
  ) {
    throw new Error(
      "Static asset exclusions exceed Cloudflare Pages route limits or contain unsafe paths",
    );
  }
  const routes = { version: 1, include: ["/*"], exclude: exclude.sort() };
  writeFileSync(join(target, "_routes.json"), `${JSON.stringify(routes, null, 2)}\n`, {
    flag: "wx",
  });
  copyFileSync(new URL("./pages-worker.mjs", import.meta.url), join(target, "_worker.js"));
}

function assertStaticDirectory(target) {
  const indexPath = join(target, "index.html");
  if (!existsSync(target) || !existsSync(indexPath)) {
    throw new Error("Pages assets must be a static output directory with index.html");
  }
  let dirStat;
  let indexStat;
  try {
    dirStat = lstatSync(target);
    indexStat = lstatSync(indexPath);
  } catch {
    throw new Error("Pages assets must be a static output directory with index.html");
  }
  if (!dirStat.isDirectory() || !indexStat.isFile()) {
    throw new Error("Pages assets must be a static output directory with index.html");
  }
}

async function checkProject(projectName, requiredSite) {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!/^[0-9a-f]{32}$/i.test(account ?? "") || !token) {
    throw new Error("Pages deployment requires an account ID and API token");
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(projectName)) {
    throw new Error("Invalid Pages project name");
  }
  let expectedHost = "";
  if (requiredSite !== undefined) {
    let parsedSite;
    try {
      parsedSite = new URL(requiredSite);
    } catch {
      throw new Error("Invalid --require-site URL");
    }
    if (parsedSite.protocol !== "https:") {
      throw new Error("--require-site must use an https origin");
    }
    expectedHost = parsedSite.hostname.toLowerCase();
  }
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${projectName}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success || !data?.result) {
    throw new Error(`Could not verify Pages project ${projectName} (HTTP ${response.status})`);
  }
  const source = data.result.source;
  if (source && (typeof source !== "object" || Object.keys(source).length > 0)) {
    throw new Error(`Pages project ${projectName} must use Direct Upload without Git integration`);
  }
  if (data.result.production_branch !== "main") {
    throw new Error(`Pages project ${projectName} must use main as its production branch`);
  }
  if (expectedHost) {
    const domains = Array.isArray(data.result.domains) ? data.result.domains : [];
    const attached = domains.some((domain) => String(domain).toLowerCase() === expectedHost);
    if (!attached) {
      throw new Error(`SITE_URL hostname is not attached to Pages project ${projectName}`);
    }
  }
}

const args = process.argv.slice(2);
const [mode, target] = args;
if (mode === "assets" && target && args.length === 2) {
  assertStaticDirectory(target);
  checkStaticAssets(target);
} else if (mode === "bundle" && target && args.length === 2) {
  bundle(target);
} else if (mode === "project" && target) {
  if (args.length === 2) {
    await checkProject(target);
  } else if (args.length === 4 && args[2] === "--require-site" && args[3]) {
    await checkProject(target, args[3]);
  } else {
    throw new Error(
      "Usage: node scripts/deploy/pages.mjs <assets|bundle> <directory> | project <name> [--require-site <url>]",
    );
  }
} else {
  throw new Error(
    "Usage: node scripts/deploy/pages.mjs <assets|bundle> <directory> | project <name> [--require-site <url>]",
  );
}
