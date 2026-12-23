"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from "react";
import type { PeriodOption } from "@/lib/gas-metrics";
import {
  brl,
  CREDIT_INSTALLMENT_PRESETS,
  isCreditCardMode,
  MAX_INSTALLMENTS,
  MODES,
} from "@/lib/format";

export const PERIOD_ORDER: PeriodOption[] = ["6 meses", "1 ano", "Tudo"];

export function CountUpValue({
  value,
  format,
  duration = 650,
  className,
}: {
  value: number;
  format: (value: number) => string;
  duration?: number;
  className?: string;
}) {
  const [displayValue, setDisplayValue] = useState(value);
  const previous = useRef<number | null>(null);

  useEffect(() => {
    const from = previous.current ?? 0;
    if (!Number.isFinite(value)) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || from === value) {
      previous.current = value;
      setDisplayValue(value);
      return;
    }

    let frame = 0;
    let start: number | null = null;
    const animate = (now: number) => {
      if (start === null) start = now;
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue = from + (value - from) * eased;
      previous.current = nextValue;
      setDisplayValue(nextValue);
      if (progress < 1) frame = window.requestAnimationFrame(animate);
      else previous.current = value;
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [duration, value]);

  return (
    <span className={className} aria-label={format(value)} aria-live="off">
      {format(displayValue)}
    </span>
  );
}

export type ControlIconName =
  | "overview"
  | "gas"
  | "water"
  | "energy"
  | "car"
  | "car_fuel"
  | "car_maintenance"
  | "condo"
  | "subscription"
  | "health"
  | "receipt"
  | "chart"
  | "card"
  | "chevron_left"
  | "chevron_right";

export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement | null>,
  activeSelector: string,
  depKey: string,
  autoScroll = false,
) {
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const measure = () => {
      const activeEl = container.querySelector<HTMLElement>(activeSelector);
      if (!activeEl) {
        setIndicator((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const nextLeft = activeEl.offsetLeft;
      const nextWidth = activeEl.offsetWidth;
      const isMultiRow =
        activeEl.offsetHeight > 0 &&
        container.clientHeight - activeEl.offsetHeight > 18;
      setIndicator((prev) =>
        prev.ready === (nextWidth > 0 && !isMultiRow) &&
        prev.left === nextLeft &&
        prev.width === nextWidth
          ? prev
          : {
              left: nextLeft,
              width: nextWidth,
              ready: nextWidth > 0 && !isMultiRow,
            },
      );
    };

    measure();
    if (autoScroll) {
      const activeEl = container.querySelector<HTMLElement>(activeSelector);
      activeEl?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measure())
        : null;
    observer?.observe(container);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, activeSelector, depKey, autoScroll]);

  return indicator;
}

export function ControlIcon({
  name,
  size = 16,
  className,
}: {
  name: ControlIconName;
  size?: number;
  className?: string;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "square" as const,
    strokeLinejoin: "miter" as const,
    className,
    "aria-hidden": true,
  };

  if (name === "overview") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7.5" height="7.5" rx="1.6" />
        <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6" />
        <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6" />
        <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6" />
      </svg>
    );
  }
  if (name === "gas") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.75C9.4 6.2 7 8.9 7 13a5 5 0 0 0 10 0c0-2.55-1.2-4.65-2.75-6.6-.25 1.45-.95 2.45-1.9 2.9.3-2.4-.05-4.6-.35-6.55Z" />
        <path d="M12 18a2.25 2.25 0 0 1-2.25-2.25c0-1.15.85-2.1 2.25-3.25 1.4 1.15 2.25 2.1 2.25 3.25A2.25 2.25 0 0 1 12 18Z" />
      </svg>
    );
  }
  if (name === "water") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.75 6.4 10.6a6.75 6.75 0 1 0 11.2 0L12 2.75Z" />
        <path d="M9.2 14.5a3 3 0 0 0 3.1 2.8" />
      </svg>
    );
  }
  if (name === "energy") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M13 2.5 5.5 13h6l-1 8.5L18.5 11h-6l.5-8.5Z" />
      </svg>
    );
  }
  if (name === "car_fuel") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 20V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V20" />
        <path d="M2.5 20h13" />
        <rect x="6.5" y="7" width="5" height="4" />
        <path d="M14 10h2a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 0 3 0V9.2L18 6.5" />
      </svg>
    );
  }
  if (name === "car_maintenance") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.7 6.3a4.5 4.5 0 0 0-5.95 5.95L3.5 17.5a1.75 1.75 0 0 0 2.5 2.5l5.25-5.25a4.5 4.5 0 0 0 5.95-5.95l-2.6 2.6-2.5-2.5 2.6-2.6Z" />
      </svg>
    );
  }
  if (name === "car") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.5 13.5 5.4 8.2A2 2 0 0 1 7.3 7h9.4a2 2 0 0 1 1.9 1.2l1.9 5.3" />
        <rect x="2.75" y="13" width="18.5" height="5" rx="1.25" />
        <path d="M6 18v1.75M18 18v1.75" />
        <circle cx="6.75" cy="15.5" r="0.9" fill="currentColor" stroke="none" />
        <circle cx="17.25" cy="15.5" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === "condo") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21h18M5 21V6l7-3 7 3v15M9 9h1m4 0h1m-6 4h1m4 0h1m-5 8v-4h4v4" />
      </svg>
    );
  }
  if (name === "subscription") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  }
  if (name === "health") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M19.5 12.57 12 20l-7.5-7.43a5 5 0 1 1 7.5-6.57 5 5 0 1 1 7.5 6.57Z" />
        <path d="M12 8.5v5M9.5 11h5" />
      </svg>
    );
  }
  if (name === "receipt") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 3.5h14v17l-2.3-1.5-2.3 1.5-2.4-1.5-2.4 1.5-2.3-1.5L5 20.5v-17Z" />
        <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
      </svg>
    );
  }
  if (name === "card") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <rect x="2.5" y="5" width="19" height="14" rx="2" />
        <path d="M2.5 10h19" />
        <path d="M6.5 15h4" />
      </svg>
    );
  }
  if (name === "chevron_left") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="m15 18-6-6 6-6" />
      </svg>
    );
  }
  if (name === "chevron_right") {
    return (
      <svg {...common} strokeLinecap="round" strokeLinejoin="round">
        <path d="m9 6 6 6-6 6" />
      </svg>
    );
  }
  return (
    <svg {...common} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5h16" />
      <rect x="5.5" y="12" width="3" height="7.5" />
      <rect x="10.5" y="7.5" width="3" height="12" />
      <rect x="15.5" y="4.5" width="3" height="15" />
    </svg>
  );
}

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

function resolveGridClass(
  values: string[],
  labels?: Record<string, string>,
  columns?: 2 | 3 | 4,
): string {
  const count = values.length;
  const maxLen = values.reduce(
    (max, v) => Math.max(max, (labels?.[v] ?? v).length),
    0,
  );
  const classes = ["choice-grid"];

  if (columns === 2) {
    classes.push("choice-grid-2");
  } else if (columns === 3) {
    classes.push("choice-grid-3");
    if (maxLen > 10) classes.push("choice-grid-mobile-2");
  } else if (columns === 4) {
    classes.push("choice-grid-4");
  } else if (count <= 2) {
    classes.push("choice-grid-2");
  } else if (count === 3) {
    classes.push("choice-grid-3");
    if (maxLen > 10) classes.push("choice-grid-mobile-2");
  } else if (count === 4) {
    classes.push("choice-grid-4");
  } else if (count <= 6) {
    classes.push("choice-grid-6");
  } else {
    classes.push("choice-grid-many");
  }

  return classes.join(" ");
}

function SegmentedChips({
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
  const containerRef = useRef<HTMLDivElement>(null);
  const indicator = useSlidingIndicator(
    containerRef,
    ".chip.active",
    `${value}|${values.join(",")}`,
    false,
  );

  return (
    <div
      ref={containerRef}
      className={indicator.ready ? "chips has-indicator" : "chips"}
    >
      {indicator.ready && (
        <span
          className="chips-indicator"
          aria-hidden="true"
          style={{
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      )}
      {values.map((v) => (
        <button
          key={v}
          type="button"
          className={value === v ? "chip active" : "chip"}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
        >
          {labels?.[v] ?? v}
        </button>
      ))}
    </div>
  );
}

export function Chips({
  values,
  value,
  onChange,
  labels,
  variant = "segmented",
  columns,
  swatches,
}: {
  values: string[];
  value: string;
  onChange: (v: string) => void;
  labels?: Record<string, string>;
  variant?: "segmented" | "grid";
  columns?: 2 | 3 | 4;
  swatches?: Record<string, string>;
}) {
  if (variant === "grid") {
    return (
      <div
        className={resolveGridClass(values, labels, columns)}
        role="group"
      >
        {values.map((v) => {
          const active = value === v;
          const swatch = swatches?.[v];
          return (
            <button
              key={v}
              type="button"
              className={active ? "choice-tile active" : "choice-tile"}
              aria-pressed={active}
              onClick={() => onChange(v)}
            >
              {swatch && (
                <span
                  className="choice-swatch"
                  aria-hidden="true"
                  style={{ background: swatch }}
                />
              )}
              <span className="choice-tile-label">{labels?.[v] ?? v}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <SegmentedChips
      values={values}
      value={value}
      onChange={onChange}
      labels={labels}
    />
  );
}

export function PaymentMethodField({
  mode,
  installments,
  onChangeMode,
  onChangeInstallments,
  amount,
  optional = true,
  legend = "Forma de pagamento",
}: {
  mode: string;
  installments: number | undefined;
  onChangeMode: (nextMode: string) => void;
  onChangeInstallments: (nextInstallments: number | undefined) => void;
  amount?: number | null;
  optional?: boolean;
  legend?: string;
}) {
  const isCredit = isCreditCardMode(mode);
  const activeInst =
    typeof installments === "number" &&
    Number.isFinite(installments) &&
    installments >= 1
      ? Math.min(MAX_INSTALLMENTS, Math.round(installments))
      : 1;
  const hasAmount =
    typeof amount === "number" && Number.isFinite(amount) && amount > 0;

  return (
    <fieldset className="payment-method-fieldset">
      <legend>
        {legend}
        {optional && (
          <>
            {" "}
            <span className="optional-tag">(opcional)</span>
          </>
        )}
      </legend>
      <Chips
        variant="grid"
        columns={4}
        values={MODES}
        value={mode}
        onChange={(v) => {
          if (optional && mode === v) {
            onChangeMode("");
            onChangeInstallments(undefined);
            return;
          }
          onChangeMode(v);
          if (isCreditCardMode(v)) {
            onChangeInstallments(
              typeof installments === "number" && installments >= 1
                ? installments
                : 1,
            );
          } else {
            onChangeInstallments(undefined);
          }
        }}
      />
      {isCredit && (
        <div className="payment-installments-box">
          <div className="payment-installments-head">
            <span>Parcelamento no cartão</span>
            <strong>
              {activeInst === 1
                ? hasAmount
                  ? `1× à vista (${brl(amount)})`
                  : "1× à vista"
                : hasAmount
                  ? `${activeInst}× de ${brl(amount / activeInst)}`
                  : `${activeInst}×`}
            </strong>
          </div>
          <div
            className="payment-installments-presets"
            role="group"
            aria-label="Quantidade de parcelas"
          >
            {CREDIT_INSTALLMENT_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                className={
                  activeInst === n
                    ? "payment-inst-btn active"
                    : "payment-inst-btn"
                }
                aria-pressed={activeInst === n}
                onClick={() => onChangeInstallments(n)}
              >
                {n}×
              </button>
            ))}
          </div>
          <div className="payment-installments-custom">
            <span>Outra quantidade:</span>
            <input
              type="number"
              min={1}
              max={MAX_INSTALLMENTS}
              inputMode="numeric"
              aria-label="Quantidade personalizada de parcelas"
              value={String(activeInst)}
              onChange={(e) => {
                const raw = Number(e.target.value.replace(/\D/g, ""));
                if (!Number.isFinite(raw) || raw < 1) {
                  onChangeInstallments(1);
                } else {
                  onChangeInstallments(Math.min(MAX_INSTALLMENTS, Math.round(raw)));
                }
              }}
            />
            <small>vezes</small>
          </div>
        </div>
      )}
    </fieldset>
  );
}

export function Empty({
  icon,
  title,
  text,
  actionLabel,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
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

function formatCompactTick(value: number): string {
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(".", ",")}k`;
  }
  if (Math.abs(value) < 10 && value % 1 !== 0) {
    return value.toFixed(1).replace(".", ",");
  }
  return String(Math.round(value));
}

export function TrendLineChart({
  title,
  subtitle,
  points,
  formatValue,
  gradientId,
  emptyText,
  headerExtra,
  averageValue,
}: {
  title: string;
  subtitle: string;
  points: SeriesPoint[];
  formatValue: (v: number) => string;
  gradientId: string;
  emptyText?: string;
  headerExtra?: React.ReactNode;
  averageValue?: number | null;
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
  const avgVal =
    averageValue !== undefined && averageValue !== null
      ? averageValue
      : values.reduce((s, v) => s + v, 0) / values.length;

  const safeSelected =
    selectedIndex !== null && selectedIndex < points.length
      ? selectedIndex
      : points.length - 1;
  const activePoint = points[safeSelected];

  const width = 560;
  const height = 220;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 22;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const range = maxVal - minVal || Math.max(1, maxVal * 0.2);
  const yMin = Math.max(0, minVal - range * 0.16);
  const yMax = maxVal + range * 0.16;
  const ySpan = yMax - yMin || 1;

  const yTicks = [0, 0.5, 1].map((t) => {
    const val = yMin + t * ySpan;
    const y = padTop + plotH - t * plotH;
    return { val, y };
  });

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + plotH - ((p.value - yMin) / ySpan) * plotH;
    return { ...p, x, y };
  });

  const activeCoord = coords[safeSelected];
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
          <b><CountUpValue value={minVal} format={formatValue} /></b>
        </div>
        <div>
          <span>Média</span>
          <b><CountUpValue value={avgVal} format={formatValue} /></b>
        </div>
        <div>
          <span>Maior</span>
          <b><CountUpValue value={maxVal} format={formatValue} /></b>
        </div>
      </div>

      <div className="chart-canvas">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                className={idx === 0 ? "chart-axis-baseline" : "chart-grid-line"}
                x1={padLeft}
                x2={width - padRight}
                y1={tick.y}
                y2={tick.y}
              />
              <text
                className="chart-y-label"
                x={padLeft - 8}
                y={tick.y + 3.5}
                textAnchor="end"
              >
                {formatCompactTick(tick.val)}
              </text>
            </g>
          ))}

          {activeCoord && (
            <line
              className="chart-crosshair"
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={padTop}
              y2={padTop + plotH}
            />
          )}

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
            y={Math.max(13, avgY - 6)}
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
                style={{ animationDelay: `${0.2 + idx * 0.03}s` }}
              >
                {isSelected && (
                  <circle
                    className="chart-point-halo"
                    cx={c.x}
                    cy={c.y}
                    r={9}
                  />
                )}
                <circle
                  className={isSelected ? "chart-point active" : "chart-point"}
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 4.5 : 3.2}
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
