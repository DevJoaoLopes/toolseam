import { expect, test } from "@playwright/test";

test("landing adapts to OS Light and Dark preferences and keeps dark Velaris stage", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page.locator("meta[name='theme-color']")).toHaveAttribute("content", "#ffffff");
  await expect(page.getByTestId("hero-workbench")).toHaveCSS("background-color", "rgb(0, 0, 0)");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(page.locator("meta[name='theme-color']")).toHaveAttribute("content", "#000000");
});

test("landing theme toggle persists via starlight-theme and syncs into /docs/", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("header astro-island")).not.toHaveAttribute("ssr", "");

  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => window.localStorage.getItem("starlight-theme"))).toBe("dark");

  await page.goto("/docs/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");

  await page.goto("/");
  await expect(page.locator("header astro-island")).not.toHaveAttribute("ssr", "");
  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => window.localStorage.getItem("starlight-theme"))).toBe("light");

  await page.goto("/docs/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("landing uses Geist Variable and JetBrains Mono Variable without loading Source Serif", async ({
  page,
}) => {
  await page.goto("/");

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText("your AI agent and UI");
  await expect(heading.locator("em")).toHaveCSS("font-family", /Geist Variable/i);
  await expect(page.getByTestId("workbench-output").locator("code")).toHaveCSS(
    "font-family",
    /JetBrains Mono Variable/i,
  );

  const fontFamilies = await page.evaluate(() => Array.from(document.fonts, (font) => font.family));
  expect(fontFamilies.some((family) => /source serif/i.test(family))).toBe(false);
});
