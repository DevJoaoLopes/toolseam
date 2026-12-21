import { useState } from "react";

export default function CopyPrompt({ prompt }: { prompt: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setMessage("Copied");
    } catch {
      setMessage("Could not copy the setup prompt.");
    }
  }

  return (
    <div className="copy-prompt">
      <button className="copy-button" type="button" onClick={copy}>
        Copy setup prompt
      </button>
      <output className="copy-status" aria-label="Setup prompt copy status">
        {message}
      </output>
    </div>
  );
}
