import { useEffect, useState } from "react";

export type Theme = "light" | "dark";

/** Claro/escuro: começa pela preferência do sistema e guarda a escolha. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("theme") as Theme | null;
    return saved ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}

/** Lê um token de cor do CSS (os gráficos usam as mesmas cores que o resto da página). */
export const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
