import { useEffect, useState } from "react";

// The initial theme is applied by an inline script in index.html (before first paint)
// so there's no light flash. This hook keeps React in sync and persists changes.
const KEY = "theme";

const readStored = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage can be unavailable (private mode); fall back to system preference
  }
};

export function useTheme() {
  const [theme, setTheme] = useState(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0a101c" : "#0b1b33");
  }, [theme]);

  // Follow the system setting until the user picks a theme explicitly.
  useEffect(() => {
    if (readStored()) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e) => setTheme(e.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const toggle = () =>
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* not persisted this time */
      }
      return next;
    });

  return [theme, toggle];
}
