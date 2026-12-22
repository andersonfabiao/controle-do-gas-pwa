import type {
  GasEntry,
  GasVendor,
  ReminderSettings,
  WaterJug,
  WaterSwapEvent,
} from "@/lib/gas-metrics";
import type { EnergyBill, EnergyProfile } from "@/lib/energy-metrics";
import type {
  CarFuelEntry,
  CarMaintenanceEntry,
  CarProfile,
  CarReminderSettings,
} from "@/lib/car-metrics";

export type AppCategory = "overview" | "gas" | "water" | "energy" | "car" | "subscriptions" | "condo" | "health";
export type FixedCategory = "subscription" | "condo";
export type SubscriptionGroup =
  | "connectivity"
  | "streaming"
  | "cloud"
  | "ai"
  | "other";
export type SubscriptionHolder = "Anderson" | "Juliana";
export type SubscriptionBillingCycle = "monthly" | "annual";
export type FixedItem = {
  id: number;
  name: string;
  category: FixedCategory;
  amount: number;
  dueDay: number;
  includesSewage?: boolean;
  active: boolean;
  mode?: string;
  installments?: number;
  group?: SubscriptionGroup;
  holder?: SubscriptionHolder;
  billingCycle?: SubscriptionBillingCycle;
};
export type FixedPayment = {
  id: number;
  itemId: number;
  itemName: string;
  category: FixedCategory;
  amount: number;
  dueDate: string;
  paidDate?: string;
  month?: string;
  holder?: SubscriptionHolder;
  group?: SubscriptionGroup;
  mode?: string;
  installments?: number;
  notes?: string;
};
export type CondoPartyHallUsage = {
  date: string;
  fee: number;
};
export type CondoBill = {
  id: number;
  month: string;
  dueDate: string;
  paidDate?: string;
  condominiumFee: number;
  extraFee: number;
  extraDescription: string;
  partyHallUsed?: boolean;
  partyHallDate?: string;
  partyHallFee?: number;
  partyHallUsages?: CondoPartyHallUsage[];
  sewageTax: number;
  reserveFund: number;
  mode?: string;
  installments?: number;
};
export type HealthBill = {
  id: number;
  title: string;
  provider: string;
  amount: number;
  dueDate: string;
  month: string;
  paidDate?: string;
  notes?: string;
  mode?: string;
  installments?: number;
};
export type Theme = "auto" | "light" | "dark";

export const INITIAL_HEALTH_BILLS: Omit<HealthBill, "id">[] = [
  {
    title: "Plano de Saúde do Benjamin",
    provider: "Unimed JP",
    amount: 282.9,
    dueDate: "2026-12-25",
    month: "2026-12",
  },
];

export type AppBackupSettings = {
  theme?: Theme;
  category?: AppCategory;
  reminder?: ReminderSettings;
  waterReminder?: ReminderSettings;
  waterJugs?: WaterJug[];
  waterSwaps?: WaterSwapEvent[];
  energyReminder?: ReminderSettings;
  energyProfile?: EnergyProfile;
  carReminder?: CarReminderSettings;
  carProfile?: CarProfile;
};

export const STORE_NAMES = [
  "entries",
  "vendors",
  "settings",
  "energyBills",
  "carFuels",
  "carMaintenances",
  "fixedItems",
  "fixedPayments",
  "condoBills",
  "healthBills",
] as const;

export const db = {
  open: () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("gastracker", 5);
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
        if (!database.objectStoreNames.contains("energyBills")) {
          database.createObjectStore("energyBills", {
            keyPath: "id",
            autoIncrement: true,
          });
        }
        if (!database.objectStoreNames.contains("carFuels")) {
          database.createObjectStore("carFuels", {
            keyPath: "id",
            autoIncrement: true,
          });
        }
        if (!database.objectStoreNames.contains("carMaintenances")) {
          database.createObjectStore("carMaintenances", {
            keyPath: "id",
            autoIncrement: true,
          });
        }
        if (!database.objectStoreNames.contains("fixedItems")) database.createObjectStore("fixedItems", { keyPath: "id", autoIncrement: true });
        if (!database.objectStoreNames.contains("fixedPayments")) database.createObjectStore("fixedPayments", { keyPath: "id", autoIncrement: true });
        if (!database.objectStoreNames.contains("condoBills")) database.createObjectStore("condoBills", { keyPath: "id", autoIncrement: true });
        if (!database.objectStoreNames.contains("healthBills")) {
          const healthStore = database.createObjectStore("healthBills", {
            keyPath: "id",
            autoIncrement: true,
          });
          INITIAL_HEALTH_BILLS.forEach((bill) => healthStore.add(bill));
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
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
    entries: GasEntry[],
    vendors: GasVendor[],
    settings?: AppBackupSettings,
    extra?: {
      energyBills?: EnergyBill[];
      carFuels?: CarFuelEntry[];
      carMaintenances?: CarMaintenanceEntry[];
      fixedItems?: FixedItem[];
      fixedPayments?: FixedPayment[];
      condoBills?: CondoBill[];
      healthBills?: HealthBill[];
    },
  ) => {
    const database = await db.open();
    return new Promise<void>((resolve, reject) => {
      const tx = database.transaction(
        [
          "entries",
          "vendors",
          "settings",
          "energyBills",
          "carFuels",
          "carMaintenances",
          "fixedItems",
          "fixedPayments",
          "condoBills",
          "healthBills",
        ],
        "readwrite",
      );
      const es = tx.objectStore("entries");
      const vs = tx.objectStore("vendors");
      const ss = tx.objectStore("settings");
      const eb = tx.objectStore("energyBills");
      const cf = tx.objectStore("carFuels");
      const cm = tx.objectStore("carMaintenances");
      const fi = tx.objectStore("fixedItems");
      const fp = tx.objectStore("fixedPayments");
      const cb = tx.objectStore("condoBills");
      const hb = tx.objectStore("healthBills");

      es.clear();
      vs.clear();
      eb.clear();
      cf.clear();
      cm.clear();
      fi.clear();
      fp.clear();
      cb.clear();
      hb.clear();

      const safePut = (store: IDBObjectStore, record: unknown) => {
        if (!record || typeof record !== "object") return;
        const copy = { ...(record as Record<string, unknown>) };
        if (
          "id" in copy &&
          (copy.id === null || copy.id === undefined || copy.id === "")
        ) {
          delete copy.id;
        }
        store.put(copy);
      };

      entries.forEach((e) => safePut(es, e));
      vendors.forEach((v) => safePut(vs, v));
      (extra?.energyBills ?? []).forEach((b) => safePut(eb, b));
      (extra?.carFuels ?? []).forEach((f) => safePut(cf, f));
      (extra?.carMaintenances ?? []).forEach((m) => safePut(cm, m));
      (extra?.fixedItems ?? []).forEach((item) => safePut(fi, item));
      (extra?.fixedPayments ?? []).forEach((payment) => safePut(fp, payment));
      (extra?.condoBills ?? []).forEach((bill) => safePut(cb, bill));
      (extra?.healthBills ?? []).forEach((bill) => safePut(hb, bill));

      if (settings?.theme) {
        ss.put({ key: "theme", value: settings.theme });
      }
      if (settings?.reminder) {
        ss.put({ key: "reminder", value: settings.reminder });
      }
      if (settings?.waterReminder) {
        ss.put({ key: "waterReminder", value: settings.waterReminder });
      }
      if (settings?.waterJugs) {
        ss.put({ key: "waterJugs", value: settings.waterJugs });
      }
      if (settings?.waterSwaps) {
        ss.put({ key: "waterSwaps", value: settings.waterSwaps });
      }
      if (settings?.energyReminder) {
        ss.put({ key: "energyReminder", value: settings.energyReminder });
      }
      if (settings?.energyProfile) {
        ss.put({ key: "energyProfile", value: settings.energyProfile });
      }
      if (settings?.carReminder) {
        ss.put({ key: "carReminder", value: settings.carReminder });
      }
      if (settings?.carProfile) {
        ss.put({ key: "carProfile", value: settings.carProfile });
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
