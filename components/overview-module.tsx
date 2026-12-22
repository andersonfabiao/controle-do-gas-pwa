"use client";

import { useMemo, useState } from "react";
import {
  computeConsolidatedMetrics,
  computeMonthConsolidatedMetrics,
  computeMonthlyPaymentSeries,
  computePaymentMethodBreakdown,
  CONSOLIDATED_CATEGORY_LABELS,
  filterConsolidatedByPeriod,
  getAvailableOverviewMonths,
  shiftMonthKey,
  type CategoryBreakdownItem,
  type ConsolidatedCategory,
  type ConsolidatedExpenseItem,
  type MonthlyConsolidatedPoint,
  type MonthlyPaymentPoint,
  type PaymentMethodSummary,
} from "@/lib/overview-metrics";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import type { EnergyProfile } from "@/lib/energy-metrics";
import type { CarProfile } from "@/lib/car-metrics";
import type { AppCategory } from "@/lib/storage";
import type { CarAddMode } from "@/components/car-module";
import {
  brDate,
  brl,
  fmtDecimal,
  formatPaymentDetail,
  formatPaymentLabel,
  fullMonthLabel,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_ORDER,
  shortMonthLabel,
  type PaymentMethodKey,
} from "@/lib/format";
import {
  Chips,
  CountUpValue,
  ControlIcon,
  Empty,
  type ControlIconName,
} from "@/components/ui-primitives";

export type OverviewAlert = {
  id: string;
  category: Exclude<AppCategory, "overview">;
  level: "soon" | "due" | "overdue";
  badge: string;
  title: string;
  detail: string;
};

const CONTROL_ORDER: ConsolidatedCategory[] = [
  "energy",
  "gas",
  "water",
  "car_fuel",
  "car_maintenance",
  "subscription",
  "condo",
  "health",
];

const CONTROL_COLOR: Record<ConsolidatedCategory, string> = {
  gas: "var(--cat-gas)",
  water: "var(--cat-water)",
  energy: "var(--cat-energy)",
  car_fuel: "var(--cat-car-fuel)",
  car_maintenance: "var(--cat-car-maint)",
  subscription: "var(--cat-subscription)",
  condo: "var(--cat-condo)",
  health: "var(--cat-health)",
};

const CONTROL_ICON: Record<ConsolidatedCategory, ControlIconName> = {
  gas: "gas",
  water: "water",
  energy: "energy",
  car_fuel: "car_fuel",
  car_maintenance: "car_maintenance",
  subscription: "subscription",
  condo: "condo",
  health: "health",
};

const PAYMENT_COLOR: Record<PaymentMethodKey, string> = {
  pix: "var(--pay-pix)",
  credit_card: "var(--pay-credit)",
  debit_card: "var(--pay-debit)",
  boleto: "var(--pay-boleto)",
  auto_debit: "var(--pay-auto-debit)",
  account_payment: "var(--pay-account)",
  cash: "var(--pay-cash)",
  other: "var(--pay-other)",
  unspecified: "var(--pay-unspecified)",
};

function getMonthCategoryValue(
  pt: MonthlyConsolidatedPoint,
  cat: ConsolidatedCategory,
): number {
  if (cat === "gas") return pt.gas;
  if (cat === "water") return pt.water;
  if (cat === "energy") return pt.energy;
  if (cat === "car_fuel") return pt.carFuel;
  if (cat === "car_maintenance") return pt.carMaintenance;
  if (cat === "subscription") return pt.subscriptions;
  if (cat === "condo") return pt.condo;
  return pt.health;
}

function formatAxisCurrency(value: number): string {
  if (value <= 0) return "0";
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1).replace(".", ",")}k`;
  }
  return String(Math.round(value));
}

function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number,
) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const span = Math.min(359.6, endAngle - startAngle);
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, startAngle + span);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function ControlsStackedBarChart({
  series,
  paymentSeries,
  period,
  onChangePeriod,
  categoryList,
  selectedMonth,
  onSelectMonth,
}: {
  series: MonthlyConsolidatedPoint[];
  paymentSeries: MonthlyPaymentPoint[];
  period: PeriodOption;
  onChangePeriod: (period: PeriodOption) => void;
  categoryList: CategoryBreakdownItem[];
  selectedMonth: string | null;
  onSelectMonth?: (month: string) => void;
}) {
  const [groupBy, setGroupBy] = useState<"control" | "payment">("control");
  const [inspectedMonth, setInspectedMonth] = useState<string | null>(null);
  const [focusedControl, setFocusedControl] =
    useState<ConsolidatedCategory | null>(null);
  const [focusedPayment, setFocusedPayment] =
    useState<PaymentMethodKey | null>(null);

  const isPaymentMode = groupBy === "payment";
  const activeSeriesCount = isPaymentMode ? paymentSeries.length : series.length;

  if (activeSeriesCount === 0) {
    return (
      <article className="chart-card carbon-panel">
        <div className="chart-header">
          <div>
            <h2>
              {isPaymentMode
                ? "Evolução mensal por pagamento"
                : "Evolução mensal por controle"}
            </h2>
            <span className="chart-period">
              Série mensal independente do filtro por mês
            </span>
          </div>
          <div className="overview-evolution-header-right">
            <div className="overview-chart-toggle">
              <Chips
                values={["control", "payment"]}
                value={groupBy}
                onChange={(v) => setGroupBy(v as "control" | "payment")}
                labels={{ control: "Controles", payment: "Pagamentos" }}
              />
              <Chips
                values={["6 meses", "1 ano", "Tudo"]}
                value={period}
                onChange={(v) => onChangePeriod(v as PeriodOption)}
              />
            </div>
          </div>
        </div>
        <p className="chart-empty-copy">
          Sem lançamentos neste período. Selecione &ldquo;1 ano&rdquo; ou &ldquo;Tudo&rdquo; para ver meses anteriores.
        </p>
      </article>
    );
  }

  const displayControlSeries = series.slice(-12);
  const displayPaymentSeries = paymentSeries.slice(-12);
  const displayMonths = isPaymentMode
    ? displayPaymentSeries.map((pt) => ({ month: pt.month, label: pt.label }))
    : displayControlSeries.map((pt) => ({ month: pt.month, label: pt.label }));

  const activeLegendCategories = CONTROL_ORDER.filter((cat) => {
    const item = categoryList.find((c) => c.category === cat);
    return (item?.total ?? 0) > 0;
  });
  const activeLegendPayments = PAYMENT_METHOD_ORDER.filter((key) =>
    displayPaymentSeries.some((pt) => pt.byMethod[key] > 0),
  );

  const visibleCategories: ConsolidatedCategory[] =
    focusedControl && activeLegendCategories.includes(focusedControl)
      ? [focusedControl]
      : activeLegendCategories.length > 0
        ? activeLegendCategories
        : CONTROL_ORDER;

  const visiblePayments: PaymentMethodKey[] =
    focusedPayment && activeLegendPayments.includes(focusedPayment)
      ? [focusedPayment]
      : activeLegendPayments.length > 0
        ? activeLegendPayments
        : PAYMENT_METHOD_ORDER;

  const barTotals = isPaymentMode
    ? displayPaymentSeries.map((pt) =>
        visiblePayments.reduce((sum, key) => sum + pt.byMethod[key], 0),
      )
    : displayControlSeries.map((pt) =>
        visibleCategories.reduce(
          (sum, cat) => sum + getMonthCategoryValue(pt, cat),
          0,
        ),
      );
  const rawMax = Math.max(...barTotals, 1);
  const niceMax =
    rawMax <= 100
      ? Math.ceil(rawMax / 20) * 20
      : rawMax <= 500
        ? Math.ceil(rawMax / 50) * 50
        : Math.ceil(rawMax / 100) * 100;

  const matchedSelectedIdx =
    selectedMonth !== null
      ? displayMonths.findIndex((pt) => pt.month === selectedMonth)
      : -1;
  const matchedInspectedIdx =
    inspectedMonth !== null
      ? displayMonths.findIndex((pt) => pt.month === inspectedMonth)
      : -1;
  const safeIdx =
    matchedSelectedIdx >= 0
      ? matchedSelectedIdx
      : matchedInspectedIdx >= 0
        ? matchedInspectedIdx
        : displayMonths.length - 1;
  const activeMonthMeta = displayMonths[safeIdx];
  const activeMonthTotal = barTotals[safeIdx] ?? 0;

  const handleBarSelect = (month: string) => {
    if (selectedMonth !== null && onSelectMonth) {
      onSelectMonth(month);
    } else {
      setInspectedMonth(month);
    }
  };

  const width = 580;
  const height = 228;
  const padLeft = 46;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const slotW = plotW / Math.max(displayMonths.length, 1);
  const barW = Math.min(28, Math.max(10, slotW * 0.46));

  const yTicks = [0, 0.5, 1].map((ratio) => ({
    val: niceMax * ratio,
    y: padTop + plotH - ratio * plotH,
  }));

  const activeMonthItems: Array<{
    key: string;
    label: string;
    color: string;
    amount: number;
  }> = activeMonthMeta
    ? isPaymentMode
      ? visiblePayments
          .map((key) => ({
            key,
            label: PAYMENT_METHOD_LABELS[key],
            color: PAYMENT_COLOR[key],
            amount: displayPaymentSeries[safeIdx]?.byMethod[key] ?? 0,
          }))
          .filter((item) => item.amount > 0)
          .sort((a, b) => b.amount - a.amount)
      : visibleCategories
          .map((cat) => ({
            key: cat,
            label: CONSOLIDATED_CATEGORY_LABELS[cat],
            color: CONTROL_COLOR[cat],
            amount: displayControlSeries[safeIdx]
              ? getMonthCategoryValue(displayControlSeries[safeIdx], cat)
              : 0,
          }))
          .filter((item) => item.amount > 0)
          .sort((a, b) => b.amount - a.amount)
    : [];

  const focusedLabel = isPaymentMode
    ? focusedPayment
      ? PAYMENT_METHOD_LABELS[focusedPayment]
      : null
    : focusedControl
      ? CONSOLIDATED_CATEGORY_LABELS[focusedControl]
      : null;

  return (
    <article className="chart-card carbon-panel">
      <div className="chart-header">
        <div>
          <h2>
            {isPaymentMode
              ? "Evolução mensal por pagamento"
              : "Evolução mensal por controle"}
          </h2>
          <span className="chart-period">
            {focusedLabel
              ? `Filtrado: ${focusedLabel} · clique na legenda para ver todos`
              : selectedMonth !== null
                ? "Série independente · toque em um mês para filtrar ou na legenda"
                : `${period} · toque em um mês ou item na legenda`}
          </span>
        </div>
        <div className="overview-evolution-header-right">
          <div className="overview-chart-toggle">
            <Chips
              values={["control", "payment"]}
              value={groupBy}
              onChange={(v) => setGroupBy(v as "control" | "payment")}
              labels={{ control: "Controles", payment: "Pagamentos" }}
            />
            <Chips
              values={["6 meses", "1 ano", "Tudo"]}
              value={period}
              onChange={(v) => onChangePeriod(v as PeriodOption)}
            />
          </div>
          {activeMonthMeta && (
            <div className="chart-selected">
              <strong>
                <CountUpValue value={activeMonthTotal} format={brl} />
              </strong>
              <span>{activeMonthMeta.label}</span>
            </div>
          )}
        </div>
      </div>

      <div
        className="carbon-legend"
        role="group"
        aria-label={isPaymentMode ? "Filtrar forma de pagamento" : "Filtrar controle"}
      >
        {isPaymentMode
          ? activeLegendPayments.map((key) => {
              const isFocused = focusedPayment === key;
              const isDimmed = focusedPayment !== null && !isFocused;
              return (
                <button
                  key={key}
                  type="button"
                  className={`carbon-legend-item${isFocused ? " active" : ""}${isDimmed ? " dimmed" : ""}`}
                  onClick={() =>
                    setFocusedPayment((prev) => (prev === key ? null : key))
                  }
                  aria-pressed={isFocused}
                >
                  <i
                    className="carbon-swatch"
                    style={{ backgroundColor: PAYMENT_COLOR[key] }}
                  />
                  <span>{PAYMENT_METHOD_LABELS[key]}</span>
                </button>
              );
            })
          : activeLegendCategories.map((cat) => {
              const isFocused = focusedControl === cat;
              const isDimmed = focusedControl !== null && !isFocused;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`carbon-legend-item${isFocused ? " active" : ""}${isDimmed ? " dimmed" : ""}`}
                  onClick={() =>
                    setFocusedControl((prev) => (prev === cat ? null : cat))
                  }
                  aria-pressed={isFocused}
                >
                  <i
                    className="carbon-swatch"
                    style={{ backgroundColor: CONTROL_COLOR[cat] }}
                  />
                  <span>{CONSOLIDATED_CATEGORY_LABELS[cat]}</span>
                </button>
              );
            })}
      </div>

      <div className="chart-canvas">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={
            isPaymentMode
              ? "Evolução mensal por forma de pagamento"
              : "Evolução mensal por controle"
          }
        >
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
                {formatAxisCurrency(tick.val)}
              </text>
            </g>
          ))}

          {displayMonths.map((pt, idx) => {
            const centerX = padLeft + idx * slotW + slotW / 2;
            const barX = centerX - barW / 2;
            const isSelected = idx === safeIdx;
            const monthTotal = barTotals[idx];

            let cursorY = padTop + plotH;
            const segments = isPaymentMode
              ? visiblePayments
                  .map((key) => ({
                    key,
                    color: PAYMENT_COLOR[key],
                    value: displayPaymentSeries[idx]?.byMethod[key] ?? 0,
                  }))
                  .filter((s) => s.value > 0)
              : visibleCategories
                  .map((cat) => ({
                    key: cat,
                    color: CONTROL_COLOR[cat],
                    value: displayControlSeries[idx]
                      ? getMonthCategoryValue(displayControlSeries[idx], cat)
                      : 0,
                  }))
                  .filter((s) => s.value > 0);

            return (
              <g
                key={pt.month}
                className={`carbon-bar-group${isSelected ? " active" : ""}`}
                onClick={() => handleBarSelect(pt.month)}
                role="button"
                tabIndex={0}
                aria-label={`${pt.label}: ${brl(monthTotal)}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleBarSelect(pt.month);
                  }
                }}
              >
                {isSelected && (
                  <rect
                    className="carbon-col-highlight"
                    x={centerX - Math.min(slotW * 0.42, barW * 0.85)}
                    y={padTop}
                    width={Math.min(slotW * 0.84, barW * 1.7)}
                    height={plotH}
                  />
                )}

                {segments.map((seg, sIdx) => {
                  const rawH = (seg.value / niceMax) * plotH;
                  const segH = Math.max(2.5, rawH);
                  const gap = sIdx > 0 ? 1.5 : 0;
                  const y = Math.max(padTop, cursorY - segH - gap);
                  const actualH = Math.max(1.5, cursorY - gap - y);
                  cursorY = y;
                  return (
                    <rect
                      key={seg.key}
                      x={barX}
                      y={y}
                      width={barW}
                      height={actualH}
                      rx={1.5}
                      fill={seg.color}
                      opacity={isSelected ? 1 : 0.62}
                      className="carbon-bar-seg"
                      style={{
                        animationDelay: `${0.18 + idx * 0.055 + sIdx * 0.035}s`,
                      }}
                    />
                  );
                })}

                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH + padBottom}
                  fill="transparent"
                />

                <text
                  x={centerX}
                  y={height - 10}
                  textAnchor="middle"
                  className={
                    isSelected
                      ? "chart-axis-label chart-axis-label-active"
                      : "chart-axis-label"
                  }
                >
                  {pt.label.split("/")[0]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {activeMonthMeta && (
        <div className="carbon-month-strip">
          {activeMonthItems.length === 0 ? (
            <span className="carbon-month-empty">
              Sem lançamentos em {activeMonthMeta.label}
              {focusedLabel ? ` para ${focusedLabel}` : ""}.
            </span>
          ) : (
            activeMonthItems.map((item) => {
              const pct =
                activeMonthTotal > 0
                  ? (item.amount / activeMonthTotal) * 100
                  : 0;
              return (
                <div className="carbon-month-chip" key={item.key}>
                  <span className="carbon-month-chip-label">
                    <i
                      className="carbon-swatch"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </span>
                  <b>
                    {brl(item.amount)}
                    <small>{Math.round(pct)}%</small>
                  </b>
                </div>
              );
            })
          )}
        </div>
      )}
    </article>
  );
}

function ControlsShareCard({
  categoryList,
  totalSpent,
  scopeLabel,
  onSelectCategory,
}: {
  categoryList: CategoryBreakdownItem[];
  totalSpent: number;
  scopeLabel: string;
  onSelectCategory: (cat: AppCategory) => void;
}) {
  const [activeCat, setActiveCat] = useState<ConsolidatedCategory | null>(null);

  const sorted = useMemo(
    () =>
      [...categoryList].sort((a, b) => {
        if (b.total !== a.total) return b.total - a.total;
        return (
          CONTROL_ORDER.indexOf(a.category) - CONTROL_ORDER.indexOf(b.category)
        );
      }),
    [categoryList],
  );

  const activeSlices = sorted.filter((c) => c.total > 0);
  const focusedItem =
    activeCat !== null
      ? (sorted.find((c) => c.category === activeCat && c.total > 0) ?? null)
      : null;

  const categoryTarget = (
    cat: ConsolidatedCategory,
  ): Exclude<AppCategory, "overview"> => {
    if (cat === "gas") return "gas";
    if (cat === "water") return "water";
    if (cat === "energy") return "energy";
    if (cat === "condo") return "condo";
    if (cat === "subscription") return "subscriptions";
    if (cat === "health") return "health";
    return "car";
  };

  const cx = 92;
  const cy = 92;
  const radius = 68;
  const gapDeg = activeSlices.length > 1 ? 2.4 : 0;

  const arcs = useMemo(() => {
    const result: Array<{ slice: CategoryBreakdownItem; path: string }> = [];
    let angle = 0;
    for (const slice of activeSlices) {
      const sweep = (slice.percent / 100) * 360;
      const startAngle = angle + gapDeg / 2;
      const endAngle = angle + Math.max(sweep - gapDeg / 2, gapDeg / 2 + 1);
      angle += sweep;
      result.push({
        slice,
        path: describeArc(cx, cy, radius, startAngle, endAngle),
      });
    }
    return result;
  }, [activeSlices, gapDeg]);

  return (
    <article className="stats-card carbon-panel">
      <div className="stats-head">
        <div>
          <h2>Participação por controle</h2>
          <span className="chart-period">
            {scopeLabel} · toque em um controle para abrir o painel
          </span>
        </div>
      </div>

      <div className="carbon-share-layout">
        <div className="carbon-donut-wrap">
          <svg
            viewBox="0 0 184 184"
            className="carbon-donut-svg"
            role="img"
            aria-label="Distribuição de gastos por controle"
          >
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              className="carbon-donut-track"
              strokeWidth={14}
            />
            {arcs.map(({ slice, path }, idx) => {
              const isHighlighted = activeCat === slice.category;
              const isDimmed = activeCat !== null && !isHighlighted;
              return (
                <path
                  key={slice.category}
                  d={path}
                  fill="none"
                  stroke={CONTROL_COLOR[slice.category]}
                  strokeWidth={isHighlighted ? 18 : 14}
                  strokeLinecap="butt"
                  pathLength={100}
                  style={{ animationDelay: `${0.2 + idx * 0.12}s` }}
                  opacity={isDimmed ? 0.35 : 1}
                  className="carbon-donut-slice"
                  onMouseEnter={() => setActiveCat(slice.category)}
                  onMouseLeave={() => setActiveCat(null)}
                  onClick={() =>
                    setActiveCat((prev) =>
                      prev === slice.category ? null : slice.category,
                    )
                  }
                />
              );
            })}
          </svg>
          <div className="carbon-donut-center">
            <span>
              {focusedItem ? focusedItem.label : "TOTAL"}
            </span>
            <strong>
              <CountUpValue value={focusedItem ? focusedItem.total : totalSpent} format={brl} />
            </strong>
            <small>
              {focusedItem
                ? `${fmtDecimal(focusedItem.percent, 1)}% do total`
                : `${activeSlices.length} ${activeSlices.length === 1 ? "controle ativo" : "controles ativos"}`}
            </small>
          </div>
        </div>

        <div className="carbon-control-list">
          {sorted.map((cat) => {
            const isZero = cat.total <= 0;
            const isHighlighted = activeCat === cat.category;
            return (
              <button
                key={cat.category}
                type="button"
                className={`carbon-control-row${isZero ? " muted" : ""}${isHighlighted ? " active" : ""}`}
                onMouseEnter={() => !isZero && setActiveCat(cat.category)}
                onMouseLeave={() => setActiveCat(null)}
                onClick={() => onSelectCategory(categoryTarget(cat.category))}
              >
                <div className="carbon-control-top">
                  <span className="carbon-control-name">
                    <i
                      className="carbon-swatch"
                      style={{ backgroundColor: CONTROL_COLOR[cat.category] }}
                    />
                    <ControlIcon
                      name={CONTROL_ICON[cat.category]}
                      size={15}
                      className="carbon-control-icon"
                    />
                    <strong>{cat.label}</strong>
                  </span>
                  <span className="carbon-control-values">
                    <b>{brl(cat.total)}</b>
                    <small>{fmtDecimal(cat.percent, 1)}%</small>
                    <ControlIcon
                      name="chevron_right"
                      size={14}
                      className="carbon-row-chevron"
                    />
                  </span>
                </div>
                <div className="carbon-meter-track">
                  <div
                    className="carbon-meter-fill"
                    style={{
                      width: `${cat.total > 0 ? Math.max(2, cat.percent) : 0}%`,
                      backgroundColor: CONTROL_COLOR[cat.category],
                    }}
                  />
                </div>
                <small className="carbon-control-meta">
                  {cat.count} {cat.count === 1 ? "registro" : "registros"}
                  {cat.lastDate ? ` · último em ${brDate(cat.lastDate)}` : ""}
                </small>
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}

function PaymentMethodsShareCard({
  summary,
  scopeLabel,
}: {
  summary: PaymentMethodSummary;
  scopeLabel: string;
}) {
  const [activeKey, setActiveKey] = useState<PaymentMethodKey | null>(null);

  const activeSlices = useMemo(
    () => summary.items.filter((item) => item.total > 0),
    [summary.items],
  );
  const focusedItem =
    activeKey !== null
      ? (activeSlices.find((item) => item.key === activeKey) ?? null)
      : null;

  const cx = 92;
  const cy = 92;
  const radius = 68;
  const gapDeg = activeSlices.length > 1 ? 2.4 : 0;

  const arcs = useMemo(() => {
    const result: Array<{
      slice: (typeof activeSlices)[number];
      path: string;
    }> = [];
    let angle = 0;
    for (const slice of activeSlices) {
      const sweep = (slice.percent / 100) * 360;
      const startAngle = angle + gapDeg / 2;
      const endAngle = angle + Math.max(sweep - gapDeg / 2, gapDeg / 2 + 1);
      angle += sweep;
      result.push({
        slice,
        path: describeArc(cx, cy, radius, startAngle, endAngle),
      });
    }
    return result;
  }, [activeSlices, gapDeg]);

  const hasInstallments = summary.creditCardBuckets.some(
    (b) => b.installments > 1,
  );

  return (
    <article className="stats-card carbon-panel">
      <div className="stats-head">
        <div>
          <h2>Formas de pagamento</h2>
          <span className="chart-period">
            {scopeLabel} · como suas contas estão sendo pagas
          </span>
        </div>
      </div>

      {activeSlices.length === 0 ? (
        <p className="chart-empty-copy">
          Sem lançamentos em {scopeLabel} para exibir a distribuição por forma de pagamento.
        </p>
      ) : (
        <>
          <div className="carbon-share-layout">
            <div className="carbon-donut-wrap">
              <svg
                viewBox="0 0 184 184"
                className="carbon-donut-svg"
                role="img"
                aria-label="Distribuição de gastos por forma de pagamento"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  className="carbon-donut-track"
                  strokeWidth={14}
                />
                {arcs.map(({ slice, path }, idx) => {
                  const isHighlighted = activeKey === slice.key;
                  const isDimmed = activeKey !== null && !isHighlighted;
                  return (
                    <path
                      key={slice.key}
                      d={path}
                      fill="none"
                      stroke={PAYMENT_COLOR[slice.key]}
                      strokeWidth={isHighlighted ? 18 : 14}
                      strokeLinecap="butt"
                      pathLength={100}
                      style={{ animationDelay: `${0.2 + idx * 0.12}s` }}
                      opacity={isDimmed ? 0.35 : 1}
                      className="carbon-donut-slice"
                      onMouseEnter={() => setActiveKey(slice.key)}
                      onMouseLeave={() => setActiveKey(null)}
                      onClick={() =>
                        setActiveKey((prev) =>
                          prev === slice.key ? null : slice.key,
                        )
                      }
                    />
                  );
                })}
              </svg>
              <div className="carbon-donut-center">
                <span>{focusedItem ? focusedItem.label : "PAGAMENTOS"}</span>
                <strong>
                  <CountUpValue
                    value={focusedItem ? focusedItem.total : summary.totalSpent}
                    format={brl}
                  />
                </strong>
                <small>
                  {focusedItem
                    ? `${fmtDecimal(focusedItem.percent, 1)}% · ${focusedItem.count}×`
                    : `${activeSlices.length} ${activeSlices.length === 1 ? "meio usado" : "meios usados"}`}
                </small>
              </div>
            </div>

            <div className="carbon-control-list">
              {activeSlices.map((item) => {
                const isHighlighted = activeKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`carbon-control-row${isHighlighted ? " active" : ""}`}
                    onMouseEnter={() => setActiveKey(item.key)}
                    onMouseLeave={() => setActiveKey(null)}
                    onClick={() =>
                      setActiveKey((prev) =>
                        prev === item.key ? null : item.key,
                      )
                    }
                  >
                    <div className="carbon-control-top">
                      <span className="carbon-control-name">
                        <i
                          className="carbon-swatch"
                          style={{ backgroundColor: PAYMENT_COLOR[item.key] }}
                        />
                        <strong>{item.label}</strong>
                      </span>
                      <span className="carbon-control-values">
                        <b>{brl(item.total)}</b>
                        <small>{fmtDecimal(item.percent, 1)}%</small>
                      </span>
                    </div>
                    <div className="carbon-meter-track">
                      <div
                        className="carbon-meter-fill"
                        style={{
                          width: `${Math.max(2, item.percent)}%`,
                          backgroundColor: PAYMENT_COLOR[item.key],
                        }}
                      />
                    </div>
                    <small className="carbon-control-meta">
                      {item.count}{" "}
                      {item.count === 1 ? "lançamento" : "lançamentos"}
                      {item.key === "credit_card" && item.installmentCount > 0
                        ? ` · ${item.installmentCount} parcelado${item.installmentCount === 1 ? "" : "s"} (até ${item.maxInstallments}×)`
                        : item.lastDate
                          ? ` · último em ${brDate(item.lastDate)}`
                          : ""}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>

          {hasInstallments && (
            <div className="payment-installments-summary">
              <div className="payment-installments-summary-head">
                <span>Parcelamento no Cartão de Crédito</span>
                <small>
                  Parcelado ({scopeLabel}): {brl(summary.creditCardInstallmentTotal)}
                  {Math.abs(
                    summary.creditCardInstallmentTotal -
                      summary.creditCardInstallmentMonthlySum,
                  ) > 0.01
                    ? ` (parcela mensal ${brl(summary.creditCardInstallmentMonthlySum)})`
                    : ""}
                </small>
              </div>
              <div className="payment-installments-grid">
                {summary.creditCardBuckets.map((bucket) => {
                  const isPartialSlice =
                    bucket.installments > 1 &&
                    bucket.originalPurchaseTotal > bucket.total + 0.01;
                  return (
                    <div
                      className="payment-installment-chip"
                      key={`inst-${bucket.installments}`}
                    >
                      <span>
                        {bucket.installments === 1
                          ? "1× à vista"
                          : `${bucket.installments}× parcelado`}{" "}
                        · {bucket.count}×
                      </span>
                      <strong>{brl(bucket.total)}</strong>
                      <small>
                        {isPartialSlice
                          ? `de ${brl(bucket.originalPurchaseTotal)} · ${Math.round(bucket.percentOfCredit)}% do cartão`
                          : bucket.installments > 1
                            ? `${brl(bucket.monthlyInstallmentSum)}/mês · ${Math.round(bucket.percentOfCredit)}% do cartão`
                            : `${Math.round(bucket.percentOfCredit)}% do cartão`}
                      </small>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </article>
  );
}

export function OverviewDashboard({
  expenses,
  alerts,
  onSelectCategory,
  onQuickAdd,
}: {
  expenses: ConsolidatedExpenseItem[];
  alerts: OverviewAlert[];
  onSelectCategory: (cat: AppCategory) => void;
  onQuickAdd: (
    cat: Exclude<AppCategory, "overview">,
    carMode?: CarAddMode,
  ) => void;
}) {
  const todayIso = getTodayIso();
  const currentMonthKey = todayIso.slice(0, 7);

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [evolutionPeriod, setEvolutionPeriod] =
    useState<PeriodOption>("6 meses");

  const availableMonths = useMemo(() => {
    const base = getAvailableOverviewMonths(expenses, todayIso);
    if (selectedMonth !== "all" && !base.includes(selectedMonth)) {
      return [...base, selectedMonth].sort((a, b) => b.localeCompare(a));
    }
    return base;
  }, [expenses, todayIso, selectedMonth]);

  const maxMonthKey = availableMonths[0] ?? currentMonthKey;
  const minMonthKey =
    availableMonths[availableMonths.length - 1] ?? currentMonthKey;
  const isAllMonths = selectedMonth === "all";
  const isCurrentMonth = selectedMonth === currentMonthKey;
  const canStepPrev = !isAllMonths && selectedMonth > minMonthKey;
  const canStepNext = !isAllMonths && selectedMonth < maxMonthKey;

  const monthMetrics = useMemo(
    () =>
      isAllMonths
        ? null
        : computeMonthConsolidatedMetrics(expenses, selectedMonth),
    [expenses, isAllMonths, selectedMonth],
  );


  const allTimeMetrics = useMemo(
    () =>
      isAllMonths
        ? computeConsolidatedMetrics(expenses, "Tudo", todayIso)
        : null,
    [expenses, isAllMonths, todayIso],
  );

  const evolutionMetrics = useMemo(
    () => computeConsolidatedMetrics(expenses, evolutionPeriod, todayIso),
    [expenses, evolutionPeriod, todayIso],
  );

  const monthlyPaymentSeries = useMemo(
    () => computeMonthlyPaymentSeries(expenses, evolutionPeriod, todayIso),
    [expenses, evolutionPeriod, todayIso],
  );

  const scopedPaymentSummary = useMemo(() => {
    const scoped = isAllMonths
      ? expenses
      : expenses.filter((item) => item.month === selectedMonth);
    return computePaymentMethodBreakdown(scoped);
  }, [expenses, isAllMonths, selectedMonth]);

  const allTimeTopControl = useMemo(() => {
    if (!allTimeMetrics) return null;
    const active = allTimeMetrics.categoryList.filter((c) => c.total > 0);
    if (active.length === 0) return null;
    return active.reduce((best, item) =>
      item.total > best.total ? item : best,
    );
  }, [allTimeMetrics]);

  const shareCategoryList = isAllMonths
    ? (allTimeMetrics?.categoryList ?? [])
    : (monthMetrics?.categoryList ?? []);
  const shareTotalSpent = isAllMonths
    ? (allTimeMetrics?.totalSpent ?? 0)
    : (monthMetrics?.totalSpent ?? 0);
  const shareScopeLabel = isAllMonths
    ? "Todos os meses"
    : shortMonthLabel(selectedMonth);

  return (
    <section className="dashboard overview-dashboard">
      <div className="title-row">
        <div>
          <h1>Visão Geral</h1>
          <p>Comparativo consolidado entre seus controles</p>
        </div>
        <div className="overview-month-control">
          <div className="overview-month-picker">
            <button
              type="button"
              className="overview-month-nav"
              aria-label="Mês anterior"
              disabled={!canStepPrev}
              onClick={() =>
                canStepPrev &&
                setSelectedMonth(shiftMonthKey(selectedMonth, -1))
              }
            >
              <ControlIcon name="chevron_left" size={16} />
            </button>
            <select
              className="overview-month-select"
              aria-label="Filtrar visão geral por mês"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            >
              <optgroup label="Por mês">
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {fullMonthLabel(ym)}
                    {ym === currentMonthKey ? " (Atual)" : ""}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Consolidado">
                <option value="all">Todos os meses</option>
              </optgroup>
            </select>
            <button
              type="button"
              className="overview-month-nav"
              aria-label="Próximo mês"
              disabled={!canStepNext}
              onClick={() =>
                canStepNext &&
                setSelectedMonth(shiftMonthKey(selectedMonth, 1))
              }
            >
              <ControlIcon name="chevron_right" size={16} />
            </button>
          </div>
          {!isCurrentMonth && (
            <button
              type="button"
              className="overview-month-today"
              onClick={() => setSelectedMonth(currentMonthKey)}
            >
              Mês atual
            </button>
          )}
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="overview-alerts">
          {alerts.map((alert) => (
            <article
              key={alert.id}
              className={`reminder-banner reminder-${alert.level}`}
              role="status"
            >
              <div>
                <strong>
                  {alert.badge} · {alert.title}
                </strong>
                <p>{alert.detail}</p>
              </div>
              <div className="reminder-actions">
                <button
                  type="button"
                  className="reminder-cta"
                  onClick={() => onSelectCategory(alert.category)}
                >
                  Abrir {alert.badge}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {expenses.length === 0 ? (
        <Empty
          icon={<ControlIcon name="chart" size={34} />}
          title="Nenhum gasto registrado ainda."
          text="Comece registrando compras de gás ou água, contas de energia ou abastecimentos e manutenções."
          actionLabel="Fazer primeiro registro"
          onAction={() => onQuickAdd("gas")}
        />
      ) : (
        <>
          {monthMetrics ? (
            <div className="carbon-kpi-strip">
              <article className="carbon-kpi-tile carbon-kpi-primary">
                <span className="eyebrow">
                  {isCurrentMonth ? "MÊS ATUAL" : "TOTAL DO MÊS"} ·{" "}
                  {monthMetrics.label}
                </span>
                <strong>
                  <CountUpValue value={monthMetrics.totalSpent} format={brl} />
                </strong>
                <small>
                  {monthMetrics.count > 0 ? (
                    <>
                      {monthMetrics.count}{" "}
                      {monthMetrics.count === 1 ? "lançamento" : "lançamentos"}{" "}
                      em {monthMetrics.activeControlCount}{" "}
                      {monthMetrics.activeControlCount === 1
                        ? "controle"
                        : "controles"}
                    </>
                  ) : (
                    `Nenhum lançamento registrado em ${monthMetrics.label}`
                  )}
                </small>
              </article>

              <article className="carbon-kpi-tile">
                <span className="eyebrow">
                  MÊS ANTERIOR · {shortMonthLabel(monthMetrics.previousMonthKey)}
                </span>
                <strong>
                  {monthMetrics.previousMonthTotal > 0 ? (
                    <CountUpValue
                      value={monthMetrics.previousMonthTotal}
                      format={brl}
                    />
                  ) : (
                    "—"
                  )}
                </strong>
                {monthMetrics.previousMonthTotal === 0 ? (
                  <small>
                    Sem registros em{" "}
                    {shortMonthLabel(monthMetrics.previousMonthKey)}
                  </small>
                ) : monthMetrics.totalSpent === 0 ? (
                  <small>Sem lançamentos em {monthMetrics.label}</small>
                ) : monthMetrics.momPercent !== null ? (
                  <small
                    className={
                      monthMetrics.momPercent > 0 ? "text-danger" : "text-good"
                    }
                  >
                    {monthMetrics.momPercent >= 0 ? "↑ +" : "↓ "}
                    {fmtDecimal(Math.abs(monthMetrics.momPercent), 1)}% em{" "}
                    {monthMetrics.label}
                  </small>
                ) : (
                  <small>Sem comparativo no mês anterior</small>
                )}
              </article>

              <article className="carbon-kpi-tile">
                <span className="eyebrow">
                  MAIOR PESO · {monthMetrics.label}
                </span>
                <strong>
                  {monthMetrics.topControl ? (
                    <CountUpValue
                      value={monthMetrics.topControl.total}
                      format={brl}
                    />
                  ) : (
                    "—"
                  )}
                </strong>
                <small className="carbon-kpi-lead">
                  {monthMetrics.topControl ? (
                    <>
                      <i
                        className="carbon-swatch"
                        style={{
                          backgroundColor:
                            CONTROL_COLOR[monthMetrics.topControl.category],
                        }}
                      />
                      {monthMetrics.topControl.label} (
                      {Math.round(monthMetrics.topControl.percent)}% do mês)
                    </>
                  ) : (
                    "Sem gastos no mês selecionado"
                  )}
                </small>
              </article>
            </div>
          ) : (
            allTimeMetrics && (
              <div className="carbon-kpi-strip">
                <article className="carbon-kpi-tile carbon-kpi-primary">
                  <span className="eyebrow">TOTAL CONSOLIDADO · Tudo</span>
                  <strong>
                    <CountUpValue
                      value={allTimeMetrics.totalSpent}
                      format={brl}
                    />
                  </strong>
                  <small>
                    {allTimeMetrics.count}{" "}
                    {allTimeMetrics.count === 1 ? "lançamento" : "lançamentos"}{" "}
                    em {allTimeMetrics.activeMonthCount}{" "}
                    {allTimeMetrics.activeMonthCount === 1 ? "mês" : "meses"}
                  </small>
                </article>

                <article className="carbon-kpi-tile">
                  <span className="eyebrow">
                    MÊS ATUAL · {shortMonthLabel(allTimeMetrics.currentMonthKey)}
                  </span>
                  <strong>
                    <CountUpValue
                      value={allTimeMetrics.currentMonthTotal}
                      format={brl}
                    />
                  </strong>
                  {allTimeMetrics.momPercent !== null ? (
                    <small
                      className={
                        allTimeMetrics.momPercent > 0
                          ? "text-danger"
                          : "text-good"
                      }
                    >
                      {allTimeMetrics.momPercent >= 0 ? "↑ +" : "↓ "}
                      {fmtDecimal(Math.abs(allTimeMetrics.momPercent), 1)}% vs.
                      mês ant.
                    </small>
                  ) : (
                    <small>Sem comparativo no mês anterior</small>
                  )}
                </article>

                <article className="carbon-kpi-tile">
                  <span className="eyebrow">MÉDIA MENSAL</span>
                  <strong>
                    {allTimeMetrics.averageMonthlySpend !== null ? (
                      <CountUpValue
                        value={allTimeMetrics.averageMonthlySpend}
                        format={brl}
                      />
                    ) : (
                      "—"
                    )}
                  </strong>
                  <small className="carbon-kpi-lead">
                    {allTimeTopControl ? (
                      <>
                        <i
                          className="carbon-swatch"
                          style={{
                            backgroundColor:
                              CONTROL_COLOR[allTimeTopControl.category],
                          }}
                        />
                        Maior peso: {allTimeTopControl.label} (
                        {Math.round(allTimeTopControl.percent)}%)
                      </>
                    ) : (
                      "nos meses com registros"
                    )}
                  </small>
                </article>
              </div>
            )
          )}

          <ControlsShareCard
            categoryList={shareCategoryList}
            totalSpent={shareTotalSpent}
            scopeLabel={shareScopeLabel}
            onSelectCategory={onSelectCategory}
          />

          <PaymentMethodsShareCard
            summary={scopedPaymentSummary}
            scopeLabel={shareScopeLabel}
          />

          <ControlsStackedBarChart
            series={evolutionMetrics.monthlySeries}
            paymentSeries={monthlyPaymentSeries}
            period={evolutionPeriod}
            onChangePeriod={setEvolutionPeriod}
            categoryList={evolutionMetrics.categoryList}
            selectedMonth={isAllMonths ? null : selectedMonth}
            onSelectMonth={setSelectedMonth}
          />
        </>
      )}
    </section>
  );
}

export function OverviewQuickAdd({
  onQuickAdd,
}: {
  onQuickAdd: (
    cat: Exclude<AppCategory, "overview">,
    carMode?: CarAddMode,
  ) => void;
}) {
  const items: Array<{
    key: ConsolidatedCategory;
    title: string;
    desc: string;
    target: Exclude<AppCategory, "overview">;
    carMode?: CarAddMode;
  }> = [
    {
      key: "energy",
      title: "Conta de Energia",
      desc: "Valor, kWh, ciclo, bandeira e composição",
      target: "energy",
    },
    {
      key: "gas",
      title: "Compra de Gás",
      desc: "Registrar troca de botijão",
      target: "gas",
    },
    {
      key: "water",
      title: "Água 20L",
      desc: "Registrar compra de garrafões",
      target: "water",
    },
    {
      key: "car_fuel",
      title: "Abastecimento",
      desc: "Litros, R$/L, odômetro e posto",
      target: "car",
      carMode: "fuel",
    },
    {
      key: "car_maintenance",
      title: "Manutenção",
      desc: "Óleo, revisão, pneus, IPVA, seguro",
      target: "car",
      carMode: "maintenance",
    },
    {
      key: "condo",
      title: "Condomínio",
      desc: "Taxa mensal, extra, esgoto e fundo",
      target: "condo",
    },
    {
      key: "subscription",
      title: "Assinatura",
      desc: "Internet, streaming e serviços fixos",
      target: "subscriptions",
    },
    {
      key: "health",
      title: "Saúde",
      desc: "Planos de saúde, consultas e exames",
      target: "health",
    },
  ];

  return (
    <section>
      <h1>Novo registro</h1>
      <p>Escolha o controle que deseja atualizar agora</p>

      <div className="quick-add-grid">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className="quick-add-card"
            onClick={() => onQuickAdd(item.target, item.carMode)}
          >
            <span
              className="quick-add-icon-box"
              style={{ color: CONTROL_COLOR[item.key] }}
            >
              <ControlIcon name={CONTROL_ICON[item.key]} size={20} />
            </span>
            <strong>{item.title}</strong>
            <small>{item.desc}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

export function OverviewHistory({
  expenses,
  onExportCsv,
  onExportPdf,
}: {
  expenses: ConsolidatedExpenseItem[];
  onExportCsv: (period: PeriodOption) => void;
  onExportPdf: (period: PeriodOption) => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("Tudo");
  const [filter, setFilter] = useState<"all" | ConsolidatedCategory>("all");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const byPeriod = filterConsolidatedByPeriod(
      expenses,
      period,
      getTodayIso(),
    );
    return [...byPeriod].reverse().filter((item) => {
      if (filter === "all") return true;
      return item.category === filter;
    });
  }, [expenses, period, filter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((s, x) => s + x.amount, 0),
    [filtered],
  );

  return (
    <section className="history-page">
      <div className="title-row">
        <div>
          <h1>Extrato Unificado</h1>
          <p>
            {filtered.length}{" "}
            {filtered.length === 1 ? "lançamento" : "lançamentos"} ·{" "}
            {brl(filteredTotal)}
          </p>
        </div>
        <div className="period-control">
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={period}
            onChange={(v) => setPeriod(v as PeriodOption)}
          />
        </div>
      </div>

      <div className="filter-strip">
        <Chips
          values={[
            "all",
            "energy",
            "gas",
            "water",
            "car_fuel",
            "car_maintenance",
            "condo",
            "subscription",
            "health",
          ]}
          value={filter}
          onChange={(v) => setFilter(v as "all" | ConsolidatedCategory)}
          labels={{
            all: "Todos",
            energy: "Energia",
            gas: "Gás",
            water: "Água",
            car_fuel: "Combustível",
            car_maintenance: "Manutenção",
            condo: "Condomínio",
            subscription: "Assinaturas",
            health: "Saúde",
          }}
        />
      </div>

      {expenses.length > 0 && (
        <div className="report-bar">
          <span>Relatório consolidado ({period})</span>
          <div className="report-bar-actions">
            <button type="button" onClick={() => onExportPdf(period)}>
              Exportar PDF
            </button>
            <button type="button" onClick={() => onExportCsv(period)}>
              Excel (.csv)
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <Empty
          icon={<ControlIcon name="receipt" size={34} />}
          title="Nenhum lançamento encontrado."
          text="Ajuste os filtros ou registre despesas em qualquer controle."
        />
      ) : (
        <div className="list">
          {filtered.map((item) => {
            const isExpanded = expandedKey === item.id;
            const sharePct =
              filteredTotal > 0 ? (item.amount / filteredTotal) * 100 : 0;
            return (
              <article
                className={`row energy-row overview-row${isExpanded ? " energy-row-expanded" : ""}`}
                key={item.id}
              >
                <div className="energy-row-header">
                  <div className="row-main">
                    <div className="row-title-line">
                      <span
                        className="carbon-inline-icon"
                        style={{ color: CONTROL_COLOR[item.category] }}
                      >
                        <ControlIcon
                          name={CONTROL_ICON[item.category]}
                          size={15}
                        />
                      </span>
                      <strong>{item.title}</strong>
                      <span className={`cat-pill cat-pill-${item.category}`}>
                        {CONSOLIDATED_CATEGORY_LABELS[item.category]}
                      </span>
                      {item.installmentIndex &&
                        item.installments &&
                        item.installments > 1 && (
                          <span className="payment-pill payment-pill-credit">
                            Parcela {item.installmentIndex}/{item.installments}
                          </span>
                        )}
                    </div>
                    <span>
                      {brDate(item.date)}
                      {item.mode
                        ? ` · ${formatPaymentLabel(item.mode, item.installments)}`
                        : ""}
                    </span>
                  </div>
                  <div className="row-right">
                    <b>{brl(item.amount)}</b>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          setExpandedKey(isExpanded ? null : item.id)
                        }
                        title={
                          isExpanded ? "Ocultar detalhes" : "Ver detalhes"
                        }
                        aria-expanded={isExpanded}
                        aria-label={`Detalhes de ${item.title}`}
                      >
                        {isExpanded ? "▴" : "▾"}
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="energy-row-detail">
                    <div className="energy-detail-meta">
                      <span>
                        Data: <b>{brDate(item.date)}</b>
                      </span>
                      <span>
                        Referência: <b>{shortMonthLabel(item.month)}</b>
                      </span>
                      <span>
                        Grupo: <b>{item.group === "casa" ? "Casa" : "Carro"}</b>
                      </span>
                      {item.mode && (
                        <span>
                          Pagamento:{" "}
                          <b>
                            {formatPaymentDetail(
                              item.mode,
                              item.installments,
                              item.originalAmount ?? item.amount,
                            )}
                          </b>
                        </span>
                      )}
                    </div>
                    <div className="energy-detail-breakdown">
                      <div className="energy-detail-line">
                        <span>Descrição</span>
                        <b>{item.subtitle}</b>
                      </div>
                      {item.originalAmount &&
                        item.installmentIndex &&
                        item.installments &&
                        item.installments > 1 && (
                          <div className="energy-detail-line">
                            <span>
                              Compra total ({item.installments}×)
                            </span>
                            <b>{brl(item.originalAmount)}</b>
                          </div>
                        )}
                      <div className="energy-detail-line">
                        <span>
                          {item.installmentIndex &&
                          item.installments &&
                          item.installments > 1
                            ? `Valor da parcela (${item.installmentIndex}/${item.installments})`
                            : "Valor"}
                        </span>
                        <b>
                          {brl(item.amount)}{" "}
                          <small>({fmtDecimal(sharePct, 1)}% do extrato)</small>
                        </b>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function OverviewPlaces({
  vendorCount,
  energyProfile,
  carProfile,
  onOpenModuleVendors,
}: {
  vendorCount: number;
  energyProfile: EnergyProfile;
  carProfile: CarProfile;
  onOpenModuleVendors: (cat: Exclude<AppCategory, "overview">) => void;
}) {
  return (
    <section>
      <h1>Contatos & Locais</h1>
      <p>Acesso rápido aos fornecedores, concessionária e dados do veículo</p>

      <div className="list">
        <article className="vendor-card">
          <div className="vendor-top">
            <div className="vendor-info">
              <strong className="carbon-vendor-title">
                <span
                  className="carbon-inline-icon"
                  style={{ color: CONTROL_COLOR.gas }}
                >
                  <ControlIcon name="gas" size={16} />
                </span>
                Fornecedores de Gás e Água 20L
              </strong>
              <span>
                {vendorCount}{" "}
                {vendorCount === 1
                  ? "fornecedor cadastrado"
                  : "fornecedores cadastrados"}
              </span>
            </div>
            <div className="vendor-actions">
              <button
                type="button"
                onClick={() => onOpenModuleVendors("gas")}
              >
                Abrir
              </button>
            </div>
          </div>
        </article>

        <article className="vendor-card">
          <div className="vendor-top">
            <div className="vendor-info">
              <strong className="carbon-vendor-title">
                <span
                  className="carbon-inline-icon"
                  style={{ color: CONTROL_COLOR.energy }}
                >
                  <ControlIcon name="energy" size={16} />
                </span>
                Concessionária de Energia
              </strong>
              <span>
                {energyProfile.providerName || "Não configurada"}
                {energyProfile.installationCode
                  ? ` · UC ${energyProfile.installationCode}`
                  : ""}
              </span>
            </div>
            <div className="vendor-actions">
              <button
                type="button"
                onClick={() => onOpenModuleVendors("energy")}
              >
                Gerenciar
              </button>
            </div>
          </div>
        </article>

        <article className="vendor-card">
          <div className="vendor-top">
            <div className="vendor-info">
              <strong className="carbon-vendor-title">
                <span
                  className="carbon-inline-icon"
                  style={{ color: CONTROL_COLOR.car_fuel }}
                >
                  <ControlIcon name="car" size={16} />
                </span>
                Veículo, Postos & Oficinas
              </strong>
              <span>
                {carProfile.name}
                {carProfile.plate ? ` · ${carProfile.plate}` : ""}
              </span>
            </div>
            <div className="vendor-actions">
              <button
                type="button"
                onClick={() => onOpenModuleVendors("car")}
              >
                Abrir
              </button>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
