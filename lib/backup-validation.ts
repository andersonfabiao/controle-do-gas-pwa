import type { AppBackupSettings } from "@/lib/storage";

export type BackupDocument = {
  format: string;
  version: number;
  entries: Record<string, unknown>[];
  vendors: Record<string, unknown>[];
  settings: Partial<AppBackupSettings>;
  energyBills?: Record<string, unknown>[];
  carFuels?: Record<string, unknown>[];
  carMaintenances?: Record<string, unknown>[];
  fixedItems?: Record<string, unknown>[];
  fixedPayments?: Record<string, unknown>[];
  condoBills?: Record<string, unknown>[];
  healthBills?: Record<string, unknown>[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function readRecordArray(
  source: Record<string, unknown>,
  key: string,
): Record<string, unknown>[] | undefined {
  const value = source[key];
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`A seção ${key} está inválida.`);
  }
  return value;
}

function requireFields(
  rows: Record<string, unknown>[],
  section: string,
  fields: Record<string, (value: unknown) => boolean>,
) {
  const valid = rows.every((row) =>
    Object.entries(fields).every(([field, check]) => check(row[field])),
  );
  if (!valid) throw new Error(`Há registros inválidos na seção ${section}.`);
}

const stringValue = (value: unknown) => typeof value === "string";
const numberValue = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const booleanValue = (value: unknown) => typeof value === "boolean";

export function parseBackupDocument(value: unknown): BackupDocument {
  if (!isRecord(value)) throw new Error("O arquivo não contém um objeto JSON.");

  const legacy = value.format === "gastracker-backup" && value.version === 1;
  const current =
    value.format === "meus-controles-backup" &&
    [1, 2, 3, 4, 5, 6].includes(Number(value.version));
  if (!legacy && !current) throw new Error("Formato ou versão de backup incompatível.");

  const entries = readRecordArray(value, "entries");
  const vendors = readRecordArray(value, "vendors");
  if (!entries || !vendors) throw new Error("Compras e fornecedores são obrigatórios.");
  requireFields(entries, "entries", { date: stringValue, price: numberValue, mode: stringValue, vendor: stringValue });
  requireFields(vendors, "vendors", { name: stringValue, phone: stringValue });

  const settings = value.settings === undefined ? {} : value.settings;
  if (!isRecord(settings)) throw new Error("As configurações do backup estão inválidas.");

  const energyBills = readRecordArray(value, "energyBills");
  const carFuels = readRecordArray(value, "carFuels");
  const carMaintenances = readRecordArray(value, "carMaintenances");
  const fixedItems = readRecordArray(value, "fixedItems");
  const fixedPayments = readRecordArray(value, "fixedPayments");
  const condoBills = readRecordArray(value, "condoBills");
  const healthBills = readRecordArray(value, "healthBills");
  if (energyBills) requireFields(energyBills, "energyBills", { month: stringValue, dueDate: stringValue, paid: booleanValue, kwh: numberValue, amount: numberValue });
  if (carFuels) requireFields(carFuels, "carFuels", { date: stringValue, odometer: numberValue, liters: numberValue, totalPrice: numberValue, station: stringValue });
  if (carMaintenances) requireFields(carMaintenances, "carMaintenances", { date: stringValue, title: stringValue, cost: numberValue, provider: stringValue });
  if (fixedItems) requireFields(fixedItems, "fixedItems", { name: stringValue, amount: numberValue, dueDay: numberValue, active: booleanValue });
  if (fixedPayments) requireFields(fixedPayments, "fixedPayments", { itemName: stringValue, amount: numberValue, dueDate: stringValue, paidDate: stringValue });
  if (condoBills) requireFields(condoBills, "condoBills", { month: stringValue, dueDate: stringValue, condominiumFee: numberValue, extraFee: numberValue });
  if (healthBills) requireFields(healthBills, "healthBills", { title: stringValue, provider: stringValue, amount: numberValue, dueDate: stringValue });

  return {
    format: String(value.format),
    version: Number(value.version),
    entries,
    vendors,
    settings: settings as Partial<AppBackupSettings>,
    energyBills,
    carFuels,
    carMaintenances,
    fixedItems,
    fixedPayments,
    condoBills,
    healthBills,
  };
}
