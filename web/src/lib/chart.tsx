// ECharts imported by module: only the chart types we use go in (the bundle is ~3x smaller).
import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";
import { css } from "./theme";

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, CanvasRenderer]);

/** One chart. `label` is what a screen reader announces (a canvas has no text); no animation if the system asks for
 *  reduced motion. */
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

// Series colours come from the theme (--s1..--s3 in styles.css), so charts change with light/dark like the rest.

export const seriesColor = (i: number) => css(`--s${(i % 3) + 1}`);
