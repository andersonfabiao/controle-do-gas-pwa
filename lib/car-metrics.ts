export type FuelType =
  | "gasolina"
  | "gasolina_aditivada"
  | "etanol"
  | "diesel"
  | "gnv"
  | "eletrico";

export type MaintenanceCategory =
  | "oleo"
  | "revisao"
  | "pneus"
  | "freios"
  | "bateria"
  | "ipva"
  | "seguro"
  | "licenciamento"
  | "estetica"
  | "outros";

export type CarPeriodOption = "1 mês" | "6 meses" | "1 ano" | "Tudo";

export type CarFuelEntry = {
  id?: number;
  date: string;
  odometer: number;
  fuelType: FuelType;
  liters: number;
  pricePerLiter: number;
  totalPrice: number;
  discount?: number;
  fullTank: boolean;
  station: string;
  mode: string;
  installments?: number;
  notes?: string;
};

export type FuelPricingInput = {
  grossTotal: number | null;
  pumpPricePerLiter: number | null;
  liters: number | null;
  discount: number | null;
  paidTotal: number | null;
};

export type FuelPricingResult = {
  grossTotal: number;
  pumpPricePerLiter: number;
  liters: number;
  discount: number;
  paidTotal: number;
  effectivePricePerLiter: number;
  savingsPerLiter: number;
  discountPercent: number;
  valid: boolean;
};

export type CarMaintenanceEntry = {
  id?: number;
  date: string;
  category: MaintenanceCategory;
  title: string;
  cost: number;
  odometer?: number | null;
  provider: string;
  mode: string;
  installments?: number;
  nextDueDate?: string | null;
  nextDueKm?: number | null;
  policyNumber?: string;
  deductible?: number | null;
  notes?: string;
};

export type CarMaintenanceInstallmentSlice = CarMaintenanceEntry & {
  originalCost: number;
  installmentIndex: number;
  installmentCount: number;
  month: string;
  sourceKey: string;
};

export type CarFuelInstallmentSlice = CarFuelEntry & {
  originalTotalPrice: number;
  installmentIndex: number;
  installmentCount: number;
  month: string;
  sourceKey: string;
};

export type CarInsuranceSummary = {
  latest: CarMaintenanceEntry | null;
  count: number;
  status: "none" | "active" | "soon" | "expired" | "no_renewal";
  daysRemaining: number | null;
  totalDays: number | null;
  progressPercent: number | null;
  monthlyEquivalent: number | null;
  history: CarMaintenanceEntry[];
};

export type CarPeriodComparison = {
  previousTotal: number;
  delta: number;
  percent: number | null;
  previousByCategory: Partial<Record<MaintenanceCategory, number>>;
};

export type CarProfile = {
  name: string;
  plate: string;
  year: string;
  tankCapacity: number | null;
  defaultFuel: FuelType;
  boardKmPerLiter?: number | null;
  boardUpdatedAt?: string | null;
};

export type CarMileageMetrics = {
  kmPerDay: number | null;
  kmInPeriod: number | null;
  daysTracked: number;
  readingsCount: number;
  isEstimatedPeriodKm: boolean;
  startOdometer: number | null;
  endOdometer: number | null;
};

export type CarReminderSettings = {
  enabled: boolean;
  leadDays: number;
  leadKm: number;
};

export type FuelEfficiencySegment = {
  entryId?: number;
  date: string;
  fuelType: FuelType;
  kmDriven: number;
  liters: number;
  totalCost: number;
  kmPerLiter: number;
  costPerKm: number;
  startOdometer: number;
  endOdometer: number;
};

export type StationStats = {
  name: string;
  normalizedName: string;
  count: number;
  minPricePerLiter: number;
  averagePricePerLiter: number;
  lastPricePerLiter: number;
  lastDate: string;
  isLowest: boolean;
};

export type EthanolVsGasolineInsight = {
  gasolinePrice: number;
  ethanolPrice: number;
  priceRatio: number;
  thresholdRatio: number;
  basedOnRealEfficiency: boolean;
  recommended: "etanol" | "gasolina" | "empate";
  gasolineKmPerLiter: number | null;
  ethanolKmPerLiter: number | null;
};

export type CarFuelMetrics = {
  count: number;
  totalSpent: number;
  totalLiters: number;
  averagePricePerLiter: number | null;
  lastFuel: CarFuelEntry | null;
  segments: FuelEfficiencySegment[];
  averageKmPerLiter: number | null;
  lastKmPerLiter: number | null;
  bestKmPerLiter: number | null;
  averageCostPerKm: number | null;
  totalKmTracked: number;
  estimatedMonthlySpend: number | null;
  byFuelType: Partial<
    Record<
      FuelType,
      {
        count: number;
        totalSpent: number;
        totalLiters: number;
        avgPricePerLiter: number;
        avgKmPerLiter: number | null;
      }
    >
  >;
  ethanolVsGasoline: EthanolVsGasolineInsight | null;
  stations: StationStats[];
};

export type MaintenanceCategoryTotal = {
  category: MaintenanceCategory;
  count: number;
  totalCost: number;
  percent: number;
};

export type MaintenanceProviderStats = {
  name: string;
  count: number;
  totalCost: number;
  lastDate: string;
};

export type CarMaintenanceMetrics = {
  count: number;
  totalSpent: number;
  averageCost: number | null;
  lastMaintenance: CarMaintenanceEntry | null;
  byCategory: MaintenanceCategoryTotal[];
  providers: MaintenanceProviderStats[];
};

export type CarMaintenanceAlertItem = {
  entry: CarMaintenanceEntry;
  level: "soon" | "due" | "overdue";
  reason: "date" | "km" | "both";
  daysDelta: number | null;
  kmDelta: number | null;
  title: string;
  detail: string;
};

export type CarReminderSummary = {
  active: boolean;
  level: "none" | "soon" | "due" | "overdue";
  alerts: CarMaintenanceAlertItem[];
  nextAlertDate: string | null;
  title: string;
  detail: string;
};

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  gasolina: "Gasolina",
  gasolina_aditivada: "Gas. Aditivada",
  etanol: "Etanol",
  diesel: "Diesel",
  gnv: "GNV",
  eletrico: "Elétrico",
};

export const FUEL_UNIT_LABELS: Record<FuelType, string> = {
  gasolina: "L",
  gasolina_aditivada: "L",
  etanol: "L",
  diesel: "L",
  gnv: "m³",
  eletrico: "kWh",
};

export const MAINTENANCE_CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  oleo: "Óleo e filtros",
  revisao: "Revisão",
  pneus: "Pneus e rodas",
  freios: "Freios",
  bateria: "Bateria / Elétrica",
  ipva: "IPVA",
  seguro: "Seguro",
  licenciamento: "Licenciamento",
  estetica: "Lavagem / Estética",
  outros: "Outros",
};

export const DEFAULT_CAR_PROFILE: CarProfile = {
  name: "Meu Carro",
  plate: "",
  year: "",
  tankCapacity: null,
  defaultFuel: "gasolina",
  boardKmPerLiter: null,
  boardUpdatedAt: null,
};

export const DEFAULT_CAR_REMINDER: CarReminderSettings = {
  enabled: true,
  leadDays: 15,
  leadKm: 500,
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

function shiftMonthKey(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

function shiftIsoDateByMonths(iso: string, deltaMonths: number): string {
  if (!isValidIsoDate(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(y, m - 1 + deltaMonths, 1);
  const ty = target.getFullYear();
  const tm = target.getMonth() + 1;
  const lastDay = new Date(ty, tm, 0).getDate();
  return `${ty}-${String(tm).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}

function splitCarAmountIntoInstallments(total: number, count: number): number[] {
  const safeCount = Math.max(1, Math.round(count));
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / safeCount);
  const remainder = totalCents - baseCents * safeCount;
  const out: number[] = [];
  for (let i = 0; i < safeCount; i++) {
    out.push((baseCents + (i < remainder ? 1 : 0)) / 100);
  }
  return out;
}

function resolveCarInstallmentCount(
  mode?: string,
  installments?: number,
): number {
  const cleanMode =
    typeof mode === "string"
      ? mode
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
      : "";
  if (!cleanMode.includes("credito")) return 1;
  if (
    typeof installments === "number" &&
    Number.isFinite(installments) &&
    installments > 1
  ) {
    return Math.min(48, Math.round(installments));
  }
  return 1;
}

function isMonthInCarPeriod(
  monthKey: string,
  period: CarPeriodOption,
  referenceDate: string,
): boolean {
  if (period === "Tudo") return true;
  const currentMonth = referenceDate.slice(0, 7);
  const months = period === "1 mês" ? 1 : period === "6 meses" ? 6 : 12;
  const startMonth = shiftMonthKey(currentMonth, -(months - 1));
  return monthKey >= startMonth && monthKey <= currentMonth;
}

export function expandCarMaintenanceInstallments(
  items: CarMaintenanceEntry[],
): CarMaintenanceInstallmentSlice[] {
  const sorted = sanitizeAndSortCarMaintenances(items);
  const slices: CarMaintenanceInstallmentSlice[] = [];
  for (let idx = 0; idx < sorted.length; idx++) {
    const m = sorted[idx];
    const sourceKey = `maint-${m.id ?? idx}-${m.date}-${m.cost}`;
    const inst = resolveCarInstallmentCount(m.mode, m.installments);
    if (inst <= 1) {
      slices.push({
        ...m,
        originalCost: m.cost,
        installmentIndex: 1,
        installmentCount: 1,
        month: m.date.slice(0, 7),
        sourceKey,
      });
      continue;
    }
    const parts = splitCarAmountIntoInstallments(m.cost, inst);
    for (let i = 0; i < inst; i++) {
      const sliceDate = shiftIsoDateByMonths(m.date, i);
      slices.push({
        ...m,
        date: sliceDate,
        cost: parts[i],
        originalCost: m.cost,
        installmentIndex: i + 1,
        installmentCount: inst,
        month: sliceDate.slice(0, 7),
        sourceKey,
      });
    }
  }
  return slices.sort((a, b) => a.date.localeCompare(b.date));
}

export function getCarMaintenanceSlicesForPeriod(
  items: CarMaintenanceEntry[],
  period: CarPeriodOption,
  referenceDate: string = getTodayIso(),
): CarMaintenanceInstallmentSlice[] {
  return expandCarMaintenanceInstallments(items).filter((s) =>
    isMonthInCarPeriod(s.month, period, referenceDate),
  );
}

export function expandCarFuelInstallments(
  fuels: CarFuelEntry[],
): CarFuelInstallmentSlice[] {
  const sorted = sanitizeAndSortCarFuels(fuels);
  const slices: CarFuelInstallmentSlice[] = [];
  for (let idx = 0; idx < sorted.length; idx++) {
    const f = sorted[idx];
    const sourceKey = `fuel-${f.id ?? idx}-${f.date}-${f.totalPrice}`;
    const inst = resolveCarInstallmentCount(f.mode, f.installments);
    if (inst <= 1) {
      slices.push({
        ...f,
        originalTotalPrice: f.totalPrice,
        installmentIndex: 1,
        installmentCount: 1,
        month: f.date.slice(0, 7),
        sourceKey,
      });
      continue;
    }
    const parts = splitCarAmountIntoInstallments(f.totalPrice, inst);
    for (let i = 0; i < inst; i++) {
      const sliceDate = shiftIsoDateByMonths(f.date, i);
      slices.push({
        ...f,
        date: sliceDate,
        totalPrice: parts[i],
        originalTotalPrice: f.totalPrice,
        installmentIndex: i + 1,
        installmentCount: inst,
        month: sliceDate.slice(0, 7),
        sourceKey,
      });
    }
  }
  return slices.sort((a, b) => a.date.localeCompare(b.date));
}

export function getCarFuelSlicesForPeriod(
  fuels: CarFuelEntry[],
  period: CarPeriodOption,
  referenceDate: string = getTodayIso(),
): CarFuelInstallmentSlice[] {
  return expandCarFuelInstallments(fuels).filter((s) =>
    isMonthInCarPeriod(s.month, period, referenceDate),
  );
}

function getTodayIso(now: Date = new Date()): string {
  return formatIsoDate(now);
}

function formatBrDate(iso: string): string {
  return iso ? iso.split("-").reverse().join("/") : "";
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

function normalizePlaceName(name: string): string {
  return name.trim().toLowerCase();
}

export function normalizeCarProfile(raw: unknown): CarProfile {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_CAR_PROFILE };
  }
  const obj = raw as Partial<CarProfile>;
  const validFuel: FuelType =
    obj.defaultFuel && obj.defaultFuel in FUEL_TYPE_LABELS
      ? obj.defaultFuel
      : "gasolina";
  return {
    name:
      typeof obj.name === "string" && obj.name.trim()
        ? obj.name.trim()
        : DEFAULT_CAR_PROFILE.name,
    plate: typeof obj.plate === "string" ? obj.plate.trim().toUpperCase() : "",
    year: typeof obj.year === "string" ? obj.year.trim() : "",
    tankCapacity:
      typeof obj.tankCapacity === "number" &&
      Number.isFinite(obj.tankCapacity) &&
      obj.tankCapacity > 0
        ? obj.tankCapacity
        : null,
    defaultFuel: validFuel,
    boardKmPerLiter:
      typeof obj.boardKmPerLiter === "number" &&
      Number.isFinite(obj.boardKmPerLiter) &&
      obj.boardKmPerLiter > 0
        ? Number(obj.boardKmPerLiter.toFixed(2))
        : null,
    boardUpdatedAt:
      typeof obj.boardUpdatedAt === "string" && isValidIsoDate(obj.boardUpdatedAt)
        ? obj.boardUpdatedAt
        : null,
  };
}

export function computeFuelPricing(input: FuelPricingInput): FuelPricingResult {
  const pos = (v: number | null | undefined): number =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;

  let gross = pos(input.grossTotal);
  let pumpPrice = pos(input.pumpPricePerLiter);
  let liters = pos(input.liters);
  let discount = pos(input.discount);
  let paid = pos(input.paidTotal);

  if (!(gross > 0) && paid > 0 && discount > 0) {
    gross = paid + discount;
  }

  if (gross > 0 && pumpPrice > 0 && !(liters > 0)) {
    liters = gross / pumpPrice;
  } else if (gross > 0 && liters > 0 && !(pumpPrice > 0)) {
    pumpPrice = gross / liters;
  } else if (pumpPrice > 0 && liters > 0 && !(gross > 0)) {
    gross = pumpPrice * liters;
  } else if (!(gross > 0) && paid > 0 && liters > 0) {
    gross = paid + discount;
    pumpPrice = gross / liters;
  }

  if (gross > 0) {
    if (discount > 0 && !(paid > 0)) {
      paid = gross - discount;
    } else if (paid > 0 && !(discount > 0)) {
      discount = paid < gross ? gross - paid : 0;
    } else if (discount > 0 && paid > 0) {
      paid = gross - discount;
    } else {
      paid = gross;
      discount = 0;
    }
  }

  const effectivePricePerLiter =
    paid > 0 && liters > 0 ? paid / liters : 0;
  const savingsPerLiter =
    pumpPrice > effectivePricePerLiter && effectivePricePerLiter > 0
      ? pumpPrice - effectivePricePerLiter
      : 0;
  const discountPercent =
    gross > 0 && discount > 0 ? (discount / gross) * 100 : 0;

  const valid =
    gross > 0 &&
    paid > 0 &&
    liters > 0 &&
    effectivePricePerLiter > 0 &&
    discount >= 0 &&
    discount < gross;

  return {
    grossTotal: gross,
    pumpPricePerLiter: pumpPrice,
    liters,
    discount,
    paidTotal: paid,
    effectivePricePerLiter,
    savingsPerLiter,
    discountPercent,
    valid,
  };
}

export function sanitizeAndSortCarFuels(fuels: CarFuelEntry[]): CarFuelEntry[] {
  return fuels
    .filter(
      (f) =>
        typeof f?.date === "string" &&
        isValidIsoDate(f.date) &&
        typeof f?.totalPrice === "number" &&
        Number.isFinite(f.totalPrice) &&
        f.totalPrice > 0 &&
        typeof f?.liters === "number" &&
        Number.isFinite(f.liters) &&
        f.liters > 0,
    )
    .map((f) => {
      const pricePerLiter =
        typeof f.pricePerLiter === "number" &&
        Number.isFinite(f.pricePerLiter) &&
        f.pricePerLiter > 0
          ? f.pricePerLiter
          : f.totalPrice / f.liters;
      const discount =
        typeof f.discount === "number" &&
        Number.isFinite(f.discount) &&
        f.discount > 0
          ? Number(f.discount.toFixed(2))
          : undefined;
      return {
        ...f,
        odometer:
          typeof f.odometer === "number" &&
          Number.isFinite(f.odometer) &&
          f.odometer >= 0
            ? Math.round(f.odometer)
            : 0,
        pricePerLiter,
        ...(discount !== undefined ? { discount } : {}),
        fuelType:
          f.fuelType && f.fuelType in FUEL_TYPE_LABELS
            ? f.fuelType
            : "gasolina",
        fullTank: Boolean(f.fullTank),
        station: typeof f.station === "string" ? f.station.trim() : "",
        mode: typeof f.mode === "string" ? f.mode.trim() : "",
        ...(typeof f.installments === "number" &&
        Number.isFinite(f.installments) &&
        f.installments >= 1 &&
        typeof f.mode === "string" &&
        f.mode
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .includes("credito")
          ? { installments: Math.min(48, Math.round(f.installments)) }
          : { installments: undefined }),
      };
    })
    .sort((a, b) => {
      const dateDiff = a.date.localeCompare(b.date);
      if (dateDiff !== 0) return dateDiff;
      if (a.odometer !== b.odometer) return a.odometer - b.odometer;
      return (a.id ?? 0) - (b.id ?? 0);
    });
}

export function sanitizeAndSortCarMaintenances(
  items: CarMaintenanceEntry[],
): CarMaintenanceEntry[] {
  return items
    .filter(
      (m) =>
        typeof m?.date === "string" &&
        isValidIsoDate(m.date) &&
        typeof m?.cost === "number" &&
        Number.isFinite(m.cost) &&
        m.cost >= 0,
    )
    .map((m) => ({
      ...m,
      category:
        m.category && m.category in MAINTENANCE_CATEGORY_LABELS
          ? m.category
          : "outros",
      title:
        typeof m.title === "string" && m.title.trim()
          ? m.title.trim()
          : MAINTENANCE_CATEGORY_LABELS[m.category ?? "outros"] ?? "Manutenção",
      odometer:
        typeof m.odometer === "number" &&
        Number.isFinite(m.odometer) &&
        m.odometer > 0
          ? Math.round(m.odometer)
          : null,
      provider: typeof m.provider === "string" ? m.provider.trim() : "",
      mode: typeof m.mode === "string" ? m.mode.trim() : "",
      ...(typeof m.installments === "number" &&
      Number.isFinite(m.installments) &&
      m.installments >= 1 &&
      typeof m.mode === "string" &&
      m.mode
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes("credito")
        ? { installments: Math.min(48, Math.round(m.installments)) }
        : { installments: undefined }),
      nextDueDate:
        typeof m.nextDueDate === "string" && isValidIsoDate(m.nextDueDate)
          ? m.nextDueDate
          : null,
      nextDueKm:
        typeof m.nextDueKm === "number" &&
        Number.isFinite(m.nextDueKm) &&
        m.nextDueKm > 0
          ? Math.round(m.nextDueKm)
          : null,
      ...(typeof m.policyNumber === "string" && m.policyNumber.trim()
        ? { policyNumber: m.policyNumber.trim() }
        : { policyNumber: undefined }),
      ...(typeof m.deductible === "number" &&
      Number.isFinite(m.deductible) &&
      m.deductible > 0
        ? { deductible: Number(m.deductible.toFixed(2)) }
        : { deductible: null }),
    }))
    .sort((a, b) => {
      const dateDiff = a.date.localeCompare(b.date);
      if (dateDiff !== 0) return dateDiff;
      return (a.id ?? 0) - (b.id ?? 0);
    });
}

export function filterCarItemsByPeriod<T extends { date: string }>(
  items: T[],
  period: CarPeriodOption,
  referenceDate: string = getTodayIso(),
): T[] {
  if (period === "Tudo") return items;
  const months = period === "1 mês" ? 1 : period === "6 meses" ? 6 : 12;
  const cutoff = parseCivilDate(referenceDate);
  cutoff.setMonth(cutoff.getMonth() - months);
  const cutoffIso = formatIsoDate(cutoff);
  return items.filter((item) => item.date >= cutoffIso);
}

export function computeCarMileageMetrics(
  fuels: CarFuelEntry[],
  maintenances: CarMaintenanceEntry[],
  period: CarPeriodOption,
  referenceDate: string = getTodayIso(),
): CarMileageMetrics {
  const rawReadings: Array<{ date: string; odometer: number }> = [];

  for (const f of sanitizeAndSortCarFuels(fuels)) {
    if (f.odometer > 0) {
      rawReadings.push({ date: f.date, odometer: f.odometer });
    }
  }
  for (const m of sanitizeAndSortCarMaintenances(maintenances)) {
    if (typeof m.odometer === "number" && m.odometer > 0) {
      rawReadings.push({ date: m.date, odometer: m.odometer });
    }
  }

  rawReadings.sort((a, b) => {
    const dDiff = a.date.localeCompare(b.date);
    if (dDiff !== 0) return dDiff;
    return a.odometer - b.odometer;
  });

  if (rawReadings.length === 0) {
    return {
      kmPerDay: null,
      kmInPeriod: null,
      daysTracked: 0,
      readingsCount: 0,
      isEstimatedPeriodKm: false,
      startOdometer: null,
      endOdometer: null,
    };
  }

  const periodReadings = filterCarItemsByPeriod(
    rawReadings,
    period,
    referenceDate,
  );

  // Case 1: At least 2 odometer readings inside the selected period
  if (periodReadings.length >= 2) {
    const first = periodReadings[0];
    const last = periodReadings[periodReadings.length - 1];
    const kmDriven = Math.max(0, last.odometer - first.odometer);
    const spanDays = daysBetween(first.date, last.date);
    if (spanDays > 0 && kmDriven > 0) {
      return {
        kmPerDay: kmDriven / spanDays,
        kmInPeriod: kmDriven,
        daysTracked: spanDays,
        readingsCount: periodReadings.length,
        isEstimatedPeriodKm: false,
        startOdometer: first.odometer,
        endOdometer: last.odometer,
      };
    }
    // Same-day readings inside period: check if an earlier reading exists for daily pace
    const beforePeriod = rawReadings.filter((r) => r.date < first.date);
    if (beforePeriod.length > 0) {
      const prev = beforePeriod[beforePeriod.length - 1];
      const overallKm = Math.max(0, last.odometer - prev.odometer);
      const overallDays = daysBetween(prev.date, last.date);
      return {
        kmPerDay: overallDays > 0 && overallKm > 0 ? overallKm / overallDays : null,
        kmInPeriod: kmDriven,
        daysTracked: spanDays,
        readingsCount: periodReadings.length,
        isEstimatedPeriodKm: false,
        startOdometer: first.odometer,
        endOdometer: last.odometer,
      };
    }
    return {
      kmPerDay: null,
      kmInPeriod: kmDriven,
      daysTracked: spanDays,
      readingsCount: periodReadings.length,
      isEstimatedPeriodKm: false,
      startOdometer: first.odometer,
      endOdometer: last.odometer,
    };
  }

  // Case 2: Only 1 reading inside the period, but we have earlier readings -> compute daily pace & estimate period km
  if (periodReadings.length === 1 && rawReadings.length >= 2) {
    const last = periodReadings[0];
    const beforePeriod = rawReadings.filter((r) => r.date < last.date);
    if (beforePeriod.length > 0) {
      const prev = beforePeriod[beforePeriod.length - 1];
      const totalDeltaKm = Math.max(0, last.odometer - prev.odometer);
      const totalDeltaDays = daysBetween(prev.date, last.date);
      if (totalDeltaDays > 0 && totalDeltaKm > 0) {
        const kmPerDay = totalDeltaKm / totalDeltaDays;
        if (period === "Tudo") {
          return {
            kmPerDay,
            kmInPeriod: totalDeltaKm,
            daysTracked: totalDeltaDays,
            readingsCount: rawReadings.length,
            isEstimatedPeriodKm: false,
            startOdometer: prev.odometer,
            endOdometer: last.odometer,
          };
        }
        const months = period === "1 mês" ? 1 : period === "6 meses" ? 6 : 12;
        const cutoff = parseCivilDate(referenceDate);
        cutoff.setMonth(cutoff.getMonth() - months);
        const cutoffIso = formatIsoDate(cutoff);
        const daysInsidePeriod = Math.max(
          1,
          Math.min(totalDeltaDays, daysBetween(cutoffIso, last.date)),
        );
        return {
          kmPerDay,
          kmInPeriod: Math.round(kmPerDay * daysInsidePeriod),
          daysTracked: totalDeltaDays,
          readingsCount: rawReadings.length,
          isEstimatedPeriodKm: true,
          startOdometer: prev.odometer,
          endOdometer: last.odometer,
        };
      }
    }
  }

  // Case 3: No readings inside period, but >= 2 readings overall -> show overall km/day, 0 km in period
  if (periodReadings.length === 0 && rawReadings.length >= 2) {
    const first = rawReadings[0];
    const last = rawReadings[rawReadings.length - 1];
    const kmDriven = Math.max(0, last.odometer - first.odometer);
    const spanDays = daysBetween(first.date, last.date);
    return {
      kmPerDay: spanDays > 0 && kmDriven > 0 ? kmDriven / spanDays : null,
      kmInPeriod: 0,
      daysTracked: spanDays,
      readingsCount: 0,
      isEstimatedPeriodKm: false,
      startOdometer: first.odometer,
      endOdometer: last.odometer,
    };
  }

  return {
    kmPerDay: null,
    kmInPeriod: null,
    daysTracked: 0,
    readingsCount: rawReadings.length,
    isEstimatedPeriodKm: false,
    startOdometer: rawReadings[0].odometer,
    endOdometer: rawReadings[rawReadings.length - 1].odometer,
  };
}

/**
 * Calcula trechos de consumo real (km/L e R$/km) entre abastecimentos de tanque cheio,
 * somando corretamente eventuais abastecimentos parciais intermediários.
 */
export function computeFuelConsumptionSegments(
  fuels: CarFuelEntry[],
): FuelEfficiencySegment[] {
  const sorted = sanitizeAndSortCarFuels(fuels);
  const segments: FuelEfficiencySegment[] = [];

  let anchorFull: CarFuelEntry | null = null;
  let pendingLiters = 0;
  let pendingCost = 0;

  for (const entry of sorted) {
    if (entry.odometer <= 0) continue;

    if (!anchorFull) {
      if (entry.fullTank) {
        anchorFull = entry;
        pendingLiters = 0;
        pendingCost = 0;
      }
      continue;
    }

    pendingLiters += entry.liters;
    pendingCost += entry.totalPrice;

    if (entry.fullTank) {
      const kmDriven = entry.odometer - anchorFull.odometer;
      if (kmDriven > 0 && pendingLiters > 0) {
        segments.push({
          entryId: entry.id,
          date: entry.date,
          fuelType: entry.fuelType,
          kmDriven,
          liters: pendingLiters,
          totalCost: pendingCost,
          kmPerLiter: kmDriven / pendingLiters,
          costPerKm: pendingCost / kmDriven,
          startOdometer: anchorFull.odometer,
          endOdometer: entry.odometer,
        });
      }
      anchorFull = entry;
      pendingLiters = 0;
      pendingCost = 0;
    }
  }

  return segments;
}

export function computeCurrentOdometer(
  fuels: CarFuelEntry[],
  maintenances: CarMaintenanceEntry[],
): number | null {
  let maxKm: number | null = null;
  for (const f of fuels) {
    if (typeof f.odometer === "number" && f.odometer > 0) {
      maxKm = maxKm === null ? f.odometer : Math.max(maxKm, f.odometer);
    }
  }
  for (const m of maintenances) {
    if (typeof m.odometer === "number" && m.odometer > 0) {
      maxKm = maxKm === null ? m.odometer : Math.max(maxKm, m.odometer);
    }
  }
  return maxKm;
}

export function computeCarFuelMetrics(
  fuels: CarFuelEntry[],
  period: CarPeriodOption,
  referenceDate: string = getTodayIso(),
): CarFuelMetrics {
  const allSorted = sanitizeAndSortCarFuels(fuels);
  const filtered = filterCarItemsByPeriod(allSorted, period, referenceDate);
  const fuelSlices = getCarFuelSlicesForPeriod(allSorted, period, referenceDate);
  const allSegments = computeFuelConsumptionSegments(allSorted);
  const filteredDatesCutoff =
    filtered.length > 0 ? filtered[0].date : referenceDate;
  const segments =
    period === "Tudo"
      ? allSegments
      : allSegments.filter((s) => s.date >= filteredDatesCutoff);

  if (filtered.length === 0 && fuelSlices.length === 0) {
    return {
      count: 0,
      totalSpent: 0,
      totalLiters: 0,
      averagePricePerLiter: null,
      lastFuel: null,
      segments: [],
      averageKmPerLiter: null,
      lastKmPerLiter: null,
      bestKmPerLiter: null,
      averageCostPerKm: null,
      totalKmTracked: 0,
      estimatedMonthlySpend: null,
      byFuelType: {},
      ethanolVsGasoline: null,
      stations: [],
    };
  }

  const rawPeriodFuelCost = filtered.reduce((s, f) => s + f.totalPrice, 0);
  const totalSpent = fuelSlices.reduce((s, f) => s + f.totalPrice, 0);
  const totalLiters = filtered.reduce((s, f) => s + f.liters, 0);
  const averagePricePerLiter =
    totalLiters > 0 ? rawPeriodFuelCost / totalLiters : null;
  const lastFuel =
    filtered.length > 0
      ? filtered[filtered.length - 1]
      : allSorted[allSorted.length - 1] ?? null;

  const totalKmTracked = segments.reduce((s, seg) => s + seg.kmDriven, 0);
  const totalSegLiters = segments.reduce((s, seg) => s + seg.liters, 0);
  const totalSegCost = segments.reduce((s, seg) => s + seg.totalCost, 0);

  const averageKmPerLiter =
    totalSegLiters > 0 ? totalKmTracked / totalSegLiters : null;
  const lastKmPerLiter =
    segments.length > 0 ? segments[segments.length - 1].kmPerLiter : null;
  const bestKmPerLiter =
    segments.length > 0
      ? Math.max(...segments.map((seg) => seg.kmPerLiter))
      : null;
  const averageCostPerKm =
    totalKmTracked > 0 ? totalSegCost / totalKmTracked : null;

  let estimatedMonthlySpend: number | null = null;
  if (filtered.length >= 2) {
    const spanDays = daysBetween(filtered[0].date, lastFuel.date);
    if (spanDays >= 7) {
      estimatedMonthlySpend = (totalSpent / spanDays) * 30;
    }
  }

  const byFuelType: CarFuelMetrics["byFuelType"] = {};
  for (const f of filtered) {
    const prev = byFuelType[f.fuelType] ?? {
      count: 0,
      totalSpent: 0,
      totalLiters: 0,
      avgPricePerLiter: 0,
      avgKmPerLiter: null,
    };
    prev.count += 1;
    prev.totalSpent += f.totalPrice;
    prev.totalLiters += f.liters;
    prev.avgPricePerLiter = prev.totalSpent / prev.totalLiters;
    byFuelType[f.fuelType] = prev;
  }

  for (const type of Object.keys(byFuelType) as FuelType[]) {
    const typeSegs = segments.filter((s) => s.fuelType === type);
    if (typeSegs.length > 0) {
      const km = typeSegs.reduce((s, x) => s + x.kmDriven, 0);
      const l = typeSegs.reduce((s, x) => s + x.liters, 0);
      byFuelType[type]!.avgKmPerLiter = l > 0 ? km / l : null;
    }
  }

  // Comparativo Etanol vs Gasolina usando últimos preços registrados
  const latestGas = [...allSorted]
    .reverse()
    .find(
      (f) => f.fuelType === "gasolina" || f.fuelType === "gasolina_aditivada",
    );
  const latestEthanol = [...allSorted]
    .reverse()
    .find((f) => f.fuelType === "etanol");

  let ethanolVsGasoline: EthanolVsGasolineInsight | null = null;
  if (latestGas && latestEthanol && latestGas.pricePerLiter > 0) {
    const gasSegs = allSegments.filter(
      (s) => s.fuelType === "gasolina" || s.fuelType === "gasolina_aditivada",
    );
    const ethSegs = allSegments.filter((s) => s.fuelType === "etanol");
    const gasKmL =
      gasSegs.length > 0
        ? gasSegs.reduce((s, x) => s + x.kmDriven, 0) /
          gasSegs.reduce((s, x) => s + x.liters, 0)
        : null;
    const ethKmL =
      ethSegs.length > 0
        ? ethSegs.reduce((s, x) => s + x.kmDriven, 0) /
          ethSegs.reduce((s, x) => s + x.liters, 0)
        : null;

    const basedOnRealEfficiency = gasKmL !== null && ethKmL !== null && gasKmL > 0;
    const thresholdRatio = basedOnRealEfficiency ? ethKmL! / gasKmL! : 0.7;
    const priceRatio = latestEthanol.pricePerLiter / latestGas.pricePerLiter;
    const recommended =
      Math.abs(priceRatio - thresholdRatio) < 0.015
        ? "empate"
        : priceRatio < thresholdRatio
          ? "etanol"
          : "gasolina";

    ethanolVsGasoline = {
      gasolinePrice: latestGas.pricePerLiter,
      ethanolPrice: latestEthanol.pricePerLiter,
      priceRatio,
      thresholdRatio,
      basedOnRealEfficiency,
      recommended,
      gasolineKmPerLiter: gasKmL,
      ethanolKmPerLiter: ethKmL,
    };
  }

  // Ranking de postos
  const stationMap = new Map<string, CarFuelEntry[]>();
  for (const f of filtered) {
    const key = normalizePlaceName(f.station);
    if (!key) continue;
    const list = stationMap.get(key) ?? [];
    list.push(f);
    stationMap.set(key, list);
  }

  let lowestStationPrice: number | null = null;
  const draftStations: StationStats[] = [];
  for (const [key, list] of stationMap.entries()) {
    const prices = list.map((x) => x.pricePerLiter);
    const minP = Math.min(...prices);
    if (lowestStationPrice === null || minP < lowestStationPrice) {
      lowestStationPrice = minP;
    }
    const last = list[list.length - 1];
    draftStations.push({
      name: last.station,
      normalizedName: key,
      count: list.length,
      minPricePerLiter: minP,
      averagePricePerLiter:
        prices.reduce((s, p) => s + p, 0) / prices.length,
      lastPricePerLiter: last.pricePerLiter,
      lastDate: last.date,
      isLowest: false,
    });
  }

  const stations = draftStations
    .map((s) => ({
      ...s,
      isLowest:
        lowestStationPrice !== null &&
        Math.abs(s.minPricePerLiter - lowestStationPrice) < 0.001,
    }))
    .sort((a, b) => a.minPricePerLiter - b.minPricePerLiter);

  return {
    count: filtered.length,
    totalSpent,
    totalLiters,
    averagePricePerLiter,
    lastFuel,
    segments,
    averageKmPerLiter,
    lastKmPerLiter,
    bestKmPerLiter,
    averageCostPerKm,
    totalKmTracked,
    estimatedMonthlySpend,
    byFuelType,
    ethanolVsGasoline,
    stations,
  };
}

export function computeCarMaintenanceMetrics(
  items: CarMaintenanceEntry[],
  period: CarPeriodOption,
  referenceDate: string = getTodayIso(),
): CarMaintenanceMetrics {
  const slices = getCarMaintenanceSlicesForPeriod(items, period, referenceDate);

  if (slices.length === 0) {
    return {
      count: 0,
      totalSpent: 0,
      averageCost: null,
      lastMaintenance: null,
      byCategory: [],
      providers: [],
    };
  }

  const totalSpent = slices.reduce((s, m) => s + m.cost, 0);
  const uniqueSources = new Set<string>();
  const catMap = new Map<
    MaintenanceCategory,
    { sources: Set<string>; total: number }
  >();
  const provMap = new Map<
    string,
    { name: string; sources: Set<string>; totalCost: number; lastDate: string }
  >();

  for (const m of slices) {
    uniqueSources.add(m.sourceKey);
    const prevCat = catMap.get(m.category) ?? {
      sources: new Set<string>(),
      total: 0,
    };
    prevCat.sources.add(m.sourceKey);
    prevCat.total += m.cost;
    catMap.set(m.category, prevCat);

    const pKey = normalizePlaceName(m.provider);
    if (pKey) {
      const prevP = provMap.get(pKey) ?? {
        name: m.provider,
        sources: new Set<string>(),
        totalCost: 0,
        lastDate: m.date,
      };
      prevP.sources.add(m.sourceKey);
      prevP.totalCost += m.cost;
      if (m.date > prevP.lastDate) prevP.lastDate = m.date;
      prevP.name = m.provider;
      provMap.set(pKey, prevP);
    }
  }

  const byCategory: MaintenanceCategoryTotal[] = Array.from(catMap.entries())
    .map(([category, data]) => ({
      category,
      count: data.sources.size,
      totalCost: data.total,
      percent: totalSpent > 0 ? (data.total / totalSpent) * 100 : 0,
    }))
    .sort((a, b) => b.totalCost - a.totalCost);

  const providers: MaintenanceProviderStats[] = Array.from(provMap.values())
    .map((p) => ({
      name: p.name,
      count: p.sources.size,
      totalCost: p.totalCost,
      lastDate: p.lastDate,
    }))
    .sort((a, b) => b.totalCost - a.totalCost);

  const distinctCount = uniqueSources.size;

  return {
    count: distinctCount,
    totalSpent,
    averageCost: distinctCount > 0 ? totalSpent / distinctCount : null,
    lastMaintenance: slices[slices.length - 1],
    byCategory,
    providers,
  };
}

export function computeLastCarUpdateDate(
  fuels: CarFuelEntry[],
  maintenances: CarMaintenanceEntry[],
  boardUpdatedAt?: string | null,
): string | null {
  let latest: string | null = null;
  const consider = (d?: string | null) => {
    if (d && isValidIsoDate(d) && (!latest || d > latest)) {
      latest = d;
    }
  };
  for (const f of fuels) consider(f.date);
  for (const m of maintenances) consider(m.date);
  consider(boardUpdatedAt);
  return latest;
}

export function computeCarPeriodComparison(
  fuels: CarFuelEntry[],
  maintenances: CarMaintenanceEntry[],
  period: CarPeriodOption,
  currentTotal: number,
  referenceDate: string = getTodayIso(),
): CarPeriodComparison | null {
  if (period === "Tudo") return null;
  const months = period === "1 mês" ? 1 : period === "6 meses" ? 6 : 12;
  const currentMonth = referenceDate.slice(0, 7);
  const prevEndMonth = shiftMonthKey(currentMonth, -months);
  const prevStartMonth = shiftMonthKey(prevEndMonth, -(months - 1));

  const prevFuels = expandCarFuelInstallments(fuels).filter(
    (f) => f.month >= prevStartMonth && f.month <= prevEndMonth,
  );
  const prevMaints = expandCarMaintenanceInstallments(maintenances).filter(
    (m) => m.month >= prevStartMonth && m.month <= prevEndMonth,
  );

  const prevFuelTotal = prevFuels.reduce((s, f) => s + f.totalPrice, 0);
  const prevMaintTotal = prevMaints.reduce((s, m) => s + m.cost, 0);
  const previousTotal = prevFuelTotal + prevMaintTotal;

  const previousByCategory: Partial<Record<MaintenanceCategory, number>> = {};
  for (const m of prevMaints) {
    previousByCategory[m.category] =
      (previousByCategory[m.category] ?? 0) + m.cost;
  }

  if (previousTotal <= 0 && Object.keys(previousByCategory).length === 0) {
    return null;
  }

  const delta = currentTotal - previousTotal;
  const percent = previousTotal > 0 ? (delta / previousTotal) * 100 : null;
  return {
    previousTotal,
    delta,
    percent,
    previousByCategory,
  };
}

export function computeCarInsuranceSummary(
  items: CarMaintenanceEntry[],
  referenceDate: string = getTodayIso(),
): CarInsuranceSummary {
  const insurances = sanitizeAndSortCarMaintenances(items).filter(
    (m) => m.category === "seguro",
  );
  if (insurances.length === 0) {
    return {
      latest: null,
      count: 0,
      status: "none",
      daysRemaining: null,
      totalDays: null,
      progressPercent: null,
      monthlyEquivalent: null,
      history: [],
    };
  }
  const latest = insurances[insurances.length - 1];
  const history = insurances.slice(0, -1).reverse();
  const monthlyEquivalent =
    latest.cost > 0 ? Math.round((latest.cost / 12) * 100) / 100 : 0;

  if (!latest.nextDueDate || !isValidIsoDate(latest.nextDueDate)) {
    return {
      latest,
      count: insurances.length,
      status: "no_renewal",
      daysRemaining: null,
      totalDays: null,
      progressPercent: null,
      monthlyEquivalent,
      history,
    };
  }

  const daysRemaining = daysBetween(referenceDate, latest.nextDueDate);
  const totalDays = Math.max(1, daysBetween(latest.date, latest.nextDueDate));
  const elapsedDays = daysBetween(latest.date, referenceDate);
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((elapsedDays / totalDays) * 100)),
  );
  const status =
    daysRemaining < 0
      ? "expired"
      : daysRemaining <= 30
        ? "soon"
        : "active";

  return {
    latest,
    count: insurances.length,
    status,
    daysRemaining,
    totalDays,
    progressPercent,
    monthlyEquivalent,
    history,
  };
}

/**
 * Avalia alertas de manutenção agendada por data (nextDueDate) e/ou por quilometragem (nextDueKm).
 * Considera apenas o registro mais recente de cada categoria quando a mesma categoria foi refeita depois.
 */
export function evaluateCarMaintenanceReminders(
  maintenances: CarMaintenanceEntry[],
  currentOdometer: number | null,
  settings: CarReminderSettings,
  referenceDate: string = getTodayIso(),
): CarReminderSummary {
  if (!settings.enabled) {
    return {
      active: false,
      level: "none",
      alerts: [],
      nextAlertDate: null,
      title: "",
      detail: "",
    };
  }

  const sorted = sanitizeAndSortCarMaintenances(maintenances);
  const safeLeadDays = Math.max(1, Math.min(90, Math.round(settings.leadDays)));
  const safeLeadKm = Math.max(100, Math.min(5000, Math.round(settings.leadKm)));

  // Mantém o registro mais recente de cada categoria (para que uma nova troca de óleo substitua a anterior)
  const latestByCategory = new Map<string, CarMaintenanceEntry>();
  for (const m of sorted) {
    const key =
      m.category === "outros"
        ? `outros:${m.title.toLowerCase()}`
        : m.category;
    latestByCategory.set(key, m);
  }

  const alerts: CarMaintenanceAlertItem[] = [];
  let earliestDate: string | null = null;

  for (const entry of latestByCategory.values()) {
    let dateLevel: "none" | "soon" | "due" | "overdue" = "none";
    let daysDelta: number | null = null;
    if (entry.nextDueDate && isValidIsoDate(entry.nextDueDate)) {
      daysDelta = daysBetween(referenceDate, entry.nextDueDate);
      if (daysDelta < 0) dateLevel = "overdue";
      else if (daysDelta === 0) dateLevel = "due";
      else if (daysDelta <= safeLeadDays) dateLevel = "soon";

      if (earliestDate === null || entry.nextDueDate < earliestDate) {
        earliestDate = entry.nextDueDate;
      }
    }

    let kmLevel: "none" | "soon" | "due" | "overdue" = "none";
    let kmDelta: number | null = null;
    if (
      entry.nextDueKm !== null &&
      entry.nextDueKm !== undefined &&
      currentOdometer !== null
    ) {
      kmDelta = entry.nextDueKm - currentOdometer;
      if (kmDelta < 0) kmLevel = "overdue";
      else if (kmDelta === 0) kmLevel = "due";
      else if (kmDelta <= safeLeadKm) kmLevel = "soon";
    }

    if (dateLevel === "none" && kmLevel === "none") continue;

    const severityRank = { none: 0, soon: 1, due: 2, overdue: 3 };
    const level =
      severityRank[dateLevel] >= severityRank[kmLevel]
        ? (dateLevel as "soon" | "due" | "overdue")
        : (kmLevel as "soon" | "due" | "overdue");
    const reason =
      dateLevel !== "none" && kmLevel !== "none"
        ? "both"
        : dateLevel !== "none"
          ? "date"
          : "km";

    const parts: string[] = [];
    if (daysDelta !== null && entry.nextDueDate) {
      if (daysDelta < 0) {
        parts.push(
          `vencida há ${Math.abs(daysDelta)} ${Math.abs(daysDelta) === 1 ? "dia" : "dias"} (${formatBrDate(entry.nextDueDate)})`,
        );
      } else if (daysDelta === 0) {
        parts.push(`prevista para hoje (${formatBrDate(entry.nextDueDate)})`);
      } else {
        parts.push(
          `em ${daysDelta} ${daysDelta === 1 ? "dia" : "dias"} (${formatBrDate(entry.nextDueDate)})`,
        );
      }
    }
    if (kmDelta !== null && entry.nextDueKm) {
      if (kmDelta < 0) {
        parts.push(
          `passou ${Math.abs(kmDelta).toLocaleString("pt-BR")} km da meta (${entry.nextDueKm.toLocaleString("pt-BR")} km)`,
        );
      } else if (kmDelta === 0) {
        parts.push(
          `atingiu ${entry.nextDueKm.toLocaleString("pt-BR")} km`,
        );
      } else {
        parts.push(
          `faltam ${kmDelta.toLocaleString("pt-BR")} km (meta: ${entry.nextDueKm.toLocaleString("pt-BR")} km)`,
        );
      }
    }

    alerts.push({
      entry,
      level,
      reason,
      daysDelta,
      kmDelta,
      title: entry.title,
      detail: parts.join(" · "),
    });
  }

  const rank = { overdue: 3, due: 2, soon: 1 };
  alerts.sort((a, b) => rank[b.level] - rank[a.level]);

  if (alerts.length === 0) {
    return {
      active: false,
      level: "none",
      alerts: [],
      nextAlertDate: earliestDate,
      title: "",
      detail: "",
    };
  }

  const top = alerts[0];
  return {
    active: true,
    level: top.level,
    alerts,
    nextAlertDate: top.entry.nextDueDate ?? earliestDate,
    title:
      alerts.length === 1
        ? `Manutenção: ${top.title}`
        : `${alerts.length} alertas de manutenção no carro`,
    detail:
      alerts.length === 1
        ? top.detail
        : `Principal: ${top.title} (${top.detail}).`,
  };
}

export function buildCarReminderIcs(
  maintenances: CarMaintenanceEntry[],
  leadDays: number,
  referenceDate: string = getTodayIso(),
): string | null {
  const sorted = sanitizeAndSortCarMaintenances(maintenances);
  const upcoming = sorted
    .filter((m) => m.nextDueDate && isValidIsoDate(m.nextDueDate))
    .sort((a, b) => a.nextDueDate!.localeCompare(b.nextDueDate!));
  if (upcoming.length === 0) return null;

  const next =
    upcoming.find((m) => m.nextDueDate! >= referenceDate) ?? upcoming[upcoming.length - 1];
  const targetDate = next.nextDueDate!;
  const safeLead = Math.max(1, Math.min(90, Math.round(leadDays)));
  const reminderDate = addDays(targetDate, -safeLead);
  const startStamp = reminderDate.replace(/-/g, "");
  const endStamp = addDays(reminderDate, 1).replace(/-/g, "");
  const dtStamp =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meus Controles PWA//Automovel//PT-BR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:meus-controles-carro-${targetDate}@local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${startStamp}`,
    `DTEND;VALUE=DATE:${endStamp}`,
    `SUMMARY:Manutenção do carro: ${next.title}`,
    `DESCRIPTION:Previsão em ${formatBrDate(targetDate)}${next.nextDueKm ? ` ou ${next.nextDueKm.toLocaleString("pt-BR")} km` : ""}.`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:Manutenção do carro: ${next.title}`,
    "TRIGGER:-PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function buildCarReportCsv(
  fuels: CarFuelEntry[],
  maintenances: CarMaintenanceEntry[],
  period: CarPeriodOption,
  profile: CarProfile,
  referenceDate: string = getTodayIso(),
): string {
  const fSorted = filterCarItemsByPeriod(
    sanitizeAndSortCarFuels(fuels),
    period,
    referenceDate,
  );
  const mSorted = filterCarItemsByPeriod(
    sanitizeAndSortCarMaintenances(maintenances),
    period,
    referenceDate,
  );
  const fMetrics = computeCarFuelMetrics(fuels, period, referenceDate);
  const mMetrics = computeCarMaintenanceMetrics(
    maintenances,
    period,
    referenceDate,
  );

  const lines: string[] = [];
  lines.push(`Relatório Automóvel (${escapeCsvCell(profile.name)}) — Meus Controles`);
  lines.push(`Período;${escapeCsvCell(period)}`);
  lines.push(`Gerado em;${formatBrDate(referenceDate)}`);
  lines.push("");

  lines.push("RESUMO GERAL DO AUTOMÓVEL");
  lines.push("Indicador;Valor");
  lines.push(
    `Total geral (R$);${(fMetrics.totalSpent + mMetrics.totalSpent).toFixed(2).replace(".", ",")}`,
  );
  lines.push(
    `Total abastecimentos (R$);${fMetrics.totalSpent.toFixed(2).replace(".", ",")}`,
  );
  lines.push(
    `Total manutenções (R$);${mMetrics.totalSpent.toFixed(2).replace(".", ",")}`,
  );
  lines.push(
    `Consumo médio (km/L);${fMetrics.averageKmPerLiter !== null ? fMetrics.averageKmPerLiter.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push(
    `Custo médio por km (R$/km);${fMetrics.averageCostPerKm !== null ? fMetrics.averageCostPerKm.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push("");

  lines.push("ABASTECIMENTOS NO PERÍODO");
  lines.push(
    "Data;Odômetro (km);Combustível;Litros;R$/L;Desconto (R$);Total pago (R$);Tanque cheio;Posto;Pagamento;Observações",
  );
  for (const f of [...fSorted].reverse()) {
    const payLabel = f.mode
      ? f.installments && f.installments >= 1
        ? `${f.mode} (${f.installments}×)`
        : f.mode
      : "";
    lines.push(
      [
        formatBrDate(f.date),
        f.odometer ? String(f.odometer) : "-",
        FUEL_TYPE_LABELS[f.fuelType],
        f.liters.toFixed(2).replace(".", ","),
        f.pricePerLiter.toFixed(3).replace(".", ","),
        (f.discount ?? 0).toFixed(2).replace(".", ","),
        f.totalPrice.toFixed(2).replace(".", ","),
        f.fullTank ? "Sim" : "Parcial",
        escapeCsvCell(f.station || ""),
        escapeCsvCell(payLabel),
        escapeCsvCell(f.notes || ""),
      ].join(";"),
    );
  }
  lines.push("");

  lines.push("MANUTENÇÕES E DESPESAS NO PERÍODO");
  lines.push(
    "Data;Categoria;Serviço/Despesa;Valor (R$);Odômetro (km);Oficina/Local;Pagamento;Próx. Data;Próx. km;Observações",
  );
  for (const m of [...mSorted].reverse()) {
    const payLabel = m.mode
      ? m.installments && m.installments >= 1
        ? `${m.mode} (${m.installments}×)`
        : m.mode
      : "";
    lines.push(
      [
        formatBrDate(m.date),
        MAINTENANCE_CATEGORY_LABELS[m.category],
        escapeCsvCell(m.title),
        m.cost.toFixed(2).replace(".", ","),
        m.odometer ? String(m.odometer) : "-",
        escapeCsvCell(m.provider || ""),
        escapeCsvCell(payLabel),
        m.nextDueDate ? formatBrDate(m.nextDueDate) : "-",
        m.nextDueKm ? String(m.nextDueKm) : "-",
        escapeCsvCell(m.notes || ""),
      ].join(";"),
    );
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

export function buildCarPrintableReportHtml(
  fuels: CarFuelEntry[],
  maintenances: CarMaintenanceEntry[],
  period: CarPeriodOption,
  profile: CarProfile,
  referenceDate: string = getTodayIso(),
): string {
  const fSorted = filterCarItemsByPeriod(
    sanitizeAndSortCarFuels(fuels),
    period,
    referenceDate,
  );
  const mSorted = filterCarItemsByPeriod(
    sanitizeAndSortCarMaintenances(maintenances),
    period,
    referenceDate,
  );
  const fMetrics = computeCarFuelMetrics(fuels, period, referenceDate);
  const mMetrics = computeCarMaintenanceMetrics(
    maintenances,
    period,
    referenceDate,
  );

  const fuelRows = [...fSorted]
    .reverse()
    .map((f) => {
      const payLabel = f.mode
        ? f.installments && f.installments >= 1
          ? `${f.mode} (${f.installments}×)`
          : f.mode
        : "—";
      return `<tr>
        <td>${escapeHtml(formatBrDate(f.date))}</td>
        <td>${f.odometer ? `${f.odometer.toLocaleString("pt-BR")} km` : "—"}</td>
        <td>${escapeHtml(FUEL_TYPE_LABELS[f.fuelType])}</td>
        <td>${f.liters.toFixed(2).replace(".", ",")} ${FUEL_UNIT_LABELS[f.fuelType]}</td>
        <td>${escapeHtml(formatBrl(f.pricePerLiter))}</td>
        <td>${escapeHtml(formatBrl(f.totalPrice))}</td>
        <td>${escapeHtml(payLabel)}</td>
        <td>${escapeHtml(f.station || "—")}</td>
      </tr>`;
    })
    .join("");

  const maintRows = [...mSorted]
    .reverse()
    .map((m) => {
      const payLabel = m.mode
        ? m.installments && m.installments >= 1
          ? `${m.mode} (${m.installments}×)`
          : m.mode
        : "—";
      return `<tr>
        <td>${escapeHtml(formatBrDate(m.date))}</td>
        <td>${escapeHtml(MAINTENANCE_CATEGORY_LABELS[m.category])}</td>
        <td>${escapeHtml(m.title)}</td>
        <td>${escapeHtml(formatBrl(m.cost))}</td>
        <td>${escapeHtml(payLabel)}</td>
        <td>${m.odometer ? `${m.odometer.toLocaleString("pt-BR")} km` : "—"}</td>
        <td>${escapeHtml(m.provider || "—")}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório Automóvel — ${escapeHtml(profile.name)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; margin: 28px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #be123c; }
    h2 { margin: 22px 0 8px; font-size: 15px; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .card { border: 1px solid #e4e4e7; border-radius: 10px; padding: 10px 12px; }
    .card span { display: block; font-size: 11px; color: #71717a; text-transform: uppercase; }
    .card strong { font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 6px; text-align: left; }
    th { background: #ffe4e6; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Relatório do Automóvel — ${escapeHtml(profile.name)}</h1>
  <div class="meta">Meus Controles · Período: ${escapeHtml(period)} · Gerado em ${escapeHtml(formatBrDate(referenceDate))}</div>
  <div class="grid">
    <div class="card"><span>Total no carro</span><strong>${escapeHtml(formatBrl(fMetrics.totalSpent + mMetrics.totalSpent))}</strong></div>
    <div class="card"><span>Combustível</span><strong>${escapeHtml(formatBrl(fMetrics.totalSpent))}</strong></div>
    <div class="card"><span>Manutenções</span><strong>${escapeHtml(formatBrl(mMetrics.totalSpent))}</strong></div>
    <div class="card"><span>Consumo médio</span><strong>${fMetrics.averageKmPerLiter !== null ? `${fMetrics.averageKmPerLiter.toFixed(1).replace(".", ",")} km/L` : "—"}</strong></div>
  </div>
  <h2>Abastecimentos (${fSorted.length})</h2>
  <table>
    <thead><tr><th>Data</th><th>Km</th><th>Combustível</th><th>Qtd</th><th>R$/L</th><th>Total</th><th>Pagamento</th><th>Posto</th></tr></thead>
    <tbody>${fuelRows || '<tr><td colspan="8">Nenhum abastecimento neste período.</td></tr>'}</tbody>
  </table>
  <h2>Manutenções (${mSorted.length})</h2>
  <table>
    <thead><tr><th>Data</th><th>Categoria</th><th>Serviço</th><th>Valor</th><th>Pagamento</th><th>Km</th><th>Local</th></tr></thead>
    <tbody>${maintRows || '<tr><td colspan="7">Nenhuma manutenção neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}
