import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const directory = mkdtempSync(join(tmpdir(), "toolseam-pages-"));
try {
  const assets = join(directory, "assets");
  cpSync(new URL("../dist/", import.meta.url), assets, { recursive: true });
  const pages = fileURLToPath(new URL("../../../scripts/deploy/pages.mjs", import.meta.url));
  execFileSync(process.execPath, [pages, "bundle", assets], { stdio: "inherit" });

  const windows = process.platform === "win32";
  const server = spawn(
    windows ? "npx.cmd" : "npx",
    ["--yes", "wrangler@4.174.0", "pages", "dev", "assets", "--ip", "127.0.0.1", "--port", "4322"],
    {
      cwd: directory,
      stdio: "inherit",
      shell: windows,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    },
  );
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => server.kill(signal));
  }
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("exit", (code) => {
      if (code) process.exitCode = code;
      resolve();
    });
  });
} finally {
  rmSync(directory, { recursive: true, force: true });
}
