import Velaris from "@/components/ui/velaris";
import { useState } from "react";

type WorkbenchMode = "drift" | "sync";

export default function HeroWorkbench() {
  const [mode, setMode] = useState<WorkbenchMode>("drift");
  const isDrift = mode === "drift";

  return (
    <div
      className="workbench-stage"
      data-stage-theme="dark"
      data-testid="hero-workbench"
      data-mode={mode}
    >
      <Velaris speed={0.42} grain={0.22} scale={1.12}>
        <div className="workbench-chrome">
          <div className="workbench-title">
            <span className="workbench-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>toolseam check · ag-ui@0.1</span>
          </div>
          <fieldset
            className="workbench-toggle"
            aria-label="Contract state simulation"
            data-testid="workbench-toggle"
          >
            <button
              type="button"
              className="workbench-toggle-btn"
              aria-pressed={isDrift}
              data-active-state={isDrift ? "drift" : undefined}
              onClick={() => setMode("drift")}
            >
              Break contract · exit 1
            </button>
            <button
              type="button"
              className="workbench-toggle-btn"
              aria-pressed={!isDrift}
              data-active-state={!isDrift ? "sync" : undefined}
              onClick={() => setMode("sync")}
            >
              In sync · exit 0
            </button>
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
                <span className="wb-line wb-line-muted">{'"tool": "getOrder",'}</span>
                <span className="wb-line wb-line-muted">{'"returns": {'}</span>
                <span className="wb-line">{'  "id": { "type": "string" },'}</span>
                <span className={isDrift ? "wb-line wb-line-fail" : "wb-line wb-line-pass"}>
                  {isDrift
                    ? '  "amount": { "type": "number" }  // renamed'
                    : '  "total": { "type": "number" }   // matched'}
                </span>
                <span className="wb-line wb-line-muted">{"}"}</span>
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
                <span className="wb-line wb-line-muted">{'"requires": "getOrder",'}</span>
                <span className="wb-line wb-line-muted">{'"expectedReturns": {'}</span>
                <span className="wb-line">{'  "id": { "type": "string" },'}</span>
                <span className={isDrift ? "wb-line wb-line-fail" : "wb-line wb-line-pass"}>
                  {isDrift
                    ? '  "total": { "type": "number" }   // missing'
                    : '  "total": { "type": "number" }   // verified'}
                </span>
                <span className="wb-line wb-line-muted">{"}"}</span>
              </code>
            </pre>
          </section>
        </div>

        <div className="workbench-cli" aria-live="polite" data-testid="workbench-output">
          <div className="workbench-cli-main">
            <span className={isDrift ? "wb-badge wb-badge-fail" : "wb-badge wb-badge-pass"}>
              {isDrift ? "FAIL · exit 1" : "PASS · exit 0"}
            </span>
            <code className="workbench-cli-msg">
              {isDrift
                ? "SEAM-RESULT-002 · Missing required result field: total"
                : "✓ getOrder · Compatible contracts · exit 0"}
            </code>
          </div>
          <span className="workbench-cli-meta">
            {isDrift ? "1 tool checked · 1 error" : "1 tool checked · 0 diagnostics"}
          </span>
        </div>
      </Velaris>
    </div>
  );
}
