"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from "react";
import {
  applyWaterJugRefill,
  applyWaterJugSwap,
  buildPrintableReportHtml,
  buildReminderIcs,
  buildReportCsv,
  buildWaterReminderIcs,
  computeConsumptionStats,
  computeFinancialMetrics,
  computeGasForecast,
  computeSavingsComparison,
  computeVendorComparison,
  computeWaterConsumptionMetrics,
  createDefaultWaterJugs,
  evaluateReminder,
  evaluateWaterJugExpiry,
  evaluateWaterReminder,
  filterEntriesByCategory,
  filterEntriesByPeriod,
  filterWaterEntriesByPeriod,
  filterWaterSwapsByPeriod,
  findRecommendedWaterVendor,
  getEntryCategory,
  getEntryQuantity,
  getTodayIso,
  getUnitPrice,
  getVendorSupplies,
  isValidIsoDate,
  normalizeVendorName,
  normalizeWaterJugs,
  normalizeWaterSwaps,
  parseCivilDate,
  summarizeWaterInventory,
  vendorSupportsCategory,
  type GasEntry,
  type GasVendor,
  type PeriodOption,
  type ReminderEvaluation,
  type ReminderSettings,
  type SupplyCategory,
  type VendorSupplies,
  type WaterConsumptionMetrics,
  type WaterInventorySummary,
  type WaterJug,
  type WaterJugStatus,
  type WaterPeriodOption,
  type WaterSwapEvent,
} from "@/lib/gas-metrics";
import {
  buildEnergyPrintableReportHtml,
  buildEnergyReminderIcs,
  buildEnergyReportCsv,
  DEFAULT_ENERGY_PROFILE,
  DEFAULT_ENERGY_REMINDER,
  estimateNextEnergyDueDate,
  evaluateEnergyReminder,
  normalizeEnergyProfile,
  type EnergyBill,
  type EnergyProfile,
  type EnergyReminderSettings,
} from "@/lib/energy-metrics";
import {
  buildCarPrintableReportHtml,
  buildCarReminderIcs,
  buildCarReportCsv,
  computeCurrentOdometer,
  DEFAULT_CAR_PROFILE,
  DEFAULT_CAR_REMINDER,
  evaluateCarMaintenanceReminders,
  normalizeCarProfile,
  type CarFuelEntry,
  type CarMaintenanceEntry,
  type CarProfile,
  type CarReminderSettings,
} from "@/lib/car-metrics";
import {
  buildConsolidatedExpenses,
  buildConsolidatedPrintableReportHtml,
  buildConsolidatedReportCsv,
} from "@/lib/overview-metrics";
import { db, type AppCategory, type Theme, type FixedItem, type FixedPayment, type CondoBill, type HealthBill } from "@/lib/storage";
import { FixedExpensesModule } from "@/components/fixed-expenses-module";
import { resolveSubscriptionMonthView } from "@/lib/subscription-metrics";
import { CondoExpensesModule } from "@/components/condo-expenses-module";
import { AppStatus } from "@/components/app-status";
import { Settings } from "@/components/settings-module";
import { HealthExpensesModule } from "@/components/health-expenses-module";
import { parseBackupText } from "@/lib/backup-validation";
import {
  BASE_PATH,
  brDate,
  brl,
  brMonth,
  download,
  formatPaymentDetail,
  formatPaymentLabel,
  iosConfirm,
  normalizeInstallments,
  printHtmlReport,
  shortBrDate,
} from "@/lib/format";
import {
  EnergyAdd,
  EnergyDashboard,
  EnergyHistory,
  EnergyProviderView,
} from "@/components/energy-module";
import {
  CarAdd,
  CarDashboard,
  CarHistory,
  CarPlacesView,
  type CarAddMode,
  type CarHistoryFilter,
} from "@/components/car-module";
import {
  OverviewDashboard,
  OverviewHistory,
  OverviewPlaces,
  OverviewQuickAdd,
  type OverviewAlert,
} from "@/components/overview-module";
import {
  Chips,
  CountUpValue,
  PaymentMethodField,
  useSlidingIndicator,
} from "@/components/ui-primitives";

type Entry = GasEntry;
type Vendor = GasVendor;

type Tab = "dashboard" | "add" | "history" | "vendors" | "settings";

const today = () => getTodayIso();

const civil = (s: string) => parseCivilDate(s);

const DEFAULT_REMINDER: ReminderSettings = { enabled: true, leadDays: 7 };
const DEFAULT_WATER_REMINDER: ReminderSettings = { enabled: true, leadDays: 2 };
function BrandIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="3" width="7.5" height="7.5" rx="2.2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2" />
      <path d="m14.5 17.5 2 2 4-4" />
    </svg>
  );
}

function CategoryIcon({
  category,
  size = 16,
}: {
  category: AppCategory;
  size?: number;
}) {
  const common = {
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (category === "overview") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.8" />
        <rect x="14" y="3" width="7" height="7" rx="1.8" />
        <rect x="3" y="14" width="7" height="7" rx="1.8" />
        <rect x="14" y="14" width="7" height="7" rx="1.8" />
      </svg>
    );
  }

  if (category === "water") {
    return (
      <svg {...common}>
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
      </svg>
    );
  }

  if (category === "energy") {
    return (
      <svg {...common}>
        <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
      </svg>
    );
  }

  if (category === "car") {
    return (
      <svg {...common}>
        <path d="M5 12 6.8 7.5A2 2 0 0 1 8.65 6.2h6.7a2 2 0 0 1 1.85 1.3L19 12" />
        <rect x="3" y="12" width="18" height="5.5" rx="2" />
        <circle cx="7.5" cy="17.5" r="1.5" />
        <circle cx="16.5" cy="17.5" r="1.5" />
      </svg>
    );
  }

  if (category === "subscriptions") return <svg {...common}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>;
  if (category === "condo") return <svg {...common}><path d="M3 21h18M5 21V6l7-3 7 3v15M9 9h1m4 0h1m-6 4h1m4 0h1m-5 8v-4h4v4" /></svg>;
  if (category === "health") return <svg {...common}><path d="M19.5 12.57 12 20l-7.5-7.43a5 5 0 1 1 7.5-6.57 5 5 0 1 1 7.5 6.57Z" /><path d="M12 8.5v5M9.5 11h5" /></svg>;

  return (
    <svg {...common}>
      <path d="M12 2c.5 3.5-2.5 5.5-2.5 8.5a2.5 2.5 0 0 0 5 0c0-1-.3-2-1-3 2.5 1.5 4.5 4.3 4.5 7.5a6 6 0 1 1-12 0c0-3.8 2.6-6.8 6-13Z" />
    </svg>
  );
}

function Icon({ name }: { name: Tab }) {
  const common = {
    viewBox: "0 0 24 24",
    width: 21,
    height: 21,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.85,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "nav-icon",
    "aria-hidden": true,
  };

  if (name === "dashboard") {
    return (
      <svg {...common}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
      </svg>
    );
  }
  if (name === "add") {
    return (
      <svg {...common}>
        <path d="M12 5v14M5 12h14" />
      </svg>
    );
  }
  if (name === "history") {
    return (
      <svg {...common}>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  if (name === "vendors") {
    return (
      <svg {...common}>
        <path d="M4 9.5 5.4 4h13.2L20 9.5" />
        <path d="M4 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 6 0 2.5 2.5 0 0 0 5 0" />
        <path d="M5.5 11.5V20h13v-8.5" />
        <path d="M9.5 20v-5h5v5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 .99-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51.99H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function Message({ text, error = false }: { text: string; error?: boolean }) {
  return text ? (
    <div className={`message ${error ? "error" : ""}`} role="status">
      {text}
    </div>
  ) : null;
}

const CATEGORY_ORDER: AppCategory[] = [
  "overview",
  "gas",
  "water",
  "energy",
  "car",
  "condo",
  "subscriptions",
  "health",
];

function ThemeSlider({
  value,
  onChange,
}: {
  value: Theme;
  onChange: (theme: Theme) => void;
}) {
  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const dark = value === "dark" || (value === "auto" && systemDark);
  return (
    <div className="theme-control">
      <button
        type="button"
        role="switch"
        aria-label="Alternar entre tema claro e escuro"
        aria-checked={dark}
        className={`theme-slider${dark ? " is-dark" : ""}`}
        onClick={() => onChange(dark ? "light" : "dark")}
      >
        <span className="theme-slider-thumb" aria-hidden="true" />
        <span className="theme-slider-label">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
          </svg>
          Claro
        </span>
        <span className="theme-slider-label">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M20.2 15.1A8.3 8.3 0 0 1 8.9 3.8a8.5 8.5 0 1 0 11.3 11.3Z" />
          </svg>
          Escuro
        </span>
      </button>
      <button
        type="button"
        className={`theme-auto${value === "auto" ? " active" : ""}`}
        aria-pressed={value === "auto"}
        onClick={() => onChange("auto")}
      >
        Sistema
      </button>
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [category, setCategory] = useState<AppCategory>("overview");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [energyBills, setEnergyBills] = useState<EnergyBill[]>([]);
  const [carFuels, setCarFuels] = useState<CarFuelEntry[]>([]);
  const [carMaintenances, setCarMaintenances] = useState<CarMaintenanceEntry[]>(
    [],
  );
  const [fixedItems, setFixedItems] = useState<FixedItem[]>([]);
  const [fixedPayments, setFixedPayments] = useState<FixedPayment[]>([]);
  const [condoBills, setCondoBills] = useState<CondoBill[]>([]);
  const [healthBills, setHealthBills] = useState<HealthBill[]>([]);
  const [theme, setTheme] = useState<Theme>("auto");
  const [reminder, setReminder] = useState<ReminderSettings>(DEFAULT_REMINDER);
  const [waterReminder, setWaterReminder] = useState<ReminderSettings>(
    DEFAULT_WATER_REMINDER,
  );
  const [energyReminder, setEnergyReminder] = useState<EnergyReminderSettings>(
    DEFAULT_ENERGY_REMINDER,
  );
  const [carReminder, setCarReminder] =
    useState<CarReminderSettings>(DEFAULT_CAR_REMINDER);
  const [energyProfile, setEnergyProfile] = useState<EnergyProfile>(
    DEFAULT_ENERGY_PROFILE,
  );
  const [carProfile, setCarProfile] = useState<CarProfile>(DEFAULT_CAR_PROFILE);
  const [carAddMode, setCarAddMode] = useState<CarAddMode>("fuel");
  const [carHistoryFilter, setCarHistoryFilter] =
    useState<CarHistoryFilter>("all");
  const [waterJugs, setWaterJugs] = useState<WaterJug[]>(() =>
    createDefaultWaterJugs(),
  );
  const [waterSwaps, setWaterSwaps] = useState<WaterSwapEvent[]>([]);
  const [preselectedRefillJugIds, setPreselectedRefillJugIds] = useState<
    string[]
  >([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const [categoryTransition, setCategoryTransition] = useState<{
    dir: -1 | 0 | 1;
    seq: number;
  }>({ dir: 0, seq: 0 });
  const importRef = useRef<HTMLInputElement>(null);
  const notifyTimerRef = useRef<number | null>(null);
  const categoryBarRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const pageDragRef = useRef<HTMLDivElement>(null);
  const suppressNextClickRef = useRef(false);
  const categoryTouchStart = useRef<{
    x: number;
    y: number;
    time: number;
    axis: null | "x" | "y";
    dx: number;
    ignored: boolean;
  } | null>(null);

  const refresh = async () => {
    const [eList, vList, ebList, cfList, cmList, fiList, fpList, cbList, hbList] = await Promise.all([
      db.all<Entry>("entries"),
      db.all<Vendor>("vendors"),
      db.all<EnergyBill>("energyBills"),
      db.all<CarFuelEntry>("carFuels"),
      db.all<CarMaintenanceEntry>("carMaintenances"),
      db.all<FixedItem>("fixedItems"),
      db.all<FixedPayment>("fixedPayments"),
      db.all<CondoBill>("condoBills"),
      db.all<HealthBill>("healthBills"),
    ]);
    setEntries(eList);
    setVendors(vList);
    setEnergyBills(ebList);
    setCarFuels(cfList);
    setCarMaintenances(cmList);
    setFixedItems(fiList);
    setFixedPayments(fpList);
    setCondoBills(cbList);
    setHealthBills(hbList);
  };

  useEffect(() => {
    (async () => {
      try {
        await refresh();
        const s = await db.all<{ key: string; value: unknown }>("settings");
        const savedTheme = s.find((x) => x.key === "theme")?.value;
        if (
          savedTheme === "auto" ||
          savedTheme === "light" ||
          savedTheme === "dark"
        ) {
          setTheme(savedTheme);
        }
        const savedCategory = s.find((x) => x.key === "category")?.value;
        if (
          savedCategory === "overview" ||
          savedCategory === "gas" ||
          savedCategory === "water" ||
          savedCategory === "energy" ||
          savedCategory === "car" ||
          savedCategory === "condo" ||
          savedCategory === "subscriptions" ||
          savedCategory === "health"
        ) {
          setCategory(savedCategory);
        } else if (savedCategory === "fixed") {
          setCategory("subscriptions");
        }
        const savedReminder = s.find((x) => x.key === "reminder")
          ?.value as Partial<ReminderSettings> | undefined;
        if (savedReminder && typeof savedReminder.enabled === "boolean") {
          setReminder({
            enabled: savedReminder.enabled,
            leadDays:
              typeof savedReminder.leadDays === "number" &&
              savedReminder.leadDays >= 1
                ? savedReminder.leadDays
                : DEFAULT_REMINDER.leadDays,
          });
        }
        const savedWaterReminder = s.find((x) => x.key === "waterReminder")
          ?.value as Partial<ReminderSettings> | undefined;
        if (
          savedWaterReminder &&
          typeof savedWaterReminder.enabled === "boolean"
        ) {
          setWaterReminder({
            enabled: savedWaterReminder.enabled,
            leadDays:
              typeof savedWaterReminder.leadDays === "number" &&
              savedWaterReminder.leadDays >= 1
                ? savedWaterReminder.leadDays
                : DEFAULT_WATER_REMINDER.leadDays,
          });
        }
        const savedEnergyReminder = s.find((x) => x.key === "energyReminder")
          ?.value as Partial<EnergyReminderSettings> | undefined;
        if (
          savedEnergyReminder &&
          typeof savedEnergyReminder.enabled === "boolean"
        ) {
          setEnergyReminder({
            enabled: savedEnergyReminder.enabled,
            leadDays:
              typeof savedEnergyReminder.leadDays === "number" &&
              savedEnergyReminder.leadDays >= 1
                ? savedEnergyReminder.leadDays
                : DEFAULT_ENERGY_REMINDER.leadDays,
          });
        }
        const savedCarReminder = s.find((x) => x.key === "carReminder")
          ?.value as Partial<CarReminderSettings> | undefined;
        if (savedCarReminder && typeof savedCarReminder.enabled === "boolean") {
          setCarReminder({
            enabled: savedCarReminder.enabled,
            leadDays:
              typeof savedCarReminder.leadDays === "number" &&
              savedCarReminder.leadDays >= 1
                ? savedCarReminder.leadDays
                : DEFAULT_CAR_REMINDER.leadDays,
            leadKm:
              typeof savedCarReminder.leadKm === "number" &&
              savedCarReminder.leadKm >= 100
                ? savedCarReminder.leadKm
                : DEFAULT_CAR_REMINDER.leadKm,
          });
        }
        const savedEnergyProfile = s.find(
          (x) => x.key === "energyProfile",
        )?.value;
        if (savedEnergyProfile !== undefined) {
          setEnergyProfile(normalizeEnergyProfile(savedEnergyProfile));
        }
        const savedCarProfile = s.find((x) => x.key === "carProfile")?.value;
        if (savedCarProfile !== undefined) {
          setCarProfile(normalizeCarProfile(savedCarProfile));
        }
        const savedWaterJugs = s.find((x) => x.key === "waterJugs")?.value;
        if (savedWaterJugs !== undefined) {
          setWaterJugs(normalizeWaterJugs(savedWaterJugs));
        }
        const savedWaterSwaps = s.find((x) => x.key === "waterSwaps")?.value;
        if (savedWaterSwaps !== undefined) {
          setWaterSwaps(normalizeWaterSwaps(savedWaterSwaps));
        }
      } catch {
        setMessage("Não foi possível abrir o armazenamento local.");
        setError(true);
      } finally {
        setReady(true);
      }
    })();

  }, []);

  const gasEntries = useMemo(
    () => filterEntriesByCategory(entries, "gas"),
    [entries],
  );
  const waterEntries = useMemo(
    () => filterEntriesByCategory(entries, "water"),
    [entries],
  );
  const supplyCategory: SupplyCategory = category === "water" ? "water" : "gas";
  const activeEntries = supplyCategory === "water" ? waterEntries : gasEntries;
  const activeReminder =
    supplyCategory === "water" ? waterReminder : reminder;

  const gasForecast = useMemo(
    () => computeGasForecast(gasEntries, today()),
    [gasEntries],
  );
  const gasReminderEval = useMemo(
    () => evaluateReminder(gasForecast, reminder, "gas"),
    [gasForecast, reminder],
  );
  const gasReminderAlert = gasReminderEval.active;

  const waterInventory = useMemo(
    () => summarizeWaterInventory(waterJugs),
    [waterJugs],
  );

  const waterMetrics = useMemo(
    () =>
      computeWaterConsumptionMetrics(
        waterJugs,
        waterSwaps,
        waterEntries,
        today(),
      ),
    [waterJugs, waterSwaps, waterEntries],
  );

  const waterReminderEval = useMemo(
    () => evaluateWaterReminder(waterInventory, waterMetrics, waterReminder),
    [waterInventory, waterMetrics, waterReminder],
  );

  const waterReminderAlert = waterReminderEval.active;

  const energyReminderEval = useMemo(
    () =>
      evaluateEnergyReminder(energyBills, energyProfile, energyReminder, today()),
    [energyBills, energyProfile, energyReminder],
  );
  const energyReminderAlert = energyReminderEval.active;

  const carOdometer = useMemo(
    () => computeCurrentOdometer(carFuels, carMaintenances),
    [carFuels, carMaintenances],
  );
  const carReminderSummary = useMemo(
    () =>
      evaluateCarMaintenanceReminders(
        carMaintenances,
        carOdometer,
        carReminder,
        today(),
      ),
    [carMaintenances, carOdometer, carReminder],
  );
  const carReminderAlert = carReminderSummary.active;

  const consolidatedExpenses = useMemo(
    () =>
      buildConsolidatedExpenses({
        gasEntries,
        waterEntries,
        energyBills,
        carFuels,
        carMaintenances,
        fixedItems,
        fixedPayments,
        condoBills,
        healthBills,
      }),
    [gasEntries, waterEntries, energyBills, carFuels, carMaintenances, fixedItems, fixedPayments, condoBills, healthBills],
  );

  const overviewAlerts = useMemo<OverviewAlert[]>(() => {
    const list: OverviewAlert[] = [];
    if (gasReminderEval.active && gasReminderEval.level !== "none") {
      list.push({
        id: "alert-gas",
        category: "gas",
        level: gasReminderEval.level,
        badge: "Gás",
        title: gasReminderEval.title,
        detail: gasReminderEval.detail,
      });
    }
    if (waterReminderEval.active && waterReminderEval.level !== "none") {
      list.push({
        id: "alert-water",
        category: "water",
        level: waterReminderEval.level,
        badge: "Água 20L",
        title: waterReminderEval.title,
        detail: waterReminderEval.detail,
      });
    }
    if (energyReminderEval.active && energyReminderEval.level !== "none") {
      list.push({
        id: "alert-energy",
        category: "energy",
        level: energyReminderEval.level,
        badge: "Energia",
        title: energyReminderEval.title,
        detail: energyReminderEval.detail,
      });
    }
    if (carReminderSummary.active && carReminderSummary.level !== "none") {
      list.push({
        id: "alert-car",
        category: "car",
        level: carReminderSummary.level,
        badge: "Carro",
        title: carReminderSummary.title,
        detail: carReminderSummary.detail,
      });
    }
    const todayStr = today();
    const curMonth = todayStr.slice(0, 7);
    const activeSubs = fixedItems.filter(
      (item) => item.active && item.category === "subscription",
    );
    const subViews = activeSubs.map((item) =>
      resolveSubscriptionMonthView(item, fixedPayments, curMonth, todayStr),
    );
    const overdueSubs = subViews.filter((v) => v.overdue);
    if (overdueSubs.length > 0) {
      const overdueSum = overdueSubs.reduce((sum, v) => sum + v.amount, 0);
      list.push({
        id: "alert-subscriptions",
        category: "subscriptions",
        level: "overdue",
        badge: "Assinaturas",
        title:
          overdueSubs.length === 1
            ? `${overdueSubs[0].item.name} vencida`
            : `${overdueSubs.length} assinaturas vencidas`,
        detail: `${brl(overdueSum)} em aberto neste mês (${overdueSubs
          .slice(0, 3)
          .map((v) => v.item.name)
          .join(", ")}${overdueSubs.length > 3 ? "…" : ""}).`,
      });
    }
    return list;
  }, [
    gasReminderEval,
    waterReminderEval,
    energyReminderEval,
    carReminderSummary,
    fixedItems,
    fixedPayments,
  ]);

  useEffect(() => {
    if (!ready) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const sendOnce = (key: string, title: string, body: string) => {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      try {
        new Notification(title, {
          body,
          icon: `${BASE_PATH}/icons/icon-192.png`,
        });
      } catch {
        // Alguns ambientes PWA bloqueiam new Notification() fora de SW; o aviso no app continua ativo.
      }
    };

    if (reminder.enabled && gasReminderEval.active && gasForecast.nextEstimatedDate) {
      sendOnce(
        `gas_notif_${today()}_${gasForecast.nextEstimatedDate}`,
        gasReminderEval.title,
        gasReminderEval.detail,
      );
    }

    if (waterReminder.enabled && waterReminderEval.active) {
      sendOnce(
        `water_notif_${today()}_${waterReminderEval.reminderDate ?? waterInventory.emptyReserves.length}`,
        waterReminderEval.title,
        waterReminderEval.detail,
      );
    }

    if (energyReminder.enabled && energyReminderEval.active) {
      sendOnce(
        `energy_notif_${today()}_${energyReminderEval.targetDueDate ?? "due"}`,
        energyReminderEval.title,
        energyReminderEval.detail,
      );
    }

    if (carReminder.enabled && carReminderSummary.active) {
      sendOnce(
        `car_notif_${today()}_${carReminderSummary.alerts.length}`,
        carReminderSummary.title,
        carReminderSummary.detail,
      );
    }
  }, [
    ready,
    gasForecast.nextEstimatedDate,
    gasReminderEval,
    reminder.enabled,
    waterReminder.enabled,
    waterReminderEval,
    waterInventory.emptyReserves.length,
    energyReminder.enabled,
    energyReminderEval,
    carReminder.enabled,
    carReminderSummary,
  ]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const syncThemeColor = () => {
      const isLight = theme === "light" || (theme === "auto" && media.matches);
      document.documentElement.dataset.theme = isLight ? "light" : "dark";
      document.documentElement.dataset.category = category;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute("content", isLight ? "#F4F4F4" : "#161616");
      }
    };
    syncThemeColor();
    media.addEventListener("change", syncThemeColor);
    return () => media.removeEventListener("change", syncThemeColor);
  }, [theme, category]);

  const notify = (text: string, isError = false) => {
    setMessage(text);
    setError(isError);
    if (!isError) navigator.vibrate?.(10);
    if (notifyTimerRef.current !== null) {
      window.clearTimeout(notifyTimerRef.current);
    }
    notifyTimerRef.current = window.setTimeout(
      () => {
        setMessage("");
        notifyTimerRef.current = null;
      },
      isError ? 4500 : 2200,
    );
  };

  const selectCategory = async (
    next: AppCategory,
    explicitDir?: -1 | 1,
  ) => {
    if (next !== category) {
      const fromIdx = CATEGORY_ORDER.indexOf(category);
      const toIdx = CATEGORY_ORDER.indexOf(next);
      const dir: -1 | 1 = explicitDir ?? (toIdx >= fromIdx ? 1 : -1);
      setCategoryTransition((prev) => ({ dir, seq: prev.seq + 1 }));
    }
    setCategory(next);
    if ((next === "condo" || next === "subscriptions" || next === "health") && tab === "vendors") {
      setTab("dashboard");
    }
    try {
      await db.put("settings", { key: "category", value: next });
    } catch {
      // Ignora erro ao persistir aba ativa.
    }
  };

  const resetDragLayer = (animate: boolean) => {
    const el = pageDragRef.current;
    if (!el) return;
    if (animate && el.style.transform) {
      el.style.transition =
        "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease";
      el.style.transform = "translate3d(0, 0, 0)";
      el.style.opacity = "1";
      window.setTimeout(() => {
        if (pageDragRef.current && !categoryTouchStart.current) {
          pageDragRef.current.style.transition = "";
          pageDragRef.current.style.transform = "";
          pageDragRef.current.style.opacity = "";
        }
      }, 340);
    } else {
      el.style.transition = "";
      el.style.transform = "";
      el.style.opacity = "";
    }
  };

  const onCategoryTouchStart = (event: ReactTouchEvent<HTMLElement>) => {
    if (event.touches.length !== 1) {
      categoryTouchStart.current = null;
      resetDragLayer(true);
      return;
    }
    const target = event.target as HTMLElement;
    const scroller = target.closest<HTMLElement>(
      ".category-bar, .filter-strip",
    );
    const insideHorizontalScroller = Boolean(
      scroller && scroller.scrollWidth > scroller.clientWidth + 4,
    );
    const isFocusedInput =
      document.activeElement === target &&
      Boolean(target.closest("input, textarea, select"));
    const ignored =
      insideHorizontalScroller ||
      isFocusedInput ||
      Boolean(
        target.closest(
          ".modal, nav, input[type='range'], textarea, [role='slider']",
        ),
      );
    const touch = event.touches[0];
    categoryTouchStart.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      axis: null,
      dx: 0,
      ignored,
    };
  };

  const onCategoryTouchMove = (event: ReactTouchEvent<HTMLElement>) => {
    const state = categoryTouchStart.current;
    if (!state || state.ignored || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - state.x;
    const dy = touch.clientY - state.y;

    if (state.axis === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.axis = "x";
      } else {
        state.axis = "y";
        return;
      }
    }
    if (state.axis !== "x") return;

    state.dx = dx;
    suppressNextClickRef.current = true;

    const el = pageDragRef.current;
    if (el && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const damped = Math.sign(dx) * Math.min(115, Math.abs(dx) * 0.58);
      const opacity = 1 - Math.min(0.18, Math.abs(damped) / 480);
      el.style.transition = "none";
      el.style.transform = `translate3d(${damped.toFixed(1)}px, 0, 0)`;
      el.style.opacity = opacity.toFixed(3);
    }
  };

  const onCategoryTouchEnd = (event: ReactTouchEvent<HTMLElement>) => {
    const state = categoryTouchStart.current;
    categoryTouchStart.current = null;
    if (!state || state.ignored || event.changedTouches.length !== 1) {
      resetDragLayer(true);
      return;
    }

    const touch = event.changedTouches[0];
    const dx = touch.clientX - state.x;
    const dy = touch.clientY - state.y;
    const elapsed = Math.max(1, Date.now() - state.time);
    const velocity = Math.abs(dx) / elapsed;
    const isHorizontal =
      state.axis === "x" ||
      (state.axis === null &&
        Math.abs(dx) >= 48 &&
        Math.abs(dx) > Math.abs(dy) * 1.25);

    if (
      isHorizontal &&
      (Math.abs(dx) >= 52 || (Math.abs(dx) >= 28 && velocity >= 0.35))
    ) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 260);
      const direction: -1 | 1 = dx < 0 ? 1 : -1;
      const index = CATEGORY_ORDER.indexOf(category);
      const next =
        CATEGORY_ORDER[
          (index + direction + CATEGORY_ORDER.length) % CATEGORY_ORDER.length
        ];
      resetDragLayer(false);
      event.stopPropagation();
      void selectCategory(next, direction);
      return;
    }

    if (state.axis === "x") {
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 180);
    }
    resetDragLayer(true);
  };

  const onCategoryTouchCancel = () => {
    categoryTouchStart.current = null;
    suppressNextClickRef.current = false;
    resetDragLayer(true);
  };

  const saveTheme = async (t: Theme) => {
    setTheme(t);
    await db.put("settings", { key: "theme", value: t });
  };

  const saveReminder = async (next: ReminderSettings) => {
    if (category === "water") {
      setWaterReminder(next);
      await db.put("settings", { key: "waterReminder", value: next });
    } else if (category === "energy") {
      setEnergyReminder(next);
      await db.put("settings", { key: "energyReminder", value: next });
    } else {
      setReminder(next);
      await db.put("settings", { key: "reminder", value: next });
    }
  };

  const saveEnergyProfile = async (next: EnergyProfile) => {
    setEnergyProfile(next);
    await db.put("settings", { key: "energyProfile", value: next });
  };

  const saveCarProfile = async (next: CarProfile) => {
    setCarProfile(next);
    await db.put("settings", { key: "carProfile", value: next });
  };

  const toggleEnergyBillPaid = async (bill: EnergyBill) => {
    const nextPaid = !bill.paid;
    await db.put("energyBills", {
      ...bill,
      paid: nextPaid,
      paidDate: nextPaid ? today() : undefined,
    });
    await refresh();
    notify(
      nextPaid
        ? `Fatura ${brMonth(bill.month)} marcada como paga.`
        : `Fatura ${brMonth(bill.month)} marcada como em aberto.`,
    );
  };

  const exportReportCsv = (period: PeriodOption) => {
    const slug = period.toLowerCase().replace(/\s+/g, "-");
    if (
      category === "overview" ||
      category === "condo" ||
      category === "subscriptions" ||
      category === "health"
    ) {
      const csv = buildConsolidatedReportCsv(
        consolidatedExpenses,
        period,
        today(),
      );
      download(
        `relatorio_consolidado_${slug}_${today()}.csv`,
        csv,
        "text/csv;charset=utf-8",
      );
      return notify("Planilha Excel (.csv) exportada.");
    }
    if (category === "energy") {
      const csv = buildEnergyReportCsv(energyBills, period, today());
      download(
        `relatorio_energia_${slug}_${today()}.csv`,
        csv,
        "text/csv;charset=utf-8",
      );
      return notify("Planilha Excel (.csv) exportada.");
    }
    if (category === "car") {
      const csv = buildCarReportCsv(
        carFuels,
        carMaintenances,
        period,
        carProfile,
        today(),
      );
      download(
        `relatorio_automovel_${slug}_${today()}.csv`,
        csv,
        "text/csv;charset=utf-8",
      );
      return notify("Planilha Excel (.csv) exportada.");
    }
    const csv = buildReportCsv(
      activeEntries,
      vendors,
      period,
      today(),
      supplyCategory,
    );
    const prefix =
      supplyCategory === "water" ? "relatorio_agua_20l" : "relatorio_controle_gas";
    download(
      `${prefix}_${slug}_${today()}.csv`,
      csv,
      "text/csv;charset=utf-8",
    );
    notify("Planilha Excel (.csv) exportada.");
  };

  const exportReportPdf = (period: PeriodOption) => {
    if (
      category === "overview" ||
      category === "condo" ||
      category === "subscriptions" ||
      category === "health"
    ) {
      const html = buildConsolidatedPrintableReportHtml(
        consolidatedExpenses,
        period,
        today(),
      );
      printHtmlReport(html);
      return notify("Abrindo relatório para salvar em PDF.");
    }
    if (category === "energy") {
      const html = buildEnergyPrintableReportHtml(energyBills, period, today());
      printHtmlReport(html);
      return notify("Abrindo relatório para salvar em PDF.");
    }
    if (category === "car") {
      const html = buildCarPrintableReportHtml(
        carFuels,
        carMaintenances,
        period,
        carProfile,
        today(),
      );
      printHtmlReport(html);
      return notify("Abrindo relatório para salvar em PDF.");
    }
    const html = buildPrintableReportHtml(
      activeEntries,
      vendors,
      period,
      today(),
      supplyCategory,
    );
    printHtmlReport(html);
    notify("Abrindo relatório para salvar em PDF.");
  };

  const saveWaterJugs = async (next: WaterJug[]) => {
    setWaterJugs(next);
    await db.put("settings", { key: "waterJugs", value: next });
  };

  const saveWaterSwaps = async (next: WaterSwapEvent[]) => {
    setWaterSwaps(next);
    await db.put("settings", { key: "waterSwaps", value: next });
  };

  const saveWaterState = async (
    nextJugs: WaterJug[],
    nextSwaps: WaterSwapEvent[],
  ) => {
    setWaterJugs(nextJugs);
    setWaterSwaps(nextSwaps);
    await db.put("settings", { key: "waterJugs", value: nextJugs });
    await db.put("settings", { key: "waterSwaps", value: nextSwaps });
  };

  const handleRefillEmptyJugs = async (jugIds: string[]) => {
    if (jugIds.length === 0) return;
    const nextJugs = applyWaterJugRefill(waterJugs, jugIds);
    await saveWaterJugs(nextJugs);
  };

  const handleResetAllState = () => {
    setWaterJugs(createDefaultWaterJugs());
    setWaterSwaps([]);
    setEnergyProfile({ ...DEFAULT_ENERGY_PROFILE });
    setCarProfile({ ...DEFAULT_CAR_PROFILE });
    setEnergyReminder({ ...DEFAULT_ENERGY_REMINDER });
    setCarReminder({ ...DEFAULT_CAR_REMINDER });
  };

  const openRefillPurchase = (jugIds: string[]) => {
    setPreselectedRefillJugIds(jugIds);
    setTab("add");
  };

  const openQuickAdd = (
    targetCat: Exclude<AppCategory, "overview">,
    mode?: CarAddMode,
  ) => {
    if (targetCat === "car" && mode) {
      setCarAddMode(mode);
    }
    selectCategory(targetCat);
    setTab("add");
  };

  const openCarAdd = (mode: CarAddMode) => {
    setCarAddMode(mode);
    setTab("add");
  };

  const openCarHistory = (filter: CarHistoryFilter) => {
    setCarHistoryFilter(filter);
    setTab("history");
  };

  const openModuleVendors = (targetCat: Exclude<AppCategory, "overview">) => {
    selectCategory(targetCat);
    setTab("vendors");
  };

  const downloadCalendarReminder = () => {
    if (category === "energy") {
      const ics = buildEnergyReminderIcs(
        energyBills,
        energyProfile,
        energyReminder.leadDays,
        today(),
      );
      if (!ics) {
        return notify(
          "Configure o vencimento ou registre uma conta para gerar o lembrete.",
          true,
        );
      }
      const nextDue =
        estimateNextEnergyDueDate(energyBills, energyProfile, today()) ??
        today();
      download(
        `lembrete_energia_${nextDue}.ics`,
        ics,
        "text/calendar;charset=utf-8",
      );
      return notify("Lembrete (.ics) pronto para adicionar ao calendário.");
    }

    if (category === "car") {
      const ics = buildCarReminderIcs(
        carMaintenances,
        carReminder.leadDays,
        today(),
      );
      if (!ics) {
        return notify(
          "Cadastre uma manutenção com próxima data prevista para gerar o lembrete.",
          true,
        );
      }
      download(
        `lembrete_carro_${carReminderSummary.nextAlertDate ?? today()}.ics`,
        ics,
        "text/calendar;charset=utf-8",
      );
      return notify("Lembrete (.ics) pronto para adicionar ao calendário.");
    }

    if (category === "water") {
      const ics = buildWaterReminderIcs(waterMetrics, waterReminder.leadDays);
      if (ics && waterMetrics.nextSwapEstimatedDate) {
        download(
          `lembrete_agua_20l_${waterMetrics.nextSwapEstimatedDate}.ics`,
          ics,
          "text/calendar;charset=utf-8",
        );
        return notify("Lembrete (.ics) pronto para adicionar ao calendário.");
      }
      const fallbackForecast = computeGasForecast(waterEntries, today());
      const fallbackIcs = buildReminderIcs(
        fallbackForecast,
        waterReminder.leadDays,
        "water",
      );
      if (!fallbackIcs) {
        return notify(
          "Registre trocas ou compras em pelo menos 2 datas para gerar um lembrete.",
          true,
        );
      }
      download(
        `lembrete_agua_20l_${fallbackForecast.nextEstimatedDate}.ics`,
        fallbackIcs,
        "text/calendar;charset=utf-8",
      );
      return notify("Lembrete (.ics) pronto para adicionar ao calendário.");
    }

    const forecast = computeGasForecast(gasEntries, today());
    const ics = buildReminderIcs(forecast, reminder.leadDays, "gas");
    if (!ics) {
      return notify(
        "Registre compras em pelo menos 2 datas para gerar um lembrete.",
        true,
      );
    }
    download(
      `lembrete_gas_${forecast.nextEstimatedDate}.ics`,
      ics,
      "text/calendar;charset=utf-8",
    );
    notify("Lembrete (.ics) pronto para adicionar ao calendário.");
  };

  const exportJson = () =>
    download(
      `meus_controles_backup_${today()}.json`,
      JSON.stringify(
        {
          format: "meus-controles-backup",
          version: 6,
          exportedAt: new Date().toISOString(),
          entries,
          vendors,
          energyBills,
          carFuels,
          carMaintenances,
          fixedItems,
          fixedPayments,
          condoBills,
          healthBills,
          settings: {
            theme,
            reminder,
            waterReminder,
            waterJugs,
            waterSwaps,
            energyReminder,
            energyProfile,
            carReminder,
            carProfile,
          },
        },
        null,
        2,
      ),
      "application/json",
    );

  const readFileText = async (file: File): Promise<string> => {
    if (typeof file.text === "function") {
      try {
        return await file.text();
      } catch {
        // Fallback para FileReader em navegadores móveis/WebViews restritivos.
      }
    }
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => reject(new Error("Não foi possível ler o arquivo no aparelho."));
      reader.readAsText(file, "utf-8");
    });
  };

  const importJson = async (file: File) => {
    try {
      const rawText = await readFileText(file);
      const data = parseBackupText(rawText);

      const importedEnergy = (data.energyBills ?? []) as unknown as EnergyBill[];
      const importedFuels = (data.carFuels ?? []) as unknown as CarFuelEntry[];
      const importedMaint = (data.carMaintenances ?? []) as unknown as CarMaintenanceEntry[];
      const importedFixedItems = (data.fixedItems ?? []) as unknown as FixedItem[];
      const importedFixedPayments = (data.fixedPayments ?? []) as unknown as FixedPayment[];
      const importedCondoBills = (data.condoBills ?? []) as unknown as CondoBill[];
      const importedHealthBills = (data.healthBills ?? []) as unknown as HealthBill[];

      const extraSummary =
        importedEnergy.length + importedFuels.length + importedMaint.length > 0
          ? `, ${importedEnergy.length} contas de energia, ${importedFuels.length} abastecimentos e ${importedMaint.length} manutenções`
          : "";

      const confirmed = await iosConfirm(
        `Restaurar ${data.entries.length} compras, ${data.vendors.length} fornecedores${extraSummary}? Serão restaurados também ${importedFixedItems.length} itens recorrentes, ${importedFixedPayments.length} pagamentos, ${importedCondoBills.length} cobranças de condomínio e ${importedHealthBills.length} registros de saúde. Todos os dados atuais serão substituídos.`,
        true,
      );
      if (!confirmed) return;

      const restoredJugs = data.settings?.waterJugs
        ? normalizeWaterJugs(data.settings.waterJugs)
        : createDefaultWaterJugs();
      const restoredSwaps = data.settings?.waterSwaps
        ? normalizeWaterSwaps(data.settings.waterSwaps)
        : [];
      const restoredEnergyProfile = normalizeEnergyProfile(
        data.settings?.energyProfile,
      );
      const restoredCarProfile = normalizeCarProfile(data.settings?.carProfile);
      const restoredEnergyReminder: EnergyReminderSettings =
        data.settings?.energyReminder &&
        typeof data.settings.energyReminder.enabled === "boolean"
          ? {
              enabled: data.settings.energyReminder.enabled,
              leadDays:
                typeof data.settings.energyReminder.leadDays === "number"
                  ? data.settings.energyReminder.leadDays
                  : DEFAULT_ENERGY_REMINDER.leadDays,
            }
          : { ...DEFAULT_ENERGY_REMINDER };
      const restoredCarReminder: CarReminderSettings =
        data.settings?.carReminder &&
        typeof data.settings.carReminder.enabled === "boolean"
          ? {
              enabled: data.settings.carReminder.enabled,
              leadDays:
                typeof data.settings.carReminder.leadDays === "number"
                  ? data.settings.carReminder.leadDays
                  : DEFAULT_CAR_REMINDER.leadDays,
              leadKm:
                typeof data.settings.carReminder.leadKm === "number"
                  ? data.settings.carReminder.leadKm
                  : DEFAULT_CAR_REMINDER.leadKm,
            }
          : { ...DEFAULT_CAR_REMINDER };

      await db.replace(
        data.entries as unknown as Entry[],
        data.vendors as unknown as Vendor[],
        {
          ...data.settings,
          waterJugs: restoredJugs,
          waterSwaps: restoredSwaps,
          energyProfile: restoredEnergyProfile,
          carProfile: restoredCarProfile,
          energyReminder: restoredEnergyReminder,
          carReminder: restoredCarReminder,
        },
        {
          energyBills: importedEnergy,
          carFuels: importedFuels,
          carMaintenances: importedMaint,
          fixedItems: importedFixedItems,
          fixedPayments: importedFixedPayments,
          condoBills: importedCondoBills,
          healthBills: importedHealthBills,
        },
      );
      if (
        data.settings?.theme === "auto" ||
        data.settings?.theme === "light" ||
        data.settings?.theme === "dark"
      ) {
        setTheme(data.settings.theme);
      }
      if (
        data.settings?.reminder &&
        typeof data.settings.reminder.enabled === "boolean"
      ) {
        setReminder({
          enabled: data.settings.reminder.enabled,
          leadDays:
            typeof data.settings.reminder.leadDays === "number"
              ? data.settings.reminder.leadDays
              : DEFAULT_REMINDER.leadDays,
        });
      }
      if (
        data.settings?.waterReminder &&
        typeof data.settings.waterReminder.enabled === "boolean"
      ) {
        setWaterReminder({
          enabled: data.settings.waterReminder.enabled,
          leadDays:
            typeof data.settings.waterReminder.leadDays === "number"
              ? data.settings.waterReminder.leadDays
              : DEFAULT_WATER_REMINDER.leadDays,
        });
      }
      setWaterJugs(restoredJugs);
      setWaterSwaps(restoredSwaps);
      setEnergyProfile(restoredEnergyProfile);
      setCarProfile(restoredCarProfile);
      setEnergyReminder(restoredEnergyReminder);
      setCarReminder(restoredCarReminder);
      await refresh();
      notify("Backup restaurado com sucesso.");
    } catch (err) {
      const detail =
        err instanceof Error && err.message
          ? err.message
          : "Arquivo de backup inválido ou incompatível.";
      notify(detail, true);
    }
  };

  const visibleTabs: Tab[] =
    category === "condo" || category === "subscriptions" || category === "health"
      ? ["dashboard", "add", "history", "settings"]
      : ["dashboard", "add", "history", "vendors", "settings"];

  const categoryIndicator = useSlidingIndicator(
    categoryBarRef,
    ".category-pill.active",
    `${ready}|${category}`,
    true,
  );
  const navIndicator = useSlidingIndicator(
    navRef,
    "button.selected",
    `${ready}|${tab}|${visibleTabs.length}`,
    false,
  );

  if (!ready) {
    return <main className="loading">Abrindo Meus Controles…</main>;
  }

  const navLabels: Record<Tab, { full: string; short: string }> = {
    dashboard: { full: "Início", short: "Início" },
    add: { full: "Registrar compra", short: "Registrar" },
    history: { full: "Histórico", short: "Histórico" },
    vendors: { full: "Fornecedores", short: "Locais" },
    settings: { full: "Ajustes", short: "Ajustes" },
  };

  const tabAriaLabel = (t: Tab): string => {
    if (category === "subscriptions" && t === "add") return "Cadastrar assinatura";
    if (category === "subscriptions" && t === "history") return "Pagamentos de assinaturas";
    if (category === "condo" && t === "add") return "Cadastrar cobrança do condomínio";
    if (category === "condo" && t === "history") return "Histórico do condomínio";
    if (category === "health" && t === "add") return "Registrar despesa de saúde";
    if (category === "health" && t === "history") return "Histórico de saúde";
    if (category === "energy" && t === "vendors") return "Concessionária e Metas";
    if (category === "car" && t === "vendors") return "Veículo, Postos e Oficinas";
    if (category === "overview" && t === "vendors") return "Contatos e Locais";
    if (category === "energy" && t === "add") return "Registrar conta de energia";
    if (category === "car" && t === "add") return "Registrar no automóvel";
    if (category === "overview" && t === "add") return "Novo registro";
    return navLabels[t].full;
  };

  const headerSubtitle: Record<AppCategory, string> = {
    overview: "Casa & Carro · Visão consolidada",
    gas: "Gás · Controle do botijão",
    water: "Água 20L · Controle de garrafões",
    energy: "Energia · Contas e consumo kWh",
    car: `${carProfile.name || "Automóvel"} · Combustível e manutenções`,
    condo: "Condomínio · Composição mensal da cobrança",
    subscriptions: "Assinaturas · Despesas recorrentes",
    health: "Saúde · Planos e despesas médicas",
  };

  return (
    <div
      className="app-shell"
      data-category={category}
      onTouchStartCapture={onCategoryTouchStart}
      onTouchMoveCapture={onCategoryTouchMove}
      onTouchEndCapture={onCategoryTouchEnd}
      onTouchCancelCapture={onCategoryTouchCancel}
      onClickCapture={(event) => {
        if (suppressNextClickRef.current) {
          suppressNextClickRef.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <header>
        <div className="brand">
          <span className="flame">
            <BrandIcon size={18} />
          </span>
          <div>
            <strong>Meus Controles</strong>
            <small>{headerSubtitle[category]}</small>
          </div>
        </div>
        <span className="local-pill">● Dados neste aparelho</span>
      </header>

      <AppStatus />

      <main className="content">
        <div
          ref={categoryBarRef}
          className={
            categoryIndicator.ready
              ? "category-bar has-indicator"
              : "category-bar"
          }
          role="tablist"
          aria-label="Selecionar controle"
        >
          {categoryIndicator.ready && (
            <span
              className="category-pill-indicator"
              aria-hidden="true"
              style={{
                width: `${categoryIndicator.width}px`,
                transform: `translateX(${categoryIndicator.left}px)`,
              }}
            />
          )}
          <button
            type="button"
            role="tab"
            aria-selected={category === "overview"}
            className={
              category === "overview"
                ? "category-pill category-pill-overview active"
                : "category-pill category-pill-overview"
            }
            onClick={() => selectCategory("overview")}
          >
            <CategoryIcon category="overview" size={16} />
            <span>Geral</span>
            {overviewAlerts.length > 0 && category !== "overview" && (
              <i className="category-alert-dot" aria-label="Alertas ativos" />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "gas"}
            className={
              category === "gas"
                ? "category-pill category-pill-gas active"
                : "category-pill category-pill-gas"
            }
            onClick={() => selectCategory("gas")}
          >
            <CategoryIcon category="gas" size={16} />
            <span>Gás</span>
            {gasReminderAlert && category !== "gas" && (
              <i className="category-alert-dot" aria-label="Lembrete ativo" />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "water"}
            className={
              category === "water"
                ? "category-pill category-pill-water active"
                : "category-pill category-pill-water"
            }
            onClick={() => selectCategory("water")}
          >
            <CategoryIcon category="water" size={16} />
            <span>Água</span>
            {waterReminderAlert && category !== "water" && (
              <i className="category-alert-dot" aria-label="Lembrete ativo" />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "energy"}
            className={
              category === "energy"
                ? "category-pill category-pill-energy active"
                : "category-pill category-pill-energy"
            }
            onClick={() => selectCategory("energy")}
          >
            <CategoryIcon category="energy" size={16} />
            <span>Energia</span>
            {energyReminderAlert && category !== "energy" && (
              <i className="category-alert-dot" aria-label="Lembrete ativo" />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "car"}
            className={
              category === "car"
                ? "category-pill category-pill-car active"
                : "category-pill category-pill-car"
            }
            onClick={() => selectCategory("car")}
          >
            <CategoryIcon category="car" size={16} />
            <span>Carro</span>
            {carReminderAlert && category !== "car" && (
              <i className="category-alert-dot" aria-label="Lembrete ativo" />
            )}
          </button>
          <button type="button" role="tab" aria-selected={category === "condo"} className={category === "condo" ? "category-pill category-pill-condo active" : "category-pill category-pill-condo"} onClick={() => selectCategory("condo")}>
            <CategoryIcon category="condo" size={16} /><span>Condomínio</span>
          </button>
          <button type="button" role="tab" aria-selected={category === "subscriptions"} className={category === "subscriptions" ? "category-pill category-pill-subscriptions active" : "category-pill category-pill-subscriptions"} onClick={() => selectCategory("subscriptions")}>
            <CategoryIcon category="subscriptions" size={16} /><span>Assinaturas</span>
          </button>
          <button type="button" role="tab" aria-selected={category === "health"} className={category === "health" ? "category-pill category-pill-health active" : "category-pill category-pill-health"} onClick={() => selectCategory("health")}>
            <CategoryIcon category="health" size={16} /><span>Saúde</span>
          </button>
        </div>
        <p className="mobile-swipe-hint" aria-hidden="true">
          Deslize para os lados para mudar de categoria
        </p>

        <Message text={message} error={error} />
        <div className="category-viewport">
          <div ref={pageDragRef} className="category-drag-layer">
            <div
              key={`${category}-${categoryTransition.seq}`}
              className={
                categoryTransition.dir === 1
                  ? "category-page category-slide-from-right"
                  : categoryTransition.dir === -1
                    ? "category-page category-slide-from-left"
                    : "category-page"
              }
            >
        {tab === "dashboard" &&
          (category === "condo" ? (
            <CondoExpensesModule tab={tab} bills={condoBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "subscriptions" ? (
            <FixedExpensesModule tab={tab} items={fixedItems} payments={fixedPayments} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "health" ? (
            <HealthExpensesModule tab={tab} bills={healthBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "overview" ? (
            <OverviewDashboard
              expenses={consolidatedExpenses}
              alerts={overviewAlerts}
              onSelectCategory={selectCategory}
              onQuickAdd={openQuickAdd}
            />
          ) : category === "energy" ? (
            <EnergyDashboard
              bills={energyBills}
              profile={energyProfile}
              reminder={energyReminder}
              onTogglePaid={toggleEnergyBillPaid}
              onNavigate={setTab}
              onDownloadCalendar={downloadCalendarReminder}
            />
          ) : category === "car" ? (
            <CarDashboard
              fuels={carFuels}
              maintenances={carMaintenances}
              profile={carProfile}
              reminder={carReminder}
              onStartAdd={openCarAdd}
              onOpenHistory={openCarHistory}
              onDownloadCalendar={downloadCalendarReminder}
            />
          ) : category === "water" ? (
            <WaterDashboard
              jugs={waterJugs}
              swaps={waterSwaps}
              entries={waterEntries}
              vendors={vendors}
              inventory={waterInventory}
              metrics={waterMetrics}
              reminderEval={waterReminderEval}
              onSaveWaterState={saveWaterState}
              onSaveJugs={saveWaterJugs}
              onSaveSwaps={saveWaterSwaps}
              onStartRefillPurchase={openRefillPurchase}
              onNavigate={setTab}
              onDownloadCalendar={downloadCalendarReminder}
              notify={notify}
            />
          ) : (
            <Dashboard
              category={supplyCategory}
              entries={activeEntries}
              reminder={activeReminder}
              onNavigate={setTab}
              onDownloadCalendar={downloadCalendarReminder}
            />
          ))}
        {tab === "add" &&
          (category === "condo" ? (
            <CondoExpensesModule tab={tab} bills={condoBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "subscriptions" ? (
            <FixedExpensesModule tab={tab} items={fixedItems} payments={fixedPayments} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "health" ? (
            <HealthExpensesModule tab={tab} bills={healthBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "overview" ? (
            <OverviewQuickAdd onQuickAdd={openQuickAdd} />
          ) : category === "energy" ? (
            <EnergyAdd
              bills={energyBills}
              profile={energyProfile}
              refresh={refresh}
              notify={notify}
            />
          ) : category === "car" ? (
            <CarAdd
              key={`car-add-${carAddMode}`}
              initialMode={carAddMode}
              fuels={carFuels}
              maintenances={carMaintenances}
              profile={carProfile}
              refresh={refresh}
              notify={notify}
            />
          ) : (
            <Add
              key={`add-${supplyCategory}-${preselectedRefillJugIds.join(",")}`}
              category={supplyCategory}
              entries={activeEntries}
              vendors={vendors}
              waterJugs={waterJugs}
              initialSelectedJugIds={preselectedRefillJugIds}
              onClearPreselectedJugs={() => setPreselectedRefillJugIds([])}
              onRefillJugs={handleRefillEmptyJugs}
              refresh={refresh}
              notify={notify}
            />
          ))}
        {tab === "history" &&
          (category === "condo" ? (
            <CondoExpensesModule tab={tab} bills={condoBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "subscriptions" ? (
            <FixedExpensesModule tab={tab} items={fixedItems} payments={fixedPayments} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "health" ? (
            <HealthExpensesModule tab={tab} bills={healthBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "overview" ? (
            <OverviewHistory
              expenses={consolidatedExpenses}
              onExportCsv={exportReportCsv}
              onExportPdf={exportReportPdf}
            />
          ) : category === "energy" ? (
            <EnergyHistory
              bills={energyBills}
              onTogglePaid={toggleEnergyBillPaid}
              refresh={refresh}
              notify={notify}
              onExportCsv={exportReportCsv}
              onExportPdf={exportReportPdf}
            />
          ) : category === "car" ? (
            <CarHistory
              key={`car-history-${carHistoryFilter}`}
              initialTypeFilter={carHistoryFilter}
              fuels={carFuels}
              maintenances={carMaintenances}
              refresh={refresh}
              notify={notify}
              onExportCsv={exportReportCsv}
              onExportPdf={exportReportPdf}
            />
          ) : (
            <History
              key={`history-${supplyCategory}`}
              category={supplyCategory}
              entries={activeEntries}
              vendors={vendors}
              waterSwaps={waterSwaps}
              onSaveWaterSwaps={saveWaterSwaps}
              refresh={refresh}
              notify={notify}
              onExportCsv={exportReportCsv}
              onExportPdf={exportReportPdf}
            />
          ))}
        {tab === "vendors" &&
          (category === "condo" ? (
            <CondoExpensesModule tab={tab} bills={condoBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "subscriptions" ? (
            <FixedExpensesModule tab={tab} items={fixedItems} payments={fixedPayments} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "health" ? (
            <HealthExpensesModule tab={tab} bills={healthBills} refresh={refresh} notify={notify} onNavigate={setTab} />
          ) : category === "overview" ? (
            <OverviewPlaces
              vendorCount={vendors.length}
              energyProfile={energyProfile}
              carProfile={carProfile}
              onOpenModuleVendors={openModuleVendors}
            />
          ) : category === "energy" ? (
            <EnergyProviderView
              bills={energyBills}
              profile={energyProfile}
              onSaveProfile={saveEnergyProfile}
              notify={notify}
            />
          ) : category === "car" ? (
            <CarPlacesView
              fuels={carFuels}
              maintenances={carMaintenances}
              profile={carProfile}
              onSaveProfile={saveCarProfile}
              notify={notify}
            />
          ) : (
            <Vendors
              key={`vendors-${supplyCategory}`}
              category={supplyCategory}
              entries={entries}
              vendors={vendors}
              refresh={refresh}
              notify={notify}
            />
          ))}
        {tab === "settings" && (
          <Settings
            category={category}
            allEntries={entries}
            entries={activeEntries}
            energyBills={energyBills}
            energyProfile={energyProfile}
            energyReminder={energyReminder}
            carFuels={carFuels}
            carMaintenances={carMaintenances}
            carProfile={carProfile}
            setCarProfile={saveCarProfile}
            condoCount={condoBills.length}
            subscriptionCount={fixedItems.filter((item) => item.active && item.category === "subscription").length}
            healthCount={healthBills.length}
            waterMetrics={waterMetrics}
            waterReminderEval={waterReminderEval}
            theme={theme}
            setTheme={saveTheme}
            reminder={category === "energy" ? energyReminder : activeReminder}
            setReminder={saveReminder}
            onDownloadCalendar={downloadCalendarReminder}
            onExportCsv={exportReportCsv}
            onExportPdf={exportReportPdf}
            exportJson={exportJson}
            importRef={importRef}
            onResetAllState={handleResetAllState}
            notify={notify}
            refresh={refresh}
            ThemeSlider={ThemeSlider}
            BrandIcon={BrandIcon}
          />
        )}
            </div>
          </div>
        </div>
      </main>

      <nav
        ref={navRef}
        className={navIndicator.ready ? "has-indicator" : undefined}
        aria-label="Navegação principal"
      >
        {navIndicator.ready && (
          <span
            className="nav-active-indicator"
            aria-hidden="true"
            style={{
              width: `${navIndicator.width}px`,
              transform: `translateX(${navIndicator.left}px)`,
            }}
          />
        )}
        {visibleTabs.map(
          (t) => (
            <button
              key={t}
              type="button"
              aria-label={tabAriaLabel(t)}
              aria-current={tab === t ? "page" : undefined}
              title={tabAriaLabel(t)}
              className={tab === t ? "selected" : ""}
              onClick={() => {
                if (t === "history") setCarHistoryFilter("all");
                setTab(t);
              }}
            >
              <Icon name={t} />
              <span>{navLabels[t].short}</span>
            </button>
          ),
        )}
      </nav>

      <input
        id="backup-restore-input"
        ref={importRef}
        className="sr-only-file"
        type="file"
        onChange={async (e) => {
          const input = e.currentTarget;
          const f = input.files?.[0];
          try {
            if (f) await importJson(f);
          } finally {
            input.value = "";
          }
        }}
      />
    </div>
  );
}

function WaterDashboard({
  jugs,
  swaps,
  entries,
  vendors,
  inventory,
  metrics,
  reminderEval,
  onSaveWaterState,
  onSaveJugs,
  onSaveSwaps,
  onStartRefillPurchase,
  onNavigate,
  onDownloadCalendar,
  notify,
}: {
  jugs: WaterJug[];
  swaps: WaterSwapEvent[];
  entries: Entry[];
  vendors: Vendor[];
  inventory: WaterInventorySummary;
  metrics: WaterConsumptionMetrics;
  reminderEval: ReminderEvaluation;
  onSaveWaterState: (
    nextJugs: WaterJug[],
    nextSwaps: WaterSwapEvent[],
  ) => Promise<void>;
  onSaveJugs: (nextJugs: WaterJug[]) => Promise<void>;
  onSaveSwaps: (nextSwaps: WaterSwapEvent[]) => Promise<void>;
  onStartRefillPurchase: (jugIds: string[]) => void;
  onNavigate: (tab: Tab) => void;
  onDownloadCalendar: () => void;
  notify: (s: string, e?: boolean) => void;
}) {
  const [period, setPeriod] = useState<WaterPeriodOption>("1 ano");
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
  const [editingJug, setEditingJug] = useState<WaterJug | "new" | null>(null);

  const referenceDate = today();

  const openSwapModal = (preferredJugId?: string) => {
    setSwapTargetId(preferredJugId ?? null);
    setSwapOpen(true);
  };

  const closeSwapModal = () => {
    setSwapOpen(false);
    setSwapTargetId(null);
  };

  const periodLabel =
    period === "1 mês"
      ? "Mês atual"
      : period === "6 meses"
        ? "Últimos 6 meses"
        : period === "1 ano"
          ? "Último ano"
          : "Todo o histórico";

  const filteredEntries = useMemo(
    () => filterWaterEntriesByPeriod(entries, period, referenceDate),
    [entries, period, referenceDate],
  );
  const filteredSwaps = useMemo(
    () => filterWaterSwapsByPeriod(swaps, period, referenceDate),
    [swaps, period, referenceDate],
  );
  const periodMetrics = useMemo(
    () =>
      computeWaterConsumptionMetrics(
        jugs,
        filteredSwaps,
        filteredEntries,
        referenceDate,
      ),
    [jugs, filteredSwaps, filteredEntries, referenceDate],
  );
  const recentSwaps = useMemo(
    () => [...filteredSwaps].reverse().slice(0, 5),
    [filteredSwaps],
  );

  const emptyExclusiveBrands = useMemo(
    () =>
      Array.from(
        new Set(
          inventory.emptyExclusiveJugs
            .map((j) => j.exclusiveBrand)
            .filter((b): b is string => Boolean(b)),
        ),
      ),
    [inventory.emptyExclusiveJugs],
  );

  const requireIndaiaVendor = useMemo(
    () =>
      emptyExclusiveBrands.some((brand) => /indai[aá]/i.test(brand)),
    [emptyExclusiveBrands],
  );

  const needsRefillShortcut =
    inventory.fullReserves.length === 0 ||
    inventory.emptyExclusiveJugs.length > 0;

  const recommendedVendor = useMemo(
    () =>
      findRecommendedWaterVendor(vendors, entries, {
        requireIndaia: requireIndaiaVendor,
        emptyCount: Math.max(1, inventory.emptyReserves.length),
        exclusiveBrands: emptyExclusiveBrands,
      }),
    [
      vendors,
      entries,
      requireIndaiaVendor,
      inventory.emptyReserves.length,
      emptyExclusiveBrands,
    ],
  );

  const statusLabels: Record<WaterJugStatus, string> = {
    in_use: "Em uso",
    full: "Reserva cheio",
    empty: "Reserva vazio",
  };

  const handleQuickMarkFull = async (jug: WaterJug) => {
    const next = applyWaterJugRefill(jugs, [jug.id]);
    await onSaveJugs(next);
    notify(`${jug.label} marcado como reserva cheio.`);
  };

  const handleDeleteSwap = async (swap: WaterSwapEvent) => {
    if (await iosConfirm("Excluir este registro de troca?", true)) {
      const next = swaps.filter((s) => s.id !== swap.id);
      await onSaveSwaps(next);
      notify("Troca removida do histórico.");
    }
  };

  const autonomyValue =
    metrics.stockAutonomyDays !== null
      ? metrics.stockAutonomyDays === 0
        ? "Hoje"
        : `~${metrics.stockAutonomyDays} ${metrics.stockAutonomyDays === 1 ? "dia" : "dias"}`
      : inventory.fullReserves.length === 0 && inventory.inUse.length === 0
        ? "Sem estoque"
        : "—";

  const autonomyTone =
    metrics.stockAutonomyDays !== null
      ? metrics.stockAutonomyDays <= 2
        ? "red"
        : metrics.averageJugDays !== null &&
            metrics.stockAutonomyDays <= metrics.averageJugDays
          ? "amber"
          : "green"
      : inventory.fullReserves.length === 0 && inventory.inUse.length === 0
        ? "red"
        : undefined;

  const autonomySub =
    metrics.stockAutonomyDays !== null
      ? metrics.stockAutonomyDays === 0
        ? "sem reservas cheios disponíveis"
        : `até ~${shortBrDate(metrics.stockAutonomyUntilDate!)} · ${inventory.fullReserves.length} ${inventory.fullReserves.length === 1 ? "reserva" : "reservas"}${metrics.activeJug && metrics.activeElapsedDays === null ? " (só reservas)" : ""}`
      : inventory.fullReserves.length === 0 && inventory.inUse.length === 0
        ? "reabasteça seus garrafões"
        : "registre trocas para estimar";

  const avgDurationValue =
    periodMetrics.averageJugDays !== null
      ? `${periodMetrics.averageJugDays} ${periodMetrics.averageJugDays === 1 ? "dia" : "dias"}`
      : "—";

  const avgDurationSub =
    periodMetrics.estimatedLitersPerDay !== null
      ? `~${periodMetrics.estimatedLitersPerDay.toFixed(1).replace(".", ",")} L/dia · ${periodMetrics.averageJugSource === "swaps" ? "pelas trocas" : "pelas compras"}`
      : swaps.length > 0 || entries.length > 0
        ? "sem base neste período"
        : "registre trocas para calcular";

  const unitPriceSub =
    periodMetrics.lastUnitPrice !== null
      ? `último: ${brl(periodMetrics.lastUnitPrice)} · ${periodMetrics.totalJugsBought} un.`
      : entries.length > 0
        ? "sem compras no período"
        : "sem compras registradas";

  const spendLabel =
    period === "1 mês" ? "Gasto no mês" : "Gasto mensal estimado";

  const spendValue =
    period === "1 mês"
      ? brl(periodMetrics.totalSpent)
      : periodMetrics.estimatedMonthlySpend !== null
        ? brl(periodMetrics.estimatedMonthlySpend)
        : "—";

  const spendCountValue =
    period === "1 mês"
      ? periodMetrics.totalSpent
      : (periodMetrics.estimatedMonthlySpend ?? undefined);

  const spendSub =
    period === "1 mês"
      ? periodMetrics.totalJugsBought > 0
        ? `${periodMetrics.totalJugsBought} ${periodMetrics.totalJugsBought === 1 ? "garrafão" : "garrafões"} no mês`
        : "sem compras no mês"
      : periodMetrics.totalSpent > 0
        ? `total pago (${periodLabel.toLowerCase()}): ${brl(periodMetrics.totalSpent)}`
        : entries.length > 0
          ? "sem compras no período"
          : "registre compras e trocas";

  return (
    <section className="dashboard water-dashboard">
      <div className="title-row">
        <div>
          <h1>Água 20L</h1>
          <p>Seus garrafões, trocas e reservas em um só lugar</p>
        </div>
        <div className="period-control">
          <Chips
            values={["1 mês", "6 meses", "1 ano", "Tudo"]}
            value={period}
            onChange={(v) => setPeriod(v as WaterPeriodOption)}
            labels={{
              "1 mês": "Mês",
              "6 meses": "6 meses",
              "1 ano": "1 ano",
              Tudo: "Tudo",
            }}
          />
        </div>
      </div>

      {reminderEval.active && (
        <article
          className={`reminder-banner reminder-${reminderEval.level}`}
          role="status"
          aria-label="Aviso de garrafões de água 20L"
        >
          <div>
            <strong>{reminderEval.title}</strong>
            <p>{reminderEval.detail}</p>
          </div>
          <div className="reminder-actions">
            {inventory.emptyReserves.length > 0 && (
              <button
                type="button"
                className="reminder-cta"
                onClick={() =>
                  onStartRefillPurchase(
                    inventory.emptyReserves.map((j) => j.id),
                  )
                }
              >
                Reabastecer vazios
              </button>
            )}
            {recommendedVendor?.contactUrl && (
              <a
                className="reminder-wa-cta"
                href={recommendedVendor.contactUrl}
                target={
                  recommendedVendor.vendor.contactType === "whatsapp"
                    ? "_blank"
                    : undefined
                }
                rel="noreferrer"
              >
                {recommendedVendor.vendor.contactType === "whatsapp"
                  ? `WhatsApp · ${recommendedVendor.vendor.name}`
                  : `Ligar · ${recommendedVendor.vendor.name}`}
              </a>
            )}
            <button type="button" onClick={() => onNavigate("vendors")}>
              Fornecedores
            </button>
            {metrics.nextSwapEstimatedDate && (
              <button type="button" onClick={onDownloadCalendar}>
                Calendário (.ics)
              </button>
            )}
          </div>
        </article>
      )}

      <article
        className="water-fleet-card"
        aria-label="Situação dos seus garrafões de água 20L"
      >
        <div className="water-fleet-head">
          <div className="gas-eyebrow-row">
            <span className="eyebrow">◆ MEUS GARRAFÕES 20L</span>
            <span className="confidence-pill">
              {inventory.total}{" "}
              {inventory.total === 1 ? "garrafão" : "garrafões"}
            </span>
          </div>
          <div className="water-fleet-pills" aria-label="Resumo do estoque">
            <span className="water-count-chip chip-in-use">
              <b>{inventory.inUse.length}</b> em uso
            </span>
            <span className="water-count-chip chip-full">
              <b>{inventory.fullReserves.length}</b>{" "}
              {inventory.fullReserves.length === 1 ? "cheio" : "cheios"}
            </span>
            <span
              className={
                inventory.emptyReserves.length > 0
                  ? "water-count-chip chip-empty active"
                  : "water-count-chip chip-empty"
              }
            >
              <b>{inventory.emptyReserves.length}</b>{" "}
              {inventory.emptyReserves.length === 1 ? "vazio" : "vazios"}
            </span>
          </div>
        </div>

        {inventory.inUse.length > 0 ? (
          <div className="jug-active-stack" aria-label="Garrafão em uso">
            {inventory.inUse.map((jug) => {
              const isPrimaryActive = metrics.activeJug?.id === jug.id;
              const elapsed =
                jug.inUseSince && isValidIsoDate(jug.inUseSince)
                  ? Math.max(
                      0,
                      Math.round(
                        (civil(today()).getTime() -
                          civil(jug.inUseSince).getTime()) /
                          86400000,
                      ),
                    )
                  : null;
              const estimatedLevel = isPrimaryActive
                ? metrics.estimatedActiveLevel
                : null;
              const fillHeight =
                estimatedLevel !== null ? Math.max(14, estimatedLevel) : 78;
              const progressTone = isPrimaryActive ? metrics.tone : "neutral";
              const forecastHint =
                isPrimaryActive && metrics.nextSwapEstimatedDate
                  ? metrics.overdueDays > 0
                    ? `Acima da média há ${metrics.overdueDays} ${metrics.overdueDays === 1 ? "dia" : "dias"}`
                    : metrics.remainingDays === 0
                      ? "Troca estimada para hoje"
                      : `Próx. troca ~${shortBrDate(metrics.nextSwapEstimatedDate)} (${metrics.remainingDays} ${metrics.remainingDays === 1 ? "dia" : "dias"})`
                  : null;
              const expiryEval = evaluateWaterJugExpiry(
                jug.expiryMonth,
                referenceDate,
              );
              const displayNotes =
                jug.notes &&
                !(
                  jug.exclusiveBrand &&
                  jug.notes.toLowerCase().includes("exclusivo para troca")
                )
                  ? jug.notes
                  : null;

              return (
                <div
                  key={jug.id}
                  className={`jug-card jug-hero jug-status-in_use${jug.exclusiveBrand ? " jug-exclusive" : ""}`}
                >
                  <div className="jug-hero-main">
                    <div
                      className="mini-jug mini-jug-in_use mini-jug-hero"
                      aria-hidden
                    >
                      <i
                        key={`jug-hero-fill-${jug.id}-${fillHeight}`}
                        style={{ height: `${fillHeight}%` }}
                      />
                    </div>
                    <div className="jug-hero-body">
                      <div className="jug-hero-top">
                        <div className="jug-hero-title-group">
                          <span className="jug-badge jug-badge-in_use jug-badge-live">
                            <i className="jug-live-dot" aria-hidden />
                            Em uso agora
                          </span>
                          <strong>{jug.label}</strong>
                        </div>
                        <button
                          type="button"
                          className="jug-edit-btn"
                          aria-label={`Editar ${jug.label}`}
                          onClick={() => setEditingJug(jug)}
                        >
                          ✎
                        </button>
                      </div>

                      <div className="jug-hero-sub">
                        {jug.inUseSince
                          ? `Desde ${brDate(jug.inUseSince)} · ${elapsed === 0 ? "colocado hoje" : elapsed === 1 ? "há 1 dia" : `há ${elapsed} dias`}`
                          : "Em utilização · data da troca não marcada"}
                      </div>

                      {estimatedLevel !== null && (
                        <div className="jug-hero-meter">
                          <div className="jug-meter-track" aria-hidden>
                            <span
                              key={`jug-meter-${jug.id}-${estimatedLevel}-${progressTone}`}
                              className={`jug-meter-fill tone-${progressTone}`}
                              style={{
                                width: `${Math.max(6, estimatedLevel)}%`,
                              }}
                            />
                          </div>
                          <div className="jug-meter-labels">
                            <span>~{estimatedLevel}% estimado</span>
                            {forecastHint && (
                              <span
                                className={`jug-forecast-hint tone-${progressTone}`}
                              >
                                {forecastHint}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {jug.exclusiveBrand && (
                        <div className="jug-exclusive-tag jug-exclusive-inline">
                          <b>★ Exclusivo {jug.exclusiveBrand}</b>
                          <span>
                            Troca apenas por outro {jug.exclusiveBrand}
                          </span>
                        </div>
                      )}

                      {(jug.expiryMonth || displayNotes) && (
                        <div className="jug-card-meta">
                          {jug.expiryMonth &&
                            (expiryEval && expiryEval.status !== "ok" ? (
                              <span
                                className={`jug-expiry-pill expiry-${expiryEval.status}`}
                              >
                                {expiryEval.status === "expired"
                                  ? `⚠ Casco vencido (${brMonth(jug.expiryMonth)})`
                                  : `⚠ Validade próxima (${brMonth(jug.expiryMonth)})`}
                              </span>
                            ) : (
                              <small>
                                Validade do casco: {brMonth(jug.expiryMonth)}
                              </small>
                            ))}
                          {displayNotes && <small>{displayNotes}</small>}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="jug-hero-empty" role="status">
            <div>
              <strong>Nenhum garrafão em uso</strong>
              <span>
                {inventory.fullReserves.length > 0
                  ? "Toque em Trocar garrafão para colocar um reserva cheio em uso."
                  : "Marque ou reabasteça um garrafão para colocá-lo em uso."}
              </span>
            </div>
            {inventory.fullReserves.length > 0 && (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => openSwapModal()}
              >
                Colocar em uso
              </button>
            )}
          </div>
        )}

        {(inventory.fullReserves.length > 0 ||
          inventory.emptyReserves.length > 0) && (
          <div className="jug-reserves-section">
            <div className="jug-reserves-head">
              <span className="jug-section-label">RESERVAS</span>
              <span className="jug-section-count">
                {inventory.fullReserves.length}{" "}
                {inventory.fullReserves.length === 1 ? "cheio" : "cheios"}
                {inventory.emptyReserves.length > 0
                  ? ` · ${inventory.emptyReserves.length} ${inventory.emptyReserves.length === 1 ? "vazio" : "vazios"}`
                  : ""}
              </span>
            </div>

            <div className="jug-grid jug-reserves-grid">
              {[...inventory.fullReserves, ...inventory.emptyReserves].map(
                (jug) => {
                  const fillHeight = jug.status === "empty" ? 0 : 92;
                  const expiryEval = evaluateWaterJugExpiry(
                    jug.expiryMonth,
                    referenceDate,
                  );
                  const displayNotes =
                    jug.notes &&
                    !(
                      jug.exclusiveBrand &&
                      jug.notes.toLowerCase().includes("exclusivo para troca")
                    )
                      ? jug.notes
                      : null;

                  return (
                    <div
                      key={jug.id}
                      className={`jug-card jug-reserve jug-status-${jug.status}${jug.exclusiveBrand ? " jug-exclusive" : ""}`}
                    >
                      <div className="jug-card-top">
                        <div
                          className={`mini-jug mini-jug-${jug.status}`}
                          aria-hidden
                        >
                          <i
                            key={`jug-reserve-fill-${jug.id}-${jug.status}-${fillHeight}`}
                            style={{ height: `${fillHeight}%` }}
                          />
                        </div>
                        <div className="jug-card-heading">
                          <strong>{jug.label}</strong>
                          <span
                            className={`jug-badge jug-badge-${jug.status}`}
                          >
                            {statusLabels[jug.status]}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="jug-edit-btn"
                          aria-label={`Editar ${jug.label}`}
                          onClick={() => setEditingJug(jug)}
                        >
                          ✎
                        </button>
                      </div>

                      {jug.exclusiveBrand && (
                        <div className="jug-exclusive-tag">
                          <b>★ Exclusivo {jug.exclusiveBrand}</b>
                          <span>
                            Troca apenas por outro {jug.exclusiveBrand}
                          </span>
                        </div>
                      )}

                      <div className="jug-card-meta">
                        {jug.status === "full" && (
                          <div className="jug-reserve-row">
                            <span>Pronto para troca</span>
                            <button
                              type="button"
                              className="jug-quick-use"
                              onClick={() => openSwapModal(jug.id)}
                            >
                              Usar este
                            </button>
                          </div>
                        )}
                        {jug.status === "empty" && (
                          <div className="jug-empty-row">
                            <span>Aguardando reposição</span>
                            <button
                              type="button"
                              className="jug-quick-fill"
                              onClick={() => handleQuickMarkFull(jug)}
                            >
                              Marcar cheio
                            </button>
                          </div>
                        )}
                        {jug.expiryMonth &&
                          (expiryEval && expiryEval.status !== "ok" ? (
                            <span
                              className={`jug-expiry-pill expiry-${expiryEval.status}`}
                            >
                              {expiryEval.status === "expired"
                                ? `⚠ Casco vencido (${brMonth(jug.expiryMonth)})`
                                : `⚠ Validade próxima (${brMonth(jug.expiryMonth)})`}
                            </span>
                          ) : (
                            <small>
                              Validade do casco: {brMonth(jug.expiryMonth)}
                            </small>
                          ))}
                        {displayNotes && <small>{displayNotes}</small>}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </div>
        )}

        {inventory.emptyExclusiveJugs.length > 0 && (
          <div className="exclusive-callout" role="note">
            <strong>★ Troca exclusiva pendente:</strong>{" "}
            {inventory.emptyExclusiveJugs.map((j) => j.label).join(", ")}{" "}
            {inventory.emptyExclusiveJugs.length === 1
              ? "está vazio"
              : "estão vazios"}
            . Lembre de trocar somente por outro garrafão{" "}
            {emptyExclusiveBrands.join(", ")}.
          </div>
        )}

        {needsRefillShortcut && (
          <div
            className="water-vendor-quick"
            role="region"
            aria-label="Atalho de fornecedor de água"
          >
            <div className="water-vendor-info">
              {recommendedVendor ? (
                <>
                  <div className="water-vendor-title-row">
                    <strong>{recommendedVendor.vendor.name}</strong>
                    {recommendedVendor.matchesExclusive && (
                      <span className="vendor-indaia-pill">★ Troca Indaiá</span>
                    )}
                  </div>
                  <span>
                    {recommendedVendor.minPrice !== null
                      ? `Menor preço: ${brl(recommendedVendor.minPrice)}${recommendedVendor.lastPrice !== null && recommendedVendor.lastPrice !== recommendedVendor.minPrice ? ` · último: ${brl(recommendedVendor.lastPrice)}` : ""}`
                      : requireIndaiaVendor && !recommendedVendor.matchesExclusive
                        ? "Fornecedor cadastrado · confirme se aceita casco Indaiá"
                        : "Fornecedor de água cadastrado em Locais"}
                  </span>
                </>
              ) : (
                <>
                  <strong>Pedir reposição mais rápido</strong>
                  <span>
                    Cadastre um fornecedor de água em Locais para chamar direto
                    pelo WhatsApp quando o estoque baixar.
                  </span>
                </>
              )}
            </div>
            <div className="water-vendor-actions">
              {recommendedVendor?.contactUrl ? (
                <a
                  className="water-vendor-cta"
                  href={recommendedVendor.contactUrl}
                  target={
                    recommendedVendor.vendor.contactType === "whatsapp"
                      ? "_blank"
                      : undefined
                  }
                  rel="noreferrer"
                >
                  {recommendedVendor.vendor.contactType === "whatsapp"
                    ? "Pedir no WhatsApp"
                    : "Ligar agora"}
                </a>
              ) : (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => onNavigate("vendors")}
                >
                  {recommendedVendor ? "Ver em Locais" : "Cadastrar fornecedor"}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="water-fleet-actions">
          <button
            type="button"
            className="primary water-swap-btn"
            disabled={inventory.fullReserves.length === 0}
            onClick={() => openSwapModal()}
          >
            Trocar garrafão
          </button>

          {inventory.emptyReserves.length > 0 && (
            <button
              type="button"
              className="secondary-btn water-refill-btn"
              onClick={() =>
                onStartRefillPurchase(inventory.emptyReserves.map((j) => j.id))
              }
            >
              Reabastecer vazios ({inventory.emptyReserves.length})
            </button>
          )}

          <button
            type="button"
            className="secondary-btn"
            onClick={() => setEditingJug("new")}
          >
            + Garrafão
          </button>
        </div>

        {inventory.fullReserves.length === 0 && (
          <small className="water-fleet-note">
            Para registrar uma nova troca, reabasteça ou marque pelo menos um
            garrafão reserva como cheio.
          </small>
        )}
      </article>

      <div
        className="metrics water-metrics"
        aria-label="Indicadores de água 20L"
      >
        <Metric
          label="Autonomia do estoque"
          value={autonomyValue}
          countValue={
            metrics.stockAutonomyDays !== null && metrics.stockAutonomyDays > 0
              ? metrics.stockAutonomyDays
              : undefined
          }
          countFormat={(n) => `~${n} ${n === 1 ? "dia" : "dias"}`}
          sub={autonomySub}
          tone={autonomyTone}
        />
        <Metric
          label="Duração média (20L)"
          value={avgDurationValue}
          countValue={periodMetrics.averageJugDays ?? undefined}
          countFormat={(n) => `${n} ${n === 1 ? "dia" : "dias"}`}
          sub={avgDurationSub}
        />
        <Metric
          label="Preço médio (20L)"
          value={
            periodMetrics.unitPriceAverage !== null
              ? brl(periodMetrics.unitPriceAverage)
              : "—"
          }
          countValue={periodMetrics.unitPriceAverage ?? undefined}
          countFormat={brl}
          sub={unitPriceSub}
        />
        <Metric
          label={spendLabel}
          value={spendValue}
          countValue={spendCountValue}
          countFormat={brl}
          sub={spendSub}
        />
      </div>

      <article className="panel water-swaps-card" aria-label="Trocas recentes">
        <div className="water-swaps-head">
          <div>
            <h2>Trocas recentes</h2>
            <span className="chart-period">
              {swaps.length === 0
                ? "Marque cada troca para descobrir quanto dura cada 20L"
                : `${filteredSwaps.length} ${filteredSwaps.length === 1 ? "troca" : "trocas"} · ${periodLabel}`}
            </span>
          </div>
          {(filteredSwaps.length > 5 ||
            (swaps.length > 0 && filteredSwaps.length === 0)) && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onNavigate("history")}
            >
              Ver todas
            </button>
          )}
        </div>

        {recentSwaps.length === 0 ? (
          <p className="chart-empty-note">
            {swaps.length === 0 ? (
              <>
                Nenhuma troca registrada ainda. Quando trocar o garrafão hoje,
                toque em <b>Trocar garrafão</b> acima para marcar a data e
                atualizar seus reservas automaticamente.
              </>
            ) : (
              "Nenhuma troca registrada neste período. Selecione outro filtro acima para ver trocas anteriores."
            )}
          </p>
        ) : (
          <div className="swap-list">
            {recentSwaps.map((swap) => (
              <div className="swap-row" key={swap.id}>
                <div className="swap-row-info">
                  <div className="swap-row-top">
                    <small>{brDate(swap.date)}</small>
                    {swap.durationDays != null && swap.durationDays > 0 && (
                      <span className="swap-duration-pill">
                        Durou {swap.durationDays}{" "}
                        {swap.durationDays === 1 ? "dia" : "dias"}
                      </span>
                    )}
                  </div>
                  <strong>Entrou: {swap.inJugLabel}</strong>
                  {swap.outJugLabel && (
                    <span>Saiu (ficou vazio): {swap.outJugLabel}</span>
                  )}
                  {swap.notes && (
                    <span className="entry-notes">{swap.notes}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="swap-delete-btn"
                  aria-label="Excluir troca"
                  onClick={() => handleDeleteSwap(swap)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </article>

      {filteredEntries.length >= 2 && (
        <PriceChart
          key={`chart-water-${period}-${filteredEntries.length}`}
          category="water"
          entries={filteredEntries}
          periodLabel={`Histórico de compras (20L) · ${periodLabel}`}
        />
      )}

      {swapOpen && (
        <SwapJugModal
          jugs={jugs}
          swaps={swaps}
          inventory={inventory}
          initialIncomingId={swapTargetId}
          close={closeSwapModal}
          onConfirm={async (nextJugs, nextSwaps, event) => {
            await onSaveWaterState(nextJugs, nextSwaps);
            closeSwapModal();
            notify(
              `Troca registrada (${brDate(event.date)}): ${event.inJugLabel} em uso.`,
            );
          }}
          notify={notify}
        />
      )}

      {editingJug && (
        <EditJugModal
          jug={editingJug === "new" ? null : editingJug}
          totalJugs={jugs.length}
          close={() => setEditingJug(null)}
          onSave={async (savedJug) => {
            const exists = jugs.some((j) => j.id === savedJug.id);
            const next = exists
              ? jugs.map((j) => (j.id === savedJug.id ? savedJug : j))
              : [...jugs, savedJug];
            await onSaveJugs(next);
            setEditingJug(null);
            notify(exists ? "Garrafão atualizado." : "Garrafão adicionado.");
          }}
          onDelete={async (jugId) => {
            const next = jugs.filter((j) => j.id !== jugId);
            await onSaveJugs(next);
            setEditingJug(null);
            notify("Garrafão removido.");
          }}
          notify={notify}
        />
      )}
    </section>
  );
}

function SwapJugModal({
  jugs,
  swaps,
  inventory,
  initialIncomingId,
  close,
  onConfirm,
  notify,
}: {
  jugs: WaterJug[];
  swaps: WaterSwapEvent[];
  inventory: WaterInventorySummary;
  initialIncomingId?: string | null;
  close: () => void;
  onConfirm: (
    nextJugs: WaterJug[],
    nextSwaps: WaterSwapEvent[],
    event: WaterSwapEvent,
  ) => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const [swapDate, setSwapDate] = useState(today());
  const [incomingId, setIncomingId] = useState(
    initialIncomingId &&
      inventory.fullReserves.some((j) => j.id === initialIncomingId)
      ? initialIncomingId
      : (inventory.fullReserves[0]?.id ?? ""),
  );
  const [notes, setNotes] = useState("");

  const outgoing = inventory.inUse[0] ?? null;
  const remainingFullAfter = Math.max(0, inventory.fullReserves.length - 1);
  const emptyAfter = inventory.emptyReserves.length + (outgoing ? 1 : 0);

  return (
    <div className="modal">
      <article>
        <h2>Trocar garrafão 20L</h2>

        <label>
          Data da troca
          <input
            type="date"
            max={today()}
            value={swapDate}
            onChange={(e) => setSwapDate(e.target.value)}
          />
        </label>

        {outgoing && (
          <div className="swap-modal-outgoing">
            <span>Saindo de uso (passará a reserva vazio):</span>
            <strong>
              {outgoing.label}
              {outgoing.exclusiveBrand
                ? ` · ★ Exclusivo ${outgoing.exclusiveBrand}`
                : ""}
            </strong>
          </div>
        )}

        <fieldset>
          <legend>Qual garrafão cheio entra em uso?</legend>
          <div className="swap-jug-options">
            {inventory.fullReserves.map((jug) => (
              <button
                key={jug.id}
                type="button"
                className={
                  incomingId === jug.id
                    ? "swap-jug-option active"
                    : "swap-jug-option"
                }
                onClick={() => setIncomingId(jug.id)}
              >
                <strong>{jug.label}</strong>
                <span>
                  {jug.exclusiveBrand
                    ? `★ Exclusivo ${jug.exclusiveBrand}`
                    : "Vasilhame padrão"}
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        <label>
          <span>
            Observações <small className="optional-tag">(opcional)</small>
          </span>
          <input
            placeholder="Ex.: Troca pela manhã, lacre conferido..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <div className="swap-preview-bar">
          Após a troca: <b>1 em uso</b> ·{" "}
          <b>
            {remainingFullAfter}{" "}
            {remainingFullAfter === 1 ? "reserva cheio" : "reservas cheios"}
          </b>{" "}
          ·{" "}
          <b>
            {emptyAfter} {emptyAfter === 1 ? "reserva vazio" : "reservas vazios"}
          </b>
        </div>

        <div className="actions">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if (!isValidIsoDate(swapDate) || swapDate > today()) {
                return notify("Informe uma data válida para a troca.", true);
              }
              if (!incomingId) {
                return notify(
                  "Selecione qual garrafão cheio entra em uso.",
                  true,
                );
              }
              const result = applyWaterJugSwap(jugs, swaps, {
                swapDate,
                incomingJugId: incomingId,
                notes,
              });
              if (!result) {
                return notify("Não foi possível registrar a troca.", true);
              }
              await onConfirm(result.jugs, result.swaps, result.event);
            }}
          >
            Confirmar troca
          </button>
        </div>
      </article>
    </div>
  );
}

function EditJugModal({
  jug,
  totalJugs,
  close,
  onSave,
  onDelete,
  notify,
}: {
  jug: WaterJug | null;
  totalJugs: number;
  close: () => void;
  onSave: (jug: WaterJug) => Promise<void>;
  onDelete: (jugId: string) => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const [label, setLabel] = useState(
    jug?.label ?? `Garrafão ${totalJugs + 1}`,
  );
  const [status, setStatus] = useState<WaterJugStatus>(jug?.status ?? "full");
  const [inUseSince, setInUseSince] = useState(jug?.inUseSince ?? "");
  const [ruleType, setRuleType] = useState<"standard" | "exclusive">(
    jug?.exclusiveBrand ? "exclusive" : "standard",
  );
  const [exclusiveBrand, setExclusiveBrand] = useState(
    jug?.exclusiveBrand ?? "Indaiá",
  );
  const [expiryMonth, setExpiryMonth] = useState(jug?.expiryMonth ?? "");
  const [notes, setNotes] = useState(jug?.notes ?? "");

  return (
    <div className="modal">
      <article>
        <h2>{jug ? "Editar garrafão 20L" : "Novo garrafão 20L"}</h2>

        <label>
          Identificação
          <input
            placeholder="Ex.: Garrafão 1, Garrafão Indaiá"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>

        <fieldset>
          <legend>Situação atual</legend>
          <Chips
            variant="grid"
            values={["in_use", "full", "empty"]}
            value={status}
            onChange={(v) => setStatus(v as WaterJugStatus)}
            labels={{
              in_use: "Em uso",
              full: "Reserva cheio",
              empty: "Reserva vazio",
            }}
          />
        </fieldset>

        {status === "in_use" && (
          <label>
            <span>
              Em uso desde <small className="optional-tag">(opcional)</small>
            </span>
            <input
              type="date"
              max={today()}
              value={inUseSince}
              onChange={(e) => setInUseSince(e.target.value)}
            />
          </label>
        )}

        <fieldset>
          <legend>Regra de troca do casco</legend>
          <Chips
            variant="grid"
            values={["standard", "exclusive"]}
            value={ruleType}
            onChange={(v) => setRuleType(v as "standard" | "exclusive")}
            labels={{
              standard: "Padrão (livre)",
              exclusive: "Exclusivo de marca",
            }}
          />
        </fieldset>

        {ruleType === "exclusive" && (
          <label>
            Marca exclusiva (troca apenas por igual)
            <input
              placeholder="Ex.: Indaiá"
              value={exclusiveBrand}
              onChange={(e) => setExclusiveBrand(e.target.value)}
            />
          </label>
        )}

        <label>
          <span>
            Validade do garrafão{" "}
            <small className="optional-tag">(opcional)</small>
          </span>
          <input
            type="month"
            value={expiryMonth}
            onChange={(e) => setExpiryMonth(e.target.value)}
          />
        </label>

        <label>
          <span>
            Observações <small className="optional-tag">(opcional)</small>
          </span>
          <textarea
            rows={2}
            maxLength={200}
            placeholder="Ex.: Casco azul claro, troca apenas no depósito..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <div className="actions">
          {jug && totalJugs > 1 && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (
                  await iosConfirm(
                    `Remover "${jug.label}" da lista de garrafões?`,
                    true,
                  )
                ) {
                  await onDelete(jug.id);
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
              const cleanLabel = label.trim();
              if (!cleanLabel) {
                return notify("Informe a identificação do garrafão.", true);
              }
              const cleanBrand =
                ruleType === "exclusive" ? exclusiveBrand.trim() : "";
              if (ruleType === "exclusive" && !cleanBrand) {
                return notify("Informe o nome da marca exclusiva.", true);
              }
              if (
                status === "in_use" &&
                inUseSince &&
                (!isValidIsoDate(inUseSince) || inUseSince > today())
              ) {
                return notify("Informe uma data válida de início de uso.", true);
              }
              const cleanNotes = notes.trim();
              const payload: WaterJug = {
                id: jug?.id ?? `jug-${Date.now().toString(36)}`,
                label: cleanLabel,
                status,
                ...(cleanBrand ? { exclusiveBrand: cleanBrand } : {}),
                ...(status === "in_use" && inUseSince ? { inUseSince } : {}),
                ...(expiryMonth ? { expiryMonth } : {}),
                ...(cleanNotes ? { notes: cleanNotes } : {}),
              };
              await onSave(payload);
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}

function Dashboard({
  category,
  entries,
  reminder,
  onNavigate,
  onDownloadCalendar,
}: {
  category: SupplyCategory;
  entries: Entry[];
  reminder: ReminderSettings;
  onNavigate: (tab: Tab) => void;
  onDownloadCalendar: () => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("1 ano");
  const isWater = category === "water";

  const referenceDate = today();

  const forecast = useMemo(
    () => computeGasForecast(entries, referenceDate),
    [entries, referenceDate],
  );

  const filtered = useMemo(
    () => filterEntriesByPeriod(entries, period, referenceDate),
    [entries, period, referenceDate],
  );

  const metrics = useMemo(
    () => computeFinancialMetrics(filtered, entries, period, referenceDate),
    [filtered, entries, period, referenceDate],
  );

  const stats = useMemo(
    () => computeConsumptionStats(entries, period, referenceDate),
    [entries, period, referenceDate],
  );

  const reminderEval = useMemo(
    () => evaluateReminder(forecast, reminder, category),
    [forecast, reminder, category],
  );

  const savings = useMemo(() => computeSavingsComparison(entries), [entries]);

  if (!forecast.hasData || !forecast.lastPurchase) {
    return (
      <Empty
        icon={isWater ? "💧" : "◆"}
        title={
          isWater
            ? "Nenhuma compra de água 20L registrada ainda."
            : "Nenhuma compra registrada ainda."
        }
        text={
          isWater
            ? "Registre o primeiro garrafão de 20L para acompanhar consumo, preço médio e previsão de troca."
            : "Adicione sua primeira compra para acompanhar o consumo."
        }
        actionLabel={isWater ? "Registrar água 20L" : "Registrar compra"}
        onAction={() => onNavigate("add")}
      />
    );
  }

  const levelColor =
    forecast.tone === "green"
      ? "var(--green)"
      : forecast.tone === "amber"
        ? "var(--amber)"
        : forecast.tone === "red"
          ? "var(--red)"
          : "var(--muted)";

  const confidenceBadge =
    forecast.interval.confidence === "reliable"
      ? `Média de ${forecast.interval.intervalCount} intervalos`
      : forecast.interval.confidence === "initial"
        ? "Estimativa inicial · 1 intervalo"
        : "Histórico insuficiente";

  const statusText =
    forecast.interval.averageDays === null
      ? "Registre compras em pelo menos 2 datas diferentes para gerar uma previsão."
      : forecast.overdueDays > 0
        ? `Prazo médio estimado superado há ${forecast.overdueDays} ${forecast.overdueDays === 1 ? "dia" : "dias"}`
        : forecast.remainingDays === 0
          ? "Previsão estimada de reposição para hoje"
          : `Aproximadamente ${forecast.remainingDays} ${forecast.remainingDays === 1 ? "dia restante" : "dias restantes"}`;

  const elapsedLabel =
    forecast.elapsedDays === 0
      ? "hoje"
      : forecast.elapsedDays === 1
        ? "há 1 dia"
        : `há ${forecast.elapsedDays} dias`;

  const lastQtyLabel =
    isWater && forecast.lastPurchaseUnits > 1
      ? ` · ${forecast.lastPurchaseUnits} garrafões`
      : "";

  const periodSubtitle =
    period === "6 meses"
      ? "Últimos 6 meses"
      : period === "1 ano"
        ? "Último ano"
        : "Todo o histórico";

  const variation = metrics.priceVariation;
  const variationValue = variation
    ? `${variation.percent > 0 ? "+" : ""}${variation.percent.toFixed(1).replace(".", ",")}%`
    : "—";
  const variationTone = !variation
    ? undefined
    : variation.direction === "up"
      ? "red"
      : variation.direction === "down"
        ? "green"
        : undefined;
  const variationSub = !variation
    ? metrics.count === 0
      ? "sem compras no período"
      : "mín. 2 compras no período"
    : variation.direction === "flat"
      ? `estável desde ${shortBrDate(variation.baseDate)}`
      : `vs. ${brl(variation.basePrice)} em ${shortBrDate(variation.baseDate)}`;

  const intervalSub =
    metrics.interval.averageDays === null
      ? metrics.count === 0
        ? "sem compras no período"
        : "mín. 2 datas diferentes"
      : isWater
        ? metrics.interval.intervalCount === 1
          ? "por garrafão · 1 intervalo"
          : `por garrafão · ${metrics.interval.intervalCount} intervalos`
        : metrics.interval.intervalCount === 1
          ? "baseado em 1 intervalo"
          : `ponderado em ${metrics.interval.intervalCount} intervalos`;

  const lastPurchaseQty = metrics.lastPurchase
    ? getEntryQuantity(metrics.lastPurchase)
    : 1;
  const lastPurchaseSub = !metrics.lastPurchase
    ? "sem compras no período"
    : isWater && lastPurchaseQty > 1
      ? `${lastPurchaseQty}× 20L (${brl(getUnitPrice(metrics.lastPurchase))}/un.) em ${shortBrDate(metrics.lastPurchase.date)}`
      : `em ${brDate(metrics.lastPurchase.date)}`;

  const totalSpentSub =
    metrics.count === 0
      ? "sem compras no período"
      : isWater && metrics.totalUnits !== metrics.count
        ? `${metrics.count} ${metrics.count === 1 ? "compra" : "compras"} · ${metrics.totalUnits} garrafões`
        : `${metrics.count} ${metrics.count === 1 ? "compra registrada" : "compras registradas"}`;

  const avgPriceSub =
    metrics.averagePrice === null
      ? "sem compras no período"
      : isWater
        ? `por garrafão (${metrics.totalUnits} un.)`
        : `média em ${metrics.count} ${metrics.count === 1 ? "compra" : "compras"}`;

  return (
    <section className="dashboard">
      <div className="title-row">
        <div>
          <h1>Início</h1>
          <p>
            {isWater
              ? "Visão geral dos seus garrafões de água 20L"
              : "Visão geral do seu botijão"}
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
          aria-label="Lembrete de reposição"
        >
          <div>
            <strong>{reminderEval.title}</strong>
            <p>{reminderEval.detail}</p>
          </div>
          <div className="reminder-actions">
            <button
              type="button"
              className="reminder-cta"
              onClick={() => onNavigate("add")}
            >
              Registrar compra
            </button>
            <button
              type="button"
              onClick={() => onNavigate("vendors")}
            >
              Fornecedores
            </button>
            <button type="button" onClick={onDownloadCalendar}>
              Calendário (.ics)
            </button>
          </div>
        </article>
      )}

      <article
        className="gas-card"
        aria-label={
          isWater
            ? "Situação estimada do garrafão 20L atual"
            : "Situação estimada do botijão atual"
        }
      >
        <div className="gas-head">
          <div className="gas-status">
            <div className="gas-eyebrow-row">
              <span className="eyebrow">
                {isWater ? "◆ SEU GARRAFÃO 20L" : "◆ SEU BOTIJÃO ATUAL"}
              </span>
              <span className={`confidence-pill confidence-${forecast.interval.confidence}`}>
                {confidenceBadge}
              </span>
            </div>
            <span className="gas-sublabel">
              {isWater && forecast.lastPurchaseUnits > 1
                ? `Nível estimado (${forecast.lastPurchaseUnits} garrafões)`
                : "Nível estimado"}
            </span>
            <strong style={{ color: levelColor }}>
              {forecast.estimatedLevel !== null
                ? <CountUpValue value={forecast.estimatedLevel} format={(n) => `${Math.round(n)}%`} />
                : "—"}
            </strong>
            <p>{statusText}</p>
          </div>
          <div
            className={isWater ? "tank tank-water" : "tank"}
            aria-hidden
          >
            <i
              key={`tank-${category}-${period}-${forecast.estimatedLevel}-${forecast.tone}`}
              className={`tone-${forecast.tone}`}
              style={{
                height: `${forecast.estimatedLevel !== null ? Math.max(6, forecast.estimatedLevel) : 0}%`,
              }}
            />
          </div>
        </div>

        <div className="progress" aria-hidden>
          <i
            key={`progress-${category}-${period}-${forecast.estimatedLevel}-${forecast.tone}`}
            className={`tone-${forecast.tone}`}
            style={{ width: `${forecast.estimatedLevel ?? 0}%` }}
          />
        </div>

        <div className="gas-meta">
          <div>
            <span>Última reposição</span>
            <b>
              {brDate(forecast.lastPurchase.date)}{" "}
              <small>
                ({elapsedLabel}
                {lastQtyLabel})
              </small>
            </b>
          </div>
          <div>
            <span>Próxima reposição estimada</span>
            <b>
              {forecast.nextEstimatedDate
                ? brDate(forecast.nextEstimatedDate)
                : "Aguardando histórico"}
            </b>
          </div>
        </div>

        <small>
          {isWater
            ? "Previsão calculada com base no histórico de reposições de garrafões 20L (não representa medição física)."
            : "Previsão calculada com base no histórico de reposições (não representa medição física do gás)."}
        </small>
      </article>

      <div
        className="metrics"
        key={`metrics-${category}-${period}`}
        aria-label="Indicadores financeiros"
      >
        <Metric
          label="Última compra"
          value={metrics.lastPurchase ? brl(metrics.lastPurchase.price) : "—"}
          countValue={metrics.lastPurchase?.price}
          countFormat={brl}
          sub={lastPurchaseSub}
        />
        <Metric
          label="Total gasto"
          value={metrics.count > 0 ? brl(metrics.totalSpent) : "—"}
          countValue={metrics.count > 0 ? metrics.totalSpent : undefined}
          countFormat={brl}
          sub={totalSpentSub}
        />
        <Metric
          label={isWater ? "Preço médio (20L)" : "Preço médio"}
          value={metrics.averagePrice !== null ? brl(metrics.averagePrice) : "—"}
          countValue={metrics.averagePrice ?? undefined}
          countFormat={brl}
          sub={avgPriceSub}
        />
        <Metric
          label="Gasto mensal estimado"
          value={
            stats.estimatedMonthlySpend !== null
              ? brl(stats.estimatedMonthlySpend)
              : "—"
          }
          countValue={stats.estimatedMonthlySpend ?? undefined}
          countFormat={brl}
          sub={
            stats.estimatedMonthlySpend !== null
              ? "projeção para 30 dias"
              : "mín. 2 datas no período"
          }
        />
        <Metric
          label="Intervalo médio"
          value={
            metrics.interval.averageDays !== null
              ? `${metrics.interval.averageDays} ${metrics.interval.averageDays === 1 ? "dia" : "dias"}`
              : "—"
          }
          countValue={metrics.interval.averageDays ?? undefined}
          countFormat={(n) => `${n} ${n === 1 ? "dia" : "dias"}`}
          sub={intervalSub}
        />
        <Metric
          label="Variação de preço"
          value={variationValue}
          countValue={metrics.priceVariation?.percent}
          countFormat={(n) => `${metrics.priceVariation?.direction === "down" ? "↓ " : metrics.priceVariation?.direction === "up" ? "↑ +" : ""}${n.toFixed(1).replace(".", ",")}%`}
          tone={variationTone}
          sub={variationSub}
        />
      </div>

      {savings && (
        <article
          className={`savings-card savings-${savings.status}`}
          aria-label="Comparativo da última compra"
        >
          <div className="savings-head">
            <div>
              <span className="eyebrow">
                {savings.status === "saved"
                  ? "◆ ECONOMIA NA ÚLTIMA COMPRA"
                  : "◆ COMPARATIVO DA ÚLTIMA COMPRA"}
              </span>
              <strong>
                {savings.status === "saved"
                  ? `Redução de ${brl(savings.difference)}${isWater ? "/un." : ""} (${savings.percent.toFixed(1).replace(".", ",")}%)`
                  : savings.status === "increased"
                    ? `Aumento de ${brl(Math.abs(savings.difference))}${isWater ? "/un." : ""} (+${savings.percent.toFixed(1).replace(".", ",")}%)`
                    : "Mesmo preço da compra anterior (0,0%)"}
              </strong>
            </div>
            <span className={`savings-badge savings-badge-${savings.status}`}>
              {savings.status === "saved"
                ? `-${savings.percent.toFixed(1).replace(".", ",")}%`
                : savings.status === "increased"
                  ? `+${savings.percent.toFixed(1).replace(".", ",")}%`
                  : "0,0%"}
            </span>
          </div>

          <div className="savings-compare">
            <div>
              <span>Compra anterior ({brDate(savings.previous.date)})</span>
              <b>
                {brl(savings.previousUnitPrice)}
                {isWater && getEntryQuantity(savings.previous) > 1 ? "/un." : ""}
              </b>
              <small>{savings.previous.vendor}</small>
            </div>
            <div>
              <span>Compra atual ({brDate(savings.current.date)})</span>
              <b>
                {brl(savings.currentUnitPrice)}
                {isWater && getEntryQuantity(savings.current) > 1 ? "/un." : ""}
              </b>
              <small>{savings.current.vendor}</small>
            </div>
          </div>

          <small>
            {isWater
              ? "Comparação direta do preço por garrafão 20L entre sua compra mais recente e a imediatamente anterior."
              : "Comparação direta entre a sua compra mais recente e a compra imediatamente anterior."}
          </small>
        </article>
      )}

      <PriceChart
        key={`chart-${category}-${period}`}
        category={category}
        entries={filtered}
        periodLabel={periodSubtitle}
      />

      <article className="stats-card" aria-label="Estatísticas de consumo">
        <div className="stats-head">
          <div>
            <h2>Estatísticas de consumo</h2>
            <span className="chart-period">{periodSubtitle}</span>
          </div>
        </div>

        <div className="stats-grid" key={`stats-${category}-${period}`}>
          <div className="stat-box">
            <span>Custo diário estimado</span>
            <strong>
              {stats.estimatedMonthlySpend !== null
                ? brl(stats.estimatedMonthlySpend / 30)
                : "—"}
            </strong>
            <small>
              {stats.estimatedMonthlySpend !== null
                ? "preço médio ÷ intervalo"
                : "mín. 2 datas no período"}
            </small>
          </div>

          <div className="stat-box">
            <span>Gasto realizado ({period})</span>
            <strong>
              {stats.purchaseCount > 0 ? brl(stats.totalSpentRealized) : "—"}
            </strong>
            <small>
              {isWater && stats.totalUnits > stats.purchaseCount
                ? `${stats.totalUnits} garrafões efetivamente pagos`
                : "valor efetivamente pago"}
            </small>
          </div>

          <div className="stat-box">
            <span>Duração média estimada</span>
            <strong>
              {stats.interval.averageDays !== null
                ? `${stats.interval.averageDays} ${stats.interval.averageDays === 1 ? "dia" : "dias"}`
                : "—"}
            </strong>
            <small>
              {stats.minIntervalDays !== null && stats.maxIntervalDays !== null
                ? stats.minIntervalDays === stats.maxIntervalDays
                  ? `ciclo único de ${stats.minIntervalDays} ${stats.minIntervalDays === 1 ? "dia" : "dias"}`
                  : `entre ${stats.minIntervalDays} e ${stats.maxIntervalDays} dias${isWater ? "/garrafão" : ""}`
                : "mín. 2 datas no período"}
            </small>
          </div>

          <div className="stat-box">
            <span>Compras por período</span>
            <strong>
              {stats.countsByPeriod.sixMonths} / {stats.countsByPeriod.oneYear} /{" "}
              {stats.countsByPeriod.all}
            </strong>
            <small>6 meses · 1 ano · total</small>
          </div>
        </div>

        <small className="stats-note">
          Premissa do gasto mensal estimado: (preço médio unitário ÷ intervalo médio em dias) × 30 dias. Projeções não representam gasto efetivamente pago.
        </small>
      </article>
    </section>
  );
}

function Metric({
  label,
  value,
  countValue,
  countFormat,
  sub,
  tone,
}: {
  label: string;
  value: string;
  countValue?: number;
  countFormat?: (value: number) => string;
  sub?: string;
  tone?: string;
}) {
  return (
    <article className="metric">
      <span>{label}</span>
      <strong className={tone}>
        {countValue !== undefined ? (
          <CountUpValue value={countValue} format={countFormat ?? String} />
        ) : value}
      </strong>
      {sub && <small>{sub}</small>}
    </article>
  );
}

function PriceChart({
  category,
  entries,
  periodLabel,
}: {
  category: SupplyCategory;
  entries: Entry[];
  periodLabel: string;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [animation, setAnimation] = useState({ key: "", rise: 0 });
  const frameRef = useRef<number | null>(null);
  const isWater = category === "water";

  const geometry = useMemo(() => {
    if (entries.length < 2) return null;

    const prices = entries.map((e) => getUnitPrice(e));
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const avgPrice = prices.reduce((s, p) => s + p, 0) / prices.length;
    const range = max - min || 1;

    const width = 600;
    const height = 210;
    const padX = 24;
    const padTop = 22;
    const padBottom = 34;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;
    const baselineY = padTop + plotH;

    const getY = (price: number) =>
      max === min
        ? padTop + plotH / 2
        : padTop + (1 - (price - min) / range) * plotH;

    const coords = entries.map((entry, i) => {
      const unitPrice = getUnitPrice(entry);
      return {
        entry,
        unitPrice,
        qty: getEntryQuantity(entry),
        key: `${entry.id ?? i}-${entry.date}-${entry.price}-${getEntryQuantity(entry)}`,
        x: padX + (i / (entries.length - 1)) * plotW,
        y: getY(unitPrice),
      };
    });

    return {
      min,
      max,
      avgPrice,
      width,
      height,
      padX,
      plotW,
      baselineY,
      coords,
      avgY: getY(avgPrice),
      signature: coords.map((c) => `${c.key}:${c.y}`).join("|"),
    };
  }, [entries]);

  const signature = geometry?.signature ?? "";
  const rise = animation.key === signature ? animation.rise : 0;

  useEffect(() => {
    if (!signature) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frameRef.current = requestAnimationFrame(() =>
        setAnimation({ key: signature, rise: 1 }),
      );
      return () => {
        if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      };
    }

    let startedAt: number | null = null;
    const delay = 350;
    const duration = 1500;

    const tick = (now: number) => {
      if (startedAt === null) startedAt = now;
      const elapsed = now - startedAt - delay;
      if (elapsed <= 0) {
        frameRef.current = requestAnimationFrame(tick);
        return;
      }
      const t = Math.min(1, elapsed / duration);
      setAnimation({ key: signature, rise: 1 - Math.pow(1 - t, 3) });
      if (t < 1) frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [signature]);

  if (!geometry) {
    return (
      <article className="chart-card chart-empty">
        <div className="chart-header">
          <div>
            <h2>Evolução de preços</h2>
            <span className="chart-period">{periodLabel}</span>
          </div>
        </div>
        <p className="chart-empty-note">
          {entries.length === 0
            ? "Nenhuma compra registrada neste período."
            : "Registre pelo menos 2 compras neste período para visualizar a evolução de preços."}
        </p>
      </article>
    );
  }

  const { min, max, avgPrice, width, height, padX, plotW, baselineY } = geometry;

  const displayCoords = geometry.coords.map((c) => ({
    ...c,
    y: baselineY + (c.y - baselineY) * rise,
  }));
  const displayAvgY = baselineY + (geometry.avgY - baselineY) * rise;
  const linePoints = displayCoords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const areaPoints = `${padX},${baselineY} ${linePoints} ${padX + plotW},${baselineY}`;

  const matchedIndex = geometry.coords.findIndex((c) => c.key === selectedKey);
  const activeIndex = matchedIndex >= 0 ? matchedIndex : geometry.coords.length - 1;
  const active = geometry.coords[activeIndex];
  const midIndex = geometry.coords.length > 2 ? Math.floor((geometry.coords.length - 1) / 2) : -1;

  return (
    <article className="chart-card" aria-label="Evolução de preços">
      <div className="chart-header">
        <div>
          <h2>{isWater ? "Evolução de preços (20L)" : "Evolução de preços"}</h2>
          <span className="chart-period">{periodLabel}</span>
        </div>
        <div className="chart-selected" aria-live="polite">
          <strong>
            {brl(active.unitPrice)}
            {isWater && active.qty > 1 ? "/un." : ""}
          </strong>
          <span>
            {brDate(active.entry.date)} · {active.entry.vendor}
            {isWater && active.qty > 1
              ? ` · ${active.qty} un. (${brl(active.entry.price)})`
              : ""}
          </span>
        </div>
      </div>

      <div className="chart-stats">
        <div>
          <span>Menor</span>
          <b><CountUpValue value={min} format={brl} /></b>
        </div>
        <div>
          <span>Média</span>
          <b><CountUpValue value={avgPrice} format={brl} /></b>
        </div>
        <div>
          <span>Maior</span>
          <b><CountUpValue value={max} format={brl} /></b>
        </div>
      </div>

      <div className="chart-canvas">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Gráfico de evolução de preços com ${entries.length} compras`}
        >
          <defs>
            <linearGradient id={`priceAreaGrad-${category}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          <line
            className="chart-avg-line"
            x1={padX}
            y1={displayAvgY}
            x2={width - padX}
            y2={displayAvgY}
          />
          <text
            className="chart-avg-label"
            x={width - padX}
            y={Math.max(14, displayAvgY - 6)}
            textAnchor="end"
          >
            Média {brl(avgPrice)}
          </text>

          <polygon
            className="chart-area"
            points={areaPoints}
            fill={`url(#priceAreaGrad-${category})`}
          />
          <polyline className="chart-line" points={linePoints} pathLength={1} />

          {displayCoords.map((point, i) => {
            const isActive = i === activeIndex;
            return (
              <g
                key={point.key}
                className="chart-point-group"
                style={{ animationDelay: `${0.75 + i * 0.08}s` }}
              >
                {isActive && (
                  <circle
                    className="chart-point-halo"
                    cx={point.x}
                    cy={point.y}
                    r={11}
                  />
                )}
                <circle
                  className={isActive ? "chart-point active" : "chart-point"}
                  cx={point.x}
                  cy={point.y}
                  r={isActive ? 5.5 : 4}
                />
                <circle
                  className="chart-hit"
                  cx={point.x}
                  cy={point.y}
                  r={20}
                  tabIndex={0}
                  role="button"
                  aria-label={`${brDate(point.entry.date)}: ${brl(point.unitPrice)} (${point.entry.vendor})`}
                  aria-pressed={isActive}
                  onClick={() => setSelectedKey(point.key)}
                  onMouseEnter={() => setSelectedKey(point.key)}
                  onFocus={() => setSelectedKey(point.key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedKey(point.key);
                    }
                  }}
                />
              </g>
            );
          })}

          <text
            className="chart-axis-label"
            x={padX}
            y={height - 8}
            textAnchor="start"
          >
            {shortBrDate(geometry.coords[0].entry.date)}
          </text>
          {midIndex > 0 && (
            <text
              className="chart-axis-label"
              x={geometry.coords[midIndex].x}
              y={height - 8}
              textAnchor="middle"
            >
              {shortBrDate(geometry.coords[midIndex].entry.date)}
            </text>
          )}
          <text
            className="chart-axis-label"
            x={width - padX}
            y={height - 8}
            textAnchor="end"
          >
            {shortBrDate(geometry.coords[geometry.coords.length - 1].entry.date)}
          </text>
        </svg>
      </div>

      <small className="chart-hint">
        Toque ou passe sobre um ponto para ver data, valor e fornecedor.
      </small>
    </article>
  );
}

function Add({
  category,
  vendors,
  waterJugs,
  initialSelectedJugIds,
  onClearPreselectedJugs,
  onRefillJugs,
  refresh,
  notify,
}: {
  category: SupplyCategory;
  entries: Entry[];
  vendors: Vendor[];
  waterJugs: WaterJug[];
  initialSelectedJugIds: string[];
  onClearPreselectedJugs: () => void;
  onRefillJugs: (jugIds: string[]) => Promise<void>;
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const isWater = category === "water";
  const emptyJugs = useMemo(
    () => waterJugs.filter((j) => j.status === "empty"),
    [waterJugs],
  );
  const validInitialIds = useMemo(
    () =>
      isWater
        ? initialSelectedJugIds.filter((id) =>
            emptyJugs.some((j) => j.id === id),
          )
        : [],
    [isWater, initialSelectedJugIds, emptyJugs],
  );

  const [selectedJugIds, setSelectedJugIds] =
    useState<string[]>(validInitialIds);
  const [date, setDate] = useState(today());
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState(
    validInitialIds.length > 0 ? validInitialIds.length : 1,
  );
  const [jugBrand, setJugBrand] = useState<string>(() => {
    const selectedJugs = emptyJugs.filter((j) =>
      validInitialIds.includes(j.id),
    );
    const hasExclusive = selectedJugs.some((j) => Boolean(j.exclusiveBrand));
    const hasStandard = selectedJugs.some((j) => !j.exclusiveBrand);
    if (hasExclusive && hasStandard) return "Misto (inclui Indaiá)";
    if (hasExclusive) return selectedJugs[0]?.exclusiveBrand ?? "Indaiá";
    return "";
  });
  const [mode, setMode] = useState("");
  const [installments, setInstallments] = useState<number | undefined>(undefined);
  const [vendor, setVendor] = useState("");
  const [notes, setNotes] = useState("");

  const categoryVendors = useMemo(
    () => vendors.filter((v) => vendorSupportsCategory(v, category)),
    [vendors, category],
  );
  const quickVendors = categoryVendors.length > 0 ? categoryVendors : vendors;

  const selectedJugs = useMemo(
    () => emptyJugs.filter((j) => selectedJugIds.includes(j.id)),
    [emptyJugs, selectedJugIds],
  );
  const includesExclusiveJug =
    selectedJugs.some((j) => Boolean(j.exclusiveBrand)) ||
    jugBrand.toLowerCase().includes("indaiá") ||
    jugBrand.toLowerCase().includes("indaia");

  const toggleEmptyJug = (jugId: string) => {
    const nextIds = selectedJugIds.includes(jugId)
      ? selectedJugIds.filter((id) => id !== jugId)
      : [...selectedJugIds, jugId];
    setSelectedJugIds(nextIds);
    if (nextIds.length > 0) {
      setQuantity(nextIds.length);
      const nextSelected = emptyJugs.filter((j) => nextIds.includes(j.id));
      const hasExclusive = nextSelected.some((j) => Boolean(j.exclusiveBrand));
      const hasStandard = nextSelected.some((j) => !j.exclusiveBrand);
      if (hasExclusive && hasStandard) {
        setJugBrand("Misto (inclui Indaiá)");
      } else if (hasExclusive) {
        setJugBrand(nextSelected[0]?.exclusiveBrand ?? "Indaiá");
      } else {
        setJugBrand("Padrão");
      }
    }
  };

  const parsedPrice = Number(price.replace(",", "."));
  const unitPricePreview =
    isWater && quantity > 1 && Number.isFinite(parsedPrice) && parsedPrice > 0
      ? parsedPrice / quantity
      : null;

  const save = async () => {
    const p = Number(price.replace(",", "."));
    const vendorName = vendor.trim();
    const safeQty = isWater ? Math.max(1, Math.min(20, Math.round(quantity))) : 1;
    if (
      !isValidIsoDate(date) ||
      date > today() ||
      !Number.isFinite(p) ||
      p <= 0 ||
      !vendorName
    ) {
      return notify("Informe valor pago, data válida e fornecedor.", true);
    }

    const cleanNotes = notes.trim();
    const cleanBrand = isWater ? jugBrand.trim() : "";
    const refillIds = isWater ? selectedJugIds : [];
    const safeInstallments = normalizeInstallments(mode, installments);
    const record: Entry = {
      date,
      price: p,
      mode,
      ...(safeInstallments !== undefined ? { installments: safeInstallments } : {}),
      vendor: vendorName,
      category,
      ...(isWater ? { quantity: safeQty } : {}),
      ...(cleanBrand ? { jugBrand: cleanBrand } : {}),
      ...(refillIds.length > 0 ? { refilledJugIds: refillIds } : {}),
      ...(cleanNotes ? { notes: cleanNotes } : {}),
    };

    await db.put("entries", record);

    const existingVendor = vendors.find(
      (v) => normalizeVendorName(v.name) === normalizeVendorName(vendorName),
    );
    if (!existingVendor) {
      await db.put("vendors", {
        name: vendorName,
        phone: "",
        contactType: "whatsapp",
        supplies: category,
        ...(isWater && includesExclusiveJug ? { sellsIndaia: true } : {}),
      });
    } else if (!vendorSupportsCategory(existingVendor, category)) {
      await db.put("vendors", {
        ...existingVendor,
        supplies: "both",
        ...(isWater && includesExclusiveJug ? { sellsIndaia: true } : {}),
      });
    }

    if (refillIds.length > 0) {
      await onRefillJugs(refillIds);
      onClearPreselectedJugs();
    }

    await refresh();
    setPrice("");
    setQuantity(1);
    setSelectedJugIds([]);
    setJugBrand("");
    setMode("");
    setInstallments(undefined);
    setVendor("");
    setNotes("");
    notify(
      isWater && refillIds.length > 0
        ? `Compra registrada e ${refillIds.length} ${refillIds.length === 1 ? "garrafão marcado" : "garrafões marcados"} como reserva cheio.`
        : isWater
          ? "Compra de água 20L registrada com sucesso."
          : "Compra registrada com sucesso.",
    );
  };

  return (
    <section className="form-page">
      <h1>Registrar compra</h1>
      <p>
        {isWater
          ? "Registre o reabastecimento dos seus garrafões de água 20L"
          : "Registre a troca do seu botijão de forma rápida"}
      </p>

      <article className="panel form">
        {isWater && emptyJugs.length > 0 && (
          <div className="quick-vendors" aria-label="Garrafões vazios para reabastecer">
            <span>Reabastecer garrafões vazios (marca como cheio ao salvar):</span>
            <div className="quick-vendor-chips">
              {emptyJugs.map((jug) => {
                const active = selectedJugIds.includes(jug.id);
                return (
                  <button
                    key={jug.id}
                    type="button"
                    className={
                      active
                        ? "quick-chip active"
                        : jug.exclusiveBrand
                          ? "quick-chip exclusive-chip"
                          : "quick-chip"
                    }
                    onClick={() => toggleEmptyJug(jug.id)}
                  >
                    {jug.label}
                    {jug.exclusiveBrand ? ` ★ ${jug.exclusiveBrand}` : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isWater && (
          <fieldset>
            <legend>
              Tipo do garrafão <span className="optional-tag">(opcional)</span>
            </legend>
            <Chips
              variant="grid"
              values={["Padrão", "Indaiá", "Misto (inclui Indaiá)"]}
              value={jugBrand}
              onChange={(v) => setJugBrand(jugBrand === v ? "" : v)}
            />
          </fieldset>
        )}

        {isWater && includesExclusiveJug && (
          <div className="exclusive-form-alert" role="note">
            <strong>★ Troca exclusiva Indaiá:</strong> entregue e receba apenas
            outro garrafão da marca Indaiá.
          </div>
        )}

        {isWater && (
          <div className="form-qty-row">
            <div>
              <span>Quantidade (20L)</span>
              <small className="optional-tag">
                {quantity === 1
                  ? "1 garrafão de 20 litros"
                  : `${quantity} garrafões (${quantity * 20}L)`}
              </small>
            </div>
            <div className="qty-stepper" role="group" aria-label="Quantidade de garrafões">
              <button
                type="button"
                aria-label="Diminuir quantidade"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                −
              </button>
              <b>{quantity}</b>
              <button
                type="button"
                aria-label="Aumentar quantidade"
                disabled={quantity >= 20}
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              >
                +
              </button>
            </div>
          </div>
        )}

        <label>
          <span>
            {isWater && quantity > 1 ? "Valor total (R$)" : "Valor pago (R$)"}
            {unitPricePreview !== null && (
              <small className="unit-price-hint">
                {brl(unitPricePreview)} por garrafão
              </small>
            )}
          </span>
          <input
            inputMode="decimal"
            placeholder="0,00"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9,.]/g, ""))}
          />
        </label>

        <label>
          Data da compra
          <input
            type="date"
            max={today()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>

        <label>
          Fornecedor
          <input
            list="vendors-list"
            placeholder="Digite ou selecione"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
          />
          <datalist id="vendors-list">
            {vendors.map((v) => (
              <option key={v.id} value={v.name} />
            ))}
          </datalist>
        </label>

        {quickVendors.length > 0 && (
          <div className="quick-vendors" aria-label="Fornecedores salvos">
            <span>
              {categoryVendors.length > 0
                ? "Fornecedores salvos:"
                : "Reutilizar fornecedor salvo:"}
            </span>
            <div className="quick-vendor-chips">
              {quickVendors.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={
                    normalizeVendorName(vendor) === normalizeVendorName(v.name)
                      ? "quick-chip active"
                      : "quick-chip"
                  }
                  onClick={() => setVendor(v.name)}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <PaymentMethodField
          mode={mode}
          installments={installments}
          onChangeMode={setMode}
          onChangeInstallments={setInstallments}
          amount={parsedPrice}
          optional
        />

        <label className="form-textarea-row">
          <span>
            Observações <small className="optional-tag">(opcional)</small>
          </span>
          <textarea
            rows={2}
            maxLength={240}
            placeholder={
              isWater
                ? "Ex.: Marca da água, entrega rápida, validade do galão..."
                : "Ex.: Entrega rápida, promoção, lacre conferido..."
            }
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <button type="button" className="primary" onClick={save}>
          {isWater ? "Salvar água 20L" : "Salvar compra"}
        </button>
      </article>
    </section>
  );
}

function History({
  category,
  entries,
  vendors,
  waterSwaps,
  onSaveWaterSwaps,
  refresh,
  notify,
  onExportCsv,
  onExportPdf,
}: {
  category: SupplyCategory;
  entries: Entry[];
  vendors: Vendor[];
  waterSwaps: WaterSwapEvent[];
  onSaveWaterSwaps: (next: WaterSwapEvent[]) => Promise<void>;
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
  onExportCsv: (period: PeriodOption) => void;
  onExportPdf: (period: PeriodOption) => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("1 ano");
  const [sort, setSort] = useState("Data ↓");
  const [edit, setEdit] = useState<Entry | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [waterView, setWaterView] = useState<"swaps" | "purchases">(
    entries.length === 0 && waterSwaps.length > 0 ? "swaps" : "purchases",
  );
  const isWater = category === "water";

  const list = useMemo(() => {
    let a = [...entries];
    if (period !== "Tudo") {
      const d = new Date();
      d.setMonth(d.getMonth() - (period === "6 meses" ? 6 : 12));
      a = a.filter((e) => isValidIsoDate(e.date) && civil(e.date) >= d);
    }
    return a.sort((x, y) =>
      sort === "Data ↓"
        ? y.date.localeCompare(x.date)
        : sort === "Data ↑"
          ? x.date.localeCompare(y.date)
          : sort === "Preço ↓"
            ? getUnitPrice(y) - getUnitPrice(x)
            : getUnitPrice(x) - getUnitPrice(y),
    );
  }, [entries, period, sort]);

  const sortedSwaps = useMemo(() => [...waterSwaps].reverse(), [waterSwaps]);

  const totalUnits = useMemo(
    () => list.reduce((sum, e) => sum + getEntryQuantity(e), 0),
    [list],
  );

  const listTotal = useMemo(
    () => list.reduce((sum, e) => sum + e.price, 0),
    [list],
  );

  const remove = async (e: Entry) => {
    if (await iosConfirm("Excluir esta compra?", true)) {
      await db.delete("entries", e.id!);
      await refresh();
      notify("Compra excluída.");
    }
  };

  const removeSwap = async (swap: WaterSwapEvent) => {
    if (await iosConfirm("Excluir este registro de troca?", true)) {
      await onSaveWaterSwaps(waterSwaps.filter((s) => s.id !== swap.id));
      notify("Troca excluída.");
    }
  };

  const showSwapsTab = isWater && waterView === "swaps";

  return (
    <section className="history-page">
      <div className="title-row">
        <div>
          <h1>{isWater ? "Histórico de Água 20L" : "Histórico de Gás"}</h1>
          <p>
            {showSwapsTab
              ? `${sortedSwaps.length} ${sortedSwaps.length === 1 ? "troca registrada" : "trocas registradas"}`
              : `${list.length} ${list.length === 1 ? "compra exibida" : "compras exibidas"}${isWater && totalUnits > list.length ? ` · ${totalUnits} garrafões` : ""}${list.length > 0 ? ` · ${brl(listTotal)}` : ""}`}
          </p>
        </div>
        {!showSwapsTab && (
          <div className="period-control">
            <Chips
              values={["6 meses", "1 ano", "Tudo"]}
              value={period}
              onChange={(v) => setPeriod(v as PeriodOption)}
            />
          </div>
        )}
      </div>

      {isWater && (
        <div className="filter-strip">
          <Chips
            values={["purchases", "swaps"]}
            value={waterView}
            onChange={(v) => {
              setWaterView(v as "swaps" | "purchases");
              setExpandedKey(null);
            }}
            labels={{
              purchases: `Compras (${entries.length})`,
              swaps: `Trocas (${waterSwaps.length})`,
            }}
          />
        </div>
      )}

      {!showSwapsTab && (
        <div className="filter-strip">
          <Chips
            values={["Data ↓", "Data ↑", "Preço ↓", "Preço ↑"]}
            value={sort}
            onChange={setSort}
            labels={{
              "Data ↓": "Mais recentes",
              "Data ↑": "Mais antigas",
              "Preço ↓": "Maior preço",
              "Preço ↑": "Menor preço",
            }}
          />
        </div>
      )}

      {showSwapsTab ? (
        !sortedSwaps.length ? (
          <Empty
            icon="🔄"
            title="Nenhuma troca de garrafão registrada."
            text="Use o botão Trocar garrafão na aba Início para marcar cada troca."
          />
        ) : (
          <div className="list">
            {sortedSwaps.map((swap) => {
              const rowKey = `swap-${swap.id}`;
              const isExpanded = expandedKey === rowKey;
              return (
                <article
                  className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                  key={rowKey}
                >
                  <div className="energy-row-header">
                    <div className="row-main">
                      <div className="row-title-line">
                        <strong>Entrou: {swap.inJugLabel}</strong>
                        <span className="status-pill status-paid">Troca</span>
                        {swap.durationDays != null && swap.durationDays > 0 && (
                          <span className="status-pill">
                            {swap.durationDays}{" "}
                            {swap.durationDays === 1 ? "dia" : "dias"}
                          </span>
                        )}
                      </div>
                      <span>
                        {brDate(swap.date)}
                        {swap.outJugLabel ? ` · Saiu: ${swap.outJugLabel}` : ""}
                      </span>
                    </div>
                    <div className="row-right">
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
                          aria-label={`Detalhes da troca ${brDate(swap.date)}`}
                        >
                          {isExpanded ? "▴" : "▾"}
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          aria-label="Excluir troca"
                          title="Excluir troca"
                          onClick={() => removeSwap(swap)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="energy-row-detail">
                      <div className="energy-detail-meta">
                        <span>
                          Data: <b>{brDate(swap.date)}</b>
                        </span>
                        <span>
                          Entrou: <b>{swap.inJugLabel}</b>
                        </span>
                        {swap.outJugLabel && (
                          <span>
                            Saiu (vazio): <b>{swap.outJugLabel}</b>
                          </span>
                        )}
                        {swap.durationDays != null && swap.durationDays > 0 && (
                          <span>
                            Duração:{" "}
                            <b>
                              {swap.durationDays}{" "}
                              {swap.durationDays === 1 ? "dia" : "dias"}
                            </b>
                          </span>
                        )}
                      </div>
                      {swap.notes && (
                        <div className="energy-detail-breakdown">
                          <div className="energy-detail-line">
                            <span>Observações</span>
                            <b>{swap.notes}</b>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <>
          {list.length > 0 && (
            <div className="report-bar" aria-label="Exportar relatório do período">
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

          {!list.length ? (
            <Empty
              icon={isWater ? "💧" : "≡"}
              title={
                isWater
                  ? "Nenhuma compra de água 20L encontrada."
                  : "Nenhuma compra encontrada."
              }
            />
          ) : (
            <div className="list">
              {list.map((e) => {
                const qty = getEntryQuantity(e);
                const unitPrice = getUnitPrice(e);
                const rowKey = String(e.id ?? `${e.date}-${e.price}`);
                const isExpanded = expandedKey === rowKey;
                return (
                  <article
                    className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                    key={rowKey}
                  >
                    <div className="energy-row-header">
                      <div className="row-main">
                        <div className="row-title-line">
                          <strong>
                            {e.vendor || (isWater ? "Água 20L" : "Compra de gás")}
                          </strong>
                          {isWater && qty > 1 && (
                            <span className="status-pill">{qty}× 20L</span>
                          )}
                          {isWater && e.jugBrand && (
                            <span className="status-pill status-paid">
                              {e.jugBrand.toLowerCase().includes("indai")
                                ? `★ ${e.jugBrand}`
                                : e.jugBrand}
                            </span>
                          )}
                        </div>
                        <span>
                          {brDate(e.date)}
                          {isWater && qty > 1 ? ` · ${brl(unitPrice)}/un.` : ""}
                          {e.mode ? ` · ${formatPaymentLabel(e.mode, e.installments)}` : ""}
                        </span>
                      </div>
                      <div className="row-right">
                        <b>{brl(e.price)}</b>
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
                            aria-label={`Detalhes da compra ${brDate(e.date)}`}
                          >
                            {isExpanded ? "▴" : "▾"}
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            aria-label="Editar"
                            title="Editar compra"
                            onClick={() => setEdit(e)}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            aria-label="Excluir"
                            title="Excluir compra"
                            onClick={() => remove(e)}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="energy-row-detail">
                        <div className="energy-detail-meta">
                          <span>
                            Data: <b>{brDate(e.date)}</b>
                          </span>
                          <span>
                            Fornecedor:{" "}
                            <b>{e.vendor || "Não informado"}</b>
                          </span>
                          {e.mode && (
                            <span>
                              Pagamento:{" "}
                              <b>{formatPaymentDetail(e.mode, e.installments, e.price)}</b>
                            </span>
                          )}
                          {isWater && e.jugBrand && (
                            <span>
                              Marca: <b>{e.jugBrand}</b>
                            </span>
                          )}
                        </div>
                        <div className="energy-detail-breakdown">
                          <div className="energy-detail-line">
                            <span>Valor total</span>
                            <b>{brl(e.price)}</b>
                          </div>
                          {isWater && (
                            <>
                              <div className="energy-detail-line">
                                <span>Quantidade</span>
                                <b>
                                  {qty} {qty === 1 ? "garrafão 20L" : "garrafões 20L"}
                                </b>
                              </div>
                              <div className="energy-detail-line">
                                <span>Preço unitário</span>
                                <b>{brl(unitPrice)}</b>
                              </div>
                            </>
                          )}
                          {e.notes && (
                            <div className="energy-detail-line">
                              <span>Observações</span>
                              <b>{e.notes}</b>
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
        </>
      )}

      {edit && (
        <EditEntry
          entry={edit}
          vendors={vendors}
          notify={notify}
          close={() => setEdit(null)}
          done={async () => {
            await refresh();
            setEdit(null);
            notify("Compra atualizada.");
          }}
        />
      )}
    </section>
  );
}

function EditEntry({
  entry,
  vendors,
  notify,
  close,
  done,
}: {
  entry: Entry;
  vendors: Vendor[];
  notify: (s: string, e?: boolean) => void;
  close: () => void;
  done: () => void;
}) {
  const [itemCategory, setItemCategory] = useState<SupplyCategory>(
    getEntryCategory(entry),
  );
  const [date, setDate] = useState(entry.date);
  const [price, setPrice] = useState(String(entry.price).replace(".", ","));
  const [quantity, setQuantity] = useState(getEntryQuantity(entry));
  const [jugBrand, setJugBrand] = useState(entry.jugBrand || "");
  const [mode, setMode] = useState(entry.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(entry.mode, entry.installments),
  );
  const [vendor, setVendor] = useState(entry.vendor);
  const [notes, setNotes] = useState(entry.notes || "");
  const isWater = itemCategory === "water";

  return (
    <div className="modal">
      <article>
        <h2>Editar compra</h2>
        <fieldset>
          <legend>Produto</legend>
          <Chips
            variant="grid"
            values={["gas", "water"]}
            value={itemCategory}
            onChange={(v) => {
              const next = v as SupplyCategory;
              setItemCategory(next);
              if (next === "gas") setQuantity(1);
            }}
            labels={{ gas: "Gás", water: "Água 20L" }}
          />
        </fieldset>
        {isWater && (
          <div className="modal-qty-row">
            <span>Quantidade (20L)</span>
            <div className="qty-stepper" role="group" aria-label="Quantidade de garrafões">
              <button
                type="button"
                aria-label="Diminuir quantidade"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                −
              </button>
              <b>{quantity}</b>
              <button
                type="button"
                aria-label="Aumentar quantidade"
                disabled={quantity >= 20}
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              >
                +
              </button>
            </div>
          </div>
        )}
        {isWater && (
          <fieldset>
            <legend>
              Tipo do garrafão <span className="optional-tag">(opcional)</span>
            </legend>
            <Chips
              variant="grid"
              values={["Padrão", "Indaiá", "Misto (inclui Indaiá)"]}
              value={jugBrand}
              onChange={(v) => setJugBrand(jugBrand === v ? "" : v)}
            />
          </fieldset>
        )}
        <label>
          {isWater && quantity > 1 ? "Valor total (R$)" : "Valor pago (R$)"}
          <input
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9,.]/g, ""))}
          />
        </label>
        <label>
          Data da compra
          <input
            type="date"
            max={today()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          Fornecedor
          <input
            list="edit-vendors-list"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
          />
          <datalist id="edit-vendors-list">
            {vendors.map((v) => (
              <option key={v.id} value={v.name} />
            ))}
          </datalist>
        </label>
        <PaymentMethodField
          mode={mode}
          installments={installments}
          onChangeMode={setMode}
          onChangeInstallments={setInstallments}
          amount={Number(price.replace(",", "."))}
          optional
        />
        <label>
          <span>
            Observações <small className="optional-tag">(opcional)</small>
          </span>
          <textarea
            rows={2}
            maxLength={240}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              const p = Number(price.replace(",", "."));
              const vendorName = vendor.trim();
              const safeQty = isWater
                ? Math.max(1, Math.min(20, Math.round(quantity)))
                : 1;
              if (
                !isValidIsoDate(date) ||
                date > today() ||
                !Number.isFinite(p) ||
                p <= 0 ||
                !vendorName
              ) {
                return notify(
                  "Informe valor pago, data válida e fornecedor.",
                  true,
                );
              }
              const cleanNotes = notes.trim();
              const safeInstallments = normalizeInstallments(mode, installments);
              const updated: Entry = {
                ...entry,
                date,
                price: p,
                mode,
                vendor: vendorName,
                category: itemCategory,
              };
              if (safeInstallments !== undefined) {
                updated.installments = safeInstallments;
              } else {
                delete updated.installments;
              }
              if (isWater) {
                updated.quantity = safeQty;
                if (jugBrand.trim()) {
                  updated.jugBrand = jugBrand.trim();
                } else {
                  delete updated.jugBrand;
                }
              } else {
                delete updated.quantity;
                delete updated.jugBrand;
              }
              if (cleanNotes) {
                updated.notes = cleanNotes;
              } else {
                delete updated.notes;
              }
              await db.put("entries", updated);

              const existingVendor = vendors.find(
                (v) =>
                  normalizeVendorName(v.name) ===
                  normalizeVendorName(vendorName),
              );
              if (!existingVendor) {
                await db.put("vendors", {
                  name: vendorName,
                  phone: "",
                  contactType: "whatsapp",
                  supplies: itemCategory,
                });
              } else if (!vendorSupportsCategory(existingVendor, itemCategory)) {
                await db.put("vendors", {
                  ...existingVendor,
                  supplies: "both",
                });
              }
              done();
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}

function Vendors({
  category,
  entries,
  vendors,
  refresh,
  notify,
}: {
  category: SupplyCategory;
  entries: Entry[];
  vendors: Vendor[];
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
}) {
  const isWater = category === "water";
  const [period, setPeriod] = useState<PeriodOption>("1 ano");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState<Vendor["contactType"]>("whatsapp");
  const [supplies, setSupplies] = useState<VendorSupplies>(category);
  const [sellsIndaia, setSellsIndaia] = useState(false);
  const [edit, setEdit] = useState<Vendor | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const referenceDate = today();
  const comparison = useMemo(
    () =>
      computeVendorComparison(
        entries,
        vendors,
        period,
        referenceDate,
        category,
      ),
    [entries, vendors, period, referenceDate, category],
  );

  const periodSubtitle =
    period === "6 meses"
      ? "últimos 6 meses"
      : period === "1 ano"
        ? "último ano"
        : "todo o histórico";

  const save = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      return notify("Informe o nome do fornecedor.", true);
    }
    const existing = vendors.find(
      (v) => normalizeVendorName(v.name) === normalizeVendorName(cleanName),
    );
    if (existing) {
      if (!vendorSupportsCategory(existing, category)) {
        await db.put("vendors", {
          ...existing,
          phone: phone.trim() || existing.phone,
          contactType: type,
          supplies: "both",
          ...(sellsIndaia ? { sellsIndaia: true } : {}),
        });
        setName("");
        setPhone("");
        setSellsIndaia(false);
        await refresh();
        return notify("Fornecedor atualizado para Gás e Água 20L.");
      }
      return notify("Este fornecedor já está cadastrado.", true);
    }

    await db.put("vendors", {
      name: cleanName,
      phone: phone.trim(),
      contactType: type,
      supplies,
      ...(supplies !== "gas" && sellsIndaia ? { sellsIndaia: true } : {}),
    });
    setName("");
    setPhone("");
    setSellsIndaia(false);
    await refresh();
    notify("Fornecedor adicionado.");
  };

  return (
    <section className="vendors-page">
      <div className="title-row">
        <div>
          <h1>Fornecedores</h1>
          <p>
            {isWater
              ? "Compare preços por garrafão 20L e gerencie contatos"
              : "Cadastre contatos e compare seus preços registrados"}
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

      {comparison.lowestPrice !== null && (
        <article
          className="best-vendor-card"
          aria-label="Menor preço registrado no período"
        >
          <div>
            <span className="eyebrow">◆ MENOR PREÇO NOS SEUS REGISTROS</span>
            <strong>
              {brl(comparison.lowestPrice)}
              {isWater ? "/un." : ""}
            </strong>
            <p>
              {comparison.lowestVendorNames.join(", ")} · {periodSubtitle}
            </p>
          </div>
          <small>
            {isWater
              ? "Comparação do preço unitário por garrafão 20L baseada exclusivamente nas suas compras."
              : "Comparação baseada exclusivamente nas compras registradas por você neste período."}
          </small>
        </article>
      )}

      <article className="panel vendor-form">
        <input
          placeholder="Nome do fornecedor"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          type="tel"
          placeholder="Telefone (opcional)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Chips
          variant="grid"
          values={["whatsapp", "phone", "app"]}
          value={type}
          onChange={(v) => setType(v as Vendor["contactType"])}
          labels={{ whatsapp: "WhatsApp", phone: "Telefone", app: "App" }}
        />
        <Chips
          variant="grid"
          values={["gas", "water", "both"]}
          value={supplies}
          onChange={(v) => setSupplies(v as VendorSupplies)}
          labels={{ gas: "Gás", water: "Água 20L", both: "Ambos" }}
        />
        {supplies !== "gas" && (
          <button
            type="button"
            className={
              sellsIndaia
                ? "vendor-indaia-toggle active"
                : "vendor-indaia-toggle"
            }
            onClick={() => setSellsIndaia((prev) => !prev)}
          >
            {sellsIndaia ? "★ Trabalha com Indaiá" : "Trabalha com Indaiá?"}
          </button>
        )}
        <button type="button" className="primary" onClick={save}>
          Adicionar
        </button>
      </article>

      {!comparison.items.length ? (
        <Empty
          icon={isWater ? "💧" : "▣"}
          title={
            isWater
              ? "Nenhum fornecedor de água 20L cadastrado."
              : "Nenhum fornecedor cadastrado."
          }
          text={
            isWater
              ? "Adicione um fornecedor acima (ou marque um distribuidor de gás como Ambos)."
              : "Adicione um fornecedor acima ou registre uma compra para começar a comparar preços."
          }
        />
      ) : (
        <div className="list">
          {comparison.items.map((item) => {
            const v = item.vendor;
            const isExpanded = expandedKey === item.normalizedName;
            const contactHref =
              v?.phone && v.contactType !== "app"
                ? v.contactType === "whatsapp"
                  ? `https://wa.me/55${v.phone.replace(/\D/g, "")}`
                  : `tel:${v.phone.replace(/\D/g, "")}`
                : null;

            return (
              <article className="vendor-card" key={item.normalizedName}>
                <div className="vendor-top">
                  <div className="vendor-info">
                    <div className="vendor-name-row">
                      <strong>{item.name}</strong>
                      {v && getVendorSupplies(v) === "both" && (
                        <span className="vendor-supply-pill">Gás e Água</span>
                      )}
                      {isWater && v?.sellsIndaia && (
                        <span className="vendor-indaia-pill">
                          ★ Troca Indaiá
                        </span>
                      )}
                      {item.isLowestRegistered && (
                        <span className="vendor-best-pill">
                          Menor preço registrado
                        </span>
                      )}
                    </div>
                    <span>
                      {v?.phone || "Sem telefone cadastrado"}
                      {item.purchaseCount > 0
                        ? ` · ${item.purchaseCount} ${item.purchaseCount === 1 ? "compra" : "compras"}`
                        : " · Sem compras no período"}
                    </span>
                  </div>

                  <div className="vendor-actions">
                    {contactHref && v && (
                      <a href={contactHref} aria-label={`Contatar ${item.name}`}>
                        {v.contactType === "whatsapp" ? "WhatsApp" : "Ligar"}
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label={`Editar ${item.name}`}
                      onClick={() =>
                        setEdit(
                          v ?? {
                            name: item.name,
                            phone: "",
                            contactType: "whatsapp",
                            supplies: category,
                          },
                        )
                      }
                    >
                      ✎
                    </button>
                  </div>
                </div>

                {item.purchaseCount > 0 &&
                  item.minPrice !== null &&
                  item.averagePrice !== null &&
                  item.lastPrice !== null && (
                    <>
                      <div className="vendor-prices">
                        <div>
                          <span>Menor</span>
                          <b>{brl(item.minPrice)}</b>
                        </div>
                        <div>
                          <span>Médio</span>
                          <b>{brl(item.averagePrice)}</b>
                        </div>
                        <div>
                          <span>Último</span>
                          <b>{brl(item.lastPrice)}</b>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="vendor-history-toggle"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedKey(
                            isExpanded ? null : item.normalizedName,
                          )
                        }
                      >
                        {isExpanded
                          ? "Ocultar histórico de preços"
                          : `Ver histórico de preços (${item.purchaseCount})`}
                      </button>

                      {isExpanded && (
                        <div className="vendor-history">
                          {item.history.map((h, idx) => {
                            const qty = getEntryQuantity(h);
                            return (
                              <div
                                className="vendor-history-row"
                                key={h.id ?? `${h.date}-${idx}`}
                              >
                                <div>
                                  <span>{brDate(h.date)}</span>
                                  {isWater && qty > 1 && (
                                    <small>
                                      {qty}× 20L ({brl(h.price)} total)
                                    </small>
                                  )}
                                  {h.mode && <small>{h.mode}</small>}
                                  {h.notes && <small>{h.notes}</small>}
                                </div>
                                <b>
                                  {brl(getUnitPrice(h))}
                                  {isWater && qty > 1 ? "/un." : ""}
                                </b>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
              </article>
            );
          })}
        </div>
      )}

      {edit && (
        <EditVendor
          vendor={edit}
          entries={entries}
          notify={notify}
          close={() => setEdit(null)}
          done={async (msg) => {
            await refresh();
            setEdit(null);
            notify(msg);
          }}
        />
      )}
    </section>
  );
}

function EditVendor({
  vendor,
  entries,
  notify,
  close,
  done,
}: {
  vendor: Vendor;
  entries: Entry[];
  notify: (s: string, e?: boolean) => void;
  close: () => void;
  done: (message: string) => void;
}) {
  const [name, setName] = useState(vendor.name);
  const [phone, setPhone] = useState(vendor.phone);
  const [type, setType] = useState<Vendor["contactType"]>(vendor.contactType);
  const [supplies, setSupplies] = useState<VendorSupplies>(
    getVendorSupplies(vendor),
  );
  const [sellsIndaia, setSellsIndaia] = useState(Boolean(vendor.sellsIndaia));

  return (
    <div className="modal">
      <article>
        <h2>{vendor.id ? "Editar fornecedor" : "Salvar contato do fornecedor"}</h2>
        <label>
          Nome
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Telefone (opcional)
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <fieldset>
          <legend>Contato</legend>
          <Chips
            variant="grid"
            values={["whatsapp", "phone", "app"]}
            value={type}
            onChange={(v) => setType(v as Vendor["contactType"])}
            labels={{ whatsapp: "WhatsApp", phone: "Telefone", app: "App" }}
          />
        </fieldset>
        <fieldset>
          <legend>Fornece</legend>
          <Chips
            variant="grid"
            values={["gas", "water", "both"]}
            value={supplies}
            onChange={(v) => setSupplies(v as VendorSupplies)}
            labels={{ gas: "Gás", water: "Água 20L", both: "Ambos" }}
          />
        </fieldset>
        {supplies !== "gas" && (
          <fieldset>
            <legend>Troca garrafão Indaiá?</legend>
            <Chips
              variant="grid"
              values={["yes", "no"]}
              value={sellsIndaia ? "yes" : "no"}
              onChange={(v) => setSellsIndaia(v === "yes")}
              labels={{ yes: "★ Sim, Indaiá", no: "Não" }}
            />
          </fieldset>
        )}
        <div className="actions">
          {vendor.id && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (await iosConfirm("Excluir este fornecedor?", true)) {
                  await db.delete("vendors", vendor.id!);
                  done("Fornecedor excluído.");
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
              const cleanName = name.trim();
              if (!cleanName) {
                return notify("Informe o nome do fornecedor.", true);
              }
              const oldKey = normalizeVendorName(vendor.name);
              const payload: Vendor = {
                ...(vendor.id ? { id: vendor.id } : {}),
                name: cleanName,
                phone: phone.trim(),
                contactType: type,
                supplies,
                ...(supplies !== "gas" && sellsIndaia
                  ? { sellsIndaia: true }
                  : {}),
              };
              await db.put("vendors", payload);

              // Se renomear o fornecedor, atualiza o vínculo nas compras registradas.
              if (oldKey !== normalizeVendorName(cleanName)) {
                const matching = entries.filter(
                  (e) => normalizeVendorName(e.vendor) === oldKey,
                );
                for (const item of matching) {
                  await db.put("entries", { ...item, vendor: cleanName });
                }
              }
              done("Fornecedor atualizado.");
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}

function Empty({
  icon,
  title,
  text,
  actionLabel,
  onAction,
}: {
  icon: string;
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty">
      <span>{icon}</span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {actionLabel && onAction && (
        <button type="button" className="primary empty-cta" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
