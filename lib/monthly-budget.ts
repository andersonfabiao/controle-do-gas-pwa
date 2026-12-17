import type { ConsolidatedCategory } from "./overview-metrics";

export type MonthlyBudgets = Partial<Record<ConsolidatedCategory, number>>;

export const BUDGET_CATEGORIES: ConsolidatedCategory[] = [
  "gas",
  "water",
  "energy",
  "car_fuel",
  "car_maintenance",
  "subscription",
  "condo",
];

export function normalizeMonthlyBudgets(value: unknown): MonthlyBudgets {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  return Object.fromEntries(
    BUDGET_CATEGORIES.flatMap((category) => {
      const amount = source[category];
      return typeof amount === "number" && Number.isFinite(amount) && amount > 0
        ? [[category, amount]]
        : [];
    }),
  ) as MonthlyBudgets;
}
