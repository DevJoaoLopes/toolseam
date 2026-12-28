import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("advertises the Markdown overview, agent index, and published CLI in the landing HTML", async ({
  page,
  request,
}) => {
  const response = await request.get("/", { headers: { Accept: "text/html" } });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^text\/html\b/);
  const html = await response.text();
  expect(html).toMatch(/^<!doctype html>/i);
  expect(html).toContain("Toolseam | AI Agent Contract Testing CLI");
  expect(html).toContain("open-source CLI for tool contract testing");
  expect(html).toContain('name="is-agentic-site-type" content="content"');

  const data = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1];
  expect(data).toBeDefined();
  const software = JSON.parse(data ?? "");
  expect(software).toMatchObject({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Toolseam",
    keywords: expect.arrayContaining(["tool contract testing"]),
    softwareHelp: expect.stringMatching(/\/docs\/cli\/$/),
    sameAs: expect.arrayContaining(["https://www.npmjs.com/package/@toolseam/core"]),
  });
  const release = await (await request.get("/version.json")).json();
  expect(software.softwareVersion).toBe(
    release.version === "unreleased" ? undefined : release.version,
  );

  await page.goto("/");
  await expect(page.locator('link[rel="describedby"]')).toHaveAttribute("href", "/llms.txt");
  await expect(page.locator('link[rel="alternate"][type="text/markdown"]')).toHaveAttribute(
    "href",
    "/index.md",
  );
  const overview = await request.get("/index.md", { headers: { Accept: "text/markdown" } });
  expect(overview.status()).toBe(200);
  expect(overview.headers()["content-type"]).toMatch(/^text\/markdown\b/);
  expect(await overview.text()).toMatch(/^# Test the tools between [\s\S]+toolseam check/);
});

test("negotiates the homepage from Accept and prevents a shared cache mixing the variants", async ({
  request,
}) => {
  for (const [accept, expected] of [
    ["text/markdown", "markdown"],
    ["text/html", "html"],
    ["text/markdown;q=0, */*;q=1", "html"],
    ["text/markdown;q=0.3, text/html;q=0.6", "html"],
    ["text/html;q=0.3, text/markdown;q=0.6", "markdown"],
    ["text/html, text/markdown", "markdown"],
    ['text/markdown; charset="UTF-8"', "markdown"],
    ['text/markdown; variant="other, value", text/html', "html"],
    ["text/html;q=0, text/*;q=0.8", "markdown"],
    ["text/*", "html"],
    ["*/*", "html"],
  ]) {
    const response = await request.get("/", { headers: { Accept: accept } });
    expect(response.status(), accept).toBe(200);
    expect(response.headers()["content-type"], accept).toMatch(new RegExp(`^text/${expected}\\b`));
    expect(response.headers().vary.toLowerCase().split(/,\s*/), accept).toContain("accept");
    expect(response.headers()["cache-control"], accept).toBe("no-store");
    expect(await response.text(), accept).toMatch(
      expected === "html" ? /^<!doctype html>/i : /^# Test the tools between /,
    );
  }

  const noAccept = await request.get("/");
  expect(noAccept.headers()["content-type"]).toMatch(/^text\/html\b/);
  const conditional = await request.get("/", {
    headers: { Accept: "text/markdown", "If-None-Match": '"old-html-tag"', Range: "bytes=0-10" },
  });
  expect(conditional.status()).toBe(200);
  expect(conditional.headers()["accept-ranges"]).toBeUndefined();
  expect(await conditional.text()).toMatch(/^# Test the tools between [\s\S]+toolseam check/);
  for (const accept of ["application/json", "text/html;q=0, text/markdown;q=0, */*"]) {
    const unacceptable = await request.get("/", { headers: { Accept: accept } });
    expect(unacceptable.status()).toBe(406);
    expect(unacceptable.headers().vary.toLowerCase().split(/,\s*/)).toContain("accept");
  }
});

test("returns real 404s in both formats and gives Markdown readers recovery links", async ({
  request,
}) => {
  const recovery = await request.get("/404.md", { headers: { Accept: "text/markdown" } });
  expect(recovery.status()).toBe(200);
  expect(recovery.headers()["content-type"]).toMatch(/^text\/markdown\b/);
  const markdown = await recovery.text();
  expect(markdown).toMatch(/^# 404\n[\s\S]+Page not found\.[\s\S]+\]\(\/llms\.txt\)/);
  expect(markdown).toContain("](/docs/)");

  for (const path of [
    "/__toolseam-missing-discovery-page",
    "/docs/__missing/",
    "/__missing.json",
  ]) {
    for (const [accept, format] of [
      ["text/markdown", "markdown"],
      ["text/html", "html"],
      ["application/json", "html"],
    ]) {
      const response = await request.get(path, { headers: { Accept: accept } });
      expect(response.status(), path).toBe(404);
      expect(response.headers()["content-type"]).toMatch(new RegExp(`^text/${format}\\b`));
      expect(response.headers().vary.toLowerCase().split(/,\s*/)).toContain("accept");
      const body = await response.text();
      if (format === "markdown") {
        expect(body).toBe(markdown);
      } else {
        expect(body).toContain("Page not found");
        expect(body).toContain('rel="alternate" type="text/markdown" href="/404.md"');
      }
    }
  }
});

test("HEAD uses the same status and media type without a response body", async ({ request }) => {
  for (const [path, status] of [
    ["/", 200],
    ["/__toolseam-missing-discovery-page", 404],
  ] as const) {
    for (const accept of ["text/html", "text/markdown"]) {
      const response = await request.head(path, { headers: { Accept: accept } });
      expect(response.status()).toBe(status);
      expect(response.headers()["content-type"].split(";")[0]).toBe(accept);
      expect(response.headers().vary.toLowerCase().split(/,\s*/)).toContain("accept");
      expect((await response.body()).byteLength).toBe(0);
    }
  }
});

test("serves and advertises a content-derived Markdown twin for each public page", async ({
  request,
}) => {
  const paths = [
    ["/", "Test the tools between"],
    ["/about/", "About Toolseam"],
    ["/contact/", "Contact Toolseam"],
    ["/privacy/", "Toolseam privacy"],
    ["/docs/", "Quickstart"],
    ["/docs/cli/", "Toolseam CLI"],
    ["/docs/diagnostics/", "Diagnostic codes"],
    ["/docs/end-to-end/", "End-to-End Guide"],
    ["/docs/guarantees-and-limits/", "Guarantees & Limits"],
    ["/docs/adapters/ai-sdk-and-python/", "AI SDK, Python & tools-json"],
    ["/docs/adapters/maf-dotnet/", "Microsoft Agent Framework"],
    ["/docs/adapters/mastra/", "Mastra"],
  ];
  for (const [path, title] of paths) {
    const alternate = `${path === "/" ? "/index" : path.slice(0, -1)}.md`;
    const html = await request.get(path, { headers: { Accept: "text/html" } });
    expect(await html.text(), path).toContain(`type="text/markdown" href="${alternate}"`);
    const direct = await request.get(alternate);
    expect(direct.status(), alternate).toBe(200);
    expect(direct.headers()["content-type"]).toMatch(/^text\/markdown\b/);
    expect(direct.headers().vary ?? "").not.toMatch(/\baccept\b/i);
    const markdown = await direct.text();
    expect(markdown.split("\n")[0], alternate).toContain(title);
    expect(markdown.length, alternate).toBeGreaterThan(500);
    const negotiated = await request.get(path, { headers: { Accept: "text/markdown" } });
    expect(negotiated.status(), path).toBe(200);
    expect(await negotiated.text()).toBe(markdown);
  }

  const quickstart = await request.get("/docs?from=agent", {
    headers: { Accept: "text/markdown" },
  });
  expect(quickstart.status()).toBe(200);
  expect(quickstart.url()).toMatch(/\/docs\/\?from=agent$/);
  const quickstartMarkdown = await quickstart.text();
  expect(quickstartMarkdown).toContain("toolseam.provider.json");
  const release = await (await request.get("/version.json")).json();
  if (release.version !== "unreleased") {
    expect(quickstartMarkdown).toContain(
      `npm install --save-dev --save-exact @toolseam/core@${release.version}`,
    );
  }

  const endToEnd = await (await request.get("/docs/end-to-end.md")).text();
  expect(endToEnd).toMatch(/```ts\nimport [^\n]+\nimport /);
  expect(await (await request.get("/docs/cli.md")).text()).toContain("| Exit code |");
});

test("serves static assets without negotiated cache headers", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const css = html.match(/"([^"]*\/_astro\/[^"]+\.css)"/)?.[1];
  const script = html.match(/"([^"]*\/_astro\/[^"]+\.js)"/)?.[1];
  expect(css).toBeDefined();
  expect(script).toBeDefined();
  for (const [path, type] of [
    [css ?? "", /^text\/css\b/],
    [script ?? "", /javascript\b/],
    ["/mark.svg", /^image\/svg\+xml\b/],
    ["/schemas/provider.schema.json", /^application\/json\b/],
    ["/llms.txt", /^text\/plain\b/],
    ["/pagefind/pagefind-entry.json", /^application\/json\b/],
  ] as const) {
    const response = await request.get(path, { headers: { Accept: "text/markdown" } });
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"]).toMatch(type);
    expect(response.headers().vary ?? "").not.toMatch(/\baccept\b/i);
    expect(response.headers()["cache-control"]).not.toBe("no-store");
  }
});

test("serves the agent index and every local resource it links to", async ({ request }) => {
  const index = await request.get("/llms.txt");
  expect(index.status()).toBe(200);
  expect(index.headers()["content-type"]).toMatch(/^text\/plain\b/);
  const body = await index.text();
  expect(body).toMatch(/^# Toolseam\n\n> /);
  expect(body).toContain("### When to use Toolseam");
  expect(body).toContain("toolseam check --provider");
  expect(body).toContain("--strict --format json");
  expect(body).toContain("https://www.npmjs.com/package/@toolseam/core");
  const sections = body.split(/^## /m).slice(1);
  expect(sections.length).toBeGreaterThan(0);
  for (const section of sections) {
    const entries = section.trim().split("\n").slice(1).filter(Boolean);
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry).toMatch(/^- \[[^\]]+\]\([^)]+\)/);
    }
  }
  const links = [...body.matchAll(/^- \[[^\]]+\]\((\/[^)]+)\)/gm)].map(([, path]) => path);
  expect(links).toEqual(
    expect.arrayContaining([
      "/docs/cli.md",
      "/schemas/provider.schema.json",
      "/schemas/consumer.schema.json",
    ]),
  );
  for (const path of links) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
  }
});

test("serves the repository's JSON Schemas and reports missing schema URLs as 404", async ({
  request,
}) => {
  for (const name of ["provider", "consumer"]) {
    const source = new URL(`../../../packages/core/schemas/${name}.schema.json`, import.meta.url);
    const response = await request.get(`/schemas/${name}.schema.json`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^application\/json\b/);
    expect(await response.json()).toEqual(JSON.parse(readFileSync(source, "utf8")));
  }
  expect((await request.get("/schemas/missing.schema.json")).status()).toBe(404);
});

test("links to substantive project pages and the CLI from the site", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("navigation", { name: "Footer" });
  for (const [label, path, heading] of [
    ["About", "/about/", "About Toolseam"],
    ["Contact", "/contact/", "Contact Toolseam"],
    ["Privacy", "/privacy/", "Toolseam privacy"],
  ]) {
    await expect(footer.getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "href",
      path,
    );
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    const main = page.getByRole("main");
    expect((await main.innerText()).trim().length).toBeGreaterThan(500);
    await page.goto("/");
  }

  await page.goto("/docs/");
  await page.getByRole("link", { name: "Toolseam CLI", exact: true }).click();
  await expect(page).toHaveURL(/\/docs\/cli\/$/);
  await expect(page.getByRole("heading", { name: "Toolseam CLI", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "@toolseam/core npm package" })).toHaveAttribute(
    "href",
    "https://www.npmjs.com/package/@toolseam/core",
  );
});

test("serves a sitemap for production discovery and keeps previews out of indexing", async ({
  request,
}) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const robotsText = await robots.text();
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()["content-type"]).toMatch(/^(?:application|text)\/xml\b/);
  const xml = await sitemap.text();
  expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
  const homepage = await request.get("/");
  const html = await homepage.text();
  if (robotsText.includes("Disallow: /")) {
    expect(html).toContain('name="robots" content="noindex, nofollow"');
  } else {
    const origin = robotsText.match(/^Sitemap: (https:\/\/[^/]+)\/sitemap\.xml$/m)?.[1];
    expect(origin).toBeDefined();
    expect(robotsText).toContain("Allow: /");
    expect(html).toContain(`rel="canonical" href="${origin}/"`);
    expect(html).not.toContain('content="noindex, nofollow"');
    for (const path of [
      "/",
      "/docs/",
      "/docs/cli/",
      "/docs/adapters/mastra/",
      "/about/",
      "/contact/",
      "/privacy/",
    ]) {
      expect(xml).toContain(`<loc>${origin}${path}</loc>`);
    }
    expect(xml).not.toContain("/404");
  }
});
