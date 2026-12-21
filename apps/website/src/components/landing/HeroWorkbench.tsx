import Velaris from "@/components/ui/velaris";
import { type WorkbenchScenarioId, workbenchScenarios } from "@/data/workbench-scenarios";
import { useState } from "react";

function lineClass(tone?: "muted" | "fail" | "pass"): string {
  if (tone === "fail") return "wb-line wb-line-fail";
  if (tone === "pass") return "wb-line wb-line-pass";
  if (tone === "muted") return "wb-line wb-line-muted";
  return "wb-line";
}

export default function HeroWorkbench() {
  const [scenarioId, setScenarioId] = useState<WorkbenchScenarioId>("result-drift");
  const scenario =
    workbenchScenarios.find((item) => item.id === scenarioId) ?? workbenchScenarios[0];
  const isPass = scenario.status === "pass";

  return (
    <div
      className="workbench-stage"
      data-stage-theme="dark"
      data-testid="hero-workbench"
      data-mode={scenario.id}
    >
      <Velaris speed={0.42} grain={0.22} scale={1.12}>
        <div className="workbench-chrome">
          <div className="workbench-title">
            <span className="workbench-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>toolseam check --strict</span>
          </div>
          <fieldset
            className="workbench-toggle"
            aria-label="Verified contract scenarios"
            data-testid="workbench-toggle"
          >
            {workbenchScenarios.map((item) => {
              const active = item.id === scenario.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="workbench-toggle-btn"
                  aria-pressed={active}
                  data-active-state={
                    active ? (item.status === "pass" ? "sync" : "drift") : undefined
                  }
                  onClick={() => setScenarioId(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </fieldset>
        </div>

        <div className="workbench-grid">
          <section className="workbench-pane" aria-label="Agent provider manifest">
            <div className="workbench-pane-head">
              <span className="workbench-pane-role">AGENT PROVIDES</span>
              <span>toolseam.provider.json</span>
            </div>
            <pre className="workbench-code">
              <code>
                {scenario.providerLines.map((line) => (
                  <span key={`${scenario.id}-p-${line.text}`} className={lineClass(line.tone)}>
                    {line.text}
                  </span>
                ))}
              </code>
            </pre>
          </section>

          <section className="workbench-pane" aria-label="UI consumer manifest">
            <div className="workbench-pane-head">
              <span className="workbench-pane-role">UI EXPECTS</span>
              <span>toolseam.consumer.json</span>
            </div>
            <pre className="workbench-code">
              <code>
                {scenario.consumerLines.map((line) => (
                  <span key={`${scenario.id}-c-${line.text}`} className={lineClass(line.tone)}>
                    {line.text}
                  </span>
                ))}
              </code>
            </pre>
          </section>
        </div>

        <div className="workbench-cli" aria-live="polite" data-testid="workbench-output">
          <div className="workbench-cli-main">
            <span className={isPass ? "wb-badge wb-badge-pass" : "wb-badge wb-badge-fail"}>
              {scenario.badge}
            </span>
            <code className="workbench-cli-msg">{scenario.cliMessage}</code>
          </div>
          <span className="workbench-cli-meta">{scenario.cliMeta}</span>
        </div>
      </Velaris>
    </div>
  );
}
