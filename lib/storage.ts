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
import type { MonthlyBudgets } from "@/lib/monthly-budget";

export type AppCategory = "overview" | "gas" | "water" | "energy" | "car" | "subscriptions" | "condo";
export type FixedCategory = "subscription" | "condo";
export type FixedItem = { id: number; name: string; category: FixedCategory; amount: number; dueDay: number; includesSewage?: boolean; active: boolean };
export type FixedPayment = { id: number; itemId: number; itemName: string; category: FixedCategory; amount: number; dueDate: string; paidDate: string };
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
};
export type Theme = "auto" | "light" | "dark";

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
  monthlyBudgets?: MonthlyBudgets;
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
] as const;

export const db = {
  open: () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("gastracker", 4);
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

      es.clear();
      vs.clear();
      eb.clear();
      cf.clear();
      cm.clear();
      fi.clear();
      fp.clear();
      cb.clear();

      entries.forEach((e) => es.put(e));
      vendors.forEach((v) => vs.put(v));
      (extra?.energyBills ?? []).forEach((b) => eb.put(b));
      (extra?.carFuels ?? []).forEach((f) => cf.put(f));
      (extra?.carMaintenances ?? []).forEach((m) => cm.put(m));
      (extra?.fixedItems ?? []).forEach((item) => fi.put(item));
      (extra?.fixedPayments ?? []).forEach((payment) => fp.put(payment));
      (extra?.condoBills ?? []).forEach((bill) => cb.put(bill));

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
      if (settings?.monthlyBudgets) {
        ss.put({ key: "monthlyBudgets", value: settings.monthlyBudgets });
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
