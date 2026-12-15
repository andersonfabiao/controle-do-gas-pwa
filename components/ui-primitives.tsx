"use client";

import { useRef, useState, type TouchEvent as ReactTouchEvent } from "react";
import type { PeriodOption } from "@/lib/gas-metrics";

export const PERIOD_ORDER: PeriodOption[] = ["6 meses", "1 ano", "Tudo"];

function shiftedPeriod(period: PeriodOption, direction: 1 | -1): PeriodOption {
  const index = Math.max(0, PERIOD_ORDER.indexOf(period));
  return PERIOD_ORDER[
    (index + direction + PERIOD_ORDER.length) % PERIOD_ORDER.length
  ];
}

export function usePeriodSwipe(
  period: PeriodOption,
  setPeriod: (value: PeriodOption) => void,
) {
  const start = useRef<{ x: number; y: number } | null>(null);

  return {
    onTouchStart: (event: ReactTouchEvent<HTMLElement>) => {
      if (
        event.touches.length !== 1 ||
        (event.target as HTMLElement).closest("input, select, textarea")
      ) {
        start.current = null;
        return;
      }
      const touch = event.touches[0];
      start.current = { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd: (event: ReactTouchEvent<HTMLElement>) => {
      const origin = start.current;
      start.current = null;
      if (!origin || event.changedTouches.length !== 1) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      if (Math.abs(dx) < 56 || Math.abs(dx) <= Math.abs(dy) * 1.3) return;
      setPeriod(shiftedPeriod(period, dx < 0 ? 1 : -1));
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}

export function Chips({
  values,
  value,
  onChange,
  labels,
}: {
  values: string[];
  value: string;
  onChange: (v: string) => void;
  labels?: Record<string, string>;
}) {
  return (
    <div className="chips">
      {values.map((v) => (
        <button
          key={v}
          type="button"
          className={value === v ? "chip active" : "chip"}
          onClick={() => onChange(v)}
        >
          {labels?.[v] ?? v}
        </button>
      ))}
    </div>
  );
}

export function Empty({
  icon,
  title,
  text,
  actionLabel,
  onAction,
}: {
  icon: string;
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty">
      <span>{icon}</span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {actionLabel && onAction && (
        <button type="button" className="primary empty-cta" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export type SeriesPoint = {
  key: string;
  label: string;
  value: number;
  sublabel?: string;
};

export function TrendLineChart({
  title,
  subtitle,
  points,
  formatValue,
  gradientId,
  emptyText,
  headerExtra,
}: {
  title: string;
  subtitle: string;
  points: SeriesPoint[];
  formatValue: (v: number) => string;
  gradientId: string;
  emptyText?: string;
  headerExtra?: React.ReactNode;
}) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <article className="chart-card">
        <div className="chart-header">
          <div>
            <h2>{title}</h2>
            <span className="chart-period">{subtitle}</span>
          </div>
          {headerExtra}
        </div>
        <p className="chart-empty-copy">
          {emptyText || "Registre lançamentos para visualizar o gráfico."}
        </p>
      </article>
    );
  }

  const values = points.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const avgVal = values.reduce((s, v) => s + v, 0) / values.length;

  const safeSelected =
    selectedIndex !== null && selectedIndex < points.length
      ? selectedIndex
      : points.length - 1;
  const activePoint = points[safeSelected];

  const width = 560;
  const height = 210;
  const padLeft = 18;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const range = maxVal - minVal || Math.max(1, maxVal * 0.2);
  const yMin = Math.max(0, minVal - range * 0.16);
  const yMax = maxVal + range * 0.16;
  const ySpan = yMax - yMin || 1;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + plotH - ((p.value - yMin) / ySpan) * plotH;
    return { ...p, x, y };
  });

  const avgY = padTop + plotH - ((avgVal - yMin) / ySpan) * plotH;

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length >= 2
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  const labelStep = Math.max(1, Math.ceil(coords.length / 6));

  return (
    <article className="chart-card">
      <div className="chart-header">
        <div>
          <h2>{title}</h2>
          <span className="chart-period">{subtitle}</span>
        </div>
        <div className="chart-header-right">
          {headerExtra}
          {activePoint && (
            <div className="chart-selected">
              <strong>{formatValue(activePoint.value)}</strong>
              <span>
                {activePoint.label}
                {activePoint.sublabel ? ` · ${activePoint.sublabel}` : ""}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="chart-stats">
        <div>
          <span>Menor</span>
          <b>{formatValue(minVal)}</b>
        </div>
        <div>
          <span>Média</span>
          <b>{formatValue(avgVal)}</b>
        </div>
        <div>
          <span>Maior</span>
          <b>{formatValue(maxVal)}</b>
        </div>
      </div>

      <div className="chart-canvas">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          <line
            className="chart-avg-line"
            x1={padLeft}
            x2={width - padRight}
            y1={avgY}
            y2={avgY}
          />
          <text
            className="chart-avg-label"
            x={width - padRight}
            y={Math.max(14, avgY - 6)}
            textAnchor="end"
          >
            Média {formatValue(avgVal)}
          </text>

          {areaPath && (
            <path className="chart-area" d={areaPath} fill={`url(#${gradientId})`} />
          )}

          {coords.length >= 2 && (
            <path className="chart-line" d={linePath} pathLength={1} />
          )}

          {coords.map((c, idx) => {
            const isSelected = idx === safeSelected;
            const showLabel =
              idx === 0 || idx === coords.length - 1 || idx % labelStep === 0;
            return (
              <g
                key={c.key}
                className="chart-point-group"
                style={{ animationDelay: `${0.3 + idx * 0.04}s` }}
              >
                {isSelected && (
                  <circle
                    className="chart-point-halo"
                    cx={c.x}
                    cy={c.y}
                    r={11}
                  />
                )}
                <circle
                  className={isSelected ? "chart-point active" : "chart-point"}
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 5.5 : 4}
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y={height - 10}
                    textAnchor={
                      idx === 0
                        ? "start"
                        : idx === coords.length - 1
                          ? "end"
                          : "middle"
                    }
                    className="chart-axis-label"
                  >
                    {c.label}
                  </text>
                )}
                <circle
                  className="chart-hit"
                  cx={c.x}
                  cy={c.y}
                  r={18}
                  tabIndex={0}
                  role="button"
                  aria-label={`${c.label}: ${formatValue(c.value)}`}
                  onClick={() => setSelectedIndex(idx)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedIndex(idx);
                    }
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </article>
  );
}
