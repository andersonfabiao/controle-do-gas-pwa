import type {
  FixedItem,
  FixedPayment,
  SubscriptionBillingCycle,
  SubscriptionGroup,
  SubscriptionHolder,
} from "./storage";

export const SUBSCRIPTION_HOLDERS: SubscriptionHolder[] = [
  "Anderson",
  "Juliana",
];

export const SUBSCRIPTION_GROUP_ORDER: SubscriptionGroup[] = [
  "connectivity",
  "streaming",
  "cloud",
  "ai",
  "other",
];

export type SubscriptionGroupMeta = {
  key: SubscriptionGroup;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
};

export const SUBSCRIPTION_GROUP_META: Record<
  SubscriptionGroup,
  SubscriptionGroupMeta
> = {
  connectivity: {
    key: "connectivity",
    label: "Internet & Telefonia",
    shortLabel: "Telefonia",
    color: "var(--cat-condo)",
    description: "Internet residencial e planos de celular",
  },
  streaming: {
    key: "streaming",
    label: "Streaming & TV",
    shortLabel: "Streaming",
    color: "var(--cat-subscription)",
    description: "Filmes, séries, esportes e entretenimento",
  },
  cloud: {
    key: "cloud",
    label: "Nuvem & Armazenamento",
    shortLabel: "Nuvem",
    color: "var(--cat-water)",
    description: "Backup, fotos e armazenamento em nuvem",
  },
  ai: {
    key: "ai",
    label: "IA & Produtividade",
    shortLabel: "IA & Apps",
    color: "var(--cat-energy)",
    description: "Assistentes de IA, apps e produtividade",
  },
  other: {
    key: "other",
    label: "Outras Assinaturas",
    shortLabel: "Outras",
    color: "var(--cat-gas)",
    description: "Demais serviços recorrentes",
  },
};

export type SubscriptionPreset = {
  name: string;
  group: SubscriptionGroup;
  holder?: SubscriptionHolder;
  defaultDueDay?: number;
};

export const SUBSCRIPTION_PRESETS: SubscriptionPreset[] = [
  { name: "Claro Residencial", group: "connectivity", defaultDueDay: 10 },
  {
    name: "Claro Telefone Anderson",
    group: "connectivity",
    holder: "Anderson",
    defaultDueDay: 10,
  },
  {
    name: "Claro Telefone Juliana",
    group: "connectivity",
    holder: "Juliana",
    defaultDueDay: 10,
  },
  { name: "Google One", group: "cloud", defaultDueDay: 10 },
  { name: "iCloud", group: "cloud", defaultDueDay: 10 },
  { name: "ChatGPT", group: "ai", defaultDueDay: 10 },
  { name: "Netflix", group: "streaming", defaultDueDay: 10 },
  { name: "Amazon Prime", group: "streaming", defaultDueDay: 10 },
  { name: "F1 TV", group: "streaming", defaultDueDay: 10 },
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function isValidSubscriptionGroup(
  value: unknown,
): value is SubscriptionGroup {
  return (
    value === "connectivity" ||
    value === "streaming" ||
    value === "cloud" ||
    value === "ai" ||
    value === "other"
  );
}

export function isValidSubscriptionHolder(
  value: unknown,
): value is SubscriptionHolder {
  return value === "Anderson" || value === "Juliana";
}

export function isValidBillingCycle(
  value: unknown,
): value is SubscriptionBillingCycle {
  return value === "monthly" || value === "annual";
}

export function inferSubscriptionGroup(name: string): SubscriptionGroup {
  const n = normalizeText(name);
  if (!n) return "other";

  if (
    /\b(claro|vivo|tim|oi|brisanet|sky|algar|net|internet|fibra|residencial|telefone|celular|movel|banda larga)\b/.test(
      n,
    )
  ) {
    return "connectivity";
  }

  if (
    /\b(netflix|prime|amazon|f1|formula 1|spotify|disney|hbo|max|globoplay|youtube|apple tv|paramount|crunchyroll|deezer|tidal|streaming|tv)\b/.test(
      n,
    )
  ) {
    return "streaming";
  }

  if (
    /\b(google one|icloud|onedrive|dropbox|google drive|nuvem|cloud|backup|storage)\b/.test(
      n,
    )
  ) {
    return "cloud";
  }

  if (
    /\b(chatgpt|chat gpt|openai|gemini|claude|copilot|cursor|perplexity|notion|microsoft 365|office|canva|adobe|granconcursos|duolingo|ia)\b/.test(
      n,
    )
  ) {
    return "ai";
  }

  return "other";
}

export function inferSubscriptionHolder(
  name: string,
): SubscriptionHolder | undefined {
  const n = normalizeText(name);
  if (/\banderson\b/.test(n)) return "Anderson";
  if (/\bjuliana\b/.test(n)) return "Juliana";
  return undefined;
}

export function resolveSubscriptionGroup(
  item: Pick<FixedItem, "name" | "group">,
): SubscriptionGroup {
  if (isValidSubscriptionGroup(item.group)) return item.group;
  return inferSubscriptionGroup(item.name);
}

export function resolveSubscriptionHolder(
  item: Pick<FixedItem, "holder">,
): SubscriptionHolder | undefined {
  return isValidSubscriptionHolder(item.holder) ? item.holder : undefined;
}

export function resolveBillingCycle(
  item: Pick<FixedItem, "billingCycle">,
): SubscriptionBillingCycle {
  return isValidBillingCycle(item.billingCycle) ? item.billingCycle : "monthly";
}

export function getMonthlySubscriptionAmount(
  item: Pick<FixedItem, "amount" | "billingCycle">,
): number {
  const raw = Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0;
  if (resolveBillingCycle(item) === "annual") {
    return Math.round((raw / 12) * 100) / 100;
  }
  return Math.round(raw * 100) / 100;
}

export function getAnnualSubscriptionAmount(
  item: Pick<FixedItem, "amount" | "billingCycle">,
): number {
  const raw = Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0;
  if (resolveBillingCycle(item) === "annual") {
    return Math.round(raw * 100) / 100;
  }
  return Math.round(raw * 12 * 100) / 100;
}

export function getDueDateForMonth(monthKey: string, dueDay: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return `${monthKey}-10`;
  }
  const safeDay = Math.max(1, Math.min(31, Math.round(dueDay || 1)));
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(safeDay, lastDay)).padStart(2, "0")}`;
}

export function getPaymentCompetenceMonth(
  payment: Pick<FixedPayment, "month" | "dueDate" | "paidDate">,
): string {
  if (payment.month && YEAR_MONTH_RE.test(payment.month)) {
    return payment.month;
  }
  if (payment.dueDate && ISO_DATE_RE.test(payment.dueDate)) {
    return payment.dueDate.slice(0, 7);
  }
  if (payment.paidDate && ISO_DATE_RE.test(payment.paidDate)) {
    return payment.paidDate.slice(0, 7);
  }
  return "";
}

export function isSubscriptionPaymentPaid(
  payment: Pick<FixedPayment, "paidDate">,
): boolean {
  return Boolean(payment.paidDate && ISO_DATE_RE.test(payment.paidDate));
}

export type MonthlyInstallmentView = {
  item: FixedItem;
  month: string;
  dueDate: string;
  amount: number;
  paid: boolean;
  overdue: boolean;
  paidDate?: string;
  mode?: string;
  installments?: number;
  payment?: FixedPayment;
  group: SubscriptionGroup;
  holder?: SubscriptionHolder;
  billingCycle: SubscriptionBillingCycle;
};

export function resolveSubscriptionMonthView(
  item: FixedItem,
  payments: FixedPayment[],
  monthKey: string,
  todayIso: string,
): MonthlyInstallmentView {
  const matching = payments.find(
    (p) =>
      p.category === "subscription" &&
      p.itemId === item.id &&
      getPaymentCompetenceMonth(p) === monthKey,
  );
  const dueDate =
    matching?.dueDate && ISO_DATE_RE.test(matching.dueDate)
      ? matching.dueDate
      : getDueDateForMonth(monthKey, item.dueDay);
  const amount =
    matching && matching.amount > 0
      ? matching.amount
      : getMonthlySubscriptionAmount(item);
  const paid = matching ? isSubscriptionPaymentPaid(matching) : false;
  const overdue = !paid && dueDate < todayIso;

  return {
    item,
    month: monthKey,
    dueDate,
    amount,
    paid,
    overdue,
    paidDate: paid ? matching?.paidDate : undefined,
    mode: matching?.mode ?? item.mode,
    installments: matching?.installments ?? item.installments,
    payment: matching,
    group: resolveSubscriptionGroup(item),
    holder: resolveSubscriptionHolder(item),
    billingCycle: resolveBillingCycle(item),
  };
}

export type SubscriptionGroupSummary = {
  key: string;
  label: string;
  color: string;
  items: MonthlyInstallmentView[];
  totalMonthly: number;
  paidTotal: number;
  openTotal: number;
  paidCount: number;
  overdueCount: number;
  percent: number;
};

export function groupSubscriptionViews(
  views: MonthlyInstallmentView[],
  mode: "group" | "holder" | "due",
): SubscriptionGroupSummary[] {
  const grandTotal = views.reduce((sum, v) => sum + v.amount, 0);

  const buildSummary = (
    key: string,
    label: string,
    color: string,
    list: MonthlyInstallmentView[],
  ): SubscriptionGroupSummary => {
    const sorted = [...list].sort((a, b) => {
      const dueDiff = a.dueDate.localeCompare(b.dueDate);
      if (dueDiff !== 0) return dueDiff;
      return a.item.name.localeCompare(b.item.name, "pt-BR");
    });
    const totalMonthly = sorted.reduce((s, v) => s + v.amount, 0);
    const paidTotal = sorted
      .filter((v) => v.paid)
      .reduce((s, v) => s + v.amount, 0);
    const paidCount = sorted.filter((v) => v.paid).length;
    const overdueCount = sorted.filter((v) => v.overdue).length;
    return {
      key,
      label,
      color,
      items: sorted,
      totalMonthly,
      paidTotal,
      openTotal: Math.max(0, totalMonthly - paidTotal),
      paidCount,
      overdueCount,
      percent: grandTotal > 0 ? (totalMonthly / grandTotal) * 100 : 0,
    };
  };

  if (mode === "due") {
    if (views.length === 0) return [];
    return [
      buildSummary(
        "all",
        "Por ordem de vencimento",
        "var(--cat-subscription)",
        views,
      ),
    ];
  }

  if (mode === "holder") {
    const buckets: Array<{
      key: string;
      label: string;
      color: string;
      list: MonthlyInstallmentView[];
    }> = [
      {
        key: "Anderson",
        label: "Titular · Anderson",
        color: "var(--cat-condo)",
        list: views.filter((v) => v.holder === "Anderson"),
      },
      {
        key: "Juliana",
        label: "Titular · Juliana",
        color: "var(--cat-subscription)",
        list: views.filter((v) => v.holder === "Juliana"),
      },
      {
        key: "unassigned",
        label: "Sem titular definido",
        color: "var(--label-3)",
        list: views.filter((v) => !v.holder),
      },
    ];
    return buckets
      .filter((b) => b.list.length > 0)
      .map((b) => buildSummary(b.key, b.label, b.color, b.list));
  }

  return SUBSCRIPTION_GROUP_ORDER.map((groupKey) => {
    const meta = SUBSCRIPTION_GROUP_META[groupKey];
    const list = views.filter((v) => v.group === groupKey);
    return buildSummary(groupKey, meta.label, meta.color, list);
  }).filter((g) => g.items.length > 0);
}

export type HolderTotalsSummary = {
  anderson: { count: number; total: number; paid: number };
  juliana: { count: number; total: number; paid: number };
  unassigned: { count: number; total: number; paid: number };
  grandTotal: number;
};

export function computeHolderTotals(
  views: MonthlyInstallmentView[],
): HolderTotalsSummary {
  const res: HolderTotalsSummary = {
    anderson: { count: 0, total: 0, paid: 0 },
    juliana: { count: 0, total: 0, paid: 0 },
    unassigned: { count: 0, total: 0, paid: 0 },
    grandTotal: 0,
  };
  for (const v of views) {
    res.grandTotal += v.amount;
    const bucket =
      v.holder === "Anderson"
        ? res.anderson
        : v.holder === "Juliana"
          ? res.juliana
          : res.unassigned;
    bucket.count += 1;
    bucket.total += v.amount;
    if (v.paid) bucket.paid += v.amount;
  }
  return res;
}
