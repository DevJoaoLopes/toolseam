import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "cheerio";
import Turndown from "turndown";
import { gfm } from "turndown-plugin-gfm";

const dist = new URL("../dist/", import.meta.url);
const turnDown = new Turndown({ headingStyle: "atx", codeBlockStyle: "fenced" }).use(gfm);
const origin = "https://toolseam.invalid";

for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!file.isFile() || !file.name.endsWith(".html")) continue;
  const htmlFile = relative(fileURLToPath(dist), join(file.parentPath, file.name)).replaceAll(
    "\\",
    "/",
  );
  const $ = load(readFileSync(new URL(htmlFile, dist), "utf8"));
  const main = $("main");
  if (main.length !== 1) throw new Error(`Expected one content region in ${htmlFile}`);
  main.find("button, script, style, link, footer, nav, svg, [aria-hidden=true], .sr-only").remove();
  main.find("img[alt='']").remove();
  // The landing workbench and animations repeat examples with a visual layout.
  if (htmlFile === "index.html") main.find("astro-island, .eyebrow, .scroll-cue").remove();

  // Expressive Code renders each source line in a separate div inside the code element.
  main.find("pre[data-language]").each((_, pre) => {
    const block = $(pre);
    const lines = block
      .find(".ec-line > .code")
      .map((_, line) => $(line).text())
      .get();
    if (lines.length === 0) return;
    const language = block.attr("data-language");
    block.empty().append($("<code>").attr("class", `language-${language}`).text(lines.join("\n")));
  });

  const page = htmlFile.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
  const pageUrl = new URL(`/${page}`, origin);
  main.find("a[href], img[src]").each((_, element) => {
    const node = $(element);
    const attribute = element.name === "a" ? "href" : "src";
    const value = node.attr(attribute);
    if (!value || value.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(value)) return;
    const target = new URL(value, pageUrl);
    node.attr(attribute, `${target.pathname}${target.search}${target.hash}`);
  });

  const markdown = turnDown.turndown(main.html());
  if (!markdown.trim()) throw new Error(`No Markdown content generated from ${htmlFile}`);
  const output = `${page.replace(/\/$/, "") || "index"}.md`;
  writeFileSync(new URL(output, dist), `${markdown}\n`, { flag: "wx" });
}
