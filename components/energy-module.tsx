"use client";

import { useMemo, useState } from "react";
import {
  computeEnergyMetrics,
  ENERGY_FLAG_LABELS,
  evaluateEnergyReminder,
  filterEnergyBillsByPeriod,
  getCostPerKwh,
  isValidIsoDate,
  isValidYearMonth,
  sanitizeAndSortEnergyBills,
  type EnergyBill,
  type EnergyProfile,
  type EnergyReminderSettings,
  type EnergyTariffFlag,
} from "@/lib/energy-metrics";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import {
  brDate,
  brl,
  brMonth,
  fmtDecimal,
  iosConfirm,
  shortBrDate,
  shortMonthLabel,
} from "@/lib/format";
import { db } from "@/lib/storage";
import {
  Chips,
  Empty,
  TrendLineChart,
  usePeriodSwipe,
} from "@/components/ui-primitives";

type Tab = "dashboard" | "add" | "history" | "vendors" | "settings";

const FLAG_VALUES: EnergyTariffFlag[] = [
  "verde",
  "amarela",
  "vermelha1",
  "vermelha2",
];

function currentYearMonth(): string {
  return getTodayIso().slice(0, 7);
}

function defaultDueDateForMonth(ym: string, dueDay: number): string {
  const [y, m] = ym.split("-").map(Number);
  const nextMonth = new Date(y, m, 1);
  const lastDay = new Date(
    nextMonth.getFullYear(),
    nextMonth.getMonth() + 1,
    0,
  ).getDate();
  const safeDay = Math.max(1, Math.min(lastDay, Math.round(dueDay || 10)));
  return `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

export function EnergyDashboard({
  bills,
  profile,
  reminder,
  onTogglePaid,
  onNavigate,
  onDownloadCalendar,
}: {
  bills: EnergyBill[];
  profile: EnergyProfile;
  reminder: EnergyReminderSettings;
  onTogglePaid: (bill: EnergyBill) => Promise<void>;
  onNavigate: (tab: Tab) => void;
  onDownloadCalendar: () => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("6 meses");
  const [chartMode, setChartMode] = useState<"amount" | "kwh">("amount");
  const swipeHandlers = usePeriodSwipe(period, setPeriod);

  const todayIso = getTodayIso();
  const filtered = useMemo(
    () => filterEnergyBillsByPeriod(bills, period, todayIso),
    [bills, period, todayIso],
  );
  const metrics = useMemo(
    () => computeEnergyMetrics(bills, period, todayIso),
    [bills, period, todayIso],
  );
  const reminderEval = useMemo(
    () => evaluateEnergyReminder(bills, profile, reminder, todayIso),
    [bills, profile, reminder, todayIso],
  );

  const last = metrics.lastBill;
  const lastRate = last ? getCostPerKwh(last) : null;
  const goalKwhPercent =
    last && profile.monthlyKwhGoal && profile.monthlyKwhGoal > 0
      ? Math.round((last.kwh / profile.monthlyKwhGoal) * 100)
      : null;
  const goalBudgetPercent =
    last && profile.monthlyBudgetGoal && profile.monthlyBudgetGoal > 0
      ? Math.round((last.amount / profile.monthlyBudgetGoal) * 100)
      : null;

  const chartPoints = useMemo(
    () =>
      filtered.map((b) => ({
        key: String(b.id ?? b.month),
        label: shortMonthLabel(b.month),
        value: chartMode === "amount" ? b.amount : b.kwh,
        sublabel:
          chartMode === "amount"
            ? `${b.kwh} kWh · ${ENERGY_FLAG_LABELS[b.tariffFlag]}`
            : `${brl(b.amount)} · ${ENERGY_FLAG_LABELS[b.tariffFlag]}`,
      })),
    [filtered, chartMode],
  );

  const momLabel =
    metrics.momAmountDelta !== null && metrics.momAmountPercent !== null
      ? `${metrics.momAmountDelta >= 0 ? "+" : ""}${brl(metrics.momAmountDelta)} (${metrics.momAmountPercent >= 0 ? "+" : ""}${fmtDecimal(metrics.momAmountPercent, 1)}%)`
      : null;

  return (
    <section className="dashboard energy-dashboard" {...swipeHandlers}>
      <div className="title-row">
        <div>
          <h1>Energia Elétrica</h1>
          <p>
            {profile.providerName
              ? `${profile.providerName} · Contas, consumo em kWh e tarifas`
              : "Acompanhe faturas mensais, consumo em kWh e custo por kWh"}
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

      {reminderEval.active && (
        <article
          className={`reminder-banner reminder-${reminderEval.level}`}
          role="status"
        >
          <div>
            <strong>⚡ {reminderEval.title}</strong>
            <p>{reminderEval.detail}</p>
          </div>
          <div className="reminder-actions">
            {metrics.unpaidBills.length > 0 ? (
              <button
                type="button"
                className="reminder-cta"
                onClick={() => onTogglePaid(metrics.unpaidBills[0])}
              >
                Marcar como paga
              </button>
            ) : (
              <button
                type="button"
                className="reminder-cta"
                onClick={() => onNavigate("add")}
              >
                Registrar fatura
              </button>
            )}
            <button type="button" onClick={onDownloadCalendar}>
              Calendário (.ics)
            </button>
          </div>
        </article>
      )}

      {!last ? (
        <Empty
          icon="⚡"
          title="Nenhuma conta de luz registrada."
          text="Cadastre suas faturas mensais com valor e kWh para acompanhar o consumo, custo por kWh e vencimentos."
          actionLabel="Registrar primeira conta"
          onAction={() => onNavigate("add")}
        />
      ) : (
        <>
          <article className="panel energy-hero-card">
            <div className="energy-hero-top">
              <div>
                <span className="eyebrow">
                  ÚLTIMA FATURA · {brMonth(last.month)}
                </span>
                <div className="energy-hero-main">
                  <strong>{brl(last.amount)}</strong>
                  <span
                    className={`flag-pill flag-${last.tariffFlag}`}
                    title="Bandeira tarifária"
                  >
                    Bandeira {ENERGY_FLAG_LABELS[last.tariffFlag]}
                  </span>
                </div>
                <p className="energy-hero-sub">
                  {last.kwh} kWh
                  {lastRate !== null
                    ? ` · R$ ${fmtDecimal(lastRate, 2)}/kWh`
                    : ""}
                  {` · Venc. ${shortBrDate(last.dueDate)}`}
                </p>
              </div>
              <div className="energy-hero-status">
                <span
                  className={
                    last.paid ? "status-pill status-paid" : "status-pill status-open"
                  }
                >
                  {last.paid ? "Paga" : "Em aberto"}
                </span>
                {!last.paid && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => onTogglePaid(last)}
                  >
                    Dar baixa
                  </button>
                )}
              </div>
            </div>

            {(goalKwhPercent !== null || goalBudgetPercent !== null) && (
              <div className="goal-bars">
                {goalKwhPercent !== null && profile.monthlyKwhGoal && (
                  <div className="goal-row">
                    <div className="goal-row-head">
                      <span>Meta de consumo ({profile.monthlyKwhGoal} kWh)</span>
                      <b className={goalKwhPercent > 100 ? "text-danger" : ""}>
                        {goalKwhPercent}%
                      </b>
                    </div>
                    <div className="progress-track">
                      <div
                        className={
                          goalKwhPercent > 100
                            ? "progress-fill over"
                            : "progress-fill"
                        }
                        style={{ width: `${Math.min(100, goalKwhPercent)}%` }}
                      />
                    </div>
                  </div>
                )}
                {goalBudgetPercent !== null && profile.monthlyBudgetGoal && (
                  <div className="goal-row">
                    <div className="goal-row-head">
                      <span>
                        Meta mensal ({brl(profile.monthlyBudgetGoal)})
                      </span>
                      <b className={goalBudgetPercent > 100 ? "text-danger" : ""}>
                        {goalBudgetPercent}%
                      </b>
                    </div>
                    <div className="progress-track">
                      <div
                        className={
                          goalBudgetPercent > 100
                            ? "progress-fill over"
                            : "progress-fill"
                        }
                        style={{
                          width: `${Math.min(100, goalBudgetPercent)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </article>

          <div className="cards">
            <article className="kpi">
              <span>Média mensal</span>
              <strong>
                {metrics.averageAmount !== null
                  ? brl(metrics.averageAmount)
                  : "—"}
              </strong>
              <small>
                {metrics.count} {metrics.count === 1 ? "fatura" : "faturas"} no período
              </small>
            </article>

            <article className="kpi">
              <span>Consumo médio</span>
              <strong>
                {metrics.averageKwh !== null
                  ? `${Math.round(metrics.averageKwh)} kWh`
                  : "—"}
              </strong>
              <small>
                {metrics.totalKwh > 0
                  ? `total: ${metrics.totalKwh.toLocaleString("pt-BR")} kWh`
                  : "informe os kWh"}
              </small>
            </article>

            <article className="kpi">
              <span>Custo médio / kWh</span>
              <strong>
                {metrics.averageCostPerKwh !== null
                  ? `R$ ${fmtDecimal(metrics.averageCostPerKwh, 2)}`
                  : "—"}
              </strong>
              <small>
                {lastRate !== null
                  ? `última: R$ ${fmtDecimal(lastRate, 2)}/kWh`
                  : "valor ÷ kWh"}
              </small>
            </article>

            <article className="kpi">
              <span>Total no período</span>
              <strong>{brl(metrics.totalSpent)}</strong>
              <small>
                {metrics.minAmount !== null && metrics.maxAmount !== null
                  ? `${brl(metrics.minAmount)} a ${brl(metrics.maxAmount)}`
                  : period}
              </small>
            </article>

            <article className="kpi">
              <span>Mês vs. anterior</span>
              <strong
                className={
                  metrics.momAmountDelta !== null
                    ? metrics.momAmountDelta > 0
                      ? "text-danger"
                      : metrics.momAmountDelta < 0
                        ? "text-good"
                        : ""
                    : ""
                }
              >
                {metrics.momAmountPercent !== null
                  ? `${metrics.momAmountPercent >= 0 ? "+" : ""}${fmtDecimal(metrics.momAmountPercent, 1)}%`
                  : "—"}
              </strong>
              <small>{momLabel ?? "registre 2 meses para comparar"}</small>
            </article>

            <article className="kpi">
              <span>Em aberto</span>
              <strong
                className={metrics.unpaidBills.length > 0 ? "text-warn" : ""}
              >
                {metrics.unpaidBills.length > 0
                  ? brl(metrics.unpaidTotal)
                  : "Em dia"}
              </strong>
              <small>
                {metrics.unpaidBills.length > 0
                  ? `${metrics.unpaidBills.length} ${metrics.unpaidBills.length === 1 ? "conta pendente" : "contas pendentes"}`
                  : "todas as faturas pagas"}
              </small>
            </article>
          </div>

          {metrics.yoyComparison && (
            <article className="savings-card">
              <div className="savings-head">
                <div>
                  <span className="eyebrow">COMPARATIVO ANO CONTRA ANO</span>
                  <strong>
                    {brMonth(metrics.yoyComparison.current.month)} vs.{" "}
                    {brMonth(metrics.yoyComparison.lastYear.month)}
                  </strong>
                </div>
                <span
                  className={
                    metrics.yoyComparison.amountDelta <= 0
                      ? "savings-badge savings-badge-saved"
                      : "savings-badge savings-badge-increased"
                  }
                >
                  {metrics.yoyComparison.amountDelta <= 0 ? "↓ " : "↑ "}
                  {fmtDecimal(Math.abs(metrics.yoyComparison.amountPercent), 1)}%
                </span>
              </div>
              <div className="savings-compare">
                <div>
                  <span>Ano passado</span>
                  <b>{brl(metrics.yoyComparison.lastYear.amount)}</b>
                  <small>{metrics.yoyComparison.lastYear.kwh} kWh</small>
                </div>
                <div>
                  <span>Atual</span>
                  <b>{brl(metrics.yoyComparison.current.amount)}</b>
                  <small>{metrics.yoyComparison.current.kwh} kWh</small>
                </div>
              </div>
            </article>
          )}

          <TrendLineChart
            title={
              chartMode === "amount"
                ? "Evolução da conta (R$)"
                : "Evolução do consumo (kWh)"
            }
            subtitle={`${period} · Toque nos pontos para inspecionar`}
            points={chartPoints}
            formatValue={(v) =>
              chartMode === "amount" ? brl(v) : `${Math.round(v)} kWh`
            }
            gradientId="energyChartGrad"
            headerExtra={
              <Chips
                values={["amount", "kwh"]}
                value={chartMode}
                onChange={(v) => setChartMode(v as "amount" | "kwh")}
                labels={{ amount: "R$", kwh: "kWh" }}
              />
            }
          />
        </>
      )}
    </section>
  );
}

export function EnergyAdd({
  bills,
  profile,
  refresh,
  notify,
}: {
  bills: EnergyBill[];
  profile: EnergyProfile;
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const sorted = useMemo(() => sanitizeAndSortEnergyBills(bills), [bills]);
  const last = sorted[sorted.length - 1] ?? null;

  const [month, setMonth] = useState(currentYearMonth());
  const [dueDate, setDueDate] = useState(() =>
    defaultDueDateForMonth(currentYearMonth(), profile.dueDay),
  );
  const [kwh, setKwh] = useState("");
  const [amount, setAmount] = useState("");
  const [tariffFlag, setTariffFlag] = useState<EnergyTariffFlag>("verde");
  const [paid, setPaid] = useState(true);
  const [provider, setProvider] = useState(
    profile.providerName || last?.provider || "",
  );
  const [meterReading, setMeterReading] = useState("");
  const [notes, setNotes] = useState("");

  const parsedAmount = Number(amount.replace(",", "."));
  const parsedKwh = Number(kwh.replace(",", "."));
  const previewRate =
    parsedAmount > 0 && parsedKwh > 0 ? parsedAmount / parsedKwh : null;

  const handleMonthChange = (nextMonth: string) => {
    setMonth(nextMonth);
    if (isValidYearMonth(nextMonth)) {
      setDueDate(defaultDueDateForMonth(nextMonth, profile.dueDay));
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidYearMonth(month)) {
      return notify("Informe um mês de referência válido.", true);
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return notify("Informe um valor de conta maior que zero.", true);
    }
    const safeKwh =
      kwh.trim() === "" ? 0 : Math.round(Number(kwh.replace(",", ".")));
    if (!Number.isFinite(safeKwh) || safeKwh < 0) {
      return notify("Consumo em kWh inválido.", true);
    }
    const safeDue = isValidIsoDate(dueDate)
      ? dueDate
      : defaultDueDateForMonth(month, profile.dueDay);
    const parsedMeter = meterReading.trim()
      ? Number(meterReading.replace(",", "."))
      : null;

    await db.put("energyBills", {
      month,
      dueDate: safeDue,
      paid,
      paidDate: paid ? getTodayIso() : undefined,
      kwh: safeKwh,
      amount: parsedAmount,
      tariffFlag,
      provider: provider.trim() || undefined,
      meterReading:
        parsedMeter !== null && Number.isFinite(parsedMeter) && parsedMeter > 0
          ? Math.round(parsedMeter)
          : null,
      notes: notes.trim() || undefined,
    } satisfies EnergyBill);

    setAmount("");
    setKwh("");
    setMeterReading("");
    setNotes("");
    await refresh();
    notify("Conta de energia registrada.");
  };

  return (
    <section>
      <h1>Registrar energia</h1>
      <p>Informe o mês, consumo em kWh, valor e bandeira da fatura</p>

      <form className="panel form" onSubmit={submit}>
        <div className="form-row-2">
          <label>
            Mês de referência
            <input
              type="month"
              value={month}
              onChange={(e) => handleMonthChange(e.target.value)}
              required
            />
          </label>
          <label>
            Vencimento
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
          </label>
        </div>

        <div className="form-row-2">
          <label>
            Valor da conta (R$)
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 245,80"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <label>
            Consumo (kWh)
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 260"
              value={kwh}
              onChange={(e) => setKwh(e.target.value)}
            />
          </label>
        </div>

        {previewRate !== null && (
          <div className="form-live-preview">
            <span>Tarifa efetiva estimada</span>
            <strong>R$ {fmtDecimal(previewRate, 2)} / kWh</strong>
          </div>
        )}

        <fieldset>
          <legend>Bandeira tarifária</legend>
          <Chips
            values={FLAG_VALUES}
            value={tariffFlag}
            onChange={(v) => setTariffFlag(v as EnergyTariffFlag)}
            labels={ENERGY_FLAG_LABELS}
          />
        </fieldset>

        <fieldset>
          <legend>Situação da fatura</legend>
          <Chips
            values={["paid", "open"]}
            value={paid ? "paid" : "open"}
            onChange={(v) => setPaid(v === "paid")}
            labels={{ paid: "Paga", open: "Em aberto" }}
          />
        </fieldset>

        <div className="form-row-2">
          <label>
            Concessionária (opcional)
            <input
              type="text"
              placeholder="Ex.: Enel, CPFL, Cemig"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
          </label>
          <label>
            Leitura do medidor (opcional)
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 14820"
              value={meterReading}
              onChange={(e) => setMeterReading(e.target.value)}
            />
          </label>
        </div>

        <label>
          Observações (opcional)
          <textarea
            rows={2}
            placeholder="Ex.: Ar-condicionado mais ligado, visita em casa..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <button type="submit" className="primary">
          Salvar conta de energia
        </button>
      </form>
    </section>
  );
}

export function EnergyHistory({
  bills,
  onTogglePaid,
  refresh,
  notify,
  onExportCsv,
  onExportPdf,
}: {
  bills: EnergyBill[];
  onTogglePaid: (bill: EnergyBill) => Promise<void>;
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
  onExportCsv: (period: PeriodOption) => void;
  onExportPdf: (period: PeriodOption) => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("Tudo");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "open">(
    "all",
  );
  const [editing, setEditing] = useState<EnergyBill | null>(null);
  const swipeHandlers = usePeriodSwipe(period, setPeriod);

  const filtered = useMemo(() => {
    const byPeriod = filterEnergyBillsByPeriod(bills, period, getTodayIso());
    return [...byPeriod]
      .reverse()
      .filter((b) =>
        statusFilter === "all"
          ? true
          : statusFilter === "paid"
            ? b.paid
            : !b.paid,
      );
  }, [bills, period, statusFilter]);

  return (
    <section className="history-page" {...swipeHandlers}>
      <div className="title-row">
        <div>
          <h1>Histórico de Energia</h1>
          <p>
            {filtered.length}{" "}
            {filtered.length === 1 ? "fatura" : "faturas"} exibidas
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
          values={["all", "open", "paid"]}
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as "all" | "paid" | "open")}
          labels={{ all: "Todas", open: "Em aberto", paid: "Pagas" }}
        />
      </div>

      {bills.length > 0 && (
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

      {filtered.length === 0 ? (
        <Empty
          icon="⚡"
          title="Nenhuma conta encontrada."
          text="Ajuste o filtro ou registre uma fatura de energia elétrica."
        />
      ) : (
        <div className="list">
          {filtered.map((b) => {
            const rate = getCostPerKwh(b);
            return (
              <article className="row energy-row" key={b.id ?? `${b.month}-${b.amount}`}>
                <div className="row-main">
                  <div className="row-title-line">
                    <strong>Ref. {brMonth(b.month)}</strong>
                    <span className={`flag-pill flag-${b.tariffFlag}`}>
                      {ENERGY_FLAG_LABELS[b.tariffFlag]}
                    </span>
                    <span
                      className={
                        b.paid
                          ? "status-pill status-paid"
                          : "status-pill status-open"
                      }
                    >
                      {b.paid ? "Paga" : "Aberta"}
                    </span>
                  </div>
                  <span>
                    {b.kwh} kWh
                    {rate !== null ? ` · R$ ${fmtDecimal(rate, 2)}/kWh` : ""}
                    {` · Venc. ${brDate(b.dueDate)}`}
                    {b.provider ? ` · ${b.provider}` : ""}
                  </span>
                  {b.notes && <small className="row-notes">{b.notes}</small>}
                </div>
                <div className="row-right">
                  <b>{brl(b.amount)}</b>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => onTogglePaid(b)}
                      title={b.paid ? "Marcar como em aberto" : "Marcar como paga"}
                    >
                      {b.paid ? "↺" : "✓"}
                    </button>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => setEditing(b)}
                      aria-label={`Editar fatura ${brMonth(b.month)}`}
                    >
                      ✎
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <EditEnergyModal
          bill={editing}
          close={() => setEditing(null)}
          notify={notify}
          done={async (msg) => {
            await refresh();
            setEditing(null);
            notify(msg);
          }}
        />
      )}
    </section>
  );
}

function EditEnergyModal({
  bill,
  close,
  notify,
  done,
}: {
  bill: EnergyBill;
  close: () => void;
  notify: (s: string, e?: boolean) => void;
  done: (msg: string) => void;
}) {
  const [month, setMonth] = useState(bill.month);
  const [dueDate, setDueDate] = useState(bill.dueDate);
  const [amount, setAmount] = useState(String(bill.amount));
  const [kwh, setKwh] = useState(String(bill.kwh));
  const [tariffFlag, setTariffFlag] = useState<EnergyTariffFlag>(bill.tariffFlag);
  const [paid, setPaid] = useState(bill.paid);
  const [provider, setProvider] = useState(bill.provider || "");
  const [notes, setNotes] = useState(bill.notes || "");

  return (
    <div className="modal">
      <article>
        <h2>Editar conta de energia</h2>
        <div className="form-row-2">
          <label>
            Mês ref.
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
          <label>
            Vencimento
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
        </div>
        <div className="form-row-2">
          <label>
            Valor (R$)
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Consumo (kWh)
            <input
              type="text"
              inputMode="numeric"
              value={kwh}
              onChange={(e) => setKwh(e.target.value)}
            />
          </label>
        </div>
        <fieldset>
          <legend>Bandeira</legend>
          <Chips
            values={FLAG_VALUES}
            value={tariffFlag}
            onChange={(v) => setTariffFlag(v as EnergyTariffFlag)}
            labels={ENERGY_FLAG_LABELS}
          />
        </fieldset>
        <fieldset>
          <legend>Status</legend>
          <Chips
            values={["paid", "open"]}
            value={paid ? "paid" : "open"}
            onChange={(v) => setPaid(v === "paid")}
            labels={{ paid: "Paga", open: "Em aberto" }}
          />
        </fieldset>
        <label>
          Concessionária
          <input
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          />
        </label>
        <label>
          Observações
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="actions">
          {bill.id !== undefined && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (await iosConfirm("Excluir esta conta de energia?", true)) {
                  await db.delete("energyBills", bill.id!);
                  done("Conta excluída.");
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
              const pAmount = Number(amount.replace(",", "."));
              const pKwh = Math.round(Number(kwh.replace(",", ".") || "0"));
              if (!isValidYearMonth(month) || !(pAmount > 0) || pKwh < 0) {
                return notify("Verifique os dados da conta.", true);
              }
              await db.put("energyBills", {
                ...bill,
                month,
                dueDate: isValidIsoDate(dueDate) ? dueDate : bill.dueDate,
                amount: pAmount,
                kwh: pKwh,
                tariffFlag,
                paid,
                paidDate: paid ? bill.paidDate || getTodayIso() : undefined,
                provider: provider.trim() || undefined,
                notes: notes.trim() || undefined,
              });
              done("Conta atualizada.");
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}

export function EnergyProviderView({
  bills,
  profile,
  onSaveProfile,
  notify,
}: {
  bills: EnergyBill[];
  profile: EnergyProfile;
  onSaveProfile: (next: EnergyProfile) => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const [providerName, setProviderName] = useState(profile.providerName);
  const [installationCode, setInstallationCode] = useState(
    profile.installationCode,
  );
  const [dueDay, setDueDay] = useState(String(profile.dueDay));
  const [kwhGoal, setKwhGoal] = useState(
    profile.monthlyKwhGoal ? String(profile.monthlyKwhGoal) : "",
  );
  const [budgetGoal, setBudgetGoal] = useState(
    profile.monthlyBudgetGoal ? String(profile.monthlyBudgetGoal) : "",
  );

  const metrics = useMemo(
    () => computeEnergyMetrics(bills, "Tudo", getTodayIso()),
    [bills],
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDay = Math.max(1, Math.min(31, Number(dueDay) || 10));
    const parsedKwh = kwhGoal.trim() ? Number(kwhGoal.replace(",", ".")) : null;
    const parsedBudget = budgetGoal.trim()
      ? Number(budgetGoal.replace(",", "."))
      : null;

    await onSaveProfile({
      providerName: providerName.trim(),
      installationCode: installationCode.trim(),
      dueDay: parsedDay,
      monthlyKwhGoal:
        parsedKwh !== null && Number.isFinite(parsedKwh) && parsedKwh > 0
          ? Math.round(parsedKwh)
          : null,
      monthlyBudgetGoal:
        parsedBudget !== null &&
        Number.isFinite(parsedBudget) &&
        parsedBudget > 0
          ? parsedBudget
          : null,
    });
    notify("Dados da concessionária salvos.");
  };

  const copyCode = async () => {
    if (!installationCode.trim()) return;
    try {
      await navigator.clipboard.writeText(installationCode.trim());
      notify("Código de instalação copiado.");
    } catch {
      notify("Não foi possível copiar o código.", true);
    }
  };

  return (
    <section>
      <h1>Concessionária & Metas</h1>
      <p>Deixe os dados da sua unidade consumidora sempre à mão</p>

      <form className="panel form" onSubmit={save}>
        <label>
          Concessionária de energia
          <input
            placeholder="Ex.: Enel, CPFL, Cemig, Neoenergia"
            value={providerName}
            onChange={(e) => setProviderName(e.target.value)}
          />
        </label>

        <div className="form-row-2">
          <label>
            Nº Instalação / UC
            <input
              placeholder="Opcional"
              value={installationCode}
              onChange={(e) => setInstallationCode(e.target.value)}
            />
          </label>
          <label>
            Dia usual de vencimento
            <input
              type="number"
              min={1}
              max={31}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
            />
          </label>
        </div>

        {installationCode.trim() && (
          <button type="button" className="secondary-btn" onClick={copyCode}>
            Copiar nº da instalação ({installationCode.trim()})
          </button>
        )}

        <div className="form-row-2">
          <label>
            Meta de consumo (kWh/mês)
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 250"
              value={kwhGoal}
              onChange={(e) => setKwhGoal(e.target.value)}
            />
          </label>
          <label>
            Meta de gasto (R$/mês)
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 250,00"
              value={budgetGoal}
              onChange={(e) => setBudgetGoal(e.target.value)}
            />
          </label>
        </div>

        <button type="submit" className="primary">
          Salvar dados da unidade
        </button>
      </form>

      {metrics.count > 0 && (
        <article className="stats-card">
          <div className="stats-head">
            <h2>Bandeiras registradas no histórico</h2>
          </div>
          <div className="stats-grid">
            {FLAG_VALUES.map((flag) => (
              <div className="stat-box" key={flag}>
                <span>{ENERGY_FLAG_LABELS[flag]}</span>
                <strong>{metrics.flagCounts[flag]}</strong>
                <small>
                  {metrics.flagCounts[flag] === 1 ? "fatura" : "faturas"}
                </small>
              </div>
            ))}
          </div>
        </article>
      )}
    </section>
  );
}
