// ECharts com importação por módulos: só entram os tipos de gráfico usados (o pacote fica ~3x mais pequeno).
import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, CanvasRenderer]);

/** Um gráfico. `label` é o que um leitor de ecrã anuncia (o canvas não tem texto); sem animação se o sistema pedir
 *  movimento reduzido. */
export function Chart({ option, height = 220, deps = [], label }: { option: EChartsCoreOption; height?: number; deps?: unknown[]; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    chart.current = echarts.init(el.current!, undefined, { renderer: "canvas" });
    const ro = new ResizeObserver(() => chart.current?.resize());
    ro.observe(el.current!);
    return () => { ro.disconnect(); chart.current?.dispose(); };
  }, []);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    chart.current?.setOption({ ...option, ...(still ? { animation: false } : {}) },
                             { notMerge: false, lazyUpdate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return <div ref={el} role="img" aria-label={label} style={{ width: "100%", height }} />;
}

export const PALETTE = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#06b6d4"];
