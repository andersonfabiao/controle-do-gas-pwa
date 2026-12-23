export type EnergyTariffFlag = "verde" | "amarela" | "vermelha1" | "vermelha2";

export type EnergyPeriodOption = "6 meses" | "1 ano" | "Tudo";

export type EnergyBillBreakdown = {
  /** Compra de energia (R$) */
  energyPurchase?: number | null;
  /** Serviço de distribuição de energia (R$) */
  distribution?: number | null;
  /** Serviço de transmissão (R$) */
  transmission?: number | null;
  /** Encargos setoriais (R$) */
  sectorCharges?: number | null;
  /** Impostos diretos e encargos (R$) */
  taxes?: number | null;
  /** Iluminação pública / COSIP (R$) */
  publicLighting?: number | null;
  /** Outros serviços, créditos ou ajustes (R$, pode ser negativo) */
  otherServices?: number | null;
};

export type EnergyTariffFlagPeriod = {
  flag: EnergyTariffFlag;
  /** Data inicial no formato YYYY-MM-DD */
  startDate: string;
  /** Data final no formato YYYY-MM-DD */
  endDate: string;
};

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
  /** Bandeira tarifária predominante / mais severa */
  tariffFlag: EnergyTariffFlag;
  /** Concessionária (ex.: Energisa, Enel, CPFL, Cemig) */
  provider?: string;
  /** Leitura atual do medidor (opcional) */
  meterReading?: number | null;
  /** Leitura anterior do medidor (opcional) */
  previousReading?: number | null;
  /** Data da leitura anterior no formato YYYY-MM-DD (opcional) */
  previousReadingDate?: string;
  /** Data da leitura atual no formato YYYY-MM-DD (opcional) */
  readingDate?: string;
  /** Quantidade de dias do ciclo de leitura (opcional) */
  billingDays?: number | null;
  /** Composição detalhada da fatura em R$ (opcional) */
  breakdown?: EnergyBillBreakdown;
  /** Bandeiras tarifárias por subperíodo do ciclo (opcional) */
  tariffFlagPeriods?: EnergyTariffFlagPeriod[];
  /** Forma de pagamento (ex.: Pix, Cartão de crédito, Boleto, Débito em conta) */
  mode?: string;
  /** Parcelas quando pago no cartão de crédito */
  installments?: number;
  /** Observações */
  notes?: string;
};

export type EnergyBreakdownItem = {
  key:
    | "energyPurchase"
    | "distribution"
    | "transmission"
    | "sectorCharges"
    | "energyAndGrid"
    | "taxes"
    | "publicLighting"
    | "otherServices";
  label: string;
  amount: number;
  percent: number;
  isCredit?: boolean;
};

export type EnergyBreakdownSummary = {
  billsWithBreakdown: number;
  billsWithFullBreakdown: number;
  isFullBreakdown: boolean;
  totalAmount: number;
  taxesTotal: number;
  taxesPercent: number;
  publicLightingTotal: number;
  publicLightingPercent: number;
  otherServicesTotal: number;
  items: EnergyBreakdownItem[];
};

export type ParsedEnergisaBill = {
  month: string | null;
  amount: number;
  kwh: number;
  tariffFlag: EnergyTariffFlag;
  tariffFlagPeriods: EnergyTariffFlagPeriod[];
  billingDays: number | null;
  previousReading: number | null;
  previousReadingDate: string | null;
  meterReading: number | null;
  readingDate: string | null;
  breakdown: EnergyBillBreakdown;
  provider: string;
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
  averageDailyKwh: number | null;
  averageDailyCost: number | null;
  averageBillingDays: number | null;
  breakdownSummary: EnergyBreakdownSummary | null;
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

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? roundMoney(value)
    : null;
}

export function normalizeEnergyBreakdown(
  raw: unknown,
): EnergyBillBreakdown | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Partial<EnergyBillBreakdown>;
  const normalized: EnergyBillBreakdown = {};

  const energyPurchase = finiteOrNull(obj.energyPurchase);
  const distribution = finiteOrNull(obj.distribution);
  const transmission = finiteOrNull(obj.transmission);
  const sectorCharges = finiteOrNull(obj.sectorCharges);
  const taxes = finiteOrNull(obj.taxes);
  const publicLighting = finiteOrNull(obj.publicLighting);
  const otherServices = finiteOrNull(obj.otherServices);

  if (energyPurchase !== null) normalized.energyPurchase = energyPurchase;
  if (distribution !== null) normalized.distribution = distribution;
  if (transmission !== null) normalized.transmission = transmission;
  if (sectorCharges !== null) normalized.sectorCharges = sectorCharges;
  if (taxes !== null) normalized.taxes = taxes;
  if (publicLighting !== null) normalized.publicLighting = publicLighting;
  if (otherServices !== null) normalized.otherServices = otherServices;

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

export function hasFullEnergyBreakdown(
  breakdown?: EnergyBillBreakdown,
): boolean {
  if (!breakdown) return false;
  return (
    typeof breakdown.energyPurchase === "number" &&
    typeof breakdown.distribution === "number" &&
    typeof breakdown.transmission === "number" &&
    typeof breakdown.sectorCharges === "number"
  );
}

export function hasAnyEnergyBreakdown(
  breakdown?: EnergyBillBreakdown,
): boolean {
  if (!breakdown) return false;
  return (
    typeof breakdown.energyPurchase === "number" ||
    typeof breakdown.distribution === "number" ||
    typeof breakdown.transmission === "number" ||
    typeof breakdown.sectorCharges === "number" ||
    typeof breakdown.taxes === "number" ||
    typeof breakdown.publicLighting === "number" ||
    typeof breakdown.otherServices === "number"
  );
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

export function getDailyKwh(bill: EnergyBill): number | null {
  if (
    typeof bill.billingDays !== "number" ||
    !Number.isFinite(bill.billingDays) ||
    bill.billingDays <= 0 ||
    typeof bill.kwh !== "number" ||
    !Number.isFinite(bill.kwh) ||
    bill.kwh <= 0
  ) {
    return null;
  }
  return bill.kwh / bill.billingDays;
}

export function getDailyCost(bill: EnergyBill): number | null {
  if (
    typeof bill.billingDays !== "number" ||
    !Number.isFinite(bill.billingDays) ||
    bill.billingDays <= 0 ||
    typeof bill.amount !== "number" ||
    !Number.isFinite(bill.amount) ||
    bill.amount <= 0
  ) {
    return null;
  }
  return bill.amount / bill.billingDays;
}

export function buildEnergyBreakdownSummary(
  bills: EnergyBill[],
): EnergyBreakdownSummary | null {
  const withBreakdown = bills.filter((b) => hasAnyEnergyBreakdown(b.breakdown));
  if (withBreakdown.length === 0) return null;

  const totalAmount = withBreakdown.reduce((s, b) => s + b.amount, 0);
  if (!(totalAmount > 0)) return null;

  const billsWithFullBreakdown = withBreakdown.filter((b) =>
    hasFullEnergyBreakdown(b.breakdown),
  ).length;
  const isFullBreakdown = billsWithFullBreakdown === withBreakdown.length;

  let energyPurchase = 0;
  let distribution = 0;
  let transmission = 0;
  let sectorCharges = 0;
  let energyAndGrid = 0;
  let taxes = 0;
  let publicLighting = 0;
  let otherServices = 0;

  for (const b of withBreakdown) {
    const bd = b.breakdown!;
    const t = bd.taxes ?? 0;
    const pl = bd.publicLighting ?? 0;
    const os = bd.otherServices ?? 0;
    taxes += t;
    publicLighting += pl;
    otherServices += os;

    if (isFullBreakdown) {
      energyPurchase += bd.energyPurchase ?? 0;
      distribution += bd.distribution ?? 0;
      transmission += bd.transmission ?? 0;
      sectorCharges += bd.sectorCharges ?? 0;
    } else if (hasFullEnergyBreakdown(bd)) {
      energyAndGrid +=
        (bd.energyPurchase ?? 0) +
        (bd.distribution ?? 0) +
        (bd.transmission ?? 0) +
        (bd.sectorCharges ?? 0);
    } else {
      energyAndGrid += Math.max(0, b.amount - t - pl - os);
    }
  }

  const positiveBase = isFullBreakdown
    ? energyPurchase +
      distribution +
      transmission +
      sectorCharges +
      taxes +
      publicLighting +
      Math.max(0, otherServices)
    : energyAndGrid + taxes + publicLighting + Math.max(0, otherServices);
  const denom = positiveBase > 0 ? positiveBase : totalAmount;

  const rawItems: EnergyBreakdownItem[] = isFullBreakdown
    ? [
        {
          key: "energyPurchase",
          label: "Compra de energia",
          amount: roundMoney(energyPurchase),
          percent: (energyPurchase / denom) * 100,
        },
        {
          key: "taxes",
          label: "Impostos e encargos diretos",
          amount: roundMoney(taxes),
          percent: (taxes / denom) * 100,
        },
        {
          key: "distribution",
          label: "Distribuição",
          amount: roundMoney(distribution),
          percent: (distribution / denom) * 100,
        },
        {
          key: "sectorCharges",
          label: "Encargos setoriais",
          amount: roundMoney(sectorCharges),
          percent: (sectorCharges / denom) * 100,
        },
        {
          key: "transmission",
          label: "Transmissão",
          amount: roundMoney(transmission),
          percent: (transmission / denom) * 100,
        },
        {
          key: "publicLighting",
          label: "Iluminação pública",
          amount: roundMoney(publicLighting),
          percent: (publicLighting / denom) * 100,
        },
      ]
    : [
        {
          key: "energyAndGrid",
          label: "Energia e rede",
          amount: roundMoney(energyAndGrid),
          percent: (energyAndGrid / denom) * 100,
        },
        {
          key: "taxes",
          label: "Impostos e encargos diretos",
          amount: roundMoney(taxes),
          percent: (taxes / denom) * 100,
        },
        {
          key: "publicLighting",
          label: "Iluminação pública",
          amount: roundMoney(publicLighting),
          percent: (publicLighting / denom) * 100,
        },
      ];

  const items = rawItems
    .filter((i) => Math.abs(i.amount) > 0.005)
    .sort((a, b) => b.amount - a.amount);

  if (Math.abs(otherServices) > 0.005) {
    items.push({
      key: "otherServices",
      label: otherServices < 0 ? "Créditos / bônus" : "Outros serviços",
      amount: roundMoney(otherServices),
      percent: (Math.abs(otherServices) / denom) * 100,
      isCredit: otherServices < 0,
    });
  }

  return {
    billsWithBreakdown: withBreakdown.length,
    billsWithFullBreakdown,
    isFullBreakdown,
    totalAmount: roundMoney(totalAmount),
    taxesTotal: roundMoney(taxes),
    taxesPercent: (taxes / denom) * 100,
    publicLightingTotal: roundMoney(publicLighting),
    publicLightingPercent: (publicLighting / denom) * 100,
    otherServicesTotal: roundMoney(otherServices),
    items,
  };
}

function parseBrDateToIso(value: string): string | null {
  const m = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return isValidIsoDate(iso) ? iso : null;
}

function parseMoneyValue(value: string | undefined): number | null {
  if (!value) return null;
  const m = value.match(/R\$\s*(-?\d+(?:[.,]\d+)?)/i);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) ? roundMoney(n) : null;
}

function mapFlagName(raw: string): EnergyTariffFlag {
  const clean = raw.trim().toLowerCase();
  if (clean.includes("vermelha") && clean.includes("2")) return "vermelha2";
  if (clean.includes("vermelha")) return "vermelha1";
  if (clean.includes("amarela")) return "amarela";
  return "verde";
}

const FLAG_SEVERITY: Record<EnergyTariffFlag, number> = {
  verde: 0,
  amarela: 1,
  vermelha1: 2,
  vermelha2: 3,
};

/**
 * Interpreta um bloco "Entenda seu consumo" copiado do site/app da Energisa.
 */
export function parseEnergisaBillText(rawText: string): ParsedEnergisaBill | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  const startIdx = lines.findIndex((l) =>
    l.toLowerCase().includes("entenda seu consumo"),
  );
  const slice = startIdx >= 0 ? lines.slice(startIdx + 1) : lines;

  const amountLine = slice.find((l) => /^R\$\s*-?\d/i.test(l));
  const amount = parseMoneyValue(amountLine);
  const kwhLine = slice.find((l) => /^\d+\s*kwh$/i.test(l));
  const kwhMatch = kwhLine?.match(/(\d+)/);
  const kwh = kwhMatch ? Number(kwhMatch[1]) : null;

  if (amount === null || amount <= 0 || kwh === null || kwh < 0) {
    return null;
  }

  const getAfter = (prefix: string): string | undefined => {
    const idx = slice.findIndex((l) =>
      l.toLowerCase().startsWith(prefix.toLowerCase()),
    );
    return idx >= 0 ? slice[idx + 1] : undefined;
  };

  const breakdown: EnergyBillBreakdown = {};
  const distribution = parseMoneyValue(
    getAfter("Serviço de distribuição de energia"),
  );
  const energyPurchase = parseMoneyValue(getAfter("Compra de energia"));
  const transmission = parseMoneyValue(getAfter("Serviço de transmissão"));
  const sectorCharges = parseMoneyValue(getAfter("Encargos setoriais"));
  const taxes = parseMoneyValue(getAfter("Impostos diretos e encargos"));
  const publicLighting = parseMoneyValue(getAfter("Iluminação pública"));
  const otherServices = parseMoneyValue(getAfter("Outros serviços"));

  if (energyPurchase !== null) breakdown.energyPurchase = energyPurchase;
  if (distribution !== null) breakdown.distribution = distribution;
  if (transmission !== null) breakdown.transmission = transmission;
  if (sectorCharges !== null) breakdown.sectorCharges = sectorCharges;
  if (taxes !== null) breakdown.taxes = taxes;
  if (publicLighting !== null) breakdown.publicLighting = publicLighting;
  if (otherServices !== null) breakdown.otherServices = otherServices;

  const tariffFlagPeriods: EnergyTariffFlagPeriod[] = [];
  for (let i = 0; i < slice.length; i++) {
    if (slice[i].toLowerCase() === "bandeira" && slice[i + 1] && slice[i + 2]) {
      const range = slice[i + 2].match(
        /(\d{2}\/\d{2}\/\d{4})\s*a\s*(\d{2}\/\d{2}\/\d{4})/i,
      );
      if (range) {
        const startDate = parseBrDateToIso(range[1]);
        const endDate = parseBrDateToIso(range[2]);
        if (startDate && endDate) {
          tariffFlagPeriods.push({
            flag: mapFlagName(slice[i + 1]),
            startDate,
            endDate,
          });
        }
      }
    }
  }

  const tariffFlag: EnergyTariffFlag = tariffFlagPeriods.reduce<EnergyTariffFlag>(
    (worst, p) =>
      FLAG_SEVERITY[p.flag] > FLAG_SEVERITY[worst] ? p.flag : worst,
    "verde",
  );

  const daysMatch = getAfter("Período")?.match(/(\d+)\s*dias?/i);
  const billingDays = daysMatch ? Number(daysMatch[1]) : null;

  const prevReadMatch = getAfter("Leitura Anterior")?.match(/(\d+)/);
  const previousReading = prevReadMatch ? Number(prevReadMatch[1]) : null;

  const curReadMatch = getAfter("Leitura atual")?.match(/(\d+)/);
  const meterReading = curReadMatch ? Number(curReadMatch[1]) : null;

  const rawPrevDate = getAfter("Data da leitura anterior");
  const previousReadingDate =
    (rawPrevDate ? parseBrDateToIso(rawPrevDate) : null) ??
    tariffFlagPeriods[0]?.startDate ??
    null;

  const rawCurDate = getAfter("Data da leitura atual");
  const readingDate = rawCurDate ? parseBrDateToIso(rawCurDate) : null;
  const month = readingDate ? readingDate.slice(0, 7) : null;

  return {
    month,
    amount,
    kwh,
    tariffFlag,
    tariffFlagPeriods,
    billingDays,
    previousReading,
    previousReadingDate,
    meterReading,
    readingDate,
    breakdown,
    provider: "Energisa",
  };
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
      const breakdown = normalizeEnergyBreakdown(b.breakdown);
      const billingDays =
        typeof b.billingDays === "number" &&
        Number.isFinite(b.billingDays) &&
        b.billingDays > 0
          ? Math.round(b.billingDays)
          : null;
      const previousReading =
        typeof b.previousReading === "number" &&
        Number.isFinite(b.previousReading) &&
        b.previousReading >= 0
          ? Math.round(b.previousReading)
          : null;
      const tariffFlagPeriods = Array.isArray(b.tariffFlagPeriods)
        ? b.tariffFlagPeriods.filter(
            (p) =>
              p &&
              isValidIsoDate(p.startDate) &&
              isValidIsoDate(p.endDate) &&
              (p.flag === "verde" ||
                p.flag === "amarela" ||
                p.flag === "vermelha1" ||
                p.flag === "vermelha2"),
          )
        : undefined;

      const mode = typeof b.mode === "string" ? b.mode.trim() : "";
      const isCredit = mode
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes("credito");
      const installments =
        isCredit &&
        typeof b.installments === "number" &&
        Number.isFinite(b.installments) &&
        b.installments >= 1
          ? Math.min(48, Math.round(b.installments))
          : undefined;

      return {
        ...b,
        dueDate: isValidIsoDate(b.dueDate) ? b.dueDate : `${b.month}-10`,
        paid: Boolean(b.paid),
        tariffFlag,
        ...(mode ? { mode } : {}),
        ...(installments !== undefined ? { installments } : {}),
        ...(billingDays !== null ? { billingDays } : {}),
        ...(previousReading !== null ? { previousReading } : {}),
        ...(b.previousReadingDate && isValidIsoDate(b.previousReadingDate)
          ? { previousReadingDate: b.previousReadingDate }
          : {}),
        ...(b.readingDate && isValidIsoDate(b.readingDate)
          ? { readingDate: b.readingDate }
          : {}),
        ...(breakdown ? { breakdown } : {}),
        ...(tariffFlagPeriods && tariffFlagPeriods.length > 0
          ? { tariffFlagPeriods }
          : {}),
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
      averageDailyKwh: null,
      averageDailyCost: null,
      averageBillingDays: null,
      breakdownSummary: null,
    };
  }

  const lastBill = filtered[filtered.length - 1];
  const previousBill = filtered.length >= 2 ? filtered[filtered.length - 2] : null;
  const hasCreditInstallments = allSorted.some(
    (b) =>
      typeof b.installments === "number" &&
      b.installments > 1 &&
      typeof b.mode === "string" &&
      b.mode
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes("credito"),
  );
  let totalSpent = filtered.reduce((s, b) => s + b.amount, 0);
  if (hasCreditInstallments) {
    const currentYm = referenceDate.slice(0, 7);
    const months = period === "6 meses" ? 6 : 12;
    const [cy, cm] = currentYm.split("-").map(Number);
    const startDt = new Date(cy, cm - 1 - (months - 1), 1);
    const startYm = `${startDt.getFullYear()}-${String(startDt.getMonth() + 1).padStart(2, "0")}`;
    let installmentTotal = 0;
    for (const b of allSorted) {
      const isCredit =
        typeof b.mode === "string" &&
        b.mode
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .includes("credito");
      const inst =
        isCredit && typeof b.installments === "number" && b.installments > 1
          ? Math.min(48, Math.round(b.installments))
          : 1;
      const cents = Math.round(b.amount * 100);
      const base = Math.floor(cents / inst);
      const rem = cents - base * inst;
      const [by, bm] = b.month.split("-").map(Number);
      for (let i = 0; i < inst; i++) {
        const dt = new Date(by, bm - 1 + i, 1);
        const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
        if (period === "Tudo" || (ym >= startYm && ym <= currentYm)) {
          installmentTotal += (base + (i < rem ? 1 : 0)) / 100;
        }
      }
    }
    totalSpent = installmentTotal;
  }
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

  const billsWithDays = filtered.filter(
    (b) => typeof b.billingDays === "number" && b.billingDays > 0,
  );
  const totalBillingDays = billsWithDays.reduce(
    (s, b) => s + (b.billingDays ?? 0),
    0,
  );
  const billsWithDaysAndKwh = billsWithDays.filter((b) => b.kwh > 0);
  const daysForKwh = billsWithDaysAndKwh.reduce(
    (s, b) => s + (b.billingDays ?? 0),
    0,
  );
  const averageDailyKwh =
    daysForKwh > 0
      ? billsWithDaysAndKwh.reduce((s, b) => s + b.kwh, 0) / daysForKwh
      : null;
  const averageDailyCost =
    totalBillingDays > 0
      ? billsWithDays.reduce((s, b) => s + b.amount, 0) / totalBillingDays
      : null;
  const averageBillingDays =
    billsWithDays.length > 0 ? totalBillingDays / billsWithDays.length : null;
  const breakdownSummary = buildEnergyBreakdownSummary(filtered);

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
    averageDailyKwh,
    averageDailyCost,
    averageBillingDays,
    breakdownSummary,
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
  if (metrics.averageDailyKwh !== null) {
    lines.push(
      `Consumo médio diário (kWh/dia);${metrics.averageDailyKwh.toFixed(2).replace(".", ",")}`,
    );
  }
  if (metrics.breakdownSummary) {
    lines.push(
      `Impostos diretos no período (R$);${metrics.breakdownSummary.taxesTotal.toFixed(2).replace(".", ",")}`,
    );
    lines.push(
      `Iluminação pública no período (R$);${metrics.breakdownSummary.publicLightingTotal.toFixed(2).replace(".", ",")}`,
    );
  }
  lines.push("");

  lines.push("HISTÓRICO DE CONTAS NO PERÍODO");
  lines.push(
    "Mês Ref.;Vencimento;Status;Pagamento;Dias;Consumo (kWh);kWh/dia;Valor (R$);R$/kWh;Impostos (R$);Ilum. Pública (R$);Bandeira;Concessionária;Observações",
  );
  for (const b of [...filtered].reverse()) {
    const costPerKwh = getCostPerKwh(b);
    const dailyKwh = getDailyKwh(b);
    const payLabel = b.mode
      ? b.installments && b.installments >= 1
        ? `${b.mode} (${b.installments}×)`
        : b.mode
      : "";
    lines.push(
      [
        formatBrMonth(b.month),
        formatBrDate(b.dueDate),
        b.paid ? "Paga" : "Em aberto",
        escapeCsvCell(payLabel),
        b.billingDays ? String(b.billingDays) : "-",
        String(b.kwh),
        dailyKwh !== null ? dailyKwh.toFixed(2).replace(".", ",") : "-",
        b.amount.toFixed(2).replace(".", ","),
        costPerKwh !== null ? costPerKwh.toFixed(3).replace(".", ",") : "-",
        typeof b.breakdown?.taxes === "number"
          ? b.breakdown.taxes.toFixed(2).replace(".", ",")
          : "-",
        typeof b.breakdown?.publicLighting === "number"
          ? b.breakdown.publicLighting.toFixed(2).replace(".", ",")
          : "-",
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
      const daily = getDailyKwh(b);
      const payLabel = b.mode
        ? b.installments && b.installments >= 1
          ? `${b.mode} (${b.installments}×)`
          : b.mode
        : "—";
      return `<tr>
        <td>${escapeHtml(formatBrMonth(b.month))}</td>
        <td>${escapeHtml(formatBrDate(b.dueDate))}</td>
        <td>${b.paid ? "Paga" : "Em aberto"}</td>
        <td>${escapeHtml(payLabel)}</td>
        <td>${b.billingDays ? `${b.billingDays} d` : "—"}</td>
        <td>${b.kwh} kWh${daily !== null ? ` (${daily.toFixed(1).replace(".", ",")}/d)` : ""}</td>
        <td>${escapeHtml(formatBrl(b.amount))}</td>
        <td>${rate !== null ? `R$ ${rate.toFixed(2).replace(".", ",")}` : "—"}</td>
        <td>${typeof b.breakdown?.taxes === "number" ? escapeHtml(formatBrl(b.breakdown.taxes)) : "—"}</td>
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
      <tr><th>Ref.</th><th>Vencimento</th><th>Status</th><th>Pagamento</th><th>Ciclo</th><th>Consumo</th><th>Valor</th><th>R$/kWh</th><th>Impostos</th><th>Bandeira</th></tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="10">Sem contas registradas neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}
