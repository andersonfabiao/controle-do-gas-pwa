"use client";

import { useMemo, useState } from "react";
import {
  buildEnergyBreakdownSummary,
  computeEnergyMetrics,
  ENERGY_FLAG_LABELS,
  evaluateEnergyReminder,
  filterEnergyBillsByPeriod,
  getCostPerKwh,
  getDailyCost,
  getDailyKwh,
  hasAnyEnergyBreakdown,
  isValidIsoDate,
  isValidYearMonth,
  normalizeEnergyBreakdown,
  parseEnergisaBillText,
  sanitizeAndSortEnergyBills,
  type EnergyBill,
  type EnergyBillBreakdown,
  type EnergyProfile,
  type EnergyReminderSettings,
  type EnergyTariffFlag,
  type EnergyTariffFlagPeriod,
} from "@/lib/energy-metrics";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import {
  brDate,
  brl,
  brMonth,
  fmtDecimal,
  formatPaymentDetail,
  formatPaymentLabel,
  iosConfirm,
  normalizeInstallments,
  shortBrDate,
  shortMonthLabel,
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

type Tab = "dashboard" | "add" | "history" | "vendors" | "settings";

const FLAG_VALUES: EnergyTariffFlag[] = [
  "verde",
  "amarela",
  "vermelha1",
  "vermelha2",
];

const ENERGY_FLAG_SWATCHES: Record<EnergyTariffFlag, string> = {
  verde: "#24a148",
  amarela: "#f1c21b",
  vermelha1: "#fa4d56",
  vermelha2: "#a2191f",
};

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
  const [chartMode, setChartMode] = useState<"amount" | "kwh" | "daily">("amount");
  const [breakdownScope, setBreakdownScope] = useState<"period" | "last">("period");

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
  const lastDailyKwh = last ? getDailyKwh(last) : null;
  const lastBreakdownSummary = useMemo(
    () => (last ? buildEnergyBreakdownSummary([last]) : null),
    [last],
  );
  const activeBreakdown =
    breakdownScope === "last" && lastBreakdownSummary
      ? lastBreakdownSummary
      : metrics.breakdownSummary;
  const hasDailyChartData = useMemo(
    () => filtered.some((b) => getDailyKwh(b) !== null),
    [filtered],
  );
  const effectiveChartMode =
    chartMode === "daily" && !hasDailyChartData ? "kwh" : chartMode;

  const goalKwhPercent =
    last && profile.monthlyKwhGoal && profile.monthlyKwhGoal > 0
      ? Math.round((last.kwh / profile.monthlyKwhGoal) * 100)
      : null;
  const goalBudgetPercent =
    last && profile.monthlyBudgetGoal && profile.monthlyBudgetGoal > 0
      ? Math.round((last.amount / profile.monthlyBudgetGoal) * 100)
      : null;

  const chartPoints = useMemo(() => {
    const source =
      effectiveChartMode === "daily"
        ? filtered.filter((b) => getDailyKwh(b) !== null)
        : filtered;
    return source.map((b) => {
      const daily = getDailyKwh(b);
      return {
        key: String(b.id ?? b.month),
        label: shortMonthLabel(b.month),
        value:
          effectiveChartMode === "amount"
            ? b.amount
            : effectiveChartMode === "kwh"
              ? b.kwh
              : (daily ?? 0),
        sublabel:
          effectiveChartMode === "amount"
            ? `${b.kwh} kWh${b.billingDays ? ` (${b.billingDays}d)` : ""} · ${ENERGY_FLAG_LABELS[b.tariffFlag]}`
            : effectiveChartMode === "kwh"
              ? `${brl(b.amount)}${daily !== null ? ` · ${fmtDecimal(daily, 1)} kWh/d` : ""} · ${ENERGY_FLAG_LABELS[b.tariffFlag]}`
              : `${b.kwh} kWh em ${b.billingDays}d · ${brl(b.amount)}`,
      };
    });
  }, [filtered, effectiveChartMode]);

  const momLabel =
    metrics.momAmountDelta !== null && metrics.momAmountPercent !== null
      ? `${metrics.momAmountDelta >= 0 ? "+" : ""}${brl(metrics.momAmountDelta)} (${metrics.momAmountPercent >= 0 ? "+" : ""}${fmtDecimal(metrics.momAmountPercent, 1)}%)`
      : null;

  return (
    <section className="dashboard energy-dashboard">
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
        </div>
      </div>

      {reminderEval.active && (
        <article
          className={`reminder-banner reminder-${reminderEval.level}`}
          role="status"
        >
          <div>
            <strong className="carbon-vendor-title">
              <ControlIcon name="energy" size={16} />
              {reminderEval.title}
            </strong>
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
          icon={<ControlIcon name="energy" size={34} />}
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
                  <strong><CountUpValue value={last.amount} format={brl} /></strong>
                  <span
                    className={`flag-pill flag-${last.tariffFlag}`}
                    title="Bandeira tarifária"
                  >
                    Bandeira {ENERGY_FLAG_LABELS[last.tariffFlag]}
                  </span>
                </div>
                <p className="energy-hero-sub">
                  {last.kwh} kWh
                  {lastDailyKwh !== null
                    ? ` (${fmtDecimal(lastDailyKwh, 1)}/dia · ${last.billingDays}d)`
                    : ""}
                  {lastRate !== null
                    ? ` · R$ ${fmtDecimal(lastRate, 2)}/kWh`
                    : ""}
                  {` · Venc. ${shortBrDate(last.dueDate)}`}
                  {last.mode
                    ? ` · ${formatPaymentLabel(last.mode, last.installments)}`
                    : ""}
                </p>
                {typeof last.previousReading === "number" &&
                  typeof last.meterReading === "number" && (
                    <p className="energy-hero-meta">
                      Medidor: {last.previousReading.toLocaleString("pt-BR")} →{" "}
                      {last.meterReading.toLocaleString("pt-BR")} kWh
                      {last.readingDate
                        ? ` · Leitura ${shortBrDate(last.readingDate)}`
                        : ""}
                    </p>
                  )}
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
                  ? <CountUpValue value={metrics.averageAmount} format={brl} />
                  : "—"}
              </strong>
              <small>
                {metrics.averageDailyCost !== null
                  ? `${brl(metrics.averageDailyCost)}/dia · ${metrics.count} ${metrics.count === 1 ? "fatura" : "faturas"}`
                  : `${metrics.count} ${metrics.count === 1 ? "fatura" : "faturas"} no período`}
              </small>
            </article>

            <article className="kpi">
              <span>Consumo médio</span>
              <strong>
                {metrics.averageKwh !== null
                  ? <CountUpValue value={metrics.averageKwh} format={(n) => `${Math.round(n)} kWh`} />
                  : "—"}
              </strong>
              <small>
                {metrics.averageDailyKwh !== null
                  ? `${fmtDecimal(metrics.averageDailyKwh, 1)} kWh/dia · total: ${metrics.totalKwh.toLocaleString("pt-BR")}`
                  : metrics.totalKwh > 0
                    ? `total: ${metrics.totalKwh.toLocaleString("pt-BR")} kWh`
                    : "informe os kWh"}
              </small>
            </article>

            <article className="kpi">
              <span>Custo médio / kWh</span>
              <strong>
                {metrics.averageCostPerKwh !== null
                  ? <CountUpValue value={metrics.averageCostPerKwh} format={(n) => `R$ ${fmtDecimal(n, 2)}`} />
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
              <strong><CountUpValue value={metrics.totalSpent} format={brl} /></strong>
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
                  ? <CountUpValue value={metrics.momAmountPercent} format={(n) => `${n >= 0 ? "+" : ""}${fmtDecimal(n, 1)}%`} />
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
                  ? <CountUpValue value={metrics.unpaidTotal} format={brl} />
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
              effectiveChartMode === "amount"
                ? "Evolução da conta (R$)"
                : effectiveChartMode === "kwh"
                  ? "Evolução do consumo (kWh)"
                  : "Consumo médio diário (kWh/dia)"
            }
            subtitle={`${period} · Toque nos pontos para inspecionar`}
            points={chartPoints}
            formatValue={(v) =>
              effectiveChartMode === "amount"
                ? brl(v)
                : effectiveChartMode === "kwh"
                  ? `${Math.round(v)} kWh`
                  : `${fmtDecimal(v, 1)} kWh/d`
            }
            gradientId="energyChartGrad"
            headerExtra={
              <Chips
                values={
                  hasDailyChartData
                    ? ["amount", "kwh", "daily"]
                    : ["amount", "kwh"]
                }
                value={effectiveChartMode}
                onChange={(v) =>
                  setChartMode(v as "amount" | "kwh" | "daily")
                }
                labels={{ amount: "R$", kwh: "kWh", daily: "kWh/d" }}
              />
            }
          />

          {activeBreakdown && activeBreakdown.items.length > 0 && (
            <article className="stats-card energy-breakdown-card">
              <div className="stats-head">
                <div>
                  <h2>Composição da fatura</h2>
                  <p className="energy-breakdown-sub">
                    {breakdownScope === "last" && last
                      ? `Ref. ${brMonth(last.month)} · ${brl(activeBreakdown.totalAmount)}`
                      : `${activeBreakdown.billsWithBreakdown} ${activeBreakdown.billsWithBreakdown === 1 ? "fatura" : "faturas"} com detalhamento · ${brl(activeBreakdown.totalAmount)}`}
                  </p>
                </div>
                {lastBreakdownSummary && metrics.count > 1 && (
                  <Chips
                    values={["period", "last"]}
                    value={breakdownScope}
                    onChange={(v) => setBreakdownScope(v as "period" | "last")}
                    labels={{ period: period, last: "Última" }}
                  />
                )}
              </div>

              <div className="breakdown-list">
                {activeBreakdown.items.map((item) => (
                  <div className="breakdown-row" key={item.key}>
                    <div className="breakdown-row-head">
                      <span>{item.label}</span>
                      <b className={item.isCredit ? "text-good" : ""}>
                        {brl(item.amount)}
                        <small>
                          ({item.isCredit ? "-" : ""}
                          {fmtDecimal(item.percent, 1)}%)
                        </small>
                      </b>
                    </div>
                    <div className="progress-track">
                      <div
                        className={`progress-fill energy-bd-${item.key}`}
                        style={{
                          width: `${Math.min(100, Math.max(2, item.percent))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className="energy-breakdown-footnote">
                Impostos + Iluminação pública somam{" "}
                <b>
                  {brl(
                    activeBreakdown.taxesTotal +
                      activeBreakdown.publicLightingTotal,
                  )}
                </b>{" "}
                (
                {fmtDecimal(
                  activeBreakdown.taxesPercent +
                    activeBreakdown.publicLightingPercent,
                  1,
                )}
                % da conta)
                {activeBreakdown.otherServicesTotal < -0.01
                  ? ` · Créditos/bônus abatidos: ${brl(Math.abs(activeBreakdown.otherServicesTotal))}`
                  : ""}
                .
              </p>
            </article>
          )}
        </>
      )}
    </section>
  );
}

function parseOptionalDecimal(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseOptionalInt(value: string): number | null {
  const n = parseOptionalDecimal(value);
  return n !== null ? Math.round(n) : null;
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
  const [payMode, setPayMode] = useState("");
  const [installments, setInstallments] = useState<number | undefined>(
    undefined,
  );
  const [provider, setProvider] = useState(
    profile.providerName || last?.provider || "",
  );
  const [meterReading, setMeterReading] = useState("");
  const [previousReading, setPreviousReading] = useState("");
  const [previousReadingDate, setPreviousReadingDate] = useState("");
  const [readingDate, setReadingDate] = useState("");
  const [billingDays, setBillingDays] = useState("");
  const [energyPurchase, setEnergyPurchase] = useState("");
  const [distribution, setDistribution] = useState("");
  const [transmission, setTransmission] = useState("");
  const [sectorCharges, setSectorCharges] = useState("");
  const [taxes, setTaxes] = useState("");
  const [publicLighting, setPublicLighting] = useState("");
  const [otherServices, setOtherServices] = useState("");
  const [tariffFlagPeriods, setTariffFlagPeriods] = useState<
    EnergyTariffFlagPeriod[]
  >([]);
  const [notes, setNotes] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const parsedAmount = Number(amount.replace(",", "."));
  const parsedKwh = Number(kwh.replace(",", "."));
  const parsedDays = parseOptionalInt(billingDays);
  const previewRate =
    parsedAmount > 0 && parsedKwh > 0 ? parsedAmount / parsedKwh : null;
  const previewDailyKwh =
    parsedKwh > 0 && parsedDays !== null && parsedDays > 0
      ? parsedKwh / parsedDays
      : null;

  const handleMonthChange = (nextMonth: string) => {
    setMonth(nextMonth);
    if (isValidYearMonth(nextMonth)) {
      setDueDate(defaultDueDateForMonth(nextMonth, profile.dueDay));
    }
  };

  const applyEnergisaPaste = () => {
    const parsed = parseEnergisaBillText(pasteText);
    if (!parsed) {
      return notify(
        "Não foi possível reconhecer os dados. Cole o bloco 'Entenda seu consumo' da Energisa.",
        true,
      );
    }
    if (parsed.month) {
      setMonth(parsed.month);
      setDueDate(defaultDueDateForMonth(parsed.month, profile.dueDay));
    }
    setAmount(String(parsed.amount).replace(".", ","));
    setKwh(String(parsed.kwh));
    setTariffFlag(parsed.tariffFlag);
    setTariffFlagPeriods(parsed.tariffFlagPeriods);
    setProvider(parsed.provider);
    setMeterReading(
      parsed.meterReading !== null ? String(parsed.meterReading) : "",
    );
    setPreviousReading(
      parsed.previousReading !== null ? String(parsed.previousReading) : "",
    );
    setPreviousReadingDate(parsed.previousReadingDate ?? "");
    setReadingDate(parsed.readingDate ?? "");
    setBillingDays(
      parsed.billingDays !== null ? String(parsed.billingDays) : "",
    );
    setEnergyPurchase(
      parsed.breakdown.energyPurchase !== undefined &&
        parsed.breakdown.energyPurchase !== null
        ? String(parsed.breakdown.energyPurchase).replace(".", ",")
        : "",
    );
    setDistribution(
      parsed.breakdown.distribution !== undefined &&
        parsed.breakdown.distribution !== null
        ? String(parsed.breakdown.distribution).replace(".", ",")
        : "",
    );
    setTransmission(
      parsed.breakdown.transmission !== undefined &&
        parsed.breakdown.transmission !== null
        ? String(parsed.breakdown.transmission).replace(".", ",")
        : "",
    );
    setSectorCharges(
      parsed.breakdown.sectorCharges !== undefined &&
        parsed.breakdown.sectorCharges !== null
        ? String(parsed.breakdown.sectorCharges).replace(".", ",")
        : "",
    );
    setTaxes(
      parsed.breakdown.taxes !== undefined && parsed.breakdown.taxes !== null
        ? String(parsed.breakdown.taxes).replace(".", ",")
        : "",
    );
    setPublicLighting(
      parsed.breakdown.publicLighting !== undefined &&
        parsed.breakdown.publicLighting !== null
        ? String(parsed.breakdown.publicLighting).replace(".", ",")
        : "",
    );
    setOtherServices(
      parsed.breakdown.otherServices !== undefined &&
        parsed.breakdown.otherServices !== null
        ? String(parsed.breakdown.otherServices).replace(".", ",")
        : "",
    );
    setPasteText("");
    setPasteOpen(false);
    notify("Campos preenchidos com os dados da Energisa.");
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
    const parsedMeter = parseOptionalInt(meterReading);
    const parsedPrevMeter = parseOptionalInt(previousReading);
    const breakdown = normalizeEnergyBreakdown({
      energyPurchase: parseOptionalDecimal(energyPurchase),
      distribution: parseOptionalDecimal(distribution),
      transmission: parseOptionalDecimal(transmission),
      sectorCharges: parseOptionalDecimal(sectorCharges),
      taxes: parseOptionalDecimal(taxes),
      publicLighting: parseOptionalDecimal(publicLighting),
      otherServices: parseOptionalDecimal(otherServices),
    } satisfies EnergyBillBreakdown);

    const safeMode = payMode.trim();
    const safeInstallments = normalizeInstallments(safeMode, installments);

    await db.put("energyBills", {
      month,
      dueDate: safeDue,
      paid,
      paidDate: paid ? getTodayIso() : undefined,
      kwh: safeKwh,
      amount: parsedAmount,
      tariffFlag,
      provider: provider.trim() || undefined,
      ...(safeMode ? { mode: safeMode } : {}),
      ...(safeInstallments !== undefined
        ? { installments: safeInstallments }
        : {}),
      meterReading:
        parsedMeter !== null && parsedMeter > 0 ? parsedMeter : null,
      ...(parsedPrevMeter !== null && parsedPrevMeter >= 0
        ? { previousReading: parsedPrevMeter }
        : {}),
      ...(previousReadingDate && isValidIsoDate(previousReadingDate)
        ? { previousReadingDate }
        : {}),
      ...(readingDate && isValidIsoDate(readingDate) ? { readingDate } : {}),
      ...(parsedDays !== null && parsedDays > 0
        ? { billingDays: parsedDays }
        : {}),
      ...(breakdown ? { breakdown } : {}),
      ...(tariffFlagPeriods.length > 0 ? { tariffFlagPeriods } : {}),
      notes: notes.trim() || undefined,
    } satisfies EnergyBill);

    setAmount("");
    setKwh("");
    setMeterReading("");
    setPreviousReading("");
    setPreviousReadingDate("");
    setReadingDate("");
    setBillingDays("");
    setEnergyPurchase("");
    setDistribution("");
    setTransmission("");
    setSectorCharges("");
    setTaxes("");
    setPublicLighting("");
    setOtherServices("");
    setTariffFlagPeriods([]);
    setPayMode("");
    setInstallments(undefined);
    setNotes("");
    await refresh();
    notify("Conta de energia registrada.");
  };

  return (
    <section>
      <h1>Registrar energia</h1>
      <p>Informe o mês, consumo em kWh, valor e bandeira da fatura</p>

      <div className="energy-paste-bar">
        <button
          type="button"
          className="secondary-btn"
          onClick={() => setPasteOpen((prev) => !prev)}
        >
          {pasteOpen
            ? "Fechar importação rápida"
            : "Colar detalhes da Energisa"}
        </button>
      </div>

      {pasteOpen && (
        <div className="panel energy-paste-panel">
          <label>
            Cole o texto &ldquo;Entenda seu consumo&rdquo; do site da Energisa
            <textarea
              rows={5}
              placeholder="Entenda seu consumo&#10;R$297.06&#10;307Kwh&#10;..."
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
          </label>
          <div className="energy-paste-actions">
            <button
              type="button"
              className="primary"
              onClick={applyEnergisaPaste}
            >
              Preencher campos
            </button>
          </div>
        </div>
      )}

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

        {(previewRate !== null || previewDailyKwh !== null) && (
          <div className="form-live-preview">
            <span>
              {previewDailyKwh !== null
                ? `Média diária: ${fmtDecimal(previewDailyKwh, 1)} kWh/dia`
                : "Tarifa efetiva estimada"}
            </span>
            <strong>
              {previewRate !== null
                ? `R$ ${fmtDecimal(previewRate, 2)} / kWh`
                : `${fmtDecimal(previewDailyKwh ?? 0, 1)} kWh/dia`}
            </strong>
          </div>
        )}

        <fieldset>
          <legend>Bandeira tarifária</legend>
          <Chips
            variant="grid"
            values={FLAG_VALUES}
            value={tariffFlag}
            onChange={(v) => setTariffFlag(v as EnergyTariffFlag)}
            labels={ENERGY_FLAG_LABELS}
            swatches={ENERGY_FLAG_SWATCHES}
          />
        </fieldset>

        <fieldset>
          <legend>Situação da fatura</legend>
          <Chips
            variant="grid"
            values={["paid", "open"]}
            value={paid ? "paid" : "open"}
            onChange={(v) => setPaid(v === "paid")}
            labels={{ paid: "Paga", open: "Em aberto" }}
          />
        </fieldset>

        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={parsedAmount}
          optional
        />

        <div className="form-row-2">
          <label>
            Concessionária (opcional)
            <input
              type="text"
              placeholder="Ex.: Energisa, Enel, CPFL"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
          </label>
          <label>
            Leitura atual (opcional)
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 14820"
              value={meterReading}
              onChange={(e) => setMeterReading(e.target.value)}
            />
          </label>
        </div>

        <details className="energy-extra-details">
          <summary>Ciclo de leitura e composição da fatura (opcional)</summary>
          <div className="form-row-3">
            <label>
              Dias do ciclo
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex.: 30"
                value={billingDays}
                onChange={(e) => setBillingDays(e.target.value)}
              />
            </label>
            <label>
              Leitura anterior
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex.: 13787"
                value={previousReading}
                onChange={(e) => setPreviousReading(e.target.value)}
              />
            </label>
            <label>
              Data da leitura
              <input
                type="date"
                value={readingDate}
                onChange={(e) => setReadingDate(e.target.value)}
              />
            </label>
          </div>
          <div className="form-row-2">
            <label>
              Compra de energia (R$)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={energyPurchase}
                onChange={(e) => setEnergyPurchase(e.target.value)}
              />
            </label>
            <label>
              Distribuição (R$)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={distribution}
                onChange={(e) => setDistribution(e.target.value)}
              />
            </label>
          </div>
          <div className="form-row-2">
            <label>
              Transmissão (R$)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={transmission}
                onChange={(e) => setTransmission(e.target.value)}
              />
            </label>
            <label>
              Encargos setoriais (R$)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={sectorCharges}
                onChange={(e) => setSectorCharges(e.target.value)}
              />
            </label>
          </div>
          <div className="form-row-3">
            <label>
              Impostos (R$)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={taxes}
                onChange={(e) => setTaxes(e.target.value)}
              />
            </label>
            <label>
              Ilum. pública (R$)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={publicLighting}
                onChange={(e) => setPublicLighting(e.target.value)}
              />
            </label>
            <label>
              Outros/Crédito (R$)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={otherServices}
                onChange={(e) => setOtherServices(e.target.value)}
              />
            </label>
          </div>
        </details>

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
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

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
    <section className="history-page">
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
          icon={<ControlIcon name="energy" size={34} />}
          title="Nenhuma conta encontrada."
          text="Ajuste o filtro ou registre uma fatura de energia elétrica."
        />
      ) : (
        <div className="list">
          {filtered.map((b) => {
            const rowKey = String(b.id ?? `${b.month}-${b.amount}`);
            const rate = getCostPerKwh(b);
            const dailyKwh = getDailyKwh(b);
            const dailyCost = getDailyCost(b);
            const billBreakdown = buildEnergyBreakdownSummary([b]);
            const hasExtra =
              Boolean(billBreakdown) ||
              Boolean(b.mode) ||
              typeof b.billingDays === "number" ||
              typeof b.previousReading === "number" ||
              (b.tariffFlagPeriods && b.tariffFlagPeriods.length > 0);
            const isExpanded = expandedKey === rowKey;

            return (
              <article
                className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                key={rowKey}
              >
                <div className="energy-row-header">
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
                      {dailyKwh !== null
                        ? ` (${fmtDecimal(dailyKwh, 1)}/d · ${b.billingDays}d)`
                        : ""}
                      {rate !== null ? ` · R$ ${fmtDecimal(rate, 2)}/kWh` : ""}
                      {` · Venc. ${brDate(b.dueDate)}`}
                      {b.provider ? ` · ${b.provider}` : ""}
                      {b.mode
                        ? ` · ${formatPaymentLabel(b.mode, b.installments)}`
                        : ""}
                    </span>
                    {b.notes && <small className="row-notes">{b.notes}</small>}
                  </div>
                  <div className="row-right">
                    <b>{brl(b.amount)}</b>
                    <div className="row-actions">
                      {hasExtra && (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            setExpandedKey(isExpanded ? null : rowKey)
                          }
                          title={
                            isExpanded ? "Ocultar detalhes" : "Ver composição"
                          }
                          aria-expanded={isExpanded}
                          aria-label={`Detalhes da fatura ${brMonth(b.month)}`}
                        >
                          {isExpanded ? "▴" : "▾"}
                        </button>
                      )}
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => onTogglePaid(b)}
                        title={
                          b.paid
                            ? "Marcar como em aberto"
                            : "Marcar como paga"
                        }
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
                </div>

                {isExpanded && (
                  <div className="energy-row-detail">
                    {(typeof b.previousReading === "number" ||
                      typeof b.meterReading === "number" ||
                      typeof b.billingDays === "number" ||
                      Boolean(b.mode)) && (
                      <div className="energy-detail-meta">
                        {b.mode && (
                          <span>
                            Pagamento:{" "}
                            <b>
                              {formatPaymentDetail(
                                b.mode,
                                b.installments,
                                b.amount,
                              )}
                            </b>
                          </span>
                        )}
                        {typeof b.previousReading === "number" &&
                          typeof b.meterReading === "number" && (
                            <span>
                              Medidor:{" "}
                              <b>
                                {b.previousReading.toLocaleString("pt-BR")} →{" "}
                                {b.meterReading.toLocaleString("pt-BR")} kWh
                              </b>
                            </span>
                          )}
                        {b.previousReadingDate && b.readingDate && (
                          <span>
                            Leitura:{" "}
                            <b>
                              {shortBrDate(b.previousReadingDate)} a{" "}
                              {shortBrDate(b.readingDate)}
                            </b>
                          </span>
                        )}
                        {dailyCost !== null && (
                          <span>
                            Custo/dia: <b>{brl(dailyCost)}</b>
                          </span>
                        )}
                      </div>
                    )}

                    {b.tariffFlagPeriods && b.tariffFlagPeriods.length > 0 && (
                      <div className="energy-flag-periods">
                        {b.tariffFlagPeriods.map((fp, idx) => (
                          <span
                            key={`${fp.startDate}-${fp.endDate}-${idx}`}
                            className={`flag-pill flag-${fp.flag}`}
                          >
                            {ENERGY_FLAG_LABELS[fp.flag]}{" "}
                            {shortBrDate(fp.startDate)}–
                            {shortBrDate(fp.endDate)}
                          </span>
                        ))}
                      </div>
                    )}

                    {billBreakdown && hasAnyEnergyBreakdown(b.breakdown) && (
                      <div className="energy-detail-breakdown">
                        {billBreakdown.items.map((item) => (
                          <div className="energy-detail-line" key={item.key}>
                            <span>{item.label}</span>
                            <b className={item.isCredit ? "text-good" : ""}>
                              {brl(item.amount)}{" "}
                              <small>
                                ({item.isCredit ? "-" : ""}
                                {fmtDecimal(item.percent, 1)}%)
                              </small>
                            </b>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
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
  const [payMode, setPayMode] = useState(bill.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(bill.mode, bill.installments),
  );
  const [provider, setProvider] = useState(bill.provider || "");
  const [meterReading, setMeterReading] = useState(
    bill.meterReading ? String(bill.meterReading) : "",
  );
  const [previousReading, setPreviousReading] = useState(
    bill.previousReading !== undefined && bill.previousReading !== null
      ? String(bill.previousReading)
      : "",
  );
  const [billingDays, setBillingDays] = useState(
    bill.billingDays ? String(bill.billingDays) : "",
  );
  const [readingDate, setReadingDate] = useState(bill.readingDate || "");
  const [taxes, setTaxes] = useState(
    bill.breakdown?.taxes !== undefined && bill.breakdown?.taxes !== null
      ? String(bill.breakdown.taxes)
      : "",
  );
  const [publicLighting, setPublicLighting] = useState(
    bill.breakdown?.publicLighting !== undefined &&
      bill.breakdown?.publicLighting !== null
      ? String(bill.breakdown.publicLighting)
      : "",
  );
  const [otherServices, setOtherServices] = useState(
    bill.breakdown?.otherServices !== undefined &&
      bill.breakdown?.otherServices !== null
      ? String(bill.breakdown.otherServices)
      : "",
  );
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
            variant="grid"
            values={FLAG_VALUES}
            value={tariffFlag}
            onChange={(v) => setTariffFlag(v as EnergyTariffFlag)}
            labels={ENERGY_FLAG_LABELS}
            swatches={ENERGY_FLAG_SWATCHES}
          />
        </fieldset>
        <fieldset>
          <legend>Status</legend>
          <Chips
            variant="grid"
            values={["paid", "open"]}
            value={paid ? "paid" : "open"}
            onChange={(v) => setPaid(v === "paid")}
            labels={{ paid: "Paga", open: "Em aberto" }}
          />
        </fieldset>
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={Number(amount.replace(",", "."))}
          optional
        />
        <label>
          Concessionária
          <input
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          />
        </label>
        <details className="energy-extra-details">
          <summary>Ciclo de leitura e impostos</summary>
          <div className="form-row-3">
            <label>
              Dias
              <input
                type="text"
                inputMode="numeric"
                value={billingDays}
                onChange={(e) => setBillingDays(e.target.value)}
              />
            </label>
            <label>
              Leit. ant.
              <input
                type="text"
                inputMode="numeric"
                value={previousReading}
                onChange={(e) => setPreviousReading(e.target.value)}
              />
            </label>
            <label>
              Leit. atual
              <input
                type="text"
                inputMode="numeric"
                value={meterReading}
                onChange={(e) => setMeterReading(e.target.value)}
              />
            </label>
          </div>
          <div className="form-row-2">
            <label>
              Data leitura
              <input
                type="date"
                value={readingDate}
                onChange={(e) => setReadingDate(e.target.value)}
              />
            </label>
            <label>
              Impostos (R$)
              <input
                type="text"
                inputMode="decimal"
                value={taxes}
                onChange={(e) => setTaxes(e.target.value)}
              />
            </label>
          </div>
          <div className="form-row-2">
            <label>
              Ilum. pública (R$)
              <input
                type="text"
                inputMode="decimal"
                value={publicLighting}
                onChange={(e) => setPublicLighting(e.target.value)}
              />
            </label>
            <label>
              Outros/Crédito (R$)
              <input
                type="text"
                inputMode="decimal"
                value={otherServices}
                onChange={(e) => setOtherServices(e.target.value)}
              />
            </label>
          </div>
        </details>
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
              const pMeter = parseOptionalInt(meterReading);
              const pPrev = parseOptionalInt(previousReading);
              const pDays = parseOptionalInt(billingDays);
              const nextBreakdown = normalizeEnergyBreakdown({
                ...bill.breakdown,
                taxes: parseOptionalDecimal(taxes),
                publicLighting: parseOptionalDecimal(publicLighting),
                otherServices: parseOptionalDecimal(otherServices),
              });
              const safeMode = payMode.trim();
              const safeInstallments = normalizeInstallments(
                safeMode,
                installments,
              );
              const nextBill: EnergyBill = {
                ...bill,
                month,
                dueDate: isValidIsoDate(dueDate) ? dueDate : bill.dueDate,
                amount: pAmount,
                kwh: pKwh,
                tariffFlag,
                paid,
                paidDate: paid ? bill.paidDate || getTodayIso() : undefined,
                provider: provider.trim() || undefined,
                meterReading: pMeter !== null && pMeter > 0 ? pMeter : null,
                previousReading: pPrev !== null && pPrev >= 0 ? pPrev : null,
                billingDays: pDays !== null && pDays > 0 ? pDays : null,
                readingDate:
                  readingDate && isValidIsoDate(readingDate)
                    ? readingDate
                    : undefined,
                breakdown: nextBreakdown,
                notes: notes.trim() || undefined,
              };
              if (safeMode) {
                nextBill.mode = safeMode;
              } else {
                delete nextBill.mode;
              }
              if (safeInstallments !== undefined) {
                nextBill.installments = safeInstallments;
              } else {
                delete nextBill.installments;
              }
              await db.put("energyBills", nextBill);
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
