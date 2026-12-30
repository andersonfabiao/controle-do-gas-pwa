"use client";

import { useMemo, useRef, useState } from "react";
import {
  computeCarFuelMetrics,
  computeCarInsuranceSummary,
  computeCarMaintenanceMetrics,
  computeCarMileageMetrics,
  computeCarPeriodComparison,
  computeCurrentOdometer,
  computeFuelPricing,
  computeLastCarUpdateDate,
  evaluateCarMaintenanceReminders,
  filterCarItemsByPeriod,
  FUEL_TYPE_LABELS,
  FUEL_UNIT_LABELS,
  getCarFuelSlicesForPeriod,
  getCarMaintenanceSlicesForPeriod,
  isDateInCarPeriod,
  MAINTENANCE_CATEGORY_LABELS,
  sanitizeAndSortCarFuels,
  sanitizeAndSortCarMaintenances,
  type CarFuelEntry,
  type CarMaintenanceEntry,
  type CarPeriodOption,
  type CarProfile,
  type CarReminderSettings,
  type FuelType,
  type MaintenanceCategory,
} from "@/lib/car-metrics";
import { getTodayIso, isValidIsoDate, type PeriodOption } from "@/lib/gas-metrics";
import {
  brDate,
  brl,
  fmtDecimal,
  fmtInt,
  formatPaymentDetail,
  formatPaymentLabel,
  iosConfirm,
  MODES,
  normalizeInstallments,
  shortBrDate,
} from "@/lib/format";
import { db } from "@/lib/storage";
import {
  Chips,
  CountUpValue,
  ControlIcon,
  Empty,
  PaymentMethodField,
  TrendLineChart,
} from "@/components/ui-primitives";

export type CarAddMode = "fuel" | "maintenance" | "insurance";
export type CarHistoryFilter = "all" | "fuel" | "maintenance" | "insurance";

const INSURER_SUGGESTIONS = [
  "Porto Seguro",
  "Azul Seguros",
  "Tokio Marine",
  "Bradesco Seguros",
  "Allianz",
  "Yelum (Liberty)",
  "Mapfre",
  "HDI Seguros",
  "Suhai",
  "Itaú Seguros",
];

const FUEL_TYPES: FuelType[] = [
  "gasolina",
  "gasolina_aditivada",
  "etanol",
  "diesel",
  "gnv",
  "eletrico",
];

const MAINTENANCE_CATEGORIES: MaintenanceCategory[] = [
  "oleo",
  "revisao",
  "pneus",
  "freios",
  "bateria",
  "ipva",
  "seguro",
  "licenciamento",
  "estetica",
  "outros",
];

function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1 + months, d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function formatCompactBrl(value: number): string {
  if (value >= 10000) {
    return `R$ ${(value / 1000).toFixed(1).replace(".", ",")}k`;
  }
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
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

function describeCarArc(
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

const TAX_INSURANCE_CATS = new Set<MaintenanceCategory>([
  "seguro",
  "ipva",
  "licenciamento",
]);

function CarActionIcon({
  kind,
  size = 18,
}: {
  kind: "fuel" | "maintenance" | "insurance" | "car";
  size?: number;
}) {
  const common = {
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (kind === "fuel") {
    return (
      <svg {...common}>
        <path d="M3 22V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v17" />
        <path d="M14 10h2a2 2 0 0 1 2 2v5a2 2 0 0 0 4 0v-7l-3-3" />
        <path d="M6 7h5v4H6z" />
        <path d="M2 22h13" />
      </svg>
    );
  }
  if (kind === "maintenance") {
    return (
      <svg {...common}>
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6a2 2 0 1 0 2.8 2.8l5.6-5.6a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.8-2.8 2.3-2.3Z" />
      </svg>
    );
  }
  if (kind === "insurance") {
    return (
      <svg {...common}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M5 12 6.8 7.5A2 2 0 0 1 8.65 6.2h6.7a2 2 0 0 1 1.85 1.3L19 12" />
      <rect x="3" y="12" width="18" height="5.5" rx="2" />
      <circle cx="7.5" cy="17.5" r="1.5" />
      <circle cx="16.5" cy="17.5" r="1.5" />
    </svg>
  );
}

export function CarDashboard({
  fuels,
  maintenances,
  profile,
  reminder,
  onStartAdd,
  onOpenHistory,
  onDownloadCalendar,
}: {
  fuels: CarFuelEntry[];
  maintenances: CarMaintenanceEntry[];
  profile: CarProfile;
  reminder: CarReminderSettings;
  onStartAdd: (mode: CarAddMode) => void;
  onOpenHistory: (filter: CarHistoryFilter) => void;
  onDownloadCalendar: () => void;
}) {
  const [period, setPeriod] = useState<CarPeriodOption>("1 mês");
  const [chartMode, setChartMode] = useState<"kml" | "price" | "costkm">("kml");
  const [expandedCategory, setExpandedCategory] =
    useState<MaintenanceCategory | null>(null);
  const [activeSpendSlice, setActiveSpendSlice] = useState<
    "fuel" | "maintenance" | "insuranceTax" | null
  >(null);
  const [showInsuranceHistory, setShowInsuranceHistory] = useState(false);

  const todayIso = getTodayIso();
  const currentOdometer = useMemo(
    () => computeCurrentOdometer(fuels, maintenances),
    [fuels, maintenances],
  );
  const lastUpdateDate = useMemo(
    () => computeLastCarUpdateDate(fuels, maintenances, profile.boardUpdatedAt),
    [fuels, maintenances, profile.boardUpdatedAt],
  );
  const fuelMetrics = useMemo(
    () => computeCarFuelMetrics(fuels, period, todayIso),
    [fuels, period, todayIso],
  );
  const maintMetrics = useMemo(
    () => computeCarMaintenanceMetrics(maintenances, period, todayIso),
    [maintenances, period, todayIso],
  );
  const insuranceSummary = useMemo(
    () => computeCarInsuranceSummary(maintenances, todayIso),
    [maintenances, todayIso],
  );
  const mileageMetrics = useMemo(
    () => computeCarMileageMetrics(fuels, maintenances, period, todayIso),
    [fuels, maintenances, period, todayIso],
  );
  const overallLastFuelPrice = useMemo(() => {
    const sorted = sanitizeAndSortCarFuels(fuels);
    return sorted.length > 0 ? sorted[sorted.length - 1].pricePerLiter : null;
  }, [fuels]);

  const periodLabel = period === "1 mês" ? "Mês" : period;
  const boardKmPerLiter =
    typeof profile.boardKmPerLiter === "number" &&
    Number.isFinite(profile.boardKmPerLiter) &&
    profile.boardKmPerLiter > 0
      ? profile.boardKmPerLiter
      : null;
  const periodReferenceFuelPrice =
    fuelMetrics.averagePricePerLiter ??
    fuelMetrics.lastFuel?.pricePerLiter ??
    null;
  const heroReferenceFuelPrice =
    periodReferenceFuelPrice ?? overallLastFuelPrice;
  const usingBoardConsumption =
    fuelMetrics.averageKmPerLiter === null && boardKmPerLiter !== null;
  const effectiveKmPerLiter =
    fuelMetrics.averageKmPerLiter ?? boardKmPerLiter;
  const usingHeroBoardCostPerKm =
    fuelMetrics.averageCostPerKm === null &&
    boardKmPerLiter !== null &&
    heroReferenceFuelPrice !== null &&
    heroReferenceFuelPrice > 0;
  const heroCostPerKm =
    fuelMetrics.averageCostPerKm ??
    (usingHeroBoardCostPerKm && boardKmPerLiter && heroReferenceFuelPrice
      ? heroReferenceFuelPrice / boardKmPerLiter
      : null);
  const usingPeriodBoardCostPerKm =
    fuelMetrics.averageCostPerKm === null &&
    boardKmPerLiter !== null &&
    periodReferenceFuelPrice !== null &&
    periodReferenceFuelPrice > 0;
  const periodCostPerKm =
    fuelMetrics.averageCostPerKm ??
    (usingPeriodBoardCostPerKm && boardKmPerLiter && periodReferenceFuelPrice
      ? periodReferenceFuelPrice / boardKmPerLiter
      : null);

  const periodMileageLabel =
    period === "1 mês"
      ? "em 1 mês"
      : period === "6 meses"
        ? "em 6 meses"
        : period === "1 ano"
          ? "em 1 ano"
          : "no total";
  const reminderSummary = useMemo(
    () =>
      evaluateCarMaintenanceReminders(
        maintenances,
        currentOdometer,
        reminder,
        todayIso,
      ),
    [maintenances, currentOdometer, reminder, todayIso],
  );

  const totalCarSpent = fuelMetrics.totalSpent + maintMetrics.totalSpent;
  const periodComparison = useMemo(
    () =>
      computeCarPeriodComparison(
        fuels,
        maintenances,
        period,
        totalCarSpent,
        todayIso,
      ),
    [fuels, maintenances, period, totalCarSpent, todayIso],
  );
  const hasAnyData = fuels.length > 0 || maintenances.length > 0;

  const filteredFuels = useMemo(
    () =>
      sanitizeAndSortCarFuels(fuels).filter((f) =>
        isDateInCarPeriod(f.date, period, todayIso),
      ),
    [fuels, period, todayIso],
  );
  const filteredFuelSlices = useMemo(
    () => getCarFuelSlicesForPeriod(fuels, period, todayIso),
    [fuels, period, todayIso],
  );
  const filteredMaintenanceSlices = useMemo(
    () => getCarMaintenanceSlicesForPeriod(maintenances, period, todayIso),
    [maintenances, period, todayIso],
  );

  const spendingBuckets = useMemo(() => {
    const fuelTotal = fuelMetrics.totalSpent;
    const fuelLastDate =
      fuelMetrics.lastFuel?.date ??
      (filteredFuelSlices.length > 0
        ? filteredFuelSlices[filteredFuelSlices.length - 1].date
        : null);
    let maintOnlyTotal = 0;
    const maintSources = new Set<string>();
    let maintLastDate: string | null = null;
    let insuranceTaxTotal = 0;
    const insuranceSources = new Set<string>();
    let insuranceLastDate: string | null = null;
    for (const m of filteredMaintenanceSlices) {
      if (TAX_INSURANCE_CATS.has(m.category)) {
        insuranceTaxTotal += m.cost;
        insuranceSources.add(m.sourceKey);
        if (!insuranceLastDate || m.date > insuranceLastDate) {
          insuranceLastDate = m.date;
        }
      } else {
        maintOnlyTotal += m.cost;
        maintSources.add(m.sourceKey);
        if (!maintLastDate || m.date > maintLastDate) {
          maintLastDate = m.date;
        }
      }
    }
    const sum = fuelTotal + maintOnlyTotal + insuranceTaxTotal;
    return {
      total: sum,
      fuel: {
        key: "fuel" as const,
        label: "Combustível",
        icon: "fuel" as const,
        color: "#f59e0b",
        total: fuelTotal,
        count: fuelMetrics.count,
        lastDate: fuelLastDate,
        pct: sum > 0 ? (fuelTotal / sum) * 100 : 0,
      },
      maintenance: {
        key: "maintenance" as const,
        label: "Manutenção",
        icon: "maintenance" as const,
        color: "#38bdf8",
        total: maintOnlyTotal,
        count: maintSources.size,
        lastDate: maintLastDate,
        pct: sum > 0 ? (maintOnlyTotal / sum) * 100 : 0,
      },
      insuranceTax: {
        key: "insuranceTax" as const,
        label: "Seguro & Taxas",
        icon: "insurance" as const,
        color: "#22c55e",
        total: insuranceTaxTotal,
        count: insuranceSources.size,
        lastDate: insuranceLastDate,
        pct: sum > 0 ? (insuranceTaxTotal / sum) * 100 : 0,
      },
    };
  }, [
    fuelMetrics.totalSpent,
    fuelMetrics.count,
    fuelMetrics.lastFuel,
    filteredFuelSlices,
    filteredMaintenanceSlices,
  ]);

  const sliceHistoryFilter = (
    key: "fuel" | "maintenance" | "insuranceTax",
  ): CarHistoryFilter => {
    if (key === "fuel") return "fuel";
    if (key === "maintenance") return "maintenance";
    return "insurance";
  };

  const spendingSliceList = useMemo(() => {
    const list = [
      spendingBuckets.maintenance,
      spendingBuckets.fuel,
      spendingBuckets.insuranceTax,
    ];
    return [...list].sort((a, b) => b.total - a.total);
  }, [spendingBuckets]);

  const activeDonutSlices = useMemo(
    () => spendingSliceList.filter((s) => s.total > 0),
    [spendingSliceList],
  );

  const focusedDonutSlice =
    activeSpendSlice !== null
      ? (activeDonutSlices.find((s) => s.key === activeSpendSlice) ?? null)
      : null;

  const donutArcs = useMemo(() => {
    const cx = 92;
    const cy = 92;
    const radius = 68;
    const gapDeg = activeDonutSlices.length > 1 ? 2.4 : 0;
    const result: Array<{
      slice: (typeof activeDonutSlices)[number];
      path: string;
    }> = [];
    let angle = 0;
    for (const slice of activeDonutSlices) {
      const sweep = (slice.pct / 100) * 360;
      const startAngle = angle + gapDeg / 2;
      const endAngle = angle + Math.max(sweep - gapDeg / 2, gapDeg / 2 + 1);
      angle += sweep;
      result.push({
        slice,
        path: describeCarArc(cx, cy, radius, startAngle, endAngle),
      });
    }
    return result;
  }, [activeDonutSlices]);

  const chartPoints = useMemo(() => {
    if (chartMode === "kml") {
      return fuelMetrics.segments.map((seg, i) => ({
        key: `${seg.entryId ?? seg.date}-${i}`,
        label: shortBrDate(seg.date),
        value: seg.kmPerLiter,
        sublabel: `${seg.kmDriven} km · ${FUEL_TYPE_LABELS[seg.fuelType]}`,
      }));
    }
    if (chartMode === "costkm") {
      return fuelMetrics.segments.map((seg, i) => ({
        key: `${seg.entryId ?? seg.date}-ckm-${i}`,
        label: shortBrDate(seg.date),
        value: seg.costPerKm,
        sublabel: `${seg.kmDriven} km · ${brl(seg.totalCost)}`,
      }));
    }
    return filteredFuels.map((f, i) => ({
      key: `${f.id ?? f.date}-${i}`,
      label: shortBrDate(f.date),
      value: f.pricePerLiter,
      sublabel: `${FUEL_TYPE_LABELS[f.fuelType]}${f.station ? ` · ${f.station}` : ""}`,
    }));
  }, [chartMode, fuelMetrics.segments, filteredFuels]);

  const lastVsAvgHint = useMemo(() => {
    if (chartPoints.length < 2) return null;
    const avg =
      chartPoints.reduce((s, p) => s + p.value, 0) / chartPoints.length;
    const last = chartPoints[chartPoints.length - 1].value;
    if (!(avg > 0)) return null;
    const pct = ((last - avg) / avg) * 100;
    const dir = pct >= 0 ? "acima" : "abaixo";
    const formattedLast =
      chartMode === "kml"
        ? `${fmtDecimal(last, 1)} km/L`
        : chartMode === "costkm"
          ? `${brl(last)}/km`
          : `${brl(last)}/L`;
    return `Último: ${formattedLast} (${pct >= 0 ? "+" : ""}${fmtDecimal(pct, 1)}% ${dir} da média)`;
  }, [chartPoints, chartMode]);

  return (
    <section className="dashboard car-dashboard">
      <div className="title-row">
        <div>
          <h1>{profile.name || "Automóvel"}</h1>
          <p>
            {[
              profile.plate || null,
              profile.year || null,
              "Abastecimentos, consumo e manutenções",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="period-control">
          <Chips
            values={["1 mês", "6 meses", "1 ano", "Tudo"]}
            value={period}
            onChange={(v) => setPeriod(v as CarPeriodOption)}
            labels={{
              "1 mês": "Mês",
              "6 meses": "6 meses",
              "1 ano": "1 ano",
              Tudo: "Tudo",
            }}
          />
        </div>
      </div>

      {reminderSummary.active && (
        <article
          className={`reminder-banner reminder-${reminderSummary.level}`}
          role="status"
        >
          <div>
            <strong className="carbon-vendor-title">
              <ControlIcon name="car_maintenance" size={16} />
              {reminderSummary.title}
            </strong>
            <p>{reminderSummary.detail}</p>
            {reminderSummary.alerts.length > 1 && (
              <ul className="car-alert-list">
                {reminderSummary.alerts.slice(0, 3).map((a, idx) => (
                  <li key={`${a.entry.id ?? idx}`}>
                    <b>{a.title}:</b> {a.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="reminder-actions">
            <button
              type="button"
              className="reminder-cta"
              onClick={() => onStartAdd("maintenance")}
            >
              Registrar serviço
            </button>
            <button type="button" onClick={onDownloadCalendar}>
              Calendário (.ics)
            </button>
          </div>
        </article>
      )}

      {!hasAnyData ? (
        <Empty
          icon={<ControlIcon name="car" size={34} />}
          title="Nenhum registro do automóvel ainda."
          text="Registre abastecimentos para calcular km/L e custo por km, ou cadastre manutenções como troca de óleo, revisão, IPVA e seguro."
          actionLabel="Registrar primeiro abastecimento"
          onAction={() => onStartAdd("fuel")}
        />
      ) : (
        <>
          <article className="panel car-hero-card">
            <div className="car-hero-header">
              <div>
                <span className="eyebrow">PAINEL DO VEÍCULO</span>
                <strong className="car-hero-odo">
                  {currentOdometer !== null ? (
                    <CountUpValue
                      value={currentOdometer}
                      format={(n) => `${fmtInt(n)} km`}
                    />
                  ) : (
                    "Odômetro não informado"
                  )}
                </strong>
                <p className="car-hero-sub">
                  {lastUpdateDate
                    ? `Atualizado em ${brDate(lastUpdateDate)}`
                    : "Registre abastecimentos ou manutenções para atualizar"}
                </p>
              </div>
              <div className="car-hero-badge">
                <CarActionIcon kind="car" size={16} />
                <span>{profile.plate || "Veículo"}</span>
              </div>
            </div>

            <div className="car-hero-metrics">
              <div className="car-hero-metric">
                <span>
                  Consumo médio{usingBoardConsumption ? " (bordo)" : ""}
                </span>
                <b>
                  {effectiveKmPerLiter !== null
                    ? `${fmtDecimal(effectiveKmPerLiter, 1)} km/L`
                    : "—"}
                </b>
              </div>
              <div className="car-hero-metric car-hero-metric-right">
                <span>Custo por km</span>
                <b>
                  {heroCostPerKm !== null
                    ? brl(heroCostPerKm)
                    : "—"}
                </b>
              </div>
            </div>
          </article>

          {/* Resumo com gráfico de rosca no padrão da Visão Geral */}
          <article className="stats-card carbon-panel car-donut-card">
            <div className="stats-head">
              <div>
                <h2>
                  Participação nos gastos · {periodLabel}
                </h2>
                <span className="chart-period">
                  Toque em um setor para abrir o histórico
                </span>
              </div>
              {periodComparison && periodComparison.percent !== null && (
                <span
                  className={`car-donut-delta ${
                    periodComparison.percent > 0
                      ? "car-delta-up"
                      : "car-delta-down"
                  }`}
                >
                  {periodComparison.percent >= 0 ? "↑ +" : "↓ "}
                  {fmtDecimal(Math.abs(periodComparison.percent), 0)}% vs. ant.
                </span>
              )}
            </div>

            <div className="carbon-share-layout">
              <div className="carbon-donut-wrap">
                <svg
                  viewBox="0 0 184 184"
                  className="carbon-donut-svg"
                  role="img"
                  aria-label="Distribuição de gastos do veículo"
                >
                  <circle
                    cx={92}
                    cy={92}
                    r={68}
                    fill="none"
                    className="carbon-donut-track"
                    strokeWidth={14}
                  />
                  {donutArcs.map(({ slice, path }, idx) => {
                    const isHighlighted = activeSpendSlice === slice.key;
                    const isDimmed =
                      activeSpendSlice !== null && !isHighlighted;
                    return (
                      <path
                        key={slice.key}
                        d={path}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth={isHighlighted ? 18 : 14}
                        strokeLinecap="butt"
                        pathLength={100}
                        style={{ animationDelay: `${0.2 + idx * 0.12}s` }}
                        opacity={isDimmed ? 0.35 : 1}
                        className="carbon-donut-slice"
                        role="button"
                        tabIndex={0}
                        aria-label={`Abrir histórico de ${slice.label}`}
                        onMouseEnter={() => setActiveSpendSlice(slice.key)}
                        onMouseLeave={() => setActiveSpendSlice(null)}
                        onClick={() =>
                          onOpenHistory(sliceHistoryFilter(slice.key))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onOpenHistory(sliceHistoryFilter(slice.key));
                          }
                        }}
                      />
                    );
                  })}
                </svg>
                <div className="carbon-donut-center">
                  <span>
                    {focusedDonutSlice ? focusedDonutSlice.label : "TOTAL"}
                  </span>
                  <strong>
                    <CountUpValue
                      value={
                        focusedDonutSlice
                          ? focusedDonutSlice.total
                          : spendingBuckets.total
                      }
                      format={brl}
                    />
                  </strong>
                  <small>
                    {focusedDonutSlice
                      ? `${fmtDecimal(focusedDonutSlice.pct, 1)}% do total`
                      : `${activeDonutSlices.length} ${activeDonutSlices.length === 1 ? "categoria ativa" : "categorias ativas"}`}
                  </small>
                </div>
              </div>

              <div className="carbon-control-list">
                {spendingSliceList.map((slice) => {
                  const isZero = slice.total <= 0;
                  const isHighlighted = activeSpendSlice === slice.key;
                  return (
                    <button
                      key={slice.key}
                      type="button"
                      className={`carbon-control-row${isZero ? " muted" : ""}${isHighlighted ? " active" : ""}`}
                      onMouseEnter={() =>
                        !isZero && setActiveSpendSlice(slice.key)
                      }
                      onMouseLeave={() => setActiveSpendSlice(null)}
                      onClick={() =>
                        onOpenHistory(sliceHistoryFilter(slice.key))
                      }
                    >
                      <div className="carbon-control-top">
                        <span className="carbon-control-name">
                          <i
                            className="carbon-swatch"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className="carbon-control-icon">
                            <CarActionIcon kind={slice.icon} size={15} />
                          </span>
                          <strong>{slice.label}</strong>
                        </span>
                        <span className="carbon-control-values">
                          <b>{brl(slice.total)}</b>
                          <small>{fmtDecimal(slice.pct, 1)}%</small>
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
                            width: `${slice.total > 0 ? Math.max(2, slice.pct) : 0}%`,
                            backgroundColor: slice.color,
                          }}
                        />
                      </div>
                      <small className="carbon-control-meta">
                        {slice.count}{" "}
                        {slice.count === 1 ? "registro" : "registros"}
                        {slice.lastDate
                          ? ` · último em ${brDate(slice.lastDate)}`
                          : ""}
                      </small>
                    </button>
                  );
                })}
              </div>
            </div>
          </article>

          {/* Seção Gastos: 3 cards verticais com ícone + total + botão colorido + Adicionar */}
          <div className="car-section-block">
            <h2 className="car-section-heading">Gastos · {periodLabel}</h2>
            <div className="car-spend-grid">
              <article className="car-spend-card car-spend-fuel">
                <div className="car-spend-top">
                  <span className="car-spend-icon">
                    <CarActionIcon kind="fuel" size={24} />
                  </span>
                  <span className="car-spend-label">Combustível</span>
                  <strong>
                    <CountUpValue
                      value={spendingBuckets.fuel.total}
                      format={formatCompactBrl}
                    />
                  </strong>
                  <small>
                    {fuelMetrics.totalLiters > 0
                      ? `${fmtDecimal(fuelMetrics.totalLiters, 1)} L`
                      : `${spendingBuckets.fuel.count} abast.`}
                  </small>
                </div>
                <button
                  type="button"
                  className="car-spend-add-btn"
                  onClick={() => onStartAdd("fuel")}
                >
                  + Abastecer
                </button>
              </article>

              <article className="car-spend-card car-spend-maint">
                <div className="car-spend-top">
                  <span className="car-spend-icon">
                    <CarActionIcon kind="maintenance" size={24} />
                  </span>
                  <span className="car-spend-label">Manutenção</span>
                  <strong>
                    <CountUpValue
                      value={spendingBuckets.maintenance.total}
                      format={formatCompactBrl}
                    />
                  </strong>
                  <small>
                    {spendingBuckets.maintenance.count}{" "}
                    {spendingBuckets.maintenance.count === 1
                      ? "serviço"
                      : "serviços"}
                  </small>
                </div>
                <button
                  type="button"
                  className="car-spend-add-btn"
                  onClick={() => onStartAdd("maintenance")}
                >
                  + Manut.
                </button>
              </article>

              <article className="car-spend-card car-spend-insurance">
                <div className="car-spend-top">
                  <span className="car-spend-icon">
                    <CarActionIcon kind="insurance" size={24} />
                  </span>
                  <span className="car-spend-label">Seguro & Taxas</span>
                  <strong>
                    <CountUpValue
                      value={spendingBuckets.insuranceTax.total}
                      format={formatCompactBrl}
                    />
                  </strong>
                  <small>
                    {spendingBuckets.insuranceTax.count}{" "}
                    {spendingBuckets.insuranceTax.count === 1
                      ? "registro"
                      : "registros"}
                  </small>
                </div>
                <button
                  type="button"
                  className="car-spend-add-btn"
                  onClick={() => onStartAdd("insurance")}
                >
                  + Seguro
                </button>
              </article>
            </div>
          </div>

          <div className="car-section-block">
            <h2 className="car-section-heading">Indicadores · {periodLabel}</h2>
            <div className="car-efficiency-grid">
            <article className="kpi car-mileage-kpi">
              <span>Km rodados / dia</span>
              <strong>
                {mileageMetrics.kmPerDay !== null ? (
                  <CountUpValue
                    value={mileageMetrics.kmPerDay}
                    format={(n) => `${fmtDecimal(n, 1)} km`}
                  />
                ) : (
                  "—"
                )}
              </strong>
              <small>
                {mileageMetrics.kmInPeriod !== null ? (
                  <>
                    <b>
                      {mileageMetrics.isEstimatedPeriodKm ? "~" : ""}
                      {fmtInt(mileageMetrics.kmInPeriod)} km
                    </b>{" "}
                    {periodMileageLabel}
                  </>
                ) : (
                  "informe o odômetro em 2 datas"
                )}
              </small>
            </article>

            <article className="kpi">
              <span>Consumo médio</span>
              <strong>
                {effectiveKmPerLiter !== null ? (
                  <CountUpValue
                    value={effectiveKmPerLiter}
                    format={(n) => `${fmtDecimal(n, 1)} km/L`}
                  />
                ) : (
                  "—"
                )}
              </strong>
              <small>
                {fuelMetrics.bestKmPerLiter !== null
                  ? `melhor: ${fmtDecimal(fuelMetrics.bestKmPerLiter, 1)} km/L`
                  : usingBoardConsumption
                    ? "computador de bordo"
                    : "configure em Ajustes"}
              </small>
            </article>

            <article className="kpi">
              <span>Custo por km</span>
              <strong>
                {periodCostPerKm !== null ? (
                  <CountUpValue value={periodCostPerKm} format={brl} />
                ) : (
                  "—"
                )}
              </strong>
              <small>
                {fuelMetrics.totalKmTracked > 0
                  ? `${fmtInt(fuelMetrics.totalKmTracked)} km medidos`
                  : usingPeriodBoardCostPerKm && periodReferenceFuelPrice !== null
                    ? `pelo bordo (${brl(periodReferenceFuelPrice)}/L)`
                    : boardKmPerLiter !== null
                      ? "sem abastecimentos no período"
                      : "informe km/L ou 2 tanques"}
              </small>
            </article>

            <article className="kpi">
              <span>Preço médio / L</span>
              <strong>
                {fuelMetrics.averagePricePerLiter !== null ? (
                  <CountUpValue
                    value={fuelMetrics.averagePricePerLiter}
                    format={brl}
                  />
                ) : (
                  "—"
                )}
              </strong>
              <small>
                {fuelMetrics.lastFuel
                  ? `último: ${brl(fuelMetrics.lastFuel.pricePerLiter)}`
                  : "sem abastecimentos no período"}
              </small>
            </article>
          </div>
          </div>

          <article className="panel car-insurance-card">
            <div className="car-insurance-head">
              <div>
                <span className="eyebrow">SEGURO DO VEÍCULO</span>
                {insuranceSummary.latest ? (
                  <div className="car-insurance-title-row">
                    <strong>
                      {insuranceSummary.latest.provider ||
                        insuranceSummary.latest.title}
                    </strong>
                    <span
                      className={`status-pill ${
                        insuranceSummary.status === "expired"
                          ? "flag-vermelha1"
                          : insuranceSummary.status === "soon"
                            ? "status-open"
                            : "status-paid"
                      }`}
                    >
                      {insuranceSummary.status === "expired"
                        ? `Vencido há ${Math.abs(insuranceSummary.daysRemaining ?? 0)} d`
                        : insuranceSummary.status === "soon"
                          ? insuranceSummary.daysRemaining === 0
                            ? "Vence hoje"
                            : `Renova em ${insuranceSummary.daysRemaining} d`
                          : insuranceSummary.status === "active"
                            ? `Vigente · ${insuranceSummary.daysRemaining} d`
                            : "Registrado"}
                    </span>
                  </div>
                ) : (
                  <strong className="car-insurance-empty-title">
                    Nenhum seguro cadastrado
                  </strong>
                )}
              </div>
              <button
                type="button"
                className="condo-paid-quick-btn"
                onClick={() => onStartAdd("insurance")}
              >
                {insuranceSummary.latest ? "Renovar / Novo" : "+ Cadastrar seguro"}
              </button>
            </div>

            {insuranceSummary.latest ? (
              <>
                {insuranceSummary.progressPercent !== null && (
                  <div className="car-insurance-progress">
                    <div className="car-insurance-progress-head">
                      <span>Progresso da vigência</span>
                      <small>
                        {insuranceSummary.status === "expired"
                          ? `Encerrada há ${Math.abs(insuranceSummary.daysRemaining ?? 0)} dias`
                          : `${insuranceSummary.progressPercent}% decorrido · faltam ${insuranceSummary.daysRemaining} dias`}
                      </small>
                    </div>
                    <div className="progress-track">
                      <div
                        className={`progress-fill car-insurance-bar-${insuranceSummary.status}`}
                        style={{
                          width: `${Math.max(3, insuranceSummary.progressPercent)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="car-insurance-grid">
                  <div>
                    <span>Valor anual</span>
                    <b>{brl(insuranceSummary.latest.cost)}</b>
                    <small>
                      {insuranceSummary.latest.mode
                        ? formatPaymentDetail(
                            insuranceSummary.latest.mode,
                            insuranceSummary.latest.installments,
                            insuranceSummary.latest.cost,
                          )
                        : insuranceSummary.monthlyEquivalent
                          ? `equiv. ${brl(insuranceSummary.monthlyEquivalent)}/mês`
                          : "—"}
                    </small>
                  </div>
                  <div>
                    <span>Vigência</span>
                    <b>
                      {brDate(insuranceSummary.latest.date)}
                      {insuranceSummary.latest.nextDueDate
                        ? ` → ${brDate(insuranceSummary.latest.nextDueDate)}`
                        : ""}
                    </b>
                    <small>{insuranceSummary.latest.title}</small>
                  </div>
                  {(insuranceSummary.latest.policyNumber ||
                    insuranceSummary.latest.deductible) && (
                    <div>
                      <span>Apólice / Franquia</span>
                      <b>{insuranceSummary.latest.policyNumber || "—"}</b>
                      <small>
                        {insuranceSummary.latest.deductible
                          ? `Franquia ${brl(insuranceSummary.latest.deductible)}`
                          : "Sem franquia informada"}
                      </small>
                    </div>
                  )}
                </div>

                {insuranceSummary.history.length > 0 && (
                  <div className="car-insurance-history">
                    <button
                      type="button"
                      className="car-insurance-history-toggle"
                      aria-expanded={showInsuranceHistory}
                      onClick={() => setShowInsuranceHistory((v) => !v)}
                    >
                      <span>
                        Histórico de apólices anteriores (
                        {insuranceSummary.history.length})
                      </span>
                      <span>{showInsuranceHistory ? "▴" : "▾"}</span>
                    </button>
                    {showInsuranceHistory && (
                      <div className="car-insurance-history-list">
                        {insuranceSummary.history.map((pol, idx) => (
                          <div
                            className="car-insurance-history-item"
                            key={pol.id ?? `${pol.date}-${idx}`}
                          >
                            <div>
                              <strong>{pol.provider || pol.title}</strong>
                              <small>
                                {brDate(pol.date)}
                                {pol.nextDueDate
                                  ? ` → ${brDate(pol.nextDueDate)}`
                                  : ""}
                                {pol.policyNumber
                                  ? ` · Apólice ${pol.policyNumber}`
                                  : ""}
                              </small>
                            </div>
                            <b>{brl(pol.cost)}</b>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className="car-insurance-empty-copy">
                Cadastre seguradora, vigência, valor e parcelamento para acompanhar a renovação e o custo mensal na Visão Geral.
              </p>
            )}
          </article>

          {fuelMetrics.ethanolVsGasoline && (
            <article className="savings-card">
              <div className="savings-head">
                <div>
                  <span className="eyebrow">ETANOL VS. GASOLINA</span>
                  <strong>
                    {fuelMetrics.ethanolVsGasoline.recommended === "etanol"
                      ? "Etanol está compensando mais"
                      : fuelMetrics.ethanolVsGasoline.recommended === "gasolina"
                        ? "Gasolina está compensando mais"
                        : "Praticamente empatados"}
                  </strong>
                </div>
                <span className="savings-badge savings-badge-saved">
                  {Math.round(fuelMetrics.ethanolVsGasoline.priceRatio * 100)}%
                </span>
              </div>
              <div className="savings-compare">
                <div>
                  <span>Última Gasolina</span>
                  <b>{brl(fuelMetrics.ethanolVsGasoline.gasolinePrice)}/L</b>
                  <small>
                    {fuelMetrics.ethanolVsGasoline.gasolineKmPerLiter !== null
                      ? `${fmtDecimal(fuelMetrics.ethanolVsGasoline.gasolineKmPerLiter, 1)} km/L real`
                      : "referência"}
                  </small>
                </div>
                <div>
                  <span>Último Etanol</span>
                  <b>{brl(fuelMetrics.ethanolVsGasoline.ethanolPrice)}/L</b>
                  <small>
                    {fuelMetrics.ethanolVsGasoline.ethanolKmPerLiter !== null
                      ? `${fmtDecimal(fuelMetrics.ethanolVsGasoline.ethanolKmPerLiter, 1)} km/L real`
                      : `limite padrão: ${Math.round(fuelMetrics.ethanolVsGasoline.thresholdRatio * 100)}%`}
                  </small>
                </div>
              </div>
              <small>
                {fuelMetrics.ethanolVsGasoline.basedOnRealEfficiency
                  ? `Calculado com o rendimento real do seu carro (limite de ${Math.round(fuelMetrics.ethanolVsGasoline.thresholdRatio * 100)}%).`
                  : "Comparado pela regra clássica dos 70% até haver trechos medidos em ambos os combustíveis."}
              </small>
            </article>
          )}

          {fuels.length > 0 && (
            <TrendLineChart
              title={
                chartMode === "kml"
                  ? "Rendimento por tanque (km/L)"
                  : chartMode === "costkm"
                    ? "Evolução do custo por km (R$/km)"
                    : "Histórico do preço por litro (R$/L)"
              }
              subtitle={
                lastVsAvgHint
                  ? `${period} · ${lastVsAvgHint}`
                  : `${period} · Toque nos pontos para detalhes`
              }
              points={chartPoints}
              averageValue={
                chartPoints.length > 0
                  ? chartPoints.reduce((sum, point) => sum + point.value, 0) / chartPoints.length
                  : null
              }
              formatValue={(v) =>
                chartMode === "kml"
                  ? `${fmtDecimal(v, 1)} km/L`
                  : chartMode === "costkm"
                    ? `${brl(v)}/km`
                    : `${brl(v)}/L`
              }
              gradientId="carChartGrad"
              emptyText={
                chartMode === "price"
                  ? "Sem abastecimentos neste período."
                  : "Registre ao menos 2 abastecimentos de tanque cheio com odômetro para acompanhar esta curva."
              }
              headerExtra={
                <Chips
                  values={["kml", "price", "costkm"]}
                  value={chartMode}
                  onChange={(v) => setChartMode(v as "kml" | "price" | "costkm")}
                  labels={{ kml: "km/L", price: "R$/L", costkm: "R$/km" }}
                />
              }
            />
          )}

          {maintMetrics.byCategory.length > 0 && (
            <article className="stats-card">
              <div className="stats-head">
                <div>
                  <h2>Despesas do veículo por categoria ({period})</h2>
                  <p className="energy-breakdown-sub">
                    Toque em uma categoria para ver os lançamentos
                  </p>
                </div>
              </div>
              <div className="breakdown-list">
                {maintMetrics.byCategory.map((item) => {
                  const isOpen = expandedCategory === item.category;
                  const prevCatCost =
                    periodComparison?.previousByCategory[item.category];
                  const catDeltaPct =
                    prevCatCost && prevCatCost > 0
                      ? ((item.totalCost - prevCatCost) / prevCatCost) * 100
                      : null;
                  const catEntries = isOpen
                    ? Array.from(
                        filteredMaintenanceSlices
                          .filter((m) => m.category === item.category)
                          .reduce(
                            (map, slice) => {
                              const prev = map.get(slice.sourceKey);
                              if (!prev) {
                                map.set(slice.sourceKey, {
                                  key: slice.sourceKey,
                                  title: slice.title,
                                  provider: slice.provider,
                                  mode: slice.mode,
                                  installments: slice.installments,
                                  latestDate: slice.date,
                                  periodCost: slice.cost,
                                  originalCost: slice.originalCost,
                                  installmentCount: slice.installmentCount,
                                  sliceIndices: [slice.installmentIndex],
                                });
                              } else {
                                prev.periodCost += slice.cost;
                                if (slice.date > prev.latestDate) {
                                  prev.latestDate = slice.date;
                                }
                                prev.sliceIndices.push(slice.installmentIndex);
                              }
                              return map;
                            },
                            new Map<
                              string,
                              {
                                key: string;
                                title: string;
                                provider: string;
                                mode: string;
                                installments?: number;
                                latestDate: string;
                                periodCost: number;
                                originalCost: number;
                                installmentCount: number;
                                sliceIndices: number[];
                              }
                            >(),
                          )
                          .values(),
                      ).sort((a, b) => b.latestDate.localeCompare(a.latestDate))
                    : [];

                  return (
                    <div
                      className={`breakdown-row car-cat-group${isOpen ? " is-open" : ""}`}
                      key={item.category}
                    >
                      <button
                        type="button"
                        className="car-cat-btn"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setExpandedCategory(isOpen ? null : item.category)
                        }
                      >
                        <div className="breakdown-row-head">
                          <span className="car-cat-label">
                            {MAINTENANCE_CATEGORY_LABELS[item.category]} (
                            {item.count})
                            {catDeltaPct !== null && (
                              <em
                                className={
                                  catDeltaPct > 0
                                    ? " car-delta-up"
                                    : " car-delta-down"
                                }
                              >
                                {catDeltaPct >= 0 ? " ↑+" : " ↓"}
                                {fmtDecimal(Math.abs(catDeltaPct), 0)}%
                              </em>
                            )}
                          </span>
                          <b>
                            {brl(item.totalCost)}{" "}
                            <small>{Math.round(item.percent)}%</small>
                            <span className="car-cat-chev" aria-hidden="true">
                              {isOpen ? "▴" : "▾"}
                            </span>
                          </b>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{ width: `${Math.max(4, item.percent)}%` }}
                          />
                        </div>
                      </button>

                      {isOpen && catEntries.length > 0 && (
                        <div className="car-cat-entries">
                          {catEntries.map((entry) => {
                            const isInst = entry.installmentCount > 1;
                            const instSummary = isInst
                              ? entry.sliceIndices.length === 1
                                ? `Parcela ${entry.sliceIndices[0]}/${entry.installmentCount} de ${brl(entry.originalCost)}`
                                : `${entry.sliceIndices.length}/${entry.installmentCount} parcelas no período (total ${brl(entry.originalCost)})`
                              : "";
                            return (
                              <div
                                className="car-cat-entry-row"
                                key={entry.key}
                              >
                                <div>
                                  <strong>{entry.title}</strong>
                                  <small>
                                    {brDate(entry.latestDate)}
                                    {entry.provider ? ` · ${entry.provider}` : ""}
                                    {instSummary
                                      ? ` · ${instSummary}`
                                      : entry.mode
                                        ? ` · ${formatPaymentLabel(entry.mode, entry.installments)}`
                                        : ""}
                                  </small>
                                </div>
                                <b>{brl(entry.periodCost)}</b>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </article>
          )}
        </>
      )}
    </section>
  );
}

export function CarAdd({
  initialMode,
  fuels,
  maintenances,
  profile,
  refresh,
  notify,
}: {
  initialMode: CarAddMode;
  fuels: CarFuelEntry[];
  maintenances: CarMaintenanceEntry[];
  profile: CarProfile;
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const [mode, setMode] = useState<CarAddMode>(initialMode);
  const currentOdometer = useMemo(
    () => computeCurrentOdometer(fuels, maintenances),
    [fuels, maintenances],
  );

  return (
    <section>
      <h1>Registrar no carro</h1>
      <p>Escolha entre abastecimento ou manutenção / despesa do veículo</p>

      <div className="car-mode-switch">
        <Chips
          values={["fuel", "maintenance", "insurance"]}
          value={mode}
          onChange={(v) => setMode(v as CarAddMode)}
          labels={{
            fuel: "Abastecimento",
            maintenance: "Manutenção",
            insurance: "Seguro",
          }}
        />
      </div>

      {mode === "fuel" ? (
        <CarFuelForm
          fuels={fuels}
          profile={profile}
          currentOdometer={currentOdometer}
          refresh={refresh}
          notify={notify}
        />
      ) : mode === "insurance" ? (
        <CarInsuranceForm
          maintenances={maintenances}
          refresh={refresh}
          notify={notify}
        />
      ) : (
        <CarMaintenanceForm
          maintenances={maintenances}
          currentOdometer={currentOdometer}
          refresh={refresh}
          notify={notify}
        />
      )}
    </section>
  );
}

function parsePositiveDecimal(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function fmtInputDecimal(n: number, digits = 2): string {
  return n.toFixed(digits).replace(".", ",");
}

type PumpField = "gross" | "price" | "liters";

function useFuelPricingFields(initial?: {
  grossTotal?: number;
  pumpPrice?: number;
  liters?: number;
  discount?: number;
  paidTotal?: number;
}) {
  const [grossTotal, setGrossTotal] = useState(
    initial?.grossTotal && initial.grossTotal > 0
      ? fmtInputDecimal(initial.grossTotal, 2)
      : "",
  );
  const [pumpPrice, setPumpPrice] = useState(
    initial?.pumpPrice && initial.pumpPrice > 0
      ? fmtInputDecimal(initial.pumpPrice, 3)
      : "",
  );
  const [liters, setLiters] = useState(
    initial?.liters && initial.liters > 0
      ? fmtInputDecimal(initial.liters, 2)
      : "",
  );
  const [discount, setDiscount] = useState(
    initial?.discount && initial.discount > 0
      ? fmtInputDecimal(initial.discount, 2)
      : "",
  );
  const [paidTotal, setPaidTotal] = useState(
    initial?.discount && initial.discount > 0 && initial?.paidTotal
      ? fmtInputDecimal(initial.paidTotal, 2)
      : "",
  );

  const pumpOrderRef = useRef<PumpField[]>(
    initial?.grossTotal && initial?.liters ? ["gross", "liters"] : [],
  );
  const discountAnchorRef = useRef<"discount" | "paid">("discount");

  const recordPumpEdit = (field: PumpField) => {
    pumpOrderRef.current = [
      field,
      ...pumpOrderRef.current.filter((f) => f !== field),
    ].slice(0, 2);
  };

  const syncDiscountWithGross = (
    newGross: number | null,
    curDiscount: string,
    curPaid: string,
  ) => {
    if (!newGross || newGross <= 0) return;
    if (discountAnchorRef.current === "discount") {
      const d = parsePositiveDecimal(curDiscount);
      if (d !== null && d < newGross) {
        setPaidTotal(fmtInputDecimal(newGross - d, 2));
      } else if (d === null) {
        setPaidTotal("");
      }
    } else {
      const pt = parsePositiveDecimal(curPaid);
      if (pt !== null && pt < newGross) {
        setDiscount(fmtInputDecimal(newGross - pt, 2));
      } else if (pt !== null) {
        setDiscount("");
      }
    }
  };

  const handleGrossChange = (val: string) => {
    setGrossTotal(val);
    recordPumpEdit("gross");
    const g = parsePositiveDecimal(val);
    const p = parsePositiveDecimal(pumpPrice);
    const l = parsePositiveDecimal(liters);
    const other = pumpOrderRef.current[1];

    if (g !== null) {
      if ((other === "liters" || (p === null && l !== null)) && l !== null) {
        setPumpPrice(fmtInputDecimal(g / l, 3));
      } else if (p !== null) {
        setLiters(fmtInputDecimal(g / p, 2));
      }
    }
    syncDiscountWithGross(g, discount, paidTotal);
  };

  const handlePumpPriceChange = (val: string) => {
    setPumpPrice(val);
    recordPumpEdit("price");
    const p = parsePositiveDecimal(val);
    const g = parsePositiveDecimal(grossTotal);
    const l = parsePositiveDecimal(liters);
    const other = pumpOrderRef.current[1];

    if (p !== null) {
      if ((other === "liters" || (g === null && l !== null)) && l !== null) {
        const newG = p * l;
        setGrossTotal(fmtInputDecimal(newG, 2));
        syncDiscountWithGross(newG, discount, paidTotal);
      } else if (g !== null) {
        setLiters(fmtInputDecimal(g / p, 2));
      }
    }
  };

  const handleLitersChange = (val: string) => {
    setLiters(val);
    recordPumpEdit("liters");
    const l = parsePositiveDecimal(val);
    const g = parsePositiveDecimal(grossTotal);
    const p = parsePositiveDecimal(pumpPrice);
    const other = pumpOrderRef.current[1];

    if (l !== null) {
      if ((other === "gross" || (p === null && g !== null)) && g !== null) {
        setPumpPrice(fmtInputDecimal(g / l, 3));
      } else if (p !== null) {
        const newG = l * p;
        setGrossTotal(fmtInputDecimal(newG, 2));
        syncDiscountWithGross(newG, discount, paidTotal);
      }
    }
  };

  const handleDiscountChange = (val: string) => {
    setDiscount(val);
    discountAnchorRef.current = "discount";
    const d = parsePositiveDecimal(val);
    const g = parsePositiveDecimal(grossTotal);
    const pt = parsePositiveDecimal(paidTotal);
    const p = parsePositiveDecimal(pumpPrice);

    if (!val.trim()) {
      setPaidTotal("");
      return;
    }
    if (d !== null && g !== null) {
      if (d < g) {
        setPaidTotal(fmtInputDecimal(g - d, 2));
      } else {
        setPaidTotal("");
      }
    } else if (d !== null && g === null && pt !== null) {
      const newG = pt + d;
      setGrossTotal(fmtInputDecimal(newG, 2));
      if (p !== null) {
        setLiters(fmtInputDecimal(newG / p, 2));
      }
    }
  };

  const handlePaidTotalChange = (val: string) => {
    setPaidTotal(val);
    discountAnchorRef.current = "paid";
    const pt = parsePositiveDecimal(val);
    const g = parsePositiveDecimal(grossTotal);
    const d = parsePositiveDecimal(discount);
    const p = parsePositiveDecimal(pumpPrice);

    if (!val.trim()) {
      setDiscount("");
      return;
    }
    if (pt !== null && g !== null) {
      const diff = g - pt;
      setDiscount(diff > 0.004 ? fmtInputDecimal(diff, 2) : "");
    } else if (pt !== null && g === null && d !== null) {
      const newG = pt + d;
      setGrossTotal(fmtInputDecimal(newG, 2));
      if (p !== null) {
        setLiters(fmtInputDecimal(newG / p, 2));
      }
    }
  };

  const reset = () => {
    setGrossTotal("");
    setPumpPrice("");
    setLiters("");
    setDiscount("");
    setPaidTotal("");
    pumpOrderRef.current = [];
    discountAnchorRef.current = "discount";
  };

  const pricing = useMemo(
    () =>
      computeFuelPricing({
        grossTotal: parsePositiveDecimal(grossTotal),
        pumpPricePerLiter: parsePositiveDecimal(pumpPrice),
        liters: parsePositiveDecimal(liters),
        discount: parsePositiveDecimal(discount),
        paidTotal: parsePositiveDecimal(paidTotal),
      }),
    [grossTotal, pumpPrice, liters, discount, paidTotal],
  );

  const discountError =
    (parsePositiveDecimal(discount) !== null &&
      pricing.grossTotal > 0 &&
      (parsePositiveDecimal(discount) ?? 0) >= pricing.grossTotal) ||
    (parsePositiveDecimal(paidTotal) !== null &&
      pricing.grossTotal > 0 &&
      (parsePositiveDecimal(paidTotal) ?? 0) > pricing.grossTotal);

  return {
    grossTotal,
    pumpPrice,
    liters,
    discount,
    paidTotal,
    pricing,
    discountError,
    handleGrossChange,
    handlePumpPriceChange,
    handleLitersChange,
    handleDiscountChange,
    handlePaidTotalChange,
    reset,
  };
}

function CarFuelForm({
  fuels,
  profile,
  currentOdometer,
  refresh,
  notify,
}: {
  fuels: CarFuelEntry[];
  profile: CarProfile;
  currentOdometer: number | null;
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const sorted = useMemo(() => sanitizeAndSortCarFuels(fuels), [fuels]);
  const recentStations = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const f of [...sorted].reverse()) {
      const s = f.station.trim();
      if (s && !seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        list.push(s);
      }
      if (list.length >= 5) break;
    }
    return list;
  }, [sorted]);

  const [date, setDate] = useState(getTodayIso());
  const [odometer, setOdometer] = useState("");
  const [fuelType, setFuelType] = useState<FuelType>(profile.defaultFuel);
  const {
    grossTotal,
    pumpPrice,
    liters,
    discount,
    paidTotal,
    pricing,
    discountError,
    handleGrossChange,
    handlePumpPriceChange,
    handleLitersChange,
    handleDiscountChange,
    handlePaidTotalChange,
    reset: resetPricing,
  } = useFuelPricingFields();
  const [fullTank, setFullTank] = useState(true);
  const [station, setStation] = useState(recentStations[0] ?? "");
  const [payMode, setPayMode] = useState(MODES[0]);
  const [installments, setInstallments] = useState<number | undefined>(
    undefined,
  );
  const [notes, setNotes] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIsoDate(date)) {
      return notify("Data inválida.", true);
    }
    if (discountError) {
      return notify(
        "O desconto deve ser menor que o valor na bomba.",
        true,
      );
    }
    if (!pricing.valid) {
      return notify(
        "Informe pelo menos dois campos entre valor na bomba, R$/L e litros.",
        true,
      );
    }

    const parsedOdo = odometer.trim()
      ? Math.round(Number(odometer.replace(/\D/g, "")))
      : 0;

    await db.put("carFuels", {
      date,
      odometer: Number.isFinite(parsedOdo) && parsedOdo > 0 ? parsedOdo : 0,
      fuelType,
      liters: Number(pricing.liters.toFixed(3)),
      pricePerLiter: Number(pricing.effectivePricePerLiter.toFixed(3)),
      totalPrice: Number(pricing.paidTotal.toFixed(2)),
      ...(pricing.discount > 0
        ? { discount: Number(pricing.discount.toFixed(2)) }
        : {}),
      fullTank,
      station: station.trim(),
      mode: payMode,
      ...(normalizeInstallments(payMode, installments) !== undefined
        ? { installments: normalizeInstallments(payMode, installments) }
        : {}),
      notes: notes.trim() || undefined,
    } satisfies CarFuelEntry);

    resetPricing();
    setOdometer("");
    setInstallments(undefined);
    setNotes("");
    await refresh();
    notify("Abastecimento registrado.");
  };

  const unitLabel = FUEL_UNIT_LABELS[fuelType];

  return (
    <form className="panel form" onSubmit={submit}>
      <div className="form-row-2">
        <label>
          Data
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>
        <label>
          Odômetro (km)
          <input
            type="text"
            inputMode="numeric"
            placeholder={
              currentOdometer ? `Último: ${fmtInt(currentOdometer)}` : "Ex.: 48520"
            }
            value={odometer}
            onChange={(e) => setOdometer(e.target.value)}
          />
        </label>
      </div>

      <fieldset>
        <legend>Combustível</legend>
        <Chips
          variant="grid"
          values={FUEL_TYPES}
          value={fuelType}
          onChange={(v) => setFuelType(v as FuelType)}
          labels={FUEL_TYPE_LABELS}
        />
      </fieldset>

      <div className="form-row-3">
        <label>
          Valor na bomba (R$)
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ex.: 150,00"
            value={grossTotal}
            onChange={(e) => handleGrossChange(e.target.value)}
          />
        </label>
        <label>
          Preço / {unitLabel} (bomba)
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ex.: 6,47"
            value={pumpPrice}
            onChange={(e) => handlePumpPriceChange(e.target.value)}
          />
        </label>
        <label>
          Qtd ({unitLabel})
          <input
            type="text"
            inputMode="decimal"
            placeholder="Auto"
            value={liters}
            onChange={(e) => handleLitersChange(e.target.value)}
          />
        </label>
      </div>

      <div className="fuel-discount-box">
        <div className="form-row-2">
          <label>
            Desconto app / cupom (R$)
            <input
              type="text"
              inputMode="decimal"
              placeholder="Opcional · Ex.: 6,96"
              value={discount}
              onChange={(e) => handleDiscountChange(e.target.value)}
            />
          </label>
          <label>
            Total pago (R$)
            <input
              type="text"
              inputMode="decimal"
              placeholder={
                pricing.grossTotal > 0
                  ? fmtInputDecimal(pricing.grossTotal, 2)
                  : "Auto"
              }
              value={paidTotal}
              onChange={(e) => handlePaidTotalChange(e.target.value)}
            />
          </label>
        </div>

        {discountError ? (
          <small className="field-hint text-danger">
            O desconto precisa ser menor que o valor na bomba.
          </small>
        ) : pricing.discount > 0 && pricing.valid ? (
          <div className="fuel-discount-summary" role="status">
            <div>
              <span>Total pago</span>
              <strong>{brl(pricing.paidTotal)}</strong>
            </div>
            <div>
              <span>Preço real / {unitLabel}</span>
              <strong>{brl(pricing.effectivePricePerLiter)}</strong>
              <small>
                bomba {brl(pricing.pumpPricePerLiter)}
                {pricing.savingsPerLiter > 0
                  ? ` (-${brl(pricing.savingsPerLiter)}/${unitLabel})`
                  : ""}
              </small>
            </div>
            <div>
              <span>Economia</span>
              <strong className="text-good">-{brl(pricing.discount)}</strong>
              <small>-{fmtDecimal(pricing.discountPercent, 1)}%</small>
            </div>
          </div>
        ) : (
          <small className="field-hint">
            Preencha quaisquer 2 campos da bomba que o 3º é calculado automaticamente. Se houve desconto (Shell Box, Abastece Aí etc.), informe o desconto ou o total pago.
          </small>
        )}
      </div>

      <fieldset>
        <legend>Encheu o tanque?</legend>
        <Chips
          variant="grid"
          values={["full", "partial"]}
          value={fullTank ? "full" : "partial"}
          onChange={(v) => setFullTank(v === "full")}
          labels={{ full: "Sim (tanque cheio)", partial: "Abast. parcial" }}
        />
        <small className="field-hint">
          O consumo (km/L) é calculado automaticamente entre abastecimentos de
          tanque cheio.
        </small>
      </fieldset>

      <label>
        Posto (opcional)
        <input
          placeholder="Ex.: Posto Ipiranga Centro"
          value={station}
          onChange={(e) => setStation(e.target.value)}
        />
      </label>

      {recentStations.length > 0 && (
        <div className="quick-vendors" aria-label="Postos recentes">
          <span>Postos recentes:</span>
          <div className="quick-vendor-chips">
            {recentStations.map((s) => (
              <button
                key={s}
                type="button"
                className={
                  station.trim().toLowerCase() === s.toLowerCase()
                    ? "quick-chip active"
                    : "quick-chip"
                }
                onClick={() => setStation(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <PaymentMethodField
        mode={payMode}
        installments={installments}
        onChangeMode={setPayMode}
        onChangeInstallments={setInstallments}
        amount={pricing.paidTotal}
        optional={false}
      />

      <label>
        Observações (opcional)
        <textarea
          rows={2}
          placeholder="Ex.: Viagem em rodovia, ar-condicionado ligado..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <button type="submit" className="primary">
        Salvar abastecimento
      </button>
    </form>
  );
}

function CarInsuranceForm({
  maintenances,
  refresh,
  notify,
}: {
  maintenances: CarMaintenanceEntry[];
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const recentInsurers = useMemo(() => {
    const sorted = sanitizeAndSortCarMaintenances(maintenances).filter(
      (m) => m.category === "seguro",
    );
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of [...sorted].reverse()) {
      const p = m.provider.trim();
      if (p && !seen.has(p.toLowerCase())) {
        seen.add(p.toLowerCase());
        list.push(p);
      }
      if (list.length >= 5) break;
    }
    return list;
  }, [maintenances]);

  const today = getTodayIso();
  const [insurer, setInsurer] = useState(recentInsurers[0] ?? "");
  const [title, setTitle] = useState("Seguro anual");
  const [date, setDate] = useState(today);
  const [renewalDate, setRenewalDate] = useState(addMonthsIso(today, 12));
  const [renewalTouched, setRenewalTouched] = useState(false);
  const [cost, setCost] = useState("");
  const [policyNumber, setPolicyNumber] = useState("");
  const [deductible, setDeductible] = useState("");
  const [payMode, setPayMode] = useState("Cartão de crédito");
  const [installments, setInstallments] = useState<number | undefined>(10);
  const [notes, setNotes] = useState("");

  const handleStartDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (!renewalTouched && isValidIsoDate(nextDate)) {
      setRenewalDate(addMonthsIso(nextDate, 12));
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIsoDate(date)) {
      return notify("Data de início inválida.", true);
    }
    const parsedCost = Number(cost.replace(",", "."));
    if (cost.trim() === "" || !Number.isFinite(parsedCost) || parsedCost <= 0) {
      return notify("Informe um valor válido para o seguro.", true);
    }
    const parsedDeductible = deductible.trim()
      ? Number(deductible.replace(",", "."))
      : null;
    const safeInstallments = normalizeInstallments(payMode, installments);

    await db.put("carMaintenances", {
      date,
      category: "seguro",
      title: title.trim() || "Seguro anual",
      cost: Number(parsedCost.toFixed(2)),
      odometer: null,
      provider: insurer.trim(),
      mode: payMode,
      ...(safeInstallments !== undefined
        ? { installments: safeInstallments }
        : {}),
      nextDueDate:
        renewalDate && isValidIsoDate(renewalDate) ? renewalDate : null,
      nextDueKm: null,
      ...(policyNumber.trim() ? { policyNumber: policyNumber.trim() } : {}),
      ...(parsedDeductible !== null &&
      Number.isFinite(parsedDeductible) &&
      parsedDeductible > 0
        ? { deductible: Number(parsedDeductible.toFixed(2)) }
        : {}),
      notes: notes.trim() || undefined,
    } satisfies CarMaintenanceEntry);

    setCost("");
    setPolicyNumber("");
    setDeductible("");
    setNotes("");
    await refresh();
    notify("Seguro registrado.");
  };

  return (
    <form className="panel form" onSubmit={submit}>
      <label>
        Seguradora
        <input
          list="car-insurer-suggestions"
          placeholder="Ex.: Porto Seguro, Azul, Tokio Marine"
          value={insurer}
          onChange={(e) => setInsurer(e.target.value)}
          required
        />
        <datalist id="car-insurer-suggestions">
          {INSURER_SUGGESTIONS.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>

      {recentInsurers.length > 0 && (
        <div className="quick-vendors" aria-label="Seguradoras recentes">
          <span>Seguradoras recentes:</span>
          <div className="quick-vendor-chips">
            {recentInsurers.map((s) => (
              <button
                key={s}
                type="button"
                className={
                  insurer.trim().toLowerCase() === s.toLowerCase()
                    ? "quick-chip active"
                    : "quick-chip"
                }
                onClick={() => setInsurer(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <label>
        Cobertura / Descrição
        <input
          placeholder="Ex.: Seguro anual compreensivo · Franquia reduzida"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

      <div className="form-row-3">
        <label>
          Início da vigência
          <input
            type="date"
            value={date}
            onChange={(e) => handleStartDateChange(e.target.value)}
            required
          />
        </label>
        <label>
          Renovação (fim)
          <input
            type="date"
            value={renewalDate}
            onChange={(e) => {
              setRenewalDate(e.target.value);
              setRenewalTouched(true);
            }}
          />
        </label>
        <label>
          Valor total (R$)
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ex.: 2400,00"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            required
          />
        </label>
      </div>

      <PaymentMethodField
        mode={payMode}
        installments={installments}
        onChangeMode={setPayMode}
        onChangeInstallments={setInstallments}
        amount={Number(cost.replace(",", "."))}
        optional={false}
      />

      <div className="form-row-2">
        <label>
          Nº da apólice (opcional)
          <input
            placeholder="Ex.: 0531.2026.123456"
            value={policyNumber}
            onChange={(e) => setPolicyNumber(e.target.value)}
          />
        </label>
        <label>
          Franquia (R$, opcional)
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ex.: 1800,00"
            value={deductible}
            onChange={(e) => setDeductible(e.target.value)}
          />
        </label>
      </div>

      <label>
        Observações (opcional)
        <textarea
          rows={2}
          placeholder="Ex.: Carro reserva 15 dias, vidros, assistência 24h, corretor..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <button type="submit" className="primary">
        Salvar seguro
      </button>
    </form>
  );
}

function CarMaintenanceForm({
  maintenances,
  currentOdometer,
  refresh,
  notify,
}: {
  maintenances: CarMaintenanceEntry[];
  currentOdometer: number | null;
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const recentProviders = useMemo(() => {
    const sorted = sanitizeAndSortCarMaintenances(maintenances);
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of [...sorted].reverse()) {
      const p = m.provider.trim();
      if (p && !seen.has(p.toLowerCase())) {
        seen.add(p.toLowerCase());
        list.push(p);
      }
      if (list.length >= 5) break;
    }
    return list;
  }, [maintenances]);

  const [date, setDate] = useState(getTodayIso());
  const [category, setCategory] = useState<MaintenanceCategory>("oleo");
  const [title, setTitle] = useState("");
  const [cost, setCost] = useState("");
  const [odometer, setOdometer] = useState(
    currentOdometer ? String(currentOdometer) : "",
  );
  const [provider, setProvider] = useState("");
  const [payMode, setPayMode] = useState(MODES[0]);
  const [installments, setInstallments] = useState<number | undefined>(
    undefined,
  );
  const [nextDueDate, setNextDueDate] = useState("");
  const [nextDueKm, setNextDueKm] = useState("");
  const [notes, setNotes] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIsoDate(date)) {
      return notify("Data inválida.", true);
    }
    const parsedCost = Number(cost.replace(",", "."));
    if (cost.trim() === "" || !Number.isFinite(parsedCost) || parsedCost < 0) {
      return notify("Informe um valor válido (0 para garantia).", true);
    }
    const parsedOdo = odometer.trim()
      ? Math.round(Number(odometer.replace(/\D/g, "")))
      : null;
    const parsedNextKm = nextDueKm.trim()
      ? Math.round(Number(nextDueKm.replace(/\D/g, "")))
      : null;

    await db.put("carMaintenances", {
      date,
      category,
      title: title.trim() || MAINTENANCE_CATEGORY_LABELS[category],
      cost: Number(parsedCost.toFixed(2)),
      odometer:
        parsedOdo !== null && Number.isFinite(parsedOdo) && parsedOdo > 0
          ? parsedOdo
          : null,
      provider: provider.trim(),
      mode: payMode,
      ...(normalizeInstallments(payMode, installments) !== undefined
        ? { installments: normalizeInstallments(payMode, installments) }
        : {}),
      nextDueDate:
        nextDueDate && isValidIsoDate(nextDueDate) ? nextDueDate : null,
      nextDueKm:
        parsedNextKm !== null &&
        Number.isFinite(parsedNextKm) &&
        parsedNextKm > 0
          ? parsedNextKm
          : null,
      notes: notes.trim() || undefined,
    } satisfies CarMaintenanceEntry);

    setTitle("");
    setCost("");
    setNextDueDate("");
    setNextDueKm("");
    setInstallments(undefined);
    setNotes("");
    await refresh();
    notify("Manutenção registrada.");
  };

  const baseOdoForPreset =
    Number(odometer.replace(/\D/g, "")) || currentOdometer || 0;

  return (
    <form className="panel form" onSubmit={submit}>
      <fieldset>
        <legend>Tipo de manutenção / despesa</legend>
        <Chips
          variant="grid"
          values={MAINTENANCE_CATEGORIES}
          value={category}
          onChange={(v) => setCategory(v as MaintenanceCategory)}
          labels={MAINTENANCE_CATEGORY_LABELS}
        />
      </fieldset>

      <label>
        Descrição do serviço
        <input
          placeholder={`Ex.: ${MAINTENANCE_CATEGORY_LABELS[category]} completo`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

      <div className="form-row-3">
        <label>
          Data
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>
        <label>
          Valor (R$)
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ex.: 380,00"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            required
          />
        </label>
        <label>
          Odômetro (km)
          <input
            type="text"
            inputMode="numeric"
            placeholder={currentOdometer ? fmtInt(currentOdometer) : "Opcional"}
            value={odometer}
            onChange={(e) => setOdometer(e.target.value)}
          />
        </label>
      </div>

      <label>
        Oficina / Concessionária / Seguradora (opcional)
        <input
          placeholder="Ex.: Auto Center Silva"
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
        />
      </label>

      {recentProviders.length > 0 && (
        <div className="quick-vendors" aria-label="Locais recentes">
          <span>Locais recentes:</span>
          <div className="quick-vendor-chips">
            {recentProviders.map((p) => (
              <button
                key={p}
                type="button"
                className={
                  provider.trim().toLowerCase() === p.toLowerCase()
                    ? "quick-chip active"
                    : "quick-chip"
                }
                onClick={() => setProvider(p)}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      <PaymentMethodField
        mode={payMode}
        installments={installments}
        onChangeMode={setPayMode}
        onChangeInstallments={setInstallments}
        amount={Number(cost.replace(",", "."))}
        optional={false}
      />

      <div className="next-due-box">
        <span className="eyebrow">PRÓXIMA REVISÃO / LEMBRETE (OPCIONAL)</span>
        <div className="form-row-2">
          <label>
            Próxima data
            <input
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
            />
          </label>
          <label>
            Próximo km
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 58000"
              value={nextDueKm}
              onChange={(e) => setNextDueKm(e.target.value)}
            />
          </label>
        </div>
        <div className="preset-row">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => setNextDueDate(addMonthsIso(date, 6))}
          >
            +6 meses
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => setNextDueDate(addMonthsIso(date, 12))}
          >
            +1 ano
          </button>
          {baseOdoForPreset > 0 && (
            <>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setNextDueKm(String(baseOdoForPreset + 5000))}
              >
                +5.000 km
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setNextDueKm(String(baseOdoForPreset + 10000))}
              >
                +10.000 km
              </button>
            </>
          )}
        </div>
      </div>

      <label>
        Observações (opcional)
        <textarea
          rows={2}
          placeholder="Ex.: Óleo 5W30 sintético, filtro de óleo e ar..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <button type="submit" className="primary">
        Salvar manutenção
      </button>
    </form>
  );
}

export function CarHistory({
  initialTypeFilter = "all",
  fuels,
  maintenances,
  refresh,
  notify,
  onExportCsv,
  onExportPdf,
}: {
  initialTypeFilter?: CarHistoryFilter;
  fuels: CarFuelEntry[];
  maintenances: CarMaintenanceEntry[];
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
  onExportCsv: (period: PeriodOption) => void;
  onExportPdf: (period: PeriodOption) => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("1 ano");
  const [typeFilter, setTypeFilter] =
    useState<CarHistoryFilter>(initialTypeFilter);
  const [editFuel, setEditFuel] = useState<CarFuelEntry | null>(null);
  const [editMaint, setEditMaint] = useState<CarMaintenanceEntry | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const timeline = useMemo(() => {
    const todayIso = getTodayIso();
    const fList = filterCarItemsByPeriod(
      sanitizeAndSortCarFuels(fuels),
      period,
      todayIso,
    ).map((f) => ({ kind: "fuel" as const, date: f.date, item: f }));
    const mList = filterCarItemsByPeriod(
      sanitizeAndSortCarMaintenances(maintenances),
      period,
      todayIso,
    ).map((m) => ({ kind: "maintenance" as const, date: m.date, item: m }));

    const merged =
      typeFilter === "fuel"
        ? fList
        : typeFilter === "insurance"
          ? mList.filter((m) => TAX_INSURANCE_CATS.has(m.item.category))
          : typeFilter === "maintenance"
            ? mList.filter((m) => !TAX_INSURANCE_CATS.has(m.item.category))
            : [...fList, ...mList];

    return merged.sort((a, b) => b.date.localeCompare(a.date));
  }, [fuels, maintenances, period, typeFilter]);

  const timelineTotal = useMemo(
    () =>
      timeline.reduce(
        (sum, entry) =>
          sum + (entry.kind === "fuel" ? entry.item.totalPrice : entry.item.cost),
        0,
      ),
    [timeline],
  );

  return (
    <section className="history-page">
      <div className="title-row">
        <div>
          <h1>Histórico do Carro</h1>
          <p>
            {timeline.length}{" "}
            {timeline.length === 1 ? "registro exibido" : "registros exibidos"}
            {timeline.length > 0 ? ` · ${brl(timelineTotal)}` : ""}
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
          values={["all", "fuel", "maintenance", "insurance"]}
          value={typeFilter}
          onChange={(v) => {
            setTypeFilter(v as "all" | "fuel" | "maintenance" | "insurance");
            setExpandedKey(null);
          }}
          labels={{
            all: "Todos",
            fuel: "Abastecimentos",
            maintenance: "Manutenções",
            insurance: "Seguro & Taxas",
          }}
        />
      </div>

      {(fuels.length > 0 || maintenances.length > 0) && (
        <div className="report-bar">
          <span>Relatório ({period})</span>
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

      {timeline.length === 0 ? (
        <Empty
          icon={<ControlIcon name="car" size={34} />}
          title="Nenhum registro encontrado."
          text="Ajuste o filtro ou adicione um abastecimento ou manutenção."
        />
      ) : (
        <div className="list">
          {timeline.map((entry, idx) => {
            if (entry.kind === "fuel") {
              const f = entry.item;
              const rowKey = `fuel-${f.id ?? idx}`;
              const isExpanded = expandedKey === rowKey;
              const unit = FUEL_UNIT_LABELS[f.fuelType];
              const hasDiscount = typeof f.discount === "number" && f.discount > 0;
              const grossTotal = hasDiscount ? f.totalPrice + f.discount! : f.totalPrice;
              const pumpPrice = f.liters > 0 ? grossTotal / f.liters : f.pricePerLiter;

              return (
                <article
                  className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                  key={rowKey}
                >
                  <div className="energy-row-header">
                    <div className="row-main">
                      <div className="row-title-line">
                        <strong className="carbon-vendor-title">
                          <ControlIcon name="car_fuel" size={15} />
                          {FUEL_TYPE_LABELS[f.fuelType]}
                        </strong>
                        <span className="status-pill">
                          {f.fullTank ? "Tanque cheio" : "Parcial"}
                        </span>
                        {hasDiscount && (
                          <span className="status-pill status-paid">
                            Desc. {brl(f.discount!)}
                          </span>
                        )}
                      </div>
                      <span>
                        {brDate(f.date)}
                        {` · ${fmtDecimal(f.liters, 2)} ${unit} × ${brl(f.pricePerLiter)}`}
                        {f.station ? ` · ${f.station}` : ""}
                        {f.mode
                          ? ` · ${formatPaymentLabel(f.mode, f.installments)}`
                          : ""}
                      </span>
                    </div>
                    <div className="row-right">
                      <b>{brl(f.totalPrice)}</b>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            setExpandedKey(isExpanded ? null : rowKey)
                          }
                          title={
                            isExpanded ? "Ocultar detalhes" : "Ver detalhes"
                          }
                          aria-expanded={isExpanded}
                          aria-label={`Detalhes do abastecimento ${brDate(f.date)}`}
                        >
                          {isExpanded ? "▴" : "▾"}
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => setEditFuel(f)}
                          title="Editar abastecimento"
                          aria-label="Editar abastecimento"
                        >
                          ✎
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="energy-row-detail">
                      <div className="energy-detail-meta">
                        <span>
                          Data: <b>{brDate(f.date)}</b>
                        </span>
                        {f.odometer > 0 && (
                          <span>
                            Odômetro: <b>{fmtInt(f.odometer)} km</b>
                          </span>
                        )}
                        {f.station && (
                          <span>
                            Posto: <b>{f.station}</b>
                          </span>
                        )}
                        {f.mode && (
                          <span>
                            Pagamento:{" "}
                            <b>
                              {formatPaymentDetail(
                                f.mode,
                                f.installments,
                                f.totalPrice,
                              )}
                            </b>
                          </span>
                        )}
                      </div>

                      <div className="energy-detail-breakdown">
                        {hasDiscount && (
                          <>
                            <div className="energy-detail-line">
                              <span>Valor na bomba</span>
                              <b>{brl(grossTotal)}</b>
                            </div>
                            <div className="energy-detail-line">
                              <span>Desconto app / cupom</span>
                              <b className="text-good">-{brl(f.discount!)}</b>
                            </div>
                          </>
                        )}
                        <div className="energy-detail-line">
                          <span>Total pago</span>
                          <b>{brl(f.totalPrice)}</b>
                        </div>
                        <div className="energy-detail-line">
                          <span>Quantidade</span>
                          <b>
                            {fmtDecimal(f.liters, 2)} {unit}
                          </b>
                        </div>
                        <div className="energy-detail-line">
                          <span>
                            {hasDiscount
                              ? `Preço real / ${unit}`
                              : `Preço / ${unit}`}
                          </span>
                          <b>
                            {brl(f.pricePerLiter)}
                            {hasDiscount && (
                              <small> (bomba {brl(pumpPrice)})</small>
                            )}
                          </b>
                        </div>
                        {f.notes && (
                          <div className="energy-detail-line">
                            <span>Observações</span>
                            <b>{f.notes}</b>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            }

            const m = entry.item;
            const rowKey = `maint-${m.id ?? idx}`;
            const isExpanded = expandedKey === rowKey;
            return (
              <article
                className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                key={rowKey}
              >
                <div className="energy-row-header">
                  <div className="row-main">
                    <div className="row-title-line">
                      <strong className="carbon-vendor-title">
                        <ControlIcon name="car_maintenance" size={15} />
                        {m.title}
                      </strong>
                      <span className="status-pill">
                        {MAINTENANCE_CATEGORY_LABELS[m.category]}
                      </span>
                    </div>
                    <span>
                      {brDate(m.date)}
                      {m.odometer ? ` · ${fmtInt(m.odometer)} km` : ""}
                      {m.provider ? ` · ${m.provider}` : ""}
                      {m.mode
                        ? ` · ${formatPaymentLabel(m.mode, m.installments)}`
                        : ""}
                    </span>
                  </div>
                  <div className="row-right">
                    <b>{brl(m.cost)}</b>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          setExpandedKey(isExpanded ? null : rowKey)
                        }
                        title={
                          isExpanded ? "Ocultar detalhes" : "Ver detalhes"
                        }
                        aria-expanded={isExpanded}
                        aria-label={`Detalhes de ${m.title}`}
                      >
                        {isExpanded ? "▴" : "▾"}
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => setEditMaint(m)}
                        title="Editar manutenção"
                        aria-label="Editar manutenção"
                      >
                        ✎
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="energy-row-detail">
                    <div className="energy-detail-meta">
                      <span>
                        Data: <b>{brDate(m.date)}</b>
                      </span>
                      <span>
                        Categoria:{" "}
                        <b>{MAINTENANCE_CATEGORY_LABELS[m.category]}</b>
                      </span>
                      {m.odometer ? (
                        <span>
                          Odômetro: <b>{fmtInt(m.odometer)} km</b>
                        </span>
                      ) : null}
                      {m.provider && (
                        <span>
                          Local: <b>{m.provider}</b>
                        </span>
                      )}
                      {m.mode && (
                        <span>
                          Pagamento:{" "}
                          <b>
                            {formatPaymentDetail(
                              m.mode,
                              m.installments,
                              m.cost,
                            )}
                          </b>
                        </span>
                      )}
                    </div>

                    <div className="energy-detail-breakdown">
                      <div className="energy-detail-line">
                        <span>Valor</span>
                        <b>{brl(m.cost)}</b>
                      </div>
                      {m.policyNumber && (
                        <div className="energy-detail-line">
                          <span>Apólice</span>
                          <b>{m.policyNumber}</b>
                        </div>
                      )}
                      {typeof m.deductible === "number" && m.deductible > 0 && (
                        <div className="energy-detail-line">
                          <span>Franquia</span>
                          <b>{brl(m.deductible)}</b>
                        </div>
                      )}
                      {(m.nextDueDate || m.nextDueKm) && (
                        <div className="energy-detail-line">
                          <span>
                            {m.category === "seguro"
                              ? "Renovação"
                              : "Próxima revisão"}
                          </span>
                          <b>
                            {[
                              m.nextDueDate ? brDate(m.nextDueDate) : null,
                              m.nextDueKm ? `${fmtInt(m.nextDueKm)} km` : null,
                            ]
                              .filter(Boolean)
                              .join(" ou ")}
                          </b>
                        </div>
                      )}
                      {m.notes && (
                        <div className="energy-detail-line">
                          <span>Observações</span>
                          <b>{m.notes}</b>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {editFuel && (
        <EditFuelModal
          fuel={editFuel}
          close={() => setEditFuel(null)}
          notify={notify}
          done={async (msg) => {
            await refresh();
            setEditFuel(null);
            notify(msg);
          }}
        />
      )}

      {editMaint && (
        <EditMaintenanceModal
          item={editMaint}
          close={() => setEditMaint(null)}
          notify={notify}
          done={async (msg) => {
            await refresh();
            setEditMaint(null);
            notify(msg);
          }}
        />
      )}
    </section>
  );
}

function EditFuelModal({
  fuel,
  close,
  notify,
  done,
}: {
  fuel: CarFuelEntry;
  close: () => void;
  notify: (s: string, e?: boolean) => void;
  done: (msg: string) => void;
}) {
  const initialDiscount =
    typeof fuel.discount === "number" && fuel.discount > 0 ? fuel.discount : 0;
  const initialGross = fuel.totalPrice + initialDiscount;
  const initialPumpPrice =
    fuel.liters > 0 ? initialGross / fuel.liters : fuel.pricePerLiter;

  const [date, setDate] = useState(fuel.date);
  const [odometer, setOdometer] = useState(
    fuel.odometer ? String(fuel.odometer) : "",
  );
  const [fuelType, setFuelType] = useState<FuelType>(fuel.fuelType);
  const {
    grossTotal,
    pumpPrice,
    liters,
    discount,
    paidTotal,
    pricing,
    discountError,
    handleGrossChange,
    handlePumpPriceChange,
    handleLitersChange,
    handleDiscountChange,
    handlePaidTotalChange,
  } = useFuelPricingFields({
    grossTotal: initialGross,
    pumpPrice: initialPumpPrice,
    liters: fuel.liters,
    discount: initialDiscount,
    paidTotal: fuel.totalPrice,
  });
  const [fullTank, setFullTank] = useState(fuel.fullTank);
  const [station, setStation] = useState(fuel.station);
  const [payMode, setPayMode] = useState(fuel.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(fuel.mode, fuel.installments),
  );
  const [notes, setNotes] = useState(fuel.notes || "");
  const unitLabel = FUEL_UNIT_LABELS[fuelType];

  return (
    <div className="modal">
      <article>
        <h2>Editar abastecimento</h2>
        <div className="form-row-2">
          <label>
            Data
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Odômetro (km)
            <input
              type="text"
              inputMode="numeric"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
            />
          </label>
        </div>
        <fieldset>
          <legend>Combustível</legend>
          <Chips
            variant="grid"
            values={FUEL_TYPES}
            value={fuelType}
            onChange={(v) => setFuelType(v as FuelType)}
            labels={FUEL_TYPE_LABELS}
          />
        </fieldset>
        <div className="form-row-3">
          <label>
            Valor bomba (R$)
            <input
              type="text"
              inputMode="decimal"
              value={grossTotal}
              onChange={(e) => handleGrossChange(e.target.value)}
            />
          </label>
          <label>
            Preço / {unitLabel}
            <input
              type="text"
              inputMode="decimal"
              value={pumpPrice}
              onChange={(e) => handlePumpPriceChange(e.target.value)}
            />
          </label>
          <label>
            Qtd ({unitLabel})
            <input
              type="text"
              inputMode="decimal"
              value={liters}
              onChange={(e) => handleLitersChange(e.target.value)}
            />
          </label>
        </div>
        <div className="form-row-2">
          <label>
            Desconto (R$)
            <input
              type="text"
              inputMode="decimal"
              placeholder="Opcional"
              value={discount}
              onChange={(e) => handleDiscountChange(e.target.value)}
            />
          </label>
          <label>
            Total pago (R$)
            <input
              type="text"
              inputMode="decimal"
              placeholder={
                pricing.grossTotal > 0
                  ? fmtInputDecimal(pricing.grossTotal, 2)
                  : "Auto"
              }
              value={paidTotal}
              onChange={(e) => handlePaidTotalChange(e.target.value)}
            />
          </label>
        </div>
        {discountError ? (
          <small className="field-hint text-danger">
            O desconto precisa ser menor que o valor na bomba.
          </small>
        ) : pricing.discount > 0 && pricing.valid ? (
          <div className="fuel-discount-summary" role="status">
            <div>
              <span>Total pago</span>
              <strong>{brl(pricing.paidTotal)}</strong>
            </div>
            <div>
              <span>Preço real / {unitLabel}</span>
              <strong>{brl(pricing.effectivePricePerLiter)}</strong>
            </div>
            <div>
              <span>Economia</span>
              <strong className="text-good">-{brl(pricing.discount)}</strong>
            </div>
          </div>
        ) : null}
        <fieldset>
          <legend>Tanque</legend>
          <Chips
            variant="grid"
            values={["full", "partial"]}
            value={fullTank ? "full" : "partial"}
            onChange={(v) => setFullTank(v === "full")}
            labels={{ full: "Tanque cheio", partial: "Parcial" }}
          />
        </fieldset>
        <label>
          Posto
          <input value={station} onChange={(e) => setStation(e.target.value)} />
        </label>
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={pricing.paidTotal}
          optional
        />
        <label>
          Observações
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="actions">
          {fuel.id !== undefined && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (await iosConfirm("Excluir este abastecimento?", true)) {
                  await db.delete("carFuels", fuel.id!);
                  done("Abastecimento excluído.");
                }
              }}
            >
              Excluir
            </button>
          )}
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if (discountError) {
                return notify(
                  "O desconto deve ser menor que o valor na bomba.",
                  true,
                );
              }
              if (!isValidIsoDate(date) || !pricing.valid) {
                return notify("Verifique data, valor e litros.", true);
              }
              const safeInstallments = normalizeInstallments(
                payMode,
                installments,
              );
              const nextFuel: CarFuelEntry = {
                ...fuel,
                date,
                odometer: Math.round(Number(odometer.replace(/\D/g, "")) || 0),
                fuelType,
                totalPrice: Number(pricing.paidTotal.toFixed(2)),
                liters: Number(pricing.liters.toFixed(3)),
                pricePerLiter: Number(pricing.effectivePricePerLiter.toFixed(3)),
                fullTank,
                station: station.trim(),
                mode: payMode,
                notes: notes.trim() || undefined,
              };
              if (safeInstallments !== undefined) {
                nextFuel.installments = safeInstallments;
              } else {
                delete nextFuel.installments;
              }
              if (pricing.discount > 0) {
                nextFuel.discount = Number(pricing.discount.toFixed(2));
              } else {
                delete nextFuel.discount;
              }
              await db.put("carFuels", nextFuel);
              done("Abastecimento atualizado.");
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}

function EditMaintenanceModal({
  item,
  close,
  notify,
  done,
}: {
  item: CarMaintenanceEntry;
  close: () => void;
  notify: (s: string, e?: boolean) => void;
  done: (msg: string) => void;
}) {
  const [date, setDate] = useState(item.date);
  const [category, setCategory] = useState<MaintenanceCategory>(item.category);
  const [title, setTitle] = useState(item.title);
  const [cost, setCost] = useState(String(item.cost));
  const [odometer, setOdometer] = useState(
    item.odometer ? String(item.odometer) : "",
  );
  const [provider, setProvider] = useState(item.provider);
  const [payMode, setPayMode] = useState(item.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(item.mode, item.installments),
  );
  const [nextDueDate, setNextDueDate] = useState(item.nextDueDate || "");
  const [nextDueKm, setNextDueKm] = useState(
    item.nextDueKm ? String(item.nextDueKm) : "",
  );
  const [policyNumber, setPolicyNumber] = useState(item.policyNumber || "");
  const [deductible, setDeductible] = useState(
    item.deductible ? String(item.deductible) : "",
  );
  const [notes, setNotes] = useState(item.notes || "");

  return (
    <div className="modal">
      <article>
        <h2>{category === "seguro" ? "Editar seguro" : "Editar manutenção"}</h2>
        <fieldset>
          <legend>Categoria</legend>
          <Chips
            variant="grid"
            values={MAINTENANCE_CATEGORIES}
            value={category}
            onChange={(v) => setCategory(v as MaintenanceCategory)}
            labels={MAINTENANCE_CATEGORY_LABELS}
          />
        </fieldset>
        <label>
          Serviço / despesa
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="form-row-2">
          <label>
            Data
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Valor (R$)
            <input
              type="text"
              inputMode="decimal"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </label>
        </div>
        <div className="form-row-2">
          <label>
            Odômetro (km)
            <input
              type="text"
              inputMode="numeric"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
            />
          </label>
          <label>
            Oficina / Local
            <input
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
          </label>
        </div>
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={Number(cost.replace(",", "."))}
          optional
        />
        {payMode && !MODES.includes(payMode) && (
          <small className="field-hint">
            Atual: {payMode} (toque em uma opção acima para alterar)
          </small>
        )}
        <div className="form-row-2">
          <label>
            {category === "seguro"
              ? "Renovação (opcional)"
              : "Próx. data (opcional)"}
            <input
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
            />
          </label>
          <label>
            Próx. km (opcional)
            <input
              type="text"
              inputMode="numeric"
              value={nextDueKm}
              onChange={(e) => setNextDueKm(e.target.value)}
            />
          </label>
        </div>
        {category === "seguro" && (
          <div className="form-row-2">
            <label>
              Nº da apólice (opcional)
              <input
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
              />
            </label>
            <label>
              Franquia (R$, opcional)
              <input
                type="text"
                inputMode="decimal"
                value={deductible}
                onChange={(e) => setDeductible(e.target.value)}
              />
            </label>
          </div>
        )}
        <label>
          Observações
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="actions">
          {item.id !== undefined && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (await iosConfirm("Excluir esta manutenção?", true)) {
                  await db.delete("carMaintenances", item.id!);
                  done("Manutenção excluída.");
                }
              }}
            >
              Excluir
            </button>
          )}
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              const c = Number(cost.replace(",", "."));
              if (!isValidIsoDate(date) || cost.trim() === "" || !Number.isFinite(c) || c < 0) {
                return notify("Verifique a data e o valor.", true);
              }
              const odo = odometer.trim()
                ? Math.round(Number(odometer.replace(/\D/g, "")))
                : null;
              const nKm = nextDueKm.trim()
                ? Math.round(Number(nextDueKm.replace(/\D/g, "")))
                : null;
              const ded = deductible.trim()
                ? Number(deductible.replace(",", "."))
                : null;
              const safeInstallments = normalizeInstallments(
                payMode,
                installments,
              );
              const nextMaint: CarMaintenanceEntry = {
                ...item,
                date,
                category,
                title: title.trim() || MAINTENANCE_CATEGORY_LABELS[category],
                cost: Number(c.toFixed(2)),
                odometer: odo && odo > 0 ? odo : null,
                provider: provider.trim(),
                mode: payMode,
                nextDueDate:
                  nextDueDate && isValidIsoDate(nextDueDate)
                    ? nextDueDate
                    : null,
                nextDueKm: nKm && nKm > 0 ? nKm : null,
                notes: notes.trim() || undefined,
              };
              if (category === "seguro" && policyNumber.trim()) {
                nextMaint.policyNumber = policyNumber.trim();
              } else {
                delete nextMaint.policyNumber;
              }
              if (category === "seguro" && ded && Number.isFinite(ded) && ded > 0) {
                nextMaint.deductible = Number(ded.toFixed(2));
              } else {
                delete nextMaint.deductible;
              }
              if (safeInstallments !== undefined) {
                nextMaint.installments = safeInstallments;
              } else {
                delete nextMaint.installments;
              }
              await db.put("carMaintenances", nextMaint);
              done(
                category === "seguro"
                  ? "Seguro atualizado."
                  : "Manutenção atualizada.",
              );
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}

export function CarPlacesView({
  fuels,
  maintenances,
  profile,
  onSaveProfile,
  notify,
}: {
  fuels: CarFuelEntry[];
  maintenances: CarMaintenanceEntry[];
  profile: CarProfile;
  onSaveProfile: (next: CarProfile) => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const [name, setName] = useState(profile.name);
  const [plate, setPlate] = useState(profile.plate);
  const [year, setYear] = useState(profile.year);
  const [tankCapacity, setTankCapacity] = useState(
    profile.tankCapacity ? String(profile.tankCapacity) : "",
  );
  const [defaultFuel, setDefaultFuel] = useState<FuelType>(profile.defaultFuel);

  const fuelMetrics = useMemo(
    () => computeCarFuelMetrics(fuels, "Tudo", getTodayIso()),
    [fuels],
  );
  const maintMetrics = useMemo(
    () => computeCarMaintenanceMetrics(maintenances, "Tudo", getTodayIso()),
    [maintenances],
  );

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cap = tankCapacity.trim()
      ? Number(tankCapacity.replace(",", "."))
      : null;
    await onSaveProfile({
      ...profile,
      name: name.trim() || "Meu Carro",
      plate: plate.trim().toUpperCase(),
      year: year.trim(),
      tankCapacity: cap && Number.isFinite(cap) && cap > 0 ? cap : null,
      defaultFuel,
    });
    notify("Perfil do veículo salvo.");
  };

  return (
    <section>
      <h1>Veículo, Postos & Oficinas</h1>
      <p>Dados do carro e comparativo dos locais que você frequenta</p>

      <form className="panel form" onSubmit={saveProfile}>
        <label>
          Nome / modelo do veículo
          <input
            placeholder="Ex.: Onix 1.0 Turbo, Corolla, HB20"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="form-row-3">
          <label>
            Placa
            <input
              placeholder="ABC-1D23"
              value={plate}
              onChange={(e) => setPlate(e.target.value)}
            />
          </label>
          <label>
            Ano
            <input
              placeholder="2023"
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
          </label>
          <label>
            Tanque (L)
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 48"
              value={tankCapacity}
              onChange={(e) => setTankCapacity(e.target.value)}
            />
          </label>
        </div>
        <fieldset>
          <legend>Combustível padrão</legend>
          <Chips
            variant="grid"
            values={FUEL_TYPES}
            value={defaultFuel}
            onChange={(v) => setDefaultFuel(v as FuelType)}
            labels={FUEL_TYPE_LABELS}
          />
        </fieldset>
        <button type="submit" className="primary">
          Salvar dados do veículo
        </button>
      </form>

      <h2 className="section-title">RANKING DE POSTOS (R$/L)</h2>
      {fuelMetrics.stations.length === 0 ? (
        <Empty
          icon={<ControlIcon name="car_fuel" size={34} />}
          title="Nenhum posto registrado."
          text="Informe o nome do posto ao registrar abastecimentos para comparar preços por litro."
        />
      ) : (
        <div className="list">
          {fuelMetrics.stations.map((s) => (
            <article className="vendor-card" key={s.normalizedName}>
              <div className="vendor-top">
                <div className="vendor-info">
                  <div className="vendor-name-row">
                    <strong>{s.name}</strong>
                    {s.isLowest && (
                      <span className="vendor-best-pill">Menor R$/L</span>
                    )}
                  </div>
                  <span>
                    {s.count} {s.count === 1 ? "abastecimento" : "abastecimentos"}{" "}
                    · último em {brDate(s.lastDate)}
                  </span>
                </div>
              </div>
              <div className="vendor-prices">
                <div>
                  <span>Menor</span>
                  <b>{brl(s.minPricePerLiter)}</b>
                </div>
                <div>
                  <span>Médio</span>
                  <b>{brl(s.averagePricePerLiter)}</b>
                </div>
                <div>
                  <span>Último</span>
                  <b>{brl(s.lastPricePerLiter)}</b>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <h2 className="section-title">OFICINAS & PRESTADORES</h2>
      {maintMetrics.providers.length === 0 ? (
        <Empty
          icon={<ControlIcon name="car_maintenance" size={34} />}
          title="Nenhuma oficina registrada."
          text="Informe a oficina, concessionária ou seguradora nas manutenções para acompanhar aqui."
        />
      ) : (
        <div className="list">
          {maintMetrics.providers.map((p) => (
            <article className="row" key={p.name}>
              <div className="row-main">
                <strong>{p.name}</strong>
                <span>
                  {p.count} {p.count === 1 ? "serviço" : "serviços"} · último em{" "}
                  {brDate(p.lastDate)}
                </span>
              </div>
              <b>{brl(p.totalCost)}</b>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
