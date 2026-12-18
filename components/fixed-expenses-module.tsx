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
  iosConfirm,
  normalizeInstallments,
  printHtmlReport,
  shortMonthLabel,
} from "@/lib/format";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import { db, type FixedItem, type FixedPayment } from "@/lib/storage";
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

function dueDateForCurrentMonth(day: number) {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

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
  return list.filter((p) => p.paidDate.slice(0, 7) >= cutoffYm);
}

function buildSubscriptionsCsv(
  payments: FixedPayment[],
  period: PeriodOption,
): string {
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const lines: string[] = [
    "Relatório de Assinaturas — Meus Controles",
    `Período;${escapeCsvCell(period)}`,
    `Gerado em;${brDate(getTodayIso())}`,
    `Total no período (R$);${total.toFixed(2).replace(".", ",")}`,
    "",
    "Serviço;Competência;Vencimento;Pago em;Pagamento;Valor (R$)",
  ];
  for (const p of payments) {
    lines.push(
      [
        escapeCsvCell(p.itemName),
        brMonth(p.dueDate.slice(0, 7)),
        brDate(p.dueDate),
        brDate(p.paidDate),
        escapeCsvCell(formatPaymentLabel(p.mode, p.installments)),
        p.amount.toFixed(2).replace(".", ","),
      ].join(";"),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

function buildSubscriptionsHtml(
  payments: FixedPayment[],
  period: PeriodOption,
): string {
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const rows = payments
    .map(
      (p) => `<tr>
        <td>${escapeHtml(p.itemName)}</td>
        <td>${escapeHtml(brMonth(p.dueDate.slice(0, 7)))}</td>
        <td>${escapeHtml(brDate(p.dueDate))}</td>
        <td>${escapeHtml(brDate(p.paidDate))}</td>
        <td>${escapeHtml(formatPaymentLabel(p.mode, p.installments) || "—")}</td>
        <td><strong>${escapeHtml(brl(p.amount))}</strong></td>
      </tr>`,
    )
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
    <div class="card"><span>Pagamentos</span><strong>${payments.length}</strong></div>
    <div class="card"><span>Total no período</span><strong>${escapeHtml(brl(total))}</strong></div>
  </div>
  <table>
    <thead><tr><th>Serviço</th><th>Competência</th><th>Vencimento</th><th>Pago em</th><th>Pagamento</th><th>Valor</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6">Nenhum pagamento neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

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
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("10");
  const [payMode, setPayMode] = useState("");
  const [installments, setInstallments] = useState<number | undefined>(
    undefined,
  );

  const [dashboardPeriod, setDashboardPeriod] = useState<PeriodOption>("6 meses");
  const [historyPeriod, setHistoryPeriod] = useState<PeriodOption>("Tudo");
  const [historyFilter, setHistoryFilter] = useState<string>("all");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<FixedItem | null>(null);
  const [editingPayment, setEditingPayment] = useState<FixedPayment | null>(null);

  const subscriptionItems = useMemo(
    () => items.filter((item) => item.category === "subscription"),
    [items],
  );
  const active = useMemo(
    () =>
      subscriptionItems
        .filter((item) => item.active)
        .sort((a, b) => a.dueDay - b.dueDay),
    [subscriptionItems],
  );
  const subscriptionPayments = useMemo(
    () =>
      payments
        .filter((payment) => payment.category === "subscription")
        .sort((a, b) => b.paidDate.localeCompare(a.paidDate)),
    [payments],
  );

  const month = getTodayIso().slice(0, 7);
  const currentMonthPayment = (id: number) =>
    subscriptionPayments.find(
      (p) => p.itemId === id && p.dueDate.slice(0, 7) === month,
    );

  const addItem = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!name.trim() || !Number.isFinite(value) || value <= 0 || Number(day) < 1 || Number(day) > 31) {
      notify("Informe nome, valor válido e dia de vencimento.", true);
      return;
    }
    const safeMode = payMode.trim();
    const safeInstallments = normalizeInstallments(safeMode, installments);
    await db.put("fixedItems", {
      name: name.trim(),
      category: "subscription",
      amount: value,
      dueDay: Number(day),
      active: true,
      ...(safeMode ? { mode: safeMode } : {}),
      ...(safeInstallments !== undefined ? { installments: safeInstallments } : {}),
    });
    setName("");
    setAmount("");
    setPayMode("");
    setInstallments(undefined);
    await refresh();
    notify("Assinatura cadastrada.");
  };

  const togglePaidThisMonth = async (item: FixedItem) => {
    const existing = currentMonthPayment(item.id);
    if (existing) {
      await db.delete("fixedPayments", existing.id);
      await refresh();
      notify(`${item.name} reaberto neste mês.`);
      return;
    }
    const safeMode = item.mode?.trim() || "";
    const safeInstallments = normalizeInstallments(safeMode, item.installments);
    await db.put("fixedPayments", {
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      amount: item.amount,
      dueDate: dueDateForCurrentMonth(item.dueDay),
      paidDate: getTodayIso(),
      ...(safeMode ? { mode: safeMode } : {}),
      ...(safeInstallments !== undefined ? { installments: safeInstallments } : {}),
    });
    await refresh();
    notify(`${item.name} marcado como pago.`);
  };

  const archive = async (item: FixedItem) => {
    await db.put("fixedItems", { ...item, active: false });
    await refresh();
    notify(`${item.name} arquivada.`);
  };

  const dashboardPayments = useMemo(
    () => filterPaymentsByPeriod(subscriptionPayments, dashboardPeriod),
    [subscriptionPayments, dashboardPeriod],
  );

  const historyPeriodPayments = useMemo(
    () => filterPaymentsByPeriod(subscriptionPayments, historyPeriod),
    [subscriptionPayments, historyPeriod],
  );

  const distinctServiceNames = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const p of subscriptionPayments) {
      if (!seen.has(p.itemName)) {
        seen.add(p.itemName);
        list.push(p.itemName);
      }
    }
    return list;
  }, [subscriptionPayments]);

  const useServiceFilter = distinctServiceNames.length > 1;
  const activeHistoryFilter =
    historyFilter === "all" ||
    (useServiceFilter
      ? distinctServiceNames.includes(historyFilter)
      : historyFilter === "current" || historyFilter === "previous")
      ? historyFilter
      : "all";

  const filteredHistoryPayments = useMemo(() => {
    return historyPeriodPayments.filter((p) => {
      if (activeHistoryFilter === "all") return true;
      if (useServiceFilter) return p.itemName === activeHistoryFilter;
      const isCurrent = p.paidDate.slice(0, 7) === month;
      return activeHistoryFilter === "current" ? isCurrent : !isCurrent;
    });
  }, [historyPeriodPayments, activeHistoryFilter, useServiceFilter, month]);

  if (tab === "add") {
    return (
      <section className="fixed-page form-page">
        <h1>Nova assinatura</h1>
        <p>Cadastre serviços mensais e o vencimento de cada cobrança.</p>
        <form className="fixed-form" onSubmit={addItem}>
          <label>
            Serviço
            <input
              list="subscription-name-suggestions"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Netflix, Claro Internet"
              required
            />
            <datalist id="subscription-name-suggestions">
              <option value="Claro · Internet casa" />
              <option value="Claro · Celular" />
              <option value="Netflix" />
              <option value="Amazon Prime" />
              <option value="Gemini" />
              <option value="GranConcursos" />
            </datalist>
          </label>
          <label>
            Valor mensal (R$)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9,.]/g, ""))}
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
          <PaymentMethodField
            mode={payMode}
            installments={installments}
            onChangeMode={setPayMode}
            onChangeInstallments={setInstallments}
            amount={Number(amount.replace(",", "."))}
            optional
          />
          <button type="submit">Salvar assinatura</button>
        </form>
      </section>
    );
  }

  if (tab === "history") {
    const filteredTotal = filteredHistoryPayments.reduce((s, p) => s + p.amount, 0);
    const monthTotals = new Map<string, number>();
    const serviceTotals = new Map<string, { total: number; count: number }>();
    for (const p of historyPeriodPayments) {
      const ym = p.paidDate.slice(0, 7);
      monthTotals.set(ym, (monthTotals.get(ym) ?? 0) + p.amount);
      const prev = serviceTotals.get(p.itemName) ?? { total: 0, count: 0 };
      prev.total += p.amount;
      prev.count += 1;
      serviceTotals.set(p.itemName, prev);
    }

    const filterValues = useServiceFilter
      ? ["all", ...distinctServiceNames]
      : ["all", "current", "previous"];
    const filterLabels: Record<string, string> = useServiceFilter
      ? {
          all: "Todas",
          ...Object.fromEntries(distinctServiceNames.map((s) => [s, s])),
        }
      : {
          all: "Todos",
          current: "Mês atual",
          previous: "Anteriores",
        };

    return (
      <section className="history-page">
        <div className="title-row">
          <div>
            <h1>Histórico de Assinaturas</h1>
            <p>
              {filteredHistoryPayments.length}{" "}
              {filteredHistoryPayments.length === 1
                ? "pagamento exibido"
                : "pagamentos exibidos"}
              {filteredHistoryPayments.length > 0 ? ` · ${brl(filteredTotal)}` : ""}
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
            values={filterValues}
            value={activeHistoryFilter}
            onChange={setHistoryFilter}
            labels={filterLabels}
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
                    buildSubscriptionsHtml(historyPeriodPayments, historyPeriod),
                  );
                  notify("Relatório de assinaturas pronto para imprimir/salvar PDF.");
                }}
              >
                Exportar PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  download(
                    `assinaturas_${getTodayIso()}.csv`,
                    buildSubscriptionsCsv(historyPeriodPayments, historyPeriod),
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
            title="Nenhum pagamento encontrado."
            text={
              subscriptionPayments.length === 0
                ? "Marque suas assinaturas como pagas no painel para acompanhar o histórico aqui."
                : "Ajuste os filtros de período ou serviço para visualizar outros pagamentos."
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
              const linked = subscriptionItems.find((i) => i.id === p.itemId);
              const ym = p.paidDate.slice(0, 7);
              const mTotal = monthTotals.get(ym) ?? p.amount;
              const sharePct = mTotal > 0 ? (p.amount / mTotal) * 100 : 100;
              const svcStats = serviceTotals.get(p.itemName);

              return (
                <article
                  className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                  key={rowKey}
                >
                  <div className="energy-row-header">
                    <div className="row-main">
                      <div className="row-title-line">
                        <strong>{p.itemName}</strong>
                        <span className="status-pill status-paid">Pago</span>
                        <span className="status-pill">
                          {shortMonthLabel(p.dueDate.slice(0, 7))}
                        </span>
                      </div>
                      <span>
                        Pago em {brDate(p.paidDate)} · Venc. {brDate(p.dueDate)}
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
                          aria-label={`Detalhes do pagamento ${p.itemName}`}
                        >
                          {isExpanded ? "▴" : "▾"}
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => setEditingPayment(p)}
                          title="Editar pagamento"
                          aria-label={`Editar pagamento ${p.itemName}`}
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
                          Competência: <b>{brMonth(p.dueDate.slice(0, 7))}</b>
                        </span>
                        <span>
                          Vencimento: <b>{brDate(p.dueDate)}</b>
                        </span>
                        <span>
                          Pago em: <b>{brDate(p.paidDate)}</b>
                        </span>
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

                      <div className="energy-detail-breakdown">
                        <div className="energy-detail-line">
                          <span>Valor pago neste mês</span>
                          <b>
                            {brl(p.amount)}{" "}
                            <small>({fmtDecimal(sharePct, 1)}% do mês)</small>
                          </b>
                        </div>
                        {linked && (
                          <div className="energy-detail-line">
                            <span>Valor mensal atual do plano</span>
                            <b>{brl(linked.amount)}</b>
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

        {editingPayment && (
          <EditSubscriptionPaymentModal
            payment={editingPayment}
            close={() => setEditingPayment(null)}
            notify={notify}
            done={async (msg) => {
              setEditingPayment(null);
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

  const total = active.reduce((sum, item) => sum + item.amount, 0);
  const paidItems = active.filter((item) => Boolean(currentMonthPayment(item.id)));
  const paidTotal = paidItems.reduce((sum, item) => sum + item.amount, 0);
  const openTotal = Math.max(0, total - paidTotal);

  // Evolução mensal de pagamentos no período
  const monthlyMap = new Map<string, { total: number; count: number }>();
  for (const p of dashboardPayments) {
    const ym = p.paidDate.slice(0, 7);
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
      sublabel: `${data.count} ${data.count === 1 ? "pagamento" : "pagamentos"}`,
    }));

  const sortedByCost = [...active].sort((a, b) => b.amount - a.amount);

  return (
    <section className="dashboard fixed-page">
      <div className="title-row">
        <div>
          <h1>Assinaturas</h1>
          <p>{brl(total)} previstos por mês</p>
        </div>
        <div className="period-control">
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={dashboardPeriod}
            onChange={(v) => setDashboardPeriod(v as PeriodOption)}
          />
        </div>
      </div>

      {active.length > 0 && (
        <div className="carbon-kpi-strip">
          <article className="carbon-kpi-tile carbon-kpi-primary">
            <span className="eyebrow">PREVISTO POR MÊS</span>
            <strong>
              <CountUpValue value={total} format={brl} />
            </strong>
            <small>
              {active.length} {active.length === 1 ? "assinatura ativa" : "assinaturas ativas"}
            </small>
          </article>

          <article className="carbon-kpi-tile">
            <span className="eyebrow">PAGO NESTE MÊS</span>
            <strong className="text-good">
              <CountUpValue value={paidTotal} format={brl} />
            </strong>
            <small>
              {paidItems.length} de {active.length} quitadas
            </small>
          </article>

          <article className="carbon-kpi-tile">
            <span className="eyebrow">RESTANTE NO MÊS</span>
            <strong className={openTotal > 0 ? "text-warn" : "text-good"}>
              <CountUpValue value={openTotal} format={brl} />
            </strong>
            <small>
              {openTotal === 0 ? "Tudo em dia neste mês" : `${active.length - paidItems.length} pendente(s)`}
            </small>
          </article>
        </div>
      )}

      {active.length === 0 ? (
        <Empty
          icon={<ControlIcon name="subscription" size={34} />}
          title="Nenhuma assinatura cadastrada."
          text="Cadastre seus serviços mensais como internet, streaming e planos recorrentes."
          actionLabel={onNavigate ? "Nova assinatura" : undefined}
          onAction={onNavigate ? () => onNavigate("add") : undefined}
        />
      ) : (
        <>
          <TrendLineChart
            title="Evolução mensal de pagamentos"
            subtitle={`${dashboardPeriod} · total quitado por mês`}
            points={chartPoints}
            formatValue={brl}
            gradientId="subTrendGrad"
            emptyText="Marque assinaturas como pagas para acompanhar a evolução mensal."
          />

          <article className="stats-card energy-breakdown-card">
            <div className="stats-head">
              <div>
                <h2>Distribuição por assinatura</h2>
                <p className="energy-breakdown-sub">
                  {active.length} {active.length === 1 ? "serviço ativo" : "serviços ativos"} · {brl(total)}/mês
                </p>
              </div>
            </div>

            <div className="breakdown-list">
              {sortedByCost.map((item, idx) => {
                const pct = total > 0 ? (item.amount / total) * 100 : 0;
                return (
                  <div className="breakdown-row" key={item.id}>
                    <div className="breakdown-row-head">
                      <span>{item.name}</span>
                      <b>
                        {brl(item.amount)}{" "}
                        <small>({fmtDecimal(pct, 1)}%)</small>
                      </b>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, Math.max(2, pct))}%`,
                          backgroundColor:
                            SUB_BAR_COLORS[idx % SUB_BAR_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="energy-breakdown-footnote">
              Projeção anual das assinaturas ativas: <b>{brl(total * 12)}/ano</b>
            </p>
          </article>

          <div className="list condo-recent-list">
            {active.map((item) => {
              const rowKey = `sub-${item.id}`;
              const isExpanded = expandedKey === rowKey;
              const paidRec = currentMonthPayment(item.id);
              const paid = Boolean(paidRec);
              const due = dueDateForCurrentMonth(item.dueDay);
              const overdue = !paid && due < getTodayIso();
              const itemPayments = dashboardPayments.filter(
                (p) => p.itemId === item.id,
              );
              const itemPeriodTotal = itemPayments.reduce(
                (s, p) => s + p.amount,
                0,
              );

              return (
                <article
                  className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}
                  key={item.id}
                >
                  <div className="energy-row-header">
                    <div className="row-main">
                      <div className="row-title-line">
                        <strong>{item.name}</strong>
                        <span
                          className={`status-pill ${paid ? "status-paid" : overdue ? "flag-vermelha1" : "status-open"}`}
                        >
                          {paid ? "Paga" : overdue ? "Vencida" : "Aberta"}
                        </span>
                      </div>
                      <span>
                        Vence dia {item.dueDay}
                        {paidRec
                          ? ` · Pago em ${brDate(paidRec.paidDate)}`
                          : overdue
                            ? ` · Vencido em ${brDate(due)}`
                            : ` · Próx. ${brDate(due)}`}
                        {item.mode
                          ? ` · ${formatPaymentLabel(item.mode, item.installments)}`
                          : ""}
                      </span>
                    </div>
                    <div className="row-right">
                      <b>{brl(item.amount)}</b>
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
                          aria-label={`Detalhes de ${item.name}`}
                        >
                          {isExpanded ? "▴" : "▾"}
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => void togglePaidThisMonth(item)}
                          title={
                            paid
                              ? "Reabrir (desfazer pagamento do mês)"
                              : "Marcar como paga neste mês"
                          }
                          aria-label={
                            paid
                              ? `Reabrir ${item.name}`
                              : `Marcar ${item.name} como paga`
                          }
                        >
                          {paid ? "↺" : "✓"}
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
                      <div className="energy-detail-meta">
                        <span>
                          Vencimento mensal: <b>Dia {item.dueDay}</b>
                        </span>
                        {item.mode && (
                          <span>
                            Pagamento:{" "}
                            <b>
                              {formatPaymentDetail(
                                item.mode,
                                item.installments,
                                item.amount,
                              )}
                            </b>
                          </span>
                        )}
                        <span>
                          Custo anual: <b>{brl(item.amount * 12)}</b>
                        </span>
                        <span>
                          Pagamentos ({dashboardPeriod}):{" "}
                          <b>
                            {itemPayments.length}× ({brl(itemPeriodTotal)})
                          </b>
                        </span>
                      </div>
                      <div className="fixed-actions">
                        <button
                          type="button"
                          className="fixed-archive"
                          onClick={() => void archive(item)}
                        >
                          Arquivar assinatura
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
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
  const [amount, setAmount] = useState(item.amount.toFixed(2).replace(".", ","));
  const [day, setDay] = useState(String(item.dueDay));
  const [payMode, setPayMode] = useState(item.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(item.mode, item.installments),
  );

  return (
    <div className="modal">
      <article>
        <h2>Editar assinatura</h2>
        <label>
          Serviço
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="form-row-2">
          <label>
            Valor mensal (R$)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9,.]/g, ""))}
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
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={Number(amount.replace(",", "."))}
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
              if (!name.trim() || !Number.isFinite(val) || val <= 0 || d < 1 || d > 31) {
                return notify("Verifique nome, valor e dia de vencimento.", true);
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
              };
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

function EditSubscriptionPaymentModal({
  payment,
  close,
  notify,
  done,
}: {
  payment: FixedPayment;
  close: () => void;
  notify: (message: string, error?: boolean) => void;
  done: (message: string) => Promise<void>;
}) {
  const [itemName, setItemName] = useState(payment.itemName);
  const [amount, setAmount] = useState(
    payment.amount.toFixed(2).replace(".", ","),
  );
  const [dueDate, setDueDate] = useState(payment.dueDate);
  const [paidDate, setPaidDate] = useState(payment.paidDate);
  const [payMode, setPayMode] = useState(payment.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(payment.mode, payment.installments),
  );

  return (
    <div className="modal">
      <article>
        <h2>Editar pagamento</h2>
        <label>
          Serviço
          <input
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
          />
        </label>
        <label>
          Valor pago (R$)
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9,.]/g, ""))}
          />
        </label>
        <div className="form-row-2">
          <label>
            Vencimento
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
          <label>
            Data do pagamento
            <input
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
            />
          </label>
        </div>
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={Number(amount.replace(",", "."))}
          optional
        />
        <div className="actions">
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (await iosConfirm(`Excluir pagamento de ${payment.itemName}?`, true)) {
                await db.delete("fixedPayments", payment.id);
                await done("Pagamento excluído.");
              }
            }}
          >
            Excluir
          </button>
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              const val = Number(amount.replace(",", "."));
              if (!itemName.trim() || !Number.isFinite(val) || val <= 0 || !dueDate || !paidDate) {
                return notify("Verifique os dados do pagamento.", true);
              }
              const safeMode = payMode.trim();
              const safeInstallments = normalizeInstallments(
                safeMode,
                installments,
              );
              const nextPayment: FixedPayment = {
                ...payment,
                itemName: itemName.trim(),
                amount: Number(val.toFixed(2)),
                dueDate,
                paidDate,
              };
              if (safeMode) {
                nextPayment.mode = safeMode;
              } else {
                delete nextPayment.mode;
              }
              if (safeInstallments !== undefined) {
                nextPayment.installments = safeInstallments;
              } else {
                delete nextPayment.installments;
              }
              await db.put("fixedPayments", nextPayment);
              await done("Pagamento atualizado.");
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}
