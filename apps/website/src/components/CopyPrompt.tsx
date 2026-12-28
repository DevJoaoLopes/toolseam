import { useEffect, useRef, useState } from "react";
import HarnessIcons from "./HarnessIcons";

function CopyIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
    </svg>
  );
}

export default function CopyPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function copy() {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    const requestId = ++requestIdRef.current;
    setMessage("");
    try {
      await navigator.clipboard.writeText(prompt);
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      setHasError(false);
      setCopied(true);
      setMessage("Copied");
      timerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) {
          return;
        }
        timerRef.current = undefined;
        setCopied(false);
        setMessage("");
      }, 2400);
    } catch {
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      setCopied(false);
      setHasError(true);
      setMessage("Could not copy the setup prompt.");
    }
  }

  return (
    <div className="copy-prompt">
      <button
        className="copy-prompt-pill"
        type="button"
        data-copied={copied ? "true" : "false"}
        onClick={copy}
      >
        <span className="copy-prompt-label">
          {copied ? <CheckIcon /> : <CopyIcon />}
          <span className="copy-prompt-text">
            <span className="copy-prompt-sizer" aria-hidden="true">
              Onboard your agent to Toolseam
            </span>
            <span>{copied ? "Setup prompt copied" : "Onboard your agent to Toolseam"}</span>
          </span>
        </span>
        <HarnessIcons />
      </button>
      <output
        className={hasError ? "copy-prompt-status copy-prompt-status-error" : "copy-prompt-status"}
        aria-label="Setup prompt copy status"
      >
        {message}
      </output>
    </div>
  );
}
