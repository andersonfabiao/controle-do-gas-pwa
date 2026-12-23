export const CREDIT_CARD_MODE = "Cartão de crédito";

export const PAYMENT_MODES = [
  "Pix",
  CREDIT_CARD_MODE,
  "Cartão de débito",
  "Boleto",
  "Débito em conta",
  "Pagamento em conta",
  "Dinheiro",
  "Outros",
] as const;

export const CREDIT_INSTALLMENT_PRESETS = [1, 2, 3, 4, 5, 6, 10, 12] as const;

export const MAX_INSTALLMENTS = 48;

export type PaymentMethodKey =
  | "pix"
  | "credit_card"
  | "debit_card"
  | "boleto"
  | "auto_debit"
  | "account_payment"
  | "cash"
  | "other"
  | "unspecified";

export const PAYMENT_METHOD_ORDER: PaymentMethodKey[] = [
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

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodKey, string> = {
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

function stripAccentsLower(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function resolvePaymentMethodKey(mode?: string | null): PaymentMethodKey {
  const clean = typeof mode === "string" ? stripAccentsLower(mode) : "";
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

export function isCreditCardMode(mode?: string | null): boolean {
  return resolvePaymentMethodKey(mode) === "credit_card";
}

export function normalizePaymentMode(mode?: string | null): string {
  return typeof mode === "string" ? mode.trim() : "";
}

export function normalizeInstallments(
  mode?: string | null,
  installments?: number | null,
): number | undefined {
  if (!isCreditCardMode(mode)) return undefined;
  if (
    typeof installments === "number" &&
    Number.isFinite(installments) &&
    installments >= 1
  ) {
    return Math.min(MAX_INSTALLMENTS, Math.max(1, Math.round(installments)));
  }
  return undefined;
}

export function formatPaymentLabel(
  mode?: string | null,
  installments?: number | null,
): string {
  const clean = normalizePaymentMode(mode);
  if (!clean) return "";
  const inst = normalizeInstallments(clean, installments);
  if (inst && inst > 1) return `${clean} (${inst}×)`;
  if (inst === 1) return `${clean} (1×)`;
  return clean;
}

export function formatPaymentDetail(
  mode?: string | null,
  installments?: number | null,
  amount?: number,
): string {
  const clean = normalizePaymentMode(mode);
  if (!clean) return "";
  const inst = normalizeInstallments(clean, installments);
  if (inst && inst > 1) {
    if (typeof amount === "number" && Number.isFinite(amount) && amount > 0) {
      const perInstallment = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(amount / inst);
      return `${clean} · ${inst}× de ${perInstallment}`;
    }
    return `${clean} · ${inst}×`;
  }
  if (inst === 1) {
    return `${clean} · 1× à vista`;
  }
  return clean;
}

export type MonthlyInstallmentSlice<T> = {
  source: T;
  month: string;
  amount: number;
  originalAmount: number;
  installmentIndex: number;
  installmentCount: number;
};

export function shiftPaymentMonthKey(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

export function splitPaymentAmountIntoInstallments(
  total: number,
  count: number,
): number[] {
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

export function expandMonthlyInstallments<T>(
  items: T[],
  extract: (item: T) => {
    month: string;
    amount: number;
    mode?: string | null;
    installments?: number | null;
  },
): MonthlyInstallmentSlice<T>[] {
  const result: MonthlyInstallmentSlice<T>[] = [];
  for (const item of items) {
    const { month, amount, mode, installments } = extract(item);
    if (!/^\d{4}-\d{2}$/.test(month) || !(amount > 0)) continue;
    const inst = normalizeInstallments(mode, installments) ?? 1;
    if (inst <= 1) {
      result.push({
        source: item,
        month,
        amount,
        originalAmount: amount,
        installmentIndex: 1,
        installmentCount: 1,
      });
      continue;
    }
    const parts = splitPaymentAmountIntoInstallments(amount, inst);
    for (let i = 0; i < inst; i++) {
      result.push({
        source: item,
        month: shiftPaymentMonthKey(month, i),
        amount: parts[i],
        originalAmount: amount,
        installmentIndex: i + 1,
        installmentCount: inst,
      });
    }
  }
  return result;
}
