import react from "@astrojs/react";
import starlight from "@astrojs/starlight";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

const production = process.env.PUBLIC_DEPLOY_ENV === "production";
const origin = process.env.SITE_URL || undefined;

const head = [
  {
    tag: "meta",
    attrs: {
      name: "theme-color",
      media: "(prefers-color-scheme: light)",
      content: "#ffffff",
    },
  },
  {
    tag: "meta",
    attrs: {
      name: "theme-color",
      media: "(prefers-color-scheme: dark)",
      content: "#000000",
    },
  },
];

if (!production || !origin) {
  head.push({ tag: "meta", attrs: { name: "robots", content: "noindex, nofollow" } });
}

if (origin) {
  head.push({
    tag: "meta",
    attrs: { property: "og:image", content: new URL("/og.png", origin).href },
  });
}

export default defineConfig({
  site: origin,
  output: "static",
  integrations: [
    react(),
    starlight({
      title: "Toolseam",
      description:
        "Build Toolseam, describe your provider and consumer contracts, and catch incompatible tool changes in CI.",
      favicon: "/favicon.svg",
      head,
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/DevJoaoLopes/toolseam",
        },
      ],
      customCss: ["./src/styles/starlight.css"],
      components: {
        SiteTitle: "./src/components/docs/DocsSiteTitle.astro",
        Footer: "./src/components/docs/DocsFooter.astro",
      },
      expressiveCode: {
        themes: ["github-dark", "github-light"],
        useStarlightDarkModeSwitch: true,
        minSyntaxHighlightingColorContrast: 5.5,
        styleOverrides: {
          codeFontFamily: '"JetBrains Mono Variable", ui-monospace, "SF Mono", Menlo, monospace',
          uiFontFamily: '"Geist Variable", ui-sans-serif, system-ui, -apple-system, sans-serif',
          codeBackground: ({ theme }) => (theme.type === "dark" ? "#1a1b26" : "#f5f5f5"),
          borderColor: ({ theme }) => (theme.type === "dark" ? "#27293b" : "#e5e5e5"),
          borderRadius: "10px",
          focusBorder: ({ theme }) => (theme.type === "dark" ? "#ffffff" : "#000000"),
          frames: {
            editorBackground: ({ theme }) => (theme.type === "dark" ? "#1a1b26" : "#f5f5f5"),
            terminalBackground: ({ theme }) => (theme.type === "dark" ? "#1a1b26" : "#f5f5f5"),
            editorTabBarBackground: ({ theme }) => (theme.type === "dark" ? "#000000" : "#ffffff"),
            terminalTitlebarBackground: ({ theme }) =>
              theme.type === "dark" ? "#000000" : "#ffffff",
            frameBoxShadowCssValue: "none",
          },
        },
      },
      sidebar: [
        {
          label: "Getting Started",
          items: [{ label: "Quickstart", slug: "docs" }],
        },
        {
          label: "Reference",
          items: [{ label: "Diagnostic codes", slug: "docs/diagnostics" }],
        },
      ],
    }),
  ],
  vite: { plugins: [tailwindcss()] },
});
