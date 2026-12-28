import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { hasPublishedRelease, setupPrompt } from "../src/lib/setup-prompt";

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`landing at ${width}px has loaded artwork and no overflow`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("your AI agent and UI");
    await expect(page.locator(".hero-guarantees")).toContainText("Zero LLM calls");
    await expect(page.locator(".hero-guarantees")).toContainText("Deterministic in ms");
    await expect(page.locator(".ecosystem img")).toHaveCount(5);
    for (const img of await page.locator(".ecosystem img").all()) {
      await expect
        .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    }
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`landing-${width}.png`) });
    await page.getByRole("link", { name: "Get started" }).click();
    await expect(page).toHaveURL(/\/docs\//);
  });
}

test("hero workbench switches across verified drift and sync scenarios above the fold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");

  const workbench = page.getByTestId("hero-workbench");
  const output = page.getByTestId("workbench-output");

  await expect(workbench).toHaveAttribute("data-mode", "result-drift");
  await expect(output).toContainText("SEAM-RESULT-002");
  await expect(workbench).toContainText('"required": ["id", "total"]');
  await expect(workbench.locator(".workbench-code").first()).not.toContainText("//");

  const outputBox = await output.boundingBox();
  expect(outputBox).not.toBeNull();
  if (outputBox) {
    expect(outputBox.y + outputBox.height).toBeLessThanOrEqual(960);
  }

  await page.getByRole("button", { name: "Approval drift" }).click();
  await expect(workbench).toHaveAttribute("data-mode", "approval-drift");
  await expect(output).toContainText("SEAM-APPROVAL-001");
  await expect(workbench).toContainText('"expectedRequiresApproval": true');

  await page.getByRole("button", { name: "Input enum" }).click();
  await expect(workbench).toHaveAttribute("data-mode", "input-drift");
  await expect(output).toContainText("SEAM-INPUT-002");
  await expect(workbench).toContainText('"refunded"');

  await page.getByRole("button", { name: "In sync" }).click();
  await expect(workbench).toHaveAttribute("data-mode", "in-sync");
  await expect(output).toContainText("Compatible contracts");
  await expect(output).toContainText("exit 0");

  await page.getByRole("button", { name: "Result drift" }).click();
  await expect(workbench).toHaveAttribute("data-mode", "result-drift");
  await expect(output).toContainText("SEAM-RESULT-002");
});

test("scroll narrative reaches all states and reverses", async ({ page }) => {
  await page.goto("/");
  await page.locator(".contract-story").scrollIntoViewIfNeeded();
  await expect(page.locator(".contract-story")).toHaveClass(/is-enhanced/);
  for (const stage of [0, 1, 2, 3, 1, 0]) {
    await page.locator(".contract-story").evaluate((el, value) => {
      document.documentElement.style.scrollBehavior = "auto";
      const start = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, start + (el.clientHeight - window.innerHeight) * ((value + 0.4) / 4));
    }, stage);
    await expect(page.locator(".animated-story .story-scene")).toHaveAttribute(
      "data-stage",
      String(stage),
    );
  }
});

test("docs tabs support keyboard and command copying", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/docs/");
  const tabs = page.getByRole("tablist", { name: "Quickstart commands" });
  const quickstart = page.locator("astro-island").filter({ has: tabs });
  await expect(quickstart).not.toHaveAttribute("ssr", "");
  await quickstart.getByRole("tab", { name: /1\. (Install|Build locally)/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(quickstart.getByRole("tab", { name: "2. Run check" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await quickstart.getByRole("button", { name: "Copy command" }).click();
  await expect(quickstart.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("--strict");
  const response = await page.request.get("/examples/provider.json");
  expect((await response.json()).tools[0].name).toBe("getOrder");
});

test("reduced motion uses the static narrative", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator(".contract-story").scrollIntoViewIfNeeded();
  await expect(page.locator(".static-story")).toBeVisible();
  await expect(page.locator(".animated-story")).toBeHidden();
});

test("without JavaScript the workbench, narrative, and quickstart are readable", async ({
  browser,
  baseURL,
  request,
}) => {
  const release = await (await request.get("/version.json")).json();
  const published = hasPublishedRelease(release);
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("workbench-output")).toContainText("SEAM-RESULT-002");
  if (published) {
    await expect(
      page.getByRole("button", { name: "Onboard your agent to Toolseam", exact: true }),
    ).toBeVisible();
  }
  await expect(page.locator("#how-it-works")).toContainText("exportProviderManifest");
  await expect(page.locator("#how-it-works")).toContainText("defineToolContract");
  await expect(page.locator(".static-story")).toBeVisible();
  await expect(page.locator(".static-story .story-scene")).toHaveCount(4);
  await page.goto("/docs/");
  await expect(page.locator(".code-block").first()).toContainText(
    /pnpm build:core|@toolseam\/core/,
  );
  await expect(page.locator(".code-block").first()).toBeVisible();
  await context.close();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`published landing hero copies exact setup prompt with five harness icons and passes Axe (${colorScheme})`, async ({
    context,
    page,
    request,
  }) => {
    const release = await (await request.get("/version.json")).json();
    test.skip(!hasPublishedRelease(release), "Requires a release build");
    const { version } = release;

    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.emulateMedia({ colorScheme });
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);

    const hero = page.locator("section.hero");
    const button = hero.getByRole("button", {
      name: "Onboard your agent to Toolseam",
      exact: true,
    });
    await expect(button).toHaveCount(1);
    await expect(button).toBeVisible();
    const icons = button.locator("[data-harness-icons] svg");
    await expect(icons).toHaveCount(5);
    for (const icon of await icons.all()) {
      await expect(icon).toHaveAttribute("aria-hidden", "true");
    }
    await expect(
      hero.locator("astro-island").filter({
        has: page.getByRole("button", { name: "Onboard your agent to Toolseam", exact: true }),
      }),
    ).not.toHaveAttribute("ssr", "");

    const workbenchBox = await page.getByTestId("hero-workbench").boundingBox();
    expect(workbenchBox).not.toBeNull();
    if (workbenchBox) {
      expect(workbenchBox.y + workbenchBox.height).toBeLessThanOrEqual(960);
    }
    const outputBox = await page.getByTestId("workbench-output").boundingBox();
    expect(outputBox).not.toBeNull();
    if (outputBox) {
      expect(outputBox.y + outputBox.height).toBeLessThanOrEqual(960);
    }

    const beforeBox = await button.boundingBox();
    expect(beforeBox).not.toBeNull();

    await button.press("Enter");
    const copiedButton = hero.getByRole("button", { name: "Setup prompt copied", exact: true });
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

    await expect(hero.getByRole("status", { name: "Setup prompt copy status" })).toHaveText(
      "Copied",
    );
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(setupPrompt(version));
    const copiedPins = Array.from(
      copied.matchAll(/@toolseam\/(?:core|mastra)@[^"'\s`]+/g),
      (match) => match[0].replace(/[.,;]+$/, ""),
    );
    expect(copiedPins).toEqual([`@toolseam/core@${version}`, `@toolseam/mastra@${version}`]);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);

    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(
        hero.getByRole("button", { name: /Onboard your agent to Toolseam|Setup prompt copied/ }),
      ).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
    }
  });
}

test("published landing setup prompt resets after timeout, re-announces, and surfaces clipboard errors", async ({
  context,
  page,
  request,
}) => {
  const release = await (await request.get("/version.json")).json();
  test.skip(!hasPublishedRelease(release), "Requires a release build");

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");

  const hero = page.locator("section.hero");
  const button = hero.getByRole("button", {
    name: "Onboard your agent to Toolseam",
    exact: true,
  });
  await expect(
    hero.locator("astro-island").filter({
      has: page.getByRole("button", { name: "Onboard your agent to Toolseam", exact: true }),
    }),
  ).not.toHaveAttribute("ssr", "");

  await button.click();
  await expect(hero.getByRole("status", { name: "Setup prompt copy status" })).toHaveText("Copied");
  await expect(button).toHaveAttribute("data-copied", "false", { timeout: 5000 });
  await expect(hero.getByRole("status", { name: "Setup prompt copy status" })).toHaveText("");

  await button.click();
  await expect(
    hero.getByRole("button", { name: "Setup prompt copied", exact: true }),
  ).toHaveAttribute("data-copied", "true");
  await expect(hero.getByRole("status", { name: "Setup prompt copy status" })).toHaveText("Copied");

  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () => Promise.reject(new Error("denied")),
      },
    });
  });

  await hero.locator(".copy-prompt-pill").click();
  const errorStatus = hero.getByRole("status", { name: "Setup prompt copy status" });
  await expect(errorStatus).toBeVisible();
  await expect(errorStatus).toHaveText("Could not copy the setup prompt.");
  await expect(button).toHaveAttribute("data-copied", "false");

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(results.violations).toEqual([]);

  await page.setViewportSize({ width: 360, height: 844 });
  await expect(errorStatus).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
});

test("landing hero omits the setup prompt when release metadata is absent or incomplete", async ({
  page,
  request,
}) => {
  const release = await (await request.get("/version.json")).json();
  test.skip(hasPublishedRelease(release), "Requires a build without complete release metadata");

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  const html = await response?.text();
  expect(html).not.toContain("Onboard your agent to Toolseam");
  await expect(page.getByRole("button", { name: "Onboard your agent to Toolseam" })).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of ["/", "/docs/"]) {
    test(`accessibility (${colorScheme}): ${path}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("framework support grid lists available links and disabled soon frameworks", async ({
  page,
}) => {
  await page.goto("/");

  const grid = page.locator('section[aria-label="Framework support"]');
  await expect(grid).toBeVisible();

  const availableFrameworks = [
    {
      name: "Mastra",
      expectedHref: "/docs/adapters/mastra/",
      expectedContent: "exportProviderManifest",
    },
    {
      name: "Microsoft Agent Framework",
      expectedHref: "/docs/adapters/maf-dotnet/",
      expectedContent: "ToolsJsonExporter",
    },
  ];
  const soonNames = ["LangGraph", "Pydantic AI", "Google ADK", "OpenAI Agents SDK", "CrewAI"];

  const links = grid.locator("a.framework-card-available");
  await expect(links).toHaveCount(availableFrameworks.length);
  for (const [index, framework] of availableFrameworks.entries()) {
    const link = links.nth(index);
    await expect(link).toBeVisible();
    await expect(link).toContainText(framework.name);
    const href = await link.getAttribute("href");
    expect(href).toBe(framework.expectedHref);
    if (href) {
      const response = await page.request.get(href);
      expect(response.status()).toBe(200);
      expect(await response.text()).toContain(framework.expectedContent);
    }
  }

  const anyStackLink = grid.locator(".framework-any-stack a");
  await expect(anyStackLink).toBeVisible();
  await expect(grid.locator(".framework-any-stack")).toContainText("repo-verified");
  const anyStackHref = await anyStackLink.getAttribute("href");
  expect(anyStackHref).toBe("/docs/adapters/ai-sdk-and-python/");
  if (anyStackHref) {
    const response = await page.request.get(anyStackHref);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("tools-json");
  }

  const buttons = grid.getByRole("button");
  await expect(buttons).toHaveCount(soonNames.length);
  for (const [index, name] of soonNames.entries()) {
    const button = buttons.nth(index);
    await expect(button).toBeVisible();
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("type", "button");
    await expect(button).toContainText(name);
    await expect(button).toContainText("Soon");
    await expect(button.locator("img")).toHaveCount(1);
  }

  for (const img of await grid.locator("img").all()) {
    await expect
      .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  }

  await expect(grid).not.toContainText(/CopilotKit/i);
  await expect(grid).not.toContainText(/AG-UI|AG\u2011UI/i);

  const ecosystem = page.locator(".ecosystem");
  await expect(ecosystem).not.toContainText(/\b(Available|Soon)\b/i);

  const ecosystemBox = await ecosystem.boundingBox();
  const gridBox = await grid.boundingBox();
  expect(ecosystemBox).not.toBeNull();
  expect(gridBox).not.toBeNull();
  if (ecosystemBox && gridBox) {
    expect(gridBox.y).toBeGreaterThanOrEqual(ecosystemBox.y + ecosystemBox.height);
  }
});

test("code bridge switches provider exporters and keeps consumer contract visible", async ({
  page,
}) => {
  await page.goto("/");

  const section = page.locator('#how-it-works[aria-label="Generated from source code"]');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();
  await expect(section).toContainText("exportProviderManifest");
  await expect(section).toContainText("defineToolContract");
  await expect(section).toContainText("useFrontendTool");
  await expect(section).toContainText("protocolProfile");
  await expect(section).toContainText("contextProfile");

  await section.getByRole("tab", { name: "AI SDK" }).click();
  await expect(section).toContainText("exportProviderManifestFromTools");
  await expect(section).toContainText("repo-verified");

  await section.getByRole("tab", { name: ".NET MAF" }).click();
  await expect(section).toContainText("ToolsJsonExporter.Export");

  await section.getByRole("tab", { name: "Python" }).click();
  await expect(section).toContainText("export_tools_json_file");
  await expect(section).toContainText("--producer-name");
  await expect(section).toContainText("--build-id");
  await expect(section).toContainText("defineToolContract");
});

test("why toolseam states CI guarantees, when not to use it, and real CLI output", async ({
  page,
}) => {
  await page.goto("/");

  const why = page.locator('#why-toolseam[aria-label="Why Toolseam"]');
  await expect(why).toBeVisible();
  await expect(why).toContainText("InferUITools");
  await expect(why).toContainText("ag-ui-validate");
  await expect(why).toContainText("mcp-contracts");
  await expect(why).toContainText("SEAM-SCHEMA-001");

  const quickstart = page.locator("#quickstart");
  await expect(quickstart.locator("pre")).toContainText("Toolseam Check Passed");
  await expect(quickstart.locator("pre")).toContainText("--strict");
  await expect(quickstart.locator("pre")).not.toContainText("--format junit");
  await expect(quickstart).toContainText("--format junit");
  await expect(quickstart).not.toContainText("…");
});
