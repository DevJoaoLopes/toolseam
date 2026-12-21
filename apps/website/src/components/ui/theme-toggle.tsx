import { useEffect, useState } from "react";

type ThemePref = "" | "light" | "dark";

const STORAGE_KEY = "starlight-theme";

function readStoredTheme(): ThemePref {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === "light" || raw === "dark" ? raw : "";
  } catch {
    return "";
  }
}

function resolveTheme(pref: ThemePref): "light" | "dark" {
  if (pref === "light" || pref === "dark") return pref;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function applyTheme(pref: ThemePref) {
  const resolved = resolveTheme(pref);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", resolved === "light" ? "#ffffff" : "#000000");
  }
}

export default function ThemeToggle() {
  const [pref, setPref] = useState<ThemePref>("");

  useEffect(() => {
    const sync = () => {
      const stored = readStoredTheme();
      setPref(stored);
      applyTheme(stored);
    };
    sync();

    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onMediaChange = () => {
      if (readStoredTheme() === "") applyTheme("");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) sync();
    };

    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const selectTheme = (next: ThemePref) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors in restricted browsing contexts.
    }
    setPref(next);
    applyTheme(next);
  };

  return (
    <fieldset className="theme-toggle" aria-label="Color theme">
      <button
        type="button"
        className="theme-toggle-btn"
        aria-label="System theme"
        aria-pressed={pref === ""}
        title="System theme"
        onClick={() => selectTheme("")}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect
            x="2"
            y="2.5"
            width="12"
            height="8.5"
            rx="1.5"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M5.5 13.5h5M8 11v2.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <button
        type="button"
        className="theme-toggle-btn"
        aria-label="Light theme"
        aria-pressed={pref === "light"}
        title="Light theme"
        onClick={() => selectTheme("light")}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <button
        type="button"
        className="theme-toggle-btn"
        aria-label="Dark theme"
        aria-pressed={pref === "dark"}
        title="Dark theme"
        onClick={() => selectTheme("dark")}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M12.8 9.9A5.4 5.4 0 0 1 6.1 3.2a5.5 5.5 0 1 0 6.7 6.7Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </fieldset>
  );
}
