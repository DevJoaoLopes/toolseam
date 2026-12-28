export function hasPublishedRelease(info: { version: string; releaseTag: string }): boolean {
  return info.version !== "unreleased" && info.releaseTag === `v${info.version}`;
}

export function setupPrompt(version: string): string {
  return [
    `Add Toolseam to this project. Install @toolseam/core@${version} as an exact development dependency using this project's package manager.`,
    `If the project uses a Mastra provider, also install @toolseam/mastra@${version} as an exact development dependency.`,
    "Then follow https://github.com/DevJoaoLopes/toolseam/blob/main/skills/generate-contracts/SKILL.md to generate and validate the project's contract manifests. Use the exact Toolseam version selected above throughout; do not substitute a version from an example.",
  ].join("\n");
}
