"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from "react";
import {
  buildPrintableReportHtml,
  buildReminderIcs,
  buildReportCsv,
  computeConsumptionStats,
  computeFinancialMetrics,
  computeGasForecast,
  computeSavingsComparison,
  computeVendorComparison,
  evaluateReminder,
  filterEntriesByCategory,
  filterEntriesByPeriod,
  getEntryCategory,
  getEntryQuantity,
  getTodayIso,
  getUnitPrice,
  getVendorSupplies,
  isValidIsoDate,
  normalizeVendorName,
  parseCivilDate,
  vendorSupportsCategory,
  type GasEntry,
  type GasVendor,
  type PeriodOption,
  type ReminderSettings,
  type SupplyCategory,
  type VendorSupplies,
} from "@/lib/gas-metrics";

type Entry = GasEntry;
type Vendor = GasVendor;

type Tab = "dashboard" | "add" | "history" | "vendors" | "settings";
type Theme = "auto" | "light" | "dark";

const MODES = ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito"];
const BASE_PATH = "/controle-do-gas-pwa";

const db = {
  open: () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("gastracker", 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("entries")) {
          database.createObjectStore("entries", {
            keyPath: "id",
            autoIncrement: true,
          });
        }
        if (!database.objectStoreNames.contains("vendors")) {
          database.createObjectStore("vendors", {
            keyPath: "id",
            autoIncrement: true,
          });
        }
        if (!database.objectStoreNames.contains("settings")) {
          database.createObjectStore("settings", { keyPath: "key" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }),

  all: async <T,>(store: string) => {
    const database = await db.open();
    return new Promise<T[]>((resolve, reject) => {
      const request = database.transaction(store).objectStore(store).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  put: async (store: string, value: object) => {
    const database = await db.open();
    return new Promise<void>((resolve, reject) => {
      const request = database
        .transaction(store, "readwrite")
        .objectStore(store)
        .put(value);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  delete: async (store: string, id: IDBValidKey) => {
    const database = await db.open();
    return new Promise<void>((resolve, reject) => {
      const request = database
        .transaction(store, "readwrite")
        .objectStore(store)
        .delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  replace: async (
    entries: Entry[],
    vendors: Vendor[],
    settings?: {
      theme?: Theme;
      reminder?: ReminderSettings;
      waterReminder?: ReminderSettings;
    },
  ) => {
    const database = await db.open();
    return new Promise<void>((resolve, reject) => {
      const tx = database.transaction(
        ["entries", "vendors", "settings"],
        "readwrite",
      );
      const es = tx.objectStore("entries");
      const vs = tx.objectStore("vendors");
      const ss = tx.objectStore("settings");

      es.clear();
      vs.clear();
      entries.forEach((e) => es.put(e));
      vendors.forEach((v) => vs.put(v));
      if (settings?.theme) {
        ss.put({ key: "theme", value: settings.theme });
      }
      if (settings?.reminder) {
        ss.put({ key: "reminder", value: settings.reminder });
      }
      if (settings?.waterReminder) {
        ss.put({ key: "waterReminder", value: settings.waterReminder });
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};

const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(n);

const brDate = (iso: string) => (iso ? iso.split("-").reverse().join("/") : "");

const shortBrDate = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
};

const today = () => getTodayIso();

const civil = (s: string) => parseCivilDate(s);

const download = (name: string, text: string, type: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};

const printHtmlReport = (html: string) => {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.srcdoc = html;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  };
  document.body.appendChild(iframe);
};

const DEFAULT_REMINDER: ReminderSettings = { enabled: true, leadDays: 7 };
const DEFAULT_WATER_REMINDER: ReminderSettings = { enabled: true, leadDays: 2 };
const REMINDER_LEAD_OPTIONS = ["3", "5", "7", "10", "15"];
const WATER_REMINDER_LEAD_OPTIONS = ["1", "2", "3", "5", "7"];

function CategoryIcon({
  category,
  size = 16,
}: {
  category: SupplyCategory;
  size?: number;
}) {
  if (category === "water") {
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
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
      </svg>
    );
  }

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
      <path d="M12 2c.5 3.5-2.5 5.5-2.5 8.5a2.5 2.5 0 0 0 5 0c0-1-.3-2-1-3 2.5 1.5 4.5 4.3 4.5 7.5a6 6 0 1 1-12 0c0-3.8 2.6-6.8 6-13Z" />
    </svg>
  );
}

const iosConfirm = (message: string, destructive = false) =>
  new Promise<boolean>((resolve) => {
    const sheet = document.createElement("div");
    sheet.className = "modal confirm-sheet";

    const card = document.createElement("article");
    const title = document.createElement("h2");
    const actions = document.createElement("div");

    title.textContent = message;
    actions.className = "actions";

    const cancel = document.createElement("button");
    const confirmButton = document.createElement("button");
    cancel.textContent = "Cancelar";
    confirmButton.textContent = "Confirmar";
    if (destructive) confirmButton.className = "danger";

    const finish = (result: boolean) => {
      sheet.remove();
      resolve(result);
    };

    cancel.onclick = () => finish(false);
    confirmButton.onclick = () => finish(true);
    sheet.onclick = (e) => {
      if (e.target === sheet) finish(false);
    };

    actions.append(cancel, confirmButton);
    card.append(title, actions);
    sheet.append(card);
    document.body.append(sheet);
    confirmButton.focus();
  });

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

const PERIOD_ORDER: PeriodOption[] = ["6 meses", "1 ano", "Tudo"];

function shiftedPeriod(period: PeriodOption, direction: 1 | -1): PeriodOption {
  const index = Math.max(0, PERIOD_ORDER.indexOf(period));
  return PERIOD_ORDER[
    (index + direction + PERIOD_ORDER.length) % PERIOD_ORDER.length
  ];
}

function usePeriodSwipe(
  period: PeriodOption,
  setPeriod: (value: PeriodOption) => void,
) {
  const start = useRef<{ x: number; y: number } | null>(null);

  return {
    onTouchStart: (event: ReactTouchEvent<HTMLElement>) => {
      if (
        event.touches.length !== 1 ||
        (event.target as HTMLElement).closest("input, select, textarea")
      ) {
        start.current = null;
        return;
      }
      const touch = event.touches[0];
      start.current = { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd: (event: ReactTouchEvent<HTMLElement>) => {
      const origin = start.current;
      start.current = null;
      if (!origin || event.changedTouches.length !== 1) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      if (Math.abs(dx) < 56 || Math.abs(dx) <= Math.abs(dy) * 1.3) return;
      setPeriod(shiftedPeriod(period, dx < 0 ? 1 : -1));
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}

function Chips({
  values,
  value,
  onChange,
  labels,
}: {
  values: string[];
  value: string;
  onChange: (v: string) => void;
  labels?: Record<string, string>;
}) {
  return (
    <div className="chips">
      {values.map((v) => (
        <button
          key={v}
          type="button"
          className={value === v ? "chip active" : "chip"}
          onClick={() => onChange(v)}
        >
          {labels?.[v] ?? v}
        </button>
      ))}
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [category, setCategory] = useState<SupplyCategory>("gas");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [theme, setTheme] = useState<Theme>("auto");
  const [reminder, setReminder] = useState<ReminderSettings>(DEFAULT_REMINDER);
  const [waterReminder, setWaterReminder] = useState<ReminderSettings>(
    DEFAULT_WATER_REMINDER,
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setEntries(await db.all<Entry>("entries"));
    setVendors(await db.all<Vendor>("vendors"));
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
        if (savedCategory === "gas" || savedCategory === "water") {
          setCategory(savedCategory);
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
      } catch {
        setMessage("Não foi possível abrir o armazenamento local.");
        setError(true);
      } finally {
        setReady(true);
      }
    })();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, {
        scope: `${BASE_PATH}/`,
      });
    }
  }, []);

  const gasEntries = useMemo(
    () => filterEntriesByCategory(entries, "gas"),
    [entries],
  );
  const waterEntries = useMemo(
    () => filterEntriesByCategory(entries, "water"),
    [entries],
  );
  const activeEntries = category === "water" ? waterEntries : gasEntries;
  const activeReminder = category === "water" ? waterReminder : reminder;

  const gasReminderAlert = useMemo(() => {
    const forecast = computeGasForecast(gasEntries, today());
    return evaluateReminder(forecast, reminder, "gas").active;
  }, [gasEntries, reminder]);

  const waterReminderAlert = useMemo(() => {
    const forecast = computeGasForecast(waterEntries, today());
    return evaluateReminder(forecast, waterReminder, "water").active;
  }, [waterEntries, waterReminder]);

  useEffect(() => {
    if (!ready) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const checks: Array<{
      cat: SupplyCategory;
      list: Entry[];
      settings: ReminderSettings;
    }> = [
      { cat: "gas", list: gasEntries, settings: reminder },
      { cat: "water", list: waterEntries, settings: waterReminder },
    ];

    for (const check of checks) {
      if (!check.settings.enabled) continue;
      const forecast = computeGasForecast(check.list, today());
      const evaluated = evaluateReminder(forecast, check.settings, check.cat);
      if (!evaluated.active || !forecast.nextEstimatedDate) continue;

      const dedupKey = `${check.cat}_notif_${today()}_${forecast.nextEstimatedDate}`;
      if (sessionStorage.getItem(dedupKey)) continue;
      sessionStorage.setItem(dedupKey, "1");

      try {
        new Notification(evaluated.title, {
          body: evaluated.detail,
          icon: `${BASE_PATH}/icons/icon-192.png`,
        });
      } catch {
        // Alguns ambientes PWA bloqueiam new Notification() fora de SW; o aviso no app continua ativo.
      }
    }
  }, [ready, gasEntries, waterEntries, reminder, waterReminder]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.category = category;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const syncThemeColor = () => {
      const isLight = theme === "light" || (theme === "auto" && media.matches);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        const bgColor =
          category === "water"
            ? isLight
              ? "#edf4fa"
              : "#091017"
            : isLight
              ? "#eef4f1"
              : "#0a0f0d";
        meta.setAttribute("content", bgColor);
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
    window.setTimeout(() => setMessage(""), 1800);
  };

  const selectCategory = async (next: SupplyCategory) => {
    setCategory(next);
    try {
      await db.put("settings", { key: "category", value: next });
    } catch {
      // Ignora erro ao persistir aba ativa.
    }
  };

  const saveTheme = async (t: Theme) => {
    setTheme(t);
    await db.put("settings", { key: "theme", value: t });
  };

  const saveReminder = async (next: ReminderSettings) => {
    if (category === "water") {
      setWaterReminder(next);
      await db.put("settings", { key: "waterReminder", value: next });
    } else {
      setReminder(next);
      await db.put("settings", { key: "reminder", value: next });
    }
  };

  const exportReportCsv = (period: PeriodOption) => {
    const csv = buildReportCsv(activeEntries, vendors, period, today(), category);
    const slug = period.toLowerCase().replace(/\s+/g, "-");
    const prefix = category === "water" ? "relatorio_agua_20l" : "relatorio_controle_gas";
    download(
      `${prefix}_${slug}_${today()}.csv`,
      csv,
      "text/csv;charset=utf-8",
    );
    notify("Planilha Excel (.csv) exportada.");
  };

  const exportReportPdf = (period: PeriodOption) => {
    const html = buildPrintableReportHtml(
      activeEntries,
      vendors,
      period,
      today(),
      category,
    );
    printHtmlReport(html);
    notify("Abrindo relatório para salvar em PDF.");
  };

  const downloadCalendarReminder = () => {
    const forecast = computeGasForecast(activeEntries, today());
    const ics = buildReminderIcs(forecast, activeReminder.leadDays, category);
    if (!ics) {
      return notify(
        "Registre compras em pelo menos 2 datas para gerar um lembrete.",
        true,
      );
    }
    const prefix = category === "water" ? "lembrete_agua_20l" : "lembrete_gas";
    download(
      `${prefix}_${forecast.nextEstimatedDate}.ics`,
      ics,
      "text/calendar;charset=utf-8",
    );
    notify("Lembrete (.ics) pronto para adicionar ao calendário.");
  };

  const exportJson = () =>
    download(
      `gastracker_backup_${today()}.json`,
      JSON.stringify(
        {
          format: "gastracker-backup",
          version: 1,
          exportedAt: new Date().toISOString(),
          entries,
          vendors,
          settings: { theme, reminder, waterReminder },
        },
        null,
        2,
      ),
      "application/json",
    );

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (
        data.format !== "gastracker-backup" ||
        data.version !== 1 ||
        !Array.isArray(data.entries) ||
        !Array.isArray(data.vendors)
      ) {
        throw new Error();
      }

      const confirmed = await iosConfirm(
        `Restaurar ${data.entries.length} compras e ${data.vendors.length} fornecedores? Os dados atuais serão substituídos.`,
        true,
      );
      if (!confirmed) return;

      await db.replace(data.entries, data.vendors, data.settings);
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
      await refresh();
      notify("Backup restaurado com sucesso.");
    } catch {
      notify("Arquivo de backup inválido ou incompatível.", true);
    }
  };

  if (!ready) {
    return <main className="loading">Abrindo Controle do Gás…</main>;
  }

  const navLabels: Record<Tab, { full: string; short: string }> = {
    dashboard: { full: "Início", short: "Início" },
    add: { full: "Registrar compra", short: "Registrar" },
    history: { full: "Histórico", short: "Histórico" },
    vendors: { full: "Fornecedores", short: "Fornecedores" },
    settings: { full: "Ajustes", short: "Ajustes" },
  };

  return (
    <div className="app-shell" data-category={category}>
      <header>
        <div className="brand">
          <span className="flame">
            <CategoryIcon category={category} size={18} />
          </span>
          <div>
            <strong>Controle do Gás</strong>
            <small>
              {category === "water"
                ? "Água 20L · Seu consumo, sem surpresas"
                : "Gás & Água 20L · Sem surpresas"}
            </small>
          </div>
        </div>
        <span className="local-pill">● Dados neste aparelho</span>
      </header>

      <main className="content">
        <div
          className="category-bar"
          role="tablist"
          aria-label="Selecionar produto"
        >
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
            <span>Água 20L</span>
            {waterReminderAlert && category !== "water" && (
              <i className="category-alert-dot" aria-label="Lembrete ativo" />
            )}
          </button>
        </div>

        <Message text={message} error={error} />
        {tab === "dashboard" && (
          <Dashboard
            category={category}
            entries={activeEntries}
            reminder={activeReminder}
            onNavigate={setTab}
            onDownloadCalendar={downloadCalendarReminder}
          />
        )}
        {tab === "add" && (
          <Add
            key={`add-${category}`}
            category={category}
            entries={activeEntries}
            vendors={vendors}
            refresh={refresh}
            notify={notify}
          />
        )}
        {tab === "history" && (
          <History
            category={category}
            entries={activeEntries}
            vendors={vendors}
            refresh={refresh}
            notify={notify}
            onExportCsv={exportReportCsv}
            onExportPdf={exportReportPdf}
          />
        )}
        {tab === "vendors" && (
          <Vendors
            key={`vendors-${category}`}
            category={category}
            entries={entries}
            vendors={vendors}
            refresh={refresh}
            notify={notify}
          />
        )}
        {tab === "settings" && (
          <Settings
            category={category}
            allEntries={entries}
            entries={activeEntries}
            vendors={vendors}
            theme={theme}
            setTheme={saveTheme}
            reminder={activeReminder}
            setReminder={saveReminder}
            onDownloadCalendar={downloadCalendarReminder}
            onExportCsv={exportReportCsv}
            onExportPdf={exportReportPdf}
            exportJson={exportJson}
            importRef={importRef}
            notify={notify}
            refresh={refresh}
          />
        )}
      </main>

      <nav aria-label="Navegação principal">
        {(["dashboard", "add", "history", "vendors", "settings"] as Tab[]).map(
          (t) => (
            <button
              key={t}
              type="button"
              aria-label={navLabels[t].full}
              aria-current={tab === t ? "page" : undefined}
              title={navLabels[t].full}
              className={tab === t ? "selected" : ""}
              onClick={() => setTab(t)}
            >
              <Icon name={t} />
            </button>
          ),
        )}
      </nav>

      <input
        ref={importRef}
        hidden
        type="file"
        accept="application/json,.json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importJson(f);
          e.target.value = "";
        }}
      />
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
  const [period, setPeriod] = useState<PeriodOption>("Tudo");
  const swipeHandlers = usePeriodSwipe(period, setPeriod);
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
    () => computeFinancialMetrics(filtered),
    [filtered],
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
    <section className="dashboard" {...swipeHandlers}>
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
          <span className="swipe-hint">Deslize para trocar o período</span>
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
                ? `${forecast.estimatedLevel}%`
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
          sub={lastPurchaseSub}
        />
        <Metric
          label="Total gasto"
          value={metrics.count > 0 ? brl(metrics.totalSpent) : "—"}
          sub={totalSpentSub}
        />
        <Metric
          label={isWater ? "Preço médio (20L)" : "Preço médio"}
          value={metrics.averagePrice !== null ? brl(metrics.averagePrice) : "—"}
          sub={avgPriceSub}
        />
        <Metric
          label="Gasto mensal estimado"
          value={
            stats.estimatedMonthlySpend !== null
              ? brl(stats.estimatedMonthlySpend)
              : "—"
          }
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
          sub={intervalSub}
        />
        <Metric
          label="Variação de preço"
          value={variationValue}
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
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
}) {
  return (
    <article className="metric">
      <span>{label}</span>
      <strong className={tone}>{value}</strong>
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
          <b>{brl(min)}</b>
        </div>
        <div>
          <span>Média</span>
          <b>{brl(avgPrice)}</b>
        </div>
        <div>
          <span>Maior</span>
          <b>{brl(max)}</b>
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
  const [date, setDate] = useState(today());
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [mode, setMode] = useState("");
  const [vendor, setVendor] = useState("");
  const [notes, setNotes] = useState("");

  const categoryVendors = useMemo(
    () => vendors.filter((v) => vendorSupportsCategory(v, category)),
    [vendors, category],
  );
  const quickVendors = categoryVendors.length > 0 ? categoryVendors : vendors;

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
    const record: Entry = {
      date,
      price: p,
      mode,
      vendor: vendorName,
      category,
      ...(isWater ? { quantity: safeQty } : {}),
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
      });
    } else if (!vendorSupportsCategory(existingVendor, category)) {
      await db.put("vendors", {
        ...existingVendor,
        supplies: "both",
      });
    }

    await refresh();
    setPrice("");
    setQuantity(1);
    setMode("");
    setVendor("");
    setNotes("");
    notify(
      isWater
        ? "Compra de água 20L registrada com sucesso."
        : "Compra registrada com sucesso.",
    );
  };

  return (
    <section className="form-page">
      <h1>Registrar compra</h1>
      <p>
        {isWater
          ? "Registre a reposição de garrafões de água 20L"
          : "Registre a troca do seu botijão de forma rápida"}
      </p>

      <article className="panel form">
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

        <fieldset>
          <legend>
            Forma de pagamento <span className="optional-tag">(opcional)</span>
          </legend>
          <Chips
            values={MODES}
            value={mode}
            onChange={(v) => setMode(mode === v ? "" : v)}
          />
        </fieldset>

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
  refresh,
  notify,
  onExportCsv,
  onExportPdf,
}: {
  category: SupplyCategory;
  entries: Entry[];
  vendors: Vendor[];
  refresh: () => Promise<void>;
  notify: (s: string, e?: boolean) => void;
  onExportCsv: (period: PeriodOption) => void;
  onExportPdf: (period: PeriodOption) => void;
}) {
  const [period, setPeriod] = useState<PeriodOption>("Tudo");
  const swipeHandlers = usePeriodSwipe(period, setPeriod);
  const [sort, setSort] = useState("Data ↓");
  const [edit, setEdit] = useState<Entry | null>(null);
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

  const totalUnits = useMemo(
    () => list.reduce((sum, e) => sum + getEntryQuantity(e), 0),
    [list],
  );

  const remove = async (e: Entry) => {
    if (await iosConfirm("Excluir esta compra?", true)) {
      await db.delete("entries", e.id!);
      await refresh();
      notify("Compra excluída.");
    }
  };

  return (
    <section className="history-page" {...swipeHandlers}>
      <div className="title-row">
        <div>
          <h1>Histórico</h1>
          <p>
            {list.length}{" "}
            {list.length === 1 ? "compra encontrada" : "compras encontradas"}
            {isWater && totalUnits > list.length
              ? ` · ${totalUnits} garrafões 20L`
              : ""}
          </p>
        </div>
        <div className="filters">
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={period}
            onChange={(v) => setPeriod(v as PeriodOption)}
          />
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {["Data ↓", "Data ↑", "Preço ↓", "Preço ↑"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <span className="swipe-hint">Deslize para trocar o período</span>
        </div>
      </div>

      {list.length > 0 && (
        <div className="report-bar" aria-label="Exportar relatório do período">
          <span>
            Exportar {isWater ? "Água 20L" : "Gás"} ({period}):
          </span>
          <div className="report-bar-actions">
            <button type="button" onClick={() => onExportPdf(period)}>
              Relatório PDF
            </button>
            <button type="button" onClick={() => onExportCsv(period)}>
              Planilha Excel (.csv)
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
            return (
              <article className="entry" key={e.id}>
                <div>
                  <small>{brDate(e.date)}</small>
                  <strong>{e.vendor}</strong>
                  {isWater && qty > 1 && (
                    <span className="entry-qty-meta">
                      {qty}× 20L · {brl(getUnitPrice(e))}/un.
                    </span>
                  )}
                  {e.mode && <span>{e.mode}</span>}
                  {e.notes && <span className="entry-notes">{e.notes}</span>}
                </div>
                <b>{brl(e.price)}</b>
                <button
                  type="button"
                  aria-label="Editar"
                  onClick={() => setEdit(e)}
                >
                  ✎
                </button>
                <button
                  type="button"
                  aria-label="Excluir"
                  onClick={() => remove(e)}
                >
                  ×
                </button>
              </article>
            );
          })}
        </div>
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
  const [mode, setMode] = useState(entry.mode || "");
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
        <fieldset>
          <legend>
            Forma de pagamento <span className="optional-tag">(opcional)</span>
          </legend>
          <Chips
            values={MODES}
            value={mode}
            onChange={(v) => setMode(mode === v ? "" : v)}
          />
        </fieldset>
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
              const updated: Entry = {
                ...entry,
                date,
                price: p,
                mode,
                vendor: vendorName,
                category: itemCategory,
              };
              if (isWater) {
                updated.quantity = safeQty;
              } else {
                delete updated.quantity;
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
  const [period, setPeriod] = useState<PeriodOption>("Tudo");
  const swipeHandlers = usePeriodSwipe(period, setPeriod);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState<Vendor["contactType"]>("whatsapp");
  const [supplies, setSupplies] = useState<VendorSupplies>(category);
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
        });
        setName("");
        setPhone("");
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
    });
    setName("");
    setPhone("");
    await refresh();
    notify("Fornecedor adicionado.");
  };

  return (
    <section className="vendors-page" {...swipeHandlers}>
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
          <span className="swipe-hint">Deslize para trocar o período</span>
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
          values={["whatsapp", "phone", "app"]}
          value={type}
          onChange={(v) => setType(v as Vendor["contactType"])}
          labels={{ whatsapp: "WhatsApp", phone: "Telefone", app: "App" }}
        />
        <Chips
          values={["gas", "water", "both"]}
          value={supplies}
          onChange={(v) => setSupplies(v as VendorSupplies)}
          labels={{ gas: "Gás", water: "Água 20L", both: "Ambos" }}
        />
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
            values={["whatsapp", "phone", "app"]}
            value={type}
            onChange={(v) => setType(v as Vendor["contactType"])}
            labels={{ whatsapp: "WhatsApp", phone: "Telefone", app: "App" }}
          />
        </fieldset>
        <fieldset>
          <legend>Fornece</legend>
          <Chips
            values={["gas", "water", "both"]}
            value={supplies}
            onChange={(v) => setSupplies(v as VendorSupplies)}
            labels={{ gas: "Gás", water: "Água 20L", both: "Ambos" }}
          />
        </fieldset>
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

function Settings({
  category,
  allEntries,
  entries,
  vendors,
  theme,
  setTheme,
  reminder,
  setReminder,
  onDownloadCalendar,
  onExportCsv,
  onExportPdf,
  exportJson,
  importRef,
  notify,
  refresh,
}: {
  category: SupplyCategory;
  allEntries: Entry[];
  entries: Entry[];
  vendors: Vendor[];
  theme: Theme;
  setTheme: (t: Theme) => void;
  reminder: ReminderSettings;
  setReminder: (r: ReminderSettings) => Promise<void>;
  onDownloadCalendar: () => void;
  onExportCsv: (period: PeriodOption) => void;
  onExportPdf: (period: PeriodOption) => void;
  exportJson: () => void;
  importRef: React.RefObject<HTMLInputElement | null>;
  notify: (s: string, e?: boolean) => void;
  refresh: () => Promise<void>;
}) {
  const isWater = category === "water";
  const [reportPeriod, setReportPeriod] = useState<PeriodOption>("Tudo");
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported",
  );

  const forecast = useMemo(() => computeGasForecast(entries, today()), [entries]);
  const reminderEval = useMemo(
    () => evaluateReminder(forecast, reminder, category),
    [forecast, reminder, category],
  );

  const gasCount = useMemo(
    () => filterEntriesByCategory(allEntries, "gas").length,
    [allEntries],
  );
  const waterCount = useMemo(
    () => filterEntriesByCategory(allEntries, "water").length,
    [allEntries],
  );

  const leadOptions = isWater
    ? WATER_REMINDER_LEAD_OPTIONS
    : REMINDER_LEAD_OPTIONS;
  const leadLabels: Record<string, string> = isWater
    ? { "1": "1d", "2": "2d", "3": "3d", "5": "5d", "7": "7d" }
    : { "3": "3d", "5": "5d", "7": "7d", "10": "10d", "15": "15d" };

  const requestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return notify(
        "Este navegador não suporta notificações. Use o lembrete de calendário (.ics).",
        true,
      );
    }
    const result = await Notification.requestPermission();
    setNotifPerm(result);
    if (result === "granted") {
      notify("Notificações ativadas para quando o aplicativo for aberto.");
    } else {
      notify("Permissão de notificação não concedida.", true);
    }
  };

  const clear = async () => {
    const confirmed = await iosConfirm(
      "Apagar permanentemente todas as compras (gás e água) e fornecedores deste aparelho?",
      true,
    );
    if (!confirmed) return;

    await db.replace([], []);
    await refresh();
    notify("Todos os dados foram removidos.");
  };

  return (
    <section>
      <h1>Ajustes</h1>
      <p>Preferências, lembretes, relatórios e seus dados</p>

      <h2 className="section-title">APARÊNCIA</h2>
      <article className="panel setting">
        <div>
          <strong>Tema</strong>
          <span>Aparência do aplicativo</span>
        </div>
        <Chips
          values={["auto", "light", "dark"]}
          value={theme}
          onChange={(v) => setTheme(v as Theme)}
          labels={{ auto: "Automático", light: "Claro", dark: "Escuro" }}
        />
      </article>

      <h2 className="section-title">
        LEMBRETES DE REPOSIÇÃO ({isWater ? "ÁGUA 20L" : "GÁS"})
      </h2>
      <article className="panel reminder-settings">
        <div className="setting">
          <div>
            <strong>Lembrete antes da previsão</strong>
            <span>
              {isWater
                ? "Avisa no aplicativo quando a água 20L estiver perto do fim"
                : "Avisa no aplicativo quando o botijão estiver perto do fim"}
            </span>
          </div>
          <Chips
            values={["on", "off"]}
            value={reminder.enabled ? "on" : "off"}
            onChange={(v) =>
              setReminder({ ...reminder, enabled: v === "on" })
            }
            labels={{ on: "Ativado", off: "Desativado" }}
          />
        </div>

        {reminder.enabled && (
          <>
            <div className="setting">
              <div>
                <strong>Antecedência do aviso</strong>
                <span>Quantos dias antes da data estimada</span>
              </div>
              <Chips
                values={leadOptions}
                value={String(reminder.leadDays)}
                onChange={(v) =>
                  setReminder({ ...reminder, leadDays: Number(v) })
                }
                labels={leadLabels}
              />
            </div>

            <div className="reminder-platform-box">
              <div className="reminder-platform-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={!forecast.nextEstimatedDate}
                  onClick={onDownloadCalendar}
                >
                  Adicionar ao calendário (.ics)
                </button>
                {notifPerm !== "unsupported" && notifPerm !== "granted" && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={requestNotifications}
                  >
                    Autorizar notificação do navegador
                  </button>
                )}
              </div>
              <small>
                {forecast.nextEstimatedDate && reminderEval.reminderDate
                  ? `Próximo lembrete previsto: ${brDate(reminderEval.reminderDate)} (previsão de reposição em ${brDate(forecast.nextEstimatedDate)}). `
                  : "Registre compras em pelo menos 2 datas para calcular o próximo lembrete. "}
                Em PWAs locais sem servidor, alertas com o app fechado funcionam adicionando o evento (.ics) ao calendário do celular.
                {notifPerm === "granted" &&
                  " Notificações do navegador estão autorizadas ao abrir o app."}
              </small>
            </div>
          </>
        )}
      </article>

      <h2 className="section-title">
        RELATÓRIOS ({isWater ? "ÁGUA 20L" : "GÁS"})
      </h2>
      <article className="panel report-settings">
        <div className="setting">
          <div>
            <strong>Período do relatório</strong>
            <span>Filtra compras, fornecedores e estatísticas</span>
          </div>
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={reportPeriod}
            onChange={(v) => setReportPeriod(v as PeriodOption)}
          />
        </div>
        <div className="settings-grid">
          <button
            type="button"
            className="setting-button"
            onClick={() => onExportPdf(reportPeriod)}
          >
            <b>📄</b>
            <div>
              <strong>Exportar relatório PDF</strong>
              <span>Pronto para imprimir ou salvar em PDF</span>
            </div>
          </button>

          <button
            type="button"
            className="setting-button"
            onClick={() => onExportCsv(reportPeriod)}
          >
            <b>⊞</b>
            <div>
              <strong>Exportar planilha Excel (.csv)</strong>
              <span>Compatível com Excel e planilhas</span>
            </div>
          </button>
        </div>
      </article>

      <h2 className="section-title">BACKUP COMPLETO</h2>
      <div className="settings-grid">
        <button type="button" className="setting-button" onClick={exportJson}>
          <b>↓</b>
          <div>
            <strong>Salvar backup JSON</strong>
            <span>
              {waterCount > 0
                ? `${gasCount} gás · ${waterCount} água · ${vendors.length} fornecedores`
                : `${allEntries.length} compras e ${vendors.length} fornecedores`}
            </span>
          </div>
        </button>

        <button
          type="button"
          className="setting-button"
          onClick={() => importRef.current?.click()}
        >
          <b>↑</b>
          <div>
            <strong>Restaurar backup JSON</strong>
            <span>Substitui os dados deste aparelho</span>
          </div>
        </button>
      </div>

      <h2 className="section-title">SOBRE</h2>
      <article className="panel about">
        <span className="flame">
          <CategoryIcon category={category} size={18} />
        </span>
        <div>
          <strong>Controle do Gás</strong>
          <span>Gás & Água 20L · PWA local e offline · Versão 1.1.0</span>
        </div>
      </article>

      <button type="button" className="clear" onClick={clear}>
        Limpar todos os dados
      </button>
    </section>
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
