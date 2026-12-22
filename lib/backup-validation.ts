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
  if (value === undefined || value === null) return undefined;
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
const optionalString = (value: unknown) =>
  value === undefined || value === null || typeof value === "string";
const numberValue = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value);
const optionalNumber = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "number" && Number.isFinite(value));
const optionalBoolean = (value: unknown) =>
  value === undefined || value === null || typeof value === "boolean";

const normalizeString = (value: unknown): string =>
  typeof value === "string" ? value : "";
const normalizeNumber = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

export function parseBackupText(rawText: string): BackupDocument {
  const cleaned = rawText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    throw new Error("O arquivo selecionado está vazio.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("O arquivo selecionado não é um JSON válido.");
  }
  return parseBackupDocument(parsed);
}

export function parseBackupDocument(value: unknown): BackupDocument {
  if (!isRecord(value)) throw new Error("O arquivo não contém um objeto JSON.");

  const legacy = value.format === "gastracker-backup" && Number(value.version) === 1;
  const current =
    value.format === "meus-controles-backup" &&
    [1, 2, 3, 4, 5, 6].includes(Number(value.version));
  if (!legacy && !current) {
    throw new Error("Formato ou versão de backup incompatível.");
  }

  const rawEntries = readRecordArray(value, "entries");
  const rawVendors = readRecordArray(value, "vendors");
  if (!rawEntries || !rawVendors) {
    throw new Error("Compras e fornecedores são obrigatórios.");
  }
  requireFields(rawEntries, "entries", {
    date: stringValue,
    price: numberValue,
    mode: optionalString,
    vendor: optionalString,
  });
  requireFields(rawVendors, "vendors", {
    name: stringValue,
    phone: optionalString,
  });

  const entries = rawEntries.map((row) => ({
    ...row,
    mode: normalizeString(row.mode),
    vendor: normalizeString(row.vendor),
  }));
  const vendors = rawVendors.map((row) => ({
    ...row,
    phone: normalizeString(row.phone),
  }));

  const settings = value.settings === undefined || value.settings === null ? {} : value.settings;
  if (!isRecord(settings)) {
    throw new Error("As configurações do backup estão inválidas.");
  }

  const rawEnergyBills = readRecordArray(value, "energyBills");
  const rawCarFuels = readRecordArray(value, "carFuels");
  const rawCarMaintenances = readRecordArray(value, "carMaintenances");
  const rawFixedItems = readRecordArray(value, "fixedItems");
  const rawFixedPayments = readRecordArray(value, "fixedPayments");
  const rawCondoBills = readRecordArray(value, "condoBills");
  const rawHealthBills = readRecordArray(value, "healthBills");

  if (rawEnergyBills) {
    requireFields(rawEnergyBills, "energyBills", {
      month: stringValue,
      dueDate: optionalString,
      paid: optionalBoolean,
      kwh: numberValue,
      amount: numberValue,
    });
  }
  if (rawCarFuels) {
    requireFields(rawCarFuels, "carFuels", {
      date: stringValue,
      odometer: optionalNumber,
      liters: numberValue,
      totalPrice: numberValue,
      station: optionalString,
    });
  }
  if (rawCarMaintenances) {
    requireFields(rawCarMaintenances, "carMaintenances", {
      date: stringValue,
      title: stringValue,
      cost: numberValue,
      provider: optionalString,
    });
  }
  if (rawFixedItems) {
    requireFields(rawFixedItems, "fixedItems", {
      name: stringValue,
      amount: numberValue,
      dueDay: numberValue,
      active: optionalBoolean,
      group: optionalString,
      holder: optionalString,
      billingCycle: optionalString,
    });
  }
  if (rawFixedPayments) {
    requireFields(rawFixedPayments, "fixedPayments", {
      itemName: stringValue,
      amount: numberValue,
      dueDate: stringValue,
      paidDate: optionalString,
      month: optionalString,
      holder: optionalString,
      group: optionalString,
    });
  }
  if (rawCondoBills) {
    requireFields(rawCondoBills, "condoBills", {
      month: stringValue,
      dueDate: optionalString,
      condominiumFee: numberValue,
      extraFee: optionalNumber,
      sewageTax: optionalNumber,
      reserveFund: optionalNumber,
    });
  }
  if (rawHealthBills) {
    requireFields(rawHealthBills, "healthBills", {
      title: stringValue,
      provider: optionalString,
      amount: numberValue,
      dueDate: stringValue,
    });
  }

  const energyBills = rawEnergyBills?.map((row) => ({
    ...row,
    dueDate: normalizeString(row.dueDate),
    paid: typeof row.paid === "boolean" ? row.paid : Boolean(row.paidDate),
  }));
  const carFuels = rawCarFuels?.map((row) => ({
    ...row,
    odometer: normalizeNumber(row.odometer, 0),
    station: normalizeString(row.station),
    mode: normalizeString(row.mode),
  }));
  const carMaintenances = rawCarMaintenances?.map((row) => ({
    ...row,
    provider: normalizeString(row.provider),
    mode: normalizeString(row.mode),
  }));
  const fixedItems = rawFixedItems?.map((row) => ({
    ...row,
    active: typeof row.active === "boolean" ? row.active : true,
  }));
  const fixedPayments = rawFixedPayments?.map((row) => {
    const normalizedPaid = normalizeString(row.paidDate).trim();
    const normalizedMonth =
      typeof row.month === "string" && row.month
        ? row.month
        : normalizeString(row.dueDate).slice(0, 7);
    const next: Record<string, unknown> = {
      ...row,
      month: normalizedMonth,
    };
    if (normalizedPaid) {
      next.paidDate = normalizedPaid;
    } else {
      delete next.paidDate;
    }
    return next;
  });
  const condoBills = rawCondoBills?.map((row) => ({
    ...row,
    dueDate: normalizeString(row.dueDate),
    extraFee: normalizeNumber(row.extraFee, 0),
    extraDescription: normalizeString(row.extraDescription),
    sewageTax: normalizeNumber(row.sewageTax, 0),
    reserveFund: normalizeNumber(row.reserveFund, 0),
  }));
  const healthBills = rawHealthBills?.map((row) => ({
    ...row,
    provider: normalizeString(row.provider),
    month:
      typeof row.month === "string" && row.month
        ? row.month
        : normalizeString(row.dueDate).slice(0, 7),
  }));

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
