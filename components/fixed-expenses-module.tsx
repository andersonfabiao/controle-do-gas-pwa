"use client";

import { useMemo, useState } from "react";
import {
  brDate,
  brl,
  brMonth,
  download,
  fmtDecimal,
  formatPaymentDetail,
  formatPaymentLabel,
  fullMonthLabel,
  iosConfirm,
  normalizeInstallments,
  printHtmlReport,
  shortMonthLabel,
} from "@/lib/format";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import { shiftMonthKey } from "@/lib/overview-metrics";
import {
  db,
  type FixedItem,
  type FixedPayment,
  type SubscriptionBillingCycle,
  type SubscriptionGroup,
  type SubscriptionHolder,
} from "@/lib/storage";
import {
  computeHolderTotals,
  getAnnualSubscriptionAmount,
  getDueDateForMonth,
  getMonthlySubscriptionAmount,
  getPaymentCompetenceMonth,
  groupSubscriptionViews,
  inferSubscriptionGroup,
  inferSubscriptionHolder,
  isSubscriptionPaymentPaid,
  resolveBillingCycle,
  resolveSubscriptionGroup,
  resolveSubscriptionHolder,
  resolveSubscriptionMonthView,
  SUBSCRIPTION_GROUP_META,
  SUBSCRIPTION_GROUP_ORDER,
  SUBSCRIPTION_HOLDERS,
  SUBSCRIPTION_PRESETS,
  type MonthlyInstallmentView,
  type SubscriptionPreset,
} from "@/lib/subscription-metrics";
import {
  Chips,
  ControlIcon,
  CountUpValue,
  Empty,
  PaymentMethodField,
  TrendLineChart,
} from "@/components/ui-primitives";

const SUB_BAR_COLORS = [
  "var(--cat-subscription)",
  "var(--cat-condo)",
  "var(--cat-energy)",
  "var(--cat-water)",
  "var(--cat-gas)",
  "var(--cat-car-fuel)",
  "var(--cat-car-maint)",
];

function escapeCsvCell(value: string): string {
  const clean = value.replace(/\r?\n/g, " ");
  const safe = /^[=+\-@]/.test(clean) ? `'${clean}` : clean;
  return /[;"]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function filterPaymentsByPeriod(
  list: FixedPayment[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
): FixedPayment[] {
  if (period === "Tudo") return list;
  const months = period === "6 meses" ? 6 : 12;
  const [y, m, d] = referenceDate.split("-").map(Number);
  const cutoff = new Date(y, m - 1, d);
  cutoff.setMonth(cutoff.getMonth() - months + 1);
  const cutoffYm = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}`;
  return list.filter((p) => getPaymentCompetenceMonth(p) >= cutoffYm);
}

function resolvePaymentGroupLabel(
  p: FixedPayment,
  itemById: Map<number, FixedItem>,
): string {
  const linked = itemById.get(p.itemId);
  const group = p.group ?? resolveSubscriptionGroup({ name: p.itemName, group: linked?.group });
  return SUBSCRIPTION_GROUP_META[group].label;
}

function resolvePaymentHolder(
  p: FixedPayment,
  itemById: Map<number, FixedItem>,
): SubscriptionHolder | undefined {
  return p.holder ?? resolveSubscriptionHolder({ holder: itemById.get(p.itemId)?.holder });
}

function buildSubscriptionsCsv(
  payments: FixedPayment[],
  itemById: Map<number, FixedItem>,
  period: PeriodOption,
): string {
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const lines: string[] = [
    "Relatório de Assinaturas — Meus Controles",
    `Período;${escapeCsvCell(period)}`,
    `Gerado em;${brDate(getTodayIso())}`,
    `Total no período (R$);${total.toFixed(2).replace(".", ",")}`,
    "",
    "Serviço;Grupo;Titular;Competência;Vencimento;Status;Pago em;Pagamento;Valor (R$)",
  ];
  for (const p of payments) {
    const paid = isSubscriptionPaymentPaid(p);
    const holder = resolvePaymentHolder(p, itemById) ?? "Não definido";
    const groupLabel = resolvePaymentGroupLabel(p, itemById);
    const month = getPaymentCompetenceMonth(p);
    lines.push(
      [
        escapeCsvCell(p.itemName),
        escapeCsvCell(groupLabel),
        escapeCsvCell(holder),
        brMonth(month),
        brDate(p.dueDate),
        paid ? "Paga" : "Em aberto",
        paid && p.paidDate ? brDate(p.paidDate) : "-",
        escapeCsvCell(formatPaymentLabel(p.mode, p.installments)),
        p.amount.toFixed(2).replace(".", ","),
      ].join(";"),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

function buildSubscriptionsHtml(
  payments: FixedPayment[],
  itemById: Map<number, FixedItem>,
  period: PeriodOption,
): string {
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const rows = payments
    .map((p) => {
      const paid = isSubscriptionPaymentPaid(p);
      const holder = resolvePaymentHolder(p, itemById) ?? "—";
      const groupLabel = resolvePaymentGroupLabel(p, itemById);
      const month = getPaymentCompetenceMonth(p);
      return `<tr>
        <td>${escapeHtml(p.itemName)}</td>
        <td>${escapeHtml(groupLabel)}</td>
        <td>${escapeHtml(holder)}</td>
        <td>${escapeHtml(brMonth(month))}</td>
        <td>${escapeHtml(brDate(p.dueDate))}</td>
        <td>${paid && p.paidDate ? `Paga (${escapeHtml(brDate(p.paidDate))})` : "Em aberto"}</td>
        <td>${escapeHtml(formatPaymentLabel(p.mode, p.installments) || "—")}</td>
        <td><strong>${escapeHtml(brl(p.amount))}</strong></td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório de Assinaturas — ${escapeHtml(period)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; margin: 28px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #9f1853; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 18px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 18px; }
    .card { border: 1px solid #e4e4e7; border-radius: 10px; padding: 10px 12px; }
    .card span { display: block; font-size: 11px; color: #71717a; text-transform: uppercase; }
    .card strong { font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 6px; text-align: left; }
    th { background: #fce7f3; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Relatório de Assinaturas</h1>
  <div class="meta">Meus Controles · Período: ${escapeHtml(period)} · Gerado em ${escapeHtml(brDate(getTodayIso()))}</div>
  <div class="grid">
    <div class="card"><span>Mensalidades</span><strong>${payments.length}</strong></div>
    <div class="card"><span>Total no período</span><strong>${escapeHtml(brl(total))}</strong></div>
  </div>
  <table>
    <thead><tr><th>Serviço</th><th>Grupo</th><th>Titular</th><th>Competência</th><th>Vencimento</th><th>Status</th><th>Pagamento</th><th>Valor</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8">Nenhuma mensalidade neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

type HolderFilter = "all" | SubscriptionHolder | "unassigned";
type GroupMode = "group" | "holder" | "due";
type BreakdownMode = "group" | "holder" | "item";

type MensalidadeModalState =
  | { kind: "edit"; payment: FixedPayment }
  | { kind: "create"; item: FixedItem; month: string };

export function FixedExpensesModule({
  tab,
  items,
  payments,
  refresh,
  notify,
  onNavigate,
}: {
  tab: "dashboard" | "add" | "history" | "vendors" | "settings";
  items: FixedItem[];
  payments: FixedPayment[];
  refresh: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  onNavigate?: (tab: "dashboard" | "add" | "history" | "vendors" | "settings") => void;
}) {
  const todayIso = getTodayIso();
  const currentMonth = todayIso.slice(0, 7);

  // Add form state
  const [name, setName] = useState("");
  const [group, setGroup] = useState<SubscriptionGroup>("connectivity");
  const [groupTouched, setGroupTouched] = useState(false);
  const [holder, setHolder] = useState<SubscriptionHolder | "">("");
  const [holderTouched, setHolderTouched] = useState(false);
  const [billingCycle, setBillingCycle] =
    useState<SubscriptionBillingCycle>("monthly");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("10");
  const [payMode, setPayMode] = useState("");
  const [installments, setInstallments] = useState<number | undefined>(
    undefined,
  );
  const [markCurrentPaid, setMarkCurrentPaid] = useState(false);
  const [initialPaidDate, setInitialPaidDate] = useState(todayIso);

  // Dashboard state
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [holderFilter, setHolderFilter] = useState<HolderFilter>("all");
  const [groupMode, setGroupMode] = useState<GroupMode>("group");
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>("group");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [dashboardPeriod, setDashboardPeriod] = useState<PeriodOption>("6 meses");
  const [showArchived, setShowArchived] = useState(false);

  // History state
  const [historyPeriod, setHistoryPeriod] = useState<PeriodOption>("Tudo");
  const [historyHolderFilter, setHistoryHolderFilter] = useState<string>("all");
  const [historyGroupFilter, setHistoryGroupFilter] = useState<string>("all");
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    "all" | "paid" | "open"
  >("all");

  // Shared UI state
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<FixedItem | null>(null);
  const [mensalidadeModal, setMensalidadeModal] =
    useState<MensalidadeModalState | null>(null);

  const subscriptionItems = useMemo(
    () => items.filter((item) => item.category === "subscription"),
    [items],
  );
  const active = useMemo(
    () =>
      subscriptionItems
        .filter((item) => item.active)
        .sort((a, b) => a.dueDay - b.dueDay || a.name.localeCompare(b.name, "pt-BR")),
    [subscriptionItems],
  );
  const archived = useMemo(
    () =>
      subscriptionItems
        .filter((item) => !item.active)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [subscriptionItems],
  );
  const itemById = useMemo(() => {
    const map = new Map<number, FixedItem>();
    for (const item of subscriptionItems) {
      map.set(item.id, item);
    }
    return map;
  }, [subscriptionItems]);

  const subscriptionPayments = useMemo(
    () =>
      payments
        .filter((payment) => payment.category === "subscription")
        .sort((a, b) => {
          const monthDiff = getPaymentCompetenceMonth(b).localeCompare(
            getPaymentCompetenceMonth(a),
          );
          if (monthDiff !== 0) return monthDiff;
          return b.dueDate.localeCompare(a.dueDate);
        }),
    [payments],
  );

  // Available months for the dashboard competence picker
  const availableMonths = useMemo(() => {
    const set = new Set<string>([
      shiftMonthKey(currentMonth, -1),
      currentMonth,
      shiftMonthKey(currentMonth, 1),
      selectedMonth,
    ]);
    for (const p of subscriptionPayments) {
      const m = getPaymentCompetenceMonth(p);
      if (m) set.add(m);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentMonth, selectedMonth, subscriptionPayments]);

  const activeNamesLower = useMemo(
    () => new Set(active.map((i) => i.name.trim().toLowerCase())),
    [active],
  );

  const applyPreset = (preset: SubscriptionPreset) => {
    setName(preset.name);
    setGroup(preset.group);
    setGroupTouched(true);
    if (preset.holder) {
      setHolder(preset.holder);
      setHolderTouched(true);
    } else if (!holderTouched) {
      setHolder("");
    }
    if (preset.defaultDueDay && !amount) {
      setDay(String(preset.defaultDueDay));
    }
  };

  const handleNameChange = (nextName: string) => {
    setName(nextName);
    if (!groupTouched) {
      setGroup(inferSubscriptionGroup(nextName));
    }
    if (!holderTouched) {
      const inferred = inferSubscriptionHolder(nextName);
      if (inferred) setHolder(inferred);
    }
  };

  const addItem = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(amount.replace(",", "."));
    const parsedDay = Number(day);
    if (
      !name.trim() ||
      !Number.isFinite(value) ||
      value <= 0 ||
      parsedDay < 1 ||
      parsedDay > 31
    ) {
      notify("Informe serviço, valor válido e dia de vencimento.", true);
      return;
    }
    const safeMode = payMode.trim();
    const safeInstallments = normalizeInstallments(safeMode, installments);
    const resolvedGroup = group || inferSubscriptionGroup(name);
    const resolvedHolder = holder || undefined;

    await db.put("fixedItems", {
      name: name.trim(),
      category: "subscription",
      amount: Number(value.toFixed(2)),
      dueDay: parsedDay,
      active: true,
      group: resolvedGroup,
      billingCycle,
      ...(resolvedHolder ? { holder: resolvedHolder } : {}),
      ...(safeMode ? { mode: safeMode } : {}),
      ...(safeInstallments !== undefined ? { installments: safeInstallments } : {}),
    });

    if (markCurrentPaid) {
      const allItems = await db.all<FixedItem>("fixedItems");
      const created = [...allItems]
        .filter(
          (i) => i.category === "subscription" && i.name === name.trim(),
        )
        .sort((a, b) => b.id - a.id)[0];
      if (created) {
        const dueDate = getDueDateForMonth(currentMonth, parsedDay);
        const monthlyVal = getMonthlySubscriptionAmount(created);
        await db.put("fixedPayments", {
          itemId: created.id,
          itemName: created.name,
          category: "subscription",
          amount: monthlyVal,
          dueDate,
          month: currentMonth,
          paidDate: initialPaidDate || todayIso,
          group: resolvedGroup,
          ...(resolvedHolder ? { holder: resolvedHolder } : {}),
          ...(safeMode ? { mode: safeMode } : {}),
          ...(safeInstallments !== undefined
            ? { installments: safeInstallments }
            : {}),
        });
      }
    }

    setName("");
    setAmount("");
    setPayMode("");
    setInstallments(undefined);
    setGroup("connectivity");
    setGroupTouched(false);
    setHolder("");
    setHolderTouched(false);
    setBillingCycle("monthly");
    setMarkCurrentPaid(false);
    setInitialPaidDate(todayIso);
    await refresh();
    notify("Assinatura cadastrada.");
  };

  const quickUpdateHolder = async (
    item: FixedItem,
    nextHolder: SubscriptionHolder,
  ) => {
    const toggled: SubscriptionHolder | undefined =
      item.holder === nextHolder ? undefined : nextHolder;
    const updated: FixedItem = { ...item };
    if (toggled) {
      updated.holder = toggled;
    } else {
      delete updated.holder;
    }
    await db.put("fixedItems", updated);
    await refresh();
    notify(
      toggled
        ? `Titular de ${item.name}: ${toggled}.`
        : `Titular de ${item.name} removido.`,
    );
  };

  const togglePaidForMonth = async (view: MonthlyInstallmentView) => {
    const { item, payment, month, dueDate, amount: monthAmount, paid } = view;
    if (payment && paid) {
      // Reopen: keep record as open if it had custom notes/amount, or delete if simple default
      const defaultAmount = getMonthlySubscriptionAmount(item);
      const defaultDue = getDueDateForMonth(month, item.dueDay);
      const isCustomized =
        Math.abs(payment.amount - defaultAmount) > 0.009 ||
        payment.dueDate !== defaultDue ||
        Boolean(payment.notes?.trim());
      if (isCustomized) {
        const reopened: FixedPayment = { ...payment };
        delete reopened.paidDate;
        await db.put("fixedPayments", reopened);
      } else {
        await db.delete("fixedPayments", payment.id);
      }
      await refresh();
      notify(`${item.name} (${shortMonthLabel(month)}) reaberta.`);
      return;
    }

    if (payment && !paid) {
      await db.put("fixedPayments", {
        ...payment,
        paidDate: todayIso,
      });
      await refresh();
      notify(`${item.name} (${shortMonthLabel(month)}) marcada como paga.`);
      return;
    }

    const safeMode = item.mode?.trim() || "";
    const safeInstallments = normalizeInstallments(safeMode, item.installments);
    await db.put("fixedPayments", {
      itemId: item.id,
      itemName: item.name,
      category: "subscription",
      amount: monthAmount,
      dueDate,
      month,
      paidDate: todayIso,
      group: resolveSubscriptionGroup(item),
      ...(item.holder ? { holder: item.holder } : {}),
      ...(safeMode ? { mode: safeMode } : {}),
      ...(safeInstallments !== undefined ? { installments: safeInstallments } : {}),
    });
    await refresh();
    notify(`${item.name} (${shortMonthLabel(month)}) marcada como paga.`);
  };

  const toggleExistingPaymentPaid = async (payment: FixedPayment) => {
    const paid = isSubscriptionPaymentPaid(payment);
    const updated: FixedPayment = { ...payment };
    if (paid) {
      delete updated.paidDate;
    } else {
      updated.paidDate = todayIso;
    }
    await db.put("fixedPayments", updated);
    await refresh();
    notify(
      paid
        ? `${payment.itemName} marcada como em aberto.`
        : `${payment.itemName} marcada como paga.`,
    );
  };

  const archiveItem = async (item: FixedItem) => {
    const confirmed = await iosConfirm(`Arquivar a assinatura "${item.name}"?`, true);
    if (!confirmed) return;
    await db.put("fixedItems", { ...item, active: false });
    await refresh();
    notify(`${item.name} arquivada.`);
  };

  const reactivateItem = async (item: FixedItem) => {
    await db.put("fixedItems", { ...item, active: true });
    await refresh();
    notify(`${item.name} reativada.`);
  };

  const dashboardPayments = useMemo(
    () => filterPaymentsByPeriod(subscriptionPayments, dashboardPeriod, todayIso),
    [subscriptionPayments, dashboardPeriod, todayIso],
  );

  const historyPeriodPayments = useMemo(
    () => filterPaymentsByPeriod(subscriptionPayments, historyPeriod, todayIso),
    [subscriptionPayments, historyPeriod, todayIso],
  );

  const filteredHistoryPayments = useMemo(() => {
    return historyPeriodPayments.filter((p) => {
      if (historyStatusFilter === "paid" && !isSubscriptionPaymentPaid(p)) {
        return false;
      }
      if (historyStatusFilter === "open" && isSubscriptionPaymentPaid(p)) {
        return false;
      }
      if (historyHolderFilter !== "all") {
        const h = resolvePaymentHolder(p, itemById);
        if (historyHolderFilter === "unassigned") {
          if (h) return false;
        } else if (h !== historyHolderFilter) {
          return false;
        }
      }
      if (historyGroupFilter !== "all") {
        const linked = itemById.get(p.itemId);
        const g =
          p.group ??
          resolveSubscriptionGroup({ name: p.itemName, group: linked?.group });
        if (g !== historyGroupFilter) return false;
      }
      return true;
    });
  }, [
    historyPeriodPayments,
    historyStatusFilter,
    historyHolderFilter,
    historyGroupFilter,
    itemById,
  ]);

  const allMonthViews = useMemo(
    () =>
      active.map((item) =>
        resolveSubscriptionMonthView(
          item,
          subscriptionPayments,
          selectedMonth,
          todayIso,
        ),
      ),
    [active, subscriptionPayments, selectedMonth, todayIso],
  );

  const holderSummary = useMemo(
    () => computeHolderTotals(allMonthViews),
    [allMonthViews],
  );

  const effectiveHolderFilter: HolderFilter =
    holderFilter === "unassigned" && holderSummary.unassigned.count === 0
      ? "all"
      : holderFilter;

  const filteredViews = useMemo(() => {
    if (effectiveHolderFilter === "all") return allMonthViews;
    if (effectiveHolderFilter === "unassigned") {
      return allMonthViews.filter((v) => !v.holder);
    }
    return allMonthViews.filter((v) => v.holder === effectiveHolderFilter);
  }, [allMonthViews, effectiveHolderFilter]);

  const groupedSections = useMemo(
    () => groupSubscriptionViews(filteredViews, groupMode),
    [filteredViews, groupMode],
  );

  const monthlyTotal = filteredViews.reduce((sum, v) => sum + v.amount, 0);

  const breakdownRows = useMemo(() => {
    if (breakdownMode === "group") {
      return groupSubscriptionViews(filteredViews, "group")
        .map((g) => ({
          key: g.key,
          label: `${g.label} (${g.items.length})`,
          amount: g.totalMonthly,
          percent: g.percent,
          color: g.color,
        }))
        .sort((a, b) => b.amount - a.amount);
    }
    if (breakdownMode === "holder") {
      return groupSubscriptionViews(allMonthViews, "holder")
        .map((g) => ({
          key: g.key,
          label: `${g.label.replace(/^Titular · /, "")} (${g.items.length})`,
          amount: g.totalMonthly,
          percent: g.percent,
          color: g.color,
        }))
        .sort((a, b) => b.amount - a.amount);
    }
    return [...filteredViews]
      .sort((a, b) => b.amount - a.amount)
      .map((v, idx) => ({
        key: String(v.item.id),
        label: v.holder ? `${v.item.name} · ${v.holder}` : v.item.name,
        amount: v.amount,
        percent: monthlyTotal > 0 ? (v.amount / monthlyTotal) * 100 : 0,
        color: SUB_BAR_COLORS[idx % SUB_BAR_COLORS.length],
      }));
  }, [breakdownMode, filteredViews, allMonthViews, monthlyTotal]);

  // ---------------------------------------------------------------------------
  // TAB: ADD
  // ---------------------------------------------------------------------------
  if (tab === "add") {
    const parsedAmount = Number(amount.replace(",", ".")) || 0;
    const previewMonthly =
      billingCycle === "annual" && parsedAmount > 0
        ? Math.round((parsedAmount / 12) * 100) / 100
        : parsedAmount;
    const parsedDay = Math.max(1, Math.min(31, Number(day) || 10));
    const currentDuePreview = getDueDateForMonth(currentMonth, parsedDay);

    return (
      <section className="fixed-page form-page">
        <h1>Nova assinatura</h1>
        <p>
          Agrupe serviços recorrentes, defina o titular e acompanhe as
          mensalidades com vencimento mensal.
        </p>

        <div className="sub-presets-card">
          <div className="sub-presets-head">
            <span>Atalhos rápidos</span>
            <small>Toque para preencher serviço, grupo e titular</small>
          </div>
          <div className="sub-presets-grid">
            {SUBSCRIPTION_PRESETS.map((preset) => {
              const exists = activeNamesLower.has(preset.name.toLowerCase());
              const isSelected =
                name.trim().toLowerCase() === preset.name.toLowerCase();
              return (
                <button
                  key={preset.name}
                  type="button"
                  className={`sub-preset-btn${isSelected ? " active" : ""}${exists ? " exists" : ""}`}
                  onClick={() => applyPreset(preset)}
                >
                  <i
                    className="carbon-swatch"
                    style={{
                      backgroundColor: SUBSCRIPTION_GROUP_META[preset.group].color,
                    }}
                  />
                  <span>{preset.name}</span>
                  {exists && <em title="Já cadastrada">✓</em>}
                </button>
              );
            })}
          </div>
        </div>

        <form className="fixed-form" onSubmit={addItem}>
          <label>
            Serviço
            <input
              list="subscription-name-suggestions"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Ex.: Claro Residencial, Netflix, ChatGPT"
              required
            />
            <datalist id="subscription-name-suggestions">
              {SUBSCRIPTION_PRESETS.map((p) => (
                <option key={p.name} value={p.name} />
              ))}
              <option value="Gemini" />
              <option value="Spotify" />
              <option value="YouTube Premium" />
              <option value="GranConcursos" />
            </datalist>
          </label>

          <label>
            Grupo
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value as SubscriptionGroup);
                setGroupTouched(true);
              }}
            >
              {SUBSCRIPTION_GROUP_ORDER.map((g) => (
                <option key={g} value={g}>
                  {SUBSCRIPTION_GROUP_META[g].label}
                </option>
              ))}
            </select>
          </label>

          <div className="sub-field-group">
            <span className="sub-field-label">Titular</span>
            <Chips
              values={["Anderson", "Juliana", ""]}
              value={holder}
              onChange={(v) => {
                setHolder(v as SubscriptionHolder | "");
                setHolderTouched(true);
              }}
              labels={{
                Anderson: "Anderson",
                Juliana: "Juliana",
                "": "Não definido",
              }}
            />
          </div>

          <div className="sub-field-group">
            <span className="sub-field-label">Periodicidade</span>
            <Chips
              values={["monthly", "annual"]}
              value={billingCycle}
              onChange={(v) => setBillingCycle(v as SubscriptionBillingCycle)}
              labels={{ monthly: "Mensal", annual: "Anual" }}
            />
          </div>

          <div className="form-row-2">
            <label>
              {billingCycle === "annual"
                ? "Valor anual (R$)"
                : "Valor mensal (R$)"}
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) =>
                  setAmount(e.target.value.replace(/[^0-9,.]/g, ""))
                }
                placeholder="0,00"
                required
              />
            </label>
            <label>
              Dia do vencimento
              <input
                type="number"
                min="1"
                max="31"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                required
              />
            </label>
          </div>

          {billingCycle === "annual" && parsedAmount > 0 && (
            <small className="field-hint">
              No dashboard geral e no total mensal, será contabilizado o
              equivalente de <b>{brl(previewMonthly)}/mês</b> ({brl(parsedAmount)}/ano).
            </small>
          )}

          <PaymentMethodField
            mode={payMode}
            installments={installments}
            onChangeMode={setPayMode}
            onChangeInstallments={setInstallments}
            amount={parsedAmount}
            optional
          />

          <div className={`condo-party-hall-box${markCurrentPaid ? " active" : ""}`}>
            <label className="condo-check">
              <input
                type="checkbox"
                checked={markCurrentPaid}
                onChange={(e) => setMarkCurrentPaid(e.target.checked)}
              />
              <span>
                Mensalidade de {brMonth(currentMonth)} já paga
              </span>
            </label>
            {markCurrentPaid ? (
              <label>
                Data do pagamento
                <input
                  type="date"
                  value={initialPaidDate}
                  onChange={(e) => setInitialPaidDate(e.target.value)}
                />
              </label>
            ) : (
              <small className="field-hint">
                A mensalidade de {brMonth(currentMonth)} já será exibida com
                vencimento em <b>{brDate(currentDuePreview)}</b> e considerada
                no cálculo mensal da Visão Geral.
              </small>
            )}
          </div>

          <button type="submit">Salvar assinatura</button>
        </form>
      </section>
    );
  }

  // ---------------------------------------------------------------------------
  // TAB: HISTORY
  // ---------------------------------------------------------------------------
  if (tab === "history") {
    const filteredTotal = filteredHistoryPayments.reduce(
      (s, p) => s + p.amount,
      0,
    );
    const monthTotals = new Map<string, number>();
    const serviceTotals = new Map<string, { total: number; count: number }>();
    for (const p of historyPeriodPayments) {
      const ym = getPaymentCompetenceMonth(p);
      monthTotals.set(ym, (monthTotals.get(ym) ?? 0) + p.amount);
      const prev = serviceTotals.get(p.itemName) ?? { total: 0, count: 0 };
      prev.total += p.amount;
      prev.count += 1;
      serviceTotals.set(p.itemName, prev);
    }

    const presentGroups = SUBSCRIPTION_GROUP_ORDER.filter((g) =>
      historyPeriodPayments.some((p) => {
        const linked = itemById.get(p.itemId);
        const resolved =
          p.group ??
          resolveSubscriptionGroup({ name: p.itemName, group: linked?.group });
        return resolved === g;
      }),
    );

    const hasUnassignedHistory = historyPeriodPayments.some(
      (p) => !resolvePaymentHolder(p, itemById),
    );
    const holderFilterValues = hasUnassignedHistory
      ? ["all", ...SUBSCRIPTION_HOLDERS, "unassigned"]
      : ["all", ...SUBSCRIPTION_HOLDERS];
    const holderFilterLabels: Record<string, string> = {
      all: "Todos titulares",
      Anderson: "Anderson",
      Juliana: "Juliana",
      unassigned: "Sem titular",
    };

    return (
      <section className="history-page">
        <div className="title-row">
          <div>
            <h1>Histórico de Assinaturas</h1>
            <p>
              {filteredHistoryPayments.length}{" "}
              {filteredHistoryPayments.length === 1
                ? "mensalidade exibida"
                : "mensalidades exibidas"}
              {filteredHistoryPayments.length > 0
                ? ` · ${brl(filteredTotal)}`
                : ""}
            </p>
          </div>
          <div className="period-control">
            <Chips
              values={["6 meses", "1 ano", "Tudo"]}
              value={historyPeriod}
              onChange={(v) => setHistoryPeriod(v as PeriodOption)}
            />
          </div>
        </div>

        <div className="filter-strip">
          <Chips
            values={holderFilterValues}
            value={historyHolderFilter}
            onChange={setHistoryHolderFilter}
            labels={holderFilterLabels}
          />
        </div>

        {presentGroups.length > 1 && (
          <div className="filter-strip">
            <Chips
              values={["all", ...presentGroups]}
              value={historyGroupFilter}
              onChange={setHistoryGroupFilter}
              labels={{
                all: "Todos os grupos",
                ...Object.fromEntries(
                  presentGroups.map((g) => [
                    g,
                    SUBSCRIPTION_GROUP_META[g].shortLabel,
                  ]),
                ),
              }}
            />
          </div>
        )}

        <div className="filter-strip">
          <Chips
            values={["all", "paid", "open"]}
            value={historyStatusFilter}
            onChange={(v) =>
              setHistoryStatusFilter(v as "all" | "paid" | "open")
            }
            labels={{ all: "Todos status", paid: "Pagas", open: "Em aberto" }}
          />
        </div>

        {subscriptionPayments.length > 0 && (
          <div className="report-bar">
            <span>Relatório ({historyPeriod})</span>
            <div className="report-bar-actions">
              <button
                type="button"
                onClick={() => {
                  printHtmlReport(
                    buildSubscriptionsHtml(
                      filteredHistoryPayments,
                      itemById,
                      historyPeriod,
                    ),
                  );
                  notify(
                    "Relatório de assinaturas pronto para imprimir/salvar PDF.",
                  );
                }}
              >
                Exportar PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  download(
                    `assinaturas_${getTodayIso()}.csv`,
                    buildSubscriptionsCsv(
                      filteredHistoryPayments,
                      itemById,
                      historyPeriod,
                    ),
                    "text/csv;charset=utf-8",
                  );
                  notify("Planilha Excel (.csv) exportada.");
                }}
              >
                Excel (.csv)
              </button>
            </div>
          </div>
        )}

        {filteredHistoryPayments.length === 0 ? (
          <Empty
            icon={<ControlIcon name="subscription" size={34} />}
            title="Nenhuma mensalidade encontrada."
            text={
              subscriptionPayments.length === 0
                ? "Marque suas assinaturas como pagas ou registre mensalidades no painel para acompanhar o histórico aqui."
                : "Ajuste os filtros de período, titular, grupo ou status para visualizar outras mensalidades."
            }
            actionLabel={
              subscriptionPayments.length === 0 && onNavigate
                ? "Ir para assinaturas"
                : undefined
            }
            onAction={
              subscriptionPayments.length === 0 && onNavigate
                ? () => onNavigate("dashboard")
                : undefined
            }
          />
        ) : (
          <div className="list">
            {filteredHistoryPayments.map((p) => {
              const rowKey = String(p.id);
              const isExpanded = expandedKey === rowKey;
              const linked = itemById.get(p.itemId);
              const ym = getPaymentCompetenceMonth(p);
              const mTotal = monthTotals.get(ym) ?? p.amount;
              const sharePct = mTotal > 0 ? (p.amount / mTotal) * 100 : 100;
              const svcStats = serviceTotals.get(p.itemName);
              const paid = isSubscriptionPaymentPaid(p);
              const overdue = !paid && p.dueDate < todayIso;
              const holderVal = resolvePaymentHolder(p, itemById);
              const groupKey =
                p.group ??
                resolveSubscriptionGroup({
                  name: p.itemName,
                  group: linked?.group,
                });

              return (
                <article
                  className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                  key={rowKey}
                >
                  <div className="energy-row-header">
                    <div className="row-main">
                      <div className="row-title-line">
                        <strong>{p.itemName}</strong>
                        <span
                          className={`status-pill ${paid ? "status-paid" : overdue ? "flag-vermelha1" : "status-open"}`}
                        >
                          {paid ? "Paga" : overdue ? "Vencida" : "Em aberto"}
                        </span>
                        {holderVal && (
                          <span
                            className={`status-pill sub-holder-pill sub-holder-${holderVal.toLowerCase()}`}
                          >
                            {holderVal}
                          </span>
                        )}
                        <span className="status-pill">
                          {shortMonthLabel(ym)}
                        </span>
                      </div>
                      <span>
                        {SUBSCRIPTION_GROUP_META[groupKey].shortLabel} · Venc.{" "}
                        {brDate(p.dueDate)}
                        {paid && p.paidDate
                          ? ` · Pago em ${brDate(p.paidDate)}`
                          : ""}
                        {p.mode
                          ? ` · ${formatPaymentLabel(p.mode, p.installments)}`
                          : ""}
                      </span>
                    </div>
                    <div className="row-right">
                      <b>{brl(p.amount)}</b>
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
                          aria-label={`Detalhes da mensalidade ${p.itemName}`}
                        >
                          {isExpanded ? "▴" : "▾"}
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => void toggleExistingPaymentPaid(p)}
                          title={paid ? "Marcar em aberto" : "Marcar como paga"}
                          aria-label={
                            paid
                              ? `Reabrir ${p.itemName}`
                              : `Pagar ${p.itemName}`
                          }
                        >
                          {paid ? "↺" : "✓"}
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            setMensalidadeModal({ kind: "edit", payment: p })
                          }
                          title="Editar mensalidade"
                          aria-label={`Editar mensalidade ${p.itemName}`}
                        >
                          ✎
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="energy-row-detail">
                      <div className="energy-detail-meta">
                        <span>
                          Grupo:{" "}
                          <b>{SUBSCRIPTION_GROUP_META[groupKey].label}</b>
                        </span>
                        <span>
                          Titular: <b>{holderVal ?? "Não definido"}</b>
                        </span>
                        <span>
                          Competência: <b>{brMonth(ym)}</b>
                        </span>
                        <span>
                          Vencimento: <b>{brDate(p.dueDate)}</b>
                        </span>
                        {paid && p.paidDate && (
                          <span>
                            Pago em: <b>{brDate(p.paidDate)}</b>
                          </span>
                        )}
                        {p.mode && (
                          <span>
                            Pagamento:{" "}
                            <b>
                              {formatPaymentDetail(
                                p.mode,
                                p.installments,
                                p.amount,
                              )}
                            </b>
                          </span>
                        )}
                        {linked && (
                          <span>
                            Plano:{" "}
                            <b>{linked.active ? "Ativo" : "Arquivado"}</b>
                          </span>
                        )}
                      </div>

                      {p.notes && <p className="row-notes">{p.notes}</p>}

                      <div className="energy-detail-breakdown">
                        <div className="energy-detail-line">
                          <span>Valor nesta competência</span>
                          <b>
                            {brl(p.amount)}{" "}
                            <small>({fmtDecimal(sharePct, 1)}% do mês)</small>
                          </b>
                        </div>
                        {linked && (
                          <div className="energy-detail-line">
                            <span>Valor mensal atual do plano</span>
                            <b>{brl(getMonthlySubscriptionAmount(linked))}</b>
                          </div>
                        )}
                        {svcStats && (
                          <div className="energy-detail-line">
                            <span>
                              Acumulado ({historyPeriod} · {svcStats.count}×)
                            </span>
                            <b>{brl(svcStats.total)}</b>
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

        {mensalidadeModal && (
          <SubscriptionMensalidadeModal
            state={mensalidadeModal}
            todayIso={todayIso}
            close={() => setMensalidadeModal(null)}
            notify={notify}
            done={async (msg) => {
              setMensalidadeModal(null);
              await refresh();
              notify(msg);
            }}
          />
        )}
      </section>
    );
  }

  if (tab !== "dashboard") {
    return (
      <section className="fixed-page">
        <h1>Assinaturas</h1>
        <p>Gerencie seus serviços pela aba Registrar.</p>
      </section>
    );
  }

  // ---------------------------------------------------------------------------
  // TAB: DASHBOARD
  // ---------------------------------------------------------------------------
  const paidViews = filteredViews.filter((v) => v.paid);
  const paidTotal = paidViews.reduce((sum, v) => sum + v.amount, 0);
  const openTotal = Math.max(0, monthlyTotal - paidTotal);
  const overdueCount = filteredViews.filter((v) => v.overdue).length;
  const openCount = filteredViews.length - paidViews.length;

  // Evolution chart by competence month
  const monthlyMap = new Map<string, { total: number; count: number }>();
  for (const p of dashboardPayments) {
    const ym = getPaymentCompetenceMonth(p);
    if (!ym) continue;
    const cur = monthlyMap.get(ym) ?? { total: 0, count: 0 };
    cur.total += p.amount;
    cur.count += 1;
    monthlyMap.set(ym, cur);
  }
  const chartPoints = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, data]) => ({
      key: ym,
      label: shortMonthLabel(ym),
      value: data.total,
      sublabel: `${data.count} ${data.count === 1 ? "mensalidade" : "mensalidades"}`,
    }));

  const isCurrentMonth = selectedMonth === currentMonth;

  const toggleGroupCollapse = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="dashboard fixed-page">
      <div className="title-row">
        <div>
          <h1>Assinaturas</h1>
          <p>
            {active.length > 0
              ? `${brl(holderSummary.grandTotal)}/mês · ${active.length} ${active.length === 1 ? "assinatura ativa" : "assinaturas ativas"}`
              : "Organize assinaturas por grupo, titular e mensalidades"}
          </p>
        </div>
        <div className="overview-month-control">
          <div className="overview-month-picker">
            <button
              type="button"
              className="overview-month-nav"
              aria-label="Mês anterior"
              onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, -1))}
            >
              <ControlIcon name="chevron_left" size={16} />
            </button>
            <select
              className="overview-month-select"
              aria-label="Selecionar mês de competência das assinaturas"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            >
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {fullMonthLabel(ym)}
                  {ym === currentMonth ? " (Atual)" : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="overview-month-nav"
              aria-label="Próximo mês"
              onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, 1))}
            >
              <ControlIcon name="chevron_right" size={16} />
            </button>
          </div>
          {!isCurrentMonth && (
            <button
              type="button"
              className="overview-month-today"
              onClick={() => setSelectedMonth(currentMonth)}
            >
              Mês atual
            </button>
          )}
        </div>
      </div>

      {active.length === 0 ? (
        <Empty
          icon={<ControlIcon name="subscription" size={34} />}
          title="Nenhuma assinatura cadastrada."
          text="Cadastre seus serviços como Claro, Netflix, Amazon Prime, F1 TV, Google One, iCloud e ChatGPT agrupados por categoria e titular."
          actionLabel={onNavigate ? "Nova assinatura" : undefined}
          onAction={onNavigate ? () => onNavigate("add") : undefined}
        />
      ) : (
        <>
          <div className="carbon-kpi-strip">
            <article className="carbon-kpi-tile carbon-kpi-primary">
              <span className="eyebrow">
                PREVISTO · {shortMonthLabel(selectedMonth)}
                {effectiveHolderFilter !== "all"
                  ? ` · ${effectiveHolderFilter === "unassigned" ? "SEM TITULAR" : effectiveHolderFilter.toUpperCase()}`
                  : ""}
              </span>
              <strong>
                <CountUpValue value={monthlyTotal} format={brl} />
              </strong>
              <small>
                {filteredViews.length}{" "}
                {filteredViews.length === 1
                  ? "assinatura ativa"
                  : "assinaturas ativas"}
              </small>
            </article>

            <article className="carbon-kpi-tile">
              <span className="eyebrow">PAGO NO MÊS</span>
              <strong className="text-good">
                <CountUpValue value={paidTotal} format={brl} />
              </strong>
              <small>
                {paidViews.length} de {filteredViews.length} quitadas
              </small>
            </article>

            <article className="carbon-kpi-tile">
              <span className="eyebrow">EM ABERTO</span>
              <strong
                className={
                  overdueCount > 0
                    ? "text-danger"
                    : openTotal > 0
                      ? "text-warn"
                      : "text-good"
                }
              >
                <CountUpValue value={openTotal} format={brl} />
              </strong>
              <small className={overdueCount > 0 ? "text-danger" : undefined}>
                {openCount === 0
                  ? "Tudo em dia neste mês"
                  : overdueCount > 0
                    ? `${overdueCount} vencida${overdueCount === 1 ? "" : "s"} · ${openCount} pendente${openCount === 1 ? "" : "s"}`
                    : `${openCount} pendente${openCount === 1 ? "" : "s"}`}
              </small>
            </article>
          </div>

          {/* Resumo por Titular (Anderson vs Juliana) */}
          <div className="sub-holder-strip">
            {SUBSCRIPTION_HOLDERS.map((h) => {
              const stats =
                h === "Anderson"
                  ? holderSummary.anderson
                  : holderSummary.juliana;
              const pct =
                holderSummary.grandTotal > 0
                  ? (stats.total / holderSummary.grandTotal) * 100
                  : 0;
              const isSelected = effectiveHolderFilter === h;
              return (
                <button
                  key={h}
                  type="button"
                  className={`sub-holder-card sub-holder-card-${h.toLowerCase()}${isSelected ? " active" : ""}`}
                  aria-pressed={isSelected}
                  onClick={() =>
                    setHolderFilter((prev) => (prev === h ? "all" : h))
                  }
                >
                  <div className="sub-holder-card-top">
                    <span className="sub-holder-card-name">
                      <i className="sub-holder-dot" />
                      {h}
                    </span>
                    <small>{fmtDecimal(pct, 0)}%</small>
                  </div>
                  <strong>{brl(stats.total)}</strong>
                  <span className="sub-holder-card-meta">
                    {stats.count}{" "}
                    {stats.count === 1 ? "assinatura" : "assinaturas"}
                    {stats.count > 0 ? ` · ${brl(stats.paid)} pago` : ""}
                  </span>
                </button>
              );
            })}
            {holderSummary.unassigned.count > 0 && (
              <button
                type="button"
                className={`sub-holder-card sub-holder-card-unassigned${effectiveHolderFilter === "unassigned" ? " active" : ""}`}
                aria-pressed={effectiveHolderFilter === "unassigned"}
                onClick={() =>
                  setHolderFilter((prev) =>
                    prev === "unassigned" ? "all" : "unassigned",
                  )
                }
              >
                <div className="sub-holder-card-top">
                  <span className="sub-holder-card-name">
                    <i className="sub-holder-dot" />
                    Sem titular
                  </span>
                  <small>
                    {fmtDecimal(
                      holderSummary.grandTotal > 0
                        ? (holderSummary.unassigned.total /
                            holderSummary.grandTotal) *
                            100
                        : 0,
                      0,
                    )}
                    %
                  </small>
                </div>
                <strong>{brl(holderSummary.unassigned.total)}</strong>
                <span className="sub-holder-card-meta">
                  {holderSummary.unassigned.count}{" "}
                  {holderSummary.unassigned.count === 1
                    ? "assinatura"
                    : "assinaturas"}
                </span>
              </button>
            )}
          </div>

          {/* Controles de agrupamento e filtro */}
          <div className="sub-controls-bar">
            <div className="sub-control-item">
              <span className="sub-control-label">Agrupar por</span>
              <Chips
                values={["group", "holder", "due"]}
                value={groupMode}
                onChange={(v) => setGroupMode(v as GroupMode)}
                labels={{
                  group: "Categoria",
                  holder: "Titular",
                  due: "Vencimento",
                }}
              />
            </div>
            {effectiveHolderFilter !== "all" && (
              <button
                type="button"
                className="sub-clear-filter-btn"
                onClick={() => setHolderFilter("all")}
              >
                Mostrar todos os titulares ×
              </button>
            )}
          </div>

          {/* Lista agrupada de assinaturas */}
          {groupedSections.length === 0 ? (
            <Empty
              icon={<ControlIcon name="subscription" size={30} />}
              title="Nenhuma assinatura neste filtro."
              text="Limpe o filtro de titular para visualizar todas as assinaturas cadastradas."
              actionLabel="Mostrar todas"
              onAction={() => setHolderFilter("all")}
            />
          ) : (
            <div className="sub-groups-stack">
              {groupedSections.map((section) => {
                const isCollapsed = Boolean(collapsedGroups[section.key]);
                return (
                  <section className="sub-group-card" key={section.key}>
                    <button
                      type="button"
                      className="sub-group-head"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleGroupCollapse(section.key)}
                    >
                      <div className="sub-group-head-left">
                        <i
                          className="carbon-swatch"
                          style={{ backgroundColor: section.color }}
                        />
                        <div className="sub-group-title-wrap">
                          <h2>{section.label}</h2>
                          <small>
                            {section.items.length}{" "}
                            {section.items.length === 1
                              ? "serviço"
                              : "serviços"}{" "}
                            · {section.paidCount}/{section.items.length} pagas
                            {section.overdueCount > 0
                              ? ` · ${section.overdueCount} vencida${section.overdueCount === 1 ? "" : "s"}`
                              : ""}
                          </small>
                        </div>
                      </div>
                      <div className="sub-group-head-right">
                        <div className="sub-group-total">
                          <b>{brl(section.totalMonthly)}</b>
                          <small>{fmtDecimal(section.percent, 0)}%</small>
                        </div>
                        <span className="sub-group-chevron" aria-hidden="true">
                          {isCollapsed ? "▾" : "▴"}
                        </span>
                      </div>
                    </button>

                    {!isCollapsed && (
                      <div className="sub-group-list">
                        {section.items.map((view) => {
                          const { item } = view;
                          const rowKey = `sub-${item.id}`;
                          const isExpanded = expandedKey === rowKey;
                          const itemAllPayments = subscriptionPayments.filter(
                            (p) => p.itemId === item.id,
                          );
                          const otherMonthsPayments = itemAllPayments.filter(
                            (p) => getPaymentCompetenceMonth(p) !== selectedMonth,
                          );

                          return (
                            <article
                              className={`row energy-row sub-item-row${isExpanded ? " energy-row-expanded" : ""}`}
                              key={item.id}
                            >
                              <div className="energy-row-header">
                                <div className="row-main">
                                  <div className="row-title-line">
                                    <strong>{item.name}</strong>
                                    {view.holder && (
                                      <span
                                        className={`status-pill sub-holder-pill sub-holder-${view.holder.toLowerCase()}`}
                                      >
                                        {view.holder}
                                      </span>
                                    )}
                                    <span
                                      className={`status-pill ${view.paid ? "status-paid" : view.overdue ? "flag-vermelha1" : "status-open"}`}
                                    >
                                      {view.paid
                                        ? "Paga"
                                        : view.overdue
                                          ? "Vencida"
                                          : "Em aberto"}
                                    </span>
                                    {view.billingCycle === "annual" && (
                                      <span className="status-pill">Anual</span>
                                    )}
                                  </div>
                                  <span>
                                    Venc. {brDate(view.dueDate)}
                                    {view.paid && view.paidDate
                                      ? ` · Pago em ${brDate(view.paidDate)}`
                                      : ""}
                                    {groupMode !== "group"
                                      ? ` · ${SUBSCRIPTION_GROUP_META[view.group].shortLabel}`
                                      : ""}
                                    {view.mode
                                      ? ` · ${formatPaymentLabel(view.mode, view.installments)}`
                                      : ""}
                                  </span>
                                </div>
                                <div className="row-right">
                                  <b>{brl(view.amount)}</b>
                                  <div className="row-actions">
                                    <button
                                      type="button"
                                      className="mini-btn"
                                      onClick={() =>
                                        setExpandedKey(
                                          isExpanded ? null : rowKey,
                                        )
                                      }
                                      title={
                                        isExpanded
                                          ? "Ocultar detalhes"
                                          : "Ver titular e mensalidades"
                                      }
                                      aria-expanded={isExpanded}
                                      aria-label={`Detalhes de ${item.name}`}
                                    >
                                      {isExpanded ? "▴" : "▾"}
                                    </button>
                                    <button
                                      type="button"
                                      className="mini-btn"
                                      onClick={() =>
                                        void togglePaidForMonth(view)
                                      }
                                      title={
                                        view.paid
                                          ? "Reabrir mensalidade do mês"
                                          : "Marcar mensalidade como paga"
                                      }
                                      aria-label={
                                        view.paid
                                          ? `Reabrir ${item.name}`
                                          : `Marcar ${item.name} como paga`
                                      }
                                    >
                                      {view.paid ? "↺" : "✓"}
                                    </button>
                                    <button
                                      type="button"
                                      className="mini-btn"
                                      onClick={() => setEditingItem(item)}
                                      title="Editar assinatura"
                                      aria-label={`Editar ${item.name}`}
                                    >
                                      ✎
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="energy-row-detail">
                                  {/* Seletor rápido de titular dentro da assinatura */}
                                  <div className="sub-holder-inline">
                                    <span>Titular da assinatura</span>
                                    <div className="sub-holder-toggle-group">
                                      {SUBSCRIPTION_HOLDERS.map((h) => {
                                        const activeHolder = view.holder === h;
                                        return (
                                          <button
                                            key={h}
                                            type="button"
                                            className={`sub-holder-toggle sub-holder-toggle-${h.toLowerCase()}${activeHolder ? " active" : ""}`}
                                            aria-pressed={activeHolder}
                                            onClick={() =>
                                              void quickUpdateHolder(item, h)
                                            }
                                          >
                                            {activeHolder ? "✓ " : ""}
                                            {h}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div className="energy-detail-meta">
                                    <span>
                                      Grupo:{" "}
                                      <b>
                                        {SUBSCRIPTION_GROUP_META[view.group].label}
                                      </b>
                                    </span>
                                    <span>
                                      Vencimento padrão:{" "}
                                      <b>Dia {item.dueDay}</b>
                                    </span>
                                    <span>
                                      Periodicidade:{" "}
                                      <b>
                                        {view.billingCycle === "annual"
                                          ? `Anual (${brl(item.amount)}/ano · ${brl(getMonthlySubscriptionAmount(item))}/mês)`
                                          : "Mensal"}
                                      </b>
                                    </span>
                                    {view.mode && (
                                      <span>
                                        Pagamento:{" "}
                                        <b>
                                          {formatPaymentDetail(
                                            view.mode,
                                            view.installments,
                                            view.amount,
                                          )}
                                        </b>
                                      </span>
                                    )}
                                    <span>
                                      Custo anual:{" "}
                                      <b>{brl(getAnnualSubscriptionAmount(item))}</b>
                                    </span>
                                  </div>

                                  {/* Mensalidades dentro da assinatura */}
                                  <div className="sub-mensalidades-box">
                                    <div className="sub-mensalidades-head">
                                      <span>
                                        Mensalidades ({itemAllPayments.length + (view.payment ? 0 : 1)})
                                      </span>
                                      <button
                                        type="button"
                                        className="condo-party-add-btn"
                                        onClick={() =>
                                          setMensalidadeModal({
                                            kind: "create",
                                            item,
                                            month: shiftMonthKey(
                                              selectedMonth,
                                              view.payment ? 1 : 0,
                                            ),
                                          })
                                        }
                                      >
                                        + Lançar mensalidade
                                      </button>
                                    </div>

                                    {/* Mensalidade da competência selecionada */}
                                    <div className="sub-mensalidade-item sub-mensalidade-current">
                                      <div className="sub-mensalidade-info">
                                        <div className="sub-mensalidade-title">
                                          <strong>
                                            {brMonth(selectedMonth)}
                                          </strong>
                                          <span
                                            className={`status-pill ${view.paid ? "status-paid" : view.overdue ? "flag-vermelha1" : "status-open"}`}
                                          >
                                            {view.paid
                                              ? "Paga"
                                              : view.overdue
                                                ? "Vencida"
                                                : "Em aberto"}
                                          </span>
                                        </div>
                                        <small>
                                          Venc. {brDate(view.dueDate)}
                                          {view.paid && view.paidDate
                                            ? ` · Pago em ${brDate(view.paidDate)}`
                                            : ""}
                                        </small>
                                      </div>
                                      <div className="sub-mensalidade-right">
                                        <b>{brl(view.amount)}</b>
                                        <div className="row-actions">
                                          <button
                                            type="button"
                                            className="mini-btn"
                                            onClick={() =>
                                              void togglePaidForMonth(view)
                                            }
                                            title={
                                              view.paid
                                                ? "Reabrir mensalidade"
                                                : "Marcar mensalidade como paga"
                                            }
                                          >
                                            {view.paid ? "↺" : "✓"}
                                          </button>
                                          <button
                                            type="button"
                                            className="mini-btn"
                                            onClick={() =>
                                              setMensalidadeModal(
                                                view.payment
                                                  ? {
                                                      kind: "edit",
                                                      payment: view.payment,
                                                    }
                                                  : {
                                                      kind: "create",
                                                      item,
                                                      month: selectedMonth,
                                                    },
                                              )
                                            }
                                            title="Editar mensalidade deste mês"
                                          >
                                            ✎
                                          </button>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Outras mensalidades registradas desta assinatura */}
                                    {otherMonthsPayments.slice(0, 5).map((mp) => {
                                      const mpPaid =
                                        isSubscriptionPaymentPaid(mp);
                                      const mpOverdue =
                                        !mpPaid && mp.dueDate < todayIso;
                                      const mpMonth =
                                        getPaymentCompetenceMonth(mp);
                                      return (
                                        <div
                                          className="sub-mensalidade-item"
                                          key={mp.id}
                                        >
                                          <div className="sub-mensalidade-info">
                                            <div className="sub-mensalidade-title">
                                              <strong>
                                                {brMonth(mpMonth)}
                                              </strong>
                                              <span
                                                className={`status-pill ${mpPaid ? "status-paid" : mpOverdue ? "flag-vermelha1" : "status-open"}`}
                                              >
                                                {mpPaid
                                                  ? "Paga"
                                                  : mpOverdue
                                                    ? "Vencida"
                                                    : "Em aberto"}
                                              </span>
                                            </div>
                                            <small>
                                              Venc. {brDate(mp.dueDate)}
                                              {mpPaid && mp.paidDate
                                                ? ` · Pago em ${brDate(mp.paidDate)}`
                                                : ""}
                                            </small>
                                          </div>
                                          <div className="sub-mensalidade-right">
                                            <b>{brl(mp.amount)}</b>
                                            <div className="row-actions">
                                              <button
                                                type="button"
                                                className="mini-btn"
                                                onClick={() =>
                                                  void toggleExistingPaymentPaid(
                                                    mp,
                                                  )
                                                }
                                                title={
                                                  mpPaid
                                                    ? "Reabrir"
                                                    : "Marcar paga"
                                                }
                                              >
                                                {mpPaid ? "↺" : "✓"}
                                              </button>
                                              <button
                                                type="button"
                                                className="mini-btn"
                                                onClick={() =>
                                                  setMensalidadeModal({
                                                    kind: "edit",
                                                    payment: mp,
                                                  })
                                                }
                                                title="Editar mensalidade"
                                              >
                                                ✎
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>

                                  <div className="fixed-actions">
                                    <button
                                      type="button"
                                      onClick={() => setEditingItem(item)}
                                    >
                                      Editar assinatura
                                    </button>
                                    <button
                                      type="button"
                                      className="fixed-archive"
                                      onClick={() => void archiveItem(item)}
                                    >
                                      Arquivar
                                    </button>
                                  </div>
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {/* Distribuição por grupo / titular / assinatura */}
          <article className="stats-card energy-breakdown-card">
            <div className="stats-head">
              <div>
                <h2>Distribuição mensal</h2>
                <p className="energy-breakdown-sub">
                  {shortMonthLabel(selectedMonth)} ·{" "}
                  {brl(
                    breakdownMode === "holder"
                      ? holderSummary.grandTotal
                      : monthlyTotal,
                  )}
                  /mês
                </p>
              </div>
              <Chips
                values={["group", "holder", "item"]}
                value={breakdownMode}
                onChange={(v) => setBreakdownMode(v as BreakdownMode)}
                labels={{
                  group: "Grupos",
                  holder: "Titular",
                  item: "Serviços",
                }}
              />
            </div>

            <div className="breakdown-list">
              {breakdownRows.map((row) => (
                <div className="breakdown-row" key={row.key}>
                  <div className="breakdown-row-head">
                    <span>{row.label}</span>
                    <b>
                      {brl(row.amount)}{" "}
                      <small>({fmtDecimal(row.percent, 1)}%)</small>
                    </b>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(100, Math.max(2, row.percent))}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="energy-breakdown-footnote">
              Projeção anual das assinaturas ativas:{" "}
              <b>{brl(holderSummary.grandTotal * 12)}/ano</b>
            </p>
          </article>

          {/* Evolução mensal de mensalidades */}
          <div className="sub-chart-wrap">
            <div className="sub-chart-period-bar">
              <span>Histórico no gráfico</span>
              <Chips
                values={["6 meses", "1 ano", "Tudo"]}
                value={dashboardPeriod}
                onChange={(v) => setDashboardPeriod(v as PeriodOption)}
              />
            </div>
            <TrendLineChart
              title="Evolução mensal de assinaturas"
              subtitle={`${dashboardPeriod} · mensalidades por competência`}
              points={chartPoints}
              formatValue={brl}
              gradientId="subTrendGrad"
              emptyText="Marque ou lance mensalidades para acompanhar a evolução mensal."
            />
          </div>

          {/* Assinaturas arquivadas */}
          {archived.length > 0 && (
            <div className="sub-archived-section">
              <button
                type="button"
                className="sub-archived-toggle"
                onClick={() => setShowArchived((prev) => !prev)}
              >
                <span>
                  Assinaturas arquivadas ({archived.length})
                </span>
                <span>{showArchived ? "▴" : "▾"}</span>
              </button>
              {showArchived && (
                <div className="list">
                  {archived.map((item) => (
                    <article className="row" key={item.id}>
                      <div className="row-main">
                        <strong>{item.name}</strong>
                        <span>
                          {SUBSCRIPTION_GROUP_META[resolveSubscriptionGroup(item)].label}
                          {item.holder ? ` · ${item.holder}` : ""} ·{" "}
                          {brl(getMonthlySubscriptionAmount(item))}/mês
                        </span>
                      </div>
                      <button
                        type="button"
                        className="condo-paid-quick-btn"
                        onClick={() => void reactivateItem(item)}
                      >
                        Reativar
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {editingItem && (
        <EditSubscriptionItemModal
          item={editingItem}
          close={() => setEditingItem(null)}
          notify={notify}
          done={async (msg) => {
            setEditingItem(null);
            await refresh();
            notify(msg);
          }}
        />
      )}

      {mensalidadeModal && (
        <SubscriptionMensalidadeModal
          state={mensalidadeModal}
          todayIso={todayIso}
          close={() => setMensalidadeModal(null)}
          notify={notify}
          done={async (msg) => {
            setMensalidadeModal(null);
            await refresh();
            notify(msg);
          }}
        />
      )}
    </section>
  );
}

function EditSubscriptionItemModal({
  item,
  close,
  notify,
  done,
}: {
  item: FixedItem;
  close: () => void;
  notify: (message: string, error?: boolean) => void;
  done: (message: string) => Promise<void>;
}) {
  const [name, setName] = useState(item.name);
  const [group, setGroup] = useState<SubscriptionGroup>(
    resolveSubscriptionGroup(item),
  );
  const [holder, setHolder] = useState<SubscriptionHolder | "">(
    resolveSubscriptionHolder(item) ?? "",
  );
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>(
    resolveBillingCycle(item),
  );
  const [amount, setAmount] = useState(item.amount.toFixed(2).replace(".", ","));
  const [day, setDay] = useState(String(item.dueDay));
  const [payMode, setPayMode] = useState(item.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(item.mode, item.installments),
  );

  const parsedVal = Number(amount.replace(",", ".")) || 0;

  return (
    <div className="modal">
      <article>
        <h2>Editar assinatura</h2>
        <label>
          Serviço
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Grupo
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value as SubscriptionGroup)}
          >
            {SUBSCRIPTION_GROUP_ORDER.map((g) => (
              <option key={g} value={g}>
                {SUBSCRIPTION_GROUP_META[g].label}
              </option>
            ))}
          </select>
        </label>
        <div className="sub-field-group">
          <span className="sub-field-label">Titular</span>
          <Chips
            values={["Anderson", "Juliana", ""]}
            value={holder}
            onChange={(v) => setHolder(v as SubscriptionHolder | "")}
            labels={{
              Anderson: "Anderson",
              Juliana: "Juliana",
              "": "Não definido",
            }}
          />
        </div>
        <div className="sub-field-group">
          <span className="sub-field-label">Periodicidade</span>
          <Chips
            values={["monthly", "annual"]}
            value={billingCycle}
            onChange={(v) => setBillingCycle(v as SubscriptionBillingCycle)}
            labels={{ monthly: "Mensal", annual: "Anual" }}
          />
        </div>
        <div className="form-row-2">
          <label>
            {billingCycle === "annual"
              ? "Valor anual (R$)"
              : "Valor mensal (R$)"}
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) =>
                setAmount(e.target.value.replace(/[^0-9,.]/g, ""))
              }
            />
          </label>
          <label>
            Dia do vencimento
            <input
              type="number"
              min="1"
              max="31"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
        </div>
        {billingCycle === "annual" && parsedVal > 0 && (
          <small className="field-hint">
            Equivalente mensal: <b>{brl(Math.round((parsedVal / 12) * 100) / 100)}/mês</b>
          </small>
        )}
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={parsedVal}
          optional
        />
        <div className="actions">
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (await iosConfirm(`Arquivar ${item.name}?`, true)) {
                await db.put("fixedItems", { ...item, active: false });
                await done(`${item.name} arquivada.`);
              }
            }}
          >
            Arquivar
          </button>
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              const val = Number(amount.replace(",", "."));
              const d = Number(day);
              if (
                !name.trim() ||
                !Number.isFinite(val) ||
                val <= 0 ||
                d < 1 ||
                d > 31
              ) {
                return notify(
                  "Verifique nome, valor e dia de vencimento.",
                  true,
                );
              }
              const safeMode = payMode.trim();
              const safeInstallments = normalizeInstallments(
                safeMode,
                installments,
              );
              const nextItem: FixedItem = {
                ...item,
                name: name.trim(),
                amount: Number(val.toFixed(2)),
                dueDay: d,
                group,
                billingCycle,
              };
              if (holder) {
                nextItem.holder = holder;
              } else {
                delete nextItem.holder;
              }
              if (safeMode) {
                nextItem.mode = safeMode;
              } else {
                delete nextItem.mode;
              }
              if (safeInstallments !== undefined) {
                nextItem.installments = safeInstallments;
              } else {
                delete nextItem.installments;
              }
              await db.put("fixedItems", nextItem);
              await done("Assinatura atualizada.");
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}

function SubscriptionMensalidadeModal({
  state,
  todayIso,
  close,
  notify,
  done,
}: {
  state: MensalidadeModalState;
  todayIso: string;
  close: () => void;
  notify: (message: string, error?: boolean) => void;
  done: (message: string) => Promise<void>;
}) {
  const isEdit = state.kind === "edit";
  const initialPayment = isEdit ? state.payment : null;
  const sourceItem = !isEdit ? state.item : null;

  const [itemName, setItemName] = useState(
    initialPayment ? initialPayment.itemName : sourceItem!.name,
  );
  const [amount, setAmount] = useState(
    (initialPayment
      ? initialPayment.amount
      : getMonthlySubscriptionAmount(sourceItem!)
    )
      .toFixed(2)
      .replace(".", ","),
  );
  const [dueDate, setDueDate] = useState(
    state.kind === "edit"
      ? state.payment.dueDate
      : getDueDateForMonth(state.month, state.item.dueDay),
  );
  const [paidDate, setPaidDate] = useState(initialPayment?.paidDate || "");
  const [holder, setHolder] = useState<SubscriptionHolder | "">(
    initialPayment?.holder ?? sourceItem?.holder ?? "",
  );
  const [payMode, setPayMode] = useState(
    initialPayment?.mode ?? sourceItem?.mode ?? "",
  );
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(
      initialPayment?.mode ?? sourceItem?.mode,
      initialPayment?.installments ?? sourceItem?.installments,
    ),
  );
  const [notes, setNotes] = useState(initialPayment?.notes || "");

  return (
    <div className="modal">
      <article>
        <h2>{isEdit ? "Editar mensalidade" : "Lançar mensalidade"}</h2>
        <label>
          Serviço
          <input
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
          />
        </label>
        <div className="sub-field-group">
          <span className="sub-field-label">Titular</span>
          <Chips
            values={["Anderson", "Juliana", ""]}
            value={holder}
            onChange={(v) => setHolder(v as SubscriptionHolder | "")}
            labels={{
              Anderson: "Anderson",
              Juliana: "Juliana",
              "": "Não definido",
            }}
          />
        </div>
        <div className="form-row-2">
          <label>
            Valor da mensalidade (R$)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) =>
                setAmount(e.target.value.replace(/[^0-9,.]/g, ""))
              }
            />
          </label>
          <label>
            Data de vencimento
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
        </div>
        <div className="condo-paid-row">
          <label>
            Data do pagamento (opcional)
            <input
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
            />
          </label>
          <div className="condo-paid-actions">
            {paidDate ? (
              <button
                type="button"
                className="condo-paid-quick-btn"
                onClick={() => setPaidDate("")}
              >
                Deixar em aberto
              </button>
            ) : (
              <button
                type="button"
                className="condo-paid-quick-btn"
                onClick={() => setPaidDate(todayIso)}
              >
                Pago hoje
              </button>
            )}
          </div>
          <small className="field-hint">
            Competência na Visão Geral:{" "}
            <b>{dueDate ? brMonth(dueDate.slice(0, 7)) : "—"}</b>
          </small>
        </div>
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={Number(amount.replace(",", "."))}
          optional
        />
        <label>
          Observações (opcional)
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Reajuste, desconto promocional"
          />
        </label>
        <div className="actions">
          {isEdit && initialPayment && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (
                  await iosConfirm(
                    `Excluir mensalidade de ${initialPayment.itemName}?`,
                    true,
                  )
                ) {
                  await db.delete("fixedPayments", initialPayment.id);
                  await done("Mensalidade excluída.");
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
              const val = Number(amount.replace(",", "."));
              if (
                !itemName.trim() ||
                !Number.isFinite(val) ||
                val <= 0 ||
                !dueDate
              ) {
                return notify(
                  "Verifique serviço, valor e data de vencimento.",
                  true,
                );
              }
              const safeMode = payMode.trim();
              const safeInstallments = normalizeInstallments(
                safeMode,
                installments,
              );
              const safePaid = paidDate.trim();
              const month = dueDate.slice(0, 7);

              const payload: Omit<FixedPayment, "id"> & { id?: number } = {
                ...(initialPayment ? { id: initialPayment.id } : {}),
                itemId: initialPayment ? initialPayment.itemId : sourceItem!.id,
                itemName: itemName.trim(),
                category: "subscription",
                amount: Number(val.toFixed(2)),
                dueDate,
                month,
                group:
                  initialPayment?.group ??
                  (sourceItem ? resolveSubscriptionGroup(sourceItem) : inferSubscriptionGroup(itemName)),
                ...(safePaid ? { paidDate: safePaid } : {}),
                ...(holder ? { holder } : {}),
                ...(safeMode ? { mode: safeMode } : {}),
                ...(safeInstallments !== undefined
                  ? { installments: safeInstallments }
                  : {}),
                ...(notes.trim() ? { notes: notes.trim() } : {}),
              };

              await db.put("fixedPayments", payload);
              await done(
                isEdit ? "Mensalidade atualizada." : "Mensalidade lançada.",
              );
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}
