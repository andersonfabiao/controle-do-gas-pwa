export type SupplyCategory = "gas" | "water";
export type VendorSupplies = "gas" | "water" | "both";

export type GasEntry = {
  id?: number;
  date: string;
  price: number;
  mode: string;
  installments?: number;
  vendor: string;
  notes?: string;
  category?: SupplyCategory;
  quantity?: number;
  /** Marca/regra do vasilhame na compra de água (ex.: "Indaiá"). */
  jugBrand?: string;
  /** IDs dos garrafões vazios reabastecidos nesta compra. */
  refilledJugIds?: string[];
};

export type GasVendor = {
  id?: number;
  name: string;
  phone: string;
  contactType: "whatsapp" | "phone" | "app";
  supplies?: VendorSupplies;
  /** Indica se o fornecedor realiza troca de garrafão exclusivo Indaiá. */
  sellsIndaia?: boolean;
};

export type WaterJugStatus = "in_use" | "full" | "empty";

export type WaterJug = {
  id: string;
  label: string;
  status: WaterJugStatus;
  /** Marca exclusiva para troca (ex.: "Indaiá"). Vazio/undefined = troca padrão livre. */
  exclusiveBrand?: string;
  /** Data (YYYY-MM-DD) em que este garrafão entrou em utilização. */
  inUseSince?: string;
  /** Validade opcional do vasilhame no formato YYYY-MM (ex.: "2028-09"). */
  expiryMonth?: string;
  notes?: string;
};

export type WaterSwapEvent = {
  id: string;
  /** Data da troca (YYYY-MM-DD). */
  date: string;
  /** Garrafão que saiu de uso (passou a reserva vazio). */
  outJugId?: string;
  outJugLabel?: string;
  /** Garrafão cheio que entrou em uso. */
  inJugId: string;
  inJugLabel: string;
  /** Duração em dias do garrafão que saiu, quando a data de início era conhecida. */
  durationDays?: number | null;
  notes?: string;
};

export type WaterInventorySummary = {
  total: number;
  inUse: WaterJug[];
  fullReserves: WaterJug[];
  emptyReserves: WaterJug[];
  emptyExclusiveJugs: WaterJug[];
  exclusiveJugs: WaterJug[];
};

export type WaterJugExpiryStatus = "expired" | "expiring" | "ok";

export type WaterJugExpiryEvaluation = {
  status: WaterJugExpiryStatus;
  daysUntilExpiry: number;
  expiryDate: string;
};

export type RecommendedWaterVendor = {
  vendor: GasVendor;
  minPrice: number | null;
  lastPrice: number | null;
  purchaseCount: number;
  matchesExclusive: boolean;
  contactUrl: string | null;
};

export type WaterConsumptionMetrics = {
  activeJug: WaterJug | null;
  activeElapsedDays: number | null;
  averageJugDays: number | null;
  averageJugSource: "swaps" | "purchases" | "none";
  swapCount: number;
  estimatedLitersPerDay: number | null;
  nextSwapEstimatedDate: string | null;
  remainingDays: number | null;
  overdueDays: number;
  estimatedActiveLevel: number | null;
  tone: LevelTone;
  stockAutonomyDays: number | null;
  stockAutonomyUntilDate: string | null;
  unitPriceAverage: number | null;
  lastUnitPrice: number | null;
  totalSpent: number;
  totalJugsBought: number;
  estimatedMonthlySpend: number | null;
};

export type PeriodOption = "6 meses" | "1 ano" | "Tudo";
export type WaterPeriodOption = "1 mês" | "6 meses" | "1 ano" | "Tudo";
export type ForecastConfidence = "insufficient" | "initial" | "reliable";
export type LevelTone = "green" | "amber" | "red" | "neutral";

export type IntervalSummary = {
  averageDays: number | null;
  rawAverageDays: number | null;
  intervalCount: number;
  intervals: number[];
  confidence: ForecastConfidence;
};

export type GasForecast = {
  hasData: boolean;
  lastPurchase: GasEntry | null;
  lastPurchaseUnits: number;
  elapsedDays: number;
  interval: IntervalSummary;
  cycleDays: number | null;
  estimatedLevel: number | null;
  remainingDays: number | null;
  overdueDays: number;
  nextEstimatedDate: string | null;
  tone: LevelTone;
};

export type PriceVariation = {
  percent: number;
  absoluteDelta: number;
  basePrice: number;
  baseDate: string;
  direction: "up" | "down" | "flat";
};

export type FinancialMetrics = {
  count: number;
  totalUnits: number;
  lastPurchase: GasEntry | null;
  totalSpent: number;
  averagePrice: number | null;
  interval: IntervalSummary;
  priceVariation: PriceVariation | null;
};

export type SavingsComparison = {
  previous: GasEntry;
  current: GasEntry;
  previousUnitPrice: number;
  currentUnitPrice: number;
  /** Diferença absoluta unitária: previousUnitPrice - currentUnitPrice (> 0 indica redução de preço). */
  difference: number;
  percent: number;
  status: "saved" | "increased" | "unchanged";
};

export type VendorStats = {
  name: string;
  normalizedName: string;
  vendor: GasVendor | null;
  purchaseCount: number;
  totalUnits: number;
  minPrice: number | null;
  maxPrice: number | null;
  averagePrice: number | null;
  lastPrice: number | null;
  lastDate: string | null;
  isLowestRegistered: boolean;
  history: GasEntry[];
};

export type VendorComparisonSummary = {
  items: VendorStats[];
  lowestPrice: number | null;
  lowestVendorNames: string[];
  totalPurchasesInPeriod: number;
};

export type ConsumptionStats = {
  period: PeriodOption;
  purchaseCount: number;
  totalUnits: number;
  totalSpentRealized: number;
  averagePrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  interval: IntervalSummary;
  minIntervalDays: number | null;
  maxIntervalDays: number | null;
  /** Estimativa mensal: (preço médio unitário / intervalo médio por unidade em dias) * 30. */
  estimatedMonthlySpend: number | null;
  countsByPeriod: {
    sixMonths: number;
    oneYear: number;
    all: number;
  };
};

export type ReminderSettings = {
  enabled: boolean;
  leadDays: number;
};

export type ReminderEvaluation = {
  active: boolean;
  level: "none" | "soon" | "due" | "overdue";
  reminderDate: string | null;
  title: string;
  detail: string;
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Valida se uma string representa uma data civil real no formato YYYY-MM-DD.
 */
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

export function parseCivilDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
  const date = parseCivilDate(iso);
  date.setDate(date.getDate() + days);
  return formatIsoDate(date);
}

export function daysBetween(startIso: string, endIso: string): number {
  const start = parseCivilDate(startIso);
  const end = parseCivilDate(endIso);
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

export function getTodayIso(now: Date = new Date()): string {
  return formatIsoDate(now);
}

export function getEntryCategory(
  entry: Pick<GasEntry, "category">,
): SupplyCategory {
  return entry.category === "water" ? "water" : "gas";
}

export function getEntryQuantity(entry: Pick<GasEntry, "quantity">): number {
  return typeof entry.quantity === "number" &&
    Number.isFinite(entry.quantity) &&
    entry.quantity >= 1
    ? Math.round(entry.quantity)
    : 1;
}

export function getUnitPrice(
  entry: Pick<GasEntry, "price" | "quantity">,
): number {
  return entry.price / getEntryQuantity(entry);
}

export function getVendorSupplies(
  vendor: Pick<GasVendor, "supplies">,
): VendorSupplies {
  return vendor.supplies === "water" || vendor.supplies === "both"
    ? vendor.supplies
    : "gas";
}

export function vendorSupportsCategory(
  vendor: Pick<GasVendor, "supplies">,
  category: SupplyCategory,
): boolean {
  const supplies = getVendorSupplies(vendor);
  return supplies === "both" || supplies === category;
}

export function filterEntriesByCategory(
  entries: GasEntry[],
  category: SupplyCategory,
): GasEntry[] {
  return entries.filter((entry) => getEntryCategory(entry) === category);
}

/**
 * Filtra registros com data civil válida e preço positivo finito,
 * ordenando em ordem cronológica crescente (com desempate determinístico por id).
 * Não modifica nem apaga registros armazenados no IndexedDB.
 */
export function sanitizeAndSortEntries(entries: GasEntry[]): GasEntry[] {
  return entries
    .filter(
      (entry) =>
        typeof entry?.date === "string" &&
        isValidIsoDate(entry.date) &&
        typeof entry?.price === "number" &&
        Number.isFinite(entry.price) &&
        entry.price > 0,
    )
    .sort((a, b) => {
      const dateDiff = a.date.localeCompare(b.date);
      if (dateDiff !== 0) return dateDiff;
      return (a.id ?? 0) - (b.id ?? 0);
    });
}

/**
 * Filtra compras válidas de acordo com o período selecionado em relação à data de referência.
 */
export function filterEntriesByPeriod(
  entries: GasEntry[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
): GasEntry[] {
  const sorted = sanitizeAndSortEntries(entries);
  if (period === "Tudo") return sorted;

  const months = period === "6 meses" ? 6 : 12;
  const cutoff = parseCivilDate(referenceDate);
  cutoff.setMonth(cutoff.getMonth() - months);
  const cutoffIso = formatIsoDate(cutoff);

  return sorted.filter((entry) => entry.date >= cutoffIso);
}

function shiftMonthKeyLocal(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const total = y * 12 + (m - 1) + deltaMonths;
  const ny = Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}`;
}

export function isDateInWaterPeriod(
  dateIso: string,
  period: WaterPeriodOption,
  referenceDate: string = getTodayIso(),
): boolean {
  if (!isValidIsoDate(dateIso)) return false;
  if (period === "Tudo") return true;
  if (!isValidIsoDate(referenceDate)) return false;
  const currentMonth = referenceDate.slice(0, 7);
  const months = period === "1 mês" ? 1 : period === "6 meses" ? 6 : 12;
  const startMonth = shiftMonthKeyLocal(currentMonth, -(months - 1));
  const entryMonth = dateIso.slice(0, 7);
  return entryMonth >= startMonth && entryMonth <= currentMonth;
}

export function filterWaterEntriesByPeriod(
  entries: GasEntry[],
  period: WaterPeriodOption,
  referenceDate: string = getTodayIso(),
): GasEntry[] {
  const sorted = sanitizeAndSortEntries(filterEntriesByCategory(entries, "water"));
  if (period === "Tudo") return sorted;
  return sorted.filter((entry) =>
    isDateInWaterPeriod(entry.date, period, referenceDate),
  );
}

export function filterWaterSwapsByPeriod(
  swaps: WaterSwapEvent[],
  period: WaterPeriodOption,
  referenceDate: string = getTodayIso(),
): WaterSwapEvent[] {
  const sorted = normalizeWaterSwaps(swaps);
  if (period === "Tudo") return sorted;
  return sorted.filter((swap) =>
    isDateInWaterPeriod(swap.date, period, referenceDate),
  );
}

type DateBucket = {
  date: string;
  units: number;
  hasExplicitQty: boolean;
};

function groupEntriesByDateBuckets(sorted: GasEntry[]): DateBucket[] {
  const buckets: DateBucket[] = [];

  for (const entry of sorted) {
    const explicitQty =
      typeof entry.quantity === "number" &&
      Number.isFinite(entry.quantity) &&
      entry.quantity >= 1
        ? Math.round(entry.quantity)
        : null;
    const prev = buckets[buckets.length - 1];

    if (!prev || prev.date !== entry.date) {
      buckets.push({
        date: entry.date,
        units: explicitQty ?? 1,
        hasExplicitQty: explicitQty !== null,
      });
    } else if (explicitQty !== null) {
      prev.units = prev.hasExplicitQty ? prev.units + explicitQty : explicitQty;
      prev.hasExplicitQty = true;
    }
  }

  return buckets;
}

/**
 * Calcula o intervalo médio por unidade entre reposições usando média ponderada crescente:
 * - Agrupa compras na mesma data para evitar intervalos artificiais de 0 dia.
 * - Considera quantidade (ex.: 2 garrafões comprados juntos) para normalizar a duração por unidade.
 * - Ignora intervalos não positivos.
 * - Aplica peso linear (1..N), dando maior peso aos ciclos mais recentes.
 * - Retorna averageDays = null quando não há ao menos 2 datas distintas.
 */
export function computeAverageInterval(entries: GasEntry[]): IntervalSummary {
  const sorted = sanitizeAndSortEntries(entries);
  const buckets = groupEntriesByDateBuckets(sorted);

  const rawIntervals: number[] = [];
  const intervals: number[] = [];
  for (let i = 1; i < buckets.length; i++) {
    const diff = daysBetween(buckets[i - 1].date, buckets[i].date);
    if (diff > 0) {
      const perUnit = diff / Math.max(1, buckets[i - 1].units);
      rawIntervals.push(perUnit);
      intervals.push(Math.max(1, Math.round(perUnit)));
    }
  }

  if (rawIntervals.length === 0) {
    return {
      averageDays: null,
      rawAverageDays: null,
      intervalCount: 0,
      intervals: [],
      confidence: "insufficient",
    };
  }

  let weightedSum = 0;
  let totalWeight = 0;
  for (let i = 0; i < rawIntervals.length; i++) {
    const weight = i + 1;
    weightedSum += rawIntervals[i] * weight;
    totalWeight += weight;
  }

  const rawAverageDays = weightedSum / totalWeight;
  const averageDays = Math.max(1, Math.round(rawAverageDays));
  const confidence: ForecastConfidence =
    rawIntervals.length === 1 ? "initial" : "reliable";

  return {
    averageDays,
    rawAverageDays,
    intervalCount: rawIntervals.length,
    intervals,
    confidence,
  };
}

/**
 * Calcula a estimativa do insumo em uso (botijão ou garrafões 20L) com base no histórico válido:
 * - Duração do ciclo atual: intervaloMedioPorUnidade × unidades da última reposição.
 * - Nível estimado linear: clamp(0..100, (1 - diasDecorridos / duracaoCiclo) * 100).
 * - Dias restantes: max(0, duracaoCiclo - diasDecorridos).
 * - Dias além da previsão: max(0, diasDecorridos - duracaoCiclo).
 * - Próxima reposição estimada: data da última compra + duracaoCiclo.
 */
export function computeGasForecast(
  entries: GasEntry[],
  referenceDate: string = getTodayIso(),
): GasForecast {
  const sorted = sanitizeAndSortEntries(entries);
  if (sorted.length === 0) {
    return {
      hasData: false,
      lastPurchase: null,
      lastPurchaseUnits: 0,
      elapsedDays: 0,
      interval: {
        averageDays: null,
        rawAverageDays: null,
        intervalCount: 0,
        intervals: [],
        confidence: "insufficient",
      },
      cycleDays: null,
      estimatedLevel: null,
      remainingDays: null,
      overdueDays: 0,
      nextEstimatedDate: null,
      tone: "neutral",
    };
  }

  const lastPurchase = sorted[sorted.length - 1];
  const buckets = groupEntriesByDateBuckets(sorted);
  const lastPurchaseUnits = buckets[buckets.length - 1]?.units ?? getEntryQuantity(lastPurchase);
  const elapsedDays = Math.max(0, daysBetween(lastPurchase.date, referenceDate));
  const interval = computeAverageInterval(sorted);

  if (interval.averageDays === null || interval.rawAverageDays === null) {
    return {
      hasData: true,
      lastPurchase,
      lastPurchaseUnits,
      elapsedDays,
      interval,
      cycleDays: null,
      estimatedLevel: null,
      remainingDays: null,
      overdueDays: 0,
      nextEstimatedDate: null,
      tone: "neutral",
    };
  }

  const cycleDays = Math.max(
    1,
    Math.round(interval.rawAverageDays * lastPurchaseUnits),
  );
  const daysDelta = cycleDays - elapsedDays;
  const remainingDays = Math.max(0, daysDelta);
  const overdueDays = Math.max(0, -daysDelta);
  const rawLevel = (1 - elapsedDays / cycleDays) * 100;
  const estimatedLevel = Math.round(Math.max(0, Math.min(100, rawLevel)));
  const nextEstimatedDate = addDays(lastPurchase.date, cycleDays);

  const tone: LevelTone =
    estimatedLevel > 50 ? "green" : estimatedLevel > 25 ? "amber" : "red";

  return {
    hasData: true,
    lastPurchase,
    lastPurchaseUnits,
    elapsedDays,
    interval,
    cycleDays,
    estimatedLevel,
    remainingDays,
    overdueDays,
    nextEstimatedDate,
    tone,
  };
}

/**
 * Calcula os indicadores financeiros reais do período selecionado:
 * - Última compra, total gasto e preço médio por unidade (botijão ou garrafão).
 * - Intervalo médio ponderado por unidade no período.
 * - Variação de preço unitário entre a primeira e a última compra válida do período,
 *   retornando null quando não houver ao menos 2 compras válidas.
 */
export function computeFinancialMetrics(
  filteredEntries: GasEntry[],
  allEntries?: GasEntry[],
  period?: PeriodOption,
  referenceDate: string = getTodayIso(),
): FinancialMetrics {
  const sorted = sanitizeAndSortEntries(filteredEntries);
  const count = sorted.length;

  if (count === 0) {
    return {
      count: 0,
      totalUnits: 0,
      lastPurchase: null,
      totalSpent: 0,
      averagePrice: null,
      interval: {
        averageDays: null,
        rawAverageDays: null,
        intervalCount: 0,
        intervals: [],
        confidence: "insufficient",
      },
      priceVariation: null,
    };
  }

  const first = sorted[0];
  const lastPurchase = sorted[count - 1];
  const rawPeriodTotal = sorted.reduce((sum, entry) => sum + entry.price, 0);
  const totalUnits = sorted.reduce(
    (sum, entry) => sum + getEntryQuantity(entry),
    0,
  );
  const averagePrice = rawPeriodTotal / totalUnits;

  let totalSpent = rawPeriodTotal;
  if (allEntries && period) {
    const allSorted = sanitizeAndSortEntries(allEntries);
    const hasInstallments = allSorted.some(
      (e) =>
        typeof e.installments === "number" &&
        e.installments > 1 &&
        typeof e.mode === "string" &&
        e.mode
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .includes("credito"),
    );
    if (hasInstallments) {
      const currentYm = referenceDate.slice(0, 7);
      const months = period === "6 meses" ? 6 : 12;
      const [cy, cm] = currentYm.split("-").map(Number);
      const startDt = new Date(cy, cm - 1 - (months - 1), 1);
      const startYm = `${startDt.getFullYear()}-${String(startDt.getMonth() + 1).padStart(2, "0")}`;
      let instSum = 0;
      for (const e of allSorted) {
        const isCredit =
          typeof e.mode === "string" &&
          e.mode
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .includes("credito");
        const inst =
          isCredit && typeof e.installments === "number" && e.installments > 1
            ? Math.min(48, Math.round(e.installments))
            : 1;
        const cents = Math.round(e.price * 100);
        const base = Math.floor(cents / inst);
        const rem = cents - base * inst;
        const [ey, em] = e.date.slice(0, 7).split("-").map(Number);
        for (let i = 0; i < inst; i++) {
          const dt = new Date(ey, em - 1 + i, 1);
          const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
          if (period === "Tudo" || (ym >= startYm && ym <= currentYm)) {
            instSum += (base + (i < rem ? 1 : 0)) / 100;
          }
        }
      }
      totalSpent = instSum;
    }
  }
  const interval = computeAverageInterval(sorted);

  const firstUnitPrice = getUnitPrice(first);
  const lastUnitPrice = getUnitPrice(lastPurchase);
  let priceVariation: PriceVariation | null = null;
  if (count >= 2 && firstUnitPrice > 0) {
    const absoluteDelta = lastUnitPrice - firstUnitPrice;
    const percent = (absoluteDelta / firstUnitPrice) * 100;
    const direction =
      absoluteDelta > 0 ? "up" : absoluteDelta < 0 ? "down" : "flat";
    priceVariation = {
      percent,
      absoluteDelta,
      basePrice: firstUnitPrice,
      baseDate: first.date,
      direction,
    };
  }

  return {
    count,
    totalUnits,
    lastPurchase,
    totalSpent,
    averagePrice,
    interval,
    priceVariation,
  };
}

/**
 * Compara o preço unitário da compra válida mais recente com a compra imediatamente anterior.
 * Retorna null quando não houver ao menos 2 compras válidas ou referência válida.
 */
export function computeSavingsComparison(
  entries: GasEntry[],
): SavingsComparison | null {
  const sorted = sanitizeAndSortEntries(entries);
  if (sorted.length < 2) return null;

  const previous = sorted[sorted.length - 2];
  const current = sorted[sorted.length - 1];
  const previousUnitPrice = getUnitPrice(previous);
  const currentUnitPrice = getUnitPrice(current);
  if (previousUnitPrice <= 0) return null;

  const difference = previousUnitPrice - currentUnitPrice;
  const percent = (Math.abs(difference) / previousUnitPrice) * 100;
  const status =
    difference > 0 ? "saved" : difference < 0 ? "increased" : "unchanged";

  return {
    previous,
    current,
    previousUnitPrice,
    currentUnitPrice,
    difference,
    percent,
    status,
  };
}

export function normalizeVendorName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Agrupa histórico e estatísticas de preços unitários por fornecedor dentro do período selecionado.
 * Identifica o menor preço registrado exclusivamente com base nos dados do próprio usuário.
 */
export function computeVendorComparison(
  entries: GasEntry[],
  vendors: GasVendor[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
  category?: SupplyCategory,
): VendorComparisonSummary {
  const scopedEntries = category
    ? filterEntriesByCategory(entries, category)
    : entries;
  const filtered = filterEntriesByPeriod(scopedEntries, period, referenceDate);
  const vendorByKey = new Map<string, GasVendor>();

  for (const v of vendors) {
    const key = normalizeVendorName(v.name);
    if (key && !vendorByKey.has(key)) {
      vendorByKey.set(key, v);
    }
  }

  const entriesByKey = new Map<string, GasEntry[]>();
  for (const entry of filtered) {
    const key = normalizeVendorName(entry.vendor || "");
    if (!key) continue;
    const list = entriesByKey.get(key) ?? [];
    list.push(entry);
    entriesByKey.set(key, list);
  }

  const allKeys = new Set<string>(entriesByKey.keys());
  for (const [key, vendor] of vendorByKey.entries()) {
    if (!category || vendorSupportsCategory(vendor, category)) {
      allKeys.add(key);
    }
  }

  let lowestPrice: number | null = null;
  const draftItems: VendorStats[] = [];

  for (const key of allKeys) {
    const vendor = vendorByKey.get(key) ?? null;
    const vendorEntries = entriesByKey.get(key) ?? [];
    const displayName =
      vendor?.name.trim() ||
      vendorEntries[vendorEntries.length - 1]?.vendor.trim() ||
      "";
    if (!displayName) continue;

    if (vendorEntries.length === 0) {
      draftItems.push({
        name: displayName,
        normalizedName: key,
        vendor,
        purchaseCount: 0,
        totalUnits: 0,
        minPrice: null,
        maxPrice: null,
        averagePrice: null,
        lastPrice: null,
        lastDate: null,
        isLowestRegistered: false,
        history: [],
      });
      continue;
    }

    const unitPrices = vendorEntries.map((e) => getUnitPrice(e));
    const minPrice = Math.min(...unitPrices);
    const maxPrice = Math.max(...unitPrices);
    const totalSpent = vendorEntries.reduce((s, e) => s + e.price, 0);
    const totalUnits = vendorEntries.reduce(
      (s, e) => s + getEntryQuantity(e),
      0,
    );
    const averagePrice = totalSpent / totalUnits;
    const last = vendorEntries[vendorEntries.length - 1];

    if (lowestPrice === null || minPrice < lowestPrice) {
      lowestPrice = minPrice;
    }

    draftItems.push({
      name: displayName,
      normalizedName: key,
      vendor,
      purchaseCount: vendorEntries.length,
      totalUnits,
      minPrice,
      maxPrice,
      averagePrice,
      lastPrice: getUnitPrice(last),
      lastDate: last.date,
      isLowestRegistered: false,
      history: [...vendorEntries].reverse(),
    });
  }

  const lowestVendorNames: string[] = [];
  const items = draftItems
    .map((item) => {
      const isLowestRegistered =
        lowestPrice !== null &&
        item.minPrice !== null &&
        item.minPrice === lowestPrice;
      if (isLowestRegistered) {
        lowestVendorNames.push(item.name);
      }
      return { ...item, isLowestRegistered };
    })
    .sort((a, b) => {
      if (a.minPrice !== null && b.minPrice !== null) {
        if (a.minPrice !== b.minPrice) return a.minPrice - b.minPrice;
        return b.purchaseCount - a.purchaseCount;
      }
      if (a.minPrice !== null) return -1;
      if (b.minPrice !== null) return 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });

  return {
    items,
    lowestPrice,
    lowestVendorNames,
    totalPurchasesInPeriod: filtered.length,
  };
}

/**
 * Calcula estatísticas de consumo para o período selecionado,
 * separando gasto efetivamente realizado de gasto médio mensal estimado.
 * Premissa do gasto mensal estimado: (preço médio unitário ÷ intervalo médio em dias) × 30 dias.
 */
export function computeConsumptionStats(
  entries: GasEntry[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
): ConsumptionStats {
  const allValid = sanitizeAndSortEntries(entries);
  const filtered = filterEntriesByPeriod(allValid, period, referenceDate);
  const sixMonths = filterEntriesByPeriod(allValid, "6 meses", referenceDate);
  const oneYear = filterEntriesByPeriod(allValid, "1 ano", referenceDate);

  const metrics = computeFinancialMetrics(filtered);
  const prices = filtered.map((e) => getUnitPrice(e));
  const minPrice = prices.length ? Math.min(...prices) : null;
  const maxPrice = prices.length ? Math.max(...prices) : null;

  const intervals = metrics.interval.intervals;
  const minIntervalDays = intervals.length ? Math.min(...intervals) : null;
  const maxIntervalDays = intervals.length ? Math.max(...intervals) : null;

  const estimatedMonthlySpend =
    metrics.averagePrice !== null &&
    metrics.interval.averageDays !== null &&
    metrics.interval.averageDays > 0
      ? (metrics.averagePrice / metrics.interval.averageDays) * 30
      : null;

  return {
    period,
    purchaseCount: metrics.count,
    totalUnits: metrics.totalUnits,
    totalSpentRealized: metrics.totalSpent,
    averagePrice: metrics.averagePrice,
    minPrice,
    maxPrice,
    interval: metrics.interval,
    minIntervalDays,
    maxIntervalDays,
    estimatedMonthlySpend,
    countsByPeriod: {
      sixMonths: sixMonths.length,
      oneYear: oneYear.length,
      all: allValid.length,
    },
  };
}

/**
 * Avalia se o lembrete de reposição deve ser exibido com base na previsão
 * e no prazo de antecedência configurado pelo usuário.
 */
export function evaluateReminder(
  forecast: GasForecast,
  settings: ReminderSettings,
  category: SupplyCategory = "gas",
): ReminderEvaluation {
  if (
    !settings.enabled ||
    !forecast.hasData ||
    forecast.nextEstimatedDate === null ||
    forecast.remainingDays === null
  ) {
    return {
      active: false,
      level: "none",
      reminderDate: null,
      title: "",
      detail: "",
    };
  }

  const safeLeadDays = Math.max(1, Math.min(60, Math.round(settings.leadDays)));
  const reminderDate = addDays(forecast.nextEstimatedDate, -safeLeadDays);
  const itemLabel = category === "water" ? "da água 20L" : "do gás";

  if (forecast.overdueDays > 0) {
    return {
      active: true,
      level: "overdue",
      reminderDate,
      title:
        category === "water"
          ? "Previsão de reposição de água superada"
          : "Previsão de reposição superada",
      detail: `O prazo médio estimado ${itemLabel} foi atingido há ${forecast.overdueDays} ${forecast.overdueDays === 1 ? "dia" : "dias"} (previsão era ${formatBrDate(forecast.nextEstimatedDate)}).`,
    };
  }

  if (forecast.remainingDays === 0) {
    return {
      active: true,
      level: "due",
      reminderDate,
      title:
        category === "water"
          ? "Reposição de água 20L estimada para hoje"
          : "Reposição estimada para hoje",
      detail: `Pelo seu histórico, hoje (${formatBrDate(forecast.nextEstimatedDate)}) é a data prevista para a próxima compra.`,
    };
  }

  if (forecast.remainingDays <= safeLeadDays) {
    return {
      active: true,
      level: "soon",
      reminderDate,
      title:
        category === "water"
          ? `Água 20L prevista em ~${forecast.remainingDays} ${forecast.remainingDays === 1 ? "dia" : "dias"}`
          : `Reposição prevista em ~${forecast.remainingDays} ${forecast.remainingDays === 1 ? "dia" : "dias"}`,
      detail: `Data estimada: ${formatBrDate(forecast.nextEstimatedDate)} (lembrete configurado para ${safeLeadDays} ${safeLeadDays === 1 ? "dia" : "dias"} antes).`,
    };
  }

  return {
    active: false,
    level: "none",
    reminderDate,
    title: "",
    detail: "",
  };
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

/**
 * Gera um arquivo de calendário (.ics) para o lembrete da próxima reposição estimada.
 * Permite receber alertas nativos no celular mesmo com o PWA fechado.
 */
export function buildReminderIcs(
  forecast: GasForecast,
  leadDays: number,
  category: SupplyCategory = "gas",
): string | null {
  if (!forecast.hasData || !forecast.nextEstimatedDate) return null;

  const safeLead = Math.max(1, Math.min(60, Math.round(leadDays)));
  const reminderDate = addDays(forecast.nextEstimatedDate, -safeLead);
  const startStamp = reminderDate.replace(/-/g, "");
  const endStamp = addDays(reminderDate, 1).replace(/-/g, "");
  const dtStamp =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  const isWater = category === "water";
  const uidPrefix = isWater ? "controle-agua-20l" : "controle-gas";
  const summary = isWater
    ? "Verificar garrafão de água 20L (previsão de reposição)"
    : "Verificar botijão de gás (previsão de reposição)";
  const description = isWater
    ? `Previsão estimada de término da água 20L em ${formatBrDate(forecast.nextEstimatedDate)} com base no seu histórico de compras.`
    : `Previsão estimada de término do botijão em ${formatBrDate(forecast.nextEstimatedDate)} com base no seu histórico de compras.`;
  const alarmDesc = isWater
    ? "Verificar nível do garrafão de água 20L"
    : "Verificar nível do botijão de gás";

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meus Controles PWA//Lembrete//PT-BR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uidPrefix}-${forecast.nextEstimatedDate}@local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${startStamp}`,
    `DTEND;VALUE=DATE:${endStamp}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${alarmDesc}`,
    "TRIGGER:-PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/**
 * Gera planilha CSV compatível com Excel (UTF-8 com BOM e separador ;)
 * respeitando o período e a categoria selecionados.
 */
export function buildReportCsv(
  entries: GasEntry[],
  vendors: GasVendor[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
  category: SupplyCategory = "gas",
): string {
  const isWater = category === "water";
  const scopedEntries = filterEntriesByCategory(entries, category);
  const filtered = filterEntriesByPeriod(scopedEntries, period, referenceDate);
  const stats = computeConsumptionStats(scopedEntries, period, referenceDate);
  const vendorSummary = computeVendorComparison(
    scopedEntries,
    vendors,
    period,
    referenceDate,
    category,
  );
  const unitName = isWater ? "garrafão 20L" : "botijão";
  const lines: string[] = [];

  lines.push(
    isWater
      ? "Relatório Meus Controles — Água 20L"
      : "Relatório Meus Controles — Gás",
  );
  lines.push(`Período;${escapeCsvCell(period)}`);
  lines.push(`Gerado em;${formatBrDate(referenceDate)}`);
  lines.push("");

  lines.push("RESUMO E ESTATÍSTICAS DE CONSUMO");
  lines.push("Indicador;Valor");
  lines.push(`Compras no período;${stats.purchaseCount}`);
  if (isWater) {
    lines.push(`Garrafões 20L comprados;${stats.totalUnits}`);
  }
  lines.push(
    `Total gasto (realizado);${stats.purchaseCount > 0 ? stats.totalSpentRealized.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push(
    `Preço médio por ${unitName};${stats.averagePrice !== null ? stats.averagePrice.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push(
    `Menor preço no período;${stats.minPrice !== null ? stats.minPrice.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push(
    `Maior preço no período;${stats.maxPrice !== null ? stats.maxPrice.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push(
    `Intervalo médio por ${unitName} (dias);${stats.interval.averageDays !== null ? stats.interval.averageDays : "-"}`,
  );
  lines.push(
    `Gasto médio mensal estimado (30 dias);${stats.estimatedMonthlySpend !== null ? stats.estimatedMonthlySpend.toFixed(2).replace(".", ",") : "-"}`,
  );
  lines.push("");

  lines.push("COMPARATIVO POR FORNECEDOR NO PERÍODO");
  lines.push("Fornecedor;Compras;Menor preço;Preço médio;Último preço");
  for (const item of vendorSummary.items.filter((v) => v.purchaseCount > 0)) {
    lines.push(
      [
        escapeCsvCell(item.name),
        String(item.purchaseCount),
        item.minPrice!.toFixed(2).replace(".", ","),
        item.averagePrice!.toFixed(2).replace(".", ","),
        item.lastPrice!.toFixed(2).replace(".", ","),
      ].join(";"),
    );
  }
  lines.push("");

  lines.push("HISTÓRICO DE COMPRAS NO PERÍODO");
  lines.push(
    isWater
      ? "Data;Fornecedor;Qtd (20L);Valor total (R$);Valor unitário (R$);Forma de pagamento;Observações"
      : "Data;Fornecedor;Valor (R$);Forma de pagamento;Observações",
  );
function formatGasPayment(mode?: string, installments?: number): string {
  const clean = typeof mode === "string" ? mode.trim() : "";
  if (!clean) return "";
  if (
    typeof installments === "number" &&
    Number.isFinite(installments) &&
    installments >= 1 &&
    clean.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("credito")
  ) {
    return `${clean} (${Math.round(installments)}×)`;
  }
  return clean;
}

  for (const entry of [...filtered].reverse()) {
    const payLabel = formatGasPayment(entry.mode, entry.installments);
    if (isWater) {
      const qty = getEntryQuantity(entry);
      const unitPrice = getUnitPrice(entry);
      lines.push(
        [
          formatBrDate(entry.date),
          escapeCsvCell(entry.vendor),
          String(qty),
          entry.price.toFixed(2).replace(".", ","),
          unitPrice.toFixed(2).replace(".", ","),
          escapeCsvCell(payLabel),
          escapeCsvCell(entry.notes || ""),
        ].join(";"),
      );
    } else {
      lines.push(
        [
          formatBrDate(entry.date),
          escapeCsvCell(entry.vendor),
          entry.price.toFixed(2).replace(".", ","),
          escapeCsvCell(payLabel),
          escapeCsvCell(entry.notes || ""),
        ].join(";"),
      );
    }
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

/**
 * Gera documento HTML otimizado para impressão e exportação em PDF,
 * incluindo estatísticas, gráfico SVG de evolução de preços, fornecedores e histórico.
 */
export function buildPrintableReportHtml(
  entries: GasEntry[],
  vendors: GasVendor[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
  category: SupplyCategory = "gas",
): string {
  const isWater = category === "water";
  const scopedEntries = filterEntriesByCategory(entries, category);
  const filtered = filterEntriesByPeriod(scopedEntries, period, referenceDate);
  const forecast = computeGasForecast(scopedEntries, referenceDate);
  const stats = computeConsumptionStats(scopedEntries, period, referenceDate);
  const vendorSummary = computeVendorComparison(
    scopedEntries,
    vendors,
    period,
    referenceDate,
    category,
  );
  const accentHex = isWater ? "#0284c7" : "#129969";
  const headingHex = isWater ? "#0369a1" : "#0f6e56";
  const reportTitle = isWater
    ? "Meus Controles — Água 20L"
    : "Meus Controles — Gás";
  const currentTitle = isWater
    ? "Situação estimada do garrafão 20L"
    : "Situação estimada do botijão atual";

  let chartMarkup = "<p class=\"muted\">Registre pelo menos 2 compras neste período para exibir a evolução de preços.</p>";
  if (filtered.length >= 2) {
    const prices = filtered.map((e) => getUnitPrice(e));
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const avg = prices.reduce((s, p) => s + p, 0) / prices.length;
    const range = max - min || 1;
    const w = 640;
    const h = 170;
    const padX = 24;
    const padY = 20;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;
    const getY = (p: number) =>
      max === min ? padY + plotH / 2 : padY + (1 - (p - min) / range) * plotH;
    const pts = filtered
      .map(
        (e, i) =>
          `${(padX + (i / (filtered.length - 1)) * plotW).toFixed(1)},${getY(getUnitPrice(e)).toFixed(1)}`,
      )
      .join(" ");
    const avgY = getY(avg).toFixed(1);
    const dots = filtered
      .map((e, i) => {
        const cx = (padX + (i / (filtered.length - 1)) * plotW).toFixed(1);
        const cy = getY(getUnitPrice(e)).toFixed(1);
        return `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${accentHex}" />`;
      })
      .join("");

    chartMarkup = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="170" xmlns="http://www.w3.org/2000/svg">
        <line x1="${padX}" y1="${avgY}" x2="${w - padX}" y2="${avgY}" stroke="#94a3b8" stroke-dasharray="4 4" stroke-width="1" />
        <polyline fill="none" stroke="${accentHex}" stroke-width="2.5" points="${pts}" />
        ${dots}
      </svg>
      <p class="muted">De ${formatBrDate(filtered[0].date)} a ${formatBrDate(filtered[filtered.length - 1].date)} · Menor: ${formatBrl(min)} · Média: ${formatBrl(avg)} · Maior: ${formatBrl(max)}</p>
    `;
  }

  const vendorRows = vendorSummary.items
    .filter((v) => v.purchaseCount > 0)
    .map(
      (v) => `
      <tr>
        <td>${escapeHtml(v.name)}${v.isLowestRegistered ? " <strong>(Menor registrado)</strong>" : ""}</td>
        <td>${v.purchaseCount}</td>
        <td>${formatBrl(v.minPrice!)}</td>
        <td>${formatBrl(v.averagePrice!)}</td>
        <td>${formatBrl(v.lastPrice!)}</td>
      </tr>`,
    )
    .join("");

  const historyRows = [...filtered]
    .reverse()
    .map((e) => {
      const qty = getEntryQuantity(e);
      const qtyCell = isWater ? `<td>${qty}× 20L</td>` : "";
      const payText =
        typeof e.mode === "string" && e.mode.trim()
          ? typeof e.installments === "number" &&
            Number.isFinite(e.installments) &&
            e.installments >= 1 &&
            e.mode
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .includes("credito")
            ? `${e.mode.trim()} (${Math.round(e.installments)}×)`
            : e.mode.trim()
          : "—";
      return `
      <tr>
        <td>${formatBrDate(e.date)}</td>
        <td>${escapeHtml(e.vendor)}</td>
        ${qtyCell}
        <td>${escapeHtml(payText)}</td>
        <td>${escapeHtml(e.notes || "—")}</td>
        <td class="num">${formatBrl(e.price)}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório ${escapeHtml(reportTitle)} — ${escapeHtml(period)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #10201a; margin: 0; padding: 16px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: ${headingHex}; }
    h2 { margin: 22px 0 8px; font-size: 15px; border-bottom: 1px solid #d5e2dc; padding-bottom: 4px; color: #10201a; }
    .muted { color: #52665e; font-size: 12px; margin: 4px 0 0; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 12px; }
    .card { border: 1px solid #d5e2dc; border-radius: 10px; padding: 10px 12px; background: #f8fbf9; }
    .card span { display: block; font-size: 11px; text-transform: uppercase; color: #52665e; }
    .card strong { display: block; font-size: 16px; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
    th, td { border-bottom: 1px solid #e3ece8; padding: 7px 6px; text-align: left; }
    th { background: #eef4f1; font-weight: 600; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <h1>Relatório — ${escapeHtml(reportTitle)}</h1>
  <p class="muted">Período: ${escapeHtml(period)} · Emitido em ${formatBrDate(referenceDate)}</p>

  <h2>${currentTitle}</h2>
  <div class="grid">
    <div class="card"><span>Nível estimado</span><strong>${forecast.estimatedLevel !== null ? `${forecast.estimatedLevel}%` : "—"}</strong></div>
    <div class="card"><span>Última reposição</span><strong>${forecast.lastPurchase ? formatBrDate(forecast.lastPurchase.date) : "—"}</strong></div>
    <div class="card"><span>Próxima estimada</span><strong>${forecast.nextEstimatedDate ? formatBrDate(forecast.nextEstimatedDate) : "Aguardando histórico"}</strong></div>
    <div class="card"><span>Intervalo médio geral</span><strong>${forecast.interval.averageDays !== null ? `${forecast.interval.averageDays} dias` : "—"}</strong></div>
  </div>

  <h2>Resumo financeiro e estatísticas (${escapeHtml(period)})</h2>
  <div class="grid">
    <div class="card"><span>Total gasto (realizado)</span><strong>${stats.purchaseCount > 0 ? formatBrl(stats.totalSpentRealized) : "—"}</strong></div>
    <div class="card"><span>Preço médio${isWater ? " (un.)" : ""}</span><strong>${stats.averagePrice !== null ? formatBrl(stats.averagePrice) : "—"}</strong></div>
    <div class="card"><span>Intervalo médio</span><strong>${stats.interval.averageDays !== null ? `${stats.interval.averageDays} dias` : "—"}</strong></div>
    <div class="card"><span>Gasto mensal estimado</span><strong>${stats.estimatedMonthlySpend !== null ? formatBrl(stats.estimatedMonthlySpend) : "—"}</strong></div>
  </div>
  <p class="muted">Premissa do gasto mensal estimado: (preço médio unitário ÷ intervalo médio em dias) × 30 dias. Compras registradas: ${stats.purchaseCount} no período${isWater && stats.totalUnits > stats.purchaseCount ? ` (${stats.totalUnits} garrafões)` : ""} (${stats.countsByPeriod.all} no total).</p>

  <h2>Evolução de preços${isWater ? " (valor unitário)" : ""}</h2>
  ${chartMarkup}

  <h2>Comparativo de fornecedores</h2>
  ${
    vendorRows
      ? `<table><thead><tr><th>Fornecedor</th><th>Compras</th><th>Menor</th><th>Médio</th><th>Último</th></tr></thead><tbody>${vendorRows}</tbody></table>`
      : "<p class=\"muted\">Nenhuma compra associada a fornecedores neste período.</p>"
  }

  <h2>Histórico de compras</h2>
  ${
    historyRows
      ? `<table><thead><tr><th>Data</th><th>Fornecedor</th>${isWater ? "<th>Qtd</th>" : ""}<th>Pagamento</th><th>Observações</th><th class="num">Valor</th></tr></thead><tbody>${historyRows}</tbody></table>`
      : "<p class=\"muted\">Nenhuma compra registrada neste período.</p>"
  }
</body>
</html>`;
}

const VALID_JUG_STATUSES = new Set<WaterJugStatus>(["in_use", "full", "empty"]);
const EXPIRY_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Cria a configuração inicial padrão dos 3 garrafões de água 20L:
 * - 1 em utilização (padrão)
 * - 1 reserva cheio (padrão)
 * - 1 reserva cheio exclusivo Indaiá (troca apenas por outro Indaiá)
 */
export function createDefaultWaterJugs(): WaterJug[] {
  return [
    {
      id: "jug-1",
      label: "Garrafão 1",
      status: "in_use",
    },
    {
      id: "jug-2",
      label: "Garrafão 2",
      status: "full",
    },
    {
      id: "jug-indaia",
      label: "Garrafão Indaiá",
      status: "full",
      exclusiveBrand: "Indaiá",
      notes: "Exclusivo para troca apenas com outro garrafão Indaiá",
    },
  ];
}

export function normalizeWaterJugs(raw: unknown): WaterJug[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return createDefaultWaterJugs();
  }

  const seen = new Set<string>();
  const cleaned: WaterJug[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<WaterJug> | null | undefined;
    if (!item || typeof item !== "object") continue;

    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : `jug-${i + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const label =
      typeof item.label === "string" && item.label.trim()
        ? item.label.trim()
        : `Garrafão ${cleaned.length + 1}`;
    const status: WaterJugStatus =
      typeof item.status === "string" &&
      VALID_JUG_STATUSES.has(item.status as WaterJugStatus)
        ? (item.status as WaterJugStatus)
        : "full";
    const exclusiveBrand =
      typeof item.exclusiveBrand === "string" && item.exclusiveBrand.trim()
        ? item.exclusiveBrand.trim()
        : undefined;
    const inUseSince =
      status === "in_use" &&
      typeof item.inUseSince === "string" &&
      isValidIsoDate(item.inUseSince)
        ? item.inUseSince
        : undefined;
    const expiryMonth =
      typeof item.expiryMonth === "string" &&
      EXPIRY_MONTH_RE.test(item.expiryMonth)
        ? item.expiryMonth
        : undefined;
    const notes =
      typeof item.notes === "string" && item.notes.trim()
        ? item.notes.trim()
        : undefined;

    cleaned.push({
      id,
      label,
      status,
      ...(exclusiveBrand ? { exclusiveBrand } : {}),
      ...(inUseSince ? { inUseSince } : {}),
      ...(expiryMonth ? { expiryMonth } : {}),
      ...(notes ? { notes } : {}),
    });
  }

  return cleaned.length > 0 ? cleaned : createDefaultWaterJugs();
}

export function normalizeWaterSwaps(raw: unknown): WaterSwapEvent[] {
  if (!Array.isArray(raw)) return [];

  const seen = new Set<string>();
  const cleaned: WaterSwapEvent[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<WaterSwapEvent> | null | undefined;
    if (!item || typeof item !== "object") continue;
    if (typeof item.date !== "string" || !isValidIsoDate(item.date)) continue;
    if (typeof item.inJugId !== "string" || !item.inJugId.trim()) continue;

    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : `swap-${item.date}-${i}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const durationDays =
      typeof item.durationDays === "number" &&
      Number.isFinite(item.durationDays) &&
      item.durationDays > 0
        ? Math.round(item.durationDays)
        : null;

    cleaned.push({
      id,
      date: item.date,
      ...(typeof item.outJugId === "string" && item.outJugId.trim()
        ? { outJugId: item.outJugId.trim() }
        : {}),
      ...(typeof item.outJugLabel === "string" && item.outJugLabel.trim()
        ? { outJugLabel: item.outJugLabel.trim() }
        : {}),
      inJugId: item.inJugId.trim(),
      inJugLabel:
        typeof item.inJugLabel === "string" && item.inJugLabel.trim()
          ? item.inJugLabel.trim()
          : item.inJugId.trim(),
      durationDays,
      ...(typeof item.notes === "string" && item.notes.trim()
        ? { notes: item.notes.trim() }
        : {}),
    });
  }

  return cleaned.sort((a, b) => {
    const diff = a.date.localeCompare(b.date);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function summarizeWaterInventory(
  jugs: WaterJug[],
): WaterInventorySummary {
  const inUse = jugs.filter((j) => j.status === "in_use");
  const fullReserves = jugs.filter((j) => j.status === "full");
  const emptyReserves = jugs.filter((j) => j.status === "empty");
  const exclusiveJugs = jugs.filter((j) => Boolean(j.exclusiveBrand?.trim()));
  const emptyExclusiveJugs = emptyReserves.filter((j) =>
    Boolean(j.exclusiveBrand?.trim()),
  );

  return {
    total: jugs.length,
    inUse,
    fullReserves,
    emptyReserves,
    emptyExclusiveJugs,
    exclusiveJugs,
  };
}

/**
 * Registra a troca do garrafão de água 20L:
 * - O garrafão que estava em uso passa para "empty" (reserva vazio).
 * - O garrafão reserva cheio escolhido passa para "in_use" (em uso) com a data da troca.
 * - Salva o evento de troca no histórico (calculando quantos dias durou o anterior, se conhecido).
 */
export function applyWaterJugSwap(
  jugs: WaterJug[],
  swaps: WaterSwapEvent[],
  params: {
    swapDate: string;
    incomingJugId: string;
    notes?: string;
    eventId?: string;
  },
): { jugs: WaterJug[]; swaps: WaterSwapEvent[]; event: WaterSwapEvent } | null {
  if (!isValidIsoDate(params.swapDate)) return null;

  const incoming = jugs.find((j) => j.id === params.incomingJugId);
  if (!incoming || incoming.status !== "full") return null;

  const outgoing = jugs.find((j) => j.status === "in_use") ?? null;

  let durationDays: number | null = null;
  if (outgoing?.inUseSince && isValidIsoDate(outgoing.inUseSince)) {
    const diff = daysBetween(outgoing.inUseSince, params.swapDate);
    if (diff > 0) {
      durationDays = diff;
    }
  }

  const nextJugs: WaterJug[] = jugs.map((jug) => {
    if (outgoing && jug.id === outgoing.id) {
      const rest: WaterJug = { ...jug, status: "empty" };
      delete rest.inUseSince;
      return rest;
    }
    if (jug.id === incoming.id) {
      return {
        ...jug,
        status: "in_use",
        inUseSince: params.swapDate,
      };
    }
    return jug;
  });

  const cleanNotes = params.notes?.trim();
  const event: WaterSwapEvent = {
    id:
      params.eventId?.trim() ||
      `swap-${params.swapDate}-${Date.now().toString(36)}`,
    date: params.swapDate,
    ...(outgoing ? { outJugId: outgoing.id, outJugLabel: outgoing.label } : {}),
    inJugId: incoming.id,
    inJugLabel: incoming.label,
    durationDays,
    ...(cleanNotes ? { notes: cleanNotes } : {}),
  };

  const nextSwaps = normalizeWaterSwaps([...swaps, event]);
  return { jugs: nextJugs, swaps: nextSwaps, event };
}

/**
 * Marca garrafões vazios selecionados como "full" (reserva cheio) após reabastecimento/compra.
 */
export function applyWaterJugRefill(
  jugs: WaterJug[],
  jugIds: string[],
): WaterJug[] {
  const idSet = new Set(jugIds);
  if (idSet.size === 0) return jugs;

  return jugs.map((jug) => {
    if (idSet.has(jug.id) && jug.status === "empty") {
      return { ...jug, status: "full" };
    }
    return jug;
  });
}

/**
 * Calcula a duração média ponderada de cada garrafão 20L com base no histórico de trocas.
 */
export function computeWaterSwapInterval(
  swaps: WaterSwapEvent[],
): IntervalSummary {
  const sorted = normalizeWaterSwaps(swaps);
  const intervals: number[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i];
    if (
      typeof current.durationDays === "number" &&
      Number.isFinite(current.durationDays) &&
      current.durationDays > 0
    ) {
      intervals.push(Math.round(current.durationDays));
      continue;
    }
    if (i > 0) {
      const diff = daysBetween(sorted[i - 1].date, current.date);
      if (diff > 0) {
        intervals.push(diff);
      }
    }
  }

  if (intervals.length === 0) {
    return {
      averageDays: null,
      rawAverageDays: null,
      intervalCount: 0,
      intervals: [],
      confidence: "insufficient",
    };
  }

  let weightedSum = 0;
  let totalWeight = 0;
  for (let i = 0; i < intervals.length; i++) {
    const weight = i + 1;
    weightedSum += intervals[i] * weight;
    totalWeight += weight;
  }

  const rawAverageDays = weightedSum / totalWeight;
  const averageDays = Math.max(1, Math.round(rawAverageDays));
  const confidence: ForecastConfidence =
    intervals.length === 1 ? "initial" : "reliable";

  return {
    averageDays,
    rawAverageDays,
    intervalCount: intervals.length,
    intervals,
    confidence,
  };
}

/**
 * Consolida métricas específicas dos garrafões de água 20L:
 * - Garrafão em uso e dias decorridos desde a troca.
 * - Duração média por garrafão (priorizando trocas reais; fallback para histórico de compras).
 * - Consumo médio em litros/dia (20L ÷ duração média).
 * - Preço médio por garrafão e gasto mensal estimado.
 */
export function computeWaterConsumptionMetrics(
  jugs: WaterJug[],
  swaps: WaterSwapEvent[],
  waterEntries: GasEntry[],
  referenceDate: string = getTodayIso(),
): WaterConsumptionMetrics {
  const sortedEntries = sanitizeAndSortEntries(
    filterEntriesByCategory(waterEntries, "water"),
  );
  const financial = computeFinancialMetrics(sortedEntries);
  const swapInterval = computeWaterSwapInterval(swaps);
  const purchaseInterval = computeAverageInterval(sortedEntries);

  const activeJug = jugs.find((j) => j.status === "in_use") ?? null;
  const activeElapsedDays =
    activeJug?.inUseSince && isValidIsoDate(activeJug.inUseSince)
      ? Math.max(0, daysBetween(activeJug.inUseSince, referenceDate))
      : null;

  let averageJugDays: number | null = null;
  let rawAverageDays: number | null = null;
  let averageJugSource: "swaps" | "purchases" | "none" = "none";

  if (swapInterval.averageDays !== null && swapInterval.rawAverageDays !== null) {
    averageJugDays = swapInterval.averageDays;
    rawAverageDays = swapInterval.rawAverageDays;
    averageJugSource = "swaps";
  } else if (
    purchaseInterval.averageDays !== null &&
    purchaseInterval.rawAverageDays !== null
  ) {
    averageJugDays = purchaseInterval.averageDays;
    rawAverageDays = purchaseInterval.rawAverageDays;
    averageJugSource = "purchases";
  }

  const estimatedLitersPerDay =
    rawAverageDays !== null && rawAverageDays > 0 ? 20 / rawAverageDays : null;

  let nextSwapEstimatedDate: string | null = null;
  let remainingDays: number | null = null;
  let overdueDays = 0;
  let estimatedActiveLevel: number | null = null;
  let tone: LevelTone = "neutral";

  if (
    activeJug?.inUseSince &&
    isValidIsoDate(activeJug.inUseSince) &&
    activeElapsedDays !== null &&
    averageJugDays !== null
  ) {
    nextSwapEstimatedDate = addDays(activeJug.inUseSince, averageJugDays);
    const delta = averageJugDays - activeElapsedDays;
    remainingDays = Math.max(0, delta);
    overdueDays = Math.max(0, -delta);
    const rawLevel = (1 - activeElapsedDays / averageJugDays) * 100;
    estimatedActiveLevel = Math.round(Math.max(0, Math.min(100, rawLevel)));
    tone =
      estimatedActiveLevel > 50
        ? "green"
        : estimatedActiveLevel > 25
          ? "amber"
          : "red";
  }

  const fullReserveCount = jugs.filter((j) => j.status === "full").length;
  let stockAutonomyDays: number | null = null;
  let stockAutonomyUntilDate: string | null = null;

  if (averageJugDays !== null && averageJugDays > 0) {
    if (remainingDays !== null) {
      stockAutonomyDays = remainingDays + fullReserveCount * averageJugDays;
    } else if (fullReserveCount > 0) {
      stockAutonomyDays = fullReserveCount * averageJugDays;
    }
    if (stockAutonomyDays !== null) {
      stockAutonomyUntilDate = addDays(referenceDate, stockAutonomyDays);
    }
  }

  const lastUnitPrice = financial.lastPurchase
    ? getUnitPrice(financial.lastPurchase)
    : null;
  const estimatedMonthlySpend =
    financial.averagePrice !== null &&
    rawAverageDays !== null &&
    rawAverageDays > 0
      ? (financial.averagePrice / rawAverageDays) * 30
      : null;

  return {
    activeJug,
    activeElapsedDays,
    averageJugDays,
    averageJugSource,
    swapCount: normalizeWaterSwaps(swaps).length,
    estimatedLitersPerDay,
    nextSwapEstimatedDate,
    remainingDays,
    overdueDays,
    estimatedActiveLevel,
    tone,
    stockAutonomyDays,
    stockAutonomyUntilDate,
    unitPriceAverage: financial.averagePrice,
    lastUnitPrice,
    totalSpent: financial.totalSpent,
    totalJugsBought: financial.totalUnits,
    estimatedMonthlySpend,
  };
}

/**
 * Avalia a validade do casco (INMETRO) no formato YYYY-MM.
 * Considera o garrafão válido até o último dia do mês informado.
 */
export function evaluateWaterJugExpiry(
  expiryMonth: string | undefined,
  referenceDate: string = getTodayIso(),
  warnWithinDays = 60,
): WaterJugExpiryEvaluation | null {
  if (!expiryMonth || !/^\d{4}-\d{2}$/.test(expiryMonth)) return null;
  if (!isValidIsoDate(referenceDate)) return null;

  const [yearStr, monthStr] = expiryMonth.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const expiryDate = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, "0")}`;
  const daysUntilExpiry = daysBetween(referenceDate, expiryDate);

  if (daysUntilExpiry < 0) {
    return { status: "expired", daysUntilExpiry, expiryDate };
  }
  if (daysUntilExpiry <= warnWithinDays) {
    return { status: "expiring", daysUntilExpiry, expiryDate };
  }
  return { status: "ok", daysUntilExpiry, expiryDate };
}

/**
 * Seleciona o melhor fornecedor de água 20L cadastrado para reposição rápida:
 * - Quando há casco exclusivo Indaiá vazio, prioriza fornecedores marcados com `sellsIndaia`.
 * - Ordena pelo menor preço unitário já registrado; sem histórico, prioriza quem tem contato.
 */
export function findRecommendedWaterVendor(
  vendors: GasVendor[],
  waterEntries: GasEntry[],
  options?: {
    requireIndaia?: boolean;
    emptyCount?: number;
    exclusiveBrands?: string[];
  },
): RecommendedWaterVendor | null {
  const waterVendors = vendors.filter((v) => vendorSupportsCategory(v, "water"));
  if (waterVendors.length === 0) return null;

  const requireIndaia = Boolean(options?.requireIndaia);
  const indaiaVendors = requireIndaia
    ? waterVendors.filter((v) => Boolean(v.sellsIndaia))
    : [];
  const pool = indaiaVendors.length > 0 ? indaiaVendors : waterVendors;
  const matchesExclusive = requireIndaia ? indaiaVendors.length > 0 : false;

  const comparison = computeVendorComparison(
    waterEntries,
    pool,
    "Tudo",
    getTodayIso(),
    "water",
  );
  const statsByKey = new Map(
    comparison.items.map((item) => [normalizeVendorName(item.name), item]),
  );

  const ranked = [...pool].sort((a, b) => {
    const statA = statsByKey.get(normalizeVendorName(a.name));
    const statB = statsByKey.get(normalizeVendorName(b.name));
    const priceA = statA?.minPrice ?? null;
    const priceB = statB?.minPrice ?? null;
    if (priceA !== null && priceB !== null && priceA !== priceB) {
      return priceA - priceB;
    }
    if (priceA !== null && priceB === null) return -1;
    if (priceA === null && priceB !== null) return 1;

    const hasContactA = a.phone.replace(/\D/g, "").length >= 8 ? 1 : 0;
    const hasContactB = b.phone.replace(/\D/g, "").length >= 8 ? 1 : 0;
    if (hasContactA !== hasContactB) return hasContactB - hasContactA;

    const isWaA = a.contactType === "whatsapp" ? 1 : 0;
    const isWaB = b.contactType === "whatsapp" ? 1 : 0;
    if (isWaA !== isWaB) return isWaB - isWaA;

    return a.name.localeCompare(b.name, "pt-BR");
  });

  const best = ranked[0];
  if (!best) return null;

  const stat = statsByKey.get(normalizeVendorName(best.name));
  const digits = best.phone.replace(/\D/g, "");
  let contactUrl: string | null = null;

  if (digits.length >= 8) {
    if (best.contactType === "whatsapp") {
      const qty = options?.emptyCount && options.emptyCount > 0 ? options.emptyCount : 1;
      const brands = (options?.exclusiveBrands ?? []).filter(Boolean);
      const brandSuffix =
        brands.length > 0 ? ` (incluindo troca exclusiva ${brands.join(", ")})` : "";
      const msg = `Olá! Gostaria de pedir reposição de ${qty} ${qty === 1 ? "garrafão" : "garrafões"} de água 20L${brandSuffix}.`;
      contactUrl = `https://wa.me/55${digits}?text=${encodeURIComponent(msg)}`;
    } else if (best.contactType === "phone") {
      contactUrl = `tel:${digits}`;
    }
  }

  return {
    vendor: best,
    minPrice: stat?.minPrice ?? null,
    lastPrice: stat?.lastPrice ?? null,
    purchaseCount: stat?.purchaseCount ?? 0,
    matchesExclusive,
    contactUrl,
  };
}

/**
 * Avalia alertas práticos para água 20L:
 * 1) Prioriza alerta de estoque quando não há nenhum garrafão reserva cheio.
 * 2) Caso haja reservas cheios, avalia a proximidade da próxima troca estimada.
 */
export function evaluateWaterReminder(
  inventory: WaterInventorySummary,
  metrics: WaterConsumptionMetrics,
  settings: ReminderSettings,
): ReminderEvaluation {
  if (!settings.enabled) {
    return {
      active: false,
      level: "none",
      reminderDate: null,
      title: "",
      detail: "",
    };
  }

  if (inventory.fullReserves.length === 0 && inventory.emptyReserves.length > 0) {
    const emptyCount = inventory.emptyReserves.length;
    const exclusiveNote =
      inventory.emptyExclusiveJugs.length > 0
        ? ` Inclui ${inventory.emptyExclusiveJugs.map((j) => j.exclusiveBrand).join(", ")} (troca exclusiva).`
        : "";
    return {
      active: true,
      level: metrics.overdueDays > 0 ? "overdue" : "due",
      reminderDate: metrics.nextSwapEstimatedDate,
      title: "Sem garrafão reserva cheio",
      detail: `Você tem ${emptyCount} ${emptyCount === 1 ? "garrafão vazio" : "garrafões vazios"} aguardando reposição.${exclusiveNote}`,
    };
  }

  if (
    !metrics.nextSwapEstimatedDate ||
    metrics.remainingDays === null
  ) {
    return {
      active: false,
      level: "none",
      reminderDate: null,
      title: "",
      detail: "",
    };
  }

  const safeLeadDays = Math.max(1, Math.min(30, Math.round(settings.leadDays)));
  const reminderDate = addDays(metrics.nextSwapEstimatedDate, -safeLeadDays);

  if (metrics.overdueDays > 0) {
    return {
      active: true,
      level: "overdue",
      reminderDate,
      title: "Garrafão em uso passou da duração média",
      detail: `A duração média estimada foi superada há ${metrics.overdueDays} ${metrics.overdueDays === 1 ? "dia" : "dias"} (previsão era ${formatBrDate(metrics.nextSwapEstimatedDate)}).`,
    };
  }

  if (metrics.remainingDays === 0) {
    return {
      active: true,
      level: "due",
      reminderDate,
      title: "Troca do garrafão prevista para hoje",
      detail: `Pelo seu histórico, hoje (${formatBrDate(metrics.nextSwapEstimatedDate)}) é a data estimada para a próxima troca.`,
    };
  }

  if (metrics.remainingDays <= safeLeadDays) {
    return {
      active: true,
      level: "soon",
      reminderDate,
      title: `Troca de água prevista em ~${metrics.remainingDays} ${metrics.remainingDays === 1 ? "dia" : "dias"}`,
      detail: `Previsão para ${formatBrDate(metrics.nextSwapEstimatedDate)} (aviso configurado para ${safeLeadDays} ${safeLeadDays === 1 ? "dia" : "dias"} antes).`,
    };
  }

  return {
    active: false,
    level: "none",
    reminderDate,
    title: "",
    detail: "",
  };
}

/**
 * Gera evento de calendário (.ics) para a próxima troca estimada de garrafão 20L.
 */
export function buildWaterReminderIcs(
  metrics: WaterConsumptionMetrics,
  leadDays: number,
): string | null {
  if (!metrics.nextSwapEstimatedDate) return null;

  const safeLead = Math.max(1, Math.min(30, Math.round(leadDays)));
  const reminderDate = addDays(metrics.nextSwapEstimatedDate, -safeLead);
  const startStamp = reminderDate.replace(/-/g, "");
  const endStamp = addDays(reminderDate, 1).replace(/-/g, "");
  const dtStamp =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meus Controles PWA//Lembrete//PT-BR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:meus-controles-agua-20l-${metrics.nextSwapEstimatedDate}@local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${startStamp}`,
    `DTEND;VALUE=DATE:${endStamp}`,
    "SUMMARY:Verificar garrafões de água 20L (previsão de troca)",
    `DESCRIPTION:Previsão estimada de troca do garrafão de água 20L em ${formatBrDate(metrics.nextSwapEstimatedDate)}.`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Verificar estoque de garrafões de água 20L",
    "TRIGGER:-PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
