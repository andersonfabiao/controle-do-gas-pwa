import type { GasEntry } from "./gas-metrics";
import type { EnergyBill } from "./energy-metrics";
import type { CarFuelEntry, CarMaintenanceEntry } from "./car-metrics";
import type { CondoBill, FixedItem, FixedPayment, HealthBill } from "./storage";
import type { PaymentMethodKey } from "./payment";

export type OverviewPeriodOption = "6 meses" | "1 ano" | "Tudo";

export type ExpenseGroup = "casa" | "carro";

export type ConsolidatedCategory =
  | "gas"
  | "water"
  | "energy"
  | "car_fuel"
  | "car_maintenance"
  | "subscription"
  | "condo"
  | "health";

export type ConsolidatedExpenseItem = {
  id: string;
  date: string;
  month: string;
  group: ExpenseGroup;
  category: ConsolidatedCategory;
  title: string;
  subtitle: string;
  amount: number;
  mode?: string;
  installments?: number;
  installmentIndex?: number;
  originalAmount?: number;
  installmentGroupId?: string;
};

export type CreditCardInstallmentBucket = {
  installments: number;
  count: number;
  total: number;
  percentOfCredit: number;
  monthlyInstallmentSum: number;
  originalPurchaseTotal: number;
};

export type PaymentMethodBreakdownItem = {
  key: PaymentMethodKey;
  label: string;
  total: number;
  count: number;
  percent: number;
  lastDate: string | null;
  installmentCount: number;
  installmentTotal: number;
  cashCreditTotal: number;
  maxInstallments: number;
  monthlyInstallmentSum: number;
};

export type PaymentMethodSummary = {
  totalSpent: number;
  informedSpent: number;
  unspecifiedSpent: number;
  count: number;
  items: PaymentMethodBreakdownItem[];
  creditCardBuckets: CreditCardInstallmentBucket[];
  creditCardInstallmentTotal: number;
  creditCardInstallmentMonthlySum: number;
};

export type MonthlyPaymentPoint = {
  month: string;
  label: string;
  byMethod: Record<PaymentMethodKey, number>;
  total: number;
};

export type MonthlyConsolidatedPoint = {
  month: string;
  label: string;
  gas: number;
  water: number;
  energy: number;
  carFuel: number;
  carMaintenance: number;
  subscriptions: number;
  condo: number;
  health: number;
  casaTotal: number;
  carroTotal: number;
  total: number;
};

export type CategoryBreakdownItem = {
  category: ConsolidatedCategory;
  group: ExpenseGroup;
  label: string;
  total: number;
  count: number;
  percent: number;
  lastDate: string | null;
};

export type MonthConsolidatedMetrics = {
  monthKey: string;
  label: string;
  previousMonthKey: string;
  count: number;
  totalSpent: number;
  casaTotal: number;
  carroTotal: number;
  casaPercent: number;
  carroPercent: number;
  previousMonthTotal: number;
  momDelta: number | null;
  momPercent: number | null;
  activeControlCount: number;
  topControl: CategoryBreakdownItem | null;
  byCategory: Record<ConsolidatedCategory, CategoryBreakdownItem>;
  categoryList: CategoryBreakdownItem[];
};

export type ConsolidatedMetrics = {
  period: OverviewPeriodOption;
  count: number;
  totalSpent: number;
  casaTotal: number;
  carroTotal: number;
  casaPercent: number;
  carroPercent: number;
  currentMonthKey: string;
  currentMonthTotal: number;
  currentMonthCasa: number;
  currentMonthCarro: number;
  previousMonthTotal: number;
  momDelta: number | null;
  momPercent: number | null;
  averageMonthlySpend: number | null;
  activeMonthCount: number;
  byCategory: Record<ConsolidatedCategory, CategoryBreakdownItem>;
  categoryList: CategoryBreakdownItem[];
  monthlySeries: MonthlyConsolidatedPoint[];
};

export const CONSOLIDATED_CATEGORY_LABELS: Record<ConsolidatedCategory, string> = {
  gas: "Gás",
  water: "Água 20L",
  energy: "Energia",
  car_fuel: "Combustível",
  car_maintenance: "Manutenção",
  subscription: "Assinaturas",
  condo: "Condomínio",
  health: "Saúde",
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;
const MONTH_NAMES = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return (
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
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

function getTodayIso(now: Date = new Date()): string {
  return formatIsoDate(now);
}

function formatBrDate(iso: string): string {
  return iso ? iso.split("-").reverse().join("/") : "";
}

function shortMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  return `${MONTH_NAMES[idx] ?? m}/${y.slice(2)}`;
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

export function shiftMonthKey(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function shiftIsoDateByMonths(iso: string, deltaMonths: number): string {
  if (!isValidIsoDate(iso)) return iso;
  const [y, m, day] = iso.split("-").map(Number);
  const targetFirst = new Date(y, m - 1 + deltaMonths, 1);
  const targetYear = targetFirst.getFullYear();
  const targetMonth = targetFirst.getMonth() + 1;
  const lastDay = new Date(targetYear, targetMonth, 0).getDate();
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

export function splitAmountIntoInstallments(
  total: number,
  count: number,
): number[] {
  const safeCount = Math.max(1, Math.round(count));
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / safeCount);
  const remainder = totalCents - baseCents * safeCount;
  const slices: number[] = [];
  for (let i = 0; i < safeCount; i++) {
    slices.push((baseCents + (i < remainder ? 1 : 0)) / 100);
  }
  return slices;
}

function getPreviousMonthKey(ym: string): string {
  return shiftMonthKey(ym, -1);
}

export function getAvailableOverviewMonths(
  items: ConsolidatedExpenseItem[],
  referenceDate: string = getTodayIso(),
): string[] {
  const months = new Set<string>([referenceDate.slice(0, 7)]);
  for (const item of items) {
    if (YEAR_MONTH_RE.test(item.month)) {
      months.add(item.month);
    }
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

const OVERVIEW_PAYMENT_ORDER: PaymentMethodKey[] = [
  "pix",
  "credit_card",
  "debit_card",
  "boleto",
  "auto_debit",
  "account_payment",
  "cash",
  "other",
  "unspecified",
];

const OVERVIEW_PAYMENT_LABELS: Record<PaymentMethodKey, string> = {
  pix: "Pix",
  credit_card: "Cartão de crédito",
  debit_card: "Cartão de débito",
  boleto: "Boleto",
  auto_debit: "Débito em conta",
  account_payment: "Pagamento em conta",
  cash: "Dinheiro",
  other: "Outros",
  unspecified: "Não informado",
};

function resolveOverviewPaymentKey(mode?: string): PaymentMethodKey {
  const clean =
    typeof mode === "string"
      ? mode
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
      : "";
  if (!clean) return "unspecified";
  if (clean === "pix" || clean.includes("pix")) return "pix";
  if (
    clean.includes("debito em conta") ||
    clean.includes("debito automatico") ||
    clean.includes("debito autom")
  ) {
    return "auto_debit";
  }
  if (
    clean.includes("pagamento em conta") ||
    clean.includes("saldo em conta") ||
    clean.includes("transferencia") ||
    clean === "ted" ||
    clean === "doc"
  ) {
    return "account_payment";
  }
  if (clean.includes("credito")) return "credit_card";
  if (clean.includes("debito")) return "debit_card";
  if (clean.includes("boleto")) return "boleto";
  if (clean.includes("dinheiro") || clean.includes("especie")) return "cash";
  return "other";
}

function cleanOverviewInstallments(
  mode?: string,
  installments?: number,
): number | undefined {
  if (resolveOverviewPaymentKey(mode) !== "credit_card") return undefined;
  if (
    typeof installments === "number" &&
    Number.isFinite(installments) &&
    installments >= 1
  ) {
    return Math.min(48, Math.round(installments));
  }
  return undefined;
}

function formatOverviewPaymentLabel(
  mode?: string,
  installments?: number,
): string {
  const clean = typeof mode === "string" ? mode.trim() : "";
  if (!clean) return "";
  const inst = cleanOverviewInstallments(clean, installments);
  if (inst && inst > 1) return `${clean} (${inst}×)`;
  if (inst === 1) return `${clean} (1×)`;
  return clean;
}

function dueDateForOverviewMonth(monthKey: string, dueDay: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return `${monthKey}-10`;
  }
  const safeDay = Math.max(1, Math.min(31, Math.round(dueDay || 1)));
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(safeDay, lastDay)).padStart(2, "0")}`;
}

function monthlyAmountForSubscription(item: FixedItem): number {
  const raw = Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0;
  if (item.billingCycle === "annual") {
    return Math.round((raw / 12) * 100) / 100;
  }
  return Math.round(raw * 100) / 100;
}

export function buildConsolidatedExpenses(params: {
  gasEntries: GasEntry[];
  waterEntries: GasEntry[];
  energyBills: EnergyBill[];
  carFuels: CarFuelEntry[];
  carMaintenances: CarMaintenanceEntry[];
  fixedItems?: FixedItem[];
  fixedPayments?: FixedPayment[];
  condoBills?: CondoBill[];
  healthBills?: HealthBill[];
  referenceDate?: string;
}): ConsolidatedExpenseItem[] {
  const items: ConsolidatedExpenseItem[] = [];

  for (const g of params.gasEntries) {
    if (!g?.date || !isValidIsoDate(g.date) || !(g.price > 0)) continue;
    const mode = g.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, g.installments);
    const payLabel = formatOverviewPaymentLabel(mode, installments);
    items.push({
      id: `gas-${g.id ?? g.date}-${g.price}`,
      date: g.date,
      month: g.date.slice(0, 7),
      group: "casa",
      category: "gas",
      title: g.vendor?.trim() || "Compra de gás",
      subtitle: payLabel || "Botijão de gás",
      amount: g.price,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  for (const w of params.waterEntries) {
    if (!w?.date || !isValidIsoDate(w.date) || !(w.price > 0)) continue;
    const qty =
      typeof w.quantity === "number" && w.quantity >= 1
        ? Math.round(w.quantity)
        : 1;
    const mode = w.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, w.installments);
    const payLabel = formatOverviewPaymentLabel(mode, installments);
    items.push({
      id: `water-${w.id ?? w.date}-${w.price}`,
      date: w.date,
      month: w.date.slice(0, 7),
      group: "casa",
      category: "water",
      title: w.vendor?.trim() || "Água 20L",
      subtitle: `${qty}× garrafão 20L${payLabel ? ` · ${payLabel}` : ""}`,
      amount: w.price,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  for (const e of params.energyBills) {
    if (!e?.month || !YEAR_MONTH_RE.test(e.month) || !(e.amount > 0)) continue;
    const refDate =
      e.paidDate && isValidIsoDate(e.paidDate)
        ? e.paidDate
        : e.dueDate && isValidIsoDate(e.dueDate)
          ? e.dueDate
          : `${e.month}-10`;
    const mode = e.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, e.installments);
    items.push({
      id: `energy-${e.id ?? e.month}-${e.amount}`,
      date: refDate,
      month: e.month,
      group: "casa",
      category: "energy",
      title: e.provider?.trim()
        ? `Energia · ${e.provider.trim()}`
        : `Conta de energia (${shortMonthLabel(e.month)})`,
      subtitle: `${e.kwh} kWh · ${e.paid ? "Paga" : "Em aberto"}`,
      amount: e.amount,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  for (const f of params.carFuels) {
    if (!f?.date || !isValidIsoDate(f.date) || !(f.totalPrice > 0)) continue;
    const mode = f.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, f.installments);
    items.push({
      id: `fuel-${f.id ?? f.date}-${f.totalPrice}`,
      date: f.date,
      month: f.date.slice(0, 7),
      group: "carro",
      category: "car_fuel",
      title: f.station?.trim() || "Abastecimento",
      subtitle: `${f.liters.toFixed(1).replace(".", ",")} L${f.odometer ? ` · ${f.odometer.toLocaleString("pt-BR")} km` : ""}`,
      amount: f.totalPrice,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  for (const m of params.carMaintenances) {
    if (!m?.date || !isValidIsoDate(m.date) || !(m.cost > 0)) continue;
    const mode = m.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, m.installments);
    items.push({
      id: `maint-${m.id ?? m.date}-${m.cost}`,
      date: m.date,
      month: m.date.slice(0, 7),
      group: "carro",
      category: "car_maintenance",
      title: m.title?.trim() || "Manutenção do carro",
      subtitle: m.provider?.trim() || "Automóvel",
      amount: m.cost,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  const fixedItemById = new Map<number, FixedItem>();
  for (const fi of params.fixedItems ?? []) {
    if (fi && typeof fi.id === "number") {
      fixedItemById.set(fi.id, fi);
    }
  }
  const coveredSubMonths = new Set<string>();

  for (const p of params.fixedPayments ?? []) {
    if (!p || !(p.amount > 0)) continue;
    const validDue = Boolean(p.dueDate && isValidIsoDate(p.dueDate));
    const validPaid = Boolean(p.paidDate && isValidIsoDate(p.paidDate));
    if (!validDue && !validPaid) continue;

    const month =
      p.month && YEAR_MONTH_RE.test(p.month)
        ? p.month
        : validDue
          ? p.dueDate.slice(0, 7)
          : p.paidDate!.slice(0, 7);
    const date = validPaid ? p.paidDate! : validDue ? p.dueDate : `${month}-10`;
    const isSub = p.category !== "condo";
    if (isSub && typeof p.itemId === "number") {
      coveredSubMonths.add(`${p.itemId}::${month}`);
    }
    const linked =
      typeof p.itemId === "number" ? fixedItemById.get(p.itemId) : undefined;
    const holder = p.holder || linked?.holder;
    const mode = p.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, p.installments);
    const dueText = validDue ? `Vencimento ${formatBrDate(p.dueDate)}` : "";
    const statusText = validPaid ? "Paga" : "Em aberto";
    const subtitleParts = [
      holder ? `Titular: ${holder}` : "",
      dueText,
      statusText,
    ].filter(Boolean);

    items.push({
      id: `fixed-${p.id}`,
      date,
      month,
      group: "casa",
      category: p.category === "condo" ? "condo" : "subscription",
      title: p.itemName,
      subtitle: subtitleParts.join(" · "),
      amount: p.amount,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  const currentMonthKey = (params.referenceDate ?? getTodayIso()).slice(0, 7);
  for (const fi of params.fixedItems ?? []) {
    if (!fi || !fi.active || fi.category !== "subscription" || !(fi.amount > 0)) {
      continue;
    }
    if (coveredSubMonths.has(`${fi.id}::${currentMonthKey}`)) continue;
    const monthlyAmount = monthlyAmountForSubscription(fi);
    if (!(monthlyAmount > 0)) continue;
    const dueDate = dueDateForOverviewMonth(currentMonthKey, fi.dueDay);
    const mode = fi.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, fi.installments);
    const subtitleParts = [
      fi.holder ? `Titular: ${fi.holder}` : "",
      `Vencimento ${formatBrDate(dueDate)}`,
      fi.billingCycle === "annual" ? "Anual (equiv. mensal)" : "",
      "Em aberto",
    ].filter(Boolean);

    items.push({
      id: `fixed-plan-${fi.id}-${currentMonthKey}`,
      date: dueDate,
      month: currentMonthKey,
      group: "casa",
      category: "subscription",
      title: fi.name,
      subtitle: subtitleParts.join(" · "),
      amount: monthlyAmount,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  for (const b of params.condoBills ?? []) {
    if (!b?.month || !YEAR_MONTH_RE.test(b.month)) continue;
    const partyHallUsages =
      Array.isArray(b.partyHallUsages) && b.partyHallUsages.length > 0
        ? b.partyHallUsages.filter(
            (u) => typeof u?.fee === "number" && Number.isFinite(u.fee) && u.fee > 0,
          )
        : typeof b.partyHallFee === "number" &&
            Number.isFinite(b.partyHallFee) &&
            b.partyHallFee > 0
          ? [{ date: b.partyHallDate || "", fee: b.partyHallFee }]
          : [];
    const partyHallFee = partyHallUsages.reduce((sum, u) => sum + u.fee, 0);
    const amount =
      b.condominiumFee + b.extraFee + partyHallFee + b.sewageTax + b.reserveFund;
    if (!(amount > 0)) continue;
    const date = b.paidDate && isValidIsoDate(b.paidDate) ? b.paidDate : b.dueDate && isValidIsoDate(b.dueDate) ? b.dueDate : `${b.month}-10`;
    const partyHallText =
      partyHallUsages.length > 0
        ? ` · Salão de Festas${
            partyHallUsages.length > 1
              ? ` (${partyHallUsages.length}×)`
              : partyHallUsages[0].date
                ? ` (${formatBrDate(partyHallUsages[0].date)})`
                : ""
          } ${formatBrl(partyHallFee)}`
        : "";
    const mode = b.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, b.installments);
    items.push({
      id: `condo-bill-${b.id}`,
      date,
      month: b.month,
      group: "casa",
      category: "condo",
      title: "Condomínio",
      subtitle: `Taxa ${formatBrl(b.condominiumFee)} · Esgoto ${formatBrl(b.sewageTax)} · Fundo ${formatBrl(b.reserveFund)}${b.extraFee > 0 ? ` · ${b.extraDescription || "Taxa extra"} ${formatBrl(b.extraFee)}` : ""}${partyHallText}${b.paidDate ? " · Paga" : " · Em aberto"}`,
      amount,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  for (const h of params.healthBills ?? []) {
    if (!h?.dueDate || !isValidIsoDate(h.dueDate) || !(h.amount > 0)) continue;
    const date =
      h.paidDate && isValidIsoDate(h.paidDate) ? h.paidDate : h.dueDate;
    const month =
      h.month && YEAR_MONTH_RE.test(h.month) ? h.month : h.dueDate.slice(0, 7);
    const mode = h.mode?.trim() || undefined;
    const installments = cleanOverviewInstallments(mode, h.installments);
    items.push({
      id: `health-bill-${h.id}`,
      date,
      month,
      group: "casa",
      category: "health",
      title: h.title?.trim() || "Saúde",
      subtitle: `${h.provider?.trim() ? `${h.provider.trim()} · ` : ""}Vencimento ${formatBrDate(h.dueDate)}${h.paidDate ? " · Paga" : " · Em aberto"}`,
      amount: h.amount,
      ...(mode ? { mode } : {}),
      ...(installments !== undefined ? { installments } : {}),
    });
  }

  const expanded: ConsolidatedExpenseItem[] = [];
  for (const item of items) {
    const inst = cleanOverviewInstallments(item.mode, item.installments);
    const shouldExpand =
      inst !== undefined &&
      inst > 1 &&
      !item.id.startsWith("fixed-plan-");
    if (!shouldExpand) {
      expanded.push(item);
      continue;
    }
    const slices = splitAmountIntoInstallments(item.amount, inst);
    for (let i = 0; i < inst; i++) {
      const sliceMonth = shiftMonthKey(item.month, i);
      const sliceDate = shiftIsoDateByMonths(item.date, i);
      const installmentNote = `Parcela ${i + 1}/${inst} de ${formatBrl(item.amount)}`;
      expanded.push({
        ...item,
        id: `${item.id}-p${i + 1}of${inst}`,
        date: sliceDate,
        month: sliceMonth,
        amount: slices[i],
        installments: inst,
        installmentIndex: i + 1,
        originalAmount: item.amount,
        installmentGroupId: item.id,
        subtitle: item.subtitle
          ? `${item.subtitle} · ${installmentNote}`
          : installmentNote,
      });
    }
  }

  return expanded.sort((a, b) => {
    const dDiff = a.date.localeCompare(b.date);
    if (dDiff !== 0) return dDiff;
    return a.id.localeCompare(b.id);
  });
}

export function filterConsolidatedByPeriod(
  items: ConsolidatedExpenseItem[],
  period: OverviewPeriodOption,
  referenceDate: string = getTodayIso(),
): ConsolidatedExpenseItem[] {
  if (period === "Tudo") return items;
  const months = period === "6 meses" ? 6 : 12;
  const cutoff = parseCivilDate(referenceDate);
  cutoff.setMonth(cutoff.getMonth() - months + 1);
  const cutoffYm = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}`;
  return items.filter((item) => item.month >= cutoffYm);
}

function createEmptyByCategory(): Record<
  ConsolidatedCategory,
  CategoryBreakdownItem
> {
  return {
    gas: {
      category: "gas",
      group: "casa",
      label: "Gás",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
    water: {
      category: "water",
      group: "casa",
      label: "Água 20L",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
    energy: {
      category: "energy",
      group: "casa",
      label: "Energia",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
    car_fuel: {
      category: "car_fuel",
      group: "carro",
      label: "Combustível",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
    car_maintenance: {
      category: "car_maintenance",
      group: "carro",
      label: "Manutenção",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
    subscription: {
      category: "subscription",
      group: "casa",
      label: "Assinaturas",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
    condo: {
      category: "condo",
      group: "casa",
      label: "Condomínio",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
    health: {
      category: "health",
      group: "casa",
      label: "Saúde",
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
    },
  };
}

export function computeMonthConsolidatedMetrics(
  allItems: ConsolidatedExpenseItem[],
  monthKey: string,
): MonthConsolidatedMetrics {
  const previousMonthKey = getPreviousMonthKey(monthKey);
  const byCategory = createEmptyByCategory();

  let count = 0;
  let totalSpent = 0;
  let casaTotal = 0;
  let carroTotal = 0;
  let previousMonthTotal = 0;

  for (const item of allItems) {
    if (item.month === monthKey) {
      count += 1;
      totalSpent += item.amount;
      if (item.group === "casa") casaTotal += item.amount;
      else carroTotal += item.amount;

      const bucket = byCategory[item.category];
      bucket.total += item.amount;
      bucket.count += 1;
      if (!bucket.lastDate || item.date > bucket.lastDate) {
        bucket.lastDate = item.date;
      }
    } else if (item.month === previousMonthKey) {
      previousMonthTotal += item.amount;
    }
  }

  for (const cat of Object.keys(byCategory) as ConsolidatedCategory[]) {
    byCategory[cat].percent =
      totalSpent > 0 ? (byCategory[cat].total / totalSpent) * 100 : 0;
  }

  const categoryList = (
    [
      "gas",
      "water",
      "energy",
      "car_fuel",
      "car_maintenance",
      "subscription",
      "condo",
      "health",
    ] as ConsolidatedCategory[]
  ).map((c) => byCategory[c]);

  const activeControls = categoryList.filter((c) => c.total > 0);
  const topControl =
    activeControls.length > 0
      ? activeControls.reduce((best, item) =>
          item.total > best.total ? item : best,
        )
      : null;

  const momDelta =
    previousMonthTotal > 0 ? totalSpent - previousMonthTotal : null;
  const momPercent =
    previousMonthTotal > 0
      ? ((totalSpent - previousMonthTotal) / previousMonthTotal) * 100
      : null;

  return {
    monthKey,
    label: shortMonthLabel(monthKey),
    previousMonthKey,
    count,
    totalSpent,
    casaTotal,
    carroTotal,
    casaPercent: totalSpent > 0 ? (casaTotal / totalSpent) * 100 : 0,
    carroPercent: totalSpent > 0 ? (carroTotal / totalSpent) * 100 : 0,
    previousMonthTotal,
    momDelta,
    momPercent,
    activeControlCount: activeControls.length,
    topControl,
    byCategory,
    categoryList,
  };
}

export function computeConsolidatedMetrics(
  allItems: ConsolidatedExpenseItem[],
  period: OverviewPeriodOption,
  referenceDate: string = getTodayIso(),
): ConsolidatedMetrics {
  const filtered = filterConsolidatedByPeriod(allItems, period, referenceDate);
  const currentMonthKey = referenceDate.slice(0, 7);
  const prevMonthKey = getPreviousMonthKey(currentMonthKey);

  const byCategory = createEmptyByCategory();

  let totalSpent = 0;
  let casaTotal = 0;
  let carroTotal = 0;

  const monthMap = new Map<string, MonthlyConsolidatedPoint>();

  for (const item of filtered) {
    totalSpent += item.amount;
    if (item.group === "casa") casaTotal += item.amount;
    else carroTotal += item.amount;

    const bucket = byCategory[item.category];
    bucket.total += item.amount;
    bucket.count += 1;
    if (!bucket.lastDate || item.date > bucket.lastDate) {
      bucket.lastDate = item.date;
    }

    const mp = monthMap.get(item.month) ?? {
      month: item.month,
      label: shortMonthLabel(item.month),
      gas: 0,
      water: 0,
      energy: 0,
      carFuel: 0,
      carMaintenance: 0,
      subscriptions: 0,
      condo: 0,
      health: 0,
      casaTotal: 0,
      carroTotal: 0,
      total: 0,
    };
    if (item.category === "gas") mp.gas += item.amount;
    else if (item.category === "water") mp.water += item.amount;
    else if (item.category === "energy") mp.energy += item.amount;
    else if (item.category === "car_fuel") mp.carFuel += item.amount;
    else if (item.category === "car_maintenance") mp.carMaintenance += item.amount;
    else if (item.category === "subscription") mp.subscriptions += item.amount;
    else if (item.category === "condo") mp.condo += item.amount;
    else mp.health += item.amount;

    if (item.group === "casa") mp.casaTotal += item.amount;
    else mp.carroTotal += item.amount;
    mp.total += item.amount;
    monthMap.set(item.month, mp);
  }

  for (const cat of Object.keys(byCategory) as ConsolidatedCategory[]) {
    byCategory[cat].percent =
      totalSpent > 0 ? (byCategory[cat].total / totalSpent) * 100 : 0;
  }

  // Mês atual e mês anterior sempre calculados sobre allItems
  let currentMonthTotal = 0;
  let currentMonthCasa = 0;
  let currentMonthCarro = 0;
  let previousMonthTotal = 0;
  for (const item of allItems) {
    if (item.month === currentMonthKey) {
      currentMonthTotal += item.amount;
      if (item.group === "casa") currentMonthCasa += item.amount;
      else currentMonthCarro += item.amount;
    } else if (item.month === prevMonthKey) {
      previousMonthTotal += item.amount;
    }
  }

  const momDelta =
    previousMonthTotal > 0 ? currentMonthTotal - previousMonthTotal : null;
  const momPercent =
    previousMonthTotal > 0
      ? ((currentMonthTotal - previousMonthTotal) / previousMonthTotal) * 100
      : null;

  const monthlySeries = Array.from(monthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month),
  );
  const activeMonthCount = monthlySeries.length;
  const averageMonthlySpend =
    activeMonthCount > 0 ? totalSpent / activeMonthCount : null;

  const categoryList = (
    [
      "gas",
      "water",
      "energy",
      "car_fuel",
      "car_maintenance",
      "subscription",
      "condo",
      "health",
    ] as ConsolidatedCategory[]
  ).map((c) => byCategory[c]);

  return {
    period,
    count: filtered.length,
    totalSpent,
    casaTotal,
    carroTotal,
    casaPercent: totalSpent > 0 ? (casaTotal / totalSpent) * 100 : 0,
    carroPercent: totalSpent > 0 ? (carroTotal / totalSpent) * 100 : 0,
    currentMonthKey,
    currentMonthTotal,
    currentMonthCasa,
    currentMonthCarro,
    previousMonthTotal,
    momDelta,
    momPercent,
    averageMonthlySpend,
    activeMonthCount,
    byCategory,
    categoryList,
    monthlySeries,
  };
}

export function computePaymentMethodBreakdown(
  items: ConsolidatedExpenseItem[],
): PaymentMethodSummary {
  const buckets = new Map<PaymentMethodKey, PaymentMethodBreakdownItem>();
  const creditInstallmentMap = new Map<
    number,
    {
      count: number;
      total: number;
      monthlyInstallmentSum: number;
      originalPurchaseTotal: number;
      seenGroups: Set<string>;
    }
  >();
  const seenCreditInstallmentGroups = new Set<string>();

  let totalSpent = 0;
  let informedSpent = 0;
  let unspecifiedSpent = 0;
  let creditCardTotal = 0;
  let creditCardInstallmentTotal = 0;
  let creditCardInstallmentMonthlySum = 0;

  for (const item of items) {
    if (!(item.amount > 0)) continue;
    totalSpent += item.amount;
    const key = resolveOverviewPaymentKey(item.mode);
    if (key === "unspecified") unspecifiedSpent += item.amount;
    else informedSpent += item.amount;

    const bucket = buckets.get(key) ?? {
      key,
      label: OVERVIEW_PAYMENT_LABELS[key],
      total: 0,
      count: 0,
      percent: 0,
      lastDate: null,
      installmentCount: 0,
      installmentTotal: 0,
      cashCreditTotal: 0,
      maxInstallments: 0,
      monthlyInstallmentSum: 0,
    };

    bucket.total += item.amount;
    bucket.count += 1;
    if (!bucket.lastDate || item.date > bucket.lastDate) {
      bucket.lastDate = item.date;
    }

    if (key === "credit_card") {
      creditCardTotal += item.amount;
      const inst = cleanOverviewInstallments(item.mode, item.installments) ?? 1;
      const isExpandedSlice =
        typeof item.installmentIndex === "number" && inst > 1;
      const groupKey = item.installmentGroupId ?? item.id;
      const originalTotal =
        isExpandedSlice && typeof item.originalAmount === "number"
          ? item.originalAmount
          : item.amount;
      const monthlySlice = originalTotal / inst;

      if (inst > 1) {
        bucket.installmentTotal += item.amount;
        bucket.maxInstallments = Math.max(bucket.maxInstallments, inst);
        creditCardInstallmentTotal += item.amount;
        if (!seenCreditInstallmentGroups.has(groupKey)) {
          seenCreditInstallmentGroups.add(groupKey);
          bucket.installmentCount += 1;
          bucket.monthlyInstallmentSum += monthlySlice;
          creditCardInstallmentMonthlySum += monthlySlice;
        }
      } else {
        bucket.cashCreditTotal += item.amount;
      }

      const prev = creditInstallmentMap.get(inst) ?? {
        count: 0,
        total: 0,
        monthlyInstallmentSum: 0,
        originalPurchaseTotal: 0,
        seenGroups: new Set<string>(),
      };
      prev.total += item.amount;
      if (inst > 1) {
        if (!prev.seenGroups.has(groupKey)) {
          prev.seenGroups.add(groupKey);
          prev.count += 1;
          prev.monthlyInstallmentSum += monthlySlice;
          prev.originalPurchaseTotal += originalTotal;
        }
      } else {
        prev.count += 1;
        prev.monthlyInstallmentSum += item.amount;
        prev.originalPurchaseTotal += item.amount;
      }
      creditInstallmentMap.set(inst, prev);
    }

    buckets.set(key, bucket);
  }

  const list = Array.from(buckets.values())
    .map((b) => ({
      ...b,
      percent: totalSpent > 0 ? (b.total / totalSpent) * 100 : 0,
    }))
    .sort((a, b) => {
      if (a.key === "unspecified" && b.key !== "unspecified") return 1;
      if (b.key === "unspecified" && a.key !== "unspecified") return -1;
      if (b.total !== a.total) return b.total - a.total;
      return (
        OVERVIEW_PAYMENT_ORDER.indexOf(a.key) -
        OVERVIEW_PAYMENT_ORDER.indexOf(b.key)
      );
    });

  const creditCardBuckets: CreditCardInstallmentBucket[] = Array.from(
    creditInstallmentMap.entries(),
  )
    .sort(([a], [b]) => a - b)
    .map(([installments, data]) => ({
      installments,
      count: data.count,
      total: data.total,
      percentOfCredit:
        creditCardTotal > 0 ? (data.total / creditCardTotal) * 100 : 0,
      monthlyInstallmentSum: data.monthlyInstallmentSum,
      originalPurchaseTotal: data.originalPurchaseTotal,
    }));

  return {
    totalSpent,
    informedSpent,
    unspecifiedSpent,
    count: items.length,
    items: list,
    creditCardBuckets,
    creditCardInstallmentTotal,
    creditCardInstallmentMonthlySum,
  };
}

export function computeMonthlyPaymentSeries(
  allItems: ConsolidatedExpenseItem[],
  period: OverviewPeriodOption,
  referenceDate: string = getTodayIso(),
): MonthlyPaymentPoint[] {
  const filtered = filterConsolidatedByPeriod(allItems, period, referenceDate);
  const map = new Map<string, MonthlyPaymentPoint>();

  for (const item of filtered) {
    if (!(item.amount > 0)) continue;
    const key = resolveOverviewPaymentKey(item.mode);
    const pt = map.get(item.month) ?? {
      month: item.month,
      label: shortMonthLabel(item.month),
      byMethod: {
        pix: 0,
        credit_card: 0,
        debit_card: 0,
        boleto: 0,
        auto_debit: 0,
        account_payment: 0,
        cash: 0,
        other: 0,
        unspecified: 0,
      },
      total: 0,
    };
    pt.byMethod[key] += item.amount;
    pt.total += item.amount;
    map.set(item.month, pt);
  }

  return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
}

export function buildConsolidatedReportCsv(
  allItems: ConsolidatedExpenseItem[],
  period: OverviewPeriodOption,
  referenceDate: string = getTodayIso(),
): string {
  const filtered = filterConsolidatedByPeriod(allItems, period, referenceDate);
  const metrics = computeConsolidatedMetrics(allItems, period, referenceDate);
  const lines: string[] = [];

  lines.push("Relatório Consolidado Casa + Carro — Meus Controles");
  lines.push(`Período;${escapeCsvCell(period)}`);
  lines.push(`Gerado em;${formatBrDate(referenceDate)}`);
  lines.push("");

  lines.push("RESUMO CONSOLIDADO");
  lines.push("Indicador;Valor");
  lines.push(`Lançamentos no período;${metrics.count}`);
  lines.push(
    `Total geral (R$);${metrics.totalSpent.toFixed(2).replace(".", ",")}`,
  );
  lines.push(
    `Total Casa (R$);${metrics.casaTotal.toFixed(2).replace(".", ",")}`,
  );
  lines.push(
    `Total Carro (R$);${metrics.carroTotal.toFixed(2).replace(".", ",")}`,
  );
  lines.push(
    `Média mensal (R$);${metrics.averageMonthlySpend !== null ? metrics.averageMonthlySpend.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push("");

  lines.push("RESUMO POR CATEGORIA");
  lines.push("Grupo;Categoria;Registros;Total (R$);Participação (%)");
  for (const c of metrics.categoryList) {
    lines.push(
      [
        c.group === "casa" ? "Casa" : "Carro",
        c.label,
        String(c.count),
        c.total.toFixed(2).replace(".", ","),
        c.percent.toFixed(1).replace(".", ","),
      ].join(";"),
    );
  }
  lines.push("");

  lines.push("RESUMO POR FORMA DE PAGAMENTO");
  lines.push("Forma de pagamento;Registros;Total (R$);Participação (%)");
  const paymentSummary = computePaymentMethodBreakdown(filtered);
  for (const pm of paymentSummary.items) {
    lines.push(
      [
        escapeCsvCell(pm.label),
        String(pm.count),
        pm.total.toFixed(2).replace(".", ","),
        pm.percent.toFixed(1).replace(".", ","),
      ].join(";"),
    );
  }
  lines.push("");

  lines.push("EXTRATO UNIFICADO");
  lines.push("Data;Mês;Grupo;Categoria;Descrição;Detalhe;Pagamento;Valor (R$)");
  for (const item of [...filtered].reverse()) {
    lines.push(
      [
        formatBrDate(item.date),
        item.month,
        item.group === "casa" ? "Casa" : "Carro",
        CONSOLIDATED_CATEGORY_LABELS[item.category],
        escapeCsvCell(item.title),
        escapeCsvCell(item.subtitle),
        escapeCsvCell(formatOverviewPaymentLabel(item.mode, item.installments)),
        item.amount.toFixed(2).replace(".", ","),
      ].join(";"),
    );
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

export function buildConsolidatedPrintableReportHtml(
  allItems: ConsolidatedExpenseItem[],
  period: OverviewPeriodOption,
  referenceDate: string = getTodayIso(),
): string {
  const filtered = filterConsolidatedByPeriod(allItems, period, referenceDate);
  const metrics = computeConsolidatedMetrics(allItems, period, referenceDate);

  const catRows = metrics.categoryList
    .map(
      (c) => `<tr>
        <td>${c.group === "casa" ? "Casa" : "Carro"}</td>
        <td>${escapeHtml(c.label)}</td>
        <td>${c.count}</td>
        <td>${escapeHtml(formatBrl(c.total))}</td>
        <td>${c.percent.toFixed(1).replace(".", ",")}%</td>
      </tr>`,
    )
    .join("");

  const paymentSummary = computePaymentMethodBreakdown(filtered);
  const paymentRows = paymentSummary.items
    .map(
      (p) => `<tr>
        <td>${escapeHtml(p.label)}</td>
        <td>${p.count}</td>
        <td>${escapeHtml(formatBrl(p.total))}</td>
        <td>${p.percent.toFixed(1).replace(".", ",")}%</td>
      </tr>`,
    )
    .join("");

  const itemRows = [...filtered]
    .reverse()
    .slice(0, 120)
    .map(
      (i) => `<tr>
        <td>${escapeHtml(formatBrDate(i.date))}</td>
        <td>${i.group === "casa" ? "Casa" : "Carro"}</td>
        <td>${escapeHtml(CONSOLIDATED_CATEGORY_LABELS[i.category])}</td>
        <td>${escapeHtml(i.title)}</td>
        <td>${escapeHtml(formatOverviewPaymentLabel(i.mode, i.installments) || "—")}</td>
        <td>${escapeHtml(formatBrl(i.amount))}</td>
      </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório Consolidado Casa + Carro — ${escapeHtml(period)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; margin: 28px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #4338ca; }
    h2 { margin: 22px 0 8px; font-size: 15px; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .card { border: 1px solid #e4e4e7; border-radius: 10px; padding: 10px 12px; }
    .card span { display: block; font-size: 11px; color: #71717a; text-transform: uppercase; }
    .card strong { font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 6px; text-align: left; }
    th { background: #e0e7ff; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Relatório Consolidado — Casa + Carro</h1>
  <div class="meta">Meus Controles · Período: ${escapeHtml(period)} · Gerado em ${escapeHtml(formatBrDate(referenceDate))}</div>
  <div class="grid">
    <div class="card"><span>Total geral</span><strong>${escapeHtml(formatBrl(metrics.totalSpent))}</strong></div>
    <div class="card"><span>Casa</span><strong>${escapeHtml(formatBrl(metrics.casaTotal))}</strong></div>
    <div class="card"><span>Carro</span><strong>${escapeHtml(formatBrl(metrics.carroTotal))}</strong></div>
    <div class="card"><span>Média mensal</span><strong>${metrics.averageMonthlySpend !== null ? escapeHtml(formatBrl(metrics.averageMonthlySpend)) : "—"}</strong></div>
  </div>
  <h2>Por categoria</h2>
  <table>
    <thead><tr><th>Grupo</th><th>Categoria</th><th>Registros</th><th>Total</th><th>%</th></tr></thead>
    <tbody>${catRows}</tbody>
  </table>
  <h2>Por forma de pagamento</h2>
  <table>
    <thead><tr><th>Forma de pagamento</th><th>Registros</th><th>Total</th><th>%</th></tr></thead>
    <tbody>${paymentRows || '<tr><td colspan="4">Nenhum lançamento neste período.</td></tr>'}</tbody>
  </table>
  <h2>Últimos lançamentos (${filtered.length})</h2>
  <table>
    <thead><tr><th>Data</th><th>Grupo</th><th>Categoria</th><th>Descrição</th><th>Pagamento</th><th>Valor</th></tr></thead>
    <tbody>${itemRows || '<tr><td colspan="6">Nenhum lançamento neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}
