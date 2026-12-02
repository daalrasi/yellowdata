"use client";

import React from "react";
import { motion } from "framer-motion";

interface MiniBarChartProps {
  values: number[];
  labels: string[];
  barClassName?: string;
  valueFormatter?: (value: number) => string;
}

/**
 * A small, dependency-free animated bar chart. Built with plain SVG/CSS so the
 * demo panel doesn't need to pull in a charting library for a handful of bars.
 */
const MiniBarChart = ({ values, labels, barClassName, valueFormatter }: MiniBarChartProps) => {
  const max = Math.max(...values, 1);

  return (
    <div className="flex h-40 items-end gap-3">
      {values.map((value, i) => {
        const heightPct = Math.max((value / max) * 100, 4);
        return (
          <div key={labels[i] ?? i} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-32 w-full items-end overflow-hidden rounded-md bg-hero-fg/5">
              <motion.div
                initial={{ height: 0 }}
                whileInView={{ height: `${heightPct}%` }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 0.6, delay: i * 0.06, ease: "easeOut" }}
                className={barClassName ?? "w-full rounded-t-md bg-primary"}
              />
            </div>
            <span className="text-[11px] text-hero-fg/45">{labels[i]}</span>
            <span className="text-[11px] font-semibold text-hero-fg/70">
              {valueFormatter ? valueFormatter(value) : value}
            </span>
          </div>
        );
      })}
    </div>
  );
};

export default MiniBarChart;
