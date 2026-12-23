"use client";

import { useMemo, useState } from "react";
import {
  brDate,
  brl,
  brMonth,
  download,
  formatPaymentDetail,
  formatPaymentLabel,
  iosConfirm,
  normalizeInstallments,
  printHtmlReport,
  shortMonthLabel,
} from "@/lib/format";
import { getTodayIso, type PeriodOption } from "@/lib/gas-metrics";
import { expandMonthlyInstallments, shiftPaymentMonthKey } from "@/lib/payment";
import { db, type HealthBill } from "@/lib/storage";
import {
  Chips,
  ControlIcon,
  CountUpValue,
  Empty,
  PaymentMethodField,
  TrendLineChart,
} from "@/components/ui-primitives";

const money = (value: string) => Number(value.replace(",", ".")) || 0;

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

function filterHealthByPeriod(
  bills: HealthBill[],
  period: PeriodOption,
  referenceDate: string = getTodayIso(),
): HealthBill[] {
  if (period === "Tudo") return bills;
  const months = period === "6 meses" ? 6 : 12;
  const [y, m, d] = referenceDate.split("-").map(Number);
  const cutoff = new Date(y, m - 1, d);
  cutoff.setMonth(cutoff.getMonth() - months + 1);
  const cutoffYm = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}`;
  return bills.filter((bill) => bill.month >= cutoffYm);
}

function buildHealthReportCsv(bills: HealthBill[], period: PeriodOption): string {
  const total = bills.reduce((s, b) => s + b.amount, 0);
  const lines: string[] = [
    "Relatório de Saúde — Meus Controles",
    `Período;${escapeCsvCell(period)}`,
    `Gerado em;${brDate(getTodayIso())}`,
    `Total no período (R$);${total.toFixed(2).replace(".", ",")}`,
    "",
    "Descrição;Empresa;Vencimento;Status;Pago em;Pagamento;Observações;Valor (R$)",
  ];
  for (const b of bills) {
    lines.push(
      [
        escapeCsvCell(b.title),
        escapeCsvCell(b.provider),
        brDate(b.dueDate),
        b.paidDate ? "Paga" : "Em aberto",
        b.paidDate ? brDate(b.paidDate) : "-",
        escapeCsvCell(formatPaymentLabel(b.mode, b.installments)),
        escapeCsvCell(b.notes || ""),
        b.amount.toFixed(2).replace(".", ","),
      ].join(";"),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

function buildHealthReportHtml(bills: HealthBill[], period: PeriodOption): string {
  const total = bills.reduce((s, b) => s + b.amount, 0);
  const rows = bills
    .map(
      (b) => `<tr>
        <td>${escapeHtml(b.title)}</td>
        <td>${escapeHtml(b.provider)}</td>
        <td>${escapeHtml(brDate(b.dueDate))}</td>
        <td>${b.paidDate ? `Paga (${escapeHtml(brDate(b.paidDate))})` : "Em aberto"}</td>
        <td>${escapeHtml(formatPaymentLabel(b.mode, b.installments) || "—")}</td>
        <td><strong>${escapeHtml(brl(b.amount))}</strong></td>
      </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório de Saúde — ${escapeHtml(period)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; margin: 28px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #ba4e00; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 18px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 18px; }
    .card { border: 1px solid #e4e4e7; border-radius: 10px; padding: 10px 12px; }
    .card span { display: block; font-size: 11px; color: #71717a; text-transform: uppercase; }
    .card strong { font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 6px; text-align: left; }
    th { background: #fff1e6; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Relatório de Saúde</h1>
  <div class="meta">Meus Controles · Período: ${escapeHtml(period)} · Gerado em ${escapeHtml(brDate(getTodayIso()))}</div>
  <div class="grid">
    <div class="card"><span>Lançamentos</span><strong>${bills.length}</strong></div>
    <div class="card"><span>Total no período</span><strong>${escapeHtml(brl(total))}</strong></div>
  </div>
  <table>
    <thead><tr><th>Descrição</th><th>Empresa</th><th>Vencimento</th><th>Status</th><th>Pagamento</th><th>Valor</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6">Nenhum lançamento neste período.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export function HealthExpensesModule({
  tab,
  bills,
  refresh,
  notify,
  onNavigate,
}: {
  tab: "dashboard" | "add" | "history" | "vendors" | "settings";
  bills: HealthBill[];
  refresh: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  onNavigate?: (tab: "dashboard" | "add" | "history" | "vendors" | "settings") => void;
}) {
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(getTodayIso());
  const [paidDate, setPaidDate] = useState("");
  const [payMode, setPayMode] = useState("");
  const [installments, setInstallments] = useState<number | undefined>(
    undefined,
  );
  const [notes, setNotes] = useState("");

  const [dashboardPeriod, setDashboardPeriod] = useState<PeriodOption>("1 ano");
  const [historyPeriod, setHistoryPeriod] = useState<PeriodOption>("1 ano");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "paid">("all");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [editingBill, setEditingBill] = useState<HealthBill | null>(null);

  const ordered = useMemo(
    () =>
      [...bills].sort((a, b) => {
        const dueDiff = b.dueDate.localeCompare(a.dueDate);
        if (dueDiff !== 0) return dueDiff;
        return b.id - a.id;
      }),
    [bills],
  );

  const dashboardBills = useMemo(
    () => filterHealthByPeriod(ordered, dashboardPeriod),
    [ordered, dashboardPeriod],
  );

  const historyPeriodBills = useMemo(
    () => filterHealthByPeriod(ordered, historyPeriod),
    [ordered, historyPeriod],
  );

  const historyBills = useMemo(
    () =>
      historyPeriodBills.filter((bill) =>
        statusFilter === "all"
          ? true
          : statusFilter === "paid"
            ? Boolean(bill.paidDate)
            : !bill.paidDate,
      ),
    [historyPeriodBills, statusFilter],
  );

  const titleSuggestions = useMemo(() => {
    const defaults = [
      "Plano de Saúde do Benjamin",
      "Consulta médica",
      "Exames",
      "Farmácia",
      "Plano odontológico",
    ];
    return Array.from(new Set([...bills.map((b) => b.title), ...defaults]));
  }, [bills]);

  const providerSuggestions = useMemo(() => {
    const defaults = ["Unimed JP"];
    return Array.from(new Set([...bills.map((b) => b.provider), ...defaults]));
  }, [bills]);

  const saveBill = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsedAmount = money(amount);
    if (!title.trim() || !provider.trim() || !dueDate || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      notify("Informe descrição, empresa, valor válido e vencimento.", true);
      return;
    }
    const resolvedPaidDate = paidDate.trim() || undefined;
    const safeMode = payMode.trim();
    const safeInstallments = normalizeInstallments(safeMode, installments);

    await db.put("healthBills", {
      title: title.trim(),
      provider: provider.trim(),
      amount: parsedAmount,
      dueDate,
      month: dueDate.slice(0, 7),
      ...(resolvedPaidDate ? { paidDate: resolvedPaidDate } : {}),
      ...(safeMode ? { mode: safeMode } : {}),
      ...(safeInstallments !== undefined ? { installments: safeInstallments } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });

    setTitle("");
    setProvider("");
    setAmount("");
    setPaidDate("");
    setPayMode("");
    setInstallments(undefined);
    setNotes("");
    await refresh();
    notify(`Despesa de saúde salva (${brl(parsedAmount)}).`);
  };

  const togglePaid = async (bill: HealthBill) => {
    const { id, paidDate: existingPaid, ...rest } = bill;
    await db.put("healthBills", {
      id,
      ...rest,
      ...(existingPaid ? {} : { paidDate: getTodayIso() }),
    });
    await refresh();
    notify(existingPaid ? "Pagamento marcado como em aberto." : `${bill.title} marcado como pago.`);
  };

  const removeBill = async (bill: HealthBill) => {
    const confirmed = await iosConfirm(`Excluir "${bill.title}" (${brl(bill.amount)})?`, true);
    if (!confirmed) return;
    await db.delete("healthBills", bill.id);
    await refresh();
    notify("Registro de saúde excluído.");
  };

  if (tab === "add") {
    return (
      <section className="fixed-page form-page">
        <h1>Novo registro de saúde</h1>
        <p>Cadastre mensalidades de planos de saúde, consultas, exames e outras despesas.</p>
        <form className="fixed-form" onSubmit={saveBill}>
          <label>
            Descrição / Plano
            <input
              list="health-title-suggestions"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex.: Plano de Saúde do Benjamin"
              required
            />
            <datalist id="health-title-suggestions">
              {titleSuggestions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </label>
          <label>
            Empresa / Operadora
            <input
              list="health-provider-suggestions"
              value={provider}
              onChange={(event) => setProvider(event.target.value)}
              placeholder="Ex.: Unimed JP"
              required
            />
            <datalist id="health-provider-suggestions">
              {providerSuggestions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </label>
          <label>
            Valor (R$)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value.replace(/[^0-9,.]/g, ""))}
              placeholder="0,00"
              required
            />
          </label>
          <label>
            Vencimento
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              required
            />
          </label>
          <div className="condo-paid-row">
            <label>
              Data do pagamento (opcional)
              <input
                type="date"
                value={paidDate}
                onChange={(event) => setPaidDate(event.target.value)}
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
                  onClick={() => setPaidDate(getTodayIso())}
                >
                  Pago hoje
                </button>
              )}
            </div>
            <small className="field-hint">
              {paidDate
                ? `Será salva como paga em ${brDate(paidDate)}.`
                : "Deixe em branco para salvar como em aberto."}
            </small>
          </div>
          <PaymentMethodField
            mode={payMode}
            installments={installments}
            onChangeMode={setPayMode}
            onChangeInstallments={setInstallments}
            amount={money(amount)}
            optional
          />
          <label>
            Observações (opcional)
            <input
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ex.: Mensalidade, coparticipação, boleto"
            />
          </label>
          <button type="submit">Salvar registro</button>
        </form>
      </section>
    );
  }

  if (tab === "history") {
    const filteredTotal = historyBills.reduce((s, b) => s + b.amount, 0);
    return (
      <section className="history-page">
        <div className="title-row">
          <div>
            <h1>Histórico de Saúde</h1>
            <p>
              {historyBills.length}{" "}
              {historyBills.length === 1 ? "lançamento exibido" : "lançamentos exibidos"}
              {historyBills.length > 0 ? ` · ${brl(filteredTotal)}` : ""}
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
            values={["all", "open", "paid"]}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as "all" | "open" | "paid")}
            labels={{ all: "Todos", open: "Em aberto", paid: "Pagos" }}
          />
        </div>

        {bills.length > 0 && (
          <div className="report-bar">
            <span>Relatório ({historyPeriod})</span>
            <div className="report-bar-actions">
              <button
                type="button"
                onClick={() => {
                  printHtmlReport(buildHealthReportHtml(historyPeriodBills, historyPeriod));
                  notify("Relatório de saúde pronto para imprimir/salvar PDF.");
                }}
              >
                Exportar PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  download(
                    `saude_${getTodayIso()}.csv`,
                    buildHealthReportCsv(historyPeriodBills, historyPeriod),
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

        {historyBills.length === 0 ? (
          <Empty
            icon={<ControlIcon name="health" size={34} />}
            title="Nenhum lançamento encontrado."
            text={
              bills.length === 0
                ? "Os registros de planos de saúde e despesas médicas aparecerão aqui."
                : "Ajuste os filtros de período ou status para visualizar outros lançamentos."
            }
            actionLabel={bills.length === 0 && onNavigate ? "Registrar lançamento" : undefined}
            onAction={bills.length === 0 && onNavigate ? () => onNavigate("add") : undefined}
          />
        ) : (
          <div className="list">
            {historyBills.map((bill) => {
              const rowKey = String(bill.id);
              return (
                <HealthBillCard
                  key={rowKey}
                  bill={bill}
                  isExpanded={expandedKey === rowKey}
                  onToggleExpand={() =>
                    setExpandedKey(expandedKey === rowKey ? null : rowKey)
                  }
                  onEdit={setEditingBill}
                  onTogglePaid={togglePaid}
                  onDelete={removeBill}
                />
              );
            })}
          </div>
        )}

        {editingBill && (
          <EditHealthBillModal
            bill={editingBill}
            titleSuggestions={titleSuggestions}
            providerSuggestions={providerSuggestions}
            close={() => setEditingBill(null)}
            notify={notify}
            done={async (msg) => {
              setEditingBill(null);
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
        <h1>Saúde</h1>
        <p>Cadastre e acompanhe planos e despesas médicas pela aba Registrar.</p>
      </section>
    );
  }

  const todayIso = getTodayIso();
  const currentMonth = todayIso.slice(0, 7);
  const allHealthSlices = expandMonthlyInstallments(ordered, (b) => ({
    month: b.month,
    amount: b.amount,
    mode: b.mode,
    installments: b.installments,
  }));
  const periodStartMonth =
    dashboardPeriod === "Tudo"
      ? ""
      : shiftPaymentMonthKey(
          currentMonth,
          -(dashboardPeriod === "6 meses" ? 5 : 11),
        );
  const dashboardHealthSlices = allHealthSlices.filter((s) =>
    dashboardPeriod === "Tudo"
      ? true
      : s.month >= periodStartMonth && s.month <= currentMonth,
  );
  const currentMonthSlices = allHealthSlices.filter(
    (s) => s.month === currentMonth,
  );
  const primaryMonth =
    currentMonthSlices.length > 0 ? currentMonth : ordered[0]?.month;
  const primarySlices = primaryMonth
    ? allHealthSlices.filter((s) => s.month === primaryMonth)
    : [];
  const primaryBills = primaryMonth
    ? ordered.filter((bill) => bill.month === primaryMonth)
    : [];
  const primaryTotal = primarySlices.reduce((sum, s) => sum + s.amount, 0);
  const uniqueMonths = new Set(dashboardHealthSlices.map((s) => s.month));
  const totalPeriod = dashboardHealthSlices.reduce(
    (sum, s) => sum + s.amount,
    0,
  );
  const avgMonthly = uniqueMonths.size > 0 ? totalPeriod / uniqueMonths.size : 0;
  const openBills = dashboardBills.filter((bill) => !bill.paidDate);
  const openTotal = openBills.reduce((sum, bill) => sum + bill.amount, 0);

  const monthlyMap = new Map<string, { total: number; count: number }>();
  for (const slice of dashboardHealthSlices) {
    const cur = monthlyMap.get(slice.month) ?? { total: 0, count: 0 };
    cur.total += slice.amount;
    cur.count += 1;
    monthlyMap.set(slice.month, cur);
  }
  const chartPoints = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, data]) => ({
      key: ym,
      label: shortMonthLabel(ym),
      value: data.total,
      sublabel: `${data.count} ${data.count === 1 ? "lançamento" : "lançamentos"}`,
    }));

  return (
    <section className="dashboard fixed-page">
      <div className="title-row">
        <div>
          <h1>Saúde</h1>
          <p>Planos de saúde, mensalidades e despesas médicas</p>
        </div>
        <div className="period-control">
          <Chips
            values={["6 meses", "1 ano", "Tudo"]}
            value={dashboardPeriod}
            onChange={(v) => setDashboardPeriod(v as PeriodOption)}
          />
        </div>
      </div>

      {ordered.length === 0 ? (
        <Empty
          icon={<ControlIcon name="health" size={34} />}
          title="Nenhum registro de saúde cadastrado."
          text="Cadastre planos de saúde, consultas e exames para acompanhar vencimentos e pagamentos."
          actionLabel={onNavigate ? "Registrar lançamento" : undefined}
          onAction={onNavigate ? () => onNavigate("add") : undefined}
        />
      ) : (
        <>
          {primaryMonth && (
            <div className="carbon-kpi-strip">
              <article className="carbon-kpi-tile carbon-kpi-primary">
                <span className="eyebrow">
                  {primaryMonth === currentMonth
                    ? `MÊS ATUAL · ${brMonth(primaryMonth)}`
                    : `ÚLTIMO MÊS · ${brMonth(primaryMonth)}`}
                </span>
                <strong>
                  <CountUpValue value={primaryTotal} format={brl} />
                </strong>
                <small>
                  {primaryBills.length === 1
                    ? primaryBills[0].paidDate
                      ? `Pago em ${brDate(primaryBills[0].paidDate)}`
                      : `Vence em ${brDate(primaryBills[0].dueDate)}`
                    : `${primaryBills.length} lançamentos no mês`}
                </small>
              </article>

              <article className="carbon-kpi-tile">
                <span className="eyebrow">MÉDIA MENSAL · {dashboardPeriod}</span>
                <strong>
                  <CountUpValue value={avgMonthly} format={brl} />
                </strong>
                <small>
                  {uniqueMonths.size}{" "}
                  {uniqueMonths.size === 1 ? "mês registrado" : "meses registrados"}
                </small>
              </article>

              <article className="carbon-kpi-tile">
                <span className="eyebrow">EM ABERTO</span>
                <strong className={openBills.length > 0 ? "text-warn" : "text-good"}>
                  {openBills.length}
                </strong>
                <small>
                  {openBills.length === 0
                    ? "Todas as cobranças quitadas"
                    : `${openBills.length} ${openBills.length === 1 ? "pendente" : "pendentes"} · ${brl(openTotal)}`}
                </small>
              </article>
            </div>
          )}

          <TrendLineChart
            title="Evolução mensal de saúde"
            subtitle={`${dashboardPeriod} · planos e despesas médicas`}
            points={chartPoints}
            formatValue={brl}
            gradientId="healthTrendGrad"
            emptyText="Registre despesas de saúde para visualizar a evolução mensal."
          />

          <div className="list condo-recent-list">
            {ordered.slice(0, 6).map((bill) => {
              const rowKey = `dash-${bill.id}`;
              return (
                <HealthBillCard
                  key={rowKey}
                  bill={bill}
                  isExpanded={expandedKey === rowKey}
                  onToggleExpand={() =>
                    setExpandedKey(expandedKey === rowKey ? null : rowKey)
                  }
                  onEdit={setEditingBill}
                  onTogglePaid={togglePaid}
                  onDelete={removeBill}
                />
              );
            })}
          </div>
        </>
      )}

      {editingBill && (
        <EditHealthBillModal
          bill={editingBill}
          titleSuggestions={titleSuggestions}
          providerSuggestions={providerSuggestions}
          close={() => setEditingBill(null)}
          notify={notify}
          done={async (msg) => {
            setEditingBill(null);
            await refresh();
            notify(msg);
          }}
        />
      )}
    </section>
  );
}

function HealthBillCard({
  bill,
  isExpanded,
  onToggleExpand,
  onEdit,
  onTogglePaid,
  onDelete,
}: {
  bill: HealthBill;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onEdit: (bill: HealthBill) => void;
  onTogglePaid: (bill: HealthBill) => void;
  onDelete: (bill: HealthBill) => void;
}) {
  const paid = Boolean(bill.paidDate);
  const overdue = !paid && bill.dueDate < getTodayIso();

  return (
    <article className={`row energy-row${isExpanded ? " energy-row-expanded" : ""}`}>
      <div className="energy-row-header">
        <div className="row-main">
          <div className="row-title-line">
            <strong>{bill.title}</strong>
            <span
              className={`status-pill ${paid ? "status-paid" : overdue ? "flag-vermelha1" : "status-open"}`}
            >
              {paid ? "Paga" : overdue ? "Vencida" : "Em aberto"}
            </span>
          </div>
          <span>
            Empresa: {bill.provider} · Venc. {brDate(bill.dueDate)}
            {bill.mode
              ? ` · ${formatPaymentLabel(bill.mode, bill.installments)}`
              : ""}
          </span>
        </div>
        <div className="row-right">
          <b>{brl(bill.amount)}</b>
          <div className="row-actions">
            <button
              type="button"
              className="mini-btn"
              onClick={onToggleExpand}
              title={isExpanded ? "Ocultar detalhes" : "Ver detalhes"}
              aria-expanded={isExpanded}
              aria-label={`Detalhes de ${bill.title}`}
            >
              {isExpanded ? "▴" : "▾"}
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() => onEdit(bill)}
              title="Editar registro"
              aria-label={`Editar ${bill.title}`}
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
              Empresa: <b>{bill.provider}</b>
            </span>
            <span>
              Competência: <b>{brMonth(bill.month)}</b>
            </span>
            <span>
              Vencimento: <b>{brDate(bill.dueDate)}</b>
            </span>
            {bill.paidDate && (
              <span>
                Pago em: <b>{brDate(bill.paidDate)}</b>
              </span>
            )}
            {bill.mode && (
              <span>
                Pagamento:{" "}
                <b>{formatPaymentDetail(bill.mode, bill.installments, bill.amount)}</b>
              </span>
            )}
          </div>
          {bill.notes && <p className="row-notes">{bill.notes}</p>}
          <div className="fixed-actions">
            <button
              type="button"
              className={paid ? "fixed-archive" : undefined}
              onClick={() => void onTogglePaid(bill)}
            >
              {paid ? "Reabrir" : "Marcar pago"}
            </button>
            <button
              type="button"
              className="fixed-archive"
              onClick={() => onEdit(bill)}
            >
              Editar
            </button>
            <button
              type="button"
              className="fixed-archive"
              onClick={() => void onDelete(bill)}
            >
              Excluir
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function EditHealthBillModal({
  bill,
  titleSuggestions,
  providerSuggestions,
  close,
  notify,
  done,
}: {
  bill: HealthBill;
  titleSuggestions: string[];
  providerSuggestions: string[];
  close: () => void;
  notify: (message: string, error?: boolean) => void;
  done: (message: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(bill.title);
  const [provider, setProvider] = useState(bill.provider);
  const [amount, setAmount] = useState(bill.amount.toFixed(2).replace(".", ","));
  const [dueDate, setDueDate] = useState(bill.dueDate);
  const [paidDate, setPaidDate] = useState(bill.paidDate || "");
  const [payMode, setPayMode] = useState(bill.mode || "");
  const [installments, setInstallments] = useState<number | undefined>(
    normalizeInstallments(bill.mode, bill.installments),
  );
  const [notes, setNotes] = useState(bill.notes || "");

  return (
    <div className="modal">
      <article>
        <h2>Editar registro de saúde</h2>
        <label>
          Descrição / Plano
          <input
            list="health-edit-title-suggestions"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <datalist id="health-edit-title-suggestions">
            {titleSuggestions.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </label>
        <label>
          Empresa / Operadora
          <input
            list="health-edit-provider-suggestions"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          />
          <datalist id="health-edit-provider-suggestions">
            {providerSuggestions.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </label>
        <div className="form-row-2">
          <label>
            Valor (R$)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9,.]/g, ""))}
            />
          </label>
          <label>
            Vencimento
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
                onClick={() => setPaidDate(getTodayIso())}
              >
                Pago hoje
              </button>
            )}
          </div>
          <small className="field-hint">
            {paidDate
              ? `Será salvo como pago em ${brDate(paidDate)}.`
              : "Deixe em branco para manter como em aberto."}
          </small>
        </div>
        <PaymentMethodField
          mode={payMode}
          installments={installments}
          onChangeMode={setPayMode}
          onChangeInstallments={setInstallments}
          amount={money(amount)}
          optional
        />
        <label>
          Observações (opcional)
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Mensalidade, coparticipação, boleto"
          />
        </label>
        <div className="actions">
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (
                await iosConfirm(
                  `Excluir "${bill.title}" (${brl(bill.amount)})?`,
                  true,
                )
              ) {
                await db.delete("healthBills", bill.id);
                await done("Registro de saúde excluído.");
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
              const parsedAmount = money(amount);
              if (
                !title.trim() ||
                !provider.trim() ||
                !dueDate ||
                !Number.isFinite(parsedAmount) ||
                parsedAmount <= 0
              ) {
                return notify(
                  "Informe descrição, empresa, valor válido e vencimento.",
                  true,
                );
              }
              const resolvedPaidDate = paidDate.trim();
              const safeMode = payMode.trim();
              const safeInstallments = normalizeInstallments(
                safeMode,
                installments,
              );
              const nextBill: HealthBill = {
                id: bill.id,
                title: title.trim(),
                provider: provider.trim(),
                amount: Number(parsedAmount.toFixed(2)),
                dueDate,
                month: dueDate.slice(0, 7),
                ...(resolvedPaidDate ? { paidDate: resolvedPaidDate } : {}),
                ...(safeMode ? { mode: safeMode } : {}),
                ...(safeInstallments !== undefined
                  ? { installments: safeInstallments }
                  : {}),
                ...(notes.trim() ? { notes: notes.trim() } : {}),
              };
              await db.put("healthBills", nextBill);
              await done("Registro de saúde atualizado.");
            }}
          >
            Salvar
          </button>
        </div>
      </article>
    </div>
  );
}
