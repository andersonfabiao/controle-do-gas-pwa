export type EnergyTariffFlag = "verde" | "amarela" | "vermelha1" | "vermelha2";

export type EnergyPeriodOption = "6 meses" | "1 ano" | "Tudo";

export type EnergyBill = {
  id?: number;
  /** Mês de referência no formato YYYY-MM */
  month: string;
  /** Data de vencimento no formato YYYY-MM-DD */
  dueDate: string;
  /** Se a conta já foi paga */
  paid: boolean;
  /** Data de pagamento opcional no formato YYYY-MM-DD */
  paidDate?: string;
  /** Consumo em kWh */
  kwh: number;
  /** Valor total da fatura em R$ */
  amount: number;
  /** Bandeira tarifária */
  tariffFlag: EnergyTariffFlag;
  /** Concessionária (ex.: Enel, CPFL, Cemig) */
  provider?: string;
  /** Leitura do medidor (opcional) */
  meterReading?: number | null;
  /** Observações */
  notes?: string;
};

export type EnergyProfile = {
  providerName: string;
  installationCode: string;
  dueDay: number;
  monthlyKwhGoal: number | null;
  monthlyBudgetGoal: number | null;
};

export type EnergyReminderSettings = {
  enabled: boolean;
  leadDays: number;
};

export type EnergyReminderEvaluation = {
  active: boolean;
  level: "none" | "soon" | "due" | "overdue";
  reminderDate: string | null;
  targetDueDate: string | null;
  title: string;
  detail: string;
};

export type EnergyMetrics = {
  count: number;
  lastBill: EnergyBill | null;
  previousBill: EnergyBill | null;
  totalSpent: number;
  totalKwh: number;
  averageAmount: number | null;
  averageKwh: number | null;
  averageCostPerKwh: number | null;
  minAmount: number | null;
  maxAmount: number | null;
  minKwh: number | null;
  maxKwh: number | null;
  momAmountDelta: number | null;
  momAmountPercent: number | null;
  momKwhDelta: number | null;
  momKwhPercent: number | null;
  yoyComparison: {
    current: EnergyBill;
    lastYear: EnergyBill;
    amountDelta: number;
    amountPercent: number;
    kwhDelta: number;
    kwhPercent: number;
  } | null;
  unpaidBills: EnergyBill[];
  unpaidTotal: number;
  flagCounts: Record<EnergyTariffFlag, number>;
};

export const ENERGY_FLAG_LABELS: Record<EnergyTariffFlag, string> = {
  verde: "Verde",
  amarela: "Amarela",
  vermelha1: "Vermelha P1",
  vermelha2: "Vermelha P2",
};

export const DEFAULT_ENERGY_PROFILE: EnergyProfile = {
  providerName: "",
  installationCode: "",
  dueDay: 10,
  monthlyKwhGoal: null,
  monthlyBudgetGoal: null,
};

export const DEFAULT_ENERGY_REMINDER: EnergyReminderSettings = {
  enabled: true,
  leadDays: 5,
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return (
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
}

export function isValidYearMonth(value: string): boolean {
  if (!YEAR_MONTH_RE.test(value)) return false;
  const [, m] = value.split("-").map(Number);
  return m >= 1 && m <= 12;
}

function parseCivilDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(iso: string, days: number): string {
  const date = parseCivilDate(iso);
  date.setDate(date.getDate() + days);
  return formatIsoDate(date);
}

function daysBetween(startIso: string, endIso: string): number {
  const start = parseCivilDate(startIso);
  const end = parseCivilDate(endIso);
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

function getTodayIso(now: Date = new Date()): string {
  return formatIsoDate(now);
}

function formatBrDate(iso: string): string {
  return iso ? iso.split("-").reverse().join("/") : "";
}

function formatBrMonth(ym: string): string {
  if (!ym || !ym.includes("-")) return "";
  const [y, m] = ym.split("-");
  return `${m}/${y}`;
}

function formatBrl(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

function escapeCsvCell(value: string): string {
  const clean = value.replace(/\r?\n/g, " ");
  const formulaSafe = /^[=+\-@]/.test(clean) ? `'${clean}` : clean;
  if (/[;"]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clampDayInMonth(year: number, monthIndex0: number, day: number): string {
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const safeDay = Math.max(1, Math.min(lastDay, Math.round(day)));
  return formatIsoDate(new Date(year, monthIndex0, safeDay));
}

export function normalizeEnergyProfile(raw: unknown): EnergyProfile {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_ENERGY_PROFILE };
  }
  const obj = raw as Partial<EnergyProfile>;
  return {
    providerName:
      typeof obj.providerName === "string" ? obj.providerName.trim() : "",
    installationCode:
      typeof obj.installationCode === "string"
        ? obj.installationCode.trim()
        : "",
    dueDay:
      typeof obj.dueDay === "number" &&
      Number.isFinite(obj.dueDay) &&
      obj.dueDay >= 1 &&
      obj.dueDay <= 31
        ? Math.round(obj.dueDay)
        : DEFAULT_ENERGY_PROFILE.dueDay,
    monthlyKwhGoal:
      typeof obj.monthlyKwhGoal === "number" &&
      Number.isFinite(obj.monthlyKwhGoal) &&
      obj.monthlyKwhGoal > 0
        ? obj.monthlyKwhGoal
        : null,
    monthlyBudgetGoal:
      typeof obj.monthlyBudgetGoal === "number" &&
      Number.isFinite(obj.monthlyBudgetGoal) &&
      obj.monthlyBudgetGoal > 0
        ? obj.monthlyBudgetGoal
        : null,
  };
}

export function getCostPerKwh(bill: EnergyBill): number | null {
  if (
    typeof bill.kwh !== "number" ||
    !Number.isFinite(bill.kwh) ||
    bill.kwh <= 0 ||
    typeof bill.amount !== "number" ||
    !Number.isFinite(bill.amount) ||
    bill.amount <= 0
  ) {
    return null;
  }
  return bill.amount / bill.kwh;
}

export function sanitizeAndSortEnergyBills(bills: EnergyBill[]): EnergyBill[] {
  return bills
    .filter(
      (b) =>
        typeof b?.month === "string" &&
        isValidYearMonth(b.month) &&
        typeof b?.amount === "number" &&
        Number.isFinite(b.amount) &&
        b.amount > 0 &&
        typeof b?.kwh === "number" &&
        Number.isFinite(b.kwh) &&
        b.kwh >= 0,
    )
    .map((b): EnergyBill => {
      const tariffFlag: EnergyTariffFlag =
        b.tariffFlag === "amarela" ||
        b.tariffFlag === "vermelha1" ||
        b.tariffFlag === "vermelha2"
          ? b.tariffFlag
          : "verde";
      return {
        ...b,
        dueDate: isValidIsoDate(b.dueDate) ? b.dueDate : `${b.month}-10`,
        paid: Boolean(b.paid),
        tariffFlag,
      };
    })
    .sort((a, b) => {
      const mDiff = a.month.localeCompare(b.month);
      if (mDiff !== 0) return mDiff;
      const dDiff = a.dueDate.localeCompare(b.dueDate);
      if (dDiff !== 0) return dDiff;
      return (a.id ?? 0) - (b.id ?? 0);
    });
}

export function filterEnergyBillsByPeriod(
  bills: EnergyBill[],
  period: EnergyPeriodOption,
  referenceDate: string = getTodayIso(),
): EnergyBill[] {
  const sorted = sanitizeAndSortEnergyBills(bills);
  if (period === "Tudo") return sorted;

  const months = period === "6 meses" ? 6 : 12;
  const cutoff = parseCivilDate(referenceDate);
  cutoff.setMonth(cutoff.getMonth() - months + 1);
  const cutoffYm = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}`;

  return sorted.filter((b) => b.month >= cutoffYm);
}

export function computeEnergyMetrics(
  bills: EnergyBill[],
  period: EnergyPeriodOption,
  referenceDate: string = getTodayIso(),
): EnergyMetrics {
  const allSorted = sanitizeAndSortEnergyBills(bills);
  const filtered = filterEnergyBillsByPeriod(allSorted, period, referenceDate);

  const unpaidBills = allSorted.filter((b) => !b.paid);
  const unpaidTotal = unpaidBills.reduce((s, b) => s + b.amount, 0);

  const flagCounts: Record<EnergyTariffFlag, number> = {
    verde: 0,
    amarela: 0,
    vermelha1: 0,
    vermelha2: 0,
  };

  for (const b of filtered) {
    flagCounts[b.tariffFlag] += 1;
  }

  if (filtered.length === 0) {
    return {
      count: 0,
      lastBill: null,
      previousBill: null,
      totalSpent: 0,
      totalKwh: 0,
      averageAmount: null,
      averageKwh: null,
      averageCostPerKwh: null,
      minAmount: null,
      maxAmount: null,
      minKwh: null,
      maxKwh: null,
      momAmountDelta: null,
      momAmountPercent: null,
      momKwhDelta: null,
      momKwhPercent: null,
      yoyComparison: null,
      unpaidBills,
      unpaidTotal,
      flagCounts,
    };
  }

  const lastBill = filtered[filtered.length - 1];
  const previousBill = filtered.length >= 2 ? filtered[filtered.length - 2] : null;
  const totalSpent = filtered.reduce((s, b) => s + b.amount, 0);
  const totalKwh = filtered.reduce((s, b) => s + b.kwh, 0);
  const averageAmount = totalSpent / filtered.length;
  const billsWithKwh = filtered.filter((b) => b.kwh > 0);
  const averageKwh =
    billsWithKwh.length > 0
      ? billsWithKwh.reduce((s, b) => s + b.kwh, 0) / billsWithKwh.length
      : null;
  const averageCostPerKwh =
    totalKwh > 0
      ? billsWithKwh.reduce((s, b) => s + b.amount, 0) / totalKwh
      : null;

  const amounts = filtered.map((b) => b.amount);
  const kwhValues = billsWithKwh.map((b) => b.kwh);

  const momAmountDelta = previousBill ? lastBill.amount - previousBill.amount : null;
  const momAmountPercent =
    previousBill && previousBill.amount > 0
      ? ((lastBill.amount - previousBill.amount) / previousBill.amount) * 100
      : null;

  const momKwhDelta =
    previousBill && previousBill.kwh > 0 && lastBill.kwh > 0
      ? lastBill.kwh - previousBill.kwh
      : null;
  const momKwhPercent =
    previousBill && previousBill.kwh > 0 && lastBill.kwh > 0
      ? ((lastBill.kwh - previousBill.kwh) / previousBill.kwh) * 100
      : null;

  const [lastYearNum, lastMonthStr] = lastBill.month.split("-");
  const prevYearMonth = `${Number(lastYearNum) - 1}-${lastMonthStr}`;
  const sameMonthLastYear = allSorted.find((b) => b.month === prevYearMonth) ?? null;

  const yoyComparison =
    sameMonthLastYear && sameMonthLastYear.amount > 0
      ? {
          current: lastBill,
          lastYear: sameMonthLastYear,
          amountDelta: lastBill.amount - sameMonthLastYear.amount,
          amountPercent:
            ((lastBill.amount - sameMonthLastYear.amount) /
              sameMonthLastYear.amount) *
            100,
          kwhDelta: lastBill.kwh - sameMonthLastYear.kwh,
          kwhPercent:
            sameMonthLastYear.kwh > 0
              ? ((lastBill.kwh - sameMonthLastYear.kwh) /
                  sameMonthLastYear.kwh) *
                100
              : 0,
        }
      : null;

  return {
    count: filtered.length,
    lastBill,
    previousBill,
    totalSpent,
    totalKwh,
    averageAmount,
    averageKwh,
    averageCostPerKwh,
    minAmount: Math.min(...amounts),
    maxAmount: Math.max(...amounts),
    minKwh: kwhValues.length > 0 ? Math.min(...kwhValues) : null,
    maxKwh: kwhValues.length > 0 ? Math.max(...kwhValues) : null,
    momAmountDelta,
    momAmountPercent,
    momKwhDelta,
    momKwhPercent,
    yoyComparison,
    unpaidBills,
    unpaidTotal,
    flagCounts,
  };
}

export function estimateNextEnergyDueDate(
  bills: EnergyBill[],
  profile: EnergyProfile,
  referenceDate: string = getTodayIso(),
): string | null {
  const sorted = sanitizeAndSortEnergyBills(bills);
  const unpaid = sorted
    .filter((b) => !b.paid && isValidIsoDate(b.dueDate))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (unpaid.length > 0) {
    return unpaid[0].dueDate;
  }

  if (sorted.length > 0) {
    const last = sorted[sorted.length - 1];
    const [y, m] = last.month.split("-").map(Number);
    const nextMonthDate = new Date(y, m, 1);
    const day =
      isValidIsoDate(last.dueDate)
        ? Number(last.dueDate.split("-")[2])
        : profile.dueDay;
    return clampDayInMonth(
      nextMonthDate.getFullYear(),
      nextMonthDate.getMonth(),
      day,
    );
  }

  const ref = parseCivilDate(referenceDate);
  const thisMonthDue = clampDayInMonth(
    ref.getFullYear(),
    ref.getMonth(),
    profile.dueDay,
  );
  if (thisMonthDue >= referenceDate) {
    return thisMonthDue;
  }
  const nextMonth = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
  return clampDayInMonth(
    nextMonth.getFullYear(),
    nextMonth.getMonth(),
    profile.dueDay,
  );
}

export function evaluateEnergyReminder(
  bills: EnergyBill[],
  profile: EnergyProfile,
  settings: EnergyReminderSettings,
  referenceDate: string = getTodayIso(),
): EnergyReminderEvaluation {
  if (!settings.enabled) {
    return {
      active: false,
      level: "none",
      reminderDate: null,
      targetDueDate: null,
      title: "",
      detail: "",
    };
  }

  const safeLead = Math.max(1, Math.min(30, Math.round(settings.leadDays)));
  const sorted = sanitizeAndSortEnergyBills(bills);
  const unpaid = sorted
    .filter((b) => !b.paid && isValidIsoDate(b.dueDate))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  if (unpaid.length > 0) {
    const next = unpaid[0];
    const diff = daysBetween(referenceDate, next.dueDate);
    const reminderDate = addDays(next.dueDate, -safeLead);

    if (diff < 0) {
      const overdue = Math.abs(diff);
      return {
        active: true,
        level: "overdue",
        reminderDate,
        targetDueDate: next.dueDate,
        title: `Conta de luz (${formatBrMonth(next.month)}) vencida`,
        detail: `Venceu há ${overdue} ${overdue === 1 ? "dia" : "dias"} (${formatBrDate(next.dueDate)}) · ${formatBrl(next.amount)}.`,
      };
    }

    if (diff === 0) {
      return {
        active: true,
        level: "due",
        reminderDate,
        targetDueDate: next.dueDate,
        title: `Conta de luz (${formatBrMonth(next.month)}) vence hoje`,
        detail: `Valor de ${formatBrl(next.amount)} (${next.kwh} kWh) com vencimento hoje (${formatBrDate(next.dueDate)}).`,
      };
    }

    if (diff <= safeLead) {
      return {
        active: true,
        level: "soon",
        reminderDate,
        targetDueDate: next.dueDate,
        title: `Conta de luz vence em ${diff} ${diff === 1 ? "dia" : "dias"}`,
        detail: `Ref. ${formatBrMonth(next.month)} · ${formatBrl(next.amount)} vence em ${formatBrDate(next.dueDate)}.`,
      };
    }

    return {
      active: false,
      level: "none",
      reminderDate,
      targetDueDate: next.dueDate,
      title: "",
      detail: "",
    };
  }

  // Sem faturas em aberto: se já existe histórico, avisa perto da próxima data provável de vencimento
  if (sorted.length > 0) {
    const nextEstimatedDue = estimateNextEnergyDueDate(
      sorted,
      profile,
      referenceDate,
    );
    if (nextEstimatedDue) {
      const diff = daysBetween(referenceDate, nextEstimatedDue);
      const reminderDate = addDays(nextEstimatedDue, -safeLead);
      if (diff >= 0 && diff <= safeLead) {
        return {
          active: true,
          level: diff === 0 ? "due" : "soon",
          reminderDate,
          targetDueDate: nextEstimatedDue,
          title:
            diff === 0
              ? "Dia usual de vencimento da energia"
              : `Próxima conta de luz prevista em ${diff} ${diff === 1 ? "dia" : "dias"}`,
          detail: `Vencimento estimado em ${formatBrDate(nextEstimatedDue)}. Registre a nova fatura quando chegar.`,
        };
      }
      return {
        active: false,
        level: "none",
        reminderDate,
        targetDueDate: nextEstimatedDue,
        title: "",
        detail: "",
      };
    }
  }

  return {
    active: false,
    level: "none",
    reminderDate: null,
    targetDueDate: null,
    title: "",
    detail: "",
  };
}

export function buildEnergyReminderIcs(
  bills: EnergyBill[],
  profile: EnergyProfile,
  leadDays: number,
  referenceDate: string = getTodayIso(),
): string | null {
  const targetDue = estimateNextEnergyDueDate(bills, profile, referenceDate);
  if (!targetDue) return null;

  const safeLead = Math.max(1, Math.min(30, Math.round(leadDays)));
  const reminderDate = addDays(targetDue, -safeLead);
  const startStamp = reminderDate.replace(/-/g, "");
  const endStamp = addDays(reminderDate, 1).replace(/-/g, "");
  const dtStamp =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meus Controles PWA//Energia//PT-BR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:meus-controles-energia-${targetDue}@local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${startStamp}`,
    `DTEND;VALUE=DATE:${endStamp}`,
    "SUMMARY:Verificar e pagar conta de energia elétrica",
    `DESCRIPTION:Vencimento previsto em ${formatBrDate(targetDue)}${profile.providerName ? ` (${profile.providerName})` : ""}.`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Conta de energia elétrica próxima do vencimento",
    "TRIGGER:-PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function buildEnergyReportCsv(
  bills: EnergyBill[],
  period: EnergyPeriodOption,
  referenceDate: string = getTodayIso(),
): string {
  const filtered = filterEnergyBillsByPeriod(bills, period, referenceDate);
  const metrics = computeEnergyMetrics(bills, period, referenceDate);
  const lines: string[] = [];

  lines.push("Relatório Energia Elétrica — Meus Controles");
  lines.push(`Período;${escapeCsvCell(period)}`);
  lines.push(`Gerado em;${formatBrDate(referenceDate)}`);
  lines.push("");

  lines.push("RESUMO DE CONSUMO E GASTOS");
  lines.push("Indicador;Valor");
  lines.push(`Contas no período;${metrics.count}`);
  lines.push(
    `Total pago/registrado (R$);${metrics.count > 0 ? metrics.totalSpent.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push(
    `Valor médio mensal (R$);${metrics.averageAmount !== null ? metrics.averageAmount.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push(`Consumo total (kWh);${metrics.totalKwh}`);
  lines.push(
    `Consumo médio mensal (kWh);${metrics.averageKwh !== null ? metrics.averageKwh.toFixed(1).replace(".", ",") : "-"}`,
  );
  lines.push(
    `Custo médio por kWh (R$);${metrics.averageCostPerKwh !== null ? metrics.averageCostPerKwh.toFixed(3).replace(".", ",") : "-"}`,
  );
  lines.push("");

  lines.push("HISTÓRICO DE CONTAS NO PERÍODO");
  lines.push(
    "Mês Ref.;Vencimento;Status;Consumo (kWh);Valor (R$);R$/kWh;Bandeira;Concessionária;Observações",
  );
  for (const b of [...filtered].reverse()) {
    const costPerKwh = getCostPerKwh(b);
    lines.push(
      [
        formatBrMonth(b.month),
        formatBrDate(b.dueDate),
        b.paid ? "Paga" : "Em aberto",
        String(b.kwh),
        b.amount.toFixed(2).replace(".", ","),
        costPerKwh !== null ? costPerKwh.toFixed(3).replace(".", ",") : "-",
        ENERGY_FLAG_LABELS[b.tariffFlag],
        escapeCsvCell(b.provider || ""),
        escapeCsvCell(b.notes || ""),
      ].join(";"),
    );
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

export function buildEnergyPrintableReportHtml(
  bills: EnergyBill[],
  period: EnergyPeriodOption,
  referenceDate: string = getTodayIso(),
): string {
  const filtered = filterEnergyBillsByPeriod(bills, period, referenceDate);
  const metrics = computeEnergyMetrics(bills, period, referenceDate);

  const rows = [...filtered]
    .reverse()
    .map((b) => {
      const rate = getCostPerKwh(b);
      return `<tr>
        <td>${escapeHtml(formatBrMonth(b.month))}</td>
        <td>${escapeHtml(formatBrDate(b.dueDate))}</td>
        <td>${b.paid ? "Paga" : "Em aberto"}</td>
        <td>${b.kwh} kWh</td>
        <td>${escapeHtml(formatBrl(b.amount))}</td>
        <td>${rate !== null ? `R$ ${rate.toFixed(2).replace(".", ",")}` : "—"}</td>
        <td>${escapeHtml(ENERGY_FLAG_LABELS[b.tariffFlag])}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório Energia Elétrica — ${escapeHtml(period)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; margin: 28px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #b45309; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 20px; }
    .card { border: 1px solid #e4e4e7; border-radius: 10px; padding: 10px 12px; }
    .card span { display: block; font-size: 11px; color: #71717a; text-transform: uppercase; }
    .card strong { font-size: 17px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 7px 6px; text-align: left; }
    th { background: #fef3c7; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Relatório de Energia Elétrica</h1>
  <div class="meta">Meus Controles · Período: ${escapeHtml(period)} · Gerado em ${escapeHtml(formatBrDate(referenceDate))}</div>
  <div class="grid">
    <div class="card"><span>Total no período</span><strong>${escapeHtml(formatBrl(metrics.totalSpent))}</strong></div>
    <div class="card"><span>Média mensal</span><strong>${metrics.averageAmount !== null ? escapeHtml(formatBrl(metrics.averageAmount)) : "—"}</strong></div>
    <div class="card"><span>Consumo médio</span><strong>${metrics.averageKwh !== null ? `${Math.round(metrics.averageKwh)} kWh` : "—"}</strong></div>
  </div>
  <table>
    <thead>
      <tr><th>Ref.</th><th>Vencimento</th><th>Status</th><th>Consumo</th><th>Valor</th><th>R$/kWh</th><th>Bandeira</th></tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="7">Sem contas registradas neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}
