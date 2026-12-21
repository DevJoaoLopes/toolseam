import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState } from "react";

interface ProviderTab {
  id: string;
  label: string;
  filename: string;
  note: string;
  code: string;
}

const providerTabs: readonly ProviderTab[] = [
  {
    id: "mastra",
    label: "Mastra",
    filename: "export-provider.ts · @toolseam/mastra",
    note: "Reads agent tools directly — never calls a model.",
    code: `import { exportProviderManifest } from "@toolseam/mastra";
import { bookingAgent } from "./agent";

const manifest = await exportProviderManifest({
  agent: bookingAgent,
  producer: { name: "booking-agent", version: "1.0.0", buildId: sha },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
});`,
  },
  {
    id: "ai-sdk",
    label: "AI SDK",
    filename: "export-provider.ts · @toolseam/ai",
    note: "Covers Vercel AI SDK & Cloudflare Agents (repo-verified; separate npm publish).",
    code: `import { exportProviderManifestFromTools } from "@toolseam/ai";
import { tools } from "./agent-tools";

const manifest = await exportProviderManifestFromTools({
  tools,
  producer: { name: "weather-agent", version: "1.0.0", buildId: sha },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
});`,
  },
  {
    id: "maf-dotnet",
    label: ".NET MAF",
    filename: "Program.cs · examples/maf-dotnet",
    note: "Exports real AIFunctionDeclaration JSON Schemas via tools-json.",
    code: `File.WriteAllText("tools.json", ToolsJsonExporter.Export(tools));

// Then normalize into a Toolseam provider manifest in CI:
// toolseam manifest --from tools-json tools.json \\
//   --producer-name booking-agent --producer-version 1.0.0 \\
//   --build-id "$GIT_SHA" -o toolseam.provider.json`,
  },
  {
    id: "python",
    label: "Python",
    filename: "export_tools.py · examples/python",
    note: "Zero-dependency tools-json exporter for any Python stack.",
    code: `from toolseam_export import ToolDeclaration, export_tools_json_file

export_tools_json_file(
    [ToolDeclaration(name="getWeather", handler=get_weather, parameters=...)],
    "tools.json",
)
# toolseam manifest --from tools-json tools.json \\
#   --producer-name python-agent --producer-version 1.0.0 \\
#   --build-id "$GIT_SHA" -o toolseam.provider.json`,
  },
];

const consumerSnippet = `import { createConsumerExpectations, defineToolContract } from "@toolseam/core/builders";
import { useFrontendTool } from "@copilotkit/react-core/v2";
import { z } from "zod";

export const confirmBooking = defineToolContract({
  name: "confirmBooking",
  requiresApproval: true,
  parameters: z.object({ bookingId: z.string() }),
  returns: z.object({ confirmed: z.boolean() }),
});

// Same schema drives runtime UI and CI expectations:
useFrontendTool({ ...confirmBooking.tool, handler });
createConsumerExpectations({
  consumer: { name: "booking-ui", version: "1.0.0", buildId: sha },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
  requires: [confirmBooking.requirement],
});`;

export default function CodeBridge() {
  const [tab, setTab] = useState("mastra");

  return (
    <section
      className="positioning-section shell"
      id="how-it-works"
      aria-label="Generated from source code"
    >
      <div className="section-heading">
        <span className="eyebrow eyebrow-plain">GENERATED FROM CODE · NEVER HAND-WRITTEN</span>
        <h2>
          Your code is the contract.
          <br />
          <em>Manifests are build artifacts.</em>
        </h2>
        <p className="section-lead">
          Export what your agent provides from real tool definitions, declare what your UI expects
          once with Standard Schema, and verify both artifacts on every pull request.
        </p>
      </div>

      <div className="code-bridge-grid">
        <article className="code-bridge-card">
          <Tabs value={tab} onValueChange={setTab}>
            <div className="code-bridge-head">
              <span className="code-bridge-role">BACKEND / PROVIDER EXPORTER</span>
              <TabsList className="code-bridge-tabs-list" aria-label="Provider exporter examples">
                {providerTabs.map((item) => (
                  <TabsTrigger key={item.id} value={item.id} className="code-bridge-tab">
                    {item.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {providerTabs.map((item) => (
              <TabsContent
                key={item.id}
                value={item.id}
                forceMount
                hidden={tab !== item.id}
                className="code-bridge-panel"
              >
                <div className="code-bridge-meta">
                  <code>{item.filename}</code>
                  <span>{item.note}</span>
                </div>
                <pre className="code-bridge-pre">
                  <code>{item.code}</code>
                </pre>
              </TabsContent>
            ))}
          </Tabs>
        </article>

        <article className="code-bridge-card">
          <div className="code-bridge-head">
            <span className="code-bridge-role">FRONTEND / CONSUMER CONTRACT</span>
            <span className="code-bridge-pill">Single source of truth</span>
          </div>
          <div className="code-bridge-panel">
            <div className="code-bridge-meta">
              <code>frontend-tools.tsx · @toolseam/core/builders</code>
              <span>Works with Zod 3, Zod 4, Valibot, or any Standard JSON Schema.</span>
            </div>
            <pre className="code-bridge-pre">
              <code>{consumerSnippet}</code>
            </pre>
          </div>
        </article>
      </div>

      <div className="code-bridge-ci-bar" data-stage-theme="dark">
        <span className="wb-badge wb-badge-pass">CI GATE</span>
        <code className="code-bridge-ci-cmd">
          toolseam check --provider toolseam.provider.json --consumer toolseam.consumer.json
          --strict --format junit
        </code>
      </div>
    </section>
  );
}
