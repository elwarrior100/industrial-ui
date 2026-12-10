import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";

/** Claro/escuro: começa pela preferência do sistema e guarda a escolha. */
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
  // a mesma função entre renders: quem a usa num efeito (os atalhos) não volta a subscrever a cada 2 s
  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);
  return { theme, toggle };
}

/** Lê um token de cor do CSS (os gráficos usam as mesmas cores que o resto da página). */
export const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
