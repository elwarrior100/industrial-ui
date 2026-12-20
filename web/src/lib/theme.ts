import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";

/** Light/dark: starts from the system preference and remembers the choice. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);
  // the same function across renders: effects using it (shortcuts) do not resubscribe every 2 s
  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);
  return { theme, toggle };
}

/** Reads a colour token from the CSS (charts use the same colours as the rest of the page). */
export const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
