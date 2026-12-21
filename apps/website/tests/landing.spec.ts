import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`landing at ${width}px has loaded artwork and no overflow`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("your AI agent and UI");
    await expect(page.locator(".hero-example")).toContainText("FAIL · getOrder");
    await expect(page.locator(".hero-example")).toContainText("requires total.");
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

test("hero workbench toggles between drift exit 1 and sync exit 0", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");

  const workbench = page.getByTestId("hero-workbench");
  const output = page.getByTestId("workbench-output");

  await expect(workbench).toHaveAttribute("data-mode", "drift");
  await expect(output).toContainText("SEAM-RESULT-002");
  await expect(workbench).toContainText('"amount"');

  const outputBox = await output.boundingBox();
  expect(outputBox).not.toBeNull();
  if (outputBox) {
    expect(outputBox.y + outputBox.height).toBeLessThanOrEqual(960);
  }

  await page.getByRole("button", { name: "In sync · exit 0" }).click();
  await expect(workbench).toHaveAttribute("data-mode", "sync");
  await expect(output).toContainText("Compatible contracts");
  await expect(output).toContainText("exit 0");

  await page.getByRole("button", { name: "Break contract · exit 1" }).click();
  await expect(workbench).toHaveAttribute("data-mode", "drift");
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
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("workbench-output")).toContainText("SEAM-RESULT-002");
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

  const availableNames = ["Mastra", "Microsoft Agent Framework"];
  const soonNames = ["LangGraph", "Pydantic AI", "Google ADK", "OpenAI Agents SDK", "CrewAI"];

  const links = grid.getByRole("link");
  await expect(links).toHaveCount(availableNames.length);
  for (const [index, name] of availableNames.entries()) {
    const link = links.nth(index);
    await expect(link).toBeVisible();
    await expect(link).toContainText(name);
    const href = await link.getAttribute("href");
    expect(href).toMatch(/^\/docs\//);
    if (href) {
      const response = await page.request.get(href);
      expect(response.status()).toBe(200);
    }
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
