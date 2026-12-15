"use client";

import { useMemo, useState } from "react";
import {
  computeConsolidatedMetrics,
  CONSOLIDATED_CATEGORY_LABELS,
  filterConsolidatedByPeriod,
  type ConsolidatedCategory,
  type ConsolidatedExpenseItem,
  type MonthlyConsolidatedPoint,
} from "@/lib/overview-metrics";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import type { EnergyProfile } from "@/lib/energy-metrics";
import type { CarProfile } from "@/lib/car-metrics";
import type { AppCategory } from "@/lib/storage";
import type { CarAddMode } from "@/components/car-module";
import { brDate, brl, fmtDecimal, shortMonthLabel } from "@/lib/format";
import { Chips, Empty, usePeriodSwipe } from "@/components/ui-primitives";

export type OverviewAlert = {
  id: string;
  category: Exclude<AppCategory, "overview">;
  level: "soon" | "due" | "overdue";
  badge: string;
  title: string;
  detail: string;
};

const CATEGORY_BADGE_ICONS: Record<ConsolidatedCategory, string> = {
  gas: "🔥",
  water: "💧",
  energy: "⚡",
  car_fuel: "⛽",
  car_maintenance: "🔧",
};

function StackedMonthlyChart({
  series,
  period,
}: {
  series: MonthlyConsolidatedPoint[];
  period: PeriodOption;
}) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  if (series.length === 0) {
    return null;
  }

  const displaySeries = series.slice(-12);
  const maxVal = Math.max(...displaySeries.map((m) => m.total), 1);
  const safeIdx =
    selectedIdx !== null && selectedIdx < displaySeries.length
      ? selectedIdx
      : displaySeries.length - 1;
  const active = displaySeries[safeIdx];

  return (
    <article className="chart-card overview-chart-card">
      <div className="chart-header">
        <div>
          <h2>Evolução mensal (Casa + Carro)</h2>
          <span className="chart-period">
            {period} · Toque em um mês para detalhar
          </span>
        </div>
        {active && (
          <div className="chart-selected">
            <strong>{brl(active.total)}</strong>
            <span>{active.label}</span>
          </div>
        )}
      </div>

      <div className="overview-bars" role="list" aria-label="Gastos por mês">
        {displaySeries.map((pt, idx) => {
          const totalPct = Math.max(4, (pt.total / maxVal) * 100);
          const casaShare = pt.total > 0 ? (pt.casaTotal / pt.total) * 100 : 0;
          const carroShare =
            pt.total > 0 ? (pt.carroTotal / pt.total) * 100 : 0;
          const isSelected = idx === safeIdx;
          return (
            <button
              key={pt.month}
              type="button"
              className={
                isSelected ? "overview-bar-col active" : "overview-bar-col"
              }
              onClick={() => setSelectedIdx(idx)}
              aria-label={`${pt.label}: ${brl(pt.total)}`}
            >
              <div className="overview-bar-track">
                <div
                  className="overview-bar-stack"
                  style={{ height: `${totalPct}%` }}
                >
                  {carroShare > 0 && (
                    <span
                      className="bar-seg bar-seg-carro"
                      style={{ height: `${carroShare}%` }}
                    />
                  )}
                  {casaShare > 0 && (
                    <span
                      className="bar-seg bar-seg-casa"
                      style={{ height: `${casaShare}%` }}
                    />
                  )}
                </div>
              </div>
              <small>{pt.label.split("/")[0]}</small>
            </button>
          );
        })}
      </div>

      <div className="overview-legend">
        <span>
          <i className="legend-dot legend-casa" /> Casa
        </span>
        <span>
          <i className="legend-dot legend-carro" /> Carro
        </span>
      </div>

      {active && (
        <div className="overview-month-detail">
          <div>
            <span>Casa</span>
            <b>{brl(active.casaTotal)}</b>
            <small>
              {[
                active.gas > 0 ? `Gás ${brl(active.gas)}` : null,
                active.water > 0 ? `Água ${brl(active.water)}` : null,
                active.energy > 0 ? `Energia ${brl(active.energy)}` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Sem gastos"}
            </small>
          </div>
          <div>
            <span>Carro</span>
            <b>{brl(active.carroTotal)}</b>
            <small>
              {[
                active.carFuel > 0 ? `Comb. ${brl(active.carFuel)}` : null,
                active.carMaintenance > 0
                  ? `Manut. ${brl(active.carMaintenance)}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Sem gastos"}
            </small>
          </div>
        </div>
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
  onQuickAdd: (cat: Exclude<AppCategory, "overview">, carMode?: CarAddMode) => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("6 meses");
  const swipeHandlers = usePeriodSwipe(period, setPeriod);

  const todayIso = getTodayIso();
  const metrics = useMemo(
    () => computeConsolidatedMetrics(expenses, period, todayIso),
    [expenses, period, todayIso],
  );

  const categoryTarget = (
    cat: ConsolidatedCategory,
  ): Exclude<AppCategory, "overview"> => {
    if (cat === "gas") return "gas";
    if (cat === "water") return "water";
    if (cat === "energy") return "energy";
    return "car";
  };

  return (
    <section className="dashboard overview-dashboard" {...swipeHandlers}>
      <div className="title-row">
        <div>
          <h1>Visão Geral</h1>
          <p>Gastos consolidados da Casa e do Automóvel</p>
        </div>
        <div className="period-control">
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={period}
            onChange={(v) => setPeriod(v as PeriodOption)}
          />
          <span className="swipe-hint">Deslize para trocar o período</span>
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
          icon="📊"
          title="Nenhum gasto registrado ainda."
          text="Comece registrando compras de gás ou água, contas de energia ou abastecimentos e manutenções do carro."
          actionLabel="Fazer primeiro registro"
          onAction={() => onQuickAdd("gas")}
        />
      ) : (
        <>
          <article className="panel overview-hero-card">
            <div className="overview-hero-top">
              <div>
                <span className="eyebrow">TOTAL CONSOLIDADO · {period}</span>
                <strong className="overview-hero-total">
                  {brl(metrics.totalSpent)}
                </strong>
                <p className="overview-hero-sub">
                  {metrics.averageMonthlySpend !== null
                    ? `Média de ${brl(metrics.averageMonthlySpend)}/mês (${metrics.activeMonthCount} ${metrics.activeMonthCount === 1 ? "mês" : "meses"})`
                    : `${metrics.count} registros`}
                </p>
              </div>
              <div className="overview-month-badge">
                <span>Mês atual ({shortMonthLabel(metrics.currentMonthKey)})</span>
                <b>{brl(metrics.currentMonthTotal)}</b>
                {metrics.momPercent !== null && (
                  <small
                    className={
                      metrics.momPercent > 0 ? "text-danger" : "text-good"
                    }
                  >
                    {metrics.momPercent >= 0 ? "↑ +" : "↓ "}
                    {fmtDecimal(Math.abs(metrics.momPercent), 1)}% vs. mês ant.
                  </small>
                )}
              </div>
            </div>

            <div className="split-bar-block">
              <div className="split-bar-labels">
                <span>
                  <i className="legend-dot legend-casa" /> Casa:{" "}
                  <b>{brl(metrics.casaTotal)}</b> (
                  {Math.round(metrics.casaPercent)}%)
                </span>
                <span>
                  <i className="legend-dot legend-carro" /> Carro:{" "}
                  <b>{brl(metrics.carroTotal)}</b> (
                  {Math.round(metrics.carroPercent)}%)
                </span>
              </div>
              <div className="split-track">
                <div
                  className="split-seg split-casa"
                  style={{ width: `${metrics.casaPercent}%` }}
                />
                <div
                  className="split-seg split-carro"
                  style={{ width: `${metrics.carroPercent}%` }}
                />
              </div>
            </div>
          </article>

          <div className="cards">
            <article className="kpi">
              <span>Casa ({period})</span>
              <strong>{brl(metrics.casaTotal)}</strong>
              <small>Gás + Água 20L + Energia</small>
            </article>

            <article className="kpi">
              <span>Carro ({period})</span>
              <strong>{brl(metrics.carroTotal)}</strong>
              <small>Combustível + Manutenções</small>
            </article>

            <article className="kpi">
              <span>Média mensal geral</span>
              <strong>
                {metrics.averageMonthlySpend !== null
                  ? brl(metrics.averageMonthlySpend)
                  : "—"}
              </strong>
              <small>nos meses com registros</small>
            </article>

            <article className="kpi">
              <span>Lançamentos</span>
              <strong>{metrics.count}</strong>
              <small>
                Mês atual: {brl(metrics.currentMonthCasa)} casa ·{" "}
                {brl(metrics.currentMonthCarro)} carro
              </small>
            </article>
          </div>

          <StackedMonthlyChart series={metrics.monthlySeries} period={period} />

          <article className="stats-card">
            <div className="stats-head">
              <h2>Distribuição por controle ({period})</h2>
            </div>
            <div className="overview-cat-list">
              {metrics.categoryList.map((cat) => (
                <button
                  key={cat.category}
                  type="button"
                  className="overview-cat-row"
                  onClick={() => onSelectCategory(categoryTarget(cat.category))}
                >
                  <div className="overview-cat-head">
                    <span>
                      {CATEGORY_BADGE_ICONS[cat.category]} {cat.label}
                      <small className="overview-group-tag">
                        {cat.group === "casa" ? "Casa" : "Carro"}
                      </small>
                    </span>
                    <b>
                      {brl(cat.total)}{" "}
                      <small>{Math.round(cat.percent)}%</small>
                    </b>
                  </div>
                  <div className="progress-track">
                    <div
                      className={`progress-fill cat-fill-${cat.category}`}
                      style={{
                        width: `${cat.total > 0 ? Math.max(4, cat.percent) : 0}%`,
                      }}
                    />
                  </div>
                  <small className="overview-cat-meta">
                    {cat.count} {cat.count === 1 ? "registro" : "registros"}
                    {cat.lastDate ? ` · último em ${brDate(cat.lastDate)}` : ""}
                  </small>
                </button>
              ))}
            </div>
          </article>
        </>
      )}
    </section>
  );
}

export function OverviewQuickAdd({
  onQuickAdd,
}: {
  onQuickAdd: (cat: Exclude<AppCategory, "overview">, carMode?: CarAddMode) => void;
}) {
  return (
    <section>
      <h1>Novo registro</h1>
      <p>Escolha o controle que deseja atualizar agora</p>

      <h2 className="section-title">CASA</h2>
      <div className="quick-add-grid">
        <button
          type="button"
          className="quick-add-card"
          onClick={() => onQuickAdd("gas")}
        >
          <span className="quick-add-icon">🔥</span>
          <strong>Compra de Gás</strong>
          <small>Registrar troca de botijão</small>
        </button>

        <button
          type="button"
          className="quick-add-card"
          onClick={() => onQuickAdd("water")}
        >
          <span className="quick-add-icon">💧</span>
          <strong>Água 20L</strong>
          <small>Registrar compra de garrafões</small>
        </button>

        <button
          type="button"
          className="quick-add-card"
          onClick={() => onQuickAdd("energy")}
        >
          <span className="quick-add-icon">⚡</span>
          <strong>Conta de Energia</strong>
          <small>Valor, kWh, bandeira e vencimento</small>
        </button>
      </div>

      <h2 className="section-title">AUTOMÓVEL</h2>
      <div className="quick-add-grid">
        <button
          type="button"
          className="quick-add-card"
          onClick={() => onQuickAdd("car", "fuel")}
        >
          <span className="quick-add-icon">⛽</span>
          <strong>Abastecimento</strong>
          <small>Litros, R$/L, odômetro e posto</small>
        </button>

        <button
          type="button"
          className="quick-add-card"
          onClick={() => onQuickAdd("car", "maintenance")}
        >
          <span className="quick-add-icon">🔧</span>
          <strong>Manutenção</strong>
          <small>Óleo, revisão, pneus, IPVA, seguro</small>
        </button>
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
  const [filter, setFilter] = useState<
    "all" | "casa" | "carro" | ConsolidatedCategory
  >("all");
  const swipeHandlers = usePeriodSwipe(period, setPeriod);

  const filtered = useMemo(() => {
    const byPeriod = filterConsolidatedByPeriod(
      expenses,
      period,
      getTodayIso(),
    );
    return [...byPeriod].reverse().filter((item) => {
      if (filter === "all") return true;
      if (filter === "casa" || filter === "carro") return item.group === filter;
      return item.category === filter;
    });
  }, [expenses, period, filter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((s, x) => s + x.amount, 0),
    [filtered],
  );

  return (
    <section className="history-page" {...swipeHandlers}>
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
          <span className="swipe-hint">Deslize para trocar o período</span>
        </div>
      </div>

      <div className="filter-strip">
        <Chips
          values={[
            "all",
            "casa",
            "carro",
            "gas",
            "water",
            "energy",
            "car_fuel",
            "car_maintenance",
          ]}
          value={filter}
          onChange={(v) =>
            setFilter(v as "all" | "casa" | "carro" | ConsolidatedCategory)
          }
          labels={{
            all: "Tudo",
            casa: "Casa",
            carro: "Carro",
            gas: "Gás",
            water: "Água",
            energy: "Energia",
            car_fuel: "Combustível",
            car_maintenance: "Manutenção",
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
          icon="🧾"
          title="Nenhum lançamento encontrado."
          text="Ajuste os filtros ou registre despesas em Gás, Água, Energia ou Carro."
        />
      ) : (
        <div className="list">
          {filtered.map((item) => (
            <article className="row overview-row" key={item.id}>
              <div className="row-main">
                <div className="row-title-line">
                  <strong>
                    {CATEGORY_BADGE_ICONS[item.category]} {item.title}
                  </strong>
                  <span className={`cat-pill cat-pill-${item.category}`}>
                    {CONSOLIDATED_CATEGORY_LABELS[item.category]}
                  </span>
                </div>
                <span>
                  {brDate(item.date)} · {item.subtitle}
                </span>
              </div>
              <b>{brl(item.amount)}</b>
            </article>
          ))}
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
              <strong>🔥 Fornecedores de Gás e Água 20L</strong>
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
              <strong>⚡ Concessionária de Energia</strong>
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
              <strong>🚗 Veículo, Postos & Oficinas</strong>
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
