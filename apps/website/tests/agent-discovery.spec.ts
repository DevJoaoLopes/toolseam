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
  expect(await overview.text()).toMatch(/^# Toolseam\n[\s\S]+toolseam check/);
});

test("keeps the HTML 404 and points to a Markdown recovery document", async ({ request }) => {
  const missing = "/__toolseam-missing-discovery-page";
  for (const accept of ["text/html", "text/markdown", "application/json"]) {
    const response = await request.get(missing, { headers: { Accept: accept } });
    expect(response.status()).toBe(404);
    expect(response.headers()["content-type"]).toMatch(/^text\/html\b/);
    const html = await response.text();
    expect(html).toContain("Page not found");
    expect(html).toContain('rel="alternate" type="text/markdown" href="/404.md"');
  }

  const recovery = await request.get("/404.md", { headers: { Accept: "text/markdown" } });
  expect(recovery.status()).toBe(200);
  expect(recovery.headers()["content-type"]).toMatch(/^text\/markdown\b/);
  expect(await recovery.text()).toMatch(/^# Page not found\n[\s\S]+\]\(\/llms\.txt\)/);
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
      "/docs/cli/",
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
