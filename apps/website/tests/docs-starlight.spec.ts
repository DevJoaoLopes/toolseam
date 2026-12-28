import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { hasPublishedRelease, setupPrompt } from "../src/lib/setup-prompt";

test("docs at /docs/ uses Starlight sidebar, search, Install heading, and theme selector", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const response = await page.goto("/docs");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/docs\/?$/);

  await page.goto("/docs/");
  const sidebarNav = page.locator("nav[aria-label='Main']");
  await expect(sidebarNav).toHaveCount(1);
  const sidebarPane = sidebarNav.locator("#starlight__sidebar");
  await expect(sidebarPane).toBeVisible();
  await expect(sidebarPane.getByRole("link", { name: "Quickstart" })).toBeVisible();
  await expect(sidebarPane.getByRole("link", { name: "End-to-End Guide" })).toBeVisible();
  await expect(sidebarPane.getByRole("link", { name: "Mastra" })).toBeVisible();
  await expect(
    sidebarPane.getByRole("link", { name: "Microsoft Agent Framework (.NET)" }),
  ).toBeVisible();
  await expect(
    sidebarPane.getByRole("link", { name: "AI SDK, Python & tools-json" }),
  ).toBeVisible();
  await expect(sidebarPane.getByRole("link", { name: "Guarantees & Limits" })).toBeVisible();
  await expect(sidebarPane.getByRole("link", { name: "Diagnostic codes" })).toBeVisible();

  for (const id of [
    "quickstart-install",
    "quickstart-check",
    "docs-check",
    "docs-dlx",
    "docs-script",
    "docs-ci",
  ]) {
    await expect(page.locator(`code[data-doc-command="${id}"]`)).toHaveCount(1);
  }
  if (process.env.PUBLIC_TOOLSEAM_VERSION) {
    await expect(page.locator('code[data-doc-command="docs-install"]')).toHaveCount(1);
  }

  const searchTrigger = page.locator("site-search button[data-open-modal]");
  await expect(searchTrigger).toBeVisible();

  const themeSelect = page.locator("header.header starlight-theme-select select");
  await expect(themeSelect).toBeVisible();

  const installHeading = page.getByRole("heading", { name: "Install", exact: true });
  await expect(installHeading).toBeVisible();
  await expect(installHeading).toHaveAttribute("id", "install");
  await expect(page.locator(".docs-button").first()).toHaveCSS("text-decoration-line", "none");
  await expect(page.getByText("Bounded Zod 3 support starts in")).toContainText(
    "1.0.0-beta.2; it is not available in beta.1",
  );
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`published Install docs copy one exact setup prompt with the keyboard and pass Axe (${colorScheme})`, async ({
    context,
    page,
    request,
  }) => {
    const release = await (await request.get("/version.json")).json();
    test.skip(!hasPublishedRelease(release), "Requires a release build");
    const { version } = release;

    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ colorScheme });
    await page.goto("/docs/#install");

    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);

    const button = page.getByRole("button", {
      name: "Onboard your agent to Toolseam",
      exact: true,
    });
    await expect(button).toHaveCount(1);
    await expect(button).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy setup prompt" })).toHaveCount(0);
    const icons = button.locator("[data-harness-icons] svg");
    await expect(icons).toHaveCount(5);
    for (const icon of await icons.all()) {
      await expect(icon).toHaveAttribute("aria-hidden", "true");
    }
    await expect(page.locator("astro-island").filter({ has: button })).not.toHaveAttribute(
      "ssr",
      "",
    );
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);

    const beforeBox = await button.boundingBox();
    expect(beforeBox).not.toBeNull();

    await button.press("Enter");
    const copiedButton = page.getByRole("button", { name: "Setup prompt copied", exact: true });
    await expect(copiedButton).toHaveAttribute("data-copied", "true");
    await expect(copiedButton).toHaveCSS(
      "background-color",
      colorScheme === "light" ? "rgb(236, 253, 245)" : "rgb(5, 40, 31)",
    );
    const afterBox = await copiedButton.boundingBox();
    expect(afterBox).not.toBeNull();
    if (beforeBox && afterBox) {
      expect(Math.abs(afterBox.width - beforeBox.width)).toBeLessThanOrEqual(1);
    }

    await expect(page.getByRole("status", { name: "Setup prompt copy status" })).toHaveText(
      "Copied",
    );
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(setupPrompt(version));
    expect(copied).toContain(`@toolseam/core@${version} as an exact development dependency`);
    expect(copied).toContain(`@toolseam/mastra@${version} as an exact development dependency`);
    expect(copied).toContain("Use the exact Toolseam version selected above throughout");
    const copiedPins = Array.from(
      copied.matchAll(/@toolseam\/(?:core|mastra)@[^"'\s`]+/g),
      (match) => match[0].replace(/[.,;]+$/, ""),
    );
    expect(copiedPins).toEqual([`@toolseam/core@${version}`, `@toolseam/mastra@${version}`]);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);

    for (const width of [360, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      const activeButton = page.getByRole("button", {
        name: /Onboard your agent to Toolseam|Setup prompt copied/,
      });
      await expect(activeButton).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
      const labelBox = await activeButton.locator(".copy-prompt-label").boundingBox();
      const harnesses = activeButton.locator("[data-harness-icons]");
      const harnessesBox = await harnesses.boundingBox();
      expect(labelBox).not.toBeNull();
      expect(harnessesBox).not.toBeNull();
      if (labelBox && harnessesBox && harnessesBox.y >= labelBox.y + labelBox.height - 2) {
        await expect(harnesses).toHaveCSS("border-left-width", "0px");
      }
    }
  });
}

test("published Install docs respect reduced motion on the setup prompt pill", async ({
  page,
  request,
}) => {
  const release = await (await request.get("/version.json")).json();
  test.skip(!hasPublishedRelease(release), "Requires a release build");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/docs/#install");
  const button = page.getByRole("button", {
    name: "Onboard your agent to Toolseam",
    exact: true,
  });
  await expect(button).toBeVisible();
  await expect(button).toHaveCSS("transition-duration", "0s");
});

test("Install docs omit the setup prompt when release metadata is absent or incomplete", async ({
  page,
  request,
}) => {
  const release = await (await request.get("/version.json")).json();
  test.skip(hasPublishedRelease(release), "Requires a build without complete release metadata");

  const response = await page.goto("/docs/#install");
  expect(response?.status()).toBe(200);
  const html = await response?.text();
  expect(html).not.toContain("Onboard your agent to Toolseam");
  expect(html).not.toContain("Copy setup prompt");
  await expect(page.getByRole("button", { name: "Onboard your agent to Toolseam" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copy setup prompt" })).toHaveCount(0);
});

test("docs mobile menu opens cleanly and exposes theme selector", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/docs/");

  const menuButton = page.getByRole("button", { name: "Menu" });
  await expect(menuButton).toBeVisible();
  await menuButton.click();

  await expect(page.locator("#starlight__sidebar")).toBeVisible();
  await expect(page.locator("#starlight__sidebar starlight-theme-select select")).toBeVisible();
});

test("docs supports synchronized Light and Dark brand tokens with Geist and JetBrains Mono", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/docs/");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(page.locator("body")).toHaveCSS("font-family", /Geist Variable/i);
  await expect(page.locator("header.header")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(page.locator(".code-block code").first()).toHaveCSS(
    "font-family",
    /JetBrains Mono Variable/i,
  );

  const darkTokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      bg: style.getPropertyValue("--sl-color-bg").trim().toLowerCase(),
      bgSidebar: style.getPropertyValue("--sl-color-bg-sidebar").trim().toLowerCase(),
      white: style.getPropertyValue("--sl-color-white").trim().toLowerCase(),
      accent: style.getPropertyValue("--sl-color-accent").trim().toLowerCase(),
      fontSans: style.getPropertyValue("--sl-font").trim(),
      fontMono: style.getPropertyValue("--sl-font-mono").trim(),
    };
  });

  expect(darkTokens.bg).toMatch(/^#000(000)?$/);
  expect(darkTokens.bgSidebar).toBe("#1a1b26");
  expect(darkTokens.white).toMatch(/^#fff(fff)?$/);
  expect(darkTokens.accent).toMatch(/^#fff(fff)?$/);
  expect(darkTokens.fontSans).toMatch(/Geist Variable/i);
  expect(darkTokens.fontMono).toMatch(/JetBrains Mono Variable/i);

  await page.locator("header.header starlight-theme-select select").selectOption("light");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page.locator("header.header")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  expect(await page.evaluate(() => window.localStorage.getItem("starlight-theme"))).toBe("light");

  const lightTokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      bg: style.getPropertyValue("--sl-color-bg").trim().toLowerCase(),
      bgSidebar: style.getPropertyValue("--sl-color-bg-sidebar").trim().toLowerCase(),
      text: style.getPropertyValue("--sl-color-text").trim().toLowerCase(),
      accent: style.getPropertyValue("--sl-color-accent").trim().toLowerCase(),
    };
  });

  expect(lightTokens.bg).toMatch(/^#fff(fff)?$/);
  expect(lightTokens.bgSidebar).toBe("#f5f5f5");
  expect(lightTokens.text).toBe("#1a1b26");
  expect(lightTokens.accent).toBe("#1a1b26");

  const fontFamilies = await page.evaluate(() => Array.from(document.fonts, (font) => font.family));
  expect(fontFamilies.some((family) => /source serif/i.test(family))).toBe(false);
});

test("docs search indexes docs pages and excludes the custom landing page", async ({
  page,
  request,
}) => {
  const entryResponse = await request.get("/pagefind/pagefind-entry.json");
  expect(entryResponse.status()).toBe(200);
  const entry = await entryResponse.json();
  expect(entry.languages.en.page_count).toBe(8);

  await page.goto("/docs/");

  const searchButton = page.locator("site-search button[data-open-modal]");
  await expect(searchButton).toBeEnabled();
  await searchButton.click();

  const searchInput = page.locator("#starlight__search input.pagefind-ui__search-input");
  await expect(searchInput).toBeVisible();

  await searchInput.fill('"your AI agent and UI"');
  await expect(page.locator("#starlight__search .pagefind-ui__message")).toContainText(
    /No results|0 results/i,
  );
  await expect(page.locator("#starlight__search .pagefind-ui__result")).toHaveCount(0);

  await searchInput.fill("your AI agent and UI");
  await expect(page.locator("#starlight__search .pagefind-ui__message")).toContainText(
    /your AI agent and UI/,
  );
  const unquotedLinks = page.locator("#starlight__search .pagefind-ui__result-link");
  await expect(unquotedLinks.first()).toBeVisible();
  const unquotedHrefs = await unquotedLinks.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href") || ""),
  );
  expect(unquotedHrefs.length).toBeGreaterThan(0);
  expect(unquotedHrefs.every((href) => href.startsWith("/docs/"))).toBe(true);
  expect(unquotedHrefs.some((href) => href === "/" || href === "/index.html")).toBe(false);

  await searchInput.fill('"Deterministic tool contracts for AI agents and UIs."');
  await expect(page.locator("#starlight__search .pagefind-ui__message")).toContainText(
    /No results|0 results/i,
  );
  await expect(page.locator("#starlight__search .pagefind-ui__result")).toHaveCount(0);

  await searchInput.fill("SEAM-RESULT-002");
  await expect(page.locator("#starlight__search .pagefind-ui__message")).toContainText(
    /SEAM-RESULT-002/,
  );
  const resultLinks = page.locator("#starlight__search .pagefind-ui__result-link");
  await expect(resultLinks.first()).toBeVisible();
  const hrefs = await resultLinks.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href") || ""),
  );
  expect(hrefs.length).toBeGreaterThan(0);
  expect(hrefs.every((href) => href.startsWith("/docs/"))).toBe(true);
  expect(hrefs.some((href) => href === "/" || href === "/index.html")).toBe(false);

  await searchInput.fill("ToolsJsonExporter");
  await expect(page.locator("#starlight__search .pagefind-ui__message")).toContainText(
    /ToolsJsonExporter/,
  );
  await expect(
    page
      .locator('#starlight__search .pagefind-ui__result-link[href*="/docs/adapters/maf-dotnet/"]')
      .first(),
  ).toBeVisible();

  await searchInput.fill("exportProviderManifestFromTools");
  await expect(page.locator("#starlight__search .pagefind-ui__message")).toContainText(
    /exportProviderManifestFromTools/,
  );
  await expect(
    page
      .locator(
        '#starlight__search .pagefind-ui__result-link[href*="/docs/adapters/ai-sdk-and-python/"]',
      )
      .first(),
  ).toBeVisible();

  await searchInput.fill('"TypeScript package reference"');
  await expect(
    page.locator('#starlight__search .pagefind-ui__result-link[href*="/docs/cli/"]').first(),
  ).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`docs sidebar navigates to diagnostic codes and passes Axe (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/docs/");
    await page
      .locator("#starlight__sidebar")
      .getByRole("link", { name: "Diagnostic codes" })
      .click();
    await expect(page).toHaveURL(/\/docs\/diagnostics\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Diagnostic codes");

    for (const code of [
      "SEAM-TOOL-001",
      "SEAM-TOOL-002",
      "SEAM-CONTEXT-001",
      "SEAM-PROTOCOL-001",
      "SEAM-APPROVAL-001",
      "SEAM-INPUT-001",
      "SEAM-INPUT-002",
      "SEAM-INPUT-003",
      "SEAM-RESULT-001",
      "SEAM-RESULT-002",
      "SEAM-RESULT-003",
      "SEAM-RESULT-004",
      "SEAM-SCHEMA-001",
    ]) {
      await expect(page.getByRole("cell", { name: code, exact: true })).toBeVisible();
    }

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  for (const route of [
    "/docs/end-to-end/",
    "/docs/adapters/mastra/",
    "/docs/adapters/maf-dotnet/",
    "/docs/adapters/ai-sdk-and-python/",
    "/docs/guarantees-and-limits/",
  ]) {
    test(`docs route ${route} renders cleanly and passes Axe (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("end-to-end guide creates toolseam.consumer.frontend.json before wire check", async ({
  page,
}) => {
  await page.goto("/docs/end-to-end/");
  const main = page.locator("main");
  await expect(main).toContainText("expectedReturns");
  const text = (await main.textContent()) ?? "";
  const frontendConsumerIdx = text.indexOf("toolseam.consumer.frontend.json");
  const wireCheckIdx = text.indexOf("--provider toolseam.wire.json");
  expect(frontendConsumerIdx).toBeGreaterThan(-1);
  expect(wireCheckIdx).toBeGreaterThan(frontendConsumerIdx);
});

test("landing at / remains the custom landing page and not Starlight", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("your AI agent and UI");
  await expect(page.locator("#starlight__sidebar")).toHaveCount(0);
  await expect(page.locator("site-search")).toHaveCount(0);
  await expect(page.locator(".sl-container")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copy setup prompt" })).toHaveCount(0);
});
